// Starts the game: Sculta builds the factory while the intro shows it happening, then the
// floor, the bench and the save loop take over.
import * as THREE from 'three';
import { createStage } from './render/stage.ts';
import { buildLibrary } from './render/model-library.ts';
import { FactoryView } from './render/factory-view.ts';
import { runSculta, scultaStatistics } from './sculta/client.ts';
import { advance, advanceWhileAway, newGame, restoreGame, shortestAwaySeconds, type AwayReport, type GameState } from './game/state.ts';
import { BenchPanel } from './ui/bench-panel.ts';
import { FloorInterface, type Speed } from './ui/floor-interface.ts';
import { element } from './ui/dom.ts';
import { Tour } from './ui/tour.ts';
import { FloorSounds } from './sound/floor-sounds.ts';
import { SoundPlayer } from './sound/sound-player.ts';

const saveKey = 'kerf-save';

function loadGame(): GameState {
  try {
    return restoreGame(localStorage.getItem(saveKey));
  } catch {
    // Storage is blocked (private browsing): play without a save.
    return newGame();
  }
}

/**
 * `leftAt` is when the shop last moved, in clock milliseconds: now, unless the tab is hidden.
 * A hidden tab stands still, so a save made while hidden (the window closed from another tab)
 * must carry the time of hiding, or that time would never be worked through.
 */
function saveGame(state: GameState, leftAt = Date.now()): void {
  try {
    state.savedAt = leftAt;
    localStorage.setItem(saveKey, JSON.stringify(state));
  } catch {
    // Private browsing or a full disk: the game keeps running, it just will not resume.
  }
}

interface TimeAway {
  report: AwayReport;
  /** The orders on the board are not the ones the player left. */
  boardChanged: boolean;
}

/**
 * Runs the shop for the time since `leftAt` (clock milliseconds), when that was long enough to
 * matter. Returns what it did, or null when the player was hardly gone.
 */
function workedWhileAway(state: GameState, leftAt: number | undefined, heldOrderId: string | null = null): TimeAway | null {
  const awaySeconds = leftAt === undefined ? 0 : (Date.now() - leftAt) / 1000;
  if (awaySeconds < shortestAwaySeconds) return null;
  const boardBefore = state.board.map((order) => order.id).join();
  const report = advanceWhileAway(state, awaySeconds, heldOrderId);
  return { report, boardChanged: state.board.map((order) => order.id).join() !== boardBefore };
}

function intro(): { root: HTMLElement; progress(done: number, total: number): void; finish(text: string): void } {
  const count = element('span', { class: 'intro-count' }, '0');
  const bar = element('span', { class: 'intro-fill' });
  const status = element('p', { class: 'intro-status' }, 'Sculta is building the factory', element('span', { class: 'intro-total' }, ' · ', count, ' models'));
  const root = element(
    'div',
    { class: 'intro', role: 'status' },
    element('h1', {}, 'KERF'),
    element('p', { class: 'intro-line' }, 'A machine shop where every part is really cut.'),
    element('span', { class: 'intro-track', 'aria-hidden': 'true' }, bar),
    status,
  );
  return {
    root,
    progress(done, total) {
      count.textContent = `${done} of ${total}`;
      bar.style.width = `${(done / total) * 100}%`;
    },
    finish(text) {
      status.textContent = text;
      root.classList.add('done');
      setTimeout(() => root.remove(), 1000);
    },
  };
}

