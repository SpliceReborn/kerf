// How the sounds are joined on their way to the speakers. Built the same way on the live
// context and on an offline one, so the loudest moment of the game can be rendered and measured.
export interface Mix {
  /** Clicks, chimes and bench sounds: heard as they are. */
  interfaceSounds: GainNode;
  /** Machines and everything else on the factory floor. */
  floorSounds: GainNode;
  /** Dulls and quietens the floor while the bench covers it, like a door closing on the shop. */
  floorDoor: BiquadFilterNode;
  floorLevel: GainNode;
  /** The "Sound effects" switch. */
  effects: GainNode;
  /** The "Music" switch. */
  music: GainNode;
  /** The "Sound" switch and the "Volume" slider. */
  master: GainNode;
}

export const doorOpenHertz = 18000;
export const doorClosedHertz = 650;
export const doorClosedLevel = 0.45;

export function buildMix(context: BaseAudioContext): Mix {
  const interfaceSounds = context.createGain();
  const floorSounds = context.createGain();
  const floorDoor = context.createBiquadFilter();
  floorDoor.type = 'lowpass';
  floorDoor.frequency.value = doorOpenHertz;
  floorDoor.Q.value = 0.5;
  const floorLevel = context.createGain();
  const effects = context.createGain();
  const music = context.createGain();
  const master = context.createGain();
  // Catches the rare pile-up (four lines, a payment and a level together) before it distorts.
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  interfaceSounds.connect(effects);
  floorSounds.connect(floorDoor).connect(floorLevel).connect(effects);
  effects.connect(master);
  music.connect(master);
  master.connect(limiter).connect(context.destination);
  return { interfaceSounds, floorSounds, floorDoor, floorLevel, effects, music, master };
}
