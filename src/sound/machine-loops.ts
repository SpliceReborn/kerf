// The sounds that last as long as a machine works: one voice per kind of machine, always
// running, turned up and down by how many of that machine are cutting. One voice for all lines
// keeps four busy lines as cheap as one.
import { noiseBuffer, tremolo } from './synthesis.ts';

export interface MachineVoice {
  /** 0 is silent, 1 is one machine heard from close by. */
  level: AudioParam;
  /** -1 is left, 1 is right. */
  pan: AudioParam;
  /** Sets how fast the motor turns: 1 is its usual speed. Only some machines change pitch. */
  setPitch(pitch: number, at: number): void;
}

export type MachineName = 'saw' | 'drill' | 'mill' | 'robot' | 'truck' | 'belt';
export const machineNames: MachineName[] = ['saw', 'drill', 'mill', 'robot', 'truck', 'belt'];

interface Build {
  context: BaseAudioContext;
  /** Everything the machine makes goes in here. */
  body: GainNode;
  at: number;
}

function loopedNoise(build: Build, output: AudioNode, filterType: BiquadFilterType, frequency: number, resonance: number, level: number, offset = 0): BiquadFilterNode {
  const { context, at } = build;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(context);
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = frequency;
  filter.Q.value = resonance;
  const gain = context.createGain();
  gain.gain.value = level;
  source.connect(filter).connect(gain).connect(output);
  source.start(at, offset);
  return filter;
}

function motor(build: Build, output: AudioNode, type: OscillatorType, frequency: number, level: number): OscillatorNode {
  const oscillator = build.context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  const gain = build.context.createGain();
  gain.gain.value = level;
  oscillator.connect(gain).connect(output);
  oscillator.start(build.at);
  return oscillator;
}

function filterInto(build: Build, output: AudioNode, type: BiquadFilterType, frequency: number): BiquadFilterNode {
  const filter = build.context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.connect(output);
  return filter;
}

type Pitch = (pitch: number, at: number) => void;
const fixedPitch: Pitch = () => {};
/** Motors take a moment to change speed. */
const spinSeconds = 0.06;

interface MachineDesign {
  /** Loudness of one machine heard from close by, set from measurements of the rendered loop. */
  loudness: number;
  build(build: Build): Pitch;
}

const designs: Record<MachineName, MachineDesign> = {
  // Teeth biting metal: bright noise chopped at the tooth rate, over a thin whine.
  saw: {
    loudness: 0.2,
    build(build) {
      const teeth = tremolo(build.context, build.at, 118, 0.7, 'sawtooth');
      teeth.connect(build.body);
      loopedNoise(build, teeth, 'bandpass', 2700, 0.8, 1);
      motor(build, filterInto(build, build.body, 'highpass', 900), 'sawtooth', 236, 0.12);
      return fixedPitch;
    },
  },
  // A small drill sings higher than a large one.
  drill: {
    loudness: 0.2,
    build(build) {
      const chatter = tremolo(build.context, build.at, 58, 0.3);
      chatter.connect(build.body);
      const spindle = motor(build, filterInto(build, chatter, 'lowpass', 2000), 'sawtooth', 340, 0.5);
      const swarf = loopedNoise(build, chatter, 'bandpass', 3600, 1.4, 0.4, 0.3);
      return (pitch, at) => {
        spindle.frequency.setTargetAtTime(340 * pitch, at, spinSeconds);
        swarf.frequency.setTargetAtTime(3600 * Math.sqrt(pitch), at, spinSeconds);
      };
    },
  },
  // Lower and rougher than the drill: a wide cutter taking a heavy bite.
  mill: {
    loudness: 0.25,
    build(build) {
      const chatter = tremolo(build.context, build.at, 33, 0.45);
      chatter.connect(build.body);
      const body = filterInto(build, chatter, 'lowpass', 1500);
      motor(build, body, 'sawtooth', 150, 0.5);
      motor(build, body, 'square', 300, 0.13);
      loopedNoise(build, chatter, 'bandpass', 2000, 0.9, 0.35, 0.7);
      return fixedPitch;
    },
  },
  // A servo whine with a slight waver.
  robot: {
    loudness: 0.07,
    build(build) {
      const servo = motor(build, filterInto(build, build.body, 'lowpass', 1400), 'triangle', 470, 0.8);
      const waver = build.context.createOscillator();
      waver.frequency.value = 11;
      const depth = build.context.createGain();
      depth.gain.value = 14;
      waver.connect(depth).connect(servo.frequency);
      waver.start(build.at);
      loopedNoise(build, build.body, 'bandpass', 900, 3, 0.25, 1.1);
      return fixedPitch;
    },
  },
  // A diesel: low, lumpy, and brighter as it works harder.
  truck: {
    loudness: 0.32,
    build(build) {
      const lump = tremolo(build.context, build.at, 13, 0.5);
      lump.connect(build.body);
      const muffler = filterInto(build, lump, 'lowpass', 260);
      const engine = motor(build, muffler, 'sawtooth', 46, 0.7);
      const second = motor(build, muffler, 'square', 92, 0.25);
      loopedNoise(build, lump, 'lowpass', 350, 0.7, 0.5, 1.5);
      return (pitch, at) => {
        engine.frequency.setTargetAtTime(46 * pitch, at, spinSeconds * 2);
        second.frequency.setTargetAtTime(92 * pitch, at, spinSeconds * 2);
        muffler.frequency.setTargetAtTime(160 + 220 * pitch, at, spinSeconds * 2);
      };
    },
  },
  // Rollers and a mains hum, barely there.
  belt: {
    loudness: 0.22,
    build(build) {
      const rollers = tremolo(build.context, build.at, 5.5, 0.25);
      rollers.connect(build.body);
      loopedNoise(build, rollers, 'lowpass', 240, 0.7, 0.7, 0.9);
      motor(build, build.body, 'sine', 100, 0.1);
      return fixedPitch;
    },
  },
};

/** Starts one machine's voice, silent until its level is raised. */
export function startMachine(name: MachineName, context: BaseAudioContext, output: AudioNode, at = context.currentTime): MachineVoice {
  const design = designs[name];
  const body = context.createGain();
  body.gain.value = design.loudness;
  const level = context.createGain();
  level.gain.value = 0;
  const panner = context.createStereoPanner();
  body.connect(level).connect(panner).connect(output);
  const setPitch = design.build({ context, body, at });
  return { level: level.gain, pan: panner.pan, setPitch };
}

/** Speed of the drill's motor for a hole of a given diameter: 10 mm is the usual speed. */
export function drillPitch(diameter: number): number {
  return Math.pow(10 / Math.max(4, diameter), 0.4);
}
