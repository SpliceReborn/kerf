// Every short sound in the game, drawn with oscillators and filtered noise. Nothing is
// recorded: the sound bank renders each recipe once when the page loads.
// Notes come from D major, the key of the built-in music, so chimes never clash with it.
import { bell, followLevel, noise, tone, tremolo, type Curve } from './synthesis.ts';

export interface SoundRecipe {
  /** Length of the rendered sound, in seconds. */
  seconds: number;
  /** How loud it plays next to the others: the rendered peak is scaled to this (0 to 1). */
  level: number;
  /** Shortest time between two plays, so a busy floor does not turn into a rattle. */
  gapSeconds: number;
  draw(context: BaseAudioContext, output: AudioNode, at: number): void;
}

const D5 = 587.33;
const F5sharp = 739.99;
const A5 = 880;
const D6 = 1174.66;
const E6 = 1318.51;
const A6 = 1760;
const D7 = 2349.32;

function lowPass(context: BaseAudioContext, output: AudioNode, frequency: number): BiquadFilterNode {
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = frequency;
  filter.connect(output);
  return filter;
}

function shaped(context: BaseAudioContext, output: AudioNode, at: number, level: Curve): GainNode {
  const gain = context.createGain();
  followLevel(gain.gain, at, level);
  gain.connect(output);
  return gain;
}

/** A drawer or a pallet landing: a low thump with a puff of noise. */
function clunk(context: BaseAudioContext, output: AudioNode, at: number, level: number): void {
  noise(context, output, at, { filter: 'lowpass', frequency: 480, level: [[0, 0.7 * level], [0.05, 0]] });
  tone(context, output, at, { type: 'sine', frequency: [[0, 160], [0.06, 90]], level: [[0, 0], [0.004, 0.6 * level], [0.08, 0]] });
}

function knock(context: BaseAudioContext, output: AudioNode, at: number): void {
  tone(context, output, at, { type: 'sine', frequency: [[0, 170], [0.07, 95]], level: [[0, 0], [0.004, 0.9], [0.08, 0]] });
  noise(context, output, at, { filter: 'lowpass', frequency: 500, level: [[0, 0.5], [0.03, 0]] });
}

function tap(context: BaseAudioContext, output: AudioNode, at: number): void {
  tone(context, output, at, { type: 'sine', frequency: [[0, 520], [0.05, 330]], level: [[0, 0], [0.003, 0.8], [0.06, 0]] });
  noise(context, output, at, { filter: 'bandpass', frequency: 1800, level: [[0, 0.2], [0.012, 0]] });
}

