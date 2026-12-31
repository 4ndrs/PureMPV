import { loadPureMPV } from "./mpv";

const emptyCrop = { w: null, h: null, x: null, y: null };

test("PureMode shares timestamps, copies the FFmpeg command and resets", () => {
  const player = loadPureMPV();
  const expectSharedTimestamps = (start: string | null, end: string | null) => {
    expect(player.shared).toStrictEqual({
      cropbox: emptyCrop,
      timestamps: { start, end },
    });
  };

  expectSharedTimestamps(null, null);
  player.seek(10);
  player.press("ctrl+e");
  expectSharedTimestamps("00:00:10.000", null);
  player.seek(25);
  player.press("ctrl+e");
  expectSharedTimestamps("00:00:10.000", "00:00:25.000");
  expect(player.copies).toEqual([]);

  player.press("ctrl+w");
  expect(player.copies).toEqual([
    {
      args: ["xclip", "-selection", "primary"],
      text: 'ffmpeg -ss 00:00:10.000 -to 00:00:25.000 -i "/media/Test clip.mkv"',
    },
  ]);
  player.press("ctrl+e");
  expectSharedTimestamps(null, null);
  player.press("ctrl+w");
  expect(player.copies[1].text).toBe('ffmpeg -i "/media/Test clip.mkv"');
});

test("turning PureMode off copies raw values and preserves the start on return", () => {
  const player = loadPureMPV();
  const common = {
    "get-file-path": "ctrl+w",
    "get-timestamp": "ctrl+e",
    "get-crop": "c",
    "toggle-puremode": "ctrl+p",
  };
  const enabled = {
    ...common,
    "generate-preview": "ctrl+shift+w",
    "set-endtime": "ctrl+shift+e",
  };

  expect(player.keys).toEqual(enabled);
  player.seek(62.125);
  player.press("ctrl+e");
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(
    'ffmpeg -ss 00:01:02.125 -i "/media/Test clip.mkv"'
  );

  player.press("ctrl+p");
  expect(player.keys).toEqual(common);
  player.seek(3661.875);
  player.press("ctrl+e");
  expect(player.copies[1].text).toBe("01:01:01.875");
  player.press("ctrl+w");
  expect(player.copies[2].text).toBe("/media/Test clip.mkv");
  expect(player.shared).toStrictEqual({
    cropbox: emptyCrop,
    timestamps: { start: "00:01:02.125", end: null },
  });

  player.press("ctrl+p");
  expect(player.keys).toEqual(enabled);
  player.press("ctrl+e");
  player.press("ctrl+w");
  expect(player.copies[3].text).toBe(
    'ffmpeg -ss 00:01:02.125 -to 01:01:01.875 -i "/media/Test clip.mkv"'
  );
});

test("Ctrl+Shift+E sets an end without a start and can replace it", () => {
  const player = loadPureMPV();
  player.seek(8);
  player.press("ctrl+shift+e");
  expect(player.shared).toStrictEqual({
    cropbox: emptyCrop,
    timestamps: { start: null, end: "00:00:08.000" },
  });
  player.seek(9.25);
  player.press("ctrl+shift+e");
  expect(player.copies).toEqual([]);
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(
    'ffmpeg -to 00:00:09.250 -i "/media/Test clip.mkv"'
  );
});

test("configured keys enable PureMode and copy an output-seeking command", () => {
  const player = loadPureMPV({
    pure_mode: false,
    key_file_path: "f",
    key_timestamp: "s",
    key_timestamp_end: "e",
    key_crop: "x",
    key_pure_mode: "p",
    key_preview: "v",
    executable: "custom-ffmpeg",
    input_seeking: false,
    ffmpeg_params: '-an "output file.mkv"',
  });
  const common = {
    "get-file-path": "f",
    "get-timestamp": "s",
    "get-crop": "x",
    "toggle-puremode": "p",
  };
  expect(player.keys).toEqual(common);
  player.press("f");
  expect(player.copies[0].text).toBe("/media/Test clip.mkv");

  player.press("p");
  expect(player.keys).toEqual({
    ...common,
    "generate-preview": "v",
    "set-endtime": "e",
  });
  player.seek(0);
  player.press("s");
  player.seek(7);
  player.press("e");
  player.press("f");
  // Without a crop the current command leaves two spaces before the parameters.
  expect(player.copies[1].text).toBe(
    'custom-ffmpeg -i "/media/Test clip.mkv" -ss 00:00:00.000 -to 00:00:07.000  -an "output file.mkv"'
  );
});

test("a segment crossing 24 hours keeps elapsed time in shared data and FFmpeg", () => {
  const player = loadPureMPV();
  player.seek(86399.999);
  player.press("ctrl+e");
  player.seek(86400);
  player.press("ctrl+e");
  expect(player.shared).toStrictEqual({
    cropbox: emptyCrop,
    timestamps: { start: "23:59:59.999", end: "24:00:00.000" },
  });

  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(
    'ffmpeg -ss 23:59:59.999 -to 24:00:00.000 -i "/media/Test clip.mkv"'
  );
  player.press("ctrl+e");
  expect(player.shared).toStrictEqual({
    cropbox: emptyCrop,
    timestamps: { start: null, end: null },
  });
});

test.each([
  [0.0079, "00:00:00.007"],
  [90061.125, "25:01:01.125"],
  [172800, "48:00:00.000"],
  [360000.007, "100:00:00.007"],
] as const)("Ctrl+E outside PureMode copies %s seconds as %s", (time, text) => {
  const player = loadPureMPV({ pure_mode: false });
  player.seek(time);
  player.press("ctrl+e");
  expect(player.copies[0].text).toBe(text);
});
