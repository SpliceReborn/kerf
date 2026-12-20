// Random designs through the game's own Sculta scripts: what a player can place must cut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSculta } from 'sculta-3d';
import { generateOrder, seededRandom, type Order, type ShapeName } from './orders.ts';
import { cutKey, finishedPartScript, problemsWith, productionStagePart, productionStageScripts, wallCheck, type Cut } from './parts.ts';
import { measurePart } from '../sculta/measure.ts';
import { bounds } from './shapes.ts';

function ordersOfEveryShape(): Order[] {
  const found = new Map<ShapeName, Order>();
  for (let seed = 1; found.size < 7 && seed < 500; seed++) {
    const order = generateOrder(seed * 31, { level: 6, materials: ['aluminium', 'steel', 'brass', 'titanium'], now: 0, payBonus: 0 });
    if (!found.has(order.shape)) found.set(order.shape, order);
  }
  return [...found.values()];
}

/** Cuts the bench would accept: random tools and spots, some past the edge, some repeated. */
function randomDesign(order: Order, random: () => number): Cut[] {
  const box = bounds(order.blank.outline);
  const spot = () => ({
    x: Math.round(box.minX - 6 + random() * (box.maxX - box.minX + 12)),
    y: Math.round(box.minY - 6 + random() * (box.maxY - box.minY + 12)),
  });
  const cuts: Cut[] = [];
  const count = 2 + Math.floor(random() * 10);
  for (let i = 0; i < count; i++) {
    const at = spot();
    const pick = random();
    let cut: Cut;
    if (pick < 0.4) cut = { kind: 'hole', ...at, diameter: [6, 10, 16, 24][Math.floor(random() * 4)]! };
    else if (pick < 0.65) cut = { kind: 'pocket', ...at, width: 8 + 2 * Math.floor(random() * 10), height: 8 + 2 * Math.floor(random() * 8) };
    else if (pick < 0.85) cut = { kind: 'slot', x1: at.x, y1: at.y, x2: at.x + Math.round(random() * 30 - 15), y2: at.y + Math.round(random() * 20 - 10), width: 8 };
    else cut = { kind: 'triangle', ...at, side: 20, flipped: random() < 0.5 };
    const candidates: Cut[] = [cut];
    if (random() < 0.2) candidates.push(cut); // the same spot clicked twice
    if (random() < 0.2 && cut.kind === 'hole') candidates.push({ ...cut, x: cut.x + 1 }); // a millimetre off
    for (const candidate of candidates) {
      // As on the bench: a cut on top of an identical one is not placed a second time. (Two
      // identical milled cuts are a design Sculta's strict booleans refuse.)
      const placed = cuts.some((existing) => cutKey(existing) === cutKey(candidate));
      if (!placed && problemsWith(order.blank, [candidate], order.minimumWall).length === 0) cuts.push(candidate);
    }
  }
  return cuts;
}

test('random designs on every blank shape cut cleanly, finished and stage by stage', async () => {
  const engine = await loadSculta();
  const random = seededRandom(20261219);
  const failures: string[] = [];
  let finished = 0;
  let staged = 0;
  for (const order of ordersOfEveryShape()) {
    for (let design = 0; design < 40; design++) {
      const cuts = randomDesign(order, random);
      const session = engine.createSession();
      try {
        const observation = session.eval(finishedPartScript(order.blank, cuts), { strict: true });
        finished += 1;
        if (!observation.ok) failures.push(`${order.shape} finished: ${JSON.stringify(cuts)}`);
        // The wall measurement the bench asks for must always get an answer it can read.
        else measurePart(session, 'part', wallCheck(order.blank, cuts));
        if (design % 5 === 0) {
          session.tx('reset');
          const scripts = productionStageScripts(order.blank, cuts);
          for (const [index, script] of scripts.entries()) {
            const stage = session.eval(script, { strict: true });
            if (!stage.ok || session.invariants(productionStagePart(index)).volume <= 0) {
              failures.push(`${order.shape} stage ${index}: ${JSON.stringify(cuts)}`);
              break;
            }
          }
          staged += 1;
        }
      } catch (error) {
        failures.push(`${order.shape} threw ${String(error).slice(0, 120)}: ${JSON.stringify(cuts)}`);
      } finally {
        session.free();
      }
    }
  }
  assert.ok(finished >= 150 && staged >= 30, `ran ${finished} finished parts and ${staged} staged`);
  assert.deepEqual(failures, []);
});
