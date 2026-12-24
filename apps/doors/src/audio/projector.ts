const PAN = 0.29;

function createNoise(context: BaseAudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  return buffer;
}

/** The film projector, which rolls for as long as somebody watches. */
export function createProjector(context: BaseAudioContext, output: AudioNode) {
  const running = new GainNode(context, { gain: 0 });
  const flutter = new GainNode(context, { gain: 0.045 });
  const film = new AudioBufferSourceNode(context, { buffer: createNoise(context), loop: true });
  film
    .connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 1350, Q: 1.4 }))
    .connect(flutter)
    .connect(running)
    .connect(new StereoPannerNode(context, { pan: PAN }))
    .connect(output);
  const shutter = new OscillatorNode(context, { frequency: 23.9 });
  shutter.connect(new GainNode(context, { gain: 0.028 })).connect(flutter.gain);
  film.start();
  shutter.start();

  return {
    roll(on: boolean) {
      running.gain.setTargetAtTime(on ? 1 : 0, context.currentTime, 0.4);
    },
  };
}
