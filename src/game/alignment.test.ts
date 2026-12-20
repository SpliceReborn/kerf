// Guide lines and copies around the centre: where the aim lands, and that Sculta cuts the result.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSculta } from 'sculta-3d';
import { aimWithGuides, boltCircleOf, canRepeat, centreOf, copiesAround, cutMovedTo, withCopies } from './alignment.ts';
import { generateOrder, seededRandom, type Order, type ShapeName } from './orders.ts';
import { cutKey, finishedPartScript, materials, problemsWith, sameCut, productionStagePart, productionStageScripts, wallCheck, type Blank, type Cut } from './parts.ts';
import { firstOrder } from './state.ts';
import { bounds, circle, containsPoint } from './shapes.ts';
import { measurePart } from '../sculta/measure.ts';

const plate = firstOrder(0).blank;

/** A flange as the orders make them: a bore, and six bolts on a 36 mm circle starting at 30 degrees. */
const flange: Blank = {
  outline: circle({ x: 0, y: 0 }, 44, 64),
  thickness: 6,
  material: 'aluminium',
  boltHoles: [
    { x: 0, y: 0, diameter: 18 },
    ...[0, 1, 2, 3, 4, 5].map((index) => {
      const angle = (index / 6) * Math.PI * 2 + Math.PI / 6;
      return { x: Math.round(36 * Math.cos(angle) * 100) / 100, y: Math.round(36 * Math.sin(angle) * 100) / 100, diameter: 6 };
    }),
  ],
};

const pointerReach = 0.8;

test('on the plate the aim is caught by the line through two bolt holes and by the centre lines', () => {
  // The bolts sit 19 mm above centre: the grid alone would give 18.
  const level = aimWithGuides(plate, [], { x: -17.4, y: 18.4 }, pointerReach, true);
  assert.deepEqual(level.point, { x: -17, y: 19 });
  assert.equal(level.guides.length, 1);
  const upright = aimWithGuides(plate, [], { x: 0.4, y: 9.3 }, pointerReach, true);
  assert.deepEqual(upright.point, { x: 0, y: 9 });
  assert.equal(upright.guides.length, 1);
  const centre = aimWithGuides(plate, [], { x: 0.3, y: -0.5 }, pointerReach, true);
  assert.deepEqual(centre.point, { x: 0, y: 0 });
  assert.equal(centre.guides.length, 2);
});

test('away from every guide the aim is the nearest whole millimetre, as before', () => {
  const aim = aimWithGuides(plate, [], { x: 5.3, y: 7.4 }, pointerReach, true);
  assert.deepEqual(aim, { point: { x: 5, y: 7 }, guides: [] });
  // The points the plan drills on the first order stay where they were.
  for (const [x, y] of [[-17, 0], [0, 0], [17, 0], [0, 14], [-17, 14]] as const) {
    assert.deepEqual(aimWithGuides(plate, [], { x: x + 0.0001, y: y - 0.0001 }, pointerReach, true).point, { x, y });
  }
});

test('a cut already made is something to line up with', () => {
  const cuts: Cut[] = [{ kind: 'hole', x: -17, y: 5, diameter: 10 }];
  const aim = aimWithGuides(plate, cuts, { x: 16.2, y: 5.6 }, pointerReach, true);
  assert.deepEqual(aim.point, { x: 16, y: 5 });
  assert.equal(aim.guides.length, 1);
});

test('only evenly spaced bolts on one circle count as a bolt circle', () => {
  assert.equal(boltCircleOf(plate), null);
  const ring = boltCircleOf(flange)!;
  assert.ok(Math.abs(ring.radius - 36) < 0.01);
  assert.equal(ring.angles.length, 6);
});

test('on a flange the aim is caught halfway between two bolts, on the bolt circle', () => {
  const aim = aimWithGuides(flange, [], { x: 18.3, y: 30.9 }, pointerReach, true);
  // 60 degrees, 36 mm out: between the bolts at 30 and 90 degrees.
  assert.ok(Math.abs(aim.point.x - 18) < 0.002 && Math.abs(aim.point.y - 31.177) < 0.002, JSON.stringify(aim.point));
  assert.deepEqual(aim.guides.map((guide) => guide.kind).sort(), ['circle', 'line']);
  // Along the same ray but off the circle: held to the ray, a whole number of millimetres out.
  const onRay = aimWithGuides(flange, [], { x: 10.1, y: 17.3 }, pointerReach, true);
  assert.ok(Math.abs(Math.hypot(onRay.point.x, onRay.point.y) - 20) < 0.002, JSON.stringify(onRay.point));
});

