# PureMPV

Script to get the timestamps, cropping coordinates, and file path of the playing video, for ffmpeg, all from within mpv.

## Installation

Download [the latest stable main.js](https://github.com/4ndrs/PureMPV/releases/latest/download/main.js)
and save it as `PureMPV.js` in your mpv scripts folder (usually
`~/.config/mpv/scripts/`). On Linux install `xclip` or `wl-clipboard`.

> [!NOTE]
> **macOS** requires a build with `pbcopy` support. The v1.0.1 release
> and its checked-in `main.js` in a fresh clone lack it.
> Use the [archived macOS-compatible build](https://github.com/4ndrs/PureMPV/releases/download/bleeding-edge/main.js)
> or [build from source](#building). The `bleeding-edge` download is frozen.

Alternatively, clone the repository inside your scripts folder to use the
checked-in `main.js`. This bundle updates with release preparation. For
development changes, build from source. Install only one copy of the script.

```console
$ cd ~/.config/mpv/scripts
$ git clone https://github.com/4ndrs/PureMPV.git
```

## Usage

[usage_preview.webm](https://github.com/4ndrs/PureMPV/assets/31898900/a6ac3832-e086-4d4e-90bd-e625578296e8)



The script by default registers the start and end times by pressing <kbd>ctrl</kbd> + <kbd>e</kbd>, and waits until the user presses <kbd>ctrl</kbd> + <kbd>w</kbd> to copy the data to the **primary** selection.

PureMPV shows “Copied” when the clipboard utility exits successfully. If the utility fails to start or exits with an error, PureMPV names it in the error message. You can keep using mpv while the copy runs. If a background process takes over the clipboard and fails later, PureMPV cannot detect that failure.

The script can copy the following by default (PureMode):

- Start & end time - <kbd>ctrl</kbd> + <kbd>e</kbd>
- End time - <kbd>ctrl</kbd> + <kbd>shift</kbd> + <kbd>e</kbd>
- Cropping coordinates - <kbd>c</kbd>
- File path - <kbd>ctrl</kbd> + <kbd>w</kbd>

To copy in this mode, triggering the file path combination is necessary. If none of the above key combinations are omitted (or cancelled), the copied string will be formatted like the following:
```console
ffmpeg -ss hh:mm:ss -to hh:mm:ss -i "/path/to/file" -lavfi crop=w:h:x:y
```
When omitting key combinations, the resulting string will have the values omitted as well, for example triggering just start time, and then the file path will yield the following string:
```console
ffmpeg -ss hh:mm:ss -i "/path/to/file"
```

Timestamps use elapsed hours, minutes, seconds and milliseconds. For example, 25 hours into a video the timestamp is `25:00:00.000`.

To get just the end time the <kbd>ctrl</kbd>+<kbd>shift</kbd>+<kbd>e</kbd> key combination must be pressed with **PureMode** activated.

The default mode, and the selection to copy to can be changed creating a configuration file under ```$HOME/.config/mpv/script-opts/``` with the name **PureMPV.conf**, and inserting the following:
```console
pure_mode=no
selection=clipboard
```
With the PureMode deactivated, the script will copy the resulting value of the key combination right away, without "ffmpeg -i", for example triggering <kbd>ctrl</kbd> + <kbd>e</kbd> will copy just the current timestamp, the <kbd>ctrl</kbd> + <kbd>w</kbd> will copy just the file path, and <kbd>c</kbd> will copy just the cropping coordinates.

Cropping coordinates, and set start & end times, can be cancelled by pressing their own key combination a third time.

In PureMode, press <kbd>ctrl</kbd>+<kbd>shift</kbd>+<kbd>w</kbd> to preview the selected segment and crop in a looping mpv window. Preview passes filenames and stream URLs directly as FFmpeg arguments, including spaces, quotes and dollar signs. The command copied with <kbd>ctrl</kbd>+<kbd>w</kbd> keeps its existing formatting. Check shell quoting before running a copied command.

For YouTube streams, the [source build](#building) keeps long Googlevideo URLs intact when copying or previewing an FFmpeg command. When mpv’s stock YouTube hook lists every format, both actions use the currently selected tracks in source order. Switching tracks affects the next command. A combined audio and video source appears once.

You can use a separate direct Googlevideo audio or video track on its own, or use one of each. For a combined source, select both its audio and video tracks. If PureMPV cannot match the track selection safely (for example, an external audio track, a manifest, or only part of a combined source), it shows a message and leaves the clipboard and preview alone.

In the [source build](#building), when you select only a standalone audio track from the YouTube format list, Ctrl+W and Ctrl+Shift+W show a notice if they skip a saved crop. The crop applies again when you switch back to video. You can copy while muted. To preview audio alone, unmute first.

Set `input_seeking=no` in the configuration file to enable output seeking. The [source build](#building) places the selected timestamps once after all inputs in both the copied command and the preview, keeping separate audio and video tracks in sync.

## Cropping
Move the pointer to one corner and press <kbd>c</kbd>. That corner stays fixed even if you move back across it. Move to the opposite corner and press <kbd>c</kbd> again. PureMode saves the crop for the FFmpeg command. Press <kbd>c</kbd> once more to clear it. With PureMode off, PureMPV copies the coordinates immediately.

In the [source build](#building), PureMode uses the full frame for copied commands and previews until you confirm the second corner. If you mark a timestamp while drawing, PureMPV shares the timestamp with other scripts and leaves the crop fields unset.

![vivycropbox_animation](https://user-images.githubusercontent.com/31898900/185887111-207cfa6b-610f-4952-a07e-58adafe7a3f9.gif)

## Shared Data API
Other scripts can access PureMPV's internal data (cropbox and timestamps), which is available using mpv's `user-data` property. It can be requested any time using `mp.get_property_native("user-data/PureMPV")`. The returned object will have the following properties:

```typescript
interface PureMPVData {
  cropbox: {
    w: number | null;
    h: number | null;
    x: number | null;
    y: number | null;
  };

  timestamps: {
    start: string | null;
    end: string | null;
  };
}
````

For example, [pwebm-helper](https://github.com/4ndrs/pwebm/tree/main/mpv)
uses PureMPV’s marks and crop to encode video clips.

## Keybindings summary
|Keybinding|Name|Action|
|----------|----|------|
|<kbd>ctrl</kbd> + <kbd>p</kbd>| ```toggle-puremode```| Activate/deactivate PureMode.
|<kbd>ctrl</kbd> + <kbd>w</kbd>| ```get-file-path```| Copy the file path with no formatting. <br />**PureMode**: copy the currently set parameters formatted with ffmpeg.
|<kbd>ctrl</kbd> + <kbd>shift</kbd> + <kbd>w</kbd>| ```generate-preview```| **PureMode**: Generate a preview of the currently set parameters.
|<kbd>ctrl</kbd> + <kbd>e</kbd>| ```get-timestamp```| Copy the current time position in `HH:MM:SS.mmm` format. <br />**PureMode**: Set the start time parameter if it is not set to the current time position, otherwise set the end time.
|<kbd>ctrl</kbd> + <kbd>shift</kbd> + <kbd>e</kbd>| ```set-endtime```| **PureMode**: Set the end time parameter regardless of whether start time is set or not.
|<kbd>c</kbd>| ```get-crop```| Trigger cropping mode, and copy the cropped coordinates in the format W:H:X:Y.  <br />**PureMode**: Trigger cropping mode, and set the cropbox parameter.

Keybindings can be changed using the names in this table and modifying your `input.conf`, or changing the relevant option key in the [configuration file](#configuration-file).

## Configuration file

The configuration file is located in ```$HOME/.config/mpv/script-opts/PureMPV.conf```, and with it, it is possible to change the following options:
|Option key|Values|Details|
|----------|----|------|
|pure_mode| yes<br>no| Specifies if PureMode will be activated when running. Default is **yes**.
|executable| executable | Specifies which program to prepend to the copied string in PureMode. Default is **ffmpeg**.
|ffmpeg_params| params| Specifies which params to append to the copied string. Default is **empty**.
|selection| primary<br>clipboard| Specifies where to copy the string. Default is **primary**.<sup>1</sup>
|copy_utility| detect<br>xclip<br>wl-copy<br>pbcopy| The default **detect** prefers `wl-copy` on Wayland and `xclip` otherwise. Set a utility explicitly to skip detection.
|hide_osc_on_crop| yes<br>no| Specifies if the OSC (On Screen Controller) should be hidden when cropping. Default is **no**.
|input_seeking| yes<br>no| Specifies if input seeking should be assumed when formatting the timestamps with the inputs. Default is **yes**.
|box_color| hex color | Specifies the color of the cropbox represented as an #RRGGBB hexadecimal value. Default is **#FF1493**.

1. On macOS, the selection will always be `clipboard`.

PureMPV treats a nonempty `WAYLAND_DISPLAY` as Wayland even when `DISPLAY`
is also set. If `WAYLAND_DISPLAY` is missing or empty, it checks whether
`XDG_SESSION_TYPE` is `wayland`. With automatic detection, if the preferred
utility is missing from PATH or cannot be executed, PureMPV checks the other
Linux utility, then `pbcopy`. If a copy fails, PureMPV reports the error
without retrying with another utility.

##### Keybinding options
|Option key|Details|
|----------|------|
|key_crop|  default: **c**
|key_preview|  default: **ctrl+shift+w**
|key_pure_mode|  default: **ctrl+p**
|key_file_path|  default: **ctrl+w**
|key_timestamp|  default: **ctrl+e**
|key_timestamp_end|  default: **ctrl+shift+e**

An example of the content of a configuration file could be the following:
```bash
# ~/.config/mpv/script-opts/PureMPV.conf
executable=ffmpeg
pure_mode=yes
selection=primary
input_seeking=yes
hide_osc_on_crop=yes
ffmpeg_params=-map_metadata -1 -map_chapters -1 -f webm -row-mt 1 -speed 0 -c:v libvpx-vp9 -map 0:v -crf 10 -b:v 0 -pass 1 /dev/null -y&&\

key_crop=ctrl+c
```


## Building

Use the Node.js version in [.nvmrc](.nvmrc) and npm. In a clone outside your
mpv scripts folder, run the following commands.

```console
$ npm ci --ignore-scripts
$ npm run check
```

Copy `dist/main.js` to your scripts folder as `PureMPV.js`. If you installed
by cloning directly into your scripts folder, `npm run build` replaces that
clone's `main.js` with the development build.

See [testing](docs/testing.md) and [manual releases](docs/releases.md).
