// Building blocks for drawing a sound on an audio context. They work the same on the live
// context and on an offline one, so every sound can be rendered ahead and measured.

/** An envelope: seconds after the sound starts, and the value there. Straight lines between. */
export type Curve = Array<[seconds: number, value: number]>;

export function followCurve(param: AudioParam, at: number, curve: Curve): void {
  param.setValueAtTime(curve[0]![1], at + curve[0]![0]);
  for (const [seconds, value] of curve.slice(1)) param.linearRampToValueAtTime(value, at + seconds);
}

/** As followCurve, for loudness: silent until the curve's first point. */
export function followLevel(param: AudioParam, at: number, curve: Curve): void {
  if (curve[0]![0] > 0) param.setValueAtTime(0, at);
  followCurve(param, at, curve);
}

const lastSecond = (curve: Curve) => curve[curve.length - 1]![0];

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Two seconds of white noise, the same samples every time so renders can be compared. */
export function noiseBuffer(context: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(context);
  if (buffer) return buffer;
  buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 22222;
  for (let i = 0; i < samples.length; i++) {
    seed = (seed * 16807) % 2147483647;
    samples[i] = (seed / 2147483647) * 2 - 1;
  }
  noiseBuffers.set(context, buffer);
  return buffer;
}

export interface ToneOptions {
  type: OscillatorType;
  /** Hertz: one value, or a glide. */
  frequency: number | Curve;
  level: Curve;
  /** After the level curve ends, ring out with this time constant instead of stopping. */
  ringSeconds?: number;
}

export function tone(context: BaseAudioContext, output: AudioNode, at: number, options: ToneOptions): void {
  const oscillator = context.createOscillator();
  oscillator.type = options.type;
  if (typeof options.frequency === 'number') oscillator.frequency.value = options.frequency;
  else followCurve(oscillator.frequency, at, options.frequency);
  const gain = context.createGain();
  followLevel(gain.gain, at, options.level);
  let end = at + lastSecond(options.level);
  if (options.ringSeconds) {
    gain.gain.setTargetAtTime(0, end, options.ringSeconds);
    end += options.ringSeconds * 7;
  }
  oscillator.connect(gain).connect(output);
  oscillator.start(at);
  oscillator.stop(end + 0.02);
}

export interface NoiseOptions {
  filter: BiquadFilterType;
  frequency: number | Curve;
  /** Sharpness of the filter. */
  resonance?: number;
  level: Curve;
  ringSeconds?: number;
  /** Where in the shared noise to start, so two noises in one sound differ. */
  offset?: number;
}

export function noise(context: BaseAudioContext, output: AudioNode, at: number, options: NoiseOptions): void {
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(context);
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = options.filter;
  filter.Q.value = options.resonance ?? 0.7;
  if (typeof options.frequency === 'number') filter.frequency.value = options.frequency;
  else followCurve(filter.frequency, at, options.frequency);
  const gain = context.createGain();
  followLevel(gain.gain, at, options.level);
  let end = at + lastSecond(options.level);
  if (options.ringSeconds) {
    gain.gain.setTargetAtTime(0, end, options.ringSeconds);
    end += options.ringSeconds * 7;
  }
  source.connect(filter).connect(gain).connect(output);
  source.start(at, options.offset ?? 0);
  source.stop(end + 0.02);
}

/** A struck metal or glass note: a few partials that each die away, the high ones sooner. */
export function bell(
  context: BaseAudioContext,
  output: AudioNode,
  at: number,
  options: { frequency: number; level: number; ringSeconds: number; partials?: Array<[ratio: number, share: number]> },
): void {
  const partials = options.partials ?? [
    [1, 1],
    [2.0, 0.35],
    [3.01, 0.12],
  ];
  for (const [ratio, share] of partials) {
    tone(context, output, at, {
      type: 'sine',
      frequency: options.frequency * ratio,
      level: [
        [0, 0],
        [0.004, options.level * share],
      ],
      ringSeconds: options.ringSeconds / Math.sqrt(ratio),
    });
  }
}

/** A gain that swings between 1 - depth and 1 at `rate` times a second, for chatter and hum. */
export function tremolo(context: BaseAudioContext, at: number, rate: number, depth: number, type: OscillatorType = 'sine'): GainNode {
  const gain = context.createGain();
  gain.gain.value = 1 - depth / 2;
  const wobble = context.createOscillator();
  wobble.type = type;
  wobble.frequency.value = rate;
  const amount = context.createGain();
  amount.gain.value = depth / 2;
  wobble.connect(amount).connect(gain.gain);
  wobble.start(at);
  return gain;
}

/** Frequency of a note by its MIDI number (69 is the A above middle C, 440 Hz). */
export function noteFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
