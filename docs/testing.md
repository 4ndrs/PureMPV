# Testing PureMPV

Use a separate worktree outside your mpv configuration on Linux or macOS.
Use the Node.js version in [`.nvmrc`](../.nvmrc) with its bundled npm.

```sh
npm ci --ignore-scripts
npm run check
```

This runs ESLint, TypeScript, Rollup and Jest. `npm test` rebuilds the script
in `dist/main.js` and runs the tests. The checked-in `main.js` should stay
unchanged. Both `npm run build` and `npm run dev` write to the root bundle.

PureMPV disables Watchman in its Jest configuration. This keeps test discovery
from registering a watch on a parent directory when a source archive has no
Git metadata.

Run `npm run lint` to check TypeScript files in `src/` and `tests/`, including
`tests/integration.mts`. The [ESLint configuration](../eslint.config.mjs) applies
the recommended JavaScript and TypeScript rules. To inspect the rules for the
integration suite, run `npx eslint --print-config tests/integration.mts`.

## Characterization tests

Each test loads the development bundle into a fresh [simulated mpv
host](../tests/mpv.ts) and drives registered keys. The host supplies a synthetic
path, playback time and pointer events. It captures subprocess requests without
running any clipboard utility or accessing personal media.

- [PureMode](../tests/pure-mode.test.ts) checks binding names, custom keys,
  toggling, shared timestamps and exact command text, including whitespace.
- [Preview](../tests/preview.test.ts) checks stream inputs and mappings, seeking
  order, mute, crop filters and the separate command copied to the clipboard.
- [YouTube](../tests/youtube.test.ts) checks track selection changes, hidden editions,
  shared inputs and safe rejection of ambiguous or unsupported catalogs.
- [Clipboard](../tests/clipboard.test.ts) checks session hints, helper
  preference and fallback, explicit overrides, selection arguments and copy
  failures without retries. The simulated host
  completes copies immediately. The real mpv tests cover callback timing.
- [Crop](../tests/crop.test.ts) uses a 1920×1080 video in a 960×540 window by
  default. It checks all four drag directions, crossing the starting point
  on either or both axes, scaling, black bars, rounding, reset and the shared
  cropbox.

To run just one suite, use `npm test -- tests/crop.test.ts`. Use
`npm test -- --listTests` to check that Jest discovers the five `.test.ts`
suites and leaves `integration.mts` to Node.