test('the keyboard, a millimetre a step, is caught only when it stands next to a guide', () => {
  const reach = 0.5;
  assert.deepEqual(aimWithGuides(plate, [], { x: -17, y: 18 }, reach).point, { x: -17, y: 18 });
  assert.deepEqual(aimWithGuides(plate, [], { x: -17, y: 19 }, reach).guides.length, 1);
  // The bolt circle crosses 36 mm out on the centre line: one step short of it is not caught.
  assert.deepEqual(aimWithGuides(flange, [], { x: 36, y: 0 }, reach).guides.length, 2);
  assert.deepEqual(aimWithGuides(flange, [], { x: 35, y: 0 }, reach).point, { x: 35, y: 0 });
  // A guide on a half millimetre is exactly half a step from both neighbours: it catches neither,
  // so no arrow press is swallowed.
  const odd: Blank = { ...plate, boltHoles: [{ x: -33.5, y: 0, diameter: 6 }, { x: 33.5, y: 0, diameter: 6 }] };
  assert.equal(aimWithGuides(odd, [], { x: -34, y: 8 }, reach).point.x, -34);
  assert.equal(aimWithGuides(odd, [], { x: -33, y: 8 }, reach).point.x, -33);
});

test('under a pointer a guide never takes a whole-millimetre spot away', () => {
  // The proof that every order can be met is made of clicks on whole millimetres. With a guide
  // pulling 0.8 mm, 17 of 140 orders could not be met by a careful player (20 Dec 2026).
  const scattered: Cut[] = [[-17, 0], [5, 21], [-12.4, 17.2], [26, -8.5]].map(([x, y]) => ({ kind: 'hole', x: x!, y: y!, diameter: 6 }));
  for (const blank of [plate, flange, ...ordersOfEveryShape().map((order) => order.blank)]) {
    const box = bounds(blank.outline);
    for (let x = Math.ceil(box.minX); x <= box.maxX; x++) {
      for (let y = Math.ceil(box.minY); y <= box.maxY; y++) {
        for (const cuts of [[], scattered]) {
          assert.deepEqual(aimWithGuides(blank, cuts, { x, y }, pointerReach, true).point, { x, y });
          // A finger's wider reach changes nothing about that.
          assert.deepEqual(aimWithGuides(blank, cuts, { x, y }, 1.6, true).point, { x, y });
        }
      }
    }
  }
  // Five times nearer to the whole millimetre than to the guide: the whole millimetre has it.
  assert.deepEqual(aimWithGuides(flange, [], { x: 10.01, y: 17.03 }, pointerReach, true), { point: { x: 10, y: 17 }, guides: [] });
  // Otherwise the guide: here the line from the centre at 60 degrees, 20 mm out.
  assert.equal(aimWithGuides(flange, [], { x: 10.2, y: 17.1 }, pointerReach, true).guides.length, 1);
  // A whole millimetre that lies on a guide shows the guide.
  assert.equal(aimWithGuides(plate, [], { x: -17.2, y: 19.1 }, pointerReach, true).guides.length, 1);
});

test('a hand can catch a guide that is not on whole millimetres, and stay on it', () => {
  // The rule before this one let a guide win only where it was nearer than the whole
  // millimetre: a band half a millimetre wide, 2 pixels on a laptop and 1 on a phone.
  let steps = 0;
  let onCircle = 0;
  let betweenBolts = 0;
  // Walking around the bolt circle a fifth of a millimetre outside it, a tenth at a time.
  for (let along = 0; along < 36.2 * Math.PI * 2; along += 0.1) {
    const angle = along / 36.2;
    const aim = aimWithGuides(flange, [], { x: 36.2 * Math.cos(angle), y: 36.2 * Math.sin(angle) }, pointerReach, true);
    steps += 1;
    if (Math.abs(Math.hypot(aim.point.x, aim.point.y) - 36) < 0.02) onCircle += 1;
    if (aim.guides.length === 2) betweenBolts += 1;
  }
  assert.ok(onCircle / steps > 0.97, `on the circle for ${((onCircle / steps) * 100).toFixed(1)}% of the walk`);
  // Twelve crossings (a bolt, then halfway to the next), each taken from 0.8 mm either side.
  assert.ok(betweenBolts / steps > 0.07, `at a crossing for ${((betweenBolts / steps) * 100).toFixed(1)}% of the walk`);
  // Across the circle: from 0.6 mm on either side the circle has the aim at nine spots in ten
  // (the tenth is a whole millimetre the pointer is nearly on).
  for (const radius of [35.4, 36.6]) {
    let caught = 0;
    for (let degrees = 0; degrees < 360; degrees++) {
      const angle = (degrees * Math.PI) / 180;
      const aim = aimWithGuides(flange, [], { x: radius * Math.cos(angle), y: radius * Math.sin(angle) }, pointerReach, true);
      if (Math.abs(Math.hypot(aim.point.x, aim.point.y) - 36) < 0.02) caught += 1;
    }
    assert.ok(caught / 360 > 0.9, `from ${radius} mm out: ${caught} of 360`);
  }
});

