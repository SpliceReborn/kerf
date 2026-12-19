import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, newGame, startJob, type GameState } from '../game/state.ts';
import { lineActivity, type LineActivity } from '../game/line-motion.ts';
import type { Cut } from '../game/parts.ts';
import { combinedLevel, FloorWatcher, hearing, type Listener } from './floor-events.ts';
import { tracksFrom } from './music.ts';
import { barsPerRound, notesInBar, scaleOfD } from './music-score.ts';
import { defaultSoundSettings, gainForVolume, parseSoundSettings } from './sound-settings.ts';

const fourHoles: Cut[] = [
  { kind: 'hole', x: -17, y: 0, diameter: 10 },
  { kind: 'hole', x: 0, y: 0, diameter: 10 },
  { kind: 'hole', x: 17, y: 0, diameter: 10 },
  { kind: 'hole', x: 0, y: 14, diameter: 10 },
];

function shopMakingFirstOrder(): GameState {
  const state = newGame();
  assert.deepEqual(startJob(state, 'order-first', 0, fourHoles, 66.08), { ok: true });
  return state;
}

/** Runs the shop in frame-sized steps and collects what the floor would play. */
function playThrough(state: GameState, seconds: number, watcher = new FloorWatcher()): { sounds: string[]; activities: LineActivity[] } {
  const sounds: string[] = [];
  const activities: LineActivity[] = [];
  for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) {
    advance(state, 1 / 60);
    const now = state.lines.map((line) => lineActivity(line, state.time));
    activities.push(now[0]!);
    for (const event of watcher.watch(state, now)) sounds.push(event.sound);
  }
  return { sounds, activities };
}

const count = (sounds: string[], name: string) => sounds.filter((sound) => sound === name).length;

test('an idle line makes no sound', () => {
  const activity = lineActivity(newGame().lines[0]!, 0);
  assert.deepEqual([activity.saw, activity.drill, activity.mill, activity.robot, activity.truckNear], [0, 0, 0, 0, 0]);
  assert.equal(activity.beltCarries, false);
});

test('a whole order is heard from the first cut to the payment', () => {
  const state = shopMakingFirstOrder();
  const watcher = new FloorWatcher();
  watcher.watch(state, state.lines.map((line) => lineActivity(line, state.time)));
  const { sounds, activities } = playThrough(state, 200, watcher);
  assert.equal(state.completedOrders, 1);
  // Eight parts: each is scanned, gripped and stacked once; one truck; one payment.
  for (const perPart of ['scan-passed', 'robot-grips', 'part-stacked']) assert.equal(count(sounds, perPart), 8, perPart);
  for (const once of ['air-brake', 'tote-loaded', 'payment']) assert.equal(count(sounds, once), 1, once);
  assert.equal(count(sounds, 'late-payment'), 0);
  assert.ok(sounds.indexOf('air-brake') < sounds.indexOf('tote-loaded') && sounds.indexOf('tote-loaded') < sounds.indexOf('payment'));
  // The saw, the drill, the robot and the truck were each heard, and the mill never (no mill, no milled cut).
  assert.ok(activities.some((a) => a.saw === 1) && activities.some((a) => a.drill === 1 && a.drillDiameter === 10));
  assert.ok(activities.some((a) => a.drill === 1 && a.drillDiameter === 6), 'the bolt holes are drilled on the line too');
  assert.ok(activities.some((a) => a.robot === 1) && activities.some((a) => a.truckNear === 1));
  assert.ok(activities.every((a) => a.mill === 0));
  // Once paid, the line is silent again.
  assert.deepEqual(lineActivity(state.lines[0]!, state.time), lineActivity(newGame().lines[0]!, 0));
});

test('the first look at a shop plays nothing, whatever state it is in', () => {
  const state = shopMakingFirstOrder();
  advance(state, 30);
  const watcher = new FloorWatcher();
  assert.deepEqual(watcher.watch(state, state.lines.map((line) => lineActivity(line, state.time))), []);
  // A new shop (Start a new shop) is a first look again.
  const fresh = newGame();
  assert.deepEqual(watcher.watch(fresh, fresh.lines.map((line) => lineActivity(line, fresh.time))), []);
});

