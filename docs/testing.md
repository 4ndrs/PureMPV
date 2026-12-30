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

## Characterization tests

Each test loads the development bundle into a fresh [simulated mpv
host](../tests/mpv.ts) and drives registered keys. The host supplies a synthetic
path, playback time and pointer events. It captures subprocess requests without
running any clipboard utility or accessing personal media.

- [PureMode](../tests/pure-mode.test.ts) checks binding names, custom keys,
  toggling, shared timestamps and exact command text, including whitespace.
- [Clipboard](../tests/clipboard.test.ts) checks detection order, selection
  arguments and a simulated startup failure. The host returns status 0 for
  available utilities and -3 for missing ones. It does not check the system PATH.
- [Crop](../tests/crop.test.ts) uses a 1920×1080 video in a 960×540 window by
  default. It checks all four drag directions, scaling, black bars, rounding,
  reset and the cropbox shared with other scripts.

To run just one suite, use `npm test -- tests/crop.test.ts`. Real mpv option
parsing, event timing, overlay rendering and desktop integration still need
separate verification. Preview registration is covered without launching
FFmpeg or a second player.

## Manual checks

Use a synthetic clip longer than 25 seconds in an isolated mpv profile with
only the candidate script loaded. Record the full commit, bundle digest, mpv
version, platform, results and any gaps. Use disposable clipboard helpers for
automation. Coordinate real desktop checks with the maintainer.

1. Pause at 10 seconds, press Ctrl+E, seek to 25 seconds and press Ctrl+E
   again. Expect start and end messages. Ctrl+W should copy a command with
   `-ss` and `-to` before the quoted input. Ctrl+E again resets both times.
2. Press `c` at one corner and move to the opposite corner. Check the overlay,
   then press `c` again to set the crop. Press Ctrl+W and check for
   `-lavfi crop=w:h:x:y` in the copied command. Press `c` again to clear it.
3. Switch PureMode off with Ctrl+P. Ctrl+W should copy the path alone.
   Check the chosen Linux selection or the macOS clipboard.
4. For changes to shared data, read `user-data/PureMPV` through mpv IPC
   before selection, after each change and after reset. Compare with the
   [documented shape](../README.md#shared-data-api).

For workflow changes check that CI runs on both platforms without publishing.
After an owner verdict, verify the recorded head SHA and stale label removal
on the next revision. Never create a tag or release as a test.
