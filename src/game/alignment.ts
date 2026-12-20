// Help for neat cuts: guide lines that catch the aim when it lines up with the client's bolt
// holes, the centre or another cut, and copies of a cut spaced evenly around the centre.
import { bounds, type Point } from './shapes.ts';
import { sameCut, type Blank, type Cut } from './parts.ts';

export type Guide =
  | { kind: 'line'; from: Point; to: Point }
  | { kind: 'circle'; centre: Point; radius: number };

export interface Aim {
  point: Point;
  /** The guides the point was caught by: none, one, or two that cross at the point. */
  guides: Guide[];
}

/** A line or circle the aim can be held to. A line counts from `from` millimetres along it: a ray has no back half. */
type Track =
  | { kind: 'line'; start: Point; direction: Point; from: number }
  | { kind: 'circle'; centre: Point; radius: number };

/** Bolt holes on one circle about the centre, evenly spaced: a flange's bolt circle. */
export interface BoltCircle {
  radius: number;
  /** The angle of each bolt, in radians, rising. */
  angles: number[];
}

const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function centreOf(blank: Blank): Point {
  const box = bounds(blank.outline);
  return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
}

export function cutCentre(cut: Cut): Point {
  if (cut.kind === 'slot') return { x: (cut.x1 + cut.x2) / 2, y: (cut.y1 + cut.y2) / 2 };
  return { x: cut.x, y: cut.y };
}

/** The same cut with its centre at `centre`. */
export function cutMovedTo(cut: Cut, centre: Point): Cut {
  if (cut.kind !== 'slot') return { ...cut, x: centre.x, y: centre.y };
  const from = cutCentre(cut);
  const dx = centre.x - from.x;
  const dy = centre.y - from.y;
  return { ...cut, x1: tidy(cut.x1 + dx), y1: tidy(cut.y1 + dy), x2: tidy(cut.x2 + dx), y2: tidy(cut.y2 + dy) };
}

export function boltCircleOf(blank: Blank): BoltCircle | null {
  const centre = centreOf(blank);
  const byRadius = new Map<number, Point[]>();
  for (const hole of blank.boltHoles) {
    const radius = distance(hole, centre);
    if (radius < 1) continue;
    const key = Math.round(radius * 10);
    byRadius.set(key, [...(byRadius.get(key) ?? []), hole]);
  }
  for (const holes of byRadius.values()) {
    if (holes.length < 3) continue;
    const angles = holes.map((hole) => Math.atan2(hole.y - centre.y, hole.x - centre.x)).sort((a, b) => a - b);
    const step = (Math.PI * 2) / angles.length;
    const even = angles.every((angle, index) => Math.abs((angles[(index + 1) % angles.length]! - angle + Math.PI * 2) % (Math.PI * 2) - step) < 0.02);
    if (!even) continue;
    const radius = holes.reduce((total, hole) => total + distance(hole, centre), 0) / holes.length;
    return { radius, angles };
  }
  return null;
}

/** Cuts farther from the pointer than these few give no guides: a part full of holes would catch every aim. */
const nearestCutsThatGuide = 3;
/** Lines from the centre start this far out: nearer in they lie closer together than the reach. */
const rayStart = 8;

/**
 * What the aim can line up with, for a pointer at `pointer`:
 * 1. the centre lines of the part;
 * 2. the client's bolt holes: on a round part their circle, the line from the centre through
 *    each and the line halfway between neighbours; on other parts the lines across and up
 *    through each, and halfway between neighbours;
 * 3. the few cuts nearest the pointer, in the same way.
 */
