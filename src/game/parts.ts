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
  gapsNearShortest,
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

/**
 * The same text for two cuts that remove the same metal, to a tenth of a millimetre. A slot
 * drawn from either end is one slot: mirroring a slot that crosses the centre line gives its
 * own shape back with the ends swapped, and two identical cuts are refused by Sculta.
 */
export function cutKey(cut: Cut): string {
  const swapped = cut.kind === 'slot' && (cut.x1 > cut.x2 || (cut.x1 === cut.x2 && cut.y1 > cut.y2));
  const ordered = swapped ? { ...cut, x1: cut.x2, y1: cut.y2, x2: cut.x1, y2: cut.y1 } : cut;
  return JSON.stringify(ordered, (_, value) => (typeof value === 'number' ? Math.round(value * 10) / 10 : value));
}

/**
 * Two cuts so nearly the same that making both adds machine time and takes off nothing. By
 * distance, not by `cutKey`: two copies 0.001 mm apart can round to different keys.
 */
export function sameCut(first: Cut, second: Cut): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
  if (first.kind === 'hole' && second.kind === 'hole') return first.diameter === second.diameter && near(first.x, second.x) && near(first.y, second.y);
  if (first.kind === 'pocket' && second.kind === 'pocket') return first.width === second.width && first.height === second.height && near(first.x, second.x) && near(first.y, second.y);
  if (first.kind === 'triangle' && second.kind === 'triangle') return first.side === second.side && first.flipped === second.flipped && near(first.x, second.x) && near(first.y, second.y);
  if (first.kind === 'slot' && second.kind === 'slot') {
    if (first.width !== second.width) return false;
    const straight = near(first.x1, second.x1) && near(first.y1, second.y1) && near(first.x2, second.x2) && near(first.y2, second.y2);
    const turned = near(first.x1, second.x2) && near(first.y1, second.y2) && near(first.x2, second.x1) && near(first.y2, second.y1);
    return straight || turned;
  }
  return false;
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

/** What Sculta is asked to measure walls between: see `wallCheck`. */
export interface WallCheck {
  /** Sculta scripts, one solid each: a cut, or the space around the blank. */
  solids: string[];
  /** Pairs of solids (indexes into `solids`) with a wall between them. */
  pairs: Array<[number, number]>;
}

/**
 * The walls Sculta should measure exactly, because its wall analysis samples the part and can
 * miss a thin one. Of the walls between two cuts, or between a cut and the edge of the blank,
 * the few thinnest by the bench's own estimate are listed. The estimate only chooses them: the
 * distance that counts is Sculta's. Left out:
 * 1. cuts that overlap: they are one opening, with no wall between them;
 * 2. a gap whose middle lies inside another cut or outside the blank: that wall is already
 *    cut away (a hole drilled between two others, say);
 * 3. the edge, for a cut that runs through it. Known limit: where such a cut also passes close
 *    to another stretch of edge, only the sampled analysis looks.
 */
export function wallCheck(blank: Blank, cuts: Cut[], pairLimit = 4): WallCheck {
  const ordered = machiningOrder(blank, cuts);
  const outlines = ordered.map(cutOutline);
  const circles = outlines.map(enclosingCircle);
  // Solid 0 is the space around the blank; solid i + 1 is cut i.
  const toEdge = circles.map(({ centre }) => distanceToOutline(centre, blank.outline));
  /** True when metal is left at the middle of a gap between two outlines (-1 stands for the edge). */
  const metalAt = (gap: Gap, first: number, second: number): boolean => {
    const middle = { x: (gap.from.x + gap.to.x) / 2, y: (gap.from.y + gap.to.y) / 2 };
    if (!containsPoint(blank.outline, middle)) return false;
    return !outlines.some((outline, k) => {
      if (k === first || k === second) return false;
      const { centre, radius } = circles[k]!;
      return Math.hypot(middle.x - centre.x, middle.y - centre.y) <= radius && containsPoint(outline, middle);
    });
  };
  /**
   * True when some of the wall between two outlines still stands. The closest spot is looked at
   * first; if that is cut away, so is every other spot where the wall is nearly as thin: a
   * hole through a long wall between two pockets leaves the rest of that wall standing.
   */
  const wallStands = (gap: Gap, first: number, second: number): boolean => {
    if (metalAt(gap, first, second)) return true;
    const firstOutline = first < 0 ? blank.outline : outlines[first]!;
    return gapsNearShortest(firstOutline, outlines[second]!, 0.5).some((other) => metalAt(other, first, second));
  };
  // The thinnest few, thinnest first. A pair that cannot beat the last one kept is not measured.
  const thinnest: Array<{ distance: number; pair: [number, number] }> = [];
  const cannotBeat = (nearest: number) => thinnest.length === pairLimit && nearest >= thinnest[pairLimit - 1]!.distance;
  const consider = (gap: Gap, first: number, second: number) => {
    if (cannotBeat(gap.distance) || !wallStands(gap, first, second)) return;
    thinnest.push({ distance: gap.distance, pair: [first + 1, second + 1] });
    thinnest.sort((a, b) => a.distance - b.distance);
    thinnest.length = Math.min(thinnest.length, pairLimit);
  };
  outlines.forEach((outline, i) => {
    const { centre, radius } = circles[i]!;
    const inside = (toEdge[i]! > radius && containsPoint(blank.outline, centre)) || outline.every((p) => containsPoint(blank.outline, p));
    // -1 stands for the edge: `consider` adds one, which makes it solid 0.
    if (inside && !cannotBeat(toEdge[i]! - radius)) consider(gapBetween(outline, blank.outline), -1, i);
    for (let j = i + 1; j < outlines.length; j++) {
      const other = circles[j]!;
      const apart = Math.hypot(centre.x - other.centre.x, centre.y - other.centre.y) - radius - other.radius;
      if (cannotBeat(apart)) continue;
      if (apart < 0 && overlaps(outline, outlines[j]!)) continue;
      consider(gapBetween(outline, outlines[j]!), i, j);
    }
  });
  // Only the solids a pair names are sent to Sculta.
  const used = [...new Set(thinnest.flatMap((entry) => entry.pair))].sort((a, b) => a - b);
  const thickness = scriptNumber(blank.thickness);
  const solidFor = (index: number): string => {
    if (index === 0) {
      const box = bounds(blank.outline);
      const centre = `(${scriptNumber((box.minX + box.maxX) / 2)}, ${scriptNumber((box.minY + box.maxY) / 2)}, 0)`;
      // The blank is cut out 2 mm proud on both faces, so no face is exactly shared.
      return `box(${scriptNumber(box.maxX - box.minX + 40)}, ${scriptNumber(box.maxY - box.minY + 40)}, ${thickness}, z0=0, at=${centre}) | cut(extrude2d(${pointList(blank.outline)}, -2, ${scriptNumber(blank.thickness + 2)}))`;
    }
    // Without the small shift the cutters get: the wall is measured where the player put the cut.
    const cut = ordered[index - 1]!;
    if (cut.kind === 'hole') return `cyl(${scriptNumber(cut.diameter / 2)}, ${thickness}, segs=32, at=(${scriptNumber(cut.x)}, ${scriptNumber(cut.y)}, ${scriptNumber(blank.thickness / 2)}))`;
    return `extrude2d(${pointList(outlines[index - 1]!)}, 0, ${thickness})`;
  };
  return {
    solids: used.map(solidFor),
    pairs: thinnest.map((entry) => [used.indexOf(entry.pair[0]), used.indexOf(entry.pair[1])]),
  };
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
