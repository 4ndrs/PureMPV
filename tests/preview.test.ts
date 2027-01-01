import { loadPureMPV } from "./mpv";

const video = "https://video.googlevideo.test/play?id=12&token=$video";
const audio = "https://audio.googlevideo.test/play?id=34&token=$audio";
const stream = {
  path: "https://www.youtube.com/watch?v=example",
  streamOpenFilename: `edl://${video};${audio}`,
};

test("copying stream inputs keeps the original command text and spacing", () => {
  const player = loadPureMPV({}, stream);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${video}"  -i "${audio}"`);

  player.seek(10);
  player.press("ctrl+e");
  player.press("ctrl+w");
  expect(player.copies[1].text).toBe(
    `ffmpeg -ss 00:00:10.000 -i "${video}" -ss 00:00:10.000 -i "${audio}"`
  );
});

test("copy skips unrelated streams and keeps only the HTTP URL on its line", () => {
  const url = "http://video.googlevideo.test/play?id=12";
  const player = loadPureMPV({}, {
    path: stream.path,
    streamOpenFilename: `edl://https://other.test/skip;%${url.length}%${url}\r\nmetadata`,
  });
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${url}"`);
});

test("preview seeks each stream separately and maps both inputs in order", () => {
  const player = loadPureMPV({}, stream);
  player.seek(10);
  player.press("ctrl+e");
  player.seek(25);
  player.press("ctrl+e");
  player.press("ctrl+shift+w");

  const [bash, flag, pipeline, , ...args] = player.runs[0];
  expect([bash, flag]).toEqual(["bash", "-c"]);
  expect(pipeline).not.toContain(video);
  expect(pipeline).not.toContain(audio);
  expect(args).toEqual([
    "-hide_banner",
    "-ss", "00:00:10.000", "-to", "00:00:25.000", "-i", video,
    "-ss", "00:00:10.000", "-to", "00:00:25.000", "-i", audio,
    "-map", "0:a?", "-map", "0:v?",
    "-map", "1:a?", "-map", "1:v?",
  ]);
});

test("muted cropped preview preserves output seeking and ignores clipboard options", () => {
  const player = loadPureMPV(
    { input_seeking: false, executable: "custom", ffmpeg_params: "out.mkv" },
    { mute: true }
  );
  player.move(50, 30);
  player.press("c");
  player.move(210, 120);
  player.press("c");
  player.seek(8);
  player.press("ctrl+shift+e");
  player.press("ctrl+shift+w");

  // Skip bash, -c, the fixed pipeline and its $0 name.
  expect(player.runs[0].slice(4)).toEqual([
    "-hide_banner", "-i", "/media/Test clip.mkv", "-to", "00:00:08.000",
    "-map", "0:a?", "-lavfi", "crop=320:180:100:60", "-an",
  ]);
  expect(player.copies).toEqual([]);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(
    'custom -i "/media/Test clip.mkv" -to 00:00:08.000 -lavfi crop=320:180:100:60 out.mkv'
  );
});

describe.each([
  [video, audio],
  [audio, video],
])("output seeking with %s first", (first, second) => {
  const sources = { ...stream, streamOpenFilename: `edl://${first};${second}` };

  test("no marks preserve command spacing and preview mappings", () => {
    const player = loadPureMPV({ input_seeking: false }, sources);
    player.press("ctrl+w");
    player.press("ctrl+shift+w");
    expect(player.copies[0].text).toBe(`ffmpeg -i "${first}"  -i "${second}"`);
    expect(player.runs[0].slice(4)).toEqual([
      "-hide_banner", "-i", first, "-i", second,
      "-map", "0:a?", "-map", "0:v?",
      "-map", "1:a?", "-map", "1:v?",
    ]);
  });

  test.each([
    { start: "00:00:10.000", end: null, args: ["-ss", "00:00:10.000"] },
    { start: null, end: "00:00:25.000", args: ["-to", "00:00:25.000"] },
    {
      start: "00:00:10.000",
      end: "00:00:25.000",
      args: ["-ss", "00:00:10.000", "-to", "00:00:25.000"],
    },
  ])("seeks once after both inputs for $start to $end", ({ start, end, args }) => {
    const player = loadPureMPV({ input_seeking: false }, sources);
    if (start) {
      player.seek(10);
      player.press("ctrl+e");
    }
    if (end) {
      player.seek(25);
      player.press("ctrl+shift+e");
    }
    player.press("ctrl+w");
    expect(player.copies[0].text).toBe(
      `ffmpeg -i "${first}" -i "${second}" ${args.join(" ")}`
    );
    player.press("ctrl+shift+w");
    expect(player.runs[0].slice(4)).toEqual([
      "-hide_banner", "-i", first, "-i", second, ...args,
      "-map", "0:a?", "-map", "0:v?",
      "-map", "1:a?", "-map", "1:v?",
    ]);
    expect(player.shared).toStrictEqual({
      cropbox: { w: null, h: null, x: null, y: null },
      timestamps: { start, end },
    });
  });
});
