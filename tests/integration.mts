import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import type { Duplex } from "node:stream";
import { test, type after } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

const emptyCrop = { w: null, h: null, x: null, y: null };

test("mpv shares PureMode timestamps, copies the command and resets", async (t) => {
  const { command, property, timestamps, clipboard, clip } =
    await startPlayer(t);

  await command("seek", 10, "absolute+exact");
  await property("time-pos", 10);
  await command("keypress", "ctrl+e");
  await timestamps("00:00:10.000", null);
  await command("seek", 25, "absolute+exact");
  await property("time-pos", 25);
  await command("keypress", "ctrl+e");
  await timestamps("00:00:10.000", "00:00:25.000");
  assert.equal(clipboard(), undefined);

  await command("keypress", "ctrl+w");
  const expected = `-selection\nprimary\nffmpeg -ss 00:00:10.000 -to 00:00:25.000 -i "${clip}"`;
  await expectEventually(clipboard, expected, "clipboard");
  await command("keypress", "ctrl+e");
  await timestamps(null, null);
  assert.equal(clipboard(), expected);
});

test("mpv honors a remapped key and clipboard selection outside PureMode", async (t) => {
  const { command, clipboard, clip } = await startPlayer(t, [
    "PureMPV-pure_mode=no",
    "PureMPV-key_file_path=F8",
    "PureMPV-selection=clipboard",
  ]);
  await command("keypress", "F8");
  await expectEventually(
    clipboard,
    "-selection\nclipboard\n" + clip,
    "raw path"
  );
});

test("a clipboard helper can read the command and still fail", async (t) => {
  const { command, clip, clipboard, hasMessage } = await startPlayer(t);
  writeFileSync(join(dirname(clip), "xclip"), `#!/bin/sh
/bin/cat > "$HOME/clipboard"
exit 7
`);

  await command("keypress", "ctrl+w");
  await expectEventually(clipboard, `ffmpeg -i "${clip}"`, "helper input");
  await expectEventually(
    () => hasMessage("xclip exited with status 7"),
    true,
    "copy failure"
  );
  assert(!hasMessage("Copied to"));
});

test("a missing clipboard helper reports a startup error", async (t) => {
  const { command, clip, hasMessage } = await startPlayer(t);
  rmSync(join(dirname(clip), "xclip"));
  await command("keypress", "ctrl+w");
  await expectEventually(
    () => hasMessage("verify your xclip installation"),
    true,
    "missing xclip"
  );
  assert(!hasMessage("Copied to"));
});

test("copy stays responsive and reports success while a background owner lives", async (t) => {
  const { command, clip, hasMessage, timestamps } = await startPlayer(t);
  const dir = dirname(clip);
  // Hold the helper until a second binding responds, then leave a child
  // holding the selection and its inherited file descriptors.
  writeFileSync(join(dir, "xclip"), `#!/bin/sh
/bin/cat > /dev/null
wait_for() {
  count=0
  while [ -d "$HOME" ] && [ ! -f "$HOME/$1" ] && [ "$count" -lt 200 ]; do
    /bin/sleep 0.05
    count=$((count + 1))
  done
}
: > "$HOME/started"
wait_for release
wait_for stop &
exit 0
`);
  try {
    await command("keypress", "ctrl+w");
    await expectEventually(
      () => existsSync(join(dir, "started")),
      true,
      "helper startup"
    );
    await command("keypress", "ctrl+e");
    await timestamps("00:00:00.000", null);
    assert(!hasMessage("Copied to"));

    writeFileSync(join(dir, "release"), "");
    await expectEventually(
      () => hasMessage("Copied to primary:"),
      true,
      "copy confirmation while the background owner is running"
    );
  } finally {
    writeFileSync(join(dir, "release"), "");
    writeFileSync(join(dir, "stop"), "");
  }
});

test("preview passes the literal filename to FFmpeg and pipes it to looping mpv", async (t) => {
  const { command, clip } = await startPlayer(
    t,
    [],
    "Test 'clip' \"A\" $HOME `` \\\\.mkv"
  );
  const expectPreview = recordPreview(clip);
  await command("keypress", "ctrl+shift+w");
  await expectPreview(["-i", clip, "-map", "0:a?", "-map", "0:v?"]);
});

