import { getPath, printMessage } from "./utils";
import { getStreamUrls } from "./streams";
import { getConfirmedCrop } from "./cropbox";

import PureMPV from "./purempv";

const preview = () => {
  printMessage("Processing preview");

  const inputs = getInputs(getPath());
  if (!inputs) return;
  const timestamps = timestampArgs();
  const crop = cropArgs();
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
  if (mp.get_property("mute") === "yes") args.push("-an");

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
  const inputs = serializeInputs();
  if (!inputs) return;
  const cropLavfi = cropArgs().join(" ");

  return `${program} ${inputs.join(" ")} ${cropLavfi} ${params}`.trim();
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
  if (!isStream(path)) return [path];

  const urls = getStreamUrls(path);
  if (!urls) {
    throw new Error(
      "FIX ME: Unable to parse the stream urls. Source is unknown",
    );
  }
  if (!urls.length) {
    printMessage("Cannot resolve the selected YouTube tracks. Try a different selection.");
    return;
  }
  return urls;
};

const serializeInputs = () => {
  const path = getPath();
  const timestamps = timestampArgs().join(" ");
  if (!timestamps && !isStream(path)) return [`-i "${path}"`];

  const inputs = getInputs(path);
  if (!inputs) return;
  if (PureMPV.options.input_seeking) {
    return inputs.map((input) => `${timestamps} -i "${input}"`);
  }

  // Keep the original space after each unmarked stream input.
  if (!timestamps) return inputs.map((input) => `-i "${input}" `);
  return [...inputs.map((input) => `-i "${input}"`), timestamps];
};

const cropArgs = () => {
  const crop = getConfirmedCrop();
  return crop ? ["-lavfi", `crop=${crop.toString()}`] : [];
};

export { preview, generateCommand };