test('a new order on the board and a line starting are heard once each', () => {
  const state = newGame();
  const watcher = new FloorWatcher();
  watcher.watch(state, [lineActivity(state.lines[0]!, 0)]);
  const { sounds } = playThrough(state, 40, watcher);
  assert.equal(count(sounds, 'order-arrives'), state.board.length - 1);
  startJob(state, 'order-first', 0, fourHoles, 66.08);
  const started = watcher.watch(state, [lineActivity(state.lines[0]!, state.time)]);
  assert.deepEqual(started.filter((event) => event.sound === 'line-starts'), [{ sound: 'line-starts', line: 0, place: 0 }]);
});

test('an order that runs past its due time warns once and pays with the late sound', () => {
  const state = shopMakingFirstOrder();
  state.lines[0]!.job!.dueAt = state.time + 20;
  const { sounds } = playThrough(state, 200);
  assert.equal(count(sounds, 'running-late'), 1);
  assert.equal(count(sounds, 'late-payment'), 1);
  assert.equal(count(sounds, 'payment'), 0);
});

test('zooming in on a machine turns it up, and a machine to the right is heard on the right', () => {
  const overview: Listener = { x: 40, z: -10, distance: 1420, rightX: 1, rightZ: 0 };
  const closeUp: Listener = { ...overview, x: -150, z: 0, distance: 510 };
  const far = hearing(overview, -150, 0);
  const near = hearing(closeUp, -150, 0);
  assert.ok(near.gain > far.gain * 1.8, `${near.gain} against ${far.gain}`);
  assert.ok(Math.abs(near.pan) < 0.01);
  assert.ok(hearing(overview, 400, -10).pan > 0.3 && hearing(overview, -400, -10).pan < -0.3);
  // Four machines at once are louder than one, and never past full.
  assert.ok(combinedLevel(4 * far.gain) > combinedLevel(far.gain) && combinedLevel(40) <= 1);
});

test('the built-in music stays in D major and brings its instruments in and out', () => {
  const voicesIn = (bar: number) => new Set(notesInBar(bar).map((note) => note.voice));
  for (let bar = 0; bar < barsPerRound * 3; bar++) {
    for (const note of notesInBar(bar)) {
      if (note.midi) assert.ok(scaleOfD.includes(note.midi % 12), `bar ${bar}: note ${note.midi} is outside D major`);
      assert.ok(note.level > 0 && note.level <= 1 && note.beat >= 0 && note.beat < 4);
    }
  }
  assert.deepEqual([...voicesIn(0)], ['pad']);
  assert.ok(voicesIn(8).has('shaker') && voicesIn(8).has('kick') && !voicesIn(17).has('mallet') && !voicesIn(18).has('shaker'));
  // The tune changes from round to round: it is not a loop.
  assert.notDeepEqual(notesInBar(5).filter((n) => n.voice === 'mallet'), notesInBar(5 + barsPerRound).filter((n) => n.voice === 'mallet'));
});

test('sound choices survive bad saved data, and the track list ignores bad entries', () => {
  assert.deepEqual(parseSoundSettings(null), defaultSoundSettings);
  assert.deepEqual(parseSoundSettings('not json'), defaultSoundSettings);
  assert.deepEqual(parseSoundSettings('{"music":false,"volume":250,"effects":"yes"}'), { sound: true, effects: true, music: false, volume: 100 });
  assert.equal(gainForVolume(0), 0);
  assert.equal(gainForVolume(100), 1);
  assert.ok(gainForVolume(70) > 0.6 && gainForVolume(70) < 0.7);
  assert.deepEqual(tracksFrom({ tracks: [{ file: 'shift-change.mp3', title: 'Shift change' }, { title: 'no file' }, { file: 'night.mp3', volume: 3 }] }), [
    { file: 'shift-change.mp3', title: 'Shift change', volume: 1 },
    { file: 'night.mp3', title: 'night', volume: 1 },
  ]);
  assert.deepEqual(tracksFrom(null), []);
  assert.deepEqual(tracksFrom({ tracks: 'none' }), []);
});