export const soundRecipes = {
  'button-press': {
    seconds: 0.06,
    level: 0.13,
    gapSeconds: 0.03,
    draw(context, output, at) {
      noise(context, output, at, { filter: 'highpass', frequency: 2500, level: [[0, 0.5], [0.012, 0]] });
      tone(context, output, at, { type: 'sine', frequency: [[0, 1100], [0.02, 700]], level: [[0, 0.4], [0.03, 0]] });
    },
  },
  // Played a fourth lower for Pause and a third or a fifth higher for the faster speeds.
  'speed-change': {
    seconds: 0.14,
    level: 0.2,
    gapSeconds: 0.03,
    draw(context, output, at) {
      tone(context, output, at, { type: 'triangle', frequency: D5, level: [[0, 0], [0.005, 0.7], [0.11, 0]] });
      tone(context, output, at, { type: 'sine', frequency: D6, level: [[0, 0], [0.005, 0.2], [0.06, 0]] });
    },
  },
  refusal: {
    seconds: 0.24,
    level: 0.38,
    gapSeconds: 0.1,
    draw(context, output, at) {
      knock(context, output, at);
      knock(context, output, at + 0.11);
    },
  },
  // Played faster for a small drill and slower for a large one.
  'drill-cut': {
    seconds: 0.36,
    level: 0.32,
    // One per cut, however fast the clicks come.
    gapSeconds: 0,
    draw(context, output, at) {
      const chatter = tremolo(context, at, 64, 0.35);
      chatter.connect(output);
      const motor = shaped(context, lowPass(context, chatter, 2400), at, [[0, 0], [0.03, 0.6], [0.25, 0.55], [0.33, 0]]);
      tone(context, motor, at, { type: 'sawtooth', frequency: [[0, 260], [0.06, 430], [0.25, 400], [0.33, 300]], level: [[0, 1], [0.34, 1]] });
      noise(context, chatter, at, { filter: 'bandpass', frequency: 3400, resonance: 1.2, level: [[0, 0], [0.03, 0.5], [0.25, 0.45], [0.33, 0]] });
      // The bit breaking through the far side.
      noise(context, output, at, { filter: 'highpass', frequency: 5000, level: [[0.24, 0], [0.245, 0.45], [0.3, 0]], offset: 0.5 });
    },
  },
  'mill-cut': {
    seconds: 0.48,
    level: 0.32,
    gapSeconds: 0,
    draw(context, output, at) {
      const passes: Curve = [[0, 0], [0.04, 0.8], [0.2, 0.55], [0.25, 0.85], [0.4, 0.55], [0.46, 0]];
      const chatter = tremolo(context, at, 36, 0.5);
      chatter.connect(output);
      const motor = shaped(context, lowPass(context, chatter, 1800), at, passes);
      tone(context, motor, at, { type: 'sawtooth', frequency: 180, level: [[0, 0.6], [0.47, 0.6]] });
      tone(context, motor, at, { type: 'square', frequency: 360, level: [[0, 0.18], [0.47, 0.18]] });
      noise(context, chatter, at, { filter: 'bandpass', frequency: 2100, resonance: 0.9, level: passes.map(([seconds, value]) => [seconds, value * 0.45]) });
    },
  },
  undo: {
    seconds: 0.17,
    level: 0.26,
    gapSeconds: 0.04,
    draw(context, output, at) {
      tone(context, output, at, { type: 'sine', frequency: [[0, 700], [0.12, 380]], level: [[0, 0], [0.006, 0.7], [0.15, 0]] });
    },
  },
  'clear-cuts': {
    seconds: 0.33,
    level: 0.26,
    gapSeconds: 0.1,
    draw(context, output, at) {
      noise(context, output, at, { filter: 'bandpass', frequency: [[0, 2600], [0.28, 450]], resonance: 1.5, level: [[0, 0], [0.03, 0.8], [0.31, 0]] });
    },
  },
  'under-limit': {
    seconds: 1.25,
    level: 0.32,
    gapSeconds: 0.3,
    draw(context, output, at) {
      bell(context, output, at, { frequency: A5, level: 0.7, ringSeconds: 0.14 });
      bell(context, output, at + 0.13, { frequency: D6, level: 0.8, ringSeconds: 0.2 });
    },
  },
  'thin-wall': {
    seconds: 0.22,
    level: 0.32,
    gapSeconds: 0.3,
    draw(context, output, at) {
      tap(context, output, at);
      tap(context, output, at + 0.12);
    },
  },
  'bench-opens': {
    seconds: 0.36,
    level: 0.2,
    gapSeconds: 0.1,
    draw(context, output, at) {
      noise(context, output, at, { filter: 'bandpass', frequency: [[0, 350], [0.3, 2400]], resonance: 0.8, level: [[0, 0], [0.08, 0.7], [0.34, 0]] });
    },
  },
  'bench-closes': {
    seconds: 0.3,
    level: 0.18,
    gapSeconds: 0.1,
    draw(context, output, at) {
      noise(context, output, at, { filter: 'bandpass', frequency: [[0, 2000], [0.26, 350]], resonance: 0.8, level: [[0, 0], [0.05, 0.7], [0.28, 0]] });
    },
  },
  'line-starts': {
    seconds: 1,
    level: 0.4,
    gapSeconds: 0.3,
    draw(context, output, at) {
      clunk(context, output, at, 1.2);
      const motor = shaped(context, lowPass(context, output, 600), at, [[0.05, 0], [0.3, 0.5], [0.7, 0.45], [0.96, 0]]);
      tone(context, motor, at, { type: 'sawtooth', frequency: [[0.05, 38], [0.7, 125]], level: [[0, 1], [0.97, 1]] });
      noise(context, output, at, { filter: 'bandpass', frequency: [[0.05, 300], [0.7, 1500]], level: [[0.05, 0], [0.5, 0.2], [0.96, 0]] });
    },
  },
  'order-arrives': {
    seconds: 0.75,
    level: 0.26,
    gapSeconds: 0.4,
    draw(context, output, at) {
      noise(context, output, at, { filter: 'highpass', frequency: 3000, level: [[0, 0.35], [0.02, 0]] });
      bell(context, output, at + 0.02, { frequency: D6, level: 0.6, ringSeconds: 0.12 });
    },
  },
  'scan-passed': {
    seconds: 0.16,
    level: 0.13,
    gapSeconds: 0.08,
    draw(context, output, at) {
      tone(context, output, at, { type: 'sine', frequency: E6, level: [[0, 0], [0.004, 0.6], [0.05, 0.5], [0.06, 0]] });
      tone(context, output, at + 0.07, { type: 'sine', frequency: A6, level: [[0, 0], [0.004, 0.6], [0.06, 0.5], [0.08, 0]] });
    },
  },
  'robot-grips': {
    seconds: 0.2,
    level: 0.13,
    gapSeconds: 0.08,
    draw(context, output, at) {
      noise(context, output, at, { filter: 'highpass', frequency: 2800, level: [[0, 0], [0.008, 0.8], [0.05, 0.3], [0.18, 0]] });
    },
  },
  'part-stacked': {
    seconds: 0.36,
    level: 0.22,
    gapSeconds: 0.08,
    draw(context, output, at) {
      noise(context, output, at, { filter: 'bandpass', frequency: 2200, resonance: 1, level: [[0, 0.9], [0.015, 0]] });
      bell(context, output, at, { frequency: 860, level: 0.5, ringSeconds: 0.05, partials: [[1, 1], [2.27, 0.6], [3.6, 0.3]] });
    },
  },
  'air-brake': {
    seconds: 0.65,
    level: 0.26,
    gapSeconds: 0.3,
    draw(context, output, at) {
      noise(context, output, at, { filter: 'bandpass', frequency: [[0, 2600], [0.5, 1400]], resonance: 0.6, level: [[0, 0], [0.015, 0.9], [0.12, 0.5], [0.62, 0]] });
    },
  },
  'tote-loaded': {
    seconds: 0.28,
    level: 0.4,
    gapSeconds: 0.3,
    draw(context, output, at) {
      tone(context, output, at, { type: 'sine', frequency: [[0, 110], [0.16, 48]], level: [[0, 0], [0.005, 1], [0.24, 0]] });
      noise(context, output, at, { filter: 'lowpass', frequency: 260, level: [[0, 0.7], [0.06, 0]] });
    },
  },
  payment: {
    seconds: 1.45,
    level: 0.36,
    gapSeconds: 0.25,
    draw(context, output, at) {
      clunk(context, output, at, 1);
      const coin: Array<[number, number]> = [[1, 1], [2.76, 0.3], [5.4, 0.1]];
      bell(context, output, at + 0.07, { frequency: A6, level: 0.7, ringSeconds: 0.16, partials: coin });
      bell(context, output, at + 0.17, { frequency: D7, level: 0.8, ringSeconds: 0.22, partials: coin });
    },
  },
  'late-payment': {
    seconds: 0.9,
    level: 0.36,
    gapSeconds: 0.25,
    draw(context, output, at) {
      clunk(context, output, at, 1);
      tone(context, output, at, { type: 'sine', frequency: [[0.06, F5sharp], [0.5, 700]], level: [[0.06, 0], [0.066, 0.7]], ringSeconds: 0.12 });
    },
  },
  'level-up': {
    seconds: 2.1,
    level: 0.42,
    gapSeconds: 1,
    draw(context, output, at) {
      [D5, F5sharp, A5].forEach((frequency, index) => bell(context, output, at + index * 0.1, { frequency, level: 0.6, ringSeconds: 0.12 }));
      bell(context, output, at + 0.3, { frequency: D6, level: 0.8, ringSeconds: 0.34 });
      bell(context, output, at + 0.3, { frequency: A6, level: 0.25, ringSeconds: 0.3 });
    },
  },
  purchase: {
    seconds: 0.85,
    level: 0.36,
    gapSeconds: 0.15,
    draw(context, output, at) {
      clunk(context, output, at, 1);
      bell(context, output, at + 0.06, { frequency: A5, level: 0.5, ringSeconds: 0.08 });
      bell(context, output, at + 0.13, { frequency: E6, level: 0.6, ringSeconds: 0.12 });
    },
  },
  'running-late': {
    seconds: 0.45,
    level: 0.2,
    gapSeconds: 1,
    draw(context, output, at) {
      const soft = lowPass(context, output, 1500);
      tone(context, soft, at, { type: 'triangle', frequency: 440, level: [[0, 0], [0.01, 0.7], [0.16, 0.5], [0.19, 0]] });
      tone(context, soft, at + 0.2, { type: 'triangle', frequency: 369.99, level: [[0, 0], [0.01, 0.7], [0.19, 0.5], [0.24, 0]] });
    },
  },
  'tour-step': {
    seconds: 0.7,
    level: 0.2,
    gapSeconds: 0.2,
    draw(context, output, at) {
      bell(context, output, at, { frequency: D5, level: 0.6, ringSeconds: 0.07, partials: [[1, 1], [3, 0.1]] });
      bell(context, output, at + 0.09, { frequency: A5, level: 0.6, ringSeconds: 0.1, partials: [[1, 1], [3, 0.1]] });
    },
  },
  'switch-on': {
    seconds: 0.6,
    level: 0.26,
    gapSeconds: 0.1,
    draw(context, output, at) {
      bell(context, output, at, { frequency: D6, level: 0.6, ringSeconds: 0.1 });
    },
  },
} satisfies Record<string, SoundRecipe>;

