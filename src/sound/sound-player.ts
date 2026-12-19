// Owns the audio context and everything that plays through it. The rest of the game asks for
// sounds by name and never touches Web Audio.
import { buildMix, doorClosedHertz, doorClosedLevel, doorOpenHertz, type Mix } from './mix.ts';
import { machineNames, startMachine, type MachineName, type MachineVoice } from './machine-loops.ts';
import { Music, tracksFrom, type Track } from './music.ts';
import { musicTitle } from './music-score.ts';
import { renderSoundBank, soundRecipes, type SoundBank, type SoundName, type SoundRecipe } from './sound-recipes.ts';
import { gainForVolume, loadSoundSettings, saveSoundSettings, type SoundSettings } from './sound-settings.ts';

export interface PlayOptions {
  /** Loudness next to the sound's usual level; 1 when left out. */
  gain?: number;
  /** Playback speed: above 1 is higher and shorter. */
  rate?: number;
  /** -1 is left, 1 is right. */
  pan?: number;
  /** Floor sounds are dulled while the bench is open. */
  onFloor?: boolean;
}

export interface SoundStatus {
  /** The browser has let sound start (after the first click or key press). */
  started: boolean;
  settings: SoundSettings;
  /** Names of the sounds played since the page opened, oldest first. */
  played: SoundName[];
  /** Level each machine voice is set to, 0 when silent. */
  machines: Record<MachineName, number>;
  /** What the music player is playing, or null. */
  music: string | null;
  /** Loudness measured right now after each switch, 0 when silent. */
  heard: { effects: number; music: number };
  soundsRendered: number;
  renderMilliseconds: number;
}

const mostAtOnce = 14;
const musicFolder = `${import.meta.env.BASE_URL}music/`;

export class SoundPlayer {
  private settings = loadSoundSettings();
  private context: AudioContext | null = null;
  private mix: Mix | null = null;
  private bank: SoundBank | null = null;
  private voices = new Map<MachineName, MachineVoice>();
  private sent = new Map<MachineName, { level: number; pan: number; pitch: number }>();
  private lastPlayed = new Map<SoundName, number>();
  private played: SoundName[] = [];
  private sounding = 0;
  private music: Music | null = null;
  private tracks: Track[] = [];
  private musicStops: number | undefined;
  private tabHidden = false;
  private floorIsMuffled = false;
  /** When the context was made, on the page clock. It takes a moment to start running. */
  private madeAt = 0;
  private meters: { effects: AnalyserNode; music: AnalyserNode } | null = null;
  /** Called when the settings change, from the panel or the M key. */
  onChange: () => void = () => {};

  constructor() {
    void renderSoundBank().then((bank) => (this.bank = bank));
    void fetch(`${musicFolder}tracks.json`)
      .then((response) => (response.ok ? response.json() : null))
      .then((listed) => {
        this.tracks = tracksFrom(listed);
        if (this.tracks.length > 0) this.music?.useTracks(this.tracks);
        this.onChange();
      })
      // No list, or not JSON: the built-in music plays.
      .catch(() => {});
    document.addEventListener('visibilitychange', () => {
      this.tabHidden = document.visibilityState === 'hidden';
      this.applySettings();
    });
  }

  currentSettings(): SoundSettings {
    return { ...this.settings };
  }

  /** Browsers allow sound only after a click or key press: call this from every one. */
  start(): void {
    if (this.context) {
      if (this.context.state === 'suspended' && this.shouldRun()) void this.context.resume();
      return;
    }
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    this.madeAt = performance.now();
    const mix = buildMix(context);
    this.mix = mix;
    mix.master.gain.value = 0;
    mix.music.gain.value = 0;
    mix.effects.gain.value = this.settings.effects ? 1 : 0;
    for (const name of machineNames) {
      this.voices.set(name, startMachine(name, context, mix.floorSounds));
      this.sent.set(name, { level: 0, pan: 0, pitch: 1 });
    }
    const meter = (source: AudioNode) => {
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      return analyser;
    };
    this.meters = { effects: meter(mix.effects), music: meter(mix.music) };
    this.music = new Music(context, mix.music, musicFolder);
    if (this.tracks.length > 0) this.music.useTracks(this.tracks);
    this.applySettings(true);
  }

  change(changes: Partial<SoundSettings>): void {
    const turnedOn = (changes.sound && !this.settings.sound) || (changes.effects && !this.settings.effects);
    this.settings = { ...this.settings, ...changes };
    saveSoundSettings(this.settings);
    this.applySettings();
    // A moment later: turning "Sound" on has to wake the audio context first.
    if (turnedOn) window.setTimeout(() => this.play('switch-on'), 150);
    this.onChange();
  }

  /** What the settings panel names as playing: null while the music is off. */
  musicPlaying(): string | null {
    if (!this.settings.sound || !this.settings.music) return null;
    return this.music?.title() ?? this.tracks[0]?.title ?? `${musicTitle}, made in your browser`;
  }

