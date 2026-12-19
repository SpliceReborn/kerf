import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishedPartScript, materials, problemsWith, productionStagePart, productionStageScripts, stationTimes, thinnestGap, type Cut } from './parts.ts';
import { blankWeight } from './orders.ts';
import { firstOrder } from './state.ts';
import { measurePart, runStages } from './sculta-node.test-helper.ts';

const order = firstOrder(0);
const density = materials.aluminium.density;

test('Sculta weighs the drilled blank as the order expects', async () => {
  const measured = await measurePart(finishedPartScript(order.blank, []));
  const grams = measured.volume * density;
  assert.ok(Math.abs(grams - blankWeight(order.blank)) < 0.3, `${grams} vs ${blankWeight(order.blank)}`);
  assert.equal(measured.components, 1);
});

test('the first order can be met with four 10 mm holes', async () => {
  const cuts: Cut[] = [-17, 0, 17].map((x) => ({ kind: 'hole', x, y: 0, diameter: 10 }));
  cuts.push({ kind: 'hole', x: 0, y: 14, diameter: 10 });
  const measured = await measurePart(finishedPartScript(order.blank, cuts));
  assert.ok(measured.volume * density < order.weightLimit, `weighs ${measured.volume * density}`);
  assert.ok((measured.thinnestWall ?? 0) >= order.minimumWall);
});

test('Sculta reports a thin wall where two holes nearly touch', async () => {
  const cuts: Cut[] = [
    { kind: 'hole', x: -6, y: 0, diameter: 10 },
    { kind: 'hole', x: 6, y: 0, diameter: 10 },
  ];
  const measured = await measurePart(finishedPartScript(order.blank, cuts));
  assert.ok(measured.thinnestWall !== null && measured.thinnestWall < 2.5, `wall ${measured.thinnestWall}`);
  const gap = thinnestGap(order.blank, cuts);
  assert.ok(gap && Math.abs(gap.distance - 2) < 0.2, `marker gap ${gap?.distance}`);
});

test('touching and overlapping cuts still cut cleanly', async () => {
  const cuts: Cut[] = [
    { kind: 'hole', x: -5, y: 0, diameter: 10 },
    { kind: 'hole', x: 5, y: 0, diameter: 10 },
    { kind: 'pocket', x: 0, y: 10, width: 20, height: 10 },
    { kind: 'pocket', x: 20, y: 10, width: 20, height: 10 },
    { kind: 'slot', x1: -20, y1: -12, x2: 20, y2: -12, width: 8 },
    { kind: 'triangle', x: -20, y: 10, side: 16, flipped: true },
  ];
  const measured = await measurePart(finishedPartScript(order.blank, cuts));
  assert.equal(measured.components, 1);
});

test('a cut over a bolt hole ring is refused before Sculta runs', () => {
  const problems = problemsWith(order.blank, [{ kind: 'hole', x: -30, y: -16, diameter: 6 }], order.minimumWall);
  assert.deepEqual(problems, [{ cutIndex: 0, reason: 'bolt-hole' }]);
  const outside = problemsWith(order.blank, [{ kind: 'hole', x: 200, y: 0, diameter: 6 }], order.minimumWall);
  assert.deepEqual(outside, [{ cutIndex: 0, reason: 'outside' }]);
});

test('each production stage removes more material, ending at the finished part', async () => {
  const cuts: Cut[] = [
    { kind: 'hole', x: 0, y: 0, diameter: 10 },
    { kind: 'pocket', x: 20, y: 0, width: 12, height: 20 },
  ];
  const scripts = productionStageScripts(order.blank, cuts);
  const volumes = await runStages(scripts, scripts.map((_, i) => productionStagePart(i)));
  for (let i = 1; i < volumes.length; i++) assert.ok(volumes[i]! < volumes[i - 1]! + 1e-6, `stage ${i}`);
  const finished = await measurePart(finishedPartScript(order.blank, cuts));
  assert.ok(Math.abs(volumes.at(-1)! - finished.volume) < 0.5);
});

test('more pockets take the mill longer; drilling stays with the drill', () => {
  const one = stationTimes(order.blank, [{ kind: 'pocket', x: 0, y: 0, width: 10, height: 10 }]);
  const two = stationTimes(order.blank, [
    { kind: 'pocket', x: 0, y: 0, width: 10, height: 10 },
    { kind: 'pocket', x: 20, y: 0, width: 10, height: 10 },
  ]);
  assert.ok(two.mill > one.mill);
  assert.equal(one.drill, two.drill);
});