function tracksFor(blank: Blank, cuts: Cut[], pointer: Point): Track[] {
  const centre = centreOf(blank);
  const cutCentres = cuts
    .map(cutCentre)
    .sort((a, b) => distance(a, pointer) - distance(b, pointer))
    .slice(0, nearestCutsThatGuide);
  const tracks: Track[] = [];
  const seen = new Set<string>();
  const add = (key: string, track: Track) => {
    if (seen.has(key)) return;
    seen.add(key);
    tracks.push(track);
  };
  const upright = (x: number) => add(`x${x.toFixed(2)}`, { kind: 'line', start: { x, y: 0 }, direction: { x: 0, y: 1 }, from: -Infinity });
  const level = (y: number) => add(`y${y.toFixed(2)}`, { kind: 'line', start: { x: 0, y }, direction: { x: 1, y: 0 }, from: -Infinity });

  upright(centre.x);
  level(centre.y);
  const ring = boltCircleOf(blank);
  if (ring) {
    const circleAt = (radius: number) => add(`r${radius.toFixed(2)}`, { kind: 'circle', centre, radius });
    const rayAt = (angle: number) => {
      const turn = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      // Along a centre line the centre line itself is the guide: a ray worked out from bolt
      // positions kept to 0.01 mm would lie a hair off it and win.
      const quarter = turn / (Math.PI / 2);
      if (Math.abs(quarter - Math.round(quarter)) < 0.002) return;
      add(`a${turn.toFixed(3)}`, { kind: 'line', start: centre, direction: { x: Math.cos(turn), y: Math.sin(turn) }, from: rayStart });
    };
    circleAt(ring.radius);
    // Evenly from one start, the average of what each bolt says: no bolt's rounding shows.
    const step = (Math.PI * 2) / ring.angles.length;
    const first = ring.angles.reduce((total, angle, index) => total + angle - index * step, 0) / ring.angles.length;
    for (let index = 0; index < ring.angles.length * 2; index++) rayAt(first + (index * step) / 2);
    for (const point of cutCentres) {
      const radius = distance(point, centre);
      if (radius < 1) continue;
      circleAt(radius);
      rayAt(Math.atan2(point.y - centre.y, point.x - centre.x));
    }
    return tracks;
  }
  for (const point of [...blank.boltHoles, ...cutCentres]) {
    upright(point.x);
    level(point.y);
  }
  // Halfway between neighbouring bolt holes, left to right and bottom to top.
  const between = (values: number[], addTrack: (value: number) => void) => {
    const sorted = [...new Set(values.map((value) => Math.round(value * 100) / 100))].sort((a, b) => a - b);
    for (let i = 0; i + 1 < sorted.length; i++) addTrack((sorted[i]! + sorted[i + 1]!) / 2);
  };
  between(blank.boltHoles.map((hole) => hole.x), upright);
  between(blank.boltHoles.map((hole) => hole.y), level);
  return tracks;
}

/** How far along a line track the point lies, and how far to the side of it. */
function alongAndAside(track: Extract<Track, { kind: 'line' }>, point: Point): { along: number; aside: number } {
  const dx = point.x - track.start.x;
  const dy = point.y - track.start.y;
  return { along: dx * track.direction.x + dy * track.direction.y, aside: Math.abs(dx * track.direction.y - dy * track.direction.x) };
}

function distanceToTrack(track: Track, point: Point): number {
  if (track.kind === 'circle') return Math.abs(distance(point, track.centre) - track.radius);
  const { along, aside } = alongAndAside(track, point);
  return along < track.from ? Infinity : aside;
}

/** The nearest point of one track: on a line, at a whole millimetre along it. */
function heldTo(track: Track, point: Point): Point {
  if (track.kind === 'circle') {
    const reach = distance(point, track.centre) || 1;
    return { x: track.centre.x + ((point.x - track.centre.x) / reach) * track.radius, y: track.centre.y + ((point.y - track.centre.y) / reach) * track.radius };
  }
  const along = Math.round(alongAndAside(track, point).along);
  return { x: track.start.x + track.direction.x * along, y: track.start.y + track.direction.y * along };
}

function crossings(first: Track, second: Track): Point[] {
  if (first.kind === 'circle' && second.kind === 'circle') return [];
  if (first.kind === 'line' && second.kind === 'line') {
    const cross = first.direction.x * second.direction.y - first.direction.y * second.direction.x;
    if (Math.abs(cross) < 1e-6) return [];
    const dx = second.start.x - first.start.x;
    const dy = second.start.y - first.start.y;
    const along = (dx * second.direction.y - dy * second.direction.x) / cross;
    return [{ x: first.start.x + first.direction.x * along, y: first.start.y + first.direction.y * along }];
  }
  const line = (first.kind === 'line' ? first : second) as Extract<Track, { kind: 'line' }>;
  const circle = (first.kind === 'circle' ? first : second) as Extract<Track, { kind: 'circle' }>;
  const { along } = alongAndAside(line, circle.centre);
  const foot = { x: line.start.x + line.direction.x * along, y: line.start.y + line.direction.y * along };
  const aside = distance(foot, circle.centre);
  if (aside > circle.radius) return [];
  const half = Math.sqrt(circle.radius ** 2 - aside ** 2);
  return [-half, half].map((offset) => ({ x: foot.x + line.direction.x * offset, y: foot.y + line.direction.y * offset }));
}