test('a round part gives no across-and-up guides through its bolts, and none close to its centre', () => {
  // The bolt at 30 degrees sits at 31.18 across: nothing holds an aim to that line.
  assert.deepEqual(aimWithGuides(flange, [], { x: 31.3, y: 5.2 }, pointerReach, true), { point: { x: 31, y: 5 }, guides: [] });
  // 5 mm from the centre the twelve lines lie closer together than the reach.
  assert.deepEqual(aimWithGuides(flange, [], { x: 3.2, y: 3.9 }, pointerReach, true), { point: { x: 3, y: 4 }, guides: [] });
});

/** The share of pointer positions over the part, a quarter of a millimetre apart, that a guide catches. */
function shareCaught(blank: Blank, cuts: Cut[]): number {
  const box = bounds(blank.outline);
  let total = 0;
  let caught = 0;
  for (let x = box.minX; x <= box.maxX; x += 0.25) {
    for (let y = box.minY; y <= box.maxY; y += 0.25) {
      if (!containsPoint(blank.outline, { x, y })) continue;
      total += 1;
      if (aimWithGuides(blank, cuts, { x, y }, pointerReach, true).guides.length > 0) caught += 1;
    }
  }
  return caught / total;
}

test('a part full of holes still leaves most of its face free of guides', () => {
  // Darren's flange of 20 Dec 2026 had a dozen holes. With every cut a source of guides, 73%
  // of a round part and 54% of a plate caught the aim; only the nearest few cuts count now.
  const scattered: Cut[] = [[-17, 0], [0, 0], [17, 0], [0, 14], [-9, -12], [11, -13], [22, 9], [-24, 6], [5, 21], [-12, 17], [26, -8], [-27, -9]].map(([x, y]) => ({ kind: 'hole', x: x!, y: y!, diameter: 6 }));
  const rings = [...copiesAround({ kind: 'hole', x: 20, y: 0, diameter: 10 }, { x: 0, y: 0 }, 6), ...copiesAround({ kind: 'hole', x: 18, y: 31.177, diameter: 6 }, { x: 0, y: 0 }, 6)];
  assert.ok(shareCaught(plate, []) < 0.2);
  assert.ok(shareCaught(plate, scattered) < 0.4);
  assert.ok(shareCaught(flange, []) < 0.2 && shareCaught(flange, []) > 0.1);
  assert.ok(shareCaught(plate, []) > 0.08);
  assert.ok(shareCaught(flange, rings) < 0.25);
  assert.ok(shareCaught(flange, scattered) < 0.35);
});

test('copies around the centre are evenly spaced, and a cut at the centre is made once', () => {
  const hole: Cut = { kind: 'hole', x: 20, y: 0, diameter: 10 };
  const copies = copiesAround(hole, { x: 0, y: 0 }, 6);
  assert.equal(copies.length, 6);
  assert.equal(new Set(copies.map(cutKey)).size, 6);
  for (const copy of copies) assert.ok(copy.kind === 'hole' && Math.abs(Math.hypot(copy.x, copy.y) - 20) < 0.002);
  assert.deepEqual(copies[3], { kind: 'hole', x: -20, y: 0, diameter: 10 });
  const atCentre = copiesAround({ kind: 'hole', x: 0, y: 0, diameter: 10 }, { x: 0, y: 0 }, 6);
  assert.equal(new Set(atCentre.map(cutKey)).size, 1);
});

