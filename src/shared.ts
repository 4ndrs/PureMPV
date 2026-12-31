import { getConfirmedCrop } from "./cropbox";
import PureMPV from "./purempv";

const PATH = "user-data/PureMPV";

const updateSharedData = () => {
  const crop = getConfirmedCrop();
  const cropbox = {
    w: crop?.w,
    h: crop?.h,
    x: crop?.x,
    y: crop?.y,
  };

  const timestamps = {
    start: PureMPV.timestamps.start,
    end: PureMPV.timestamps.end,
  };

  mp.set_property_native(PATH, { cropbox, timestamps });
};

export { updateSharedData };
