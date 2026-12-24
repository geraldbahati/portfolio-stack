import {
  CanvasTexture,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  type Texture,
  TextureLoader,
  VideoTexture,
} from "three";

import { damp } from "../engine/math";
import type { Film } from "../engine/types";
import { LOGO } from "../lib/logo";
import { Stream } from "./cinema-stream";

const FONT = '"Syne Variable", sans-serif';
const PAPER = "#f7ecce";
const INK = "#1c1730";
/** How long somebody has to want a film before its video is worth loading, in seconds. */
const SETTLE = 0.2;
const SPILL_SAMPLES = 8;

const loader = new TextureLoader().setCrossOrigin("anonymous");

function draw(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) {
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineCap = "round";
    paint(context);
  }
  return new CanvasTexture(canvas);
}

const drawCount = () =>
  draw(768, 256, (context) => {
    context.font = `800 230px ${FONT}`;
    context.fillStyle = "#fff";
    [3, 2, 1].forEach((digit, index) => {
      context.fillText(String(digit), index * 256 + 128, 138);
    });
  });

const drawBlank = () =>
  draw(1, 1, (context) => {
    context.fillStyle = INK;
    context.fillRect(0, 0, 1, 1);
  });

const drawEnding = () =>
  draw(1024, 576, (context) => {
    context.fillStyle = PAPER;
    context.fillRect(0, 0, 1024, 576);
    context.fillStyle = INK;
    context.translate(512, 288);
    context.scale(1.3, 1.3);
    context.translate(-247, -248.5);
    context.fill(new Path2D(LOGO), "evenodd");
  });

const sampler = document.createElement("canvas");
sampler.width = SPILL_SAMPLES;
sampler.height = SPILL_SAMPLES;
const samplerContext = sampler.getContext("2d", { willReadFrequently: true });

/** Pale pictures light the room in the wreck's own lilac, colourful ones in their colour. */
const LILAC = new Color("#ecdcff");

export interface Cast {
  color: Color;
  /** How bright the picture is, 0..1. */
  level: number;
}

/** What a picture throws into the room. */
function readCast(picture: CanvasImageSource, out: Cast) {
  if (!samplerContext) return;
  samplerContext.drawImage(picture, 0, 0, SPILL_SAMPLES, SPILL_SAMPLES);
  const { data } = samplerContext.getImageData(0, 0, SPILL_SAMPLES, SPILL_SAMPLES);
  const vivid = [0, 0, 0];
  let weights = 0;
  let sum = 0;
  let colorful = 0;
  for (let i = 0; i < data.length; i += 4) {
    const rgb = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0].map((value) => value / 255);
    const chroma = Math.max(...rgb) - Math.min(...rgb);
    rgb.forEach((value, channel) => {
      vivid[channel] = (vivid[channel] ?? 0) + value * chroma;
      sum += value / 3;
    });
    weights += chroma;
    colorful += Math.min(1, chroma * 2.4);
  }
  const pixels = SPILL_SAMPLES ** 2;
  const [r = 0, g = 0, b = 0] = vivid.map((value) => value / Math.max(weights, 0.001));
  const lift = 1 / Math.max(r, g, b, 0.2);
  out.color.setRGB(r * lift, g * lift, b * lift).lerp(LILAC, 1 - (colorful / pixels) * 0.8);
  out.level = sum / pixels;
}

interface Print {
  film: Film;
  poster: Texture | null;
  cast: Cast;
}

const CELL_WIDTH = 384;
const CELL_HEIGHT = 216;

/** The reels: a still each, and one shared video for whichever film is in the gate. */
export class FilmLibrary {
  readonly prints: Print[];
  readonly count = drawCount();
  /** For a film whose still has not come, or never will. */
  readonly blank = drawBlank();
  readonly ending = drawEnding();
  /** Every still in one column, for the loose strip of film outside. */
  readonly strip: CanvasTexture;
  readonly moving: VideoTexture;
  /** What the countdown and the end card throw into the room. */
  readonly cardCast: Cast = { color: new Color("#ffe9b8"), level: 0.85 };
  /** 0 shows the still, 1 the moving picture. */
  playing = 0;
  playingIndex = -1;