test('pockets and triangles repeat only where the turned copy is a cut the mill can make', () => {
  const pocket: Cut = { kind: 'pocket', x: 20, y: 0, width: 14, height: 10 };
  assert.equal(canRepeat(pocket, 3), false);
  assert.deepEqual(copiesAround(pocket, { x: 0, y: 0 }, 3), [pocket]);
  assert.deepEqual(copiesAround(pocket, { x: 0, y: 0 }, 4)[1], { kind: 'pocket', x: 0, y: 20, width: 10, height: 14 });
  const triangle: Cut = { kind: 'triangle', x: 0, y: 20, side: 20, flipped: false };
  assert.equal(canRepeat(triangle, 4), false);
  assert.deepEqual(copiesAround(triangle, { x: 0, y: 0 }, 6).map((copy) => copy.kind === 'triangle' && copy.flipped), [false, true, false, true, false, true]);
  assert.deepEqual(copiesAround(triangle, { x: 0, y: 0 }, 3).map((copy) => copy.kind === 'triangle' && copy.flipped), [false, false, false]);
});

test('every copy of a ring finds the whole ring again, wherever the ring was drilled', () => {
  // Erasing and moving work out a cut's copies from the copy that was clicked. Matching them by
  // rounded key left one hole behind at 36 of 2,004 places on a flange (found 20 Dec 2026).
  const settings = { mirrorLeftRight: false, mirrorTopBottom: false, around: 6 };
  const centre = { x: 0, y: 0 };
  let checked = 0;
  for (let x = -40; x <= 40; x++) {
    for (let y = -40; y <= 40; y++) {
      if (Math.hypot(x, y) > 40 || Math.hypot(x, y) < 1) continue;
      const made = withCopies({ kind: 'hole', x, y, diameter: 6 }, centre, settings);
      for (const clicked of made) {
        const again = withCopies(clicked, centre, settings);
        const found = made.filter((cut) => again.some((copy) => sameCut(copy, cut)));
        assert.equal(found.length, made.length, `ring from (${x}, ${y}), clicked at (${(clicked as { x: number }).x}, ${(clicked as { y: number }).y})`);
      }
      checked += 1;
    }
  }
  assert.ok(checked > 4000);
});

test('on a centre line of a round part the aim is exactly on it, and a mirrored ring is six holes, not eight', () => {
  const aim = aimWithGuides(flange, [], { x: -25, y: 0.3 }, pointerReach, true);
  assert.deepEqual(aim.point, { x: -25, y: 0 });
  const ring = withCopies({ kind: 'hole', ...aim.point, diameter: 6 }, { x: 0, y: 0 }, { mirrorLeftRight: true, mirrorTopBottom: false, around: 6 });
  assert.equal(ring.length, 6);
  // Mirrors alone: four copies off the centre lines, two on one, one at the centre.
  const both = { mirrorLeftRight: true, mirrorTopBottom: true, around: 1 };
  assert.equal(withCopies({ kind: 'hole', x: 10, y: 5, diameter: 6 }, { x: 0, y: 0 }, both).length, 4);
  assert.equal(withCopies({ kind: 'hole', x: 10, y: 0, diameter: 6 }, { x: 0, y: 0 }, both).length, 2);
  assert.equal(withCopies({ kind: 'hole', x: 0, y: 0, diameter: 6 }, { x: 0, y: 0 }, both).length, 1);
  // A slot across the centre line is its own mirror image.
  assert.equal(withCopies({ kind: 'slot', x1: -8, y1: 3, x2: 8, y2: 3, width: 8 }, { x: 0, y: 0 }, { mirrorLeftRight: true, mirrorTopBottom: false, around: 1 }).length, 1);
});

test('a moved cut keeps its size and, for a slot, its length and direction', () => {
  assert.deepEqual(cutMovedTo({ kind: 'hole', x: -17, y: 5, diameter: 10 }, { x: -17, y: 0 }), { kind: 'hole', x: -17, y: 0, diameter: 10 });
  assert.deepEqual(cutMovedTo({ kind: 'slot', x1: 0, y1: 0, x2: 10, y2: 4, width: 8 }, { x: 15, y: 12 }), { kind: 'slot', x1: 10, y1: 10, x2: 20, y2: 14, width: 8 });
});

function ordersOfEveryShape(): Order[] {
  const found = new Map<ShapeName, Order>();
  for (let seed = 1; found.size < 7 && seed < 500; seed++) {
    const order = generateOrder(seed * 31, { level: 6, materials: ['aluminium', 'steel', 'brass', 'titanium'], now: 0, payBonus: 0 });
    if (!found.has(order.shape)) found.set(order.shape, order);
  }
  return [...found.values()];
}