function guideFor(track: Track, blank: Blank): Guide {
  if (track.kind === 'circle') return { kind: 'circle', centre: track.centre, radius: track.radius };
  const box = bounds(blank.outline);
  const overhang = 3;
  if (Number.isFinite(track.from)) {
    const length = Math.hypot(box.maxX - box.minX, box.maxY - box.minY) / 2 + overhang;
    return { kind: 'line', from: track.start, to: { x: track.start.x + track.direction.x * length, y: track.start.y + track.direction.y * length } };
  }
  if (track.direction.x === 0) return { kind: 'line', from: { x: track.start.x, y: box.minY - overhang }, to: { x: track.start.x, y: box.maxY + overhang } };
  return { kind: 'line', from: { x: box.minX - overhang, y: track.start.y }, to: { x: box.maxX + overhang, y: track.start.y } };
}

/**
 * Under a pointer, a guide within reach wins unless the pointer is this many times nearer to
 * the whole millimetre than to the guide. At five, a guide holds the aim nearly everywhere
 * within reach (94% of the spots 0.7 mm from it, 99% of those 0.2 mm from it), and a pointer
 * on a whole millimetre (nothing is nearer than that) stays there.
 */
const guideOverWholeMillimetre = 5;

/**
 * Where a cut lands for a pointer at `pointer`. Guides within `reach` millimetres are
 * candidates: where two cross, and the nearest point of each.
 *
 * Under a mouse or a finger (`keepWholeMillimetres`), the nearest guide within reach wins,
 * unless the pointer is five times nearer to the whole millimetre. So a hand catches a guide
 * from the whole of its reach, and a pointer exactly on a whole millimetre lands there. On
 * screen that last part only holds well away from guides: a real pointer is true to a pixel,
 * which is 0.14 to 0.43 mm. The spot just beside a guide needs the guides off.
 *
 * The arrow keys step whole millimetres and have no other way onto a guide, so for them
 * (`keepWholeMillimetres` false) the nearest guide within reach always wins.
 */
export function aimWithGuides(blank: Blank, cuts: Cut[], pointer: Point, reach: number, keepWholeMillimetres = false): Aim {
  const tracks = tracksFor(blank, cuts, pointer);
  const near = tracks
    .map((track) => ({ track, away: distanceToTrack(track, pointer) }))
    // Strictly nearer: a guide exactly half a millimetre away does not catch an arrow-key step from both sides.
    .filter((entry) => entry.away < reach)
    .sort((a, b) => a.away - b.away)
    .slice(0, 6);
  const whole = { x: Math.round(pointer.x) + 0, y: Math.round(pointer.y) + 0 };
  const crossed: Array<{ point: Point; away: number; tracks: Track[] }> = [];
  for (let i = 0; i < near.length; i++) {
    for (let j = i + 1; j < near.length; j++) {
      for (const point of crossings(near[i]!.track, near[j]!.track)) {
        const away = distance(point, pointer);
        if (away < reach * 1.6 && distanceToTrack(near[i]!.track, point) < 0.001 && distanceToTrack(near[j]!.track, point) < 0.001) crossed.push({ point, away, tracks: [near[i]!.track, near[j]!.track] });
      }
    }
  }
  crossed.sort((a, b) => a.away - b.away);
  if (!keepWholeMillimetres) {
    const best = crossed[0] ?? (near.length > 0 ? { point: heldTo(near[0]!.track, pointer), tracks: [near[0]!.track] } : null);
    if (!best) return { point: whole, guides: [] };
    return { point: { x: tidy(best.point.x), y: tidy(best.point.y) }, guides: best.tracks.map((track) => guideFor(track, blank)) };
  }
  const toWhole = distance(pointer, whole);
  let landing = whole;
  let nearest = Infinity;
  let held: Track | null = null;
  for (const { track } of near) {
    const onTrack = heldTo(track, pointer);
    const point = { x: tidy(onTrack.x), y: tidy(onTrack.y) };
    const away = distance(pointer, point);
    if (away < nearest && away < guideOverWholeMillimetre * toWhole) {
      landing = point;
      nearest = away;
      held = track;
    }
  }
  // Once a guide holds the aim, a crossing on that guide takes it: sliding along the bolt
  // circle, the aim clicks into the spot between two bolts.
  const crossing = held && crossed.find((candidate) => candidate.tracks.includes(held!) && candidate.away < reach && candidate.away < guideOverWholeMillimetre * toWhole);
  if (crossing) landing = { x: tidy(crossing.point.x), y: tidy(crossing.point.y) };
  // Every guide through the landing point shows, also when whole millimetres alone put the aim on it.
  const through = tracks.filter((track) => distanceToTrack(track, landing) < 0.001).slice(0, 2);
  return { point: landing, guides: through.map((track) => guideFor(track, blank)) };
}

