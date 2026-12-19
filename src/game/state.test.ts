import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, buy, newGame, partSpacing, payoutFor, startJob, stockCostFor, type GameState } from './state.ts';
import type { Cut } from './parts.ts';

const fourHoles: Cut[] = [-17, 0, 17].map((x) => ({ kind: 'hole', x, y: 0, diameter: 10 }) as Cut);
fourHoles.push({ kind: 'hole', x: 0, y: 14, diameter: 10 });
const measuredWeight = 66.08; // what Sculta weighs the first order at with these four holes

function startFirstOrder(state: GameState): void {
  const result = startJob(state, 'order-first', 0, fourHoles, measuredWeight);
  assert.deepEqual(result, { ok: true });
}

test('a new shop has one line, one order and a little cash', () => {
  const state = newGame();
  assert.equal(state.lines.length, 1);
  assert.equal(state.board[0]?.id, 'order-first');
  assert.equal(state.cash, 600);
});

test('starting an order buys all its stock up front', () => {
  const state = newGame();
  const stock = stockCostFor(state.board[0]!);
  startFirstOrder(state);
  assert.ok(Math.abs(state.cash - (600 - stock)) < 1e-6);
  assert.equal(state.board.length, 0);
});

test('a line without a mill refuses milled cuts, and a part over the limit is refused', () => {
  const state = newGame();
  const pocket: Cut[] = [{ kind: 'pocket', x: 0, y: 0, width: 20, height: 10 }];
  assert.deepEqual(startJob(state, 'order-first', 0, pocket, 60), { ok: false, reason: 'needs-mill' });
  assert.deepEqual(startJob(state, 'order-first', 0, fourHoles, 70), { ok: false, reason: 'too-heavy' });
});

test('the line makes every part, ships them and pays for them on time', () => {
  const state = newGame();
  startFirstOrder(state);
  const job = state.lines[0]!.job!;
  const expected = payoutFor({ ...job, finishedAt: job.startedAt });
  let closest = Infinity;
  for (let t = 0; t < 400 && state.lines[0]!.job; t += 0.5) {
    advance(state, 0.5);
    const positions = state.lines[0]!.parts.map((p) => p.position).sort((a, b) => a - b);
    for (let i = 1; i < positions.length; i++) closest = Math.min(closest, positions[i]! - positions[i - 1]!);
  }
  assert.equal(state.lines[0]!.job, null, 'job finished');
  assert.equal(state.completedOrders, 1);
  assert.ok(closest >= partSpacing - 1e-6, `parts came within ${closest} cm`);
  const delivery = state.deliveries[0]!;
  assert.equal(delivery.late, false);
  assert.ok(Math.abs(delivery.amount - expected.amount) < 0.01);
  // 8 parts at $24 plus (68 - 66.08) g x $0.90 bonus, plus chips sold back.
  assert.ok(delivery.amount > 8 * (24 + 1.92 * 0.9));
  assert.equal(state.reputation, 1);
});

test('a late delivery pays 60% and costs reputation', () => {
  const state = newGame();
  state.reputation = 3;
  startFirstOrder(state);
  const job = state.lines[0]!.job!;
  const onTime = payoutFor({ ...job, finishedAt: job.startedAt }).amount;
  job.dueAt = state.time + 5;
  advance(state, 400);
  assert.ok(Math.abs(state.deliveries[0]!.amount - onTime * 0.6) < 0.01);
  assert.equal(state.reputation, 2);
});

test('buying needs the level and the cash, and machines wait for an idle line', () => {
  const state = newGame();
  assert.deepEqual(buy(state, { kind: 'upgrade', id: 'line-2' }), { ok: false, reason: 'level' });
  state.reputation = 3;
  assert.deepEqual(buy(state, { kind: 'upgrade', id: 'line-2' }), { ok: false, reason: 'cash' });
  state.cash = 10000;
  assert.deepEqual(buy(state, { kind: 'upgrade', id: 'line-2' }), { ok: true });
  assert.equal(state.lines.length, 2);
  startFirstOrder(state);
  assert.deepEqual(buy(state, { kind: 'mill', lineIndex: 0 }), { ok: false, reason: 'busy' });
  assert.deepEqual(buy(state, { kind: 'mill', lineIndex: 1 }), { ok: true });
  assert.equal(state.lines[1]!.hasMill, true);
});

test('a saved game holds only numbers JSON can keep', () => {
  // JSON turns Infinity and NaN into null, which would break a reloaded game.
  const state = newGame();
  startFirstOrder(state);
  advance(state, 600);
  const unsafe: string[] = [];
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'number' && !Number.isFinite(value)) unsafe.push(path);
    else if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`);
  };
  walk(state, 'state');
  assert.deepEqual(unsafe, []);
});

test('new orders keep arriving until the board is full', () => {
  const state = newGame();
  advance(state, 200);
  assert.equal(state.board.length, 3);
});
