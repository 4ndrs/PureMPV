import { loadPureMPV } from "./mpv";

const video = "https://stream.googlevideo.test/play?itag=137&part=a;b,c";
const audio = "https://stream.googlevideo.test/play?itag=140";
const alternate = "https://stream.googlevideo.test/play?itag=141";
const muxed = "https://stream.googlevideo.test/play?itag=18";
const field = (value: string) => `%${Buffer.byteLength(value)}%${value}`;
const source = (url: string, ...types: string[]) => [
  "!new_stream", "!no_clip", "!no_chapters",
  ...types.flatMap(type => [
    `!delay_open,media_type=${type},codec=${type === "video" ? "h264" : "aac"}`,
    `!track_meta,title=${field("音🎧;!new_stream,")},byterate=12500`,
  ]),
  field(url) + ",length=4",
].join(";");

// The current edition hides some tracks but retains their per-type IDs.
const catalog = "edl://" + [
  source("https://stream.googlevideo.test/play?itag=138", "video"),
  source(alternate, "audio"),
  source(muxed, "video", "audio"),
  source(video, "video"),
  source(audio, "audio"),
].join(";");
const playerFor = (
  streamOpenFilename = catalog,
  options: { mute?: boolean; copyStatus?: number } = {}
) => loadPureMPV({}, {
  ...options,
  path: "https://watch.youtube.test/watch?v=fixture",
  streamOpenFilename,
});

test("copy follows the selected YouTube tracks in source order across editions", () => {
  const player = playerFor();
  player.setTracks([
    { type: "audio", id: 1, selected: false },
    { type: "video", id: 3, selected: true },
    { type: "audio", id: 3, selected: true },
  ]);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${video}"  -i "${audio}"`);
});

test("preview and copy re-read track selection and use a shared muxed input once", () => {
  const player = playerFor();
  player.setTracks([
    { type: "video", id: 3, selected: true },
    { type: "audio", id: 1, selected: true },
  ]);
  player.press("ctrl+shift+w");
  expect(player.runs[0].slice(4)).toEqual([
    "-hide_banner", "-i", alternate, "-i", video,
    "-map", "0:a?", "-map", "0:v?", "-map", "1:a?", "-map", "1:v?",
  ]);
  player.setTracks([
    { type: "video", id: 2, selected: true },
    { type: "audio", id: 2, selected: true },
  ]);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${muxed}"`);
  player.press("ctrl+shift+w");
  expect(player.runs[1].slice(4)).toEqual([
    "-hide_banner", "-i", muxed, "-map", "0:a?", "-map", "0:v?",
  ]);
});

test("a partial muxed track selection stops both actions and leaves bindings usable", () => {
  const player = playerFor();
  player.setTracks([{ type: "video", id: 2, selected: true }]);
  player.press("ctrl+w");
  player.press("ctrl+shift+w");
  expect(player.copies).toEqual([]);
  expect(player.runs).toEqual([]);
  expect(player.messages.filter(m => m.includes("selected YouTube tracks"))).toHaveLength(2);
  player.press("ctrl+e");
  expect(player.shared).toMatchObject({ timestamps: { start: "00:00:00.000" } });
  player.setTracks([{ type: "video", id: 3, selected: true }]);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg -ss 00:00:00.000 -i "${video}"`);
});

test("inactive manifests count toward IDs but an active manifest cannot be copied", () => {
  const manifest = "https://manifest.googlevideo.test/api/manifest/hls_playlist";
  const player = playerFor("edl://" + source(manifest, "video") + ";" + source(video, "video"));
  player.setTracks([{ type: "video", id: 2, selected: true }]);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${video}"`);
  player.setTracks([{ type: "video", id: 1, selected: true }]);
  player.press("ctrl+w");
  player.press("ctrl+shift+w");
  expect(player.copies).toHaveLength(1);
  expect(player.runs).toEqual([]);
});

test.each([
  ["missing track selection", catalog, []],
  ["unknown ID", catalog, [{ type: "audio", id: 8, selected: true }]],
  ["external track", catalog, [{ type: "audio", id: 1, selected: true, external: true }]],
  ["incorrect byte count", catalog.replace("%" + video.length + "%", "%1%"), [{ type: "video", id: 3, selected: true }]],
  ["another segment", catalog + ";%4%more", [{ type: "video", id: 3, selected: true }]],
  ["unknown directive", catalog + ";!unsupported", [{ type: "video", id: 3, selected: true }]],
])("rejects a catalog with %s without exposing its contents", (_, stream, tracks) => {
  const player = playerFor(stream);
  player.setTracks(tracks);
  player.press("ctrl+w");
  player.press("ctrl+shift+w");
  expect(player.copies).toEqual([]);
  expect(player.runs).toEqual([]);
  expect(player.messages.join(" ")).not.toContain("googlevideo");
});

