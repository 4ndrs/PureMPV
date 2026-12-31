# PureMPV glossary

- **PureMode** collects timestamps and a crop before copying an FFmpeg command.
  With PureMode off, each binding copies its own value immediately.
- **Timestamps** are the optional start and end positions of a segment.
  Either can be set independently.
- **Cropbox** is the selected rectangle in video pixels. Clipboard coordinates
  follow FFmpeg's width, height, x, y order.
- **Selection** is the clipboard destination. Linux supports primary and
  clipboard. macOS uses the clipboard.
- **Track selection** is the set of audio and video tracks currently enabled
  in mpv. PureMPV reads it when copying or previewing a YouTube catalog.
- **Input seeking** places timestamps before the input. Output seeking places
  them after it.
- **Preview** plays the chosen segment and crop without saving an output file.
- **Shared data** is the cropbox and timestamps available to other mpv scripts
  through `user-data/PureMPV`. Unset fields are null to native readers.
