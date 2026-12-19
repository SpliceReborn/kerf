// Plays the music: files listed in public/music/tracks.json when there are any, otherwise the
// built-in piece from music-score.ts, played by a few simple instruments.
import { bell, followLevel, noise, noteFrequency, tone } from './synthesis.ts';
import { beatsPerBar, beatsPerMinute, musicTitle, notesInBar, type MusicNote } from './music-score.ts';

export const secondsPerBeat = 60 / beatsPerMinute;
export const secondsPerBar = secondsPerBeat * beatsPerBar;

/** Where the built-in instruments play into: straight out, or through the echo. */
export interface MusicRoom {
  direct: AudioNode;
  echo: AudioNode;
}

/** Loudness of the built-in piece, set from measurements of the rendered music. */
const builtInLoudness = 0.26;

export function buildMusicRoom(context: BaseAudioContext, output: AudioNode): MusicRoom {
  const direct = context.createGain();
  direct.gain.value = builtInLoudness;
  direct.connect(output);
  // The mallet repeats, quieter and duller each time, three quarters of a beat apart.
  const echo = context.createDelay(2);
  echo.delayTime.value = secondsPerBeat * 0.75;
  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 2200;
  const again = context.createGain();
  again.gain.value = 0.38;
  const heard = context.createGain();
  heard.gain.value = 0.45;
  echo.connect(dull).connect(again).connect(echo);
  dull.connect(heard).connect(direct);
  return { direct, echo };
}

export function drawNote(context: BaseAudioContext, room: MusicRoom, at: number, note: MusicNote): void {
  const held = note.beats * secondsPerBeat;
  const frequency = note.midi ? noteFrequency(note.midi) : 0;
  switch (note.voice) {
    case 'pad': {
      // Two slightly mistuned saws behind a low filter: a warm, slow swell.
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 720;
      filter.Q.value = 0.4;
      const swell = context.createGain();
      followLevel(swell.gain, at, [[0, 0], [1.5, note.level * 0.2], [held - 0.2, note.level * 0.16], [held + 1.8, 0]]);
      filter.connect(swell).connect(room.direct);
      for (const cents of [-6, 6]) {
        const saw = context.createOscillator();
        saw.type = 'sawtooth';
        saw.frequency.value = frequency;
        saw.detune.value = cents;
        saw.connect(filter);
        saw.start(at);
        saw.stop(at + held + 1.9);
      }
      break;
    }
    case 'bass':
      tone(context, room.direct, at, { type: 'sine', frequency, level: [[0, 0], [0.03, note.level * 0.28], [held * 0.6, note.level * 0.17], [held, 0]] });
      // An octave up, so small speakers that cannot play the low note still show it.
      tone(context, room.direct, at, { type: 'triangle', frequency: frequency * 2, level: [[0, 0], [0.03, note.level * 0.1], [held * 0.5, note.level * 0.04], [held, 0]] });
      break;
    case 'mallet': {
      const struck = context.createGain();
      struck.connect(room.direct);
      struck.connect(room.echo);
      bell(context, struck, at, { frequency, level: note.level * 0.4, ringSeconds: 0.24, partials: [[1, 1], [3, 0.12], [4, 0.05]] });
      break;
    }
    case 'shaker':
      noise(context, room.direct, at, { filter: 'highpass', frequency: 6500, level: [[0, note.level * 0.16], [0.035, 0]] });
      break;
    case 'block':
      tone(context, room.direct, at, { type: 'sine', frequency: 840, level: [[0, 0], [0.002, note.level * 0.3], [0.05, 0]] });
      break;
    case 'kick':
      tone(context, room.direct, at, { type: 'sine', frequency: [[0, 120], [0.09, 52]], level: [[0, 0], [0.004, note.level * 0.4], [0.2, 0]] });
      break;
  }
}

export function drawBar(context: BaseAudioContext, room: MusicRoom, at: number, bar: number): void {
  for (const note of notesInBar(bar)) drawNote(context, room, at + note.beat * secondsPerBeat, note);
}

export interface Track {
  /** File name inside public/music/. */
  file: string;
  title: string;
  /** 0 to 1, to match a loud file to the others; 1 when left out. */
  volume?: number;
}

/** Reads tracks.json, dropping entries without a file name. Anything unexpected gives no tracks. */
export function tracksFrom(listed: unknown): Track[] {
  const list = (listed as { tracks?: unknown } | null)?.tracks;
  if (!Array.isArray(list)) return [];
  return list
    .filter((entry): entry is Track => typeof entry?.file === 'string' && entry.file.length > 0)
    .map((entry) => ({
      file: entry.file,
      title: typeof entry.title === 'string' && entry.title ? entry.title : entry.file.replace(/\.[^.]+$/, ''),
      volume: typeof entry.volume === 'number' ? Math.max(0, Math.min(1, entry.volume)) : 1,
    }));
}

// A play interrupted by a pause is not a broken file; broken files report through "error".
const ignoreInterruptedPlay = () => {};

