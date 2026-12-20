import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateOrder, type OrderContext } from './orders.ts';
import { finishedPartScript, materials, problemsWith, wallCheck } from './parts.ts';
import { gridOfHoles } from './auto-program.ts';
import { measurePart } from './sculta-node.test-helper.ts';
import { circle, containsPoint, gapBetween } from './shapes.ts';

const context = (level: number): OrderContext => ({ level, materials: ['aluminium', 'steel', 'brass', 'titanium'], now: 0, payBonus: 0 });

test('the same seed gives the same order', () => {
  assert.deepEqual(generateOrder(42, context(3)), generateOrder(42, context(3)));
});

test('bolt holes sit inside the blank with a full wall around them', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const order = generateOrder(seed, context(1 + (seed % 7)));
    for (const hole of order.blank.boltHoles) {
      const ring = circle({ x: hole.x, y: hole.y }, hole.diameter / 2);
      assert.ok(ring.every((p) => containsPoint(order.blank.outline, p)), `seed ${seed}`);
      assert.ok(gapBetween(ring, order.blank.outline).distance >= order.minimumWall, `seed ${seed} ring`);
    }
    assert.ok(order.blank.thickness >= order.minimumWall + 1);
  }
});

// The promise behind every order: the drills every shop owns (6 and 10 mm) can meet it, at any
// level and in any metal. The untouched blank must also meet the order's own minimum wall.
test('every order, at every level and in every metal, can be met with a grid of 6 or 10 mm holes', async () => {
  for (let level = 1; level <= 7; level++) {
    for (let seed = 1; seed <= 20; seed++) {
      const order = generateOrder(seed * 7919 + level * 104729, context(level));
      const label = `level ${level} seed ${seed} ${order.shape} ${order.blank.material}`;
      const blank = await measurePart(finishedPartScript(order.blank, []), wallCheck(order.blank, []));
      assert.ok((blank.thinnestWall ?? 0) >= order.minimumWall - 0.05, `${label}: blank wall ${blank.thinnestWall}`);
      const tens = gridOfHoles(order.blank, order.minimumWall, 10);
      const sixes = gridOfHoles(order.blank, order.minimumWall, 6);
      const cuts = tens.length * 100 >= sixes.length * 36 ? tens : sixes;
      assert.deepEqual(problemsWith(order.blank, cuts, order.minimumWall), [], label);
      const measured = await measurePart(finishedPartScript(order.blank, cuts), wallCheck(order.blank, cuts));
      const grams = measured.volume * materials[order.blank.material].density;
      assert.ok(grams <= order.weightLimit, `${label}: ${grams.toFixed(1)} g over ${order.weightLimit} g`);
      assert.ok((measured.thinnestWall ?? 0) >= order.minimumWall - 0.05, `${label}: wall ${measured.thinnestWall}`);
      assert.equal(measured.components, 1, label);
    }
  }
});
