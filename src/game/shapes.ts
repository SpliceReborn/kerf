// Flat shapes in millimetres, as closed polygons (counter-clockwise, first point not repeated).
// Every cut and every blank outline is one of these, so the bench can draw, hit-test and check
// a shape exactly as Sculta will cut it.

export interface Point {
  x: number;
  y: number;
}

export type Polygon = Point[];

const arcSegmentsPerQuarter = 6;

/** Points along a circular arc, both ends included, counter-clockwise when `toAngle` is the larger. */
export function arc(center: Point, radius: number, fromAngle: number, toAngle: number, segments: number): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const angle = fromAngle + ((toAngle - fromAngle) * i) / segments;
    points.push({ x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) });
  }
  return points;
}

export function circle(center: Point, radius: number, segments = 32): Polygon {
  return arc(center, radius, 0, Math.PI * 2, segments).slice(0, segments);
}

/** Rectangle centred on `center`, with its corners rounded to `radius`. */
export function roundedRectangle(center: Point, width: number, height: number, radius: number): Polygon {
  const r = Math.max(0.01, Math.min(radius, width / 2 - 0.01, height / 2 - 0.01));
  const halfW = width / 2 - r;
  const halfH = height / 2 - r;
  const quarter = Math.PI / 2;
  return [
    ...arc({ x: center.x + halfW, y: center.y - halfH }, r, -quarter, 0, arcSegmentsPerQuarter),
    ...arc({ x: center.x + halfW, y: center.y + halfH }, r, 0, quarter, arcSegmentsPerQuarter),
    ...arc({ x: center.x - halfW, y: center.y + halfH }, r, quarter, 2 * quarter, arcSegmentsPerQuarter),
    ...arc({ x: center.x - halfW, y: center.y - halfH }, r, 2 * quarter, 3 * quarter, arcSegmentsPerQuarter),
  ];
}

/** A slot: two half circles joined by straight sides, from `start` to `end`. */
export function slot(start: Point, end: Point, width: number): Polygon {
  const radius = width / 2;
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const half = Math.PI / 2;
  return [
    ...arc(end, radius, angle - half, angle + half, arcSegmentsPerQuarter * 2),
    ...arc(start, radius, angle + half, angle + 3 * half, arcSegmentsPerQuarter * 2),
  ];
}

/** Equilateral triangle with rounded corners, pointing up (or down when `flipped`). */
export function roundedTriangle(center: Point, side: number, radius: number, flipped: boolean): Polygon {
  const circumradius = side / Math.sqrt(3);
  // Pull the corner centres inwards so the rounded outline keeps roughly the stated size.
  const inner = Math.max(radius, circumradius - radius * 2);
  const points: Point[] = [];
  for (let k = 0; k < 3; k++) {
    // Corners counter-clockwise; at each corner the outline turns through 120 degrees.
    const cornerAngle = (flipped ? -Math.PI / 2 : Math.PI / 2) + (k * 2 * Math.PI) / 3;
    const corner = { x: center.x + inner * Math.cos(cornerAngle), y: center.y + inner * Math.sin(cornerAngle) };
    points.push(...arc(corner, radius, cornerAngle - Math.PI / 3, cornerAngle + Math.PI / 3, arcSegmentsPerQuarter));
  }
  return points;
}

export function signedArea(polygon: Polygon): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function area(polygon: Polygon): number {
  return Math.abs(signedArea(polygon));
}

export function ensureCounterClockwise(polygon: Polygon): Polygon {
  return signedArea(polygon) < 0 ? [...polygon].reverse() : polygon;
}

