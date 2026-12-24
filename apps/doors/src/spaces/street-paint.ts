import type { ContactLink } from "../engine/types";
import { LOGO } from "../lib/logo";

const FONT = '"Syne Variable", sans-serif';
const CREAM = "#fff6e2";
const INK = "#22183e";
const YELLOW = "#ffb81c";

interface Tint {
  /** The colour of the tile, the one in its shaded corner, and that of the letters. */
  tile: string;
  shade: string;
  letters: string;
}

const TINTS: Record<string, Tint> = {
  email: { tile: "#f2386f", shade: "#b81d57", letters: CREAM },
  linkedin: { tile: "#1f74d8", shade: "#1450a3", letters: CREAM },
  github: { tile: "#38305c", shade: "#1d1736", letters: CREAM },
  whatsapp: { tile: "#18a05f", shade: "#0c7445", letters: CREAM },
  x: { tile: "#fff1cf", shade: "#ffd98a", letters: INK },
  instagram: { tile: "#a63bd6", shade: "#f0503f", letters: CREAM },
};
const PLAIN: Tint = { tile: "#38305c", shade: "#1d1736", letters: CREAM };

/** Outlines on a square, and whether they are filled or drawn with a line. */
const ICONS: Record<string, { size: number; path: string; filled?: boolean }> = {
  email: { size: 24, path: "M3 5h18v14H3zM3.5 6l8.5 7.5L20.5 6" },
  linkedin: {
    size: 24,
    path: "M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2zM6 4a2 2 0 1 1-4 0a2 2 0 0 1 4 0",
  },
  github: {
    size: 24,
    path: "M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4M9 18c-4.51 2-5-2-7-2",
  },
  whatsapp: {
    size: 16,
    filled: true,
    path: "M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232",
  },
  x: {
    size: 16,
    filled: true,
    path: "M12.6.75h2.454l-5.36 6.142L16 15.25h-4.937l-3.867-5.07-4.425 5.07H.316l5.733-6.57L0 .75h5.063l3.495 4.633L12.601.75Zm-.86 13.028h1.36L4.323 2.145H2.865z",
  },
  instagram: {
    size: 24,
    path: "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zM16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37zM17.5 6.5h.01",
  },
};