Jest 30 and its coverage tooling request older versions of
[`glob`](https://github.com/advisories/GHSA-ph72-6qx5-m2gq) and
[`minimatch`](https://github.com/advisories/GHSA-c859-jr93-m5j4) with known
issues. The npm overrides in [package.json](../package.json) select patched
versions. When upgrading Jest or `test-exclude`, try removing the overrides.
Check `npm ls glob minimatch`, `npm audit`, test discovery and
`npm test -- --coverage --coverageDirectory=dist/coverage` before dropping them.
This coverage check exercises the reporter on the simulated host. It does
not measure the script loaded in the separate JavaScript context.

## Real mpv integration

After the clean install, put mpv and FFmpeg on PATH and run the following
command with the same Node.js version. Use an mpv build with JavaScript
(MuJS), JSON IPC and `user-data` support. FFmpeg needs the lavfi color source,
FFV1 encoder and Matroska muxer. The preview tests also use `/bin/bash`.

```sh
npm run test:integration
```

This rebuilds `dist/main.js` and runs [fifteen tests](../tests/integration.mts)
in real mpv. CI runs them on Linux and macOS after `npm run check`. The
fast Jest suite still works without either media tool.

1. With default settings, Ctrl+E at 10 and 25 seconds must update
   `user-data/PureMPV`. Ctrl+W must send the exact FFmpeg command to the
   primary selection. A third Ctrl+E must restore the null timestamps.
2. With script options overriding PureMode, the copy key and the selection,
   F8 must send just the path to the clipboard selection.
3. A helper reads the exact command and exits with status 7. PureMPV must
   report the failure without printing a success message.
4. Removing the helper after detection must produce an installation error.
5. While a helper waits, Ctrl+E must still update shared data. After it exits
   successfully, PureMPV must confirm the copy even while its child stays alive.
6. Ctrl+Shift+W passes a filename containing spaces, quotes, a dollar sign,
   backticks and backslashes through Bash. Private stand-ins for FFmpeg and the
   second mpv record argument boundaries and verify the pipe and loop option.
7. For a synthetic YouTube stream, Ctrl+W and Ctrl+Shift+W must preserve the
   full audio and video URLs in order, and Ctrl+E must still update shared
   timestamps. A prelude in the disposable bundle supplies only `path` and
   `stream-open-filename` while mpv plays the local clip. The video URL exceeds
   5 KiB to exercise MuJS regex limits without contacting a media server.
8. With a synthetic track list and a YouTube catalog, MuJS must skip a hidden
   video track, read UTF-8 byte lengths and preserve delimiters in the selected
   URL through copy and preview. Ctrl+E must still work afterward.
9. With all three helpers on PATH and no session hints, Ctrl+W must use xclip.
10. With wl-copy and pbcopy, Ctrl+W must use wl-copy.
11. With only pbcopy, Ctrl+W must use the clipboard. All three detection
    cases check for quiet startup, exact arguments, input and confirmation.
12. A non-executable xclip must not mask wl-copy on a PATH containing spaces.
13. If a later PATH directory contains an executable xclip, it must still
    take priority over wl-copy despite an earlier non-executable xclip.
14. With no helper on PATH, startup must report one error explaining how
    to make a utility available.
15. With both `WAYLAND_DISPLAY` and `DISPLAY` set and both Linux helpers
    installed, Ctrl+W must use wl-copy with `--primary` and leave xclip unused.

The catalog tests count IDs separately for audio and video across all
`!delay_open` declarations, including hidden editions. To check a different
mpv version, compare selected track IDs with the full stock hook EDL after
changing audio tracks and video editions. Keep live URLs out of logs.

Each test creates a short synthetic clip in a private temporary directory
and installs only the disposable clipboard helpers needed for that case.
mpv uses null outputs, ignores installed scripts and configuration, and
receives keypresses over a private inherited
file descriptor. Its PATH contains only the test helpers. The tests fail if
a required tool is missing, a process times out or an expected result never
arrives. The player exits when the IPC connection closes.

A detached helper can return status zero to mpv before it finishes. PureMPV
waits asynchronously for the foreground utility and redirects its output so
background clipboard owners cannot hold mpv's pipes open. Later failures in
those background processes are invisible to mpv.

Preview playback, graphical crop interaction and real desktop clipboard
integration still need manual verification.

## Manual checks

Use a synthetic clip longer than 25 seconds in an isolated mpv profile with
only the candidate script loaded. Record the full commit, bundle digest, mpv
version, platform, results and any gaps. Use disposable clipboard helpers for
automation. Coordinate real desktop checks with the maintainer.

1. Pause at 10 seconds, press Ctrl+E, seek to 25 seconds and press Ctrl+E
   again. Expect start and end messages. Ctrl+W should copy a command with
   `-ss` and `-to` before the quoted input. Ctrl+E again resets both times.
2. Press `c` near the center, move up and left, then down and right past the
   starting point. Check that the border follows the pointer while the first
   corner stays fixed. Press `c` again to set the crop. Press Ctrl+W and check for
   `-lavfi crop=w:h:x:y` in the copied command. Press `c` again to clear it.
3. Switch PureMode off with Ctrl+P. Ctrl+W should copy the path alone.
   Check the chosen Linux selection or the macOS clipboard.
4. Turn PureMode back on with Ctrl+P. For preview changes, use a synthetic
   clip with spaces, quotes and a literal dollar sign in its name. Set a start,
   end and crop, then press Ctrl+Shift+W. Check the selected segment plays in
   a second mpv with the expected crop and mute state. Close the preview and
   check that the original player is still usable.
5. For changes to shared data, read `user-data/PureMPV` through mpv IPC
   before selection, after each change and after reset. Compare with the
   [documented shape](../README.md#shared-data-api).

For workflow changes check that CI runs on both platforms without publishing.
After an owner verdict, verify the recorded head SHA and stale label removal
on the next revision. Never create a tag or release as a test.
