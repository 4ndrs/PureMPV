import { edlUrls } from "./catalog";

/**
 * Only format lists identify standalone audio reliably.
 */
const getStreamUrls = (path: string) => {
  const source = getSource(path);
  const openStream = mp.get_property("stream-open-filename");

  if (typeof openStream !== "string") {
    throw new Error("Unable to retrieve the open stream");
  }

  switch (source) {
    case "youtube": {
      if (openStream.indexOf("edl://") === 0) {
        return edlUrls(openStream);
      }
      return { urls: getUrls(openStream.split(";"), "googlevideo"), audioOnly: false };
    }
  }
};

const getSource = (path: string) => {
  const isYoutube = path.search("youtube|youtu.be") !== -1;

  if (isYoutube) {
    return "youtube";
  }
};

const getUrls = (streams: string[], filter: string) =>
  streams.reduce<string[]>((accumulator, stream) => {
    // Matching the entire URL with .+ can exhaust MuJS's regex stack.
    const start = stream.search(/https?:\/\/./);
    const matchesFilter = stream.search(filter) !== -1;

    if (matchesFilter && start !== -1) {
      const url = stream.slice(start).split(/[\r\n\u2028\u2029]/, 1)[0];
      return [...accumulator, url];
    }

    return accumulator;
  }, []);

export { getStreamUrls };
