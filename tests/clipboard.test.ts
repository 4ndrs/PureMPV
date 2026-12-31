import { loadPureMPV } from "./mpv";

const xclip = ["xclip", "-version"];
const wlCopy = ["wl-copy", "--version"];
const pbcopy = ["command", "-v", "pbcopy"];

test.each([
  {
    available: ["xclip", "wl-copy", "pbcopy"],
    probes: [xclip],
    args: ["xclip", "-selection", "primary"],
  },
  {
    available: ["wl-copy", "pbcopy"],
    probes: [xclip, wlCopy],
    args: ["wl-copy", "--primary"],
  },
  { available: ["pbcopy"], probes: [xclip, wlCopy, pbcopy], args: ["pbcopy"] },
])(
  "detects the preferred utility among $available",
  ({ available, probes, args }) => {
    const player = loadPureMPV({}, { available });
    player.press("ctrl+w");
    expect(player.probes).toEqual(probes);
    expect(player.copies).toEqual([
      { args, text: 'ffmpeg -i "/media/Test clip.mkv"' },
    ]);
  }
);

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
    const player = loadPureMPV({
      copy_utility: utility,
      selection,
      pure_mode: false,
    });
    player.press("ctrl+w");
    expect(player.probes).toEqual([]);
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
