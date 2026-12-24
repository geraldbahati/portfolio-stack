/** Phones, as in doors.css. The label is folded to its title there, or it would hide the exhibit. */
export const SMALL =
  "(max-width: 48rem) and (max-aspect-ratio: 1), (max-height: 34rem) and (min-aspect-ratio: 1)";

/** Where the label ends when it stands on the left of a wide screen, in pixels, as in doors.css. */
export const besideLabel = (width: number) => 20 + Math.min(368, width * 0.46);