  play(name: SoundName, options: PlayOptions = {}): void {
    const context = this.context;
    const buffer = this.bank?.buffers.get(name);
    if (!context || !this.mix || !buffer) return;
    if (!this.settings.sound || !this.settings.effects) return;
    // A sound asked for while the context is still starting waits for it, so the first click
    // is heard. Later, a stopped context (hidden tab) drops sounds instead of saving them up.
    const starting = context.state === 'suspended' && this.shouldRun() && performance.now() - this.madeAt < 500;
    if (context.state !== 'running' && !starting) return;
    const recipe: SoundRecipe = soundRecipes[name];
    const now = context.currentTime;
    const last = this.lastPlayed.get(name);
    if (last !== undefined && now - last < recipe.gapSeconds) return;
    if (this.sounding >= mostAtOnce) return;
    this.lastPlayed.set(name, now);
    this.played.push(name);
    if (this.played.length > 400) this.played.splice(0, 100);

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = options.rate ?? 1;
    let node: AudioNode = source;
    if (options.gain !== undefined && options.gain !== 1) {
      const gain = context.createGain();
      gain.gain.value = options.gain;
      node = node.connect(gain);
    }
    if (options.pan) {
      const panner = context.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, options.pan));
      node = node.connect(panner);
    }
    node.connect(options.onFloor ? this.mix.floorSounds : this.mix.interfaceSounds);
    this.sounding += 1;
    source.addEventListener('ended', () => (this.sounding -= 1));
    source.start();
  }

  /** Turns one kind of machine up or down. Cheap to call every frame: it acts only on a change. */
  setMachine(name: MachineName, level: number, pan = 0, pitch = 1): void {
    const voice = this.voices.get(name);
    const sent = this.sent.get(name);
    if (!voice || !sent || !this.context) return;
    const now = this.context.currentTime;
    if (Math.abs(level - sent.level) > 0.01 || (level === 0 && sent.level !== 0)) {
      voice.level.setTargetAtTime(level, now, 0.035);
      sent.level = level;
    }
    if (Math.abs(pan - sent.pan) > 0.03) {
      voice.pan.setTargetAtTime(pan, now, 0.08);
      sent.pan = pan;
    }
    if (Math.abs(pitch - sent.pitch) > 0.01) {
      voice.setPitch(pitch, now);
      sent.pitch = pitch;
    }
  }

  /** The bench covers the floor: its sounds come through as if from the next room. */
  setFloorMuffled(muffled: boolean): void {
    if (muffled === this.floorIsMuffled || !this.context || !this.mix) return;
    this.floorIsMuffled = muffled;
    const now = this.context.currentTime;
    this.mix.floorDoor.frequency.setTargetAtTime(muffled ? doorClosedHertz : doorOpenHertz, now, 0.08);
    this.mix.floorLevel.gain.setTargetAtTime(muffled ? doorClosedLevel : 1, now, 0.08);
  }

  /** For the specs and the sound board: what is set and what is coming out. */
  status(): SoundStatus {
    const machines = {} as Record<MachineName, number>;
    for (const name of machineNames) machines[name] = this.sent.get(name)?.level ?? 0;
    const running = this.context?.state === 'running';
    return {
      started: running,
      settings: this.currentSettings(),
      played: [...this.played],
      machines,
      music: this.music?.title() ?? null,
      // A stopped context keeps its last samples in the meters: report silence instead.
      heard: running ? { effects: loudness(this.meters?.effects), music: loudness(this.meters?.music) } : { effects: 0, music: 0 },
      soundsRendered: this.bank?.buffers.size ?? 0,
      renderMilliseconds: this.bank?.milliseconds ?? 0,
    };
  }

  private shouldRun(): boolean {
    return this.settings.sound && !this.tabHidden;
  }

  private applySettings(first = false): void {
    const context = this.context;
    const mix = this.mix;
    const music = this.music;
    if (!context || !mix || !music) return;
    const now = context.currentTime;
    mix.master.gain.setTargetAtTime(this.settings.sound ? gainForVolume(this.settings.volume) : 0, now, 0.03);
    mix.effects.gain.setTargetAtTime(this.settings.effects ? 1 : 0, now, 0.03);
    // The music comes in gently the first time, and steps aside quickly when switched off.
    mix.music.gain.setTargetAtTime(this.settings.music ? 1 : 0, now, first ? 0.9 : 0.12);
    window.clearTimeout(this.musicStops);
    if (this.settings.music) music.play();
    else this.musicStops = window.setTimeout(() => music.stop(), 500);
    const run = this.shouldRun();
    music.hold(!run);
    if (run && context.state === 'suspended') void context.resume();
    // Suspended a moment later, so the fade above is heard instead of a cut.
    if (!run && context.state === 'running') window.setTimeout(() => !this.shouldRun() && void context.suspend(), 150);
  }
}

function loudness(meter: AnalyserNode | undefined): number {
  if (!meter) return 0;
  const samples = new Float32Array(meter.fftSize);
  meter.getFloatTimeDomainData(samples);
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / samples.length);
}
