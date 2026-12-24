/** Seconds from one beat to the next. */
export const BEAT = 60 / 72;

/** A bar: its bass note, its chord, and the tune in eighths. A dot is a rest. */
type Bar = readonly [root: string, chord: string, tune: string];

/** Who plays along with the chords, and how loud, 0..1. */
interface Cast {
  tune: number;
  bass: number;
  shaker: number;
}

const VERSE: readonly Bar[] = [
  ["G2", "B3 D4 F#4 A4", "B4 . . D5 . . F#5 ."],
  ["A2", "B3 D4 E4 G4", "E5 . . D5 . . B4 ."],
  ["F#2", "A3 C#4 E4 A4", "A4 . . E5 . . F#5 ."],
  ["B2", "A3 D4 F#4 A4", "F#5 . . D5 . . . ."],
  ["E2", "G3 B3 D4 F#4", "B4 . . D5 . . E5 ."],
  ["A2", "G3 B3 C#4 F#4", "F#5 . . E5 . . B4 ."],
  ["D2", "F#3 A3 C#4 E4", "A4 . . E5 . . F#5 ."],
  ["D2", "F#3 B3 E4 A4", ". . . . . . . ."],
];

const ANSWER: readonly Bar[] = [
  ["G2", "B3 D4 F#4 A4", "D5 . B4 . D5 . F#5 ."],
  ["A2", "B3 D4 E4 G4", "E5 . . B4 . . D5 ."],
  ["F#2", "A3 C#4 E4 A4", "E5 . F#5 . A5 . . ."],
  ["B2", "A3 D4 F#4 A4", "F#5 . . D5 . . . ."],
  ["E2", "G3 B3 D4 F#4", "B4 . D5 . E5 . F#5 ."],
  ["A2", "G3 B3 C#4 F#4", "E5 . . F#5 . . B4 ."],
  ["D2", "F#3 A3 C#4 E4", "A4 . . . . . . ."],
  ["D2", "F#3 B3 E4 A4", ". . A5 . F#5 . E5 ."],
];

const BRIDGE: readonly Bar[] = [
  ["B2", "A3 D4 F#4 A4", "F#5 . . . E5 . D5 ."],
  ["G2", "B3 D4 F#4 A4", "B4 . . . . . D5 ."],
  ["D2", "F#3 A3 C#4 E4", "F#5 . . . E5 . A4 ."],
  ["A2", "B3 D4 E4 G4", "B4 . . . . . . ."],
  ["B2", "A3 D4 F#4 A4", "F#5 . . . A5 . F#5 ."],
  ["G2", "B3 D4 F#4 A4", "D5 . . . F#5 . . ."],
  ["E2", "G3 B3 D4 F#4", "E5 . . D5 . . B4 ."],
  ["A2", "B3 D4 E4 G4", "A4 . . B4 . . D5 ."],
];

const REST: readonly Bar[] = [
  ["G2", "B3 D4 F#4 A4", "B4 . . . . . . ."],
  ["A2", "G3 B3 C#4 F#4", "E5 . . . . . . ."],
  ["D2", "F#3 A3 C#4 E4", "A4 . . . . . . ."],
  ["D2", "F#3 B3 E4 A4", ". . . . . . . ."],
];

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The frequency of a note such as `F#4`, and 0 for a rest. */
function hertzOf(note: string) {
  const step = STEPS[note.charAt(0)];
  if (step === undefined) return 0;
  const semitones = step + (note.includes("#") ? 1 : 0) + Number(note.slice(-1)) * 12;
  return 440 * 2 ** ((semitones - 57) / 12);
}

const passage = (bars: readonly Bar[], cast: Cast) =>
  bars.map(([root, chord, tune]) => ({
    root: hertzOf(root),
    chord: chord.split(" ").map(hertzOf),
    tune: tune.split(" ").map(hertzOf),
    cast,
  }));

/** The whole piece in hertz, bar by bar. After the last one it starts over. */
export const SONG = [
  ...passage(VERSE, { tune: 0.7, bass: 0, shaker: 0 }),
  ...passage(ANSWER, { tune: 1, bass: 0.8, shaker: 0.6 }),
  ...passage(BRIDGE, { tune: 0.8, bass: 1, shaker: 0 }),
  ...passage(VERSE, { tune: 1, bass: 1, shaker: 1 }),
  ...passage(REST, { tune: 0.6, bass: 0.6, shaker: 0 }),
];
