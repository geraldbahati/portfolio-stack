/** Phones, same query as in doors.css. The label is folded there, or it would cover the exhibit. */
export const SMALL =
  "(max-width: 48rem) and (max-aspect-ratio: 1), (max-height: 34rem) and (min-aspect-ratio: 1)";

/** Right edge of the label on a wide screen in pixels, same as in doors.css. */
export const besideLabel = (width: number) => 20 + Math.min(368, width * 0.46);
