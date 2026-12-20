import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, advanceWhileAway, buy, heldOrderSeconds, lineForRepeat, secondsToMake, longestAwaySeconds, makeAgain, newGame, partSpacing, payoutFor, restoreGame, startJob, stockCostFor, type GameState } from './state.ts';
import type { Cut } from './parts.ts';
import { generateOrder } from './orders.ts';
import { gridOfHoles } from './auto-program.ts';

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

/** A shop whose first client came back: the same plate, four more of them, cuts and weight kept. */
function shopWithRepeatOrder(): GameState {
  const state = newGame();
  state.board.push({ ...state.board[0]!, id: 'repeat-test', quantity: 12, repeatCuts: fourHoles, repeatWeight: measuredWeight, expiresAt: 420 });
  return state;
}

test('a repeat order is made again on the first idle line, with the cuts it was made with', () => {
  const state = shopWithRepeatOrder();
  assert.deepEqual(makeAgain(state, 'repeat-test'), { ok: true, lineIndex: 0 });
  assert.deepEqual(state.lines[0]!.job?.cuts, fourHoles);
  assert.equal(state.lines[0]!.job?.order.quantity, 12);
  assert.ok(!state.board.some((order) => order.id === 'repeat-test'));
});

test('making again says why it cannot: no idle line, no mill, too little cash', () => {
  const busy = shopWithRepeatOrder();
  startFirstOrder(busy);
  assert.deepEqual(makeAgain(busy, 'repeat-test'), { ok: false, reason: 'busy' });
  const noMill = shopWithRepeatOrder();
  noMill.board[1]!.repeatCuts = [{ kind: 'pocket', x: 0, y: 0, width: 20, height: 10 }];
  assert.deepEqual(makeAgain(noMill, 'repeat-test'), { ok: false, reason: 'needs-mill' });
  const poor = shopWithRepeatOrder();
  poor.cash = 5;
  assert.deepEqual(makeAgain(poor, 'repeat-test'), { ok: false, reason: 'cash' });
  assert.deepEqual(makeAgain(poor, 'order-first'), { ok: false, reason: 'missing' });
});

test('the shop keeps working while the player is away, and reports what it did', () => {
  const state = newGame();
  startFirstOrder(state);
  const cash = state.cash;
  const report = advanceWhileAway(state, 600);
  assert.equal(report.orders, 1);
  assert.equal(report.late, 0);
  assert.equal(report.reputationChange, 1);
  assert.ok(Math.abs(report.cashChange - (state.cash - cash)) < 0.01);
  assert.equal(state.lines[0]!.job, null);
  assert.ok(Math.abs(state.time - 600) < 1e-6);
});

test('time away is capped, and a long absence with the foreman and four lines is worked through quickly', () => {
  const state = shopWithRepeatOrder();
  state.owned.push('foreman', 'line-2', 'line-3', 'line-4', 'sales');
  for (let index = 1; index < 4; index++) state.lines.push({ ...state.lines[0]!, index, parts: [] });
  state.cash = 5000;
  const started = performance.now();
  const report = advanceWhileAway(state, 3 * longestAwaySeconds);
  const milliseconds = performance.now() - started;
  assert.equal(report.capped, true);
  assert.equal(report.seconds, longestAwaySeconds);
  assert.ok(report.orders > 0, 'the foreman made the repeat order');
  // Runs behind the opening title: it must not hold the page for long.
  assert.ok(milliseconds < 1500, `took ${milliseconds.toFixed(0)} ms`);
  console.log(`    ${longestAwaySeconds / 3600} hours away: ${milliseconds.toFixed(0)} ms, ${report.orders} orders`);
});

test('a save from before drafts, time away and the foreman mark still opens as the same shop', () => {
  const state = newGame();
  startFirstOrder(state);
  advance(state, 20);
  state.cash = 1234;
  // What a save looked like on 19 Dec 2026: none of the fields added since.
  const old = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
  delete old.drafts;
  delete old.savedAt;
  const restored = restoreGame(JSON.stringify(old));
  assert.equal(restored.cash, 1234);
  assert.equal(restored.lines[0]!.job?.order.id, 'order-first');
  assert.deepEqual(restored.drafts, {});
  // It keeps running, and time away is simply not worked through (there is no saved time).
  advance(restored, 400);
  assert.equal(restored.completedOrders, 1);
});