test("long YouTube streams survive copy and preview in MuJS", async (t) => {
  const audio = "https://audio.googlevideo.test/videoplayback?itag=140&sig=three%2Ffour";
  const video = "https://video.googlevideo.test/videoplayback?itag=137&sig=" +
    "abc%2F12".repeat(640) + "&end=video";
  const stream = [
    `edl://!new_stream;!no_clip;!no_chapters;%${audio.length}%${audio}`,
    `!new_stream;!no_clip;!no_chapters;%${video.length}%${video}`,
    "!global_tags,title=%25%Synthetic video and audio",
  ].join(";");
  const { command, clipboard, clip, timestamps } =
    await startPlayer(t, [], undefined, stream);
  const expectPreview = recordPreview(clip);

  await command("keypress", "ctrl+w");
  await expectEventually(
    clipboard,
    `-selection\nprimary\nffmpeg  -i "${audio}"  -i "${video}"`,
    "stream command"
  );
  await command("keypress", "ctrl+shift+w");
  await expectPreview([
    "-i", audio, "-i", video,
    "-map", "0:a?", "-map", "0:v?", "-map", "1:a?", "-map", "1:v?",
  ]);
  await command("keypress", "ctrl+e");
  await timestamps("00:00:00.000", null);
});

test("MuJS reads byte-counted YouTube tracks across hidden editions", async (t) => {
  const title = "音🎧;!new_stream";
  const video = "https://video.googlevideo.test/videoplayback?part=a;b,c";
  const stream = [
    "edl://!new_stream;!delay_open,media_type=video,codec=h264",
    "!track_meta,program_id=0;%27%https://inactive.test/video",
    "!new_stream;!delay_open,media_type=video,codec=h264",
    `!track_meta,title=%${Buffer.byteLength(title)}%${title},program_id=1`,
    `%${video.length}%${video},length=4`,
  ].join(";");
  const { command, clipboard, clip, timestamps } = await startPlayer(t, [], undefined, stream, [
    { type: "video", id: 2, selected: true },
  ]);
  const expectPreview = recordPreview(clip);
  await command("keypress", "ctrl+w");
  await expectEventually(clipboard, `-selection\nprimary\nffmpeg  -i "${video}"`, "selected input");
  await command("keypress", "ctrl+shift+w");
  await expectPreview(["-i", video, "-map", "0:a?", "-map", "0:v?"]);
  await command("keypress", "ctrl+e");
  await timestamps("00:00:00.000", null);
});

function recordPreview(clip: string) {
  const dir = dirname(clip);
  const output = join(dir, "preview");
  // Exercise the real Bash pipeline with two private argument recorders.
  symlinkSync("/bin/bash", join(dir, "bash"));
  writeFileSync(join(dir, "ffmpeg"), "#!/bin/sh\nprintf '%s\\0' \"$@\"\n", {
    mode: 0o700,
  });
  writeFileSync(
    join(dir, "mpv"),
    `#!/bin/sh
{ printf '%s\\0' "$@"; /bin/cat; } > "$HOME/preview"
`,
    { mode: 0o700 }
  );

  return (args: string[]) => {
    const expected = [
      "-", "--loop",
      "-hide_banner", ...args,
      "-map_metadata", "-1", "-map_chapters", "-1", "-f", "matroska",
      "-c:v", "libx264", "-preset", "ultrafast", "-",
    ];
    return expectEventually(
      () => (existsSync(output) ? readFileSync(output, "utf8") : undefined),
      expected.join("\0") + "\0",
      "preview arguments"
    );
  };
}

async function expectEventually(
  read: () => unknown,
  expected: unknown,
  label: string
) {
  const deadline = Date.now() + 5000;
  let actual;
  do {
    actual = await read();
    if (isDeepStrictEqual(actual, expected)) return;
    await delay(20);
  } while (Date.now() < deadline);
  assert.deepEqual(actual, expected, `Timed out waiting for ${label}`);
}

