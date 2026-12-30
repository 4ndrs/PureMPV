import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("PureMode shares timestamps, copies the FFmpeg command and resets", () => {
  const keys: Record<string, () => void> = {};
  const shared: Record<string, unknown> = {};
  const copies: string[] = [];
  let seconds = 10;

  const mp = {
    options: { read_options: jest.fn() },
    create_osd_overlay: jest.fn(),
    osd_message: jest.fn(),
    add_key_binding(key: string, name: string, action: () => void) {
      keys[key] = action;
    },
    get_property_native: (name: string) =>
      name === "time-pos" ? seconds : undefined,
    get_property: (name: string) =>
      name === "path" ? "/media/Test clip.mkv" : undefined,
    set_property_native(name: string, value: unknown) {
      // mpv exposes unset JS values as null to native property readers.
      shared[name] = JSON.parse(JSON.stringify(value, (_, item) => item ?? null));
    },
    command_native({ args, stdin_data }: { args: string[]; stdin_data?: string }) {
      if (stdin_data !== undefined) {
        expect(args).toEqual(["xclip", "-selection", "primary"]);
        copies.push(stdin_data);
      }
      return { status: 0 };
    },
  };
  runInNewContext(readFileSync("dist/main.js", "utf8"), { mp, print: jest.fn() });

  const cropbox = { w: null, h: null, x: null, y: null };
  const expectSharedTimestamps = (start: string | null, end: string | null) => {
    expect(shared["user-data/PureMPV"]).toEqual({
      cropbox,
      timestamps: { start, end },
    });
  };

  expectSharedTimestamps(null, null);
  keys["ctrl+e"]();
  expectSharedTimestamps("00:00:10.000", null);
  seconds = 25;
  keys["ctrl+e"]();
  expectSharedTimestamps("00:00:10.000", "00:00:25.000");
  expect(copies).toEqual([]);

  keys["ctrl+w"]();
  expect(copies).toEqual([
    'ffmpeg -ss 00:00:10.000 -to 00:00:25.000 -i "/media/Test clip.mkv"',
  ]);
  keys["ctrl+e"]();
  expectSharedTimestamps(null, null);
});
