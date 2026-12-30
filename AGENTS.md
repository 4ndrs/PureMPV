# Working on PureMPV

PureMPV is a small mpv script for Linux and macOS. Treat existing behavior
as intentional until verified. Preserve keys and binding names, configuration
defaults, clipboard text, FFmpeg argument order and the
`user-data/PureMPV` contract used by pwebm-helper. Keep the ES5 target and
check compatibility with mpv's JavaScript runtime. Avoid unrelated rewrites,
new abstractions and dependencies without a concrete need.

## Development

- Start in `src/index.ts` for bindings, `src/purempv.ts` for state and defaults,
  and `src/shared.ts` for shared data. Keep preview execution distinct from
  command text intended for the clipboard.
- Follow the [testing guide](docs/testing.md). Use Matt Pocock TDD for
  behavior changes. Characterize existing behavior through bindings first,
  then reproduce the defect with a failing test and make the smallest fix.
- Run `npm ci --ignore-scripts` and `npm run check`. Use `dist/main.js` for
  testing. Never replace a personal installation or use personal media in CI.
- Keep dependency upgrades separate from behavior changes. Update the lockfile
  together with the manifest and document user-visible changes in the README.

## Delivery

- Use one implementation issue per branch and PR. Sign Conventional Commits.
  Include `Closes #N`, behavior, checks, limitations and pending manual tests.
- Run CI on main and owner PRs from this repository. Require workflow approval
  for all external contributors and review fork changes manually. Keep the
  approval job independent of repository code.
- Add `needs-testing` after CI passes. Only the owner applies `tested` or
  `changes-requested`. Remove `tested` before pushing revisions. Before an
  explicitly authorized merge, match the recorded label event and SHA to the
  latest owner approval after the last head update. Require the same head,
  green checks, no conflicts and no later change request. Skip drafts and
  ambiguous evidence. Reopening a PR requires fresh approval.
- Reserve root `main.js` changes for approved [release preparation](docs/releases.md).
  Tags, releases and publication require separate explicit authorization.

## Agent skills

### Issue tracker

Use [GitHub Issues](docs/agents/issue-tracker.md) in `4ndrs/PureMPV`.

### Triage labels

Use the [five default triage labels](docs/agents/triage-labels.md).

### Domain docs

PureMPV has [one domain context](docs/agents/domain.md).