export type SoundName = keyof typeof soundRecipes;
export const soundNames = Object.keys(soundRecipes) as SoundName[];

const renderRate = 44100;

/** Renders one recipe to a buffer whose peak is the recipe's level, ending on silence. */
export async function renderSound(name: SoundName): Promise<AudioBuffer> {
  const recipe: SoundRecipe = soundRecipes[name];
  const context = new OfflineAudioContext(1, Math.ceil(recipe.seconds * renderRate), renderRate);
  recipe.draw(context, context.destination, 0);
  const buffer = await context.startRendering();
  const samples = buffer.getChannelData(0);
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const scale = peak > 0 ? recipe.level / peak : 0;
  // A tail still ringing at the end of the buffer would click: fade the last 12 ms out.
  const fade = Math.min(samples.length, Math.round(renderRate * 0.012));
  for (let i = 0; i < samples.length; i++) {
    const left = samples.length - 1 - i;
    samples[i] = samples[i]! * scale * (left < fade ? left / fade : 1);
  }
  return buffer;
}

export interface SoundBank {
  buffers: Map<SoundName, AudioBuffer>;
  /** Time the browser took to render every sound. */
  milliseconds: number;
}

export async function renderSoundBank(): Promise<SoundBank> {
  const started = performance.now();
  const rendered = await Promise.all(soundNames.map(async (name) => [name, await renderSound(name)] as const));
  return { buffers: new Map(rendered), milliseconds: performance.now() - started };
}