async function startPlayer(
  t: { after: typeof after },
  options: string[] = [],
  filename = "Test clip.mkv",
  stream?: string,
  tracks?: { type: string; id: number; selected: boolean }[]
) {
  const dir = mkdtempSync(join(tmpdir(), "purempv-"));
  const clip = join(dir, filename);
  const script = join(dir, "PureMPV.js");
  const output = join(dir, "clipboard");
  const env = { HOME: dir, TMPDIR: dir, PATH: ".", LC_ALL: "C" };
  let stop = () => Promise.resolve();
  t.after(async () => {
    try {
      await stop();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Resolve tools before restricting mpv's PATH to the disposable clipboard.
  const mpv = process.env.PATH?.split(":")
    .map((bin) => resolve(bin, "mpv"))
    .find(existsSync);
  assert(mpv, "Install mpv with JavaScript support and put it on PATH");
  execFileSync(
    "ffmpeg",
    [
      "-nostdin",
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=size=160x90:rate=5:duration=30",
      "-c:v",
      "ffv1",
      clip,
    ],
    {
      cwd: dir,
      env: { ...env, PATH: process.env.PATH },
      timeout: 15000,
      killSignal: "SIGKILL",
    }
  );
  // Play the local clip and supply synthetic stream properties to PureMPV.
  const prelude = stream ? `"use strict";
  (function (get, native) {
    mp.get_property_native = function (key) {
      if (key === "track-list" && ${!!tracks}) return ${JSON.stringify(tracks)};
      return native.apply(mp, arguments);
    };
    mp.get_property = function (key) {
      if (key === "path") return "https://www.youtube.test/watch?v=example";
      if (key === "stream-open-filename") return ${JSON.stringify(stream)};
      return get.apply(mp, arguments);
    };
  })(mp.get_property, mp.get_property_native);\n` : "";
  writeFileSync(script, prelude + readFileSync("dist/main.js", "utf8"));
  writeFileSync(
    join(dir, "xclip"),
    `#!/bin/sh
[ "$1" = "-version" ] && exit 0
{ printf '%s\\n' "$@"; /bin/cat; } >> "$HOME/clipboard"
`,
    { mode: 0o700 }
  );

  // fd 3 is a private, full-duplex IPC connection. Closing it tells mpv to quit.
  const child = spawn(
    mpv,
    [
      "--no-config",
      "--load-scripts=no",
      "--no-osc",
      "--no-input-terminal",
      "--no-input-media-keys",
      "--vo=null",
      "--ao=null",
      "--pause",
      "--msg-level=all=warn,PureMPV=info",
      "--input-ipc-client=fd://3",
      "--script=" + script,
      ...(options.length ? ["--script-opts=" + options.join(",")] : []),
      clip,
    ],
    {
      cwd: dir,
      env,
      stdio: ["ignore", "pipe", "inherit", "pipe"],
      timeout: 20000,
      killSignal: "SIGKILL",
    }
  );
  await once(child, "spawn");
  const messages: string[] = [];
  assert(child.stdout);
  createInterface({ input: child.stdout }).on("line", (line) =>
    messages.push(line)
  );
  const ipc = child.stdio[3] as Duplex;
  const closed = once(child, "close");
  stop = async () => {
    ipc.end();
    const [code, signal] = await closed;
    assert.equal(code, 0, `mpv exited with ${signal ?? code}`);
  };

  const command = connect(ipc);
  function property(name: string, value: unknown) {
    return expectEventually(() => command("get_property", name), value, name);
  }
  async function timestamps(start: string | null, end: string | null) {
    await property("user-data/PureMPV", {
      cropbox: emptyCrop,
      timestamps: { start, end },
    });
  }

  await property("time-pos", 0);
  await timestamps(null, null);
  return {
    command,
    property,
    timestamps,
    clip,
    hasMessage: (text: string) => messages.some((line) => line.includes(text)),
    clipboard: () =>
      existsSync(output) ? readFileSync(output, "utf8") : undefined,
  };
}

function connect(ipc: Duplex) {
  const responses = createInterface({ input: ipc })[Symbol.asyncIterator]();
  let request = 0;
  return async function command(...args: (string | number)[]) {
    const id = ++request;
    ipc.write(JSON.stringify({ command: args, request_id: id }) + "\n");
    for (;;) {
      const line = await responses.next();
      assert(
        !line.done,
        "mpv stopped or timed out waiting for " + args.join(" ")
      );
      const reply = JSON.parse(line.value);
      if (reply.request_id !== id) continue; // Ignore asynchronous mpv events.
      if (reply.error === "property unavailable") return undefined;
      assert.equal(reply.error, "success", args.join(" ") + ": " + reply.error);
      return reply.data;
    }
  };
}