/** Cuts as the bench places them: aimed through the guides, mirrored and repeated, never the same cut twice. */
function guidedDesign(order: Order, random: () => number): Cut[] {
  const box = bounds(order.blank.outline);
  const centre = centreOf(order.blank);
  const cuts: Cut[] = [];
  const clicks = 1 + Math.floor(random() * 5);
  for (let click = 0; click < clicks; click++) {
    const pointer = { x: box.minX + random() * (box.maxX - box.minX), y: box.minY + random() * (box.maxY - box.minY) };
    const at = aimWithGuides(order.blank, cuts, pointer, pointerReach, true).point;
    const pick = random();
    let cut: Cut;
    if (pick < 0.55) cut = { kind: 'hole', ...at, diameter: [6, 10, 16][Math.floor(random() * 3)]! };
    else if (pick < 0.7) cut = { kind: 'pocket', ...at, width: 14, height: 10 };
    else if (pick < 0.85) cut = { kind: 'slot', x1: at.x - 8, y1: at.y, x2: at.x + 8, y2: at.y, width: 8 };
    else cut = { kind: 'triangle', ...at, side: 20, flipped: random() < 0.5 };
    let copies: Cut[] = [cut];
    if (random() < 0.3 && cut.kind !== 'slot') copies.push({ ...cut, x: 2 * centre.x - (cut as { x: number }).x });
    if (random() < 0.7) {
      const count = 2 + Math.floor(random() * 11);
      copies = copies.flatMap((copy) => copiesAround(copy, centre, count));
    }
    const allowed = problemsWith(order.blank, copies, order.minimumWall);
    copies.forEach((copy, index) => {
      if (allowed.some((problem) => problem.cutIndex === index)) return;
      if (!cuts.some((existing) => sameCut(existing, copy))) cuts.push(copy);
    });
  }
  return cuts;
}

test('designs aimed with the guides and repeated around the centre cut cleanly on every blank shape', async () => {
  const engine = await loadSculta();
  const random = seededRandom(20261220);
  const failures: string[] = [];
  let finished = 0;
  for (const order of ordersOfEveryShape()) {
    for (let design = 0; design < 30; design++) {
      const cuts = guidedDesign(order, random);
      const session = engine.createSession();
      try {
        const observation = session.eval(finishedPartScript(order.blank, cuts), { strict: true });
        finished += 1;
        if (!observation.ok) failures.push(`${order.shape} finished: ${JSON.stringify(cuts)}`);
        else measurePart(session, 'part', wallCheck(order.blank, cuts));
        if (design % 5 === 0) {
          session.tx('reset');
          for (const [index, script] of productionStageScripts(order.blank, cuts).entries()) {
            const stage = session.eval(script, { strict: true });
            if (!stage.ok || session.invariants(productionStagePart(index)).volume <= 0) {
              failures.push(`${order.shape} stage ${index}: ${JSON.stringify(cuts)}`);
              break;
            }
          }
        }
      } catch (error) {
        failures.push(`${order.shape} threw ${String(error).slice(0, 120)}: ${JSON.stringify(cuts)}`);
      } finally {
        session.free();
      }
    }
  }
  assert.ok(finished >= 200, `ran ${finished} finished parts`);
  assert.deepEqual(failures, []);
});

/**
 * Rings of holes as "Repeat" makes them on the guides: on the lines through the bolts, halfway
 * between them and a quarter of the way, a whole number of millimetres out, as many holes as
 * bolts, each ring kept only if its walls stand.
 */
function ringsOfHoles(order: Order, diameters: number[]): Cut[] {
  const ring = boltCircleOf(order.blank)!;
  const centre = centreOf(order.blank);
  const box = bounds(order.blank.outline);
  const outer = ((box.maxX - box.minX) / 2) * Math.cos(Math.PI / 64);
  const count = ring.angles.length;
  const step = (Math.PI * 2) / count;
  const wall = order.minimumWall + 0.02;
  const cuts: Array<Extract<Cut, { kind: 'hole' }>> = [];
  for (const diameter of diameters) {
    for (let radius = 8; radius < outer; radius++) {
      for (const angle of [ring.angles[0]! + step / 2, ring.angles[0]!, ring.angles[0]! + step / 4]) {
        const first: Cut = { kind: 'hole', x: Math.round((centre.x + radius * Math.cos(angle)) * 1000) / 1000, y: Math.round((centre.y + radius * Math.sin(angle)) * 1000) / 1000, diameter };
        const copies = withCopies(first, centre, { mirrorLeftRight: false, mirrorTopBottom: false, around: count }).filter((copy) => copy.kind === 'hole');
        if (copies.length !== count || problemsWith(order.blank, copies, order.minimumWall).length > 0) continue;
        const all = [...cuts, ...copies];
        const tooClose = copies.some(
          (copy) =>
            outer - Math.hypot(copy.x - centre.x, copy.y - centre.y) - copy.diameter / 2 < wall ||
            order.blank.boltHoles.some((bolt) => Math.hypot(copy.x - bolt.x, copy.y - bolt.y) - copy.diameter / 2 - bolt.diameter / 2 < wall) ||
            all.some((other) => other !== copy && Math.hypot(copy.x - other.x, copy.y - other.y) - copy.diameter / 2 - other.diameter / 2 < wall),
        );
        if (!tooClose) cuts.push(...copies);
      }
    }
  }
  return cuts;
}

