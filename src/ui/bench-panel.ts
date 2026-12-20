// The design bench: the player cuts the client's blank, Sculta measures every change, and the
// gauges say whether the part meets the order and what it earns.
import * as THREE from 'three';
import { BenchView } from '../render/bench-view.ts';
import { edgesOfPart } from '../render/materials.ts';
import { tourIsRunning, type BenchProgress } from './tour.ts';
import { parseGlb } from '../render/load-glb.ts';
import { jobKey, type PartGeometryStore } from '../render/part-geometry.ts';
import { runSculta } from '../sculta/client.ts';
import { blankScript, cutOutline, sameCut, finishedPartScript, materials, needsMill, problemsWith, stationTimes, thinnestGap, wallCheck, type Cut } from '../game/parts.ts';
import { aimWithGuides, boltCircleOf, canRepeat, centreOf, cutCentre, cutMovedTo, withCopies, type Guide } from '../game/alignment.ts';
import { clients, earningsPerPart, scrapValuePerPart, stockCostPerPart, type Order } from '../game/orders.ts';
import { bounds, containsPoint, type Point } from '../game/shapes.ts';
import { anyMill, canRun, currentBeltSpeed, owns, secondsPerPart, secondsToMake, startJob, stockCostFor, tieredTimes, type GameState, type Line } from '../game/state.ts';
import { element, svg } from './dom.ts';
import { drillIcon, icons } from './icons.ts';
import { duration, grams, millimetres, money } from './format.ts';
import { drillPitch } from '../sound/machine-loops.ts';
import type { PlayOptions } from '../sound/sound-player.ts';
import type { SoundName } from '../sound/sound-recipes.ts';

type Tool =
  | { kind: 'drill'; diameter: number }
  | { kind: 'pocket' }
  | { kind: 'slot' }
  | { kind: 'triangle'; flipped: boolean }
  | { kind: 'move' }
  | { kind: 'erase' };

interface ToolButton {
  tool: Tool;
  label: string;
  key: string;
  icon: string;
  locked: (state: GameState) => string | null;
}

const needsAMill = (state: GameState) => (anyMill(state) ? null : 'Needs a mill on a line');
const toolButtons: ToolButton[] = [
  { tool: { kind: 'drill', diameter: 6 }, label: 'Drill 6 mm', key: '1', icon: drillIcon(6), locked: () => null },
  { tool: { kind: 'drill', diameter: 10 }, label: 'Drill 10 mm', key: '2', icon: drillIcon(10), locked: () => null },
  { tool: { kind: 'drill', diameter: 16 }, label: 'Drill 16 mm', key: '3', icon: drillIcon(16), locked: (s) => (owns(s, 'drill-16') ? null : 'Buy the 16 mm drill in the shop') },
  { tool: { kind: 'drill', diameter: 24 }, label: 'Hole saw 24 mm', key: '4', icon: drillIcon(24), locked: (s) => (owns(s, 'drill-24') ? null : 'Buy the hole saw in the shop') },
  { tool: { kind: 'pocket' }, label: 'Pocket', key: 'p', icon: icons.pocket, locked: needsAMill },
  { tool: { kind: 'slot' }, label: 'Slot', key: 's', icon: icons.slot, locked: (s) => needsAMill(s) ?? (owns(s, 'slot') ? null : 'Buy the slot cutter in the shop') },
  { tool: { kind: 'triangle', flipped: false }, label: 'Isogrid up', key: 't', icon: icons.triangleUp, locked: (s) => needsAMill(s) ?? (owns(s, 'triangle') ? null : 'Buy the isogrid cutter in the shop') },
  { tool: { kind: 'triangle', flipped: true }, label: 'Isogrid down', key: 'y', icon: icons.triangleDown, locked: (s) => needsAMill(s) ?? (owns(s, 'triangle') ? null : 'Buy the isogrid cutter in the shop') },
  { tool: { kind: 'move' }, label: 'Move', key: 'd', icon: icons.move, locked: () => null },
  { tool: { kind: 'erase' }, label: 'Erase', key: 'e', icon: icons.erase, locked: () => null },
];

/**
 * Notes the bench shows once each, the first time they apply:
 * 1. mill: a line has a mill, and nothing else says that pockets are dragged;
 * 2. repeat: the part is round, where "Repeat" gives the even ring that mirroring cannot.
 */
type TipName = 'mill' | 'repeat';
const tips: Record<TipName, { seen: string; label: string; title: string; text: string }> = {
  mill: {
    seen: 'tip-mill',
    label: 'New tool',
    title: 'New tool: Pocket',
    text: 'Your line has a mill. Choose “Pocket” and drag across the part: a pocket takes off far more than a hole, and takes the mill longer.',
  },
  repeat: {
    seen: 'tip-repeat',
    label: 'Tip',
    title: 'Round part: try “Repeat”',
    text: 'Choose “Repeat” and drill one hole: the bench copies it evenly around the centre, once for each of the client’s bolts.',
  },
};
const phoneLayout = window.matchMedia('(max-width: 760px)');

/** The stations in the time chart, in line order. */
const stationLabels = ['Saw', 'Drill', 'Mill', 'Check', 'Pack'];

const sameTool = (a: Tool, b: Tool) => JSON.stringify(a) === JSON.stringify(b);
const snap = (value: number, step = 1) => Math.round(value / step) * step;

/**
 * How near a guide catches the aim: a width on screen, since a hand aims in pixels and a part
 * can be 2 or 7 pixels to the millimetre, kept between limits in millimetres so that a small
 * part on a phone is not all guide.
 */
const reachUnderMouse = { pixels: 5, narrowest: 0.6, widest: 1.2 };
const reachUnderFinger = { pixels: 7, narrowest: 0.8, widest: 1.6 };
/** The arrow keys step whole millimetres: only a guide closer than the next step catches them. */
const keyboardReach = 0.5;
/** How an aim was made: how far a guide reaches, whether guides are left out (Alt held), and whether the arrow keys made it. */
interface AimSetting {
  reach: number;
  withoutGuides: boolean;
  byKeys: boolean;
}
const keysAim: AimSetting = { reach: keyboardReach, withoutGuides: false, byKeys: true };

/** A plus sign for a gain; losses already carry their minus. */
const signed = (figure: string) => (/^[−-]/.test(figure) ? figure.replace(/^-/, '−') : `+${figure}`);
const fewestCopies = 2;
const mostCopies = 12;

interface Measured {
  weight: number;
  wall: number | null;
  pieces: number;
  milliseconds: number;
  geometry: THREE.BufferGeometry;
  /** The cuts this measurement belongs to, so a stale result is never trusted. */
  key: string;
}

export interface BenchHooks {
  started(lineIndex: number): void;
  closed(): void;
  /** The cuts changed, or Sculta measured them. */
  changed(): void;
  openShop(): void;
  play(sound: SoundName, options?: PlayOptions): void;
}

export class BenchPanel {
  readonly root: HTMLElement;
  private view: BenchView;
  private state: GameState;
  private store: PartGeometryStore;
  private hooks: BenchHooks;
  private order: Order | null = null;
  private cuts: Cut[] = [];
  private history: Cut[][] = [];
  /** Cuts taken back with Undo, newest last, until a new cut is made. */
  private undone: Cut[][] = [];
  private tool: Tool = { kind: 'drill', diameter: 10 };
  private mirrorX = false;
  private mirrorY = false;
  /** "Repeat": each cut is made this many times, evenly around the centre. */
  private repeating = false;
  private copies = fewestCopies;
  /** The guides that caught the last aim. */
  private guides: Guide[] = [];
  private shownTip: TipName | null = null;
  /**
   * A cut picked up with "Move": its place in `cuts`, the copies lifted with it, and how far
   * its centre was from the pointer when it was picked up.
   */
  private moving: { index: number; lifted: Set<number>; offset: Point; byKeyboard: boolean } | null = null;
  /** The "Guides" switch: kept from order to order, as a way of working and not a setting of one part. */
  private guidesOn = true;
  /** Said once in the hint line after a cut, until the next change. */
  private note: string | null = null;
  /** Money and time a part of the last measured design, and what the change before it did to them. */
  private lastFigures: { key: string; design: Cut[]; earned: number | null } | null = null;
  private lastChange: string | null = null;
  private measured: Measured | null = null;
  private evaluating = false;
  private evaluateAgain = false;
  private dragStart: Point | null = null;
  /**
   * Where the pointer or the arrow keys last aimed, before any guide: the outline is drawn
   * again from it when a tool, a mirror, "Repeat", "Guides" or the Alt key changes.
   */
  private lastAim: (AimSetting & { raw: Point }) | null = null;
  /** What the outline last drawn was drawn for: the same again is not drawn twice. */
  private ghostDrawn = '';
  /** Goes up with every change of the cuts, so an outline drawn before it is known to be old. */
  private cutsVersion = 0;
  private chosenLine: number | null = null;
  /** Fingers on the canvas: a second finger turns the view, so it cancels the cut. */
  private touches = new Set<number>();
  private gestureCancelled = false;
  private pendingTap: Point | null = null;
  /** Where the arrow keys aim, in part millimetres. */
  private keyboardPoint: Point | null = null;
  private elements: Record<string, HTMLElement> = {};
  private linesKey = '';
  /** How the last measurement stood, so a chime marks the cut that changes it. Null before the first. */
  private wasOverLimit: boolean | null = null;
  private wasTooThin: boolean | null = null;
  /** Why "Make" is greyed out, as of the last measurement; null when it can be clicked. */
  private makeBlocked: { thinWall: boolean; reason: string } | null = null;
  private toolElements = new Map<ToolButton, HTMLButtonElement>();

