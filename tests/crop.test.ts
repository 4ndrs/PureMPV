import { loadPureMPV } from "./mpv";

const emptyCrop = { w: null, h: null, x: null, y: null };

test("a crop is shared on completion, copied with the start, then cleared independently", () => {
  const player = loadPureMPV();
  player.seek(12);
  player.press("ctrl+e");
  const timestamps = { start: "00:00:12.000", end: null };

  player.move(50, 30);
  player.press("c");
  player.move(210, 120);
  expect(player.shared).toStrictEqual({ cropbox: emptyCrop, timestamps });
  player.press("c");
  expect(player.shared).toStrictEqual({
    cropbox: { w: 320, h: 180, x: 100, y: 60 },
    timestamps,
  });
  expect(player.copies).toEqual([]);

  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(
    'ffmpeg -ss 00:00:12.000 -i "/media/Test clip.mkv" -lavfi crop=320:180:100:60'
  );

  player.press("c");
  expect(player.shared).toStrictEqual({ cropbox: emptyCrop, timestamps });
  player.press("ctrl+w");
  expect(player.copies[1].text).toBe(
    'ffmpeg -ss 00:00:12.000 -i "/media/Test clip.mkv"'
  );
});

test.each([
  [50, 30, 210, 120],
  [210, 120, 50, 30],
  [50, 120, 210, 30],
  [210, 30, 50, 120],
])(
  "outside PureMode, dragging from (%i, %i) to (%i, %i) copies the same rectangle",
  (x1, y1, x2, y2) => {
    const player = loadPureMPV({ pure_mode: false });
    player.move(x1, y1);
    player.press("c");
    player.move(x2, y2);
    expect(player.copies).toEqual([]);

    player.press("c");
    expect(player.copies.map((copy) => copy.text)).toEqual(["320:180:100:60"]);
    expect(player.shared).toStrictEqual({
      cropbox: { w: 320, h: 180, x: 100, y: 60 },
      timestamps: { start: null, end: null },
    });
  }
);

// A 1920x1080 video occupies 1536x864 pixels in both windows.
// At 1.25x each coordinate and dimension ends in .25 before rounding.
test.each([
  { window: { width: 1536, height: 960 }, left: 0, top: 48 },
  { window: { width: 1728, height: 864 }, left: 96, top: 0 },
])(
  "excludes black bars in a $window window and rounds up video pixels",
  ({ window, left, top }) => {
    const player = loadPureMPV({}, { window });
    player.move(left + 21, top + 13);
    player.press("c");
    player.move(left + 122, top + 66);
    player.press("c");

    expect(player.shared).toStrictEqual({
      cropbox: { w: 127, h: 67, x: 27, y: 17 },
      timestamps: { start: null, end: null },
    });
  }
);

test("a completed crop survives toggling PureMode and resetting timestamps", () => {
  const player = loadPureMPV();
  player.move(50, 30);
  player.press("c");
  player.move(210, 120);
  player.press("c");
  player.press("ctrl+p");
  player.press("ctrl+p");

  player.seek(1);
  player.press("ctrl+e");
  player.seek(3);
  player.press("ctrl+e");
  player.press("ctrl+e");
  expect(player.shared).toStrictEqual({
    cropbox: { w: 320, h: 180, x: 100, y: 60 },
    timestamps: { start: null, end: null },
  });
  player.press("ctrl+w");
  expect(player.copies[0].text).toBe(
    'ffmpeg -i "/media/Test clip.mkv" -lavfi crop=320:180:100:60'
  );
});

test.each([
  [70, 110],
  [110, 70],
  [70, 70],
])(
  "the crop stays anchored at (100, 100) on the way to (120, 120) via (%i, %i)",
  (x, y) => {
    const player = loadPureMPV({}, { window: { width: 1920, height: 1080 } });
    player.move(100, 100);
    player.press("c");
    player.move(x, y);
    player.move(120, 120);
    player.press("c");

    expect(player.shared).toMatchObject({
      cropbox: { w: 20, h: 20, x: 100, y: 100 },
    });
    player.press("ctrl+w");
    expect(player.copies[0].text).toBe(
      'ffmpeg -i "/media/Test clip.mkv" -lavfi crop=20:20:100:100'
    );
  }
);

test("marking a timestamp while drawing shares only the timestamp until confirmation", () => {
  const player = loadPureMPV();
  player.move(50, 30);
  player.press("c");
  player.move(210, 120);
  player.seek(12);
  player.press("ctrl+e");

  const timestamps = { start: "00:00:12.000", end: null };
  expect(player.shared).toStrictEqual({ cropbox: emptyCrop, timestamps });

  player.press("c");
  expect(player.shared).toStrictEqual({
    cropbox: { w: 320, h: 180, x: 100, y: 60 },
    timestamps,
  });
});

test.each([false, true])(
  "copy and preview wait for crop confirmation (timestamp marked: %s)",
  (marked) => {
    const player = loadPureMPV();
    player.move(50, 30);
    player.press("c");
    player.move(210, 120);
    if (marked) {
      player.seek(12);
      player.press("ctrl+e");
    }

    player.press("ctrl+w");
    player.press("ctrl+shift+w");
    const command = marked
      ? 'ffmpeg -ss 00:00:12.000 -i "/media/Test clip.mkv"'
      : 'ffmpeg -i "/media/Test clip.mkv"';
    expect(player.copies[0].text).toBe(command);
    expect(player.runs[0]).not.toContain("-lavfi");
    expect(player.runs[0]).toContain("0:v?");

    player.press("c");
    player.press("ctrl+w");
    player.press("ctrl+shift+w");
    expect(player.copies[1].text).toBe(command + " -lavfi crop=320:180:100:60");
    expect(player.runs[1].slice(-2)).toEqual(["-lavfi", "crop=320:180:100:60"]);
  }
);