test("missing track declarations leave both actions idle and timestamps usable", () => {
  const player = playerFor(catalog.replace(/!delay_open,[^;]*;/g, ""));
  player.setTracks([
    { type: "video", id: 3, selected: true },
    { type: "audio", id: 3, selected: true },
  ]);
  player.press("ctrl+w");
  player.press("ctrl+shift+w");
  expect(player.copies).toEqual([]);
  expect(player.runs).toEqual([]);
  expect(player.messages.filter(m => m.includes("selected YouTube tracks"))).toHaveLength(2);
  player.press("ctrl+e");
  expect(player.shared).toMatchObject({ timestamps: { start: "00:00:00.000" } });
});

test.each(["abc;!delay_open", "abc;" + muxed])(
  "split streams ignore directive and URL text in a title (%s)",
  title => {
    const player = playerFor([
      `edl://!new_stream;!no_clip;!no_chapters;${field(audio)}`,
      `!new_stream;!no_clip;!no_chapters;${field(video)}`,
      `!global_tags,title=${field(title)}`,
    ].join(";"));
    player.press("ctrl+w");
    player.press("ctrl+shift+w");
    expect(player.copies[0].text).toBe(`ffmpeg  -i "${audio}"  -i "${video}"`);
    expect(player.runs[0].slice(4)).toEqual([
      "-hide_banner", "-i", audio, "-i", video,
      "-map", "0:a?", "-map", "0:v?", "-map", "1:a?", "-map", "1:v?",
    ]);
  }
);

test("an unrecognized track directive cannot fall back to ordinary split streams", () => {
  const player = playerFor(`edl://!new_stream;!delay_open_invalid;${field(audio)}`);
  player.press("ctrl+w");
  player.press("ctrl+shift+w");
  expect(player.copies).toEqual([]);
  expect(player.runs).toEqual([]);
});

test.each(["audio", "video"])(
  "orphaned muxed metadata after a missing %s declaration stops both actions",
  missing => {
    const combined = source(muxed, "video", "audio");
    const broken = combined.replace(new RegExp(`!delay_open,media_type=${missing},[^;]*;`), "");
    const player = playerFor(catalog.replace(combined, broken));
    const type = missing === "audio" ? "video" : "audio";
    player.setTracks([{ type, id: 2, selected: true }]);
    player.press("ctrl+w");
    player.press("ctrl+shift+w");
    expect(player.copies).toEqual([]);
    expect(player.runs).toEqual([]);
    expect(player.messages.join(" ")).not.toContain("googlevideo");
  }
);