  constructor(state: GameState, store: PartGeometryStore, hooks: BenchHooks) {
    this.state = state;
    this.store = store;
    this.hooks = hooks;
    const stageArea = element('div', { class: 'bench-stage' });
    this.root = element('section', { class: 'bench', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bench-title', tabindex: '-1', hidden: true });
    this.view = new BenchView(stageArea);
    this.buildInterface(stageArea);
    this.view.onFrame = () => this.placeWallLabel();
    this.listen();
  }

  setState(state: GameState): void {
    this.state = state;
  }

  /** Page coordinates of a point on the part, in millimetres: lets the specs aim the tools. */
  pagePointOf(x: number, y: number): { x: number; y: number } {
    return this.view.pagePointOf({ x, y });
  }

  prepareShaders(): Promise<void> {
    return this.view.prepareShaders();
  }

  /** Shapes held in the bench's graphics memory, for the speed checks. */
  graphicsMemory(): { geometries: number; textures: number } {
    return this.view.graphicsMemory();
  }

  /** Where the player is on the bench, for the guided tour; null when it is closed. */
  tourProgress(): BenchProgress | null {
    const order = this.order;
    if (!order) return null;
    const ui = this.elements;
    const shown = this.measured && this.measured.key.startsWith(`${order.id}:`) ? this.measured : null;
    return {
      order,
      cuts: this.cuts.length,
      weight: shown?.weight ?? null,
      makeLabel: ui.make!.textContent ?? '',
      weightGauge: ui.weightGauge!,
      wallGauge: ui.wallGauge!,
      makeButton: ui.make!,
      blocked: this.makeBlocked,
      dock: (phone) => (phone ? ui.tourSlot! : ui.stageArea!),
    };
  }

  isOpen(): boolean {
    return this.order !== null;
  }

  /** The order on the bench, which the board keeps meanwhile; null when the bench is closed. */
  openOrderId(): string | null {
    return this.order?.id ?? null;
  }

  // -------------------------------------------------------------------------------------------
  // Interface

  private buildInterface(stageArea: HTMLElement): void {
    const ui = this.elements;
    ui.hint = element('p', { class: 'bench-hint', 'aria-live': 'polite' });
    ui.wallLabel = element('div', { class: 'wall-label', hidden: true });
    ui.sculta = element('p', { class: 'sculta-time' });
    const gotIt = element('button', { type: 'button', class: 'tour-primary' }, 'Got it');
    gotIt.addEventListener('click', () => this.shownTip && this.finishTip(this.shownTip));
    ui.tipTitle = element('b', {});
    ui.tipText = element('p', {});
    ui.tip = element('aside', { class: 'bench-tip', hidden: true }, ui.tipTitle, ui.tipText, gotIt);
    const tools = element('div', { class: 'bench-tools', role: 'toolbar', 'aria-label': 'Tools' });
    for (const button of toolButtons) {
      const node = element('button', { type: 'button', class: 'tool', 'data-kind': button.tool.kind, 'aria-label': button.label, 'aria-pressed': 'false', title: `${button.label} (${button.key.toUpperCase()})` });
      node.append(svg(button.icon), element('span', { class: 'tool-name' }, button.label.replace('Drill ', '').replace('Hole saw ', '').replace('Isogrid ', '')));
      node.addEventListener('click', () => this.chooseTool(button));
      this.toolElements.set(button, node);
    }
    // On a phone the bar is wider than the screen: the mill tools go last, so "Move" and
    // "Erase", wanted from the first order on, do not start off screen. The buttons themselves
    // are put in that order, so the keyboard and a screen reader meet them as the eye does.
    const orderTools = () => {
      const milled = (button: ToolButton) => button.tool.kind === 'pocket' || button.tool.kind === 'slot' || button.tool.kind === 'triangle';
      const inOrder = phoneLayout.matches ? [...toolButtons.filter((button) => !milled(button)), ...toolButtons.filter(milled)] : toolButtons;
      tools.append(...inOrder.map((button) => this.toolElements.get(button)!));
    };
    orderTools();
    phoneLayout.addEventListener('change', orderTools);
    ui.mirrorX = element('button', { type: 'button', class: 'tool', 'aria-label': 'Mirror left to right', 'aria-pressed': 'false', title: 'Mirror left to right (X)' });
    ui.mirrorX.append(svg(icons.mirrorX), element('span', { class: 'tool-name' }, 'Mirror ↔'));
    ui.mirrorY = element('button', { type: 'button', class: 'tool', 'aria-label': 'Mirror top to bottom', 'aria-pressed': 'false', title: 'Mirror top to bottom (V)' });
    ui.mirrorY.append(svg(icons.mirrorY), element('span', { class: 'tool-name' }, 'Mirror ↕'));
    ui.repeat = element('button', { type: 'button', class: 'tool', 'aria-label': 'Repeat around the centre', 'aria-pressed': 'false', title: 'Repeat around the centre (R)' });
    ui.repeat.append(svg(icons.around), element('span', { class: 'tool-name' }, 'Repeat'));
    ui.fewer = element('button', { type: 'button', class: 'copies-step', 'aria-label': 'Fewer copies' }, '−');
    ui.more = element('button', { type: 'button', class: 'copies-step', 'aria-label': 'More copies' }, '+');
    ui.copies = element('output', { class: 'copies-count', 'aria-label': 'Copies around the centre' });
    ui.copiesGroup = element('div', { class: 'copies', role: 'group', 'aria-label': 'Copies around the centre', hidden: true }, ui.fewer, ui.copies, ui.more);
    ui.guidesSwitch = element('button', { type: 'button', class: 'tool guides-switch', 'aria-label': 'Guide lines', 'aria-pressed': 'true', title: 'Guide lines (G). Hold Alt to aim without them' });
    ui.guidesSwitch.append(svg(icons.guides), element('span', { class: 'tool-name' }, 'Guides'));
    ui.undo = element('button', { type: 'button', class: 'tool', 'aria-label': 'Undo', title: 'Undo (Ctrl+Z)' });
    ui.undo.append(svg(icons.undo), element('span', { class: 'tool-name' }, 'Undo'));
    ui.redo = element('button', { type: 'button', class: 'tool', 'aria-label': 'Redo', title: 'Redo (Ctrl+Shift+Z)' });
    ui.redo.append(svg(icons.redo), element('span', { class: 'tool-name' }, 'Redo'));
    ui.clear = element('button', { type: 'button', class: 'tool', 'aria-label': 'Clear all cuts', title: 'Clear all cuts' });
    ui.clear.append(svg(icons.clear), element('span', { class: 'tool-name' }, 'Clear'));
    const editing = element('div', { class: 'bench-tools bench-tools-edit', role: 'toolbar', 'aria-label': 'Editing' }, ui.mirrorX, ui.mirrorY, ui.repeat, ui.copiesGroup, ui.guidesSwitch, ui.undo, ui.redo, ui.clear);
    // A bar wider than a phone's screen scrolls sideways: its far edge fades while there is more.
    for (const bar of [tools, editing]) bar.addEventListener('scroll', () => this.markScroll(bar), { passive: true });
    ui.tools = tools;
    ui.editing = editing;
    stageArea.append(tools, editing, ui.hint, ui.wallLabel, ui.sculta, ui.tip);

    ui.title = element('h2', { id: 'bench-title', class: 'title-client' });
    ui.monogram = element('span', { class: 'monogram', 'aria-hidden': 'true' });
    ui.spec = element('dl', { class: 'title-block' });
    ui.brief = element('p', { class: 'brief' });
    ui.close = element('button', { type: 'button', class: 'icon-button', 'aria-label': 'Close the bench' });
    ui.close.append(svg(icons.close));
    const header = element('header', { class: 'bench-header' }, ui.monogram, element('div', {}, ui.title, ui.spec, ui.brief), ui.close);

    ui.weightValue = element('output', { class: 'gauge-value', 'aria-label': 'Weight' });
    ui.weightNote = element('p', { class: 'gauge-note' });
    ui.weightFill = element('span', { class: 'weight-fill' });
    ui.weightLimit = element('span', { class: 'weight-limit' });
    ui.weightLimitLabel = element('span', { class: 'weight-limit-label' });
    ui.weightBar = element('div', { class: 'weight-bar', 'aria-hidden': 'true' }, ui.weightFill, ui.weightLimit, ui.weightLimitLabel);
    const weight = element('section', { class: 'gauge', 'aria-label': 'Weight gauge' }, element('h3', {}, 'Weight'), ui.weightValue, ui.weightBar, ui.weightNote);
    ui.weightGauge = weight;
    ui.wallValue = element('output', { class: 'gauge-value', 'aria-label': 'Thinnest wall' });
    ui.wallNote = element('p', { class: 'gauge-note' });
    const wall = element('section', { class: 'gauge', 'aria-label': 'Wall gauge' }, element('h3', {}, 'Thinnest wall'), ui.wallValue, ui.wallNote);
    ui.wallGauge = wall;
    ui.timeValue = element('output', { class: 'gauge-value', 'aria-label': 'Time per part' });
    ui.timeChart = element('div', { class: 'time-chart', 'aria-hidden': 'true' });
    for (const label of stationLabels) {
      const bar = element('div', { class: 'time-bar' }, element('span', { class: 'time-fill' }), element('span', { class: 'time-label' }, label));
      ui.timeChart.append(bar);
    }
    ui.timeNote = element('p', { class: 'gauge-note' });
    const time = element('section', { class: 'gauge', 'aria-label': 'Time gauge' }, element('h3', {}, 'Time per part'), ui.timeValue, ui.timeChart, ui.timeNote);
    ui.earnValue = element('output', { class: 'gauge-value', 'aria-label': 'Profit for the order' });
    ui.earnNote = element('p', { class: 'gauge-note' });
    const earn = element('section', { class: 'gauge', 'aria-label': 'Money gauge' }, element('h3', {}, 'Profit'), ui.earnValue, ui.earnNote);
    const gauges = element('div', { class: 'gauges' }, weight, wall, time, earn);

    ui.lines = element('div', { class: 'line-picker', role: 'radiogroup', 'aria-label': 'Line' });
    ui.make = element('button', { type: 'button', class: 'primary make' });
    ui.reason = element('p', { class: 'make-reason', 'aria-live': 'polite' });
    ui.drawing = element('button', { type: 'button', class: 'quiet-button' });
    ui.drawing.append(svg(icons.drawing), document.createTextNode('Client drawing'));
    const actions = element('div', { class: 'bench-actions' }, ui.lines, ui.make, ui.reason, ui.drawing);
    ui.stageArea = stageArea;
    // On a phone the tour card sits here, above the gauges, so the card and the weight fit
    // together above the Make button.
    ui.tourSlot = element('div', { class: 'tour-slot' });
    const side = element('aside', { class: 'bench-side' }, header, ui.tourSlot, gauges, actions);
    ui.side = side;

    ui.drawingDialog = element('dialog', { class: 'drawing-dialog', 'aria-label': 'Client drawing' });
    this.root.append(stageArea, side, ui.drawingDialog);
  }

  private listen(): void {
    const ui = this.elements;
    const canvas = this.view.canvas;
    canvas.addEventListener('pointermove', (event) => this.pointerMove(event));
    canvas.addEventListener('pointerdown', (event) => this.pointerDown(event));
    canvas.addEventListener('pointerup', (event) => this.pointerUp(event));
    canvas.addEventListener('pointerleave', () => {
      if (!this.lastAim?.byKeys) this.lastAim = null;
      if (!this.dragStart) this.clearGhost();
    });
    canvas.addEventListener('pointercancel', (event) => {
      this.touches.delete(event.pointerId);
      this.moving = null;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', 'The part: arrow keys aim, Enter cuts, Delete erases');
    canvas.addEventListener('blur', () => {
      // A cut picked up with the keyboard is put back when the focus leaves the part.
      if (this.moving?.byKeyboard) this.moving = null;
    });
    canvas.addEventListener('focus', () => {
      this.keyboardPoint ??= this.order ? this.blankCentre() : null;
      // A click or a tap also puts the focus here: only the keyboard's own arrival shows its aim.
      if (this.keyboardPoint && canvas.matches(':focus-visible')) this.aimWithKeysAt(this.keyboardPoint);
    });
    canvas.addEventListener('keydown', (event) => this.aimWithKeys(event));
    ui.mirrorX!.addEventListener('click', () => this.toggleMirror('x'));
    ui.mirrorY!.addEventListener('click', () => this.toggleMirror('y'));
    ui.repeat!.addEventListener('click', () => this.toggleRepeat());
    ui.guidesSwitch!.addEventListener('click', () => this.toggleGuides());
    ui.fewer!.addEventListener('click', () => this.changeCopies(-1));
    ui.more!.addEventListener('click', () => this.changeCopies(1));
    ui.undo!.addEventListener('click', () => this.undo());
    ui.redo!.addEventListener('click', () => this.redo());
    ui.clear!.addEventListener('click', () => {
      this.hooks.play('clear-cuts');
      this.setCuts([]);
    });
    ui.close!.addEventListener('click', () => this.close());
    ui.make!.addEventListener('click', () => this.make());
    ui.drawing!.addEventListener('click', () => void this.showDrawing());
    window.addEventListener('keydown', (event) => this.keyDown(event));
    window.addEventListener('keyup', (event) => this.altChanged(event, false));
  }

  private keyDown(event: KeyboardEvent): void {
    if (!this.isOpen()) return;
    // A dialog on top (the client drawing, "While you were away") has the keys: Escape closes
    // it alone, and no tool key changes the design behind it.
    if (document.querySelector('dialog[open]')) return;
    if (event.key === 'Alt') {
      this.altChanged(event, true);
      return;
    }
    if (event.key === 'Escape') {
      // Escape first puts back a cut picked up with "Move"; pressed again it closes the bench.
      if (this.moving) {
        this.moving = null;
        this.clearGhost();
        this.refresh();
        return;
      }
      this.close();
      return;
    }
    // Ctrl+Z undoes; Ctrl+Shift+Z and Ctrl+Y redo, as in drawing programs.
    if ((event.metaKey || event.ctrlKey) && (event.key.toLowerCase() === 'z' || event.key.toLowerCase() === 'y')) {
      event.preventDefault();
      if (event.shiftKey || event.key.toLowerCase() === 'y') this.redo();
      else this.undo();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    if (key === 'x') this.toggleMirror('x');
    else if (key === 'v') this.toggleMirror('y');
    else if (key === 'r') this.toggleRepeat();
    else if (key === 'g') this.toggleGuides();
    const button = toolButtons.find((b) => b.key === key);
    if (button) this.chooseTool(button);
  }

  /** Alt pressed or let go with the pointer over the part: the outline follows at once, guided or not. */
  private altChanged(event: KeyboardEvent, held: boolean): void {
    if (event.key !== 'Alt' || !this.isOpen()) return;
    // Left alone, a browser on Windows or Linux moves the focus to its menu when Alt is let go.
    event.preventDefault();
    if (!this.lastAim || this.lastAim.byKeys) return;
    this.lastAim.withoutGuides = held;
    this.redrawGhost();
  }

  private markScroll(bar: HTMLElement): void {
    bar.classList.toggle('more-to-scroll', bar.scrollWidth - bar.clientWidth - bar.scrollLeft > 4);
  }

  private clearGhost(): void {
    this.ghostDrawn = '';
    this.view.clearGhost();
  }

  /** Draws the outline again for the last aim, as the settings now stand. */
  private redrawGhost(): void {
    const last = this.lastAim;
    if (!last || !this.order) return;
    this.showGhostAt(this.moving ? this.aimWhileMoving(last.raw, last) : this.aim(last.raw, last));
  }

  /** Aims with the arrow keys' point and shows the outline there. */
  private aimWithKeysAt(point: Point): void {
    this.lastAim = { raw: point, ...keysAim };
    this.redrawGhost();
  }

  open(order: Order): void {
    this.order = order;
    this.history = [];
    this.undone = [];
    this.measured = null;
    this.wasOverLimit = this.wasTooThin = null;
    this.makeBlocked = null;
    // Every order starts the same way: mirroring left on from the last one would double each cut unasked.
    this.mirrorX = this.mirrorY = false;
    this.repeating = false;
    this.lastFigures = null;
    this.lastChange = null;
    this.note = null;
    this.moving = null;
    this.lastAim = null;
    this.ghostDrawn = '';
    // One copy between each pair of bolts is the pattern a flange asks for.
    this.copies = boltCircleOf(order.blank)?.angles.length ?? fewestCopies;
    this.guides = [];
    this.chosenLine = null;
    this.cuts = this.state.drafts[order.id] ?? order.repeatCuts ?? [];
    this.root.hidden = false;
    // Focus moves into the dialog, so Tab goes to the tools and not to the floor behind.
    this.root.focus({ preventScroll: true });
    this.hooks.play('bench-opens');
    document.body.classList.add('bench-open');
    const client = clients[order.clientIndex]!;
    const ui = this.elements;
    ui.title!.textContent = `${client.name}`;
    ui.monogram!.textContent = client.name.split(' ').map((word) => word[0]).filter((c) => /[A-Z]/.test(c!)).slice(0, 2).join('');
    ui.monogram!.style.background = client.colour;
    ui.spec!.replaceChildren(
      ...this.specCells([
        ['Part', order.shape[0]!.toUpperCase() + order.shape.slice(1)],
        ['Qty', String(order.quantity)],
        ['Metal', materials[order.blank.material].label],
        ['Thick', millimetres(order.blank.thickness)],
        ['Limit', grams(order.weightLimit)],
        ['Wall', `≥ ${millimetres(order.minimumWall)}`],
        ['Pay', money(order.payPerPart)],
        ['Due', duration(order.allowedSeconds)],
      ]),
    );
    // The reason for the cuts and the rules for placing them, where the player reads the order.
    ui.brief!.replaceChildren(
      element('q', {}, client.reason),
      ` Cut where you like, but keep off the dashed rings and leave no wall thinner than ${millimetres(order.minimumWall)}.`,
    );
    this.view.showBlank(order.blank, order.minimumWall);
    this.view.start();
    // Every order starts with the 10 mm drill, the tool every shop has.
    this.tool = toolButtons[1]!.tool;
    this.refreshTools();
    this.evaluate();
    this.refresh();
  }

  close(): void {
    if (!this.order) return;
    this.order = null;
    this.root.hidden = true;
    document.body.classList.remove('bench-open');
    this.view.stop();
    this.clearGhost();
    this.hooks.play('bench-closes');
    this.hooks.closed();
  }

  private specCells(cells: Array<[string, string]>): HTMLElement[] {
    return cells.map(([label, value]) => element('div', { class: 'cell' }, element('dt', {}, label), element('dd', {}, value)));
  }

  private chooseTool(button: ToolButton): void {
    const reason = button.locked(this.state);
    if (reason) {
      this.elements.hint!.textContent = reason;
      this.hooks.play('refusal');
      return;
    }
    this.tool = button.tool;
    this.note = null;
    this.moving = null;
    // The whole bench, not the tools alone: the hint line depends on the tool.
    this.refresh();
    this.redrawGhost();
  }

  private finishTip(name: TipName): void {
    if (!this.state.coached.includes(tips[name].seen)) this.state.coached.push(tips[name].seen);
    this.showTip(this.tipDue());
  }

  /** The note to show now: none during the tour, and one at a time. */
  private tipDue(): TipName | null {
    if (!this.order || tourIsRunning(this.state)) return null;
    const unread = (name: TipName) => !this.state.coached.includes(tips[name].seen);
    if (anyMill(this.state) && unread('mill')) return 'mill';
    if (boltCircleOf(this.order.blank) && unread('repeat')) return 'repeat';
    return null;
  }

  /**
   * The tip never lies over the part, where it would take the clicks meant for cutting: it
   * sits in the stage's top left corner, or in the side panel on a phone, and the button it is
   * about is ringed.
   */
  private showTip(name: TipName | null): void {
    const tip = this.elements.tip!;
    const show = name !== null;
    if (name && name !== this.shownTip) {
      tip.setAttribute('aria-label', tips[name].label);
      this.elements.tipTitle!.textContent = tips[name].title;
      this.elements.tipText!.textContent = tips[name].text;
    }
    const home = phoneLayout.matches ? this.elements.tourSlot! : this.elements.stageArea!;
    if (show && tip.parentElement !== home) home.append(tip);
    const appears = show && (tip.hidden || name !== this.shownTip);
    // The side panel was scrolled to show the note: with the note gone, the order's figures come back.
    if (!show && !tip.hidden && phoneLayout.matches) this.elements.side!.scrollTo({ top: 0 });
    this.shownTip = name;
    tip.hidden = !show;
    // On a phone the side panel scrolls under the Make button: bring the whole tip into view.
    if (appears && phoneLayout.matches) requestAnimationFrame(() => tip.scrollIntoView({ block: 'start' }));
    const pocket = [...this.toolElements].find(([button]) => button.tool.kind === 'pocket')?.[1];
    pocket?.toggleAttribute('data-tip-ring', name === 'mill');
    this.elements.repeat!.toggleAttribute('data-tip-ring', name === 'repeat');
  }

  private toggleMirror(axis: 'x' | 'y'): void {
    if (axis === 'x') this.mirrorX = !this.mirrorX;
    else this.mirrorY = !this.mirrorY;
    this.refreshTools();
    this.redrawGhost();
  }

  private toggleRepeat(): void {
    this.repeating = !this.repeating;
    if (this.repeating) this.finishTip('repeat');
    // The count is about to be hidden: the focus goes back to the button that opened it.
    if (!this.repeating && this.elements.copiesGroup!.contains(document.activeElement)) this.elements.repeat!.focus();
    this.refresh();
    this.redrawGhost();
  }

  private toggleGuides(): void {
    this.guidesOn = !this.guidesOn;
    this.refreshTools();
    this.redrawGhost();
  }

  private changeCopies(change: number): void {
    this.copies = Math.min(mostCopies, Math.max(fewestCopies, this.copies + change));
    this.refresh();
    // A step button that has reached its end is switched off: the focus moves to the other one.
    const pressed = change < 0 ? this.elements.fewer! : this.elements.more!;
    if ((pressed as HTMLButtonElement).disabled && document.activeElement === pressed) (change < 0 ? this.elements.more! : this.elements.fewer!).focus();
    this.redrawGhost();
  }

  private refreshTools(): void {
    for (const [button, node] of this.toolElements) {
      const reason = button.locked(this.state);
      // Locked tools still take a click, which answers with what unlocks them.
      node.classList.toggle('locked', Boolean(reason));
      node.setAttribute('aria-pressed', String(sameTool(button.tool, this.tool)));
      node.title = reason ? `${button.label}: ${reason}` : `${button.label} (${button.key.toUpperCase()})`;
    }
    this.elements.mirrorX!.setAttribute('aria-pressed', String(this.mirrorX));
    this.elements.mirrorY!.setAttribute('aria-pressed', String(this.mirrorY));
    this.elements.repeat!.setAttribute('aria-pressed', String(this.repeating));
    this.elements.guidesSwitch!.setAttribute('aria-pressed', String(this.guidesOn));
    this.elements.copiesGroup!.hidden = !this.repeating;
    this.elements.copies!.textContent = `×${this.copies}`;
    (this.elements.fewer as HTMLButtonElement).disabled = this.copies <= fewestCopies;
    (this.elements.more as HTMLButtonElement).disabled = this.copies >= mostCopies;
    this.showTip(this.tipDue());
    this.markScroll(this.elements.tools!);
    this.markScroll(this.elements.editing!);
    (this.elements.undo as HTMLButtonElement).disabled = this.history.length === 0;
    (this.elements.redo as HTMLButtonElement).disabled = this.undone.length === 0;
    (this.elements.clear as HTMLButtonElement).disabled = this.cuts.length === 0;
  }

  // -------------------------------------------------------------------------------------------
  // Cutting

  /**
   * Where a cut lands for a pointer at `point`: on a guide when one is near, else on whole
   * millimetres. Erasing and the far corner of a dragged pocket have nothing to line up.
   */
  private aim(point: Point, how: AimSetting): Point {
    // "Move" lines nothing up until a cut is picked up.
    const idle = this.tool.kind === 'erase' || (this.tool.kind === 'move' && !this.moving) || (this.tool.kind === 'pocket' && this.dragStart !== null);
    if (!this.order || idle || how.withoutGuides || !this.guidesOn) {
      this.guides = [];
      return { x: snap(point.x), y: snap(point.y) };
    }
    // A cut being moved gives no guides: it would only be caught by where it was.
    const cuts = this.moving ? this.cuts.filter((_, index) => !this.moving!.lifted.has(index)) : this.cuts;
    // Under a pointer a guide never takes a whole-millimetre spot away; the arrow keys have no other way onto a guide.
    const aim = aimWithGuides(this.order.blank, cuts, point, how.reach, !how.byKeys);
    this.guides = aim.guides;
    return aim.point;
  }

  private reachOf(event: PointerEvent): number {
    const reach = event.pointerType === 'touch' ? reachUnderFinger : reachUnderMouse;
    return Math.min(reach.widest, Math.max(reach.narrowest, reach.pixels / this.view.pixelsPerMillimetre()));
  }

  /** The aim for a mouse, pen or finger: a finger gets a wider catch, and Alt held aims without guides. */
  private aimOf(event: PointerEvent): Point {
    this.lastAim = { raw: this.view.pointerAt(event).point, reach: this.reachOf(event), withoutGuides: event.altKey, byKeys: false };
    return this.moving ? this.aimWhileMoving(this.lastAim.raw, this.lastAim) : this.aim(this.lastAim.raw, this.lastAim);
  }

  /** How many guides show, for the specs. */
  guidesShown(): number {
    return this.view.alignmentCount();
  }

  /** The cut the current tool makes for a click at `at`, or a drag from `from` to `at`. */
  private cutFor(at: Point, from: Point | null): Cut | null {
    const tool = this.tool;
    switch (tool.kind) {
      case 'drill':
        return { kind: 'hole', x: at.x, y: at.y, diameter: tool.diameter };
      case 'triangle':
        return { kind: 'triangle', x: at.x, y: at.y, side: 20, flipped: tool.flipped };
      case 'pocket': {
        if (!from || Math.hypot(at.x - from.x, at.y - from.y) < 3) return { kind: 'pocket', x: at.x, y: at.y, width: 14, height: 10 };
        const width = Math.max(8, snap(Math.abs(at.x - from.x), 2));
        const height = Math.max(8, snap(Math.abs(at.y - from.y), 2));
        return { kind: 'pocket', x: (at.x + from.x) / 2, y: (at.y + from.y) / 2, width, height };
      }
      case 'slot': {
        if (!from || Math.hypot(at.x - from.x, at.y - from.y) < 3) return { kind: 'slot', x1: at.x - 8, y1: at.y, x2: at.x + 8, y2: at.y, width: 8 };
        return { kind: 'slot', x1: from.x, y1: from.y, x2: at.x, y2: at.y, width: 8 };
      }
      case 'move':
      case 'erase':
        return null;
    }
  }

  /** The cut plus its mirror images and its copies around the centre of the blank's bounding box. */
  private withCopies(cut: Cut): Cut[] {
    return withCopies(cut, centreOf(this.order!.blank), { mirrorLeftRight: this.mirrorX, mirrorTopBottom: this.mirrorY, around: this.repeating ? this.copies : 1 });
  }

  /** Which of these cuts the bench allows: on the part, clear of every bolt hole's ring. */
  private allowed(cuts: Cut[]): boolean[] {
    const order = this.order!;
    const problems = problemsWith(order.blank, cuts, order.minimumWall);
    return cuts.map((_, index) => !problems.some((p) => p.cutIndex === index));
  }

  private cutUnder(point: Point): number {
    for (let i = this.cuts.length - 1; i >= 0; i--) if (containsPoint(cutOutline(this.cuts[i]!), point)) return i;
    return -1;
  }

  private showGhostAt(point: Point): void {
    if (!this.order) return;
    // A pointer sends many moves that land on the same millimetre: the same outline is not built again.
    const drawing = JSON.stringify([point, this.tool, this.mirrorX, this.mirrorY, this.repeating, this.copies, this.guides, this.dragStart, this.moving?.index ?? null, this.cutsVersion]);
    if (drawing === this.ghostDrawn) return;
    this.ghostDrawn = drawing;
    if (this.tool.kind === 'erase') {
      this.view.showGhost(this.cutsToErase(point).map((index) => cutOutline(this.cuts[index]!)), false);
      this.view.showAlignment([], point);
      return;
    }
    if (this.tool.kind === 'move') {
      this.showMoveGhost(point);
      return;
    }
    const cut = this.cutFor(point, this.dragStart);
    if (!cut) return;
    const copies = this.withCopies(cut);
    const allowed = this.allowed(copies);
    // Red for the whole ghost when the cut under the pointer is refused: then nothing is cut.
    this.view.showGhost(copies.map(cutOutline), allowed[0] ? allowed : false);
    this.view.showAlignment(this.guides, point);
  }

  /** With "Move": the cut under the pointer, or the cut being moved (and its copies) at the aim. */
  private showMoveGhost(point: Point): void {
    if (!this.moving) {
      const index = this.cutUnder(point);
      this.view.showGhost(index >= 0 ? [cutOutline(this.cuts[index]!)] : [], true);
      this.view.showAlignment([], point);
      return;
    }
    const copies = this.withCopies(cutMovedTo(this.cuts[this.moving.index]!, point));
    const allowed = this.allowed(copies);
    this.view.showGhost(copies.map(cutOutline), allowed[0] ? allowed : false);
    this.view.showAlignment(this.guides, point);
  }

  /** Picks up the cut under `at`, with the copies it would have been made with. False when nothing is there. */
  private pickUp(at: Point, byKeyboard: boolean): boolean {
    const index = this.cutUnder(at);
    if (index < 0) return false;
    const centre = cutCentre(this.cuts[index]!);
    this.moving = { index, lifted: new Set(this.cutsToErase(at)), offset: { x: centre.x - at.x, y: centre.y - at.y }, byKeyboard };
    return true;
  }

  /** Where the centre of the cut being moved lands for a pointer at `point`. */
  private aimWhileMoving(point: Point, how: AimSetting): Point {
    const offset = this.moving!.offset;
    return this.aim({ x: point.x + offset.x, y: point.y + offset.y }, how);
  }

  /** Puts the cut being moved down at `centre`: one step for "Undo", refused like any cut that does not fit. */
  private putDown(centre: Point): void {
    const moving = this.moving;
    if (!moving || !this.order) return;
    this.moving = null;
    const cut = this.cuts[moving.index]!;
    const moved = cutMovedTo(cut, centre);
    if (sameCut(moved, cut)) return;
    const copies = this.withCopies(moved);
    const allowed = this.allowed(copies);
    if (!allowed[0]) {
      this.refuse(moved);
      return;
    }
    const rest = this.cuts.filter((_, index) => !moving.lifted.has(index));
    const fresh = copies.filter((copy, index) => allowed[index] && !rest.some((made) => sameCut(made, copy)));
    this.hooks.play('undo');
    this.setCuts([...rest, ...fresh]);
    this.noteRefusedCopies(copies.length, allowed.filter((fits) => !fits).length);
  }

  private pointerMove(event: PointerEvent): void {
    if (!this.order) return;
    // A cut picked up with the keys stays with the keys: the pointer passing over does not carry it off.
    if (this.moving?.byKeyboard) return;
    this.showGhostAt(this.aimOf(event));
  }

  private pointerDown(event: PointerEvent): void {
    if (!this.order || event.button !== 0) return;
    const point = this.aimOf(event);
    if (event.pointerType === 'touch') {
      this.touches.add(event.pointerId);
      if (this.touches.size > 1) {
        this.gestureCancelled = true;
        this.dragStart = null;
        this.pendingTap = null;
        this.moving = null;
        this.clearGhost();
        return;
      }
      this.gestureCancelled = false;
    }
    if (this.tool.kind === 'move') {
      // Picked up by where the pointer is, not by where a guide would put it.
      if (this.pickUp(this.view.pointerAt(event).point, false)) this.view.canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (this.tool.kind === 'pocket' || this.tool.kind === 'slot') {
      this.dragStart = point;
      this.view.canvas.setPointerCapture(event.pointerId);
      return;
    }
    // A finger cuts when it lifts: until then the outline and the guides show where, the finger
    // can slide to a better spot, and a second finger arriving can still turn it into a turn.
    if (event.pointerType === 'touch') {
      this.pendingTap = point;
      this.showGhostAt(point);
      return;
    }
    this.tapAt(point);
  }

  private tapAt(point: Point): void {
    if (this.tool.kind === 'erase') {
      this.eraseCutAt(point);
      return;
    }
    this.place(this.cutFor(point, null));
  }

  private pointerUp(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      this.touches.delete(event.pointerId);
      if (this.gestureCancelled) {
        if (this.touches.size === 0) this.gestureCancelled = false;
        return;
      }
    }
    if (!this.order) return;
    if (this.moving && !this.moving.byKeyboard) {
      this.putDown(this.aimOf(event));
      this.clearGhost();
      return;
    }
    const point = this.aimOf(event);
    if (this.pendingTap) {
      const pressedAt = this.pendingTap;
      this.pendingTap = null;
      // Sliding off the part and lifting there is how a finger changes its mind: no cut, no refusal.
      const cut = this.cutFor(point, null);
      const offThePart = cut !== null && problemsWith(this.order.blank, [cut], this.order.minimumWall)[0]?.reason === 'outside';
      // Erasing wants a tap: a finger that slid across the part would take a cut it never chose,
      // and with "Repeat" on a whole ring.
      const slidWhileErasing = this.tool.kind === 'erase' && Math.hypot(point.x - pressedAt.x, point.y - pressedAt.y) >= 3;
      if (!offThePart && !slidWhileErasing) this.tapAt(point);
      this.clearGhost();
      return;
    }
    if (!this.dragStart) return;
    // A press that hardly moved is a click: the cut goes where its outline showed, at the aim
    // of the press. (The far corner of a dragged pocket is not held to guides, so `point` is not that aim.)
    const start = this.dragStart;
    const pressedAt = this.lastAim!.raw;
    const dragged = Math.hypot(pressedAt.x - start.x, pressedAt.y - start.y) >= 3;
    this.dragStart = null;
    this.place(dragged ? this.cutFor(point, start) : this.cutFor(start, null));
    this.redrawGhost();
  }

  private blankCentre(): Point {
    const box = bounds(this.order!.blank.outline);
    return { x: Math.round((box.minX + box.maxX) / 2), y: Math.round((box.minY + box.maxY) / 2) };
  }

  /** Arrow keys move the aim a millimetre (five with Shift); Enter cuts; Delete erases. */
  private aimWithKeys(event: KeyboardEvent): void {
    if (!this.order) return;
    const step = event.shiftKey ? 5 : 1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const point = this.keyboardPoint ?? this.blankCentre();
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key]!;
      this.keyboardPoint = this.keyStep(point, dx, dy);
      this.aimWithKeysAt(this.keyboardPoint);
    } else if ((event.key === 'Enter' || event.key === ' ') && this.tool.kind === 'move') {
      // Enter picks the cut under the aim up; the arrow keys move it; Enter puts it down.
      event.preventDefault();
      if (this.moving) this.putDown(this.aimWhileMoving(point, keysAim));
      else this.pickUp(point, true);
      this.aimWithKeysAt(point);
      this.elements.hint!.textContent = this.moving ? 'Arrow keys move it, Enter puts it down' : 'Drag a cut to move it';
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.tapAt(this.aim(point, keysAim));
      // Aimed again: the cut just made is itself something to line up with.
      this.aimWithKeysAt(point);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      this.moving = null;
      this.eraseCutAt(point);
    }
  }

  /**
   * Where one arrow press takes the aim: the next whole millimetre, or a guide that lies
   * exactly halfway to it, which whole steps alone would jump over (a centre line on a half
   * millimetre, for one).
   */
  private keyStep(from: Point, dx: number, dy: number): Point {
    const along = (value: number, by: number) => (by === 0 ? value : by > 0 ? Math.floor(value + 1e-6) + by : Math.ceil(value - 1e-6) + by);
    const next = { x: along(from.x, dx), y: along(from.y, dy) };
    const onWholeMillimetre = Math.abs((dx !== 0 ? from.x : from.y) % 1) < 1e-6;
    if (Math.abs(dx) + Math.abs(dy) !== 1 || !onWholeMillimetre || !this.order || !this.guidesOn || this.tool.kind === 'erase') return next;
    const halfway = { x: (from.x + next.x) / 2, y: (from.y + next.y) / 2 };
    const held = aimWithGuides(this.order.blank, this.cuts, halfway, 0.01);
    return held.guides.length > 0 && Math.hypot(held.point.x - halfway.x, held.point.y - halfway.y) < 0.02 ? halfway : next;
  }

  /** The cut under the point and, while a mirror or "Repeat" is on, the copies it would have been made with. */
  private cutsToErase(point: Point): number[] {
    const index = this.cutUnder(point);
    if (index < 0) return [];
    const copies = this.withCopies(this.cuts[index]!);
    return this.cuts.flatMap((cut, i) => (i === index || copies.some((copy) => sameCut(copy, cut)) ? [i] : []));
  }

  private eraseCutAt(point: Point): void {
    const erased = new Set(this.cutsToErase(point));
    if (erased.size === 0) return;
    this.hooks.play('undo');
    this.setCuts(this.cuts.filter((_, i) => !erased.has(i)));
  }

  private place(cut: Cut | null): void {
    if (!cut) return;
    const copies = this.withCopies(cut);
    const allowed = this.allowed(copies);
    if (!allowed[0]) {
      this.refuse(cut);
      return;
    }
    // A cut on top of an identical one adds machine time and takes off no weight.
    const fresh = copies.filter((copy, i) => allowed[i] && !this.cuts.some((made) => sameCut(made, copy)));
    if (fresh.length === 0) return;
    const refused = allowed.filter((fits) => !fits).length;
    if (cut.kind === 'hole') this.hooks.play('drill-cut', { rate: drillPitch(cut.diameter) });
    else {
      this.hooks.play('mill-cut');
      // The player has found the mill tools: the tip has done its work.
      this.finishTip('mill');
    }
    this.setCuts([...this.cuts, ...fresh]);
    this.noteRefusedCopies(copies.length, refused);
  }

  /** Says in the hint line that some copies of a ring were left out, until the next change. */
  private noteRefusedCopies(copies: number, refused: number): void {
    if (refused === 0) return;
    this.note = `${copies - refused} of ${copies} copies cut: the others would touch a dashed ring or miss the part`;
    this.elements.hint!.textContent = this.note;
  }

  /** Says why a cut cannot go where it was aimed, with the shake and the sound of a refusal. */
  private refuse(cut: Cut): void {
    const reason = problemsWith(this.order!.blank, [cut], this.order!.minimumWall)[0]?.reason;
    this.elements.hint!.textContent = reason === 'bolt-hole' ? 'Keep clear of the dashed rings: the client’s bolts need them' : 'That misses the part';
    this.root.classList.remove('refused');
    void this.root.offsetWidth;
    this.root.classList.add('refused');
    setTimeout(() => this.root.classList.remove('refused'), 1600);
    this.hooks.play('refusal');
  }

  private setCuts(cuts: Cut[], keepUndone = false): void {
    this.history.push(this.cuts);
    if (this.history.length > 60) this.history.shift();
    this.note = null;
    this.cutsVersion += 1;
    // The cuts change under a cut that is picked up: its place in the list no longer holds.
    this.moving = null;
    // A new cut starts a new path: what was undone before it can no longer be redone.
    if (!keepUndone) this.undone = [];
    this.cuts = cuts;
    this.saveDraft();
    this.evaluate();
    this.refresh();
  }

  private undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.moving = null;
    this.note = null;
    this.cutsVersion += 1;
    this.hooks.play('undo');
    this.undone.push(this.cuts);
    this.cuts = previous;
    this.saveDraft();
    this.evaluate();
    this.refresh();
  }

  private redo(): void {
    const next = this.undone.pop();
    if (!next) return;
    this.hooks.play('undo');
    this.setCuts(next, true);
  }

  private saveDraft(): void {
    if (!this.order) return;
    this.state.drafts[this.order.id] = this.cuts;
    this.hooks.changed();
  }

  /** Sends the latest cuts to Sculta; if more edits arrive meanwhile, runs once more after. */
  private evaluate(): void {
    if (!this.order) return;
    if (this.evaluating) {
      this.evaluateAgain = true;
      return;
    }
    this.evaluating = true;
    const order = this.order;
    const cuts = this.cuts;
    const key = this.currentKey();
    void runSculta([{ script: finishedPartScript(order.blank, cuts), glb: 'part', measure: 'part', walls: wallCheck(order.blank, cuts) }], 'interactive')
      .then(async ([result]) => {
        if (this.order !== order) return;
        if (!result?.ok || !result.glb || !result.measurement) {
          this.takeBackRejectedCut(key);
          return;
        }
        const geometry = [...(await parseGlb(result.glb)).values()][0]!.geometry;
        if (this.order !== order) return;
        this.view.setShape(geometry);
        this.measured = {
          weight: result.measurement.volume * materials[order.blank.material].density,
          wall: result.measurement.thinnestWall,
          pieces: result.measurement.pieces,
          milliseconds: result.milliseconds,
          geometry,
          key,
        };
        this.chimeForChange(order, this.measured);
        this.refresh();
        this.hooks.changed();
      })
      .catch((error) => {
        console.error(error);
        this.takeBackRejectedCut(key);
      })
      .finally(() => {
        this.evaluating = false;
        if (this.evaluateAgain) {
          this.evaluateAgain = false;
          this.evaluate();
        }
      });
  }

  /** Sculta refused the newest cuts: put the part back as it was and say so. */
  private takeBackRejectedCut(key: string): void {
    if (key !== this.currentKey()) return;
    this.moving = null;
    this.note = null;
    this.cutsVersion += 1;
    const previous = this.history.pop();
    this.cuts = previous ?? [];
    this.undone = [];
    this.saveDraft();
    this.evaluateAgain = true;
    this.refresh();
    this.elements.hint!.textContent = 'Sculta could not cut that there. Try a spot a millimetre away';
    this.hooks.play('refusal');
  }

  /** A chime for the cut that brings the part under the limit, taps for one that leaves a wall too thin. */
  private chimeForChange(order: Order, measured: Measured): void {
    const overLimit = measured.weight > order.weightLimit;
    const tooThin = measured.pieces > 1 || (measured.wall !== null && measured.wall < order.minimumWall - 0.05);
    if (this.wasOverLimit === true && !overLimit) this.hooks.play('under-limit');
    if (this.wasTooThin === false && tooThin) this.hooks.play('thin-wall');
    this.wasOverLimit = overLimit;
    this.wasTooThin = tooThin;
  }

  /** Identifies the order and cuts a measurement belongs to. */
  private currentKey(): string {
    return `${this.order!.id}:${JSON.stringify(this.cuts)}`;
  }

  // -------------------------------------------------------------------------------------------
  // Gauges and the make button

  private linesFor(): Array<{ line: Line; available: boolean; reason: string | null }> {
    return this.state.lines.map((line) => {
      if (line.job) return { line, available: false, reason: 'busy' };
      if (needsMill(this.cuts) && !line.hasMill) return { line, available: false, reason: 'no mill' };
      return { line, available: canRun(line, this.cuts), reason: null };
    });
  }

  private refresh(): void {
    const order = this.order;
    if (!order) return;
    this.refreshTools();
    const ui = this.elements;
    const measured = this.measured && this.measured.key === this.currentKey() ? this.measured : null;
    const fresh = Boolean(measured);
    const shown = measured ?? this.measured;
    this.root.classList.toggle('measuring', !fresh);
    // On a phone the brief gives its room back to the gauges once it has been read.
    this.root.classList.toggle('brief-read', this.cuts.length > 0 || tourIsRunning(this.state));

    // Weight
    const weight = shown?.weight ?? null;
    const heaviest = Math.max(order.weightLimit * 1.18, weight ?? 0);
    const limitAt = (order.weightLimit / heaviest) * 100;
    const weightAt = weight === null ? 100 : Math.min(100, (weight / heaviest) * 100);
    ui.weightValue!.textContent = weight === null ? '…' : grams(weight, true);
    // Updated in place, so the bar slides to its new length.
    ui.weightFill!.style.width = `${weightAt}%`;
    ui.weightLimit!.style.left = `${limitAt}%`;
    ui.weightLimitLabel!.style.left = `${limitAt}%`;
    ui.weightLimitLabel!.textContent = `limit ${grams(order.weightLimit)}`;
    const over = weight !== null && weight > order.weightLimit;
    ui.weightBar!.classList.toggle('over', over);
    ui.weightNote!.textContent =
      weight === null ? 'Measuring…' : over ? `${grams(weight - order.weightLimit)} over: cut more` : `${grams(order.weightLimit - weight)} under: +${money((order.weightLimit - weight) * order.bonusPerGram, true)} a part`;

    // Wall
    const wall = shown?.wall ?? null;
    const thin = wall !== null && wall < order.minimumWall - 0.05;
    const pieces = shown?.pieces ?? 1;
    ui.wallValue!.textContent = wall === null ? '…' : millimetres(wall, true);
    ui.wallValue!.classList.toggle('bad', thin);
    ui.wallNote!.textContent = pieces > 1 ? 'The part falls apart' : thin ? `Under ${millimetres(order.minimumWall)}: too thin` : `Minimum ${millimetres(order.minimumWall)}`;
    const gap = thinnestGap(order.blank, this.cuts);
    const marked = wall !== null && gap !== null && gap.distance < order.minimumWall + 0.6;
    // The label shows Sculta's measurement, the number that counts, so it matches the gauge.
    if (marked) this.view.showThinWall(gap, millimetres(wall, true));
    else this.view.showThinWall(null, '');
    ui.wallLabel!.classList.toggle('bad', thin);

    // Line choice
    const options = this.linesFor();
    if (this.chosenLine === null || !options.find((o) => o.line.index === this.chosenLine)?.available) {
      this.chosenLine = options.find((o) => o.available)?.line.index ?? null;
    }
    // Rebuilt only when the choices change, so a focused button keeps its focus.
    const linesKey = JSON.stringify(options.map((o) => [o.line.index, o.available, o.reason]));
    if (linesKey !== this.linesKey) {
      this.linesKey = linesKey;
      ui.lines!.replaceChildren(
        ...options.map((option) => {
          const button = element(
            'button',
            { type: 'button', role: 'radio', class: 'line-choice', 'data-line': option.line.index, disabled: !option.available },
            `Line ${option.line.index + 1}`,
            option.reason ? element('small', {}, option.reason) : null,
          );
          button.addEventListener('click', () => {
            this.chosenLine = option.line.index;
            this.refresh();
          });
          return button;
        }),
      );
    }
    for (const button of ui.lines!.children as HTMLCollectionOf<HTMLElement>) {
      button.setAttribute('aria-checked', String(Number(button.dataset.line) === this.chosenLine));
    }

    // Time
    const line = this.state.lines.find((l) => l.index === (this.chosenLine ?? 0)) ?? this.state.lines[0]!;
    const times = tieredTimes(line, stationTimes(order.blank, this.cuts));
    const perPart = secondsPerPart(times, currentBeltSpeed(this.state));
    const ready = secondsToMake(this.state, line, order, this.cuts);
    ui.timeValue!.textContent = `${perPart.toFixed(1)} s`;
    const stationSeconds = [times.feeder, times.drill, times.mill, times.inspection, times.packer];
    const slowest = Math.max(...stationSeconds);
    stationSeconds.forEach((seconds, index) => {
      const bar = ui.timeChart!.children[index] as HTMLElement;
      bar.classList.toggle('slowest', seconds === slowest);
      (bar.firstElementChild as HTMLElement).style.height = `${Math.max(4, (seconds / Math.max(slowest, 0.1)) * 100)}%`;
    });
    const late = ready > order.allowedSeconds;
    ui.timeNote!.textContent = `All ${order.quantity} ready in ${duration(ready)}${late ? `, after the ${duration(order.allowedSeconds)} due: paid 60%` : `, due in ${duration(order.allowedSeconds)}`}`;
    ui.timeNote!.classList.toggle('bad', late);

    // Money
    const stock = stockCostFor(order);
    const earned = weight !== null && !over ? earningsPerPart(order, weight) + scrapValuePerPart(order.blank, weight) : null;
    if (measured && this.lastFigures?.key !== measured.key) {
      // What the change just measured did: the trade between money and time, in the player's own figures.
      const before = this.lastFigures;
      const more = this.cuts.length >= (before?.design.length ?? 0);
      // The time of the design before, on the line chosen now: a change of line is not the cut's doing.
      const secondsBefore = before ? secondsPerPart(tieredTimes(line, stationTimes(order.blank, before.design)), currentBeltSpeed(this.state)) : 0;
      this.lastChange =
        before && before.earned !== null && earned !== null && before.design.length !== this.cuts.length
          ? `${more ? 'Last cut' : 'Taken back'}: ${signed(money(earned - before.earned, true))} and ${signed(`${(Math.round((perPart - secondsBefore) * 10) / 10 + 0).toFixed(1)} s`)} a part`
          : null;
      this.lastFigures = { key: measured.key, design: this.cuts, earned };
    }
    if (weight !== null && !over) {
      const perPartEarned = earned!;
      const total = perPartEarned * order.quantity * (late ? 0.6 : 1) - stock;
      ui.earnValue!.textContent = money(total);
      ui.earnNote!.textContent = `${money(perPartEarned, true)} a part, less ${money(stock)} of stock. ${money((total / ready) * 60)} a minute`;
    } else {
      ui.earnValue!.textContent = 'Not yet';
      ui.earnNote!.textContent = `Stock costs ${money(stockCostPerPart(order.blank), true)} a part`;
    }

    // Make
    const reasons: string[] = [];
    if (!fresh) reasons.push('Measuring…');
    else if (pieces > 1) reasons.push('A cut splits the part in two');
    else if (thin) reasons.push('A wall is thinner than the minimum');
    else if (over) reasons.push('Over the weight limit');
    if (this.chosenLine === null) {
      if (needsMill(this.cuts) && !this.state.lines.some((l) => l.hasMill)) reasons.push('Pockets need a mill on a line: buy one in the shop');
      else if (needsMill(this.cuts) && this.state.lines.every((l) => !l.hasMill || l.job)) reasons.push('Every line with a mill is busy');
      else reasons.push('Every line is busy: your cuts are saved');
    }
    if (this.state.cash < stock) reasons.push(`Stock costs ${money(stock)}; you have ${money(this.state.cash)}`);
    (ui.make as HTMLButtonElement).disabled = reasons.length > 0;
    // Kept through the moment of measuring, so the tour does not flick between cards.
    if (fresh) this.makeBlocked = reasons.length > 0 ? { thinWall: thin && pieces === 1, reason: reasons.join('. ') } : null;
    ui.make!.textContent = this.chosenLine === null ? `Make ${order.quantity}` : `Make ${order.quantity} on Line ${this.chosenLine + 1}`;
    ui.reason!.textContent = reasons.join('. ');
    ui.reason!.classList.toggle('shop-link', reasons.some((r) => r.includes('shop')));

    // Hint and engine time
    ui.hint!.textContent = this.hintText(weight, over, thin, marked, pieces > 1);
    // On a phone only "Sculta 31.0 ms" shows: the full line would run under the editing tools.
    const scultaLine = measured ? `Cut and measured by Sculta in ${measured.milliseconds.toFixed(1)} ms` : 'Sculta is cutting…';
    if (ui.sculta!.dataset.line !== scultaLine) {
      ui.sculta!.dataset.line = scultaLine;
      const wide = (text: string) => element('span', { class: 'sculta-wide' }, text);
      if (measured) ui.sculta!.replaceChildren(wide('Cut and measured by '), 'Sculta ', wide('in '), `${measured.milliseconds.toFixed(1)} ms`);
      else ui.sculta!.replaceChildren(scultaLine);
    }
  }

  private hintText(weight: number | null, over: boolean, thin: boolean, marked: boolean, split: boolean): string {
    const order = this.order!;
    if (this.tool.kind === 'erase') return 'Tap a cut to remove it';
    if (this.tool.kind === 'move') return this.moving?.byKeyboard ? 'Arrow keys move it, Enter puts it down' : 'Drag a cut to move it';
    if (this.note) return this.note;
    // Said before anything else: the player has asked for copies this tool cannot make.
    if (this.repeating && this.tool.kind === 'pocket' && !canRepeat({ kind: 'pocket', x: 0, y: 0, width: 1, height: 1 }, this.copies)) return 'A pocket repeats 2 or 4 times: this one is cut once';
    if (this.repeating && this.tool.kind === 'triangle' && !canRepeat({ kind: 'triangle', x: 0, y: 0, side: 1, flipped: false }, this.copies)) return 'A triangle repeats 2, 3 or 6 times: this one is cut once';
    if (this.cuts.length === 0) {
      if (this.tool.kind === 'pocket') return 'Drag on the part to mill a pocket';
      if (this.tool.kind === 'slot') return 'Drag on the part to cut a slot';
      return `Tap the part to drill. Get it under ${grams(order.weightLimit)}`;
    }
    if (split) return 'A cut splits the part: undo it or erase it';
    // The marker finds gaps between separate cuts; a sliver where cuts overlap has none.
    if (thin) return marked ? 'The red line marks a wall that is too thin' : 'Overlapping cuts leave a thin sliver: move or erase one';
    if (over && weight !== null) return `${grams(weight - order.weightLimit)} still to lose`;
    return this.lastChange ?? 'Every gram under the limit earns a bonus. More cuts take longer';
  }

  private placeWallLabel(): void {
    const label = this.view.markerLabel;
    const node = this.elements.wallLabel!;
    if (!label) {
      node.hidden = true;
      return;
    }
    node.hidden = false;
    node.textContent = label.text;
    node.style.transform = `translate(${label.x}px, ${label.y}px)`;
  }

  private make(): void {
    const order = this.order;
    const measured = this.measured;
    if (!order || !measured || this.chosenLine === null) return;
    const result = startJob(this.state, order.id, this.chosenLine, this.cuts, measured.weight);
    if (!result.ok) {
      this.elements.reason!.textContent = `Could not start: ${result.reason}`;
      return;
    }
    // The line gets its own copy: the bench frees its shapes as the next cuts replace them.
    const finished = measured.geometry.clone();
    edgesOfPart(finished);
    this.store.rememberFinished(jobKey(order.id, this.cuts), finished);
    const line = this.chosenLine;
    this.close();
    this.hooks.started(line);
  }

  private async showDrawing(): Promise<void> {
    const order = this.order;
    if (!order) return;
    const dialog = this.elements.drawingDialog as HTMLDialogElement;
    const caption = element('p', { class: 'drawing-caption' }, 'Drawing the blank…');
    const closeButton = element('button', { type: 'button', class: 'icon-button', 'aria-label': 'Close the drawing' });
    closeButton.append(svg(icons.close));
    closeButton.addEventListener('click', () => dialog.close());
    dialog.replaceChildren(element('header', {}, element('h3', {}, `${clients[order.clientIndex]!.name}: ${order.shape}`), closeButton), caption);
    dialog.showModal();
    // Declaring millimetres makes Sculta label the dimensions in mm rather than metres.
    const [result] = await runSculta([{ script: `units("mm")\nblank = ${blankScript(order.blank)}`, blueprint: true }], 'interactive');
    if (!result?.ok || !result.blueprint) {
      caption.textContent = 'Sculta could not draw this blank.';
      return;
    }
    const url = URL.createObjectURL(new Blob([result.blueprint], { type: 'image/svg+xml' }));
    const image = element('img', { src: url, alt: `Dimensioned drawing of the ${order.shape} blank, four views` });
    image.addEventListener('load', () => URL.revokeObjectURL(url));
    caption.textContent = `Dimensioned in four views by Sculta in ${result.milliseconds.toFixed(1)} ms`;
    dialog.insertBefore(image, caption);
  }
}
