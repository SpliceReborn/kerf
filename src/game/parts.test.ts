import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutKey, cutOutline, finishedPartScript, machiningOrder, materials, problemsWith, productionStagePart, productionStageScripts, stationTimes, thinnestGap, wallCheck, type Cut } from './parts.ts';
import { containsPoint, gapBetween, overlaps } from './shapes.ts';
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

const hole = (x: number, y: number, diameter = 10): Cut => ({ kind: 'hole', x, y, diameter });
const measureWithWalls = (cuts: Cut[]) => measurePart(finishedPartScript(order.blank, cuts), wallCheck(order.blank, cuts));

test('Sculta reports a thin wall where two holes nearly touch', async () => {
  const cuts = [hole(-6, 0), hole(6, 0)];
  const measured = await measureWithWalls(cuts);
  assert.ok(measured.thinnestWall !== null && Math.abs(measured.thinnestWall - 2) < 0.05, `wall ${measured.thinnestWall}`);
  const gap = thinnestGap(order.blank, cuts);
  assert.ok(gap && Math.abs(gap.distance - 2) < 0.2, `marker gap ${gap?.distance}`);
});

// Sculta's wall analysis samples the surface: with this third hole it reports 5.0 mm for the
// same 2 mm wall. The exact distance between the two holes is what catches it.
test('a thin wall the sampled analysis misses is still measured', async () => {
  const cuts = [hole(-6, 0), hole(6, 0), hole(0, 14)];
  const sampledOnly = await measurePart(finishedPartScript(order.blank, cuts));
  assert.ok((sampledOnly.thinnestWall ?? 0) > 4, `the sampled analysis now sees it: ${sampledOnly.thinnestWall}`);
  const measured = await measureWithWalls(cuts);
  assert.ok(measured.thinnestWall !== null && Math.abs(measured.thinnestWall - 2) < 0.05, `wall ${measured.thinnestWall}`);
});

test('drilling out a thin wall removes it: holes that overlap are one opening', async () => {
  const measured = await measureWithWalls([hole(-6, 0), hole(6, 0), hole(0, 0)]);
  assert.ok((measured.thinnestWall ?? 0) >= order.minimumWall, `wall ${measured.thinnestWall}`);
});

test('the wall between a hole and the edge of the blank is measured', async () => {
  // The plate's edge is at x = 42: a 10 mm hole at x = 35 leaves 2 mm.
  const measured = await measureWithWalls([hole(35, 0)]);
  assert.ok(measured.thinnestWall !== null && Math.abs(measured.thinnestWall - 2) < 0.05, `wall ${measured.thinnestWall}`);
  // A hole through the edge leaves no wall there to measure.
  const through = await measureWithWalls([hole(40, 0)]);
  assert.ok((through.thinnestWall ?? 0) >= order.minimumWall, `wall ${through.thinnestWall}`);
});

// Asked of the list itself, not the final figure: the sampled analysis can find a wall by luck.
test('walls between cuts that each run through the edge are still sent to Sculta', () => {
  // Two notches in the top edge (y = 27), 2 mm apart: solids 1 to 4 are the bolt holes.
  const notches = wallCheck(order.blank, [hole(-6, 25), hole(6, 25)]);
  assert.ok(notches.pairs.length > 0 && notches.solids.length >= 2, 'the pair of notches is listed');
  assert.ok(notches.solids.some((solid) => solid.includes('(-6, 25,')) && notches.solids.some((solid) => solid.includes('(6, 25,')));
  // A chain of holes from the top edge and one from the bottom, with a 4 mm bridge between
  // (0, 0) and (0, 14).
  const chains = wallCheck(order.blank, [hole(0, 0), hole(0, -8), hole(0, -16), hole(0, -24), hole(0, 14), hole(0, 20), hole(0, 26)]);
  const bridge = chains.pairs.some(([a, b]) => {
    const pair = [chains.solids[a]!, chains.solids[b]!];
    return pair.some((solid) => solid.includes('at=(0, 0,')) && pair.some((solid) => solid.includes('at=(0, 14,'));
  });
  assert.ok(bridge, `the bridge is listed: ${JSON.stringify(chains)}`);
});

