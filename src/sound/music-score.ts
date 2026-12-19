// "Morning shift": the built-in music, written as rules instead of a recording. Slow chords in
// D major, a bass, a soft mallet tune that never repeats exactly, and light percussion that
// comes and goes. It plays until music files are added (see public/music/tracks.json).
import { seededRandom } from '../game/orders.ts';

export const musicTitle = 'Morning shift';
export const beatsPerMinute = 76;
export const beatsPerBar = 4;
/** The arrangement (which instruments play) comes round every 32 bars. */
export const barsPerRound = 32;

export type MusicVoiceName = 'pad' | 'bass' | 'mallet' | 'shaker' | 'block' | 'kick';

export interface MusicNote {
  voice: MusicVoiceName;
  /** Beats after the start of the bar. */
  beat: number;
  /** How long it is held, in beats. */
  beats: number;
  /** MIDI note number; 0 for percussion. */
  midi: number;
  /** 0 to 1. */
  level: number;
}

interface Chord {
  pad: number[];
  bass: number;
  /** Mallet notes that sit well on this chord, low to high. */
  tune: number[];
}

// Each chord lasts two bars. All notes are in D major.
const chords: Chord[] = [
  { pad: [50, 57, 61, 66], bass: 38, tune: [69, 73, 74, 78, 81] }, // D major 7
  { pad: [47, 57, 62, 66], bass: 47, tune: [69, 71, 74, 78, 83] }, // B minor 7
  { pad: [43, 59, 62, 66], bass: 43, tune: [71, 74, 78, 79, 83] }, // G major 7
  { pad: [45, 52, 59, 61], bass: 45, tune: [69, 73, 76, 78, 81] }, // A with an added 9th
  { pad: [54, 57, 61, 64], bass: 38, tune: [69, 73, 76, 78, 81] }, // D major 9
  { pad: [54, 57, 61, 64], bass: 42, tune: [69, 73, 76, 78, 81] }, // F sharp minor 7
  { pad: [43, 59, 62, 66], bass: 43, tune: [71, 74, 78, 79, 83] }, // G major 7
  { pad: [45, 62, 64, 67], bass: 45, tune: [69, 74, 76, 79, 81] }, // A 7 suspended
];

export const scaleOfD = [2, 4, 6, 7, 9, 11, 1];

/** The notes that start in one bar. `bar` counts from 0 and never wraps: the tune keeps changing. */
export function notesInBar(bar: number): MusicNote[] {
  const notes: MusicNote[] = [];
  const place = bar % barsPerRound;
  const chord = chords[Math.floor(bar / 2) % chords.length]!;
  const firstOfChord = bar % 2 === 0;

  if (firstOfChord) {
    for (const midi of chord.pad) notes.push({ voice: 'pad', beat: 0, beats: beatsPerBar * 2, midi, level: 0.5 });
  }
  if (place >= 2) {
    notes.push({ voice: 'bass', beat: 0, beats: 2.5, midi: chord.bass, level: 0.7 });
    if (!firstOfChord) notes.push({ voice: 'bass', beat: 2.5, beats: 1.5, midi: chord.bass + 7, level: 0.45 });
  }

  // The tune rests for the opening bars and takes a breath half way round.
  const tunePlays = place >= 4 && place !== 16 && place !== 17;
  if (tunePlays) {
    const random = seededRandom(7919 * (bar + 1));
    let step = Math.floor(random() * chord.tune.length);
    for (let eighth = 0; eighth < beatsPerBar * 2; eighth++) {
      const onBeat = eighth % 2 === 0;
      const chance = eighth === 0 ? 0.75 : onBeat ? 0.45 : 0.22;
      const roll = random();
      const move = Math.floor(random() * 3) - 1;
      if (roll > chance) continue;
      step = Math.max(0, Math.min(chord.tune.length - 1, step + move));
      notes.push({ voice: 'mallet', beat: eighth / 2, beats: 1, midi: chord.tune[step]!, level: onBeat ? 0.6 : 0.42 });
    }
  }

  const rhythmPlays = (place >= 8 && place < 16) || (place >= 20 && place < 30);
  if (rhythmPlays) {
    for (let eighth = 0; eighth < beatsPerBar * 2; eighth++) {
      notes.push({ voice: 'shaker', beat: eighth / 2, beats: 0.25, midi: 0, level: eighth % 2 === 0 ? 0.5 : 0.28 });
    }
    notes.push({ voice: 'kick', beat: 0, beats: 0.5, midi: 0, level: 0.6 }, { voice: 'kick', beat: 2.5, beats: 0.5, midi: 0, level: 0.4 });
    notes.push({ voice: 'block', beat: 1, beats: 0.25, midi: 0, level: 0.45 }, { voice: 'block', beat: 3, beats: 0.25, midi: 0, level: 0.5 });
  }
  return notes;
}
