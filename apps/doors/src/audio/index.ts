import { startMusic } from "./music";
import { createProjector } from "./projector";

/** Seconds in which the sound grows when it starts, and dies away. */
const RISE = 0.5;
const FALL = 0.09;

export interface DoorsAudio {
  readonly muted: boolean;
  /** Browsers only let a page be heard once somebody has touched it. */
  unlock: () => void;
  setMuted: (muted: boolean) => void;
  /** Beats since the music began. Null while nobody hears it. */
  readonly beat: number | null;
  /** How well the music is heard: 0 through a closed door, 1 in the room behind it. */
  open: (clarity: number) => void;
  /** Sets the film projector going, or stops it. */
  roll: (on: boolean) => void;
  suspend: () => void;
  resume: () => void;
  dispose: () => void;
}

export function createDoorsAudio(): DoorsAudio {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let music: ReturnType<typeof startMusic> | null = null;
  let projector: ReturnType<typeof createProjector> | null = null;
  let muted = false;
  let hidden = false;
  let rolling = false;
  let clarity = 0;
  let rest = 0;

  /** Fades to what should be heard now. Silence costs nothing, because it stops the clock. */
  function settle() {
    if (!context || !master) return;
    clearTimeout(rest);
    const silent = muted || hidden;
    master.gain.setTargetAtTime(silent ? 0 : 1, context.currentTime, silent ? FALL : RISE);
    if (silent) rest = window.setTimeout(() => void context?.suspend(), FALL * 6000);
    else void context.resume();
  }

  return {
    get muted() {
      return muted;
    },
    get beat() {
      return muted || context?.state !== "running" ? null : (music?.beat ?? null);
    },
    unlock() {
      if (muted || context?.state === "running") return;
      if (!context) {
        context = new AudioContext();
        master = new GainNode(context, { gain: 0 });
        master.connect(context.destination);
        music = startMusic(context, master);
        music.open(clarity);
        projector = createProjector(context, master);
        this.roll(rolling);
      }
      settle();
    },
    setMuted(value) {
      muted = value;
      settle();
    },
    open(amount) {
      clarity = amount;
      music?.open(amount);
    },
    roll(on) {
      rolling = on;
      projector?.roll(on);
      music?.step(on);
    },
    suspend() {
      hidden = true;
      settle();
    },
    resume() {
      hidden = false;
      settle();
    },
    dispose() {
      clearTimeout(rest);
      music?.stop();
      void context?.close();
    },
  };
}