test('a save that cannot be read, or from another version, gives a new shop', () => {
  assert.equal(restoreGame(null).cash, 600);
  assert.equal(restoreGame('{not json').cash, 600);
  assert.equal(restoreGame(JSON.stringify({ ...newGame(), version: 0, cash: 99 })).cash, 600);
});

test('an order open on the bench stays on the board, with its draft, until the bench closes', () => {
  const state = newGame();
  advance(state, 60);
  const order = state.board.find((o) => o.id !== 'order-first')!;
  state.drafts[order.id] = fourHoles;
  const left = order.expiresAt - state.time;
  advance(state, left + 120, order.id);
  assert.ok(state.board.includes(order), 'still on the board while held');
  assert.deepEqual(state.drafts[order.id], fourHoles);
  assert.ok(order.expiresAt - state.time >= heldOrderSeconds - 1e-6, 'a minute left when the bench closes');
  advance(state, heldOrderSeconds + 1);
  assert.ok(!state.board.includes(order), 'gone a minute after the bench closed');
  assert.equal(state.drafts[order.id], undefined);
});

/** A shop with a repeat order and two idle lines: Line 1 as bought, Line 2 with the fastest drill. */
function shopWithSlowAndFastLine(): GameState {
  const state = shopWithRepeatOrder();
  state.owned.push('line-2');
  state.lines.push({ ...state.lines[0]!, index: 1, drillTier: 3, parts: [] });
  return state;
}

test('making again takes the idle line that finishes soonest', () => {
  const state = shopWithSlowAndFastLine();
  const order = state.board.find((o) => o.id === 'repeat-test')!;
  const slow = secondsToMake(state, state.lines[0]!, order, fourHoles);
  const fast = secondsToMake(state, state.lines[1]!, order, fourHoles);
  assert.ok(fast < slow, `fast ${fast} s, slow ${slow} s`);
  assert.deepEqual(makeAgain(state, 'repeat-test'), { ok: true, lineIndex: 1 });
});

test('making again says when even the fastest idle line would be late, and still starts if asked', () => {
  const state = shopWithSlowAndFastLine();
  const order = state.board.find((o) => o.id === 'repeat-test')!;
  const fast = secondsToMake(state, state.lines[1]!, order, fourHoles);
  order.allowedSeconds = fast + 1;
  let check = lineForRepeat(state, order);
  assert.ok(check.ok && !check.late && check.line.index === 1);
  order.allowedSeconds = fast - 1;
  check = lineForRepeat(state, order);
  assert.ok(check.ok && check.late, 'late by a second');
  assert.deepEqual(makeAgain(state, 'repeat-test'), { ok: true, lineIndex: 1 });
});

test('the foreman starts a repeat order in time, and leaves one that would be late on the board', () => {
  const inTime = shopWithSlowAndFastLine();
  inTime.owned.push('foreman');
  advance(inTime, 0.1);
  assert.equal(inTime.lines[1]!.job?.order.id, 'repeat-test');
  assert.equal(inTime.lines[1]!.job?.startedByForeman, true);

  const late = shopWithSlowAndFastLine();
  late.owned.push('foreman');
  late.board.find((o) => o.id === 'repeat-test')!.allowedSeconds = 20;
  advance(late, 5);
  assert.ok(late.board.some((o) => o.id === 'repeat-test'), 'still on the board');
  assert.ok(late.lines.every((line) => !line.job));
});