/** Loudness of music files next to the effects: a file at -16 LUFS plays as loud as the built-in piece. */
const fileLoudness = 0.3;
const crossFadeSeconds = 2.5;

export class Music {
  private context: AudioContext;
  private output: AudioNode;
  private room: MusicRoom;
  private tracks: Track[] = [];
  private folder: string;
  private playing = false;
  // Built-in piece
  private nextBar = 0;
  private nextBarAt = 0;
  private timer: number | undefined;
  // Files: two players, so one track can fade into the next (or into itself).
  private players: Array<{ element: HTMLAudioElement; gain: GainNode }> = [];
  private current = -1;
  private trackIndex = -1;
  private failures = 0;

  constructor(context: AudioContext, output: AudioNode, folder: string) {
    this.context = context;
    this.output = output;
    this.folder = folder;
    this.room = buildMusicRoom(context, output);
  }

  /** What is playing, for the settings panel; null while the music is off. */
  title(): string | null {
    if (!this.playing) return null;
    if (this.tracks.length === 0) return `${musicTitle}, made in your browser`;
    return this.tracks[Math.max(0, this.trackIndex)]!.title;
  }

  /** Switches from the built-in piece to files. Call before or after play. */
  useTracks(tracks: Track[]): void {
    const wasPlaying = this.playing;
    this.stop();
    this.tracks = tracks;
    this.failures = 0;
    if (wasPlaying) this.play();
  }

  play(): void {
    if (this.playing) return;
    this.playing = true;
    if (this.tracks.length > 0) {
      this.playNextTrack();
      return;
    }
    this.nextBar = 0;
    this.nextBarAt = this.context.currentTime + 0.15;
    this.scheduleBars();
    this.timer = window.setInterval(() => this.scheduleBars(), 250);
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    window.clearInterval(this.timer);
    for (const player of this.players) {
      player.element.pause();
      player.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.05);
    }
    this.current = -1;
    this.trackIndex = -1;
  }

  /** The tab is hidden or sound is off: files must be paused by hand, the context does the rest. */
  hold(held: boolean): void {
    const player = this.players[this.current];
    if (!this.playing || !player) return;
    if (held) player.element.pause();
    else void player.element.play().catch(ignoreInterruptedPlay);
  }

  private scheduleBars(): void {
    // A bar is handed to the audio clock a little before it starts. After a long stall (a
    // hidden tab) the piece picks up from now instead of rushing through the missed bars.
    const now = this.context.currentTime;
    if (this.nextBarAt < now) this.nextBarAt = now + 0.1;
    while (this.nextBarAt < now + 0.8) {
      drawBar(this.context, this.room, this.nextBarAt, this.nextBar);
      this.nextBar += 1;
      this.nextBarAt += secondsPerBar;
    }
  }

  private playerAt(index: number): { element: HTMLAudioElement; gain: GainNode } {
    let player = this.players[index];
    if (player) return player;
    const element = new Audio();
    element.preload = 'auto';
    const gain = this.context.createGain();
    gain.gain.value = 0;
    this.context.createMediaElementSource(element).connect(gain).connect(this.output);
    player = { element, gain };
    element.addEventListener('timeupdate', () => {
      // Near its end the playing track hands over to the next, so there is never a gap.
      const fade = Math.min(crossFadeSeconds, (element.duration || 0) / 4);
      if (this.playing && this.players[this.current] === player && element.duration - element.currentTime <= fade) this.playNextTrack();
    });
    element.addEventListener('error', () => this.players[this.current] === player && this.trackFailed());
    this.players[index] = player;
    return player;
  }

  private playNextTrack(): void {
    const now = this.context.currentTime;
    const leaving = this.players[this.current];
    this.current = this.current === 0 ? 1 : 0;
    this.trackIndex = (this.trackIndex + 1) % this.tracks.length;
    const track = this.tracks[this.trackIndex]!;
    const player = this.playerAt(this.current);
    player.element.src = `${this.folder}${encodeURIComponent(track.file)}`;
    player.element.currentTime = 0;
    player.gain.gain.cancelScheduledValues(now);
    player.gain.gain.setValueAtTime(0, now);
    player.gain.gain.linearRampToValueAtTime(fileLoudness * (track.volume ?? 1), now + (leaving ? crossFadeSeconds : 0.05));
    if (leaving) {
      leaving.gain.gain.cancelScheduledValues(now);
      leaving.gain.gain.setTargetAtTime(0, now, crossFadeSeconds / 3);
    }
    void player.element.play().catch(ignoreInterruptedPlay);
  }

  /** A file that will not load or play is skipped; when none plays, the built-in piece does. */
  private trackFailed(): void {
    if (!this.playing || this.tracks.length === 0) return;
    this.failures += 1;
    if (this.failures >= this.tracks.length) {
      this.useTracks([]);
      return;
    }
    this.playNextTrack();
  }
}