/** A rectangle on something painted, in metres from its lower left corner. */
export interface Tile {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Context = CanvasRenderingContext2D;

/** Sets the largest lettering up to `size` with which the words fit into `room`. */
function fit(context: Context, words: string, weight: number, size: number, room: number) {
  context.font = `${weight} ${size}px ${FONT}`;
  const { width } = context.measureText(words);
  const fitting = size * Math.min(1, room / width);
  context.font = `${weight} ${fitting}px ${FONT}`;
  return fitting;
}

/** Dots that get larger towards the lower right corner, as in a printed comic. */
function screenTone(context: Context, x: number, y: number, width: number, height: number) {
  const pitch = height / 15;
  for (let row = 0; row * pitch < height; row++) {
    for (let column = 0; column * pitch < width; column++) {
      const across = (column + (row % 2) / 2) * pitch;
      const share = across / width + (row * pitch) / height - 1.02;
      if (share <= 0) continue;
      context.beginPath();
      context.arc(x + across, y + row * pitch, pitch * Math.min(0.5, share * 0.62), 0, 7);
      context.fill();
    }
  }
}

function drawIcon(context: Context, id: string, x: number, y: number, size: number, wide: number) {
  const icon = ICONS[id];
  if (!icon) return;
  const scale = size / icon.size;
  context.save();
  context.translate(x - (size * wide) / 2, y - size / 2);
  context.scale(scale * wide, scale);
  context.lineWidth = icon.size * 0.096;
  const path = new Path2D(icon.path);
  if (icon.filled) context.fill(path);
  else context.stroke(path);
  context.restore();
}

/** The handle, in two lines when it is an address. */
const linesOf = ({ handle }: ContactLink) => {
  const at = handle.indexOf("@");
  return at > 0 ? [handle.slice(0, at + 1), handle.slice(at + 1)] : [handle];
};

/**
 * One way to get in touch. `wide` stretches the icon, for whatever is looked at from the side.
 * Without `handles` there is only the name under it.
 */
export function paintTile(
  context: Context,
  { x, y, width, height }: Tile,
  contact: ContactLink,
  { handles, wide }: { handles: boolean; wide: number },
) {
  const { tile, shade, letters } = TINTS[contact.id] ?? PLAIN;
  const edge = Math.min(width, height) * 0.035;
  const round = Math.min(width, height) * 0.11;
  context.save();
  context.beginPath();
  context.roundRect(x, y, width, height, round);
  context.fillStyle = INK;
  context.fill();
  context.beginPath();
  context.roundRect(x + edge, y + edge, width - edge * 2, height - edge * 2, round - edge);
  context.clip();
  const light = context.createLinearGradient(x, y, x + width * 0.4, y + height);
  light.addColorStop(0, tile);
  light.addColorStop(0.45, tile);
  light.addColorStop(1, shade);
  context.fillStyle = light;
  context.fillRect(x, y, width, height);
  context.fillStyle = shade;
  screenTone(context, x, y, width, height);
  context.fillStyle = CREAM;
  context.globalAlpha = 0.2;
  context.beginPath();
  context.moveTo(x, y + height * 0.34);
  context.lineTo(x, y);
  context.lineTo(x + width * 0.56, y);
  context.closePath();
  context.fill();
  context.restore();

  context.fillStyle = letters;
  context.strokeStyle = letters;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.textAlign = "center";
  const middle = x + width / 2;
  const room = width - edge * 6;
  if (!handles) {
    drawIcon(context, contact.id, middle, y + height * 0.38, height * 0.42, wide);
    fit(context, contact.label, 800, height * 0.19, room);
    context.fillText(contact.label, middle, y + height * 0.84);
    return;
  }
  const lines = linesOf(contact);
  const pair = lines.length > 1;
  drawIcon(context, contact.id, middle, y + height * (pair ? 0.28 : 0.31), height * 0.38, wide);
  fit(context, contact.label, 800, height * 0.21, room);
  context.fillText(contact.label, middle, y + height * (pair ? 0.67 : 0.74));
  const longest = lines.reduce((a, b) => (a.length > b.length ? a : b));
  const size = fit(context, longest, 700, height * 0.125, room);
  lines.forEach((line, index) => {
    const above = (lines.length - 1 - index) * size * 1.02;
    context.fillText(line, middle, y + height * 0.915 - above);
  });
}

/** Slanted letters with an outline that glows and a shadow of ink, as they stick them on here. */
function sticker(
  context: Context,
  words: string,
  {
    x,
    y,
    size,
    room,
    fill,
    line,
    slant,
  }: {
    x: number;
    y: number;
    size: number;
    room: number;
    fill: string | CanvasGradient;
    line: string;
    slant: number;
  },
) {
  context.save();
  context.translate(x, y);
  context.transform(1, slant, -0.16, 1, 0, 0);
  context.textAlign = "center";
  context.lineJoin = "round";
  const fitting = fit(context, words, 800, size, room);
  context.fillStyle = INK;
  context.strokeStyle = INK;
  context.lineWidth = fitting * 0.3;
  context.strokeText(words, fitting * 0.03, fitting * 0.05);
  context.strokeStyle = line;
  context.lineWidth = fitting * 0.17;
  context.strokeText(words, 0, 0);
  context.fillStyle = fill;
  context.fillText(words, 0, 0);
  context.restore();
}

/** The windscreen, and what is stuck on it where nobody has to read the links there. */
export function paintGlass(context: Context, width: number, height: number, name?: string) {
  const glass = context.createLinearGradient(0, 0, width * 0.5, height);
  glass.addColorStop(0, "#4a3f96");
  glass.addColorStop(0.5, "#2b2a63");
  glass.addColorStop(1, "#211c49");
  context.fillStyle = glass;
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#8a7ae0";
  context.globalAlpha = 0.32;
  for (const [from, wide] of [
    [0.12, 0.12],
    [0.27, 0.035],
    [0.74, 0.07],
  ] as const) {
    context.beginPath();
    context.moveTo(width * from, height);
    context.lineTo(width * (from + wide), height);
    context.lineTo(width * (from + wide + 0.2), 0);
    context.lineTo(width * (from + 0.2), 0);
    context.closePath();
    context.fill();
  }
  context.globalAlpha = 1;
  if (!name) return;
  const gold = context.createLinearGradient(0, -height * 0.24, 0, 0);
  gold.addColorStop(0, "#fff3b0");
  gold.addColorStop(0.55, YELLOW);
  gold.addColorStop(1, "#ff7a1f");
  const letters = { x: width * 0.46, y: height * 0.4, size: height * 0.42, room: width * 0.76 };
  sticker(context, name, { ...letters, fill: gold, line: "#ff3fb4", slant: -0.05 });
  sticker(context, "SHIP IT!", {
    x: width * 0.58,
    y: height * 0.79,
    size: height * 0.2,
    room: width * 0.5,
    fill: CREAM,
    line: "#6d35d0",
    slant: -0.05,
  });
  context.fillStyle = YELLOW;
  context.save();
  context.translate(width * 0.2, height * 0.74);
  context.beginPath();
  context.ellipse(0, 0, height * 0.17, height * 0.17, 0, 0, 7);
  context.fill();
  context.fillStyle = INK;
  context.textAlign = "center";
  fit(context, "254", 800, height * 0.16, height * 0.26);
  context.fillText("254", 0, height * 0.045);
  context.restore();
}

/** What is on the side around the links: rays that start at the rear wheel, and the monogram. */
export function paintSide(
  context: Context,
  width: number,
  height: number,
  wheel: { x: number; y: number },
  badge: { x: number; y: number; size: number },
) {
  const base = context.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, "#5a2bc4");
  base.addColorStop(0.55, "#c42fa6");
  base.addColorStop(1, "#ff5a48");
  context.fillStyle = base;
  context.fillRect(0, 0, width, height);
  context.fillStyle = YELLOW;
  for (let ray = 0; ray < 26; ray++) {
    const angle = Math.PI * (0.02 + ray / 25);
    const wide = 0.014 + (ray % 3) * 0.009;
    context.globalAlpha = ray % 2 ? 0.9 : 0.35;
    context.beginPath();
    context.moveTo(wheel.x, wheel.y);
    for (const side of [-wide, wide]) {
      context.lineTo(
        wheel.x - Math.cos(angle + side) * width,
        wheel.y - Math.sin(angle + side) * width,
      );
    }
    context.closePath();
    context.fill();
  }
  context.globalAlpha = 1;
  context.save();
  context.translate(badge.x, badge.y);
  context.scale(badge.size / 355, badge.size / 355);
  context.translate(-247, -249);
  const logo = new Path2D(LOGO);
  context.lineJoin = "round";
  context.lineWidth = 46;
  context.strokeStyle = INK;
  context.stroke(logo);
  context.fillStyle = CREAM;
  context.fill(logo, "evenodd");
  context.restore();
}
