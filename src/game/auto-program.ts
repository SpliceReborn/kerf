// A plain programmer: fills the blank with a grid of drilled holes that keep every wall at the
// minimum. The order generator uses it to cap what an order asks for, and the tests use it to
// prove each order can be met with the tools on hand.
import { area, bounds, circle, containsPoint, distanceToOutline, enclosingCircle, gapBetween, overlaps } from './shapes.ts';
import { boltRing, cutOutline, type Blank, type Cut } from './parts.ts';

export function gridOfHoles(blank: Blank, minimumWall: number, diameter: number, spare = 0.6): Cut[] {
  const box = bounds(blank.outline);
  const pitch = diameter + minimumWall + spare;
  const cuts: Cut[] = [];
  const rings = blank.boltHoles.map((hole) => circle({ x: hole.x, y: hole.y }, hole.diameter / 2 + boltRing(minimumWall) + spare));
  for (let y = box.minY + pitch / 2; y < box.maxY; y += pitch) {
    for (let x = box.minX + pitch / 2; x < box.maxX; x += pitch) {
      // On whole millimetres, where the bench places every cut: half millimetres would be moved
      // by the bench, by up to 0.7 mm towards a slanted edge, which is more than the spare.
      const cut: Cut = { kind: 'hole', x: Math.round(x), y: Math.round(y), diameter };
      const outline = cutOutline(cut);
      // The point-by-point checks run only near the edge; further in, the hole's enclosing
      // circle settles them.
      const { centre, radius } = enclosingCircle(outline);
      const toEdge = distanceToOutline(centre, blank.outline);
      const inside = (toEdge > radius && containsPoint(blank.outline, centre)) || outline.every((p) => containsPoint(blank.outline, p));
      if (!inside) continue;
      if (toEdge - radius < minimumWall + spare && gapBetween(outline, blank.outline).distance < minimumWall + spare) continue;
      if (rings.some((ring) => overlaps(outline, ring))) continue;
      cuts.push(cut);
    }
  }
  return cuts;
}

/** Grams a grid of holes of this size takes off the blank (the holes never overlap). */
export function gridRemoval(blank: Blank, minimumWall: number, diameter: number, density: number): number {
  const holes = gridOfHoles(blank, minimumWall, diameter);
  return holes.length * area(circle({ x: 0, y: 0 }, diameter / 2)) * blank.thickness * density;
}
