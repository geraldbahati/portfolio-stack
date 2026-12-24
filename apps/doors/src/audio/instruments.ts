import { seeded } from "../engine/math";

/** Seconds in which the echo of the room dies away. */
const ECHO = 2.2;

/** How loud each overtone of an instrument is, from the note itself upwards. */
const PIANO = [1, 0.07, 0.02];
const HAMMER = [0, 0.26, 0, 0.08];
const TINE = [1, 0.12];
const BASS = [1, 0.3];

/** A gain that jumps up and dies away by itself, to a third in so many seconds. */
function pluck(context: BaseAudioContext, at: number, peak: number, fades: number) {
  const amp = new GainNode(context, { gain: 0 });
  amp.gain.setValueAtTime(0, at);
  amp.gain.linearRampToValueAtTime(peak, at + 0.004);
  amp.gain.setTargetAtTime(0, at + 0.004, fades);
  return amp;
}

function tone(context: BaseAudioContext, at: number, end: number, options: OscillatorOptions) {
  const wave = new OscillatorNode(context, options);
  wave.start(at);
  wave.stop(end);
  return wave;
}

/** A large room with soft walls. */
function createRoom(context: BaseAudioContext, output: AudioNode) {
  const { sampleRate } = context;
  const random = seeded(2);
  const buffer = context.createBuffer(2, sampleRate * ECHO, sampleRate);
  for (const side of [0, 1]) {
    const samples = buffer.getChannelData(side);
    let soft = 0;
    for (let index = 0; index < samples.length; index++) {
      const share = index / samples.length;
      // The walls swallow the high notes first.
      soft += (random() * 2 - 1 - soft) * (0.5 - share * 0.42);
      samples[index] = soft * (1 - share) ** 3 * Math.min(1, index / 900);
    }
  }
  const room = new ConvolverNode(context, { buffer });
  room.connect(output);
  return room;
}

/** Everybody in the band. They play at a time, a pitch in hertz, and a loudness from 0 to 1. */
export function createInstruments(context: BaseAudioContext, output: AudioNode, beat: number) {
  const random = seeded(5);
  const room = createRoom(context, output);

  /** A place in the room, which answers from the walls with a share of what is played there. */
  function seat(share: number, filter: BiquadFilterOptions) {
    const place = new BiquadFilterNode(context, { type: "lowpass", Q: 0, ...filter });
    place.connect(output);
    place.connect(new GainNode(context, { gain: share })).connect(room);
    return place;
  }

  function aside(pan: number, place: AudioNode) {
    const side = new StereoPannerNode(context, { pan });
    side.connect(place);
    return side;
  }

  const wave = (overtones: readonly number[]) =>
    new PeriodicWave(context, { imag: [0, ...overtones], disableNormalization: true });

  const keys = seat(0.3, { frequency: 1900 });
  const [lowKeys, highKeys] = [aside(-0.22, keys), aside(0.22, keys)];
  const [piano, hammer] = [wave(PIANO), wave(HAMMER)];

  const tines = seat(0.5, { frequency: 5200 });
  const thumbs = [aside(0.18, tines), aside(-0.3, tines)] as const;
  const tine = wave(TINE);
  // The tune comes back a few times, softer and softer.
  const echo = new DelayNode(context, { delayTime: beat * 0.75 });
  tines.connect(new GainNode(context, { gain: 0.24 })).connect(echo);
  echo.connect(new GainNode(context, { gain: 0.3 })).connect(echo);
  echo.connect(aside(-0.4, output));

  const low = seat(0.05, { frequency: 420 });
  const bass = wave(BASS);
  const strings = seat(0.6, { frequency: 620 });
  const hush = seat(0.2, { type: "bandpass", frequency: 6200, Q: 0.7 });
  const noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
  const grains = noise.getChannelData(0);
  for (let index = 0; index < grains.length; index++) grains[index] = random() * 2 - 1;

  return {
    piano(at: number, hertz: number, loud: number, seconds: number) {
      const amp = pluck(context, at, loud * 0.13, 0.9);
      amp.gain.setTargetAtTime(0, at + seconds, 0.22);
      amp.connect(hertz < 262 ? lowKeys : highKeys);
      const end = at + seconds + 0.9;
      tone(context, at, end, { frequency: hertz, periodicWave: piano }).connect(amp);
      tone(context, at, at + 1, { frequency: hertz, periodicWave: hammer })
        .connect(pluck(context, at, loud * 1.3, 0.2))
        .connect(amp);
    },
    /** The tune is for one thumb, and whatever goes on under it for the `other`. */
    kalimba(at: number, hertz: number, loud: number, other = false) {
      const hand = thumbs[other ? 1 : 0];
      const fades = 0.42 * (440 / hertz) ** 0.5;
      tone(context, at, at + fades * 5.5, { frequency: hertz, periodicWave: tine })
        .connect(pluck(context, at, loud * 0.21, fades))
        .connect(hand);
      // Metal rings for a moment at a pitch of its own.
      tone(context, at, at + 0.3, { frequency: hertz * 5.4 })
        .connect(pluck(context, at, loud * 0.026, 0.05))
        .connect(hand);
    },
    bass(at: number, hertz: number, loud: number, seconds: number) {
      const amp = new GainNode(context, { gain: 0 });
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(loud * 0.1, at + 0.03);
      amp.gain.setTargetAtTime(loud * 0.055, at + 0.03, 0.4);
      amp.gain.setTargetAtTime(0, at + seconds, 0.12);
      tone(context, at, at + seconds + 0.6, { frequency: hertz, periodicWave: bass })
        .connect(amp)
        .connect(low);
    },
    strings(at: number, hertz: number, loud: number, seconds: number) {
      const amp = new GainNode(context, { gain: 0 });
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(loud * 0.014, at + seconds * 0.55);
      amp.gain.setTargetAtTime(0, at + seconds, 0.45);
      const detune = random() * 12 - 6;
      tone(context, at, at + seconds + 2, { type: "triangle", frequency: hertz, detune })
        .connect(amp)
        .connect(strings);
    },
    shaker(at: number, loud: number, seconds: number) {
      const amp = new GainNode(context, { gain: 0 });
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(loud * 0.055, at + seconds * 0.4);
      amp.gain.linearRampToValueAtTime(0, at + seconds);
      const grain = new AudioBufferSourceNode(context, { buffer: noise });
      grain.connect(amp).connect(hush);
      grain.start(at, random() * 0.3, seconds);
    },
  };
}
