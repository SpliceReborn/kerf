// Orders: a client wants a quantity of one part, made from their blank, under a weight limit,
// with no wall thinner than a minimum. Every order is generated, so no two parts are the same.
import { arc, area, circle, roundedRectangle, slot, type Polygon } from './shapes.ts';
import { materials, type Blank, type BoltHole, type Cut, type MaterialName } from './parts.ts';
import { gridRemoval } from './auto-program.ts';

export type ShapeName = 'plate' | 'flange' | 'link' | 'bracket' | 'gusset' | 'lever' | 'tee';

export interface Client {
  name: string;
  /** Why this client wants the part lighter, in the client's words: shown on the bench. */
  reason: string;
  /** Monogram colour on the order card. */
  colour: string;
}

// Invented names: plain words, so none should read as a real company.
export const clients: Client[] = [
  { name: 'Halden Aero', reason: 'It flies: every gram left in the part is fuel burnt.', colour: '#2c4c9c' },
  { name: 'Moro Cycles', reason: 'A rider pedals this uphill: lighter is faster.', colour: '#b5462a' },
  { name: 'Brightwater Pumps', reason: 'It spins all day: less metal takes less power.', colour: '#2a7f8f' },
  { name: 'Kestrel Drones', reason: 'Every gram off the frame is more time in the air.', colour: '#4a5a2c' },
  { name: 'Ostra Marine', reason: 'Weight high on a boat makes it roll: keep it light.', colour: '#1f5f7a' },
  { name: 'Lumen Robotics', reason: 'The arm lifts its own parts: a lighter arm moves faster.', colour: '#7a4aa0' },
  { name: 'Tamarind Rail', reason: 'A thousand of these ride on every train: the grams add up.', colour: '#9a5a1a' },
  { name: 'Corvid Instruments', reason: 'It is carried up mountains: light gear gets used.', colour: '#33363d' },
  { name: 'Selby Audio', reason: 'A lighter arm follows the record better.', colour: '#a0304a' },
  { name: 'Nimbus Orbital', reason: 'A launch is paid for by the gram.', colour: '#3a6ab0' },
  { name: 'Ferro & Daughters', reason: 'Our racing karts win by grams.', colour: '#6a4a3a' },
  { name: 'Pemberton Clocks', reason: 'A lighter wheel keeps better time.', colour: '#8a6a2a' },
  { name: 'Arcadia Lifts', reason: 'The lift carries its own weight on every trip.', colour: '#4a7a5a' },
  { name: 'Juniper Medical', reason: 'A nurse holds this all day: lighter is kinder.', colour: '#2a8a6a' },
  { name: 'Sora Optics', reason: 'A light mount shakes less, and the picture stays sharp.', colour: '#5a5aa0' },
  { name: 'Bramble Tractors', reason: 'Less metal sinks less into wet ground.', colour: '#6a7a2a' },
  { name: 'Vantage Racing', reason: 'Races are won by the grams left in the workshop.', colour: '#c0502a' },
  { name: 'Petrel Yachts', reason: 'A lighter boat sails in less wind.', colour: '#2a5a8a' },
];

export interface Order {
  id: string;
  clientIndex: number;
  shape: ShapeName;
  blank: Blank;
  quantity: number;
  payPerPart: number;
  /** Heaviest a finished part may be, in grams. */
  weightLimit: number;
  /** Paid per part for every gram under the limit. */
  bonusPerGram: number;
  minimumWall: number;
  /** Seconds from accepting the order to the promised delivery. */
  allowedSeconds: number;
  /** Game time when the order leaves the board if nobody takes it. */
  expiresAt: number;
  /** Set on a repeat order: the cuts that made this part last time, and the weight they gave. */
  repeatCuts?: Cut[];
  repeatWeight?: number;
}

