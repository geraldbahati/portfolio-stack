import { startMusic } from "./music";
import { createProjector } from "./projector";

// Time constants in seconds.
const FADE_IN = 0.5;
const FADE_OUT = 0.09;

export interface DoorsAudio {
  readonly muted: boolean;
  /** Browsers block audio until the first user gesture. */
  unlock: () => void;
  setMuted: (muted: boolean) => void;
  /** Beats since the music started, or null while it is silent. */
  readonly beat: number | null;
  /** 0 is muffled as through a closed door, 1 is clear. */
  open: (clarity: number) => void;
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

  /** Fades to the current volume, and suspends the context once it is silent. */
  function settle() {
    if (!context || !master) return;
    clearTimeout(rest);
    const silent = muted || hidden;
    master.gain.setTargetAtTime(silent ? 0 : 1, context.currentTime, silent ? FADE_OUT : FADE_IN);
    if (silent) rest = window.setTimeout(() => void context?.suspend(), FADE_OUT * 6000);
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
