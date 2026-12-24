import { lerp, seeded } from "../engine/math";
import { createInstruments } from "./instruments";
import { BEAT, SONG } from "./score";

const BAR = BEAT * 4;
/** Every second eighth comes late by this share of one, which makes the music sway. */
const SWING = 0.16;
/** Which note of the chord the other thumb plays, eighth by eighth, where the tune leaves room. */
const THUMB = [0, 2, 1, 3, 2, 1, 3, 2];
/** Seconds between two looks at the clock, and how far ahead of it the notes are handed out. */
const LOOK = 0.4;
const AHEAD = 1.2;
/** The highest notes that get through a closed door, and through an open one, in hertz. */
const MUFFLED = 700;
const CLEAR = 14000;
/** How loud it is through a closed door and in a room, and its share while the projector rolls. */
const OUTSIDE = 0.5;
const INSIDE = 0.63;
const ASIDE = 0.55;

/** Hands out the notes of one bar after the other. */
function createBand(context: BaseAudioContext, output: AudioNode) {
  const { bass, kalimba, piano, shaker, strings } = createInstruments(context, output, BEAT);
  const random = seeded(254);
  /** Nobody hits a note twice in the same way. */
  const about = (value: number, by: number) => value + (random() - 0.5) * by;

  return function play(bar: number, start: number) {
    const written = SONG[bar % SONG.length];
    if (!written) return;
    const { cast, chord, root, tune } = written;
    const at = (eighth: number) =>
      start + ((eighth + (eighth % 2) * SWING) * BEAT) / 2 + about(0.012, 0.016);

    chord.forEach((note, index) => {
      piano(at(0) + index * 0.022, note, about(0.62, 0.1), BEAT * 2.4);
      strings(start, note, 1, BAR * 0.96);
      if (index > 1) piano(at(5) + index * 0.012, note, about(0.34, 0.08), BEAT * 1.3);
    });
    if (cast.bass > 0) {
      bass(at(0), root, cast.bass, BEAT * 2.2);
      bass(at(5), root * (bar % 2 ? 1.5 : 1), cast.bass * 0.6, BEAT * 1.1);
    }
    tune.forEach((note, eighth) => {
      const low = chord[THUMB[eighth] ?? 0];
      if (note) kalimba(at(eighth), note, about(0.85, 0.14) * cast.tune);
      else if (low && random() < 0.7) {
        kalimba(at(eighth), low, about(0.28, 0.1) * cast.tune, true);
      }
      const accent = eighth % 4 === 2 ? 1 : 0.5;
      if (cast.shaker > 0) shaker(at(eighth), about(accent, 0.15) * cast.shaker, 0.11);
    });
  };
}

/** A worn tape, which never runs at quite the same speed. */
function createTape(context: BaseAudioContext) {
  const tape = new DelayNode(context, { delayTime: 0.01 });
  for (const [frequency, seconds] of [
    [0.55, 0.0006],
    [5.1, 0.00004],
  ] as const) {
    const reel = new OscillatorNode(context, { frequency });
    reel.connect(new GainNode(context, { gain: seconds })).connect(tape.delayTime);
    reel.start();
  }
  return tape;
}

/** Slow music without an end. The visitor hears it through the doors, and well in every room. */
export function startMusic(context: AudioContext, output: AudioNode) {
  const door = new BiquadFilterNode(context, { type: "lowpass", frequency: MUFFLED, Q: 0 });
  const level = new GainNode(context, { gain: OUTSIDE });
  const mix = new DynamicsCompressorNode(context, { threshold: -20, ratio: 3 });
  mix.connect(createTape(context)).connect(door).connect(level).connect(output);
  const play = createBand(context, mix);
  let bar = 0;
  /** When the next bar begins that nobody has the notes of yet. */
  let next = context.currentTime + 0.1;
  let clarity = 0;
  let aside = false;

  function conduct() {
    const now = context.currentTime;
    // A page that hung for a while goes on from here, instead of catching up all at once.
    if (next < now) next = now + 0.1;
    while (next < now + AHEAD) {
      play(bar, next);
      bar += 1;
      next += BAR;
    }
  }

  function settle() {
    const { currentTime } = context;
    door.frequency.setTargetAtTime(MUFFLED * (CLEAR / MUFFLED) ** clarity, currentTime, 0.12);
    const loud = lerp(OUTSIDE, INSIDE, clarity) * (aside ? ASIDE : 1);
    level.gain.setTargetAtTime(loud, currentTime, 0.4);
  }

  conduct();
  const desk = setInterval(conduct, LOOK * 1000);
  return {
    /** Beats since it began. */
    get beat() {
      const heard = context.currentTime - (context.outputLatency || 0);
      return bar * 4 - (next - heard) / BEAT;
    },
    /** How well it is heard: 0 through a closed door, 1 in the room. */
    open(amount: number) {
      if (Math.abs(amount - clarity) < 0.004) return;
      clarity = amount;
      settle();
    },
    /** Makes room for the projector. */
    step(back: boolean) {
      aside = back;
      settle();
    },
    stop: () => clearInterval(desk),
  };
}