export async function startApp(): Promise<void> {
  const viewport = document.getElementById('viewport')!;
  const overlay = document.getElementById('interface')!;
  const opening = intro();
  document.body.append(opening.root);
  const stage = createStage(viewport);
  // Renders every sound while Sculta builds the factory; nothing plays before the first click.
  const sound = new SoundPlayer();
  for (const gesture of ['pointerdown', 'pointerup', 'keydown', 'touchend'] as const) {
    window.addEventListener(gesture, () => sound.start(), { capture: true, passive: true });
  }
  const floorSounds = new FloorSounds(sound, stage.camera, stage.controls.target);

  const started = performance.now();
  // Loads Sculta into the bench's own worker now, so the first order opens without waiting.
  // A failure here is reported by the model build below, which uses the same engine.
  runSculta([], 'interactive').catch(() => undefined);
  const library = await buildLibrary((_, done, total) => opening.progress(done, total));
  const buildMilliseconds = scultaStatistics.milliseconds;
  const factory = new FactoryView(stage, library);
  let state = loadGame();
  // Before the floor is built, so it starts from the shop as it is now and announces nothing old.
  const away = workedWhileAway(state, state.savedAt);
  factory.frameOwned(state.lines.length, true);
  // While the intro still covers the floor, so the first truck or mill does not stall a frame.
  await stage.prepareShaders();

  let speed: Speed = 1;
  let benchOpenedFor = '';
  let lastCameraTouch = 0;
  stage.controls.addEventListener('start', () => {
    lastCameraTouch = performance.now();
    floor.showResetView(true);
  });
  const floor = new FloorInterface(state, factory, {
    openOrder: (order) => {
      bench.open(order);
      stage.hidden = true;
      tour.update();
      // The bench covers the floor: the floor's buttons leave the Tab order while it is open.
      // After the tour has moved its card onto the bench, so the card stays usable.
      floor.root.inert = true;
      benchOpenedFor = order.id;
    },
    speedChanged: (value) => (speed = value),
    bought: (purchase) => {
      if (purchase.kind === 'upgrade' && purchase.id.startsWith('line-')) factory.frameOwned(state.lines.length);
      saveGame(state);
    },
    resetView: () => factory.frameOwned(state.lines.length),
    madeAgain: () => {
      tour.orderStarted();
      saveGame(state);
    },
    shopOpened: () => tour.shopOpened(),
    settings: {
      soundSettings: () => sound.currentSettings(),
      changeSound: (changes) => sound.change(changes),
      musicPlaying: () => sound.musicPlaying(),
      showTour: () => {
        tour.restart();
        saveGame(state);
      },
      restart: () => {
        state = newGame();
        floor.setState(state);
        bench.setState(state);
        factory.frameOwned(1);
        tour.update();
        saveGame(state);
      },
    },
    play: (name, options) => sound.play(name, options),
  });
  sound.onChange = () => floor.settings.refresh();
  // Every button answers with a soft tick; the ones that do more add their own sound.
  // On the whole page, not only the floor: the dialogs sit outside it.
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('button')) sound.play('button-press');
  });
  window.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() !== 'm' || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (event.target instanceof HTMLInputElement && event.target.type !== 'range') return;
    const on = !sound.currentSettings().sound;
    sound.change({ sound: on });
    floor.toast(on ? 'Sound on' : 'Sound off', on ? 'Press M to turn it off' : 'Press M to turn it back on', 'info');
  });
  // Space pauses and starts the shop again, as it does a video; Escape closes the shop panel.
  window.addEventListener('keydown', (event) => {
    if (bench.isOpen() || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape' && floor.shopIsOpen()) {
      floor.toggleShop(false);
      return;
    }
    if (event.key !== ' ' || !(event.target instanceof Element)) return;
    // On a button, a switch or the volume slider, Space keeps its usual meaning. The one
    // exception is the speed button already chosen, where the focus rests after a click:
    // pressing it again would do nothing, and the player expects a pause.
    const control = event.target.closest('button, input, select, textarea, a, summary');
    const chosenSpeed = control !== null && floor.speeds.contains(control) && control.getAttribute('aria-checked') === 'true';
    if (control && !chosenSpeed) return;
    event.preventDefault();
    spaceTakenOn = control;
    floor.togglePause();
  });
  // Some browsers press a button on Space's key-up: on that speed button the press would
  // choose its speed again and undo the pause.
  let spaceTakenOn: Element | null = null;
  window.addEventListener('keyup', (event) => {
    if (event.key !== ' ') return;
    if (spaceTakenOn !== null && event.target instanceof Element && spaceTakenOn.contains(event.target)) event.preventDefault();
    spaceTakenOn = null;
  });
  const bench = new BenchPanel(state, factory.store, {
    started: (lineIndex) => {
      tour.orderStarted();
      floor.toast(`Line ${lineIndex + 1} is cutting`, 'Watch the parts take shape', 'info');
      // Swoop in on the drill so the first part is seen being cut, then back to the overview,
      // unless the player has taken the camera meanwhile.
      // Not with "reduce motion" on: the camera would jump in and back, twice in nine seconds.
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const view = factory.lines[lineIndex]!;
        stage.frame(view.anchor(1, 36).add(new THREE.Vector3(40, 0, 0)), 115);
        const swoopedAt = performance.now();
        setTimeout(() => {
          if (lastCameraTouch < swoopedAt) factory.frameOwned(state.lines.length);
        }, 9000);
      }
      saveGame(state);
    },
    closed: () => {
      stage.hidden = false;
      floor.root.inert = false;
      floor.refresh();
      tour.update();
      // Focus goes back to where the player came from: the order's card, if it is still there.
      floor.orderCard(benchOpenedFor)?.focus({ preventScroll: true });
    },
    changed: () => tour.update(),
    openShop: () => floor.toggleShop(true),
    play: (name, options) => sound.play(name, options),
  });
  overlay.append(floor.root, bench.root);
  const tour = new Tour({
    state: () => state,
    bench: () => bench.tourProgress(),
    orderCard: (orderId) => floor.orderCard(orderId),
    board: floor.boardSection,
    controls: floor.controls,
    speedButtons: floor.speeds,
    shopButton: floor.shopButton,
    floor: floor.root,
    cardShown: () => sound.play('tour-step'),
  });
  await bench.prepareShaders();

  const statistics = library.statistics;
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const creditText = `${statistics.models} models, ${statistics.parts} parts, ${Math.round(statistics.triangles).toLocaleString('en-GB')} triangles: built by Sculta in your browser in ${buildMilliseconds.toFixed(0)} ms of engine time`;
  opening.finish(`Built in ${seconds} s. ${creditText}`);
  floor.credit.textContent = creditText;
  document.body.dataset.ready = 'true';

  let sinceRefresh = 0;
  let sinceSave = 0;
  stage.onFrame.add((realSeconds) => {
    const gameSeconds = realSeconds * speed;
    if (gameSeconds > 0) advance(state, gameSeconds, bench.openOrderId());
    factory.sync(state, gameSeconds, realSeconds);
    floorSounds.sync(state, speed === 0, bench.isOpen());
    floor.placeLabels();
    sinceRefresh += realSeconds;
    sinceSave += realSeconds;
    if (sinceRefresh > 0.15) {
      sinceRefresh = 0;
      floor.refresh();
      tour.update();
    }
    if (sinceSave > 4) {
      sinceSave = 0;
      saveGame(state);
    }
  });
  // A hidden tab draws no frames, so the game stands still: on coming back, the shop works
  // through the time it was hidden, as it does after the page was closed. Not while paused.
  let hiddenAt: number | undefined;
  const saveNow = () => saveGame(state, hiddenAt);
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      saveNow();
      hiddenAt = Date.now();
      return;
    }
    const timeAway = speed === 0 ? null : workedWhileAway(state, hiddenAt, bench.openOrderId());
    hiddenAt = undefined;
    if (!timeAway) return;
    // One report says it all: no burst of old messages and payment sounds.
    floor.takeStateAsSeen();
    floorSounds.forgetWhatItSaw();
    floor.refresh();
    sayWhatHappenedAway(timeAway);
    // One payment sound for all of it, in place of one for each delivery.
    if (timeAway.report.cashChange > 0) sound.play('payment');
    saveNow();
  });
  /** A dialog when orders were delivered; one line when only the board turned over. */
  const sayWhatHappenedAway = (timeAway: TimeAway) => {
    if (timeAway.report.orders > 0) floor.showAwayReport(timeAway.report);
    else if (timeAway.boardChanged) floor.toast('While you were away', 'New orders came in: the board has changed', 'info');
  };
  floor.refresh();
  tour.update();
  if (away) sayWhatHappenedAway(away);
  // For the specs: lets a test read the game without reaching into modules.
  (window as unknown as { kerf: unknown }).kerf = {
    state: () => state,
    benchPoint: (x: number, y: number) => bench.pagePointOf(x, y),
    benchGuides: () => bench.guidesShown(),
    toast: (...message: Parameters<typeof floor.toast>) => floor.toast(...message),
    graphicsMemory: () => ({ floor: { ...stage.renderer.info.memory }, bench: bench.graphicsMemory() }),
    drawingQuality: () => stage.quality(),
    sound: () => sound.status(),
  };
}