test.each([
  ["file=" + field(audio), field(video)],
  ["file=" + field(audio), "file=" + field(video)],
  ["length=4,file=" + field(audio), "file=" + field(video) + ",start=0"],
])("split streams keep named file parameters %s and %s", (a, v) => {
  const player = playerFor(`edl://${a};!new_stream;${v};!global_tags,file=${field(muxed)}`);
  player.press("ctrl+w");
  player.press("ctrl+shift+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${audio}"  -i "${video}"`);
  expect(player.runs[0].slice(4)).toEqual([
    "-hide_banner", "-i", audio, "-i", video,
    "-map", "0:a?", "-map", "0:v?", "-map", "1:a?", "-map", "1:v?",
  ]);
});

test("query escapes in named and unnamed URLs stay literal", () => {
  const a = "https://a.googlevideo.test/a?sig=%2F";
  const v = "https://v.googlevideo.test/v?sig=%20";
  const player = playerFor(`edl://file=${a};!new_stream;${v}`);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${a}"  -i "${v}"`);
});

const audioOnly = [{ type: "audio", id: 3, selected: true }];
const videoOnly = [{ type: "video", id: 3, selected: true }];

const saveCrop = (player: ReturnType<typeof playerFor>) => {
  player.move(50, 30);
  player.press("c");
  player.move(210, 120);
  player.press("c");
};

test("standalone audio keeps ordinary copy and preview until a crop is confirmed", () => {
  const player = playerFor();
  player.setTracks(audioOnly);
  for (const drawing of [false, true]) {
    if (drawing) {
      player.press("c");
      player.move(210, 120);
    }
    player.press("ctrl+w");
    player.press("ctrl+shift+w");
    const command = `ffmpeg  -i "${audio}"`;
    expect(player.copies.at(-1)?.text).toBe(command);
    expect(player.messages.slice(-2)).toEqual([
      `Copied to primary: ${command}`, "Processing preview",
    ]);
    expect(player.runs.at(-1)?.slice(4)).toEqual([
      "-hide_banner", "-i", audio, "-map", "0:a?", "-map", "0:v?",
    ]);
  }
});

test("muted copy skips the saved crop only for standalone audio", () => {
  const player = playerFor(catalog, { mute: true });
  player.setTracks(videoOnly);
  saveCrop(player);
  player.press("ctrl+e");
  const saved = player.shared;
  player.setTracks(audioOnly);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg -ss 00:00:00.000 -i "${audio}"`);
  expect(player.messages.at(-1)).toBe(
    "Command copied to primary. Audio only. Saved crop skipped."
  );
  player.setTracks(videoOnly);
  player.press("ctrl+w");
  expect(player.copies[1].text).toBe(
    `ffmpeg -ss 00:00:00.000 -i "${video}" -lavfi crop=320:180:100:60`
  );
  expect(player.shared).toEqual(saved);
});

test("preview skips the saved crop for audio and restores it when video returns", () => {
  const player = playerFor();
  player.setTracks(videoOnly);
  saveCrop(player);
  const saved = player.shared;
  player.setTracks(audioOnly);
  player.press("ctrl+shift+w");
  expect(player.runs[0].slice(4)).toEqual([
    "-hide_banner", "-i", audio, "-map", "0:a?", "-map", "0:v?",
  ]);
  expect(player.messages.at(-1)).toMatch(/audio only.*crop skipped/i);
  player.setTracks([...videoOnly, ...audioOnly]);
  player.press("ctrl+shift+w");
  expect(player.runs[1].slice(4)).toEqual([
    "-hide_banner", "-i", video, "-i", audio,
    "-map", "0:a?", "-map", "1:a?", "-lavfi", "crop=320:180:100:60",
  ]);
  expect(player.messages.at(-1)).toBe("Processing preview");
  player.setTracks(audioOnly);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${audio}"`);
  expect(player.shared).toEqual(saved);
});

test("muted audio cannot preview with or without a crop and video stays muted", () => {
  const player = playerFor(catalog, { mute: true });
  player.setTracks(audioOnly);
  player.press("ctrl+shift+w");
  expect(player.runs).toEqual([]);
  expect(player.messages.at(-1)).toMatch(/unmute.*audio only/i);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${audio}"`);

  player.setTracks(videoOnly);
  saveCrop(player);
  player.setTracks(audioOnly);
  player.press("ctrl+shift+w");
  expect(player.runs).toEqual([]);
  expect(player.messages.at(-1)).toMatch(/unmute.*audio only/i);
  player.setTracks([
    { type: "audio", id: 2, selected: true },
    { type: "video", id: 2, selected: true },
  ]);
  player.press("ctrl+shift+w");
  expect(player.runs[0].slice(4)).toEqual([
    "-hide_banner", "-i", muxed, "-map", "0:a?", "-lavfi", "crop=320:180:100:60", "-an",
  ]);
});

test("failed audio copy reports the helper error instead of a crop notice", () => {
  const player = playerFor(catalog, { copyStatus: 7 });
  player.setTracks(videoOnly);
  saveCrop(player);
  player.setTracks(audioOnly);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(`ffmpeg  -i "${audio}"`);
  expect(player.messages.at(-1)).toBe("Copy failed: xclip exited with status 7.");
});

test("muted audio from a partial muxed selection still fails resolution", () => {
  const player = playerFor(catalog, { mute: true });
  player.setTracks(videoOnly);
  saveCrop(player);
  player.setTracks([{ type: "audio", id: 2, selected: true }]);
  player.press("ctrl+w");
  player.press("ctrl+shift+w");
  expect(player.copies).toEqual([]);
  expect(player.runs).toEqual([]);
  expect(player.messages.slice(-2)).toEqual([
    expect.stringContaining("selected YouTube tracks"),
    expect.stringContaining("selected YouTube tracks"),
  ]);
});

test.each([audio, `edl://${field(audio)}`])(
  "without format declarations %s keeps the original crop and mute behavior",
  stream => {
    const player = playerFor(stream, { mute: true });
    player.setTracks(audioOnly);
    saveCrop(player);
    player.press("ctrl+w");
    player.press("ctrl+shift+w");
    expect(player.copies[0].text).toBe(`ffmpeg  -i "${audio}" -lavfi crop=320:180:100:60`);
    expect(player.runs[0].slice(4)).toEqual([
      "-hide_banner", "-i", audio, "-map", "0:a?", "-lavfi", "crop=320:180:100:60", "-an",
    ]);
  }
);