/** Small seeded random generator, so a saved game regenerates the same orders. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const snap = (value: number, step = 2) => Math.round(value / step) * step;

function between(random: () => number, low: number, high: number, step = 2): number {
  return snap(low + random() * (high - low), step);
}

function pick<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)]!;
}

interface ShapeDraft {
  outline: Polygon;
  boltHoles: BoltHole[];
}

function plate(random: () => number): ShapeDraft {
  const width = between(random, 70, 110);
  const height = between(random, 44, 64);
  const inset = 8;
  const diameter = pick(random, [6, 6, 8]);
  return {
    outline: roundedRectangle({ x: 0, y: 0 }, width, height, pick(random, [4, 6, 8])),
    boltHoles: [
      { x: -width / 2 + inset, y: -height / 2 + inset, diameter },
      { x: width / 2 - inset, y: -height / 2 + inset, diameter },
      { x: width / 2 - inset, y: height / 2 - inset, diameter },
      { x: -width / 2 + inset, y: height / 2 - inset, diameter },
    ],
  };
}

function flange(random: () => number): ShapeDraft {
  const radius = between(random, 32, 46);
  const count = pick(random, [4, 6, 6, 8]);
  const boltRadius = radius - 8;
  const boltHoles: BoltHole[] = [{ x: 0, y: 0, diameter: between(random, 14, 22) }];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.PI / count;
    boltHoles.push({ x: round(boltRadius * Math.cos(angle)), y: round(boltRadius * Math.sin(angle)), diameter: 6 });
  }
  return { outline: circle({ x: 0, y: 0 }, radius, 64), boltHoles };
}

function link(random: () => number): ShapeDraft {
  const length = between(random, 90, 130);
  const width = between(random, 30, 40);
  const half = length / 2 - width / 2;
  const diameter = pick(random, [10, 12, 14]);
  return {
    outline: slot({ x: -half, y: 0 }, { x: half, y: 0 }, width),
    boltHoles: [
      { x: -half, y: 0, diameter },
      { x: half, y: 0, diameter },
    ],
  };
}

function bracket(random: () => number): ShapeDraft {
  const size = between(random, 80, 110);
  const leg = between(random, 28, 36);
  const half = size / 2;
  // An L: the long leg along the bottom, the short leg up the left side.
  const outline: Polygon = [
    { x: -half, y: -half },
    { x: half, y: -half },
    { x: half, y: -half + leg },
    { x: -half + leg, y: -half + leg },
    { x: -half + leg, y: half },
    { x: -half, y: half },
  ];
  const middle = -half + leg / 2;
  return {
    outline,
    boltHoles: [
      { x: half - 10, y: middle, diameter: 6 },
      { x: middle + 22, y: middle, diameter: 6 },
      { x: middle, y: half - 10, diameter: 6 },
    ],
  };
}

function gusset(random: () => number): ShapeDraft {
  const size = between(random, 80, 110);
  const half = size / 2;
  const outline: Polygon = [
    { x: -half, y: -half },
    { x: half, y: -half },
    { x: -half, y: half },
  ];
  return {
    outline,
    boltHoles: [
      { x: -half + 10, y: -half + 10, diameter: 8 },
      { x: half - 22, y: -half + 9, diameter: 6 },
      { x: -half + 9, y: half - 22, diameter: 6 },
    ],
  };
}

/** A lever: a large end with a bore and a small end with a pin hole, joined by straight sides. */
function lever(random: () => number): ShapeDraft {
  const large = between(random, 17, 22, 1);
  const small = between(random, 10, 13, 1);
  const length = between(random, 64, 92);
  const left = { x: -length / 2, y: 0 };
  const right = { x: length / 2, y: 0 };
  // The straight sides touch both circles: they lean by the angle whose sine is the difference
  // of the radii over the distance between the centres.
  const lean = Math.asin((large - small) / length);
  const outline: Polygon = [
    ...arc(left, large, Math.PI / 2 - lean, (Math.PI * 3) / 2 + lean, 20),
    ...arc(right, small, -Math.PI / 2 + lean, Math.PI / 2 - lean, 12),
  ].map((point) => ({ x: round(point.x), y: round(point.y) }));
  return {
    outline,
    boltHoles: [
      { x: left.x, y: 0, diameter: pick(random, [12, 14, 16]) },
      { x: right.x, y: 0, diameter: pick(random, [6, 8]) },
    ],
  };
}

/** A tee: a bar across the top and a stem down from its middle, with a bolt hole at each end. */
function tee(random: () => number): ShapeDraft {
  const width = between(random, 84, 110);
  const bar = between(random, 26, 34);
  const stem = between(random, 26, 34);
  const drop = between(random, 40, 58);
  const top = (bar + drop) / 2;
  const under = top - bar;
  const outline: Polygon = [
    { x: -stem / 2, y: -top },
    { x: stem / 2, y: -top },
    { x: stem / 2, y: under },
    { x: width / 2, y: under },
    { x: width / 2, y: top },
    { x: -width / 2, y: top },
    { x: -width / 2, y: under },
    { x: -stem / 2, y: under },
  ];
  return {
    outline,
    boltHoles: [
      { x: -width / 2 + 10, y: top - bar / 2, diameter: 6 },
      { x: width / 2 - 10, y: top - bar / 2, diameter: 6 },
      { x: 0, y: -top + 10, diameter: 6 },
    ],
  };
}

const round = (value: number) => Math.round(value * 100) / 100;

