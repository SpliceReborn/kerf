import { test } from 'node:test';
import assert from 'node:assert/strict';
import { area, circle, containsPoint, gapBetween, overlaps, roundedRectangle, roundedTriangle, signedArea, slot } from './shapes.ts';

test('a rounded rectangle loses only its corners', () => {
  const shape = roundedRectangle({ x: 0, y: 0 }, 40, 20, 3);
  const expected = 40 * 20 - (4 - Math.PI) * 9;
  assert.ok(Math.abs(area(shape) - expected) < 1.5, `area ${area(shape)} vs ${expected}`);
});

test('every shape winds counter-clockwise, as Sculta expects', () => {
  for (const shape of [
    circle({ x: 0, y: 0 }, 5),
    roundedRectangle({ x: 0, y: 0 }, 10, 8, 2),
    slot({ x: 0, y: 0 }, { x: 20, y: 5 }, 8),
    roundedTriangle({ x: 0, y: 0 }, 20, 3, false),
    roundedTriangle({ x: 0, y: 0 }, 20, 3, true),
  ]) {
    assert.ok(signedArea(shape) > 0);
  }
});

test('the gap between two holes is the distance between their edges', () => {
  const gap = gapBetween(circle({ x: 0, y: 0 }, 5, 64), circle({ x: 14, y: 0 }, 5, 64));
  assert.ok(Math.abs(gap.distance - 4) < 0.05, `gap ${gap.distance}`);
});

test('shapes that touch or nest count as overlapping', () => {
  assert.ok(overlaps(circle({ x: 0, y: 0 }, 5), circle({ x: 8, y: 0 }, 5)));
  assert.ok(overlaps(circle({ x: 0, y: 0 }, 10), circle({ x: 1, y: 0 }, 2)));
  assert.ok(!overlaps(circle({ x: 0, y: 0 }, 5), circle({ x: 20, y: 0 }, 5)));
  assert.ok(containsPoint(roundedRectangle({ x: 0, y: 0 }, 10, 10, 1), { x: 4, y: 4 }));
});
