# Releasing PureMPV

Only the maintainer authorizes a release. CI checks the code. Neither merging a
PR nor pushing a tag creates, deletes or replaces a GitHub release. Leave the
historical `bleeding-edge` tag and download in place.

## Prepare a version

1. Confirm the repository is `4ndrs/PureMPV` and agree on a new `X.Y.Z`.
   Use a dedicated release PR. Update the version in the manifest and lockfile
   with `npm version X.Y.Z --no-git-tag-version --ignore-scripts`. Review the diff.
2. Run the [clean checks](testing.md). Copy the tested bundle with
   `cp dist/main.js main.js`. This changes the download for clone users when
   the PR merges, so include it only in an authorized release.
3. Review changes since the previous tag and prepare release notes. Complete
   [manual checks](testing.md#manual-checks) on Linux and macOS. Follow the
   usual review, testing and merge process. Wait for CI on the merged commit.

## Verify the release commit

Use a clean checkout of that exact commit on main and the Node.js version
in [`.nvmrc`](../.nvmrc). Check the full SHA against
the reviewed merge and confirm that the tag and release do not already exist.
Stop on any mismatch or failed command. Use the same shell for the steps below.

```sh
repo=4ndrs/PureMPV
sha=$(git rev-parse HEAD)
tag="v$(node -p "require('./package.json').version")"
git remote get-url --push origin
git status --short
echo "$sha $tag"
npm ci --ignore-scripts
npm run check
cmp main.js dist/main.js
git diff --exit-code HEAD -- main.js package.json package-lock.json
shasum -a 256 main.js
```

Record the SHA and digest. Publish the exact checked-in file. A mismatch
requires investigation and a new review before proceeding.

## Sign the tag and prepare a draft

Obtain explicit approval for tagging the verified SHA and creating the draft.
Use the maintainer's trusted signing setup. Verify the signer and the remote
tag's peeled commit against the approved SHA. Never move or replace a tag.

```sh
git tag -s "$tag" "$sha" -m "PureMPV $tag"
git verify-tag "$tag"
git push origin "refs/tags/$tag"
git ls-remote --exit-code origin "refs/tags/$tag^{}"
```

Once the remote SHA matches, create the draft from the existing tag.

```sh
gh release create "$tag" main.js -R "$repo" --verify-tag --draft --generate-notes --title "PureMPV $tag"
```

Review the draft and correct the notes. Confirm it contains just the expected
`main.js` asset. Verify the downloaded bytes in a fresh directory.

```sh
downloads=$(mktemp -d)
gh release download "$tag" -R "$repo" --pattern main.js --dir "$downloads"
cmp main.js "$downloads/main.js"
```

## Publish

Only after explicit publication approval, recheck the draft, tag and digest.
Run `gh release edit "$tag" -R "$repo" --draft=false`. Repeat the download
and comparison in a new directory and check the public instructions and
latest release link. Report any mismatch immediately. Never delete or
overwrite a published asset to repair a failed check.
