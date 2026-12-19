// A part is a blank (outline, thickness, material, the client's bolt holes) plus the cuts the
// player adds. Sizes are millimetres, weights grams, money dollars, times seconds.
import {
  area,
  bounds,
  circle,
  containsPoint,
  distanceToOutline,
  enclosingCircle,
  gapBetween,
  overlaps,
  roundedRectangle,
  roundedTriangle,
  slot,
  type Gap,
  type Point,
  type Polygon,
} from './shapes.ts';

export type MaterialName = 'aluminium' | 'steel' | 'brass' | 'titanium';

export interface Material {
  name: MaterialName;
  label: string;
  /** Grams per cubic millimetre. */
  density: number;
  /** Price of stock per gram. Chips are sold back at a third of it. */
  pricePerGram: number;
  /** How fast it cuts compared with aluminium. */
  cutSpeed: number;
}

export const materials: Record<MaterialName, Material> = {
  aluminium: { name: 'aluminium', label: 'Aluminium', density: 0.0027, pricePerGram: 0.04, cutSpeed: 1 },
  steel: { name: 'steel', label: 'Steel', density: 0.00785, pricePerGram: 0.018, cutSpeed: 0.5 },
  brass: { name: 'brass', label: 'Brass', density: 0.0085, pricePerGram: 0.07, cutSpeed: 0.8 },
  titanium: { name: 'titanium', label: 'Titanium', density: 0.00443, pricePerGram: 0.3, cutSpeed: 0.32 },
};

export const scrapShare = 1 / 3;

export interface BoltHole {
  x: number;
  y: number;
  diameter: number;
}

export interface Blank {
  outline: Polygon;
  thickness: number;
  material: MaterialName;
  /** The client's holes: always drilled, and every cut must keep a solid ring around them. */
  boltHoles: BoltHole[];
}

export type Cut =
  | { kind: 'hole'; x: number; y: number; diameter: number }
  | { kind: 'pocket'; x: number; y: number; width: number; height: number }
  | { kind: 'slot'; x1: number; y1: number; x2: number; y2: number; width: number }
  | { kind: 'triangle'; x: number; y: number; side: number; flipped: boolean };

export type StationKind = 'feeder' | 'drill' | 'mill' | 'inspection' | 'packer';

/** End mills leave rounded inside corners; this is the corner radius of every milled pocket. */
export const millCornerRadius = 3;
export const slotWidth = 8;

export function cutOutline(cut: Cut): Polygon {
  switch (cut.kind) {
    case 'hole':
      return circle({ x: cut.x, y: cut.y }, cut.diameter / 2);
    case 'pocket':
      return roundedRectangle({ x: cut.x, y: cut.y }, cut.width, cut.height, millCornerRadius);
    case 'slot':
      return slot({ x: cut.x1, y: cut.y1 }, { x: cut.x2, y: cut.y2 }, cut.width);
    case 'triangle':
      return roundedTriangle({ x: cut.x, y: cut.y }, cut.side, millCornerRadius, cut.flipped);
  }
}

export function stationFor(cut: Cut): 'drill' | 'mill' {
  return cut.kind === 'hole' ? 'drill' : 'mill';
}

export function boltHoleCut(hole: BoltHole): Cut {
  return { kind: 'hole', x: hole.x, y: hole.y, diameter: hole.diameter };
}

/** Every cut in machining order: drilled holes first (bolt holes leading), then milled shapes. */
export function machiningOrder(blank: Blank, cuts: Cut[]): Cut[] {
  const all = [...blank.boltHoles.map(boltHoleCut), ...cuts];
  return [...all.filter((cut) => stationFor(cut) === 'drill'), ...all.filter((cut) => stationFor(cut) === 'mill')];
}

// ---------------------------------------------------------------------------------------------
// Sculta scripts

const scriptNumber = (value: number) => (Math.abs(value) < 1e-9 ? '0' : value.toFixed(3).replace(/\.?0+$/, ''));
const pointList = (polygon: Polygon) => `[${polygon.map((p) => `(${scriptNumber(p.x)}, ${scriptNumber(p.y)})`).join(', ')}]`;

export function blankScript(blank: Blank): string {
  return `extrude2d(${pointList(blank.outline)}, 0, ${scriptNumber(blank.thickness)})`;
}

/**
 * The cutter Sculta subtracts for one cut, from depth 0 (surface) to `depth`. Cutters stand
 * 2 mm proud of the top face so no face is ever exactly shared. A tiny shift per cut index keeps
 * two cuts the player placed touching from sharing an edge, which strict booleans reject.
 */
export function cutterScript(cut: Cut, thickness: number, index: number, depth = thickness + 2): string {
  const shift = (index + 1) * 0.0013;
  const bottom = thickness - depth;
  const top = thickness + 2;
  if (cut.kind === 'hole') {
    const height = top - bottom;
    return `cyl(${scriptNumber(cut.diameter / 2)}, ${scriptNumber(height)}, segs=32, at=(${scriptNumber(cut.x + shift)}, ${scriptNumber(cut.y + shift)}, ${scriptNumber(bottom + height / 2)}))`;
  }
  const outline = cutOutline(cut).map((p) => ({ x: p.x + shift, y: p.y + shift }));
  return `extrude2d(${pointList(outline)}, ${scriptNumber(bottom)}, ${scriptNumber(top)})`;
}

/** One script that cuts the finished part, named `part`. */
export function finishedPartScript(blank: Blank, cuts: Cut[]): string {
  const ordered = machiningOrder(blank, cuts);
  if (ordered.length === 0) return `part = ${blankScript(blank)}`;
  return `part = ${blankScript(blank)} | cut([${ordered.map((cut, i) => cutterScript(cut, blank.thickness, i)).join(', ')}])`;
}

