import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const bundle = readFileSync("dist/main.js", "utf8");

type Mouse = { x: number; y: number };
type Observer = (name: string, point: Mouse) => void;
type Binding = { key: string; action: () => void };
type Subprocess = { name: string; args: string[] };

export function loadPureMPV(
  options: Record<string, boolean | string> = {},
  {
    env = {} as Record<string, string | undefined>,
    available = ["xclip", "wl-copy", "pbcopy"],
    path = "/media/Test clip.mkv",
    streamOpenFilename = "",
    mute = false,
    copyStatus = 0,
    window = { width: 960, height: 540 },
  } = {}
) {
  const bindings = new Map<string, Binding>();
  const copies: { args: string[]; text: string }[] = [];
  const runs: string[][] = [];
  const messages: string[] = [];
  let detectionCount = 0;
  let shared: unknown;
  const observers = new Set<Observer>();
  const properties: Record<string, unknown> = {
    path,
    "stream-open-filename": streamOpenFilename,
    mute: mute ? "yes" : "no",
    width: 1920,
    height: 1080,
    "time-pos": 0,
    "mouse-pos": { x: 0, y: 0 },
  };

  const mp = {
    utils: { getenv: (name: string) => env[name] },
    options: {
      read_options(defaults: object, id: string) {
        expect(id).toBe("PureMPV");
        Object.assign(defaults, options);
      },
    },
    msg: { error: jest.fn() },
    create_osd_overlay: () => ({ update: jest.fn(), remove: jest.fn() }),
    get_osd_size: () => window,
    observe_property(name: string, format: string, callback: Observer) {
      expect([name, format]).toEqual(["mouse-pos", "native"]);
      observers.add(callback);
    },
    unobserve_property(callback: Observer) {
      observers.delete(callback);
    },
    osd_message(message: string) {
      messages.push(message);
    },
    add_key_binding(key: string, name: string, action: () => void) {
      bindings.set(name, { key, action });
    },
    remove_key_binding(name: string) {
      bindings.delete(name);
    },
    get_property_native: (name: string) => properties[name],
    get_property: (name: string) => properties[name],
    commandv(command: string, ...args: string[]) {
      expect(command).toBe("run");
      runs.push(args);
      return true;
    },
    set_property_native(name: string, value: unknown) {
      if (name === "user-data/PureMPV") {
        // mpv exposes unset JS values as null to native property readers.
        shared = JSON.parse(JSON.stringify(value, (_, item) => item ?? null));
      }
    },
    command_native({ name, args }: Subprocess) {
      expect(name).toBe("subprocess");
      detectionCount++;
      const utility = args[4];
      return { status: available.includes(utility) ? 0 : 1 };
    },
    command_native_async(
      { name, args, stdin_data }: Subprocess & { stdin_data: string },
      done: (success: boolean, result: unknown) => void
    ) {
      expect(name).toBe("subprocess");
      // Skip the shell, -c, fixed redirection script and $0.
      const utilityArgs = args.slice(4);
      copies.push({ args: utilityArgs, text: stdin_data });
      done(true, { status: available.includes(utilityArgs[0]) ? copyStatus : -3 });
    },
  };
  runInNewContext(bundle, { mp, print: jest.fn() });

  return {
    copies,
    runs,
    messages,
    get detectionCount() {
      return detectionCount;
    },
    get keys() {
      return Object.fromEntries(
        Array.from(bindings, ([name, binding]) => [name, binding.key])
      );
    },
    get shared() {
      return shared;
    },
    setTracks(tracks: { type: string; id: number; selected: boolean; external?: boolean }[]) {
      properties["track-list"] = tracks;
    },
    seek(time: number) {
      properties["time-pos"] = time;
    },
    move(x: number, y: number) {
      properties["mouse-pos"] = { x, y };
      for (const notify of Array.from(observers)) notify("mouse-pos", { x, y });
    },
    press(key: string) {
      const binding = Array.from(bindings.values()).find((b) => b.key === key);
      if (!binding) throw new Error("Unbound key: " + key);
      binding.action();
    },
  };
}