const shapesByLevel: Array<{ shape: ShapeName; level: number; make: (random: () => number) => ShapeDraft }> = [
  { shape: 'plate', level: 1, make: plate },
  { shape: 'flange', level: 1, make: flange },
  { shape: 'link', level: 2, make: link },
  { shape: 'bracket', level: 3, make: bracket },
  { shape: 'gusset', level: 3, make: gusset },
  { shape: 'lever', level: 4, make: lever },
  { shape: 'tee', level: 5, make: tee },
];

/** The kinds of part that first appear in orders at this level. */
export function shapesNewAtLevel(level: number): ShapeName[] {
  return shapesByLevel.filter((entry) => entry.level === level).map((entry) => entry.shape);
}

/** Weight of a blank with its bolt holes drilled, in grams. */
export function blankWeight(blank: Blank): number {
  // Sculta drills 32-sided holes, so measure the same polygon rather than a true circle.
  const holes = blank.boltHoles.reduce((total, hole) => total + area(circle({ x: 0, y: 0 }, hole.diameter / 2)), 0);
  return (area(blank.outline) - holes) * blank.thickness * materials[blank.material].density;
}

export interface OrderContext {
  level: number;
  materials: MaterialName[];
  now: number;
  /** Extra pay from perks, as a fraction (0.1 = ten per cent more). */
  payBonus: number;
}

/** Share of the drilled blank's weight a part must lose, rising with the shop's level. */
function weightCut(level: number, random: () => number): number {
  const low = Math.min(0.08 + level * 0.03, 0.24);
  const high = Math.min(0.14 + level * 0.04, 0.34);
  return low + random() * (high - low);
}

export function generateOrder(seed: number, context: OrderContext): Order {
  const random = seededRandom(seed);
  const available = shapesByLevel.filter((entry) => entry.level <= context.level);
  // Redraw blanks that leave too little room to cut (a crowded flange, say).
  for (let attempt = 0; ; attempt++) {
    const { shape, make } = pick(random, available);
    const draft = make(random);
    const material = pick(random, context.materials);
    const minimumWall = pick(random, context.level < 3 ? [3, 3, 2.5] : [2, 2.5, 3]);
    const thickness = Math.max(minimumWall + 1, between(random, 4, 10, 1));
    const blank: Blank = { outline: draft.outline, thickness, material, boltHoles: draft.boltHoles };
    const startWeight = blankWeight(blank);
    const density = materials[material].density;
    // Never ask for more than a plain grid of holes can take off, so every order can be met with
    // drills alone; pockets and slots are a way to do better, never a requirement.
    const reachable = Math.max(gridRemoval(blank, minimumWall, 10, density), gridRemoval(blank, minimumWall, 6, density)) / startWeight;
    if (reachable < 0.06 && attempt < 8) continue;
    const cut = Math.min(weightCut(context.level, random), reachable * (context.level >= 3 ? 0.95 : 0.85));
    const weightLimit = Math.floor(startWeight * (1 - cut) * 10) / 10;
    const quantity = snap(8 + random() * (6 + context.level * 6), 2);
    const stock = startWeight * materials[material].pricePerGram;
    const payPerPart = round((10 + stock * 1.9 + cut * 84 + startWeight * 0.05) * (1 + context.payBonus));
    // A gram is worth more on light, costly material.
    const bonusPerGram = round(Math.max(0.15, (payPerPart / startWeight) * 2.2));
    const estimatedSecondsPerPart = 5 + (cut * 24) / materials[material].cutSpeed;
    return {
      id: `order-${seed.toString(36)}`,
      clientIndex: Math.floor(random() * clients.length),
      shape,
      blank,
      quantity,
      payPerPart,
      weightLimit,
      bonusPerGram,
      minimumWall,
      allowedSeconds: Math.round((quantity * estimatedSecondsPerPart * 2 + 120) / 10) * 10,
      expiresAt: context.now + 240 + random() * 120,
    };
  }
}

/** Money for one finished part of this weight: pay plus the bonus for each gram under the limit. */
export function earningsPerPart(order: Order, weight: number): number {
  if (weight > order.weightLimit) return 0;
  return order.payPerPart + (order.weightLimit - weight) * order.bonusPerGram;
}

export function stockCostPerPart(blank: Blank): number {
  const box = area(blank.outline) * blank.thickness * materials[blank.material].density;
  return box * materials[blank.material].pricePerGram;
}

/** Chips sold back for one part, from the weight the cuts removed. */
export function scrapValuePerPart(blank: Blank, weight: number): number {
  const sawn = area(blank.outline) * blank.thickness * materials[blank.material].density;
  return Math.max(0, sawn - weight) * materials[blank.material].pricePerGram / 3;
}

/** Late delivery pays this share. */
export const latePayShare = 0.6;