/** Depth steps the line shows while a tool plunges (the last one goes through). */
export const plungeSteps = 3;

/**
 * Scripts for every stage the line shows: the sawn blank, then each cut at each plunge step.
 * Steps run in one session, so each builds on `part` as the previous step left it.
 */
export function productionStageScripts(blank: Blank, cuts: Cut[]): string[] {
  const scripts = [`part = ${blankScript(blank)}`];
  machiningOrder(blank, cuts).forEach((cut, i) => {
    for (let step = 1; step <= plungeSteps; step++) {
      if (step < plungeSteps) {
        const depth = (blank.thickness * step) / plungeSteps;
        scripts.push(`stage = part | cut(${cutterScript(cut, blank.thickness, i, depth)})`);
      } else {
        scripts.push(`part = part | cut(${cutterScript(cut, blank.thickness, i)})`);
      }
    }
  });
  return scripts;
}

/** Which named part each production stage exports. */
export function productionStagePart(index: number): 'part' | 'stage' {
  return index === 0 || index % plungeSteps === 0 ? 'part' : 'stage';
}

// ---------------------------------------------------------------------------------------------
// Checks the bench makes before Sculta measures

export interface CutProblem {
  cutIndex: number;
  reason: 'outside' | 'bolt-hole';
}

/** Clearance a cut must keep from a bolt hole, on top of the order's minimum wall. */
export function boltRing(minimumWall: number): number {
  return minimumWall;
}

/** Problems a cut has on its own: missing the part, or eating into a bolt hole's ring. */
export function problemsWith(blank: Blank, cuts: Cut[], minimumWall: number): CutProblem[] {
  const problems: CutProblem[] = [];
  cuts.forEach((cut, cutIndex) => {
    const outline = cutOutline(cut);
    if (!overlaps(outline, blank.outline)) {
      problems.push({ cutIndex, reason: 'outside' });
      return;
    }
    for (const hole of blank.boltHoles) {
      const ring = circle({ x: hole.x, y: hole.y }, hole.diameter / 2 + boltRing(minimumWall));
      if (overlaps(outline, ring)) {
        problems.push({ cutIndex, reason: 'bolt-hole' });
        return;
      }
    }
  });
  return problems;
}

/**
 * Where the thinnest wall probably is, for drawing a marker. Sculta's measurement is the one
 * that counts; this only finds the spot. Cuts that overlap merge, so their shared gap is skipped.
 */
export function thinnestGap(blank: Blank, cuts: Cut[]): Gap | null {
  const outlines = machiningOrder(blank, cuts).map(cutOutline);
  const circles = outlines.map(enclosingCircle);
  let best: Gap | null = null;
  const consider = (gap: Gap) => {
    if (gap.distance > 1e-6 && (!best || gap.distance < best.distance)) best = gap;
  };
  // A pair that cannot come closer than the best gap so far is skipped without measuring it.
  const cannotBeat = (nearest: number) => best !== null && nearest >= best.distance;
  outlines.forEach((outline, i) => {
    const { centre, radius } = circles[i]!;
    const toEdge = distanceToOutline(centre, blank.outline);
    const inside = (toEdge > radius && containsPoint(blank.outline, centre)) || outline.every((p) => containsPoint(blank.outline, p));
    if (inside && !cannotBeat(toEdge - radius)) consider(gapBetween(outline, blank.outline));
    for (let j = i + 1; j < outlines.length; j++) {
      const other = circles[j]!;
      if (cannotBeat(Math.hypot(centre.x - other.centre.x, centre.y - other.centre.y) - radius - other.radius)) continue;
      if (!overlaps(outline, outlines[j]!)) consider(gapBetween(outline, outlines[j]!));
    }
  });
  return best;
}

/** Material removed, in cubic millimetres, ignoring overlaps (good enough for timing). */
export function removedVolume(cut: Cut, blank: Blank): number {
  return area(cutOutline(cut)) * blank.thickness;
}

// ---------------------------------------------------------------------------------------------
// Machine times

export type Tier = 1 | 2 | 3;
/** Time multiplier for each machine tier. */
export const tierSpeed: Record<Tier, number> = { 1: 1, 2: 0.6, 3: 0.38 };

export interface CutTiming {
  cutIndex: number;
  station: 'drill' | 'mill';
  seconds: number;
}

export function cutTimings(blank: Blank, cuts: Cut[]): CutTiming[] {
  const cutSpeed = materials[blank.material].cutSpeed;
  return machiningOrder(blank, cuts).map((cut, cutIndex) => {
    if (cut.kind === 'hole') {
      return { cutIndex, station: 'drill', seconds: 0.36 + (blank.thickness * cut.diameter) / (260 * cutSpeed) };
    }
    return { cutIndex, station: 'mill', seconds: 0.7 + removedVolume(cut, blank) / (1600 * cutSpeed) };
  });
}

export interface StationTimes {
  feeder: number;
  drill: number;
  mill: number;
  inspection: number;
  packer: number;
}

/** Seconds each station spends on one part, before tier upgrades. */
export function stationTimes(blank: Blank, cuts: Cut[]): StationTimes {
  const box = bounds(blank.outline);
  const timings = cutTimings(blank, cuts);
  const sum = (station: 'drill' | 'mill') => timings.filter((t) => t.station === station).reduce((total, t) => total + t.seconds, 0);
  return {
    feeder: 1.6 + ((box.maxX - box.minX) * blank.thickness) / 900,
    drill: sum('drill'),
    mill: sum('mill'),
    inspection: 1.8,
    packer: 1.6,
  };
}

export function needsMill(cuts: Cut[]): boolean {
  return cuts.some((cut) => stationFor(cut) === 'mill');
}

export function blankCentre(blank: Blank): Point {
  const box = bounds(blank.outline);
  return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
}