// The promise behind "in time": the reckoning is never shorter than what the line really takes.
test('the time reckoned for an order is never under the line’s real time, and at most six seconds over', () => {
  let checked = 0;
  for (let orderLevel = 1; orderLevel <= 7; orderLevel++) {
    for (let seed = 1; seed <= 6; seed++) {
      for (const drillTier of [1, 3] as const) {
        const order = generateOrder(seed * 7919 + orderLevel * 104729, { level: orderLevel, materials: ['aluminium', 'steel', 'brass', 'titanium'], now: 0, payBonus: 0 });
        const cuts = gridOfHoles(order.blank, order.minimumWall, seed % 2 ? 10 : 6).slice(0, 1 + ((seed * 3) % 20));
        const state = newGame();
        if (seed % 3 === 0) state.owned.push('fast-belts');
        state.cash = 1e6;
        state.board = [order];
        state.lines[0]!.drillTier = drillTier;
        // Every other order is milled too, on a slow or a fast mill: the mill is then often the
        // slowest station. Only the times matter here, not where the cuts fall.
        if (seed % 2 === 0) {
          state.lines[0]!.hasMill = true;
          state.lines[0]!.millTier = seed % 4 === 0 ? 3 : 1;
          cuts.push({ kind: 'pocket', x: 0, y: 0, width: 16 + seed, height: 10 }, { kind: 'slot', x1: -10, y1: 8, x2: 10, y2: 8, width: 8 });
        }
        const reckoned = secondsToMake(state, state.lines[0]!, order, cuts);
        assert.deepEqual(startJob(state, order.id, 0, cuts, order.weightLimit), { ok: true });
        const job = state.lines[0]!.job!;
        while (job.finishedAt === undefined && state.time < 5000) advance(state, 0.5);
        const real = job.finishedAt! - job.startedAt;
        assert.ok(reckoned >= real && reckoned - real < 6, `${order.quantity} ${order.shape}s: reckoned ${reckoned.toFixed(1)} s, real ${real.toFixed(1)} s`);
        checked += 1;
      }
    }
  }
  assert.equal(checked, 84);
});

test('the foreman leaves the order that is open on the bench', () => {
  const state = shopWithRepeatOrder();
  state.owned.push('foreman');
  advance(state, 5, 'repeat-test');
  const jobOnLineOne = () => state.lines[0]!.job;
  assert.ok(state.board.some((o) => o.id === 'repeat-test'), 'still on the board while the bench has it');
  assert.equal(jobOnLineOne(), null);
  advance(state, 0.1);
  assert.equal(jobOnLineOne()?.order.id, 'repeat-test', 'started once the bench is closed');
});

test('an order the player has drawn cuts for is still there, with its cuts, after an hour away', () => {
  const state = newGame();
  advance(state, 60);
  const [drafted, plain] = state.board.filter((o) => o.id !== 'order-first');
  assert.ok(drafted && plain, 'two generated orders on the board');
  state.drafts[drafted.id] = fourHoles;
  advanceWhileAway(state, 3600);
  assert.ok(state.board.includes(drafted), 'the drafted order stayed');
  assert.deepEqual(state.drafts[drafted.id], fourHoles);
  assert.ok(drafted.expiresAt - state.time >= heldOrderSeconds - 1e-6, 'a minute left on the return');
  assert.ok(!state.board.includes(plain), 'an order without cuts went as usual');
});

test('the foreman leaves a repeat order the player has started to change', () => {
  const state = shopWithRepeatOrder();
  state.owned.push('foreman');
  state.drafts['repeat-test'] = [fourHoles[0]!];
  advance(state, 5);
  assert.ok(state.board.some((o) => o.id === 'repeat-test'));
  assert.equal(state.lines[0]!.job, null);
});

test('a repeat order is given time in proportion to its extra parts', () => {
  // Not every delivery brings the client back: try shops until one does.
  for (let seed = 1000; seed < 1040; seed++) {
    const state = newGame();
    state.nextSeed = seed;
    startFirstOrder(state);
    advance(state, 200);
    const repeat = state.repeats[0]?.order ?? state.board.find((o) => o.repeatCuts);
    if (!repeat) continue;
    assert.equal(repeat.quantity, 12);
    // 300 s for 8 plates: 450 s for 12.
    assert.equal(repeat.allowedSeconds, 450);
    return;
  }
  assert.fail('no shop had its client come back');
});
