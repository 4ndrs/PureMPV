import { getPath, printMessage } from "./utils";
import { getStreamUrls } from "./streams";
import { getConfirmedCrop } from "./cropbox";

import PureMPV from "./purempv";

const preview = () => {
  const streams = getInputs(getPath());
  if (!streams) return;
  const muted = mp.get_property("mute") === "yes";
  if (streams.audioOnly && muted) {
    printMessage("Unmute to preview audio only.");
    return;
  }
  const inputs = streams.urls;
  const timestamps = timestampArgs();
  const { args: crop, notice } = cropArgs(streams.audioOnly);
  printMessage(notice || "Processing preview");
  const args = ["-hide_banner"];

  inputs.forEach((input) => {
    if (PureMPV.options.input_seeking) args.push(...timestamps);
    args.push("-i", input);
  });
  if (!PureMPV.options.input_seeking) args.push(...timestamps);

  inputs.forEach((_, index) => {
    args.push("-map", `${index}:a?`);
    if (!crop.length) args.push("-map", `${index}:v?`);
  });
  args.push(...crop);
  if (muted) args.push("-an");

  // Bash connects the pipe. Its first argument is $0, then "$@" forwards
  // each FFmpeg argument literally, including paths and stream URLs.
  const pipeline =
    'ffmpeg "$@" -map_metadata -1 -map_chapters -1 -f matroska ' +
    "-c:v libx264 -preset ultrafast - | mpv - --loop";
  mp.commandv("run", "bash", "-c", pipeline, "PureMPV", ...args);
};

const generateCommand = () => {
  const program = PureMPV.options.executable;
  const params = PureMPV.options.ffmpeg_params;
  const path = getPath();
  const streams = getInputs(path);
  if (!streams) return;
  const inputs = serializeInputs(path, streams.urls);
  const { args, notice } = cropArgs(streams.audioOnly);

  return {
    text: `${program} ${inputs.join(" ")} ${args.join(" ")} ${params}`.trim(),
    notice,
  };
};

const timestampArgs = () => {
  const { start, end } = PureMPV.timestamps;
  const args: string[] = [];
  if (start) args.push("-ss", start);
  if (end) args.push("-to", end);
  return args;
};

const isStream = (path: string) => /^https?:\/\//.test(path);

const getInputs = (path: string) => {
  if (!isStream(path)) return { urls: [path], audioOnly: false };

  const streams = getStreamUrls(path);
  if (!streams) {
    throw new Error(
      "FIX ME: Unable to parse the stream urls. Source is unknown",
    );
  }
  if (!streams.urls.length) {
    printMessage("Cannot resolve the selected YouTube tracks. Try a different selection.");
    return;
  }
  return streams;
};

const serializeInputs = (path: string, inputs: string[]) => {
  const timestamps = timestampArgs().join(" ");
  if (!timestamps && !isStream(path)) return [`-i "${path}"`];

  if (PureMPV.options.input_seeking) {
    return inputs.map((input) => `${timestamps} -i "${input}"`);
  }

  // Keep the original space after each unmarked stream input.
  if (!timestamps) return inputs.map((input) => `-i "${input}" `);
  return [...inputs.map((input) => `-i "${input}"`), timestamps];
};

const cropArgs = (audioOnly: boolean) => {
  const crop = getConfirmedCrop();
  if (!crop) return { args: [] };
  if (audioOnly) return { args: [], notice: "Audio only. Saved crop skipped." };
  return { args: ["-lavfi", `crop=${crop.toString()}`] };
};

export { preview, generateCommand };