  private readonly video = document.createElement("video");
  /** The film on the screen, and the one that comes next. */
  private stream: Stream | null = null;
  private next: Stream | null = null;
  private wanted = -1;
  private waited = 0;
  private sampled = 0;

  static async open(films: Film[]) {
    await document.fonts.load(`800 62px ${FONT}`).catch(() => undefined);
    return new FilmLibrary(films);
  }

  private constructor(films: Film[]) {
    this.prints = films.map((film) => ({
      film,
      poster: null,
      cast: { color: LILAC.clone(), level: 0.7 },
    }));
    const cells = Math.max(1, films.length);
    this.strip = draw(CELL_WIDTH, CELL_HEIGHT * cells, (context) => {
      const tints = ["#7fdcff", "#ffc46b", "#ff9a3d", "#ff5a4f", "#c9b6ff", "#8fe0b8"];
      for (let cell = 0; cell < cells; cell++) {
        context.fillStyle = tints[cell % tints.length] ?? PAPER;
        context.fillRect(0, cell * CELL_HEIGHT, CELL_WIDTH, CELL_HEIGHT);
      }
    });
    this.strip.flipY = false;
    this.strip.wrapT = RepeatWrapping;
    this.strip.anisotropy = 4;
    this.prints.forEach((print, index) => {
      this.develop(print, index).catch(() => undefined);
    });

    const { video } = this;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";
    this.moving = new VideoTexture(video);
    this.moving.minFilter = LinearFilter;
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  /** Nothing keeps streaming in a tab nobody looks at. */
  private readonly onVisibility = () => {
    if (document.hidden) this.video.pause();
    else if (this.playingIndex !== -1) this.video.play().catch(() => undefined);
  };

  private async develop(print: Print, index: number) {
    const poster = await loader.loadAsync(print.film.poster);
    poster.minFilter = LinearMipmapLinearFilter;
    poster.anisotropy = 4;
    const picture = poster.image as HTMLImageElement;
    readCast(picture, print.cast);
    const sheet = (this.strip.image as HTMLCanvasElement).getContext("2d");
    sheet?.drawImage(picture, 0, index * CELL_HEIGHT, CELL_WIDTH, CELL_HEIGHT);
    this.strip.needsUpdate = true;
    print.poster = poster;
  }

  /** Width over height of the moving picture. */
  get aspect() {
    const { videoWidth, videoHeight } = this.video;
    return videoHeight === 0 ? 16 / 9 : videoWidth / videoHeight;
  }

  /**
   * Call every frame with the film to show, whether it stands still in the gate already, and whether
   * the one that plays is still to be seen. It rolls out of the picture without stopping.
   */
  update(index: number, ready: boolean, visible: boolean, dt: number) {
    if (index !== this.wanted) {
      this.wanted = index;
      this.waited = 0;
      this.next?.close();
      this.next = null;
    }
    this.waited += dt;
    const film = this.prints[index]?.film;
    if (film && index !== this.playingIndex && this.waited > SETTLE) {
      this.next ??= new Stream(film);
    }
    if (this.playingIndex !== -1 && !visible) {
      this.stop();
    } else if (this.next && ready && this.playingIndex === -1) {
      this.playingIndex = index;
      this.stream = this.next;
      this.next = null;
      void this.stream.play(this.video);
    } else if (this.playingIndex !== -1 && this.video.readyState >= 3 && !this.video.paused) {
      this.playing = damp(this.playing, 1, 14, dt);
      this.sampled += dt;
      const print = this.prints[this.playingIndex];
      if (print && this.playing > 0.8 && this.sampled > 0.5) {
        this.sampled = 0;
        readCast(this.video, print.cast);
      }
    }
  }

  /** Lets go of the video, so only one film is ever decoding. */
  private stop() {
    this.video.pause();
    this.stream?.close();
    this.stream = null;
    this.playing = 0;
    this.playingIndex = -1;
  }

  /** Lets go of everything, until somebody wants a film again. */
  rest() {
    this.stop();
    this.next?.close();
    this.next = null;
    this.wanted = -1;
  }

  dispose() {
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.rest();
    for (const { poster } of this.prints) poster?.dispose();
    const { moving, count, blank, ending, strip } = this;
    for (const texture of [moving, count, blank, ending, strip]) texture.dispose();
  }
}
