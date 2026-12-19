// A page for listening to every sound on its own (http://localhost:4380/sounds.html on the dev
// server; not part of the built game). The listen run in e2e/listen uses `window.kerfSounds`
// to render each sound to a file and measure it.
import { buildMix } from './sound/mix.ts';
import { machineNames, startMachine, type MachineName } from './sound/machine-loops.ts';
import { buildMusicRoom, drawBar, secondsPerBar } from './sound/music.ts';
import { musicTitle } from './sound/music-score.ts';
import { SoundPlayer } from './sound/sound-player.ts';
import { renderSound, soundNames, soundRecipes, type SoundName } from './sound/sound-recipes.ts';
import { element } from './ui/dom.ts';

const player = new SoundPlayer();
for (const gesture of ['pointerdown', 'keydown'] as const) window.addEventListener(gesture, () => player.start(), { capture: true });

const pad = (title: string, detail: string) => element('button', { type: 'button', class: 'pad' }, title, element('small', {}, detail));

const effects = element('div', { class: 'pads' });
for (const name of soundNames) {
  const button = pad(name, `${soundRecipes[name].seconds} s · level ${soundRecipes[name].level}`);
  button.addEventListener('click', () => player.play(name));
  effects.append(button);
}

const machines = element('div', { class: 'pads' });
for (const name of machineNames) {
  const button = pad(name, 'click to run, click to stop');
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    const run = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(run));
    player.setMachine(name, run ? 1 : 0);
  });
  machines.append(button);
}

const music = pad('Music', musicTitle);
music.setAttribute('aria-pressed', String(player.currentSettings().music));
music.addEventListener('click', () => {
  const on = !player.currentSettings().music;
  player.change({ music: on });
  music.setAttribute('aria-pressed', String(on));
});

document.getElementById('board')!.append(
  element('h1', {}, 'Kerf: sound board'),
  element('p', {}, 'Every sound in the game, drawn by code in this browser. Click one to hear it on its own. The settings (volume, music on or off) are the game’s own.'),
  element('h2', {}, 'Short sounds'),
  effects,
  element('h2', {}, 'Machines, at the level of one machine seen close up'),
  machines,
  element('h2', {}, 'Music'),
  element('div', { class: 'pads' }, music),
);

// ---------------------------------------------------------------------------------------------
// Rendering to files, for the listen run

const renderRate = 44100;

/** A 16-bit WAV file of a rendered buffer, as base64 so it can cross to the test process. */
function wavFile(buffer: AudioBuffer): string {
  const channels = buffer.numberOfChannels;
  const data = new DataView(new ArrayBuffer(44 + buffer.length * channels * 2));
  const text = (offset: number, value: string) => [...value].forEach((letter, i) => data.setUint8(offset + i, letter.charCodeAt(0)));
  text(0, 'RIFF');
  data.setUint32(4, 36 + buffer.length * channels * 2, true);
  text(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, channels, true);
  data.setUint32(24, buffer.sampleRate, true);
  data.setUint32(28, buffer.sampleRate * channels * 2, true);
  data.setUint16(32, channels * 2, true);
  data.setUint16(34, 16, true);
  text(36, 'data');
  data.setUint32(40, buffer.length * channels * 2, true);
  const samples = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
  for (let i = 0; i < buffer.length; i++) {
    for (let channel = 0; channel < channels; channel++) {
      data.setInt16(44 + (i * channels + channel) * 2, Math.round(Math.max(-1, Math.min(1, samples[channel]![i]!)) * 32767), true);
    }
  }
  let binary = '';
  const bytes = new Uint8Array(data.buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export interface Rendered {
  name: string;
  kind: 'sound' | 'machine' | 'music' | 'loudest moment';
  seconds: number;
  /** Largest sample, 0 to 1 (above 1 would distort). */
  peak: number;
  /** Average level: root mean square of the samples. */
  level: number;
  /** Size of the last sample: a sound must end on silence or it clicks. */
  lastSample: number;
  wav: string;
}

function measured(name: string, kind: Rendered['kind'], buffer: AudioBuffer): Rendered {
  let peak = 0;
  let sum = 0;
  let lastSample = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (const sample of samples) {
      peak = Math.max(peak, Math.abs(sample));
      sum += sample * sample;
    }
    lastSample = Math.max(lastSample, Math.abs(samples[samples.length - 1]!));
  }
  return { name, kind, seconds: buffer.duration, peak, level: Math.sqrt(sum / (buffer.length * buffer.numberOfChannels)), lastSample, wav: wavFile(buffer) };
}

async function renderMachine(name: MachineName): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(2, renderRate * 3, renderRate);
  startMachine(name, context, context.destination, 0).level.value = 1;
  return context.startRendering();
}

/** Sixteen bars from bar 4: the tune, then the percussion joining at bar 8. */
async function renderMusic(): Promise<AudioBuffer> {
  const bars = 16;
  const context = new OfflineAudioContext(2, Math.ceil(renderRate * secondsPerBar * bars), renderRate);
  const room = buildMusicRoom(context, context.destination);
  for (let bar = 0; bar < bars; bar++) drawBar(context, room, bar * secondsPerBar, bar + 4);
  return context.startRendering();
}

/** Everything at once through the real mix at full volume: the loudest the game can get. */
async function renderLoudestMoment(): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(2, renderRate * 6, renderRate);
  const mix = buildMix(context);
  for (const name of machineNames) startMachine(name, context, mix.floorSounds, 0).level.value = 1;
  const room = buildMusicRoom(context, mix.music);
  for (let bar = 0; bar < 2; bar++) drawBar(context, room, bar * secondsPerBar, bar + 8);
  const together: SoundName[] = ['payment', 'level-up', 'drill-cut', 'part-stacked', 'purchase', 'air-brake'];
  for (const name of together) {
    const source = context.createBufferSource();
    source.buffer = await renderSound(name);
    source.connect(mix.interfaceSounds);
    source.start(2);
  }
  return context.startRendering();
}

async function renderEverything(): Promise<Rendered[]> {
  const rendered: Rendered[] = [];
  for (const name of soundNames) rendered.push(measured(name, 'sound', await renderSound(name)));
  for (const name of machineNames) rendered.push(measured(name, 'machine', await renderMachine(name)));
  rendered.push(measured('music', 'music', await renderMusic()));
  rendered.push(measured('everything-at-once', 'loudest moment', await renderLoudestMoment()));
  return rendered;
}

(window as unknown as { kerfSounds: unknown }).kerfSounds = { renderEverything };
document.body.dataset.ready = 'true';
