// How fast a shop grows when a plain bot plays it: a guard for changes to pay, times and
// prices. The bot takes the first order on the board, drills the whole hole grid, makes repeat
// orders again, and buys lines, metals, the sales desk and the foreman as soon as it can.
// It needs no engine: a grid's holes never overlap, so the weight is the blank's less the holes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridOfHoles } from './auto-program.ts';
import { blankWeight, type Order } from './orders.ts';
import { area, circle } from './shapes.ts';
import { materials, type Cut } from './parts.ts';
import { advance, buy, level, makeAgain, newGame, startJob, type GameState } from './state.ts';

function design(order: Order): { cuts: Cut[]; weight: number } {
  const gramsOff = (cuts: Cut[], diameter: number) => cuts.length * area(circle({ x: 0, y: 0 }, diameter / 2)) * order.blank.thickness * materials[order.blank.material].density;
  const tens = gridOfHoles(order.blank, order.minimumWall, 10);
  const sixes = gridOfHoles(order.blank, order.minimumWall, 6);
  const useTens = gramsOff(tens, 10) >= gramsOff(sixes, 6);
  return { cuts: useTens ? tens : sixes, weight: blankWeight(order.blank) - (useTens ? gramsOff(tens, 10) : gramsOff(sixes, 6)) };
}

interface Milestones {
  /** Game minutes at which each level was reached. */
  levelAt: Record<number, number>;
  /** Game minutes at which each upgrade was bought. */
  boughtAt: Record<string, number>;
  delivered: number;
  late: number;
  cash: number;
}

/** Plays for a number of game minutes. `secondsToDesign` is how long the bot spends on the bench for each new order. */
function play(minutes: number, secondsToDesign: number): Milestones {
  const state: GameState = newGame();
  const milestones: Milestones = { levelAt: { 1: 0 }, boughtAt: {}, delivered: 0, late: 0, cash: 0 };
  const wishes = ['line-2', 'steel', 'sales', 'line-3', 'brass', 'fast-belts', 'titanium', 'foreman', 'line-4'];
  let benchFreeAt = 0;
  let counted = 0;
  for (let second = 0; second < minutes * 60; second++) {
    advance(state, 1);
    milestones.levelAt[level(state)] ??= state.time / 60;
    for (const id of wishes) {
      if (milestones.boughtAt[id] === undefined && buy(state, { kind: 'upgrade', id }).ok) milestones.boughtAt[id] = state.time / 60;
    }
    const fresh = state.completedOrders - counted;
    if (fresh > 0) {
      milestones.late += state.deliveries.slice(-fresh).filter((delivery) => delivery.late).length;
      counted = state.completedOrders;
    }
    for (const order of [...state.board]) {
      if (!state.lines.some((line) => !line.job)) break;
      if (order.repeatCuts) {
        makeAgain(state, order.id);
        continue;
      }
      if (state.time < benchFreeAt) continue;
      const plan = design(order);
      const line = state.lines.find((candidate) => !candidate.job)!;
      if (plan.weight <= order.weightLimit && startJob(state, order.id, line.index, plan.cuts, plan.weight).ok) benchFreeAt = state.time + secondsToDesign;
    }
  }
  milestones.delivered = state.completedOrders;
  milestones.cash = Math.round(state.cash);
  return milestones;
}

const minuteOf = (value: number | undefined) => (value === undefined ? 'never' : value.toFixed(0));

test('a plain bot reaches level 2 in minutes and level 7 within two and a half hours, rarely late', () => {
  for (const secondsToDesign of [0, 30]) {
    const result = play(150, secondsToDesign);
    console.log(
      `    ${secondsToDesign} s on the bench per order: level 2 at ${minuteOf(result.levelAt[2])} min, Line 2 at ${minuteOf(result.boughtAt['line-2'])}, ` +
        `level 5 at ${minuteOf(result.levelAt[5])}, level 7 at ${minuteOf(result.levelAt[7])}, foreman at ${minuteOf(result.boughtAt.foreman)}; ` +
        `${result.delivered} delivered, ${result.late} late, $${result.cash} at 150 min`,
    );
    assert.ok((result.levelAt[2] ?? Infinity) < 10, `level 2 at ${minuteOf(result.levelAt[2])} min`);
    assert.ok((result.boughtAt['line-2'] ?? Infinity) < 30, `Line 2 at ${minuteOf(result.boughtAt['line-2'])} min`);
    assert.ok((result.levelAt[7] ?? Infinity) < 150, `level 7 at ${minuteOf(result.levelAt[7])} min`);
    // Not so fast that the levels fly by either.
    assert.ok((result.levelAt[7] ?? 0) > 30, `level 7 already at ${minuteOf(result.levelAt[7])} min`);
    assert.ok(result.late <= result.delivered * 0.1, `${result.late} late of ${result.delivered}`);
  }
});