test('"Repeat" alone, with the two drills of a new shop, meets every flange order', async () => {
  // "Repeat" was built for round parts (Darren's flange of 20 Dec 2026). If rings on the guides
  // could not get a flange under its limit, the tool would not finish the order it is offered for.
  const engine = await loadSculta();
  const failures: string[] = [];
  let flanges = 0;
  for (let level = 1; level <= 7; level++) {
    for (let seed = 1; seed <= 30; seed++) {
      const order = generateOrder(seed * 7919 + level, { level, materials: ['aluminium', 'steel', 'brass', 'titanium'], now: 0, payBonus: 0 });
      if (order.shape !== 'flange') continue;
      flanges += 1;
      const met = [[10, 6], [6]].some((diameters) => {
        const cuts = ringsOfHoles(order, diameters);
        const session = engine.createSession();
        try {
          if (!session.eval(finishedPartScript(order.blank, cuts), { strict: true }).ok) return false;
          const measured = measurePart(session, 'part', wallCheck(order.blank, cuts));
          const weight = measured.volume * materials[order.blank.material].density;
          return measured.pieces === 1 && weight <= order.weightLimit && (measured.thinnestWall === null || measured.thinnestWall >= order.minimumWall - 0.05);
        } finally {
          session.free();
        }
      });
      if (!met) failures.push(`level ${level} seed ${seed}`);
    }
  }
  assert.ok(flanges >= 30, `${flanges} flange orders`);
  assert.deepEqual(failures, []);
});

test('two milled cuts just far enough apart to count as two still cut, finished and stage by stage', async () => {
  // Cuts nearer than 0.05 mm count as one (`sameCut`). Just past that, Sculta's strict
  // booleans, which refuse two identical milled cuts, must still take both.
  const pairs: Cut[][] = [
    [{ kind: 'pocket', x: 20, y: 0, width: 14, height: 10 }, { kind: 'pocket', x: 20.06, y: 0, width: 14, height: 10 }],
    [{ kind: 'slot', x1: -8, y1: 22, x2: 8, y2: 22, width: 8 }, { kind: 'slot', x1: -8, y1: 22.06, x2: 8, y2: 22.06, width: 8 }],
    [{ kind: 'triangle', x: -22, y: 0, side: 20, flipped: false }, { kind: 'triangle', x: -22.06, y: 0, side: 20, flipped: false }],
  ];
  const engine = await loadSculta();
  for (const cuts of pairs) {
    assert.equal(sameCut(cuts[0]!, cuts[1]!), false);
    const session = engine.createSession();
    try {
      assert.ok(session.eval(finishedPartScript(flange, cuts), { strict: true }).ok, JSON.stringify(cuts));
      assert.ok(measurePart(session, 'part', wallCheck(flange, cuts)).volume > 0);
      session.tx('reset');
      for (const [index, script] of productionStageScripts(flange, cuts).entries()) {
        assert.ok(session.eval(script, { strict: true }).ok, `stage ${index}: ${JSON.stringify(cuts)}`);
        assert.ok(session.invariants(productionStagePart(index)).volume > 0);
      }
    } finally {
      session.free();
    }
  }
});

test('a hole on a guide a fraction of a millimetre from a hole on the grid still cuts', async () => {
  // A guide can lie a fraction of a millimetre from the grid's nearest point.
  const cuts: Cut[] = [
    { kind: 'hole', x: 31, y: 0, diameter: 6 },
    { kind: 'hole', x: 31.18, y: 0, diameter: 6 },
  ];
  const engine = await loadSculta();
  const session = engine.createSession();
  try {
    assert.ok(session.eval(finishedPartScript(flange, cuts), { strict: true }).ok);
    assert.ok(measurePart(session, 'part', wallCheck(flange, cuts)).volume > 0);
  } finally {
    session.free();
  }
});
