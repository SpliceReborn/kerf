// Builds the saved shop scenario 1.2 starts from, with the game's own rules: level 7, four
// lines with mills, each making an order drilled with a grid of holes.
import { advance, buy, newGame, startJob, type GameState } from '../../src/game/state.ts';
import { upgrades } from '../../src/game/catalog.ts';
import { gridOfHoles } from '../../src/game/auto-program.ts';

export function lateShop(): GameState {
  const state = newGame();
  state.reputation = 60;
  state.cash = 1_000_000;
  for (const upgrade of [...upgrades].sort((a, b) => a.level - b.level)) buy(state, { kind: 'upgrade', id: upgrade.id });
  for (const line of state.lines) {
    buy(state, { kind: 'mill', lineIndex: line.index });
    buy(state, { kind: 'tier', lineIndex: line.index, machine: 'drill' });
    buy(state, { kind: 'tier', lineIndex: line.index, machine: 'mill' });
  }
  for (let tries = 0; tries < 400 && state.lines.some((line) => !line.job); tries++) {
    advance(state, 5);
    for (const line of state.lines) {
      const order = state.board.find((o) => o.id !== 'order-first');
      if (line.job || !order) continue;
      const tens = gridOfHoles(order.blank, order.minimumWall, 10);
      // A grid of holes always meets the limit (src/game/orders.test.ts), so the weight given
      // here only has to be under it.
      startJob(state, order.id, line.index, tens.length ? tens : gridOfHoles(order.blank, order.minimumWall, 6), order.weightLimit - 0.5);
    }
  }
  advance(state, 20);
  state.cash = 50_000;
  // The tour belongs to a first visit; this shop is long past it.
  state.coached.push('tour-done');
  return state;
}