export function containsPoint(polygon: Polygon, point: Point): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function closestPointOnSegment(point: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export interface Gap {
  distance: number;
  from: Point;
  to: Point;
}

/** Shortest gap between the outlines of two polygons, with the two closest points. */
export function gapBetween(first: Polygon, second: Polygon): Gap {
  let best: Gap = { distance: Infinity, from: first[0]!, to: second[0]! };
  const consider = (points: Polygon, edges: Polygon, swap: boolean) => {
    for (const point of points) {
      for (let i = 0; i < edges.length; i++) {
        const closest = closestPointOnSegment(point, edges[i]!, edges[(i + 1) % edges.length]!);
        const d = distance(point, closest);
        if (d < best.distance) best = swap ? { distance: d, from: closest, to: point } : { distance: d, from: point, to: closest };
      }
    }
  };
  consider(first, second, false);
  consider(second, first, true);
  return best;
}

/** The outline with points added so that none are further apart than `spacing`. */
function withPointsEvery(polygon: Polygon, spacing: number): Polygon {
  const points: Polygon = [];
  polygon.forEach((start, index) => {
    const end = polygon[(index + 1) % polygon.length]!;
    const steps = Math.max(1, Math.ceil(distance(start, end) / spacing));
    for (let step = 0; step < steps; step++) points.push({ x: start.x + ((end.x - start.x) * step) / steps, y: start.y + ((end.y - start.y) * step) / steps });
  });
  return points;
}

/**
 * Every place where two outlines come nearly as close as at their closest: all the gaps within
 * `slack` of the shortest, sampled every 2 mm along both outlines. Two long sides facing each
 * other give a gap for each stretch of the wall between them, not only one.
 */
export function gapsNearShortest(first: Polygon, second: Polygon, slack: number): Gap[] {
  const gaps: Gap[] = [];
  const collect = (points: Polygon, edges: Polygon, swap: boolean) => {
    for (const point of withPointsEvery(points, 2)) {
      let nearest: Gap | null = null;
      for (let i = 0; i < edges.length; i++) {
        const closest = closestPointOnSegment(point, edges[i]!, edges[(i + 1) % edges.length]!);
        const d = distance(point, closest);
        if (!nearest || d < nearest.distance) nearest = swap ? { distance: d, from: closest, to: point } : { distance: d, from: point, to: closest };
      }
      if (nearest) gaps.push(nearest);
    }
  };
  collect(first, second, false);
  collect(second, first, true);
  const shortest = Math.min(...gaps.map((gap) => gap.distance));
  return gaps.filter((gap) => gap.distance <= shortest + slack);
}

/** Shortest distance from a point to a polygon's outline, whether the point is inside or not. */
export function distanceToOutline(point: Point, polygon: Polygon): number {
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    best = Math.min(best, distance(point, closestPointOnSegment(point, polygon[i]!, polygon[(i + 1) % polygon.length]!)));
  }
  return best;
}

/**
 * A circle holding every point of a polygon. Two shapes are at least as far apart as their
 * circles, so the point-by-point checks below can skip pairs that are clearly apart.
 */
export function enclosingCircle(polygon: Polygon): { centre: Point; radius: number } {
  const box = bounds(polygon);
  const centre = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  let radius = 0;
  for (const point of polygon) radius = Math.max(radius, distance(point, centre));
  return { centre, radius };
}

/** True when the outlines cross or one shape lies inside the other. */
export function overlaps(first: Polygon, second: Polygon): boolean {
  const a = enclosingCircle(first);
  const b = enclosingCircle(second);
  if (distance(a.centre, b.centre) > a.radius + b.radius + 1e-6) return false;
  if (containsPoint(second, first[0]!) || containsPoint(first, second[0]!)) return true;
  return gapBetween(first, second).distance < 1e-6 || edgesCross(first, second);
}

function edgesCross(first: Polygon, second: Polygon): boolean {
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  for (let i = 0; i < first.length; i++) {
    const a = first[i]!;
    const b = first[(i + 1) % first.length]!;
    for (let j = 0; j < second.length; j++) {
      const c = second[j]!;
      const d = second[(j + 1) % second.length]!;
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return true;
    }
  }
  return false;
}

export function centroid(polygon: Polygon): Point {
  const sum = polygon.reduce((total, point) => ({ x: total.x + point.x, y: total.y + point.y }), { x: 0, y: 0 });
  return { x: sum.x / polygon.length, y: sum.y / polygon.length };
}

export function bounds(polygon: Polygon): { minX: number; minY: number; maxX: number; maxY: number } {
  return {
    minX: Math.min(...polygon.map((p) => p.x)),
    minY: Math.min(...polygon.map((p) => p.y)),
    maxX: Math.max(...polygon.map((p) => p.x)),
    maxY: Math.max(...polygon.map((p) => p.y)),
  };
}