// Two pockets with a 2 mm wall along their whole facing sides. A hole through that wall takes
// away only a stretch of it: the rest still stands, and must still be sent to Sculta.
test('a hole through part of a long thin wall does not hide the rest of it', async () => {
  const pockets: Cut[] = [
    { kind: 'pocket', x: -11, y: 0, width: 20, height: 20 },
    { kind: 'pocket', x: 11, y: 0, width: 20, height: 20 },
  ];
  for (const y of [-7, -3, 0, 3, 7]) {
    const cuts = [...pockets, hole(0, y, 6)];
    const check = wallCheck(order.blank, cuts);
    const listed = check.pairs.some(([a, b]) => check.solids[a]!.startsWith('extrude2d') && check.solids[b]!.startsWith('extrude2d'));
    assert.ok(listed, `with the hole at y = ${y} the pair of pockets is still listed`);
    const measured = await measureWithWalls(cuts);
    assert.ok(measured.thinnestWall !== null && measured.thinnestWall < 2.05, `hole at y = ${y}: wall ${measured.thinnestWall}`);
  }
});

test('choosing the walls to measure stays quick with thirty cuts', () => {
  // A dense field of 6 mm holes with walls near the minimum: the costly case for the search.
  const cuts: Cut[] = [];
  for (let row = 0; row < 5; row++) for (let column = 0; column < 6; column++) cuts.push(hole(-24 + column * 9, -12 + row * 6.5, 6));
  wallCheck(order.blank, cuts);
  const started = performance.now();
  for (let run = 0; run < 20; run++) wallCheck(order.blank, cuts);
  const milliseconds = (performance.now() - started) / 20;
  console.log(`    choosing the walls for ${cuts.length} cuts: ${milliseconds.toFixed(1)} ms`);
  assert.ok(milliseconds < 15, `took ${milliseconds.toFixed(1)} ms`);
});

test('two notches in one edge leave the wall between them', async () => {
  const measured = await measureWithWalls([hole(-6, 25), hole(6, 25)]);
  assert.ok(measured.thinnestWall !== null && Math.abs(measured.thinnestWall - 2) < 0.05, `wall ${measured.thinnestWall}`);
});

test('the four holes of the first order leave a 4 mm wall', async () => {
  const measured = await measureWithWalls([hole(-17, 0), hole(0, 0), hole(17, 0), hole(0, 14)]);
  assert.ok(measured.thinnestWall !== null && Math.abs(measured.thinnestWall - 4) < 0.05, `wall ${measured.thinnestWall}`);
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

// thinnestGap skips pairs that are clearly apart; this compares it with measuring every pair.
test('the thinnest gap is the same as when every pair of cuts is measured', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let design = 0; design < 40; design++) {
    const cuts: Cut[] = [];
    for (let i = 0; i < 4 + design % 12; i++) {
      const x = (random() - 0.5) * 70;
      const y = (random() - 0.5) * 40;
      const kind = Math.floor(random() * 4);
      if (kind === 0) cuts.push({ kind: 'hole', x, y, diameter: [6, 10, 16][Math.floor(random() * 3)]! });
      else if (kind === 1) cuts.push({ kind: 'pocket', x, y, width: 8 + Math.round(random() * 12), height: 8 + Math.round(random() * 8) });
      else if (kind === 2) cuts.push({ kind: 'slot', x1: x, y1: y, x2: x + 10, y2: y + 4, width: 8 });
      else cuts.push({ kind: 'triangle', x, y, side: 20, flipped: random() < 0.5 });
    }
    const outlines = machiningOrder(order.blank, cuts).map(cutOutline);
    let expected: number | null = null;
    const consider = (distance: number) => {
      if (distance > 1e-6 && (expected === null || distance < expected)) expected = distance;
    };
    outlines.forEach((outline, i) => {
      if (outline.every((p) => containsPoint(order.blank.outline, p))) consider(gapBetween(outline, order.blank.outline).distance);
      for (let j = i + 1; j < outlines.length; j++) if (!overlaps(outline, outlines[j]!)) consider(gapBetween(outline, outlines[j]!).distance);
    });
    assert.equal(thinnestGap(order.blank, cuts)?.distance ?? null, expected, `design ${design}`);
  }
});

test('a slot drawn from either end is the same cut, so its mirror image is not placed twice', () => {
  const slot: Cut = { kind: 'slot', x1: -12, y1: 4, x2: 12, y2: 4, width: 8 };
  const mirrored: Cut = { kind: 'slot', x1: 12, y1: 4, x2: -12, y2: 4, width: 8 };
  assert.equal(cutKey(slot), cutKey(mirrored));
  assert.notEqual(cutKey(slot), cutKey({ ...slot, y1: 6, y2: 6 }));
  assert.equal(cutKey({ kind: 'hole', x: 3, y: 4, diameter: 10 }), cutKey({ kind: 'hole', x: 3.04, y: 4, diameter: 10 }));
});
