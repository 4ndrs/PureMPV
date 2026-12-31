import PureMPV from "./purempv";

const copyToSelection = (text: string) => {
  let { copy_utility: copyUtility, selection } = PureMPV.options;

  if (
    copyUtility !== "xclip" &&
    copyUtility !== "wl-copy" &&
    copyUtility !== "pbcopy"
  ) {
    mp.msg.error(
      `ERROR: ${copyUtility} is not a known copy utility. ` +
        "Possible values are: xclip, wl-copy, pbcopy"
    );

    print("INFO: setting copy utility to 'xclip'");

    copyUtility = "xclip";
  }

  if (selection != "primary" && selection != "clipboard") {
    mp.msg.error(
      `ERROR: ${selection} is not a valid selection. ` +
        `Possible values are: primary, clipboard`
    );

    print("INFO: setting selection to 'primary'");

    selection = "primary";
  }

  let args: string[];

  switch (copyUtility) {
    case "xclip":
      args = ["xclip", "-selection", selection];
      break;
    case "wl-copy":
      args = ["wl-copy"];

      if (selection === "primary") {
        args.push("--primary");
      }

      break;
    case "pbcopy":
      // pbcopy does not have a selection option, the clipboard is the default
      args = ["pbcopy"];
      break;
    default:
      return assertNever(copyUtility);
  }

  // A background clipboard owner can inherit mpv's output pipes and delay
  // the callback until the next copy. Keep the pipes on the waiting shell
  // and pass the utility and its options as arguments. Text stays on stdin.
  const runCopy = '"$@" >/dev/null 2>&1; exit $?';
  mp.command_native_async(
    {
      name: "subprocess",
      args: ["/bin/sh", "-c", runCopy, "PureMPV", ...args],
      stdin_data: text,
      playback_only: false,
    },
    (success, result, error) => {
      const status = (result as { status?: number } | undefined)?.status;
      if (success && status === 0) {
        printMessage(`Copied to ${selection}: ${text}`);
        return;
      }

      const detail = error || status || "unknown error";
      mp.msg.error(`Copy failed with ${copyUtility}: ${detail}`);
      if (status === -3 || status === 127) {
        printMessage(
          `Error occurred during the execution of ${copyUtility}. ` +
            `Please verify your ${copyUtility} installation.`
        );
      } else if (typeof status === "number" && status > 0) {
        printMessage(`Copy failed: ${copyUtility} exited with status ${status}.`);
      } else {
        printMessage(`Copy failed: ${copyUtility} did not finish successfully.`);
      }
    }
  );
};

const getCopyUtility = () => {
  const { status: xclipStatus } = mp.command_native({
    name: "subprocess",
    args: ["xclip", "-version"],
    detach: true,
    capture_stderr: true,
  }) as { status: number };

  if (xclipStatus !== -3) {
    return "xclip";
  }

  const { status: wlCopyStatus } = mp.command_native({
    name: "subprocess",
    args: ["wl-copy", "--version"],
    detach: true,
    capture_stdout: true,
  }) as { status: number };

  if (wlCopyStatus !== -3) {
    return "wl-copy";
  }

  const { status: pbCopyStatus } = mp.command_native({
    name: "subprocess",
    args: ["command", "-v", "pbcopy"],
    detach: true,
    capture_stdout: true,
  }) as { status: number };

  if (pbCopyStatus !== -3) {
    return "pbcopy";
  }

  throw new Error(
    "No xclip/wl-clipboard/pbcopy found installed. Copying will not work."
  );
};

/**
 * Returns elapsed playback time in HH:MM:SS.mmm, allowing hours above 99.
 */
const getTimePosition = () => {
  const timePos = mp.get_property_native("time-pos");

  if (typeof timePos !== "number") {
    throw new Error("Unable to retrieve the time position");
  }

  const clock = new Date(timePos * 1000).toISOString().substring(11, 23);
  const hours = Math.floor(timePos / 3600);

  // The ISO clock wraps at midnight. Keep its minutes, seconds and milliseconds.
  return hours < 24 ? clock : hours + clock.slice(2);
};

const getPath = () => {
  const path = mp.get_property("path");

  if (typeof path !== "string") {
    throw new Error("Unable to get the path");
  }

  return path;
};

/**
 * Prints the message to both the OSD and the console
 */
const printMessage = (message: string) => {
  mp.osd_message(message);
  print(message);
};

const assertNever = (value: never): never => {
  throw new Error(`Unexpected value: ${value}`);
};

export {
  copyToSelection,
  getCopyUtility,
  getTimePosition,
  printMessage,
  getPath,
};
