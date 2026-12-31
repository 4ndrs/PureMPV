import { loadPureMPV } from "./mpv";

test.each([
  {
    available: ["xclip", "wl-copy", "pbcopy"],
    args: ["xclip", "-selection", "primary"],
  },
  {
    available: ["wl-copy", "pbcopy"],
    args: ["wl-copy", "--primary"],
  },
  { available: ["pbcopy"], args: ["pbcopy"] },
])(
  "detects the preferred utility among $available",
  ({ available, args }) => {
    const player = loadPureMPV({}, { available });
    player.press("ctrl+w");
    expect(player.copies).toEqual([
      { args, text: 'ffmpeg -i "/media/Test clip.mkv"' },
    ]);
  }
);

const xclip = ["xclip", "-selection", "primary"];
const wlCopy = ["wl-copy", "--primary"];

test.each([
  { env: { DISPLAY: ":1" }, args: xclip },
  { env: { XDG_SESSION_TYPE: "x11" }, args: xclip },
  { env: { WAYLAND_DISPLAY: "", XDG_SESSION_TYPE: "" }, args: xclip },
  { env: { WAYLAND_DISPLAY: "", XDG_SESSION_TYPE: "wayland" }, args: wlCopy },
  { env: { XDG_SESSION_TYPE: "wayland" }, args: wlCopy },
  { env: { WAYLAND_DISPLAY: "wayland-0" }, args: wlCopy },
])("detects the preferred utility with $env", ({ env, args }) => {
  const player = loadPureMPV({}, { env });
  player.press("ctrl+w");
  expect(player.copies).toEqual([
    { args, text: 'ffmpeg -i "/media/Test clip.mkv"' },
  ]);
});

test("Wayland falls back to xclip when wl-copy is missing", () => {
  const player = loadPureMPV({}, {
    env: { WAYLAND_DISPLAY: "wayland-0" },
    available: ["xclip", "pbcopy"],
  });
  player.press("ctrl+w");
  expect(player.copies).toEqual([
    { args: xclip, text: 'ffmpeg -i "/media/Test clip.mkv"' },
  ]);
});

test("a failed Wayland copy reports the error without retrying", () => {
  const player = loadPureMPV({ selection: "clipboard" }, {
    env: { WAYLAND_DISPLAY: "wayland-0" },
    copyStatus: 7,
  });
  player.press("ctrl+w");
  expect(player.copies).toEqual([
    { args: ["wl-copy"], text: 'ffmpeg -i "/media/Test clip.mkv"' },
  ]);
  expect(player.messages).toEqual(["Copy failed: wl-copy exited with status 7."]);
});

test.each([
  {
    utility: "xclip",
    selection: "primary",
    args: ["xclip", "-selection", "primary"],
  },
  {
    utility: "xclip",
    selection: "clipboard",
    args: ["xclip", "-selection", "clipboard"],
  },
  { utility: "wl-copy", selection: "primary", args: ["wl-copy", "--primary"] },
  { utility: "wl-copy", selection: "clipboard", args: ["wl-copy"] },
  { utility: "pbcopy", selection: "primary", args: ["pbcopy"] },
])(
  "$utility with $selection bypasses detection",
  ({ utility, selection, args }) => {
    const env = utility === "xclip" ? { WAYLAND_DISPLAY: "wayland-0" } : { DISPLAY: ":1" };
    const player = loadPureMPV(
      { copy_utility: utility, selection, pure_mode: false },
      { env }
    );
    player.press("ctrl+w");
    expect(player.detectionCount).toBe(0);
    expect(player.copies).toEqual([{ args, text: "/media/Test clip.mkv" }]);
    const destination = utility === "pbcopy" ? "clipboard" : selection;
    expect(player.messages).toContain(
      "Copied to " + destination + ": /media/Test clip.mkv"
    );
  }
);

test("a missing configured utility reports a copy error", () => {
  const player = loadPureMPV({ copy_utility: "wl-copy" }, { available: [] });
  player.press("ctrl+w");
  expect(player.messages).toEqual([
    expect.stringContaining("Error occurred during the execution of wl-copy"),
  ]);
});

test.each([1, 7, -1, -2])(
  "pbcopy status %i shows a failure without a success message",
  (copyStatus) => {
    const player = loadPureMPV({ copy_utility: "pbcopy" }, { copyStatus });
    player.press("ctrl+w");
    expect(player.messages).toEqual([
      expect.stringContaining("Copy failed: pbcopy"),
    ]);
  }
);
