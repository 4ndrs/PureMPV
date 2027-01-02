// The stock ytdl hook quotes URLs and tag values as %byte-count%payload.
// Payloads may themselves contain commas, semicolons and EDL directives.
const records = (edl: string) => {
  const chars = edl.slice("edl://".length).split("");
  const rows: string[][] = [];
  let row: string[] = [];
  let pos = 0;
  while (pos < chars.length) {
    const start = pos;
    // A quoted value can start a record or follow a name such as file=.
    while (pos < chars.length && ",;=%\r\n".indexOf(chars[pos]) === -1) pos++;
    if (chars[pos] === "=") pos++;
    const name = chars.slice(start, pos).join("");
    // An unnamed URL can also contain a query parameter like ?sig=%2F.
    const named = name === "file=" || (row.length > 0 && chars[pos - 1] === "=");
    if (chars[pos] === "%" && (pos === start || named)) {
      const count = ++pos;
      while (chars[pos] >= "0" && chars[pos] <= "9") pos++;
      if (count === pos || chars[pos] !== "%") return;
      let bytes = Number(chars.slice(count, pos).join(""));
      const value = ++pos;
      while (bytes > 0 && pos < chars.length) {
        const code = chars[pos++].charCodeAt(0);
        if (code >= 0xd800 && code <= 0xdbff) {
          // MuJS keeps a surrogate pair together in split(""), Node separates it.
          if (chars[pos - 1].length === 1) pos++;
          bytes -= 4;
        } else bytes -= code < 128 ? 1 : code < 2048 ? 2 : 3;
      }
      if (bytes !== 0 || pos > chars.length) return;
      row.push(name + chars.slice(value, pos).join(""));
    } else {
      while (pos < chars.length && ",;\r\n".indexOf(chars[pos]) === -1) pos++;
      row.push(chars.slice(start, pos).join(""));
    }
    if (pos === chars.length || ";\r\n".indexOf(chars[pos]) !== -1) {
      rows.push(row);
      row = [];
    } else if (chars[pos] !== ",") return;
    pos++;
  }
  return rows;
};

const isDirectMedia = (url: string) => {
  if (!/^https?:\/\//.test(url)) return false;
  const host = url.split("/", 4)[2];
  return /(^|\.)googlevideo\.(com|test)$/.test(host)
    && host.indexOf("manifest.") !== 0
    && url.indexOf("/api/manifest/") === -1;
};

const ordinaryDirectives = ["!new_stream", "!no_clip", "!no_chapters", "!global_tags"];

export const edlUrls = (edl: string) => {
  const rows = records(edl);
  if (rows?.some(([firstField]) => firstField === "!delay_open")) {
    const selected = mp.get_property_native("track-list")?.filter(
      track => track.selected && track.type !== "sub"
    ) || [];
    return {
      urls: selectedUrls(rows, selected),
      audioOnly: selected.length === 1 && selected[0].type === "audio",
    };
  }
  return { urls: rows ? ordinaryUrls(rows) : [], audioOnly: false };
};

const ordinaryUrls = (rows: string[][]) => {
  // Track metadata without declarations cannot establish track IDs.
  if (rows.some(([firstField]) =>
    firstField.charAt(0) === "!" && ordinaryDirectives.indexOf(firstField) === -1
  )) return [];

  // Ordinary split streams have no track declarations. Only source records
  // can supply inputs, even if a title contains a directive or a URL.
  const inputs: string[] = [];
  for (const row of rows) {
    if (row[0].charAt(0) === "!") continue;
    const files = row.filter(field => field.indexOf("file=") === 0);
    if (files.length > 1) return [];
    const url = files.length ? files[0].slice("file=".length) : row[0];
    if (/^https?:\/\//.test(url)) inputs.push(url);
  }
  if (inputs.length > 2) return [];
  return inputs.filter(url => url.indexOf("googlevideo") !== -1);
};

const selectedUrls = (rows: string[][], selected: mp.TrackInfo[]) => {
  // The stock hook pairs each declaration with metadata. A missing half
  // can make a combined source appear to contain just one track.
  if (rows.some(([field]) => field === "!track_meta")) {
    for (let i = 0; i < rows.length; i++) {
      if (rows[i][0] === "!track_meta" && rows[i - 1]?.[0] !== "!delay_open") return [];
      if (rows[i][0] === "!delay_open" && rows[i + 1]?.[0] !== "!track_meta") return [];
    }
  }

  if (!selected.length || selected.some(track => track.external)) return [];

  if (selected.length > 2) return [];
  if (selected.length === 2 && selected[0].type === selected[1].type) return [];

  // Editions hide tracks without renumbering them. Count every declaration.
  const ids = { audio: 0, video: 0 };
  const urls: string[] = [];
  let matched = 0;
  let pending = false;
  let types: ("audio" | "video")[] = [];
  for (const [firstField, param] of rows) {
    if (firstField === "!new_stream") {
      if (pending) return [];
      pending = true;
      types = [];
    } else if (firstField === "!delay_open") {
      if (param?.indexOf("media_type=") !== 0) return [];
      const type = param.slice("media_type=".length);
      if (!pending || (type !== "audio" && type !== "video")) return [];
      if (types.indexOf(type) !== -1) return [];
      types.push(type);
    } else if (firstField.charAt(0) === "!") {
      if (firstField !== "!track_meta" && ordinaryDirectives.indexOf(firstField) === -1) return [];
    } else {
      if (!pending || !types.length) return [];
      pending = false;
      const active = types.filter(type => {
        const id = ++ids[type];
        return selected.some(track => track.type === type && track.id === id);
      });
      if (active.length) {
        // FFmpeg auto-maps both tracks when given a muxed input.
        if (active.length !== types.length || !isDirectMedia(firstField)) return [];
        matched += active.length;
        if (urls.indexOf(firstField) === -1) urls.push(firstField);
      }
    }
  }
  return !pending && matched === selected.length ? urls : [];
};
