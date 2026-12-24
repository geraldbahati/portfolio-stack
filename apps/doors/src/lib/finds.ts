export type FindId = "bug" | "dark" | "cat" | "semicolon" | "whale" | "friday";

interface Shape {
  path: string;
  fill?: string;
  /** Colour of its outline, which is ink unless it says otherwise. An empty one draws none. */
  line?: string;
}

/** Something that is not on the map. The hallway hangs up a picture of it once it has been found. */
export interface Find {
  id: FindId;
  title: string;
  text: string;
  /** Behind the picture. */
  color: string;
  /** On a square of 64. */
  picture: readonly Shape[];
}

const INK = "#2a2438";
const PAPER = "#fbf9f4";
const CORAL = "#f05d4e";
const SUN = "#ffd35c";

const dot = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;

/** In the order in which they hang in the hallway. */
export const FINDS: readonly Find[] = [
  {
    id: "bug",
    title: "Bug fixed",
    text: "That was the last one. Promise.",
    color: "#ffe1b8",
    picture: [
      {
        path: "M20 27l-10-7M17 38H6M20 48l-9 7M44 27l10-7M47 38h11M44 48l9 7M28 14q-3-7-9-7M36 14q3-7 9-7",
      },
      { path: "M21 21a11 10 0 0 1 22 0z", fill: INK },
      { path: "M32 18c14 0 18 12 18 20 0 12-9 19-18 19s-18-7-18-19c0-8 4-20 18-20z", fill: CORAL },
      { path: "M32 18v39" },
      {
        path: dot(23, 32, 3.6) + dot(41, 32, 3.6) + dot(24, 46, 3.2) + dot(40, 46, 3.2),
        fill: INK,
        line: "",
      },
    ],
  },
  {
    id: "dark",
    title: "Dark mode",
    text: "Light attracts bugs.",
    color: INK,
    picture: [
      { path: "M27 9a23 23 0 1 0 28 29 19 19 0 0 1-28-29z", fill: SUN, line: PAPER },
      { path: "M47 11v9M42.5 15.5h9M56 25v5M53.5 27.5h5", line: PAPER },
    ],
  },
  {
    id: "cat",
    title: "Code reviewed",
    text: "Looks good to meow.",
    color: "#ffc4d8",
    picture: [
      {
        path: "M13 12l12 9q7-2 14 0l12-9 1 24c0 12-9 19-20 19s-20-7-20-19z",
        fill: INK,
      },
      { path: dot(23, 35, 4.4) + dot(41, 35, 4.4), fill: SUN, line: "" },
      { path: `M23 32v6M41 32v6`, line: INK },
      { path: `${dot(23, 35, 8)}${dot(41, 35, 8)}M31 34q1-1 2 0`, line: PAPER },
      { path: "M29.5 46h5l-2.5 2.5z", fill: "#ff9dbd", line: "" },
      { path: "M4 42l10 1M5 50l10-3M60 42l-10 1M59 50l-10-3" },
    ],
  },
  {
    id: "semicolon",
    title: "Missing semicolon",
    text: "It was on line 254.",
    color: "#c4e6f5",
    picture: [
      {
        path: "M7 43c-3-8 15-20 31-25 14-5 22-3 22 2 0 8-18 20-34 25-10 3-17 3-19-2z",
        line: "#37a9d3",
      },
      { path: dot(33, 20, 7.5), fill: INK },
      { path: "M25 36h15v9q-1 11-13 15l-3-6q6-2 7-7h-6z", fill: INK },
    ],
  },
  {
    id: "whale",
    title: "Works on my machine",
    text: "So we shipped my machine.",
    color: "#c9ecdf",
    picture: [
      { path: "M15 17h10v10H15z", fill: CORAL },
      { path: "M25 17h10v10H25z", fill: SUN },
      { path: "M35 17h10v10H35z", fill: "#ff8f35" },
      { path: "M20 7h10v10H20z", fill: "#2aa39a" },
      {
        path: "M5 41c0-9 6-14 14-14h22c7 0 10 4 12 9 4 0 6-5 5-11 6 4 6 15-1 19-4 9-14 13-26 13-16 0-26-6-26-16z",
        fill: "#4a86c5",
      },
      { path: "M6 45q12 6 26 4", line: PAPER },
      { path: dot(16, 39, 2), fill: INK, line: "" },
    ],
  },
  {
    id: "friday",
    title: "Deployed on a Friday",
    text: "What could go wrong?",
    color: "#ffd98a",
    picture: [
      { path: "M10 15h44v40H10z", fill: PAPER },
      { path: "M10 15h44v11H10z", fill: CORAL },
      { path: "M21 9v10M43 9v10" },
      {
        path: "M18 48V34h7M18 41h6M30 48V34h4.5a3.6 3.6 0 0 1 0 7.2H30M34 41.5l4.5 6.5M45 34v14",
      },
    ],
  },
];

/** For whoever has nothing left to find. */
export const EVERYTHING: Omit<Find, "id"> = {
  title: "100% coverage",
  text: "You found everything. Say hello!",
  color: "#a5e8c4",
  picture: [{ path: "M12 34l14 14 27-32" }],
};