export interface CopySettings {
  mirrorLeftRight: boolean;
  mirrorTopBottom: boolean;
  /** How many times the cut is made around the centre; 1 for once. */
  around: number;
}

/**
 * The cut with its mirror images and its copies around the centre, each made once. The cut
 * itself comes first: the outline's colour and a refusal are about it.
 */
export function withCopies(cut: Cut, centre: Point, settings: CopySettings): Cut[] {
  const leftRight = (c: Cut): Cut => (c.kind === 'slot' ? { ...c, x1: 2 * centre.x - c.x1, x2: 2 * centre.x - c.x2 } : { ...c, x: 2 * centre.x - c.x });
  const topBottom = (c: Cut): Cut => {
    if (c.kind === 'slot') return { ...c, y1: 2 * centre.y - c.y1, y2: 2 * centre.y - c.y2 };
    if (c.kind === 'triangle') return { ...c, y: 2 * centre.y - c.y, flipped: !c.flipped };
    return { ...c, y: 2 * centre.y - c.y };
  };
  const mirrored = [cut];
  if (settings.mirrorLeftRight) mirrored.push(leftRight(cut));
  if (settings.mirrorTopBottom) mirrored.push(...mirrored.map(topBottom));
  const all = settings.around > 1 ? mirrored.flatMap((c) => copiesAround(c, centre, settings.around)) : mirrored;
  const once: Cut[] = [];
  for (const copy of all) if (!once.some((made) => sameCut(made, copy))) once.push(copy);
  return once;
}

/** A cut can only be repeated where every turned copy is a cut the machines can make. */
export function canRepeat(cut: Cut, count: number): boolean {
  // Pockets lie square to the part; an isogrid triangle points up or down.
  if (cut.kind === 'pocket') return count === 2 || count === 4;
  if (cut.kind === 'triangle') return count === 2 || count === 3 || count === 6;
  return true;
}

/** The cut and its copies, `count` in all, spaced evenly around the centre. The cut itself comes first. */
export function copiesAround(cut: Cut, centre: Point, count: number): Cut[] {
  if (count < 2 || !canRepeat(cut, count)) return [cut];
  const copies: Cut[] = [cut];
  for (let index = 1; index < count; index++) {
    const angle = (index / count) * Math.PI * 2;
    const turned = (point: Point): Point => {
      const dx = point.x - centre.x;
      const dy = point.y - centre.y;
      return { x: tidy(centre.x + dx * Math.cos(angle) - dy * Math.sin(angle)), y: tidy(centre.y + dx * Math.sin(angle) + dy * Math.cos(angle)) };
    };
    if (cut.kind === 'slot') {
      const from = turned({ x: cut.x1, y: cut.y1 });
      const to = turned({ x: cut.x2, y: cut.y2 });
      copies.push({ ...cut, x1: from.x, y1: from.y, x2: to.x, y2: to.y });
    } else if (cut.kind === 'pocket') {
      const quarterTurns = (index * 4) / count;
      copies.push({ ...cut, ...turned(cut), ...(quarterTurns % 2 === 1 ? { width: cut.height, height: cut.width } : {}) });
    } else if (cut.kind === 'triangle') {
      const sixthTurns = (index * 6) / count;
      copies.push({ ...cut, ...turned(cut), flipped: sixthTurns % 2 === 1 ? !cut.flipped : cut.flipped });
    } else {
      copies.push({ ...cut, ...turned(cut) });
    }
  }
  return copies;
}
