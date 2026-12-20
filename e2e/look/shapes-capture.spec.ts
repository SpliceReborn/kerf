// Look run: the two part shapes added on 20 Dec 2026 (lever and tee), on the board and on the
// bench with a hole grid drilled.
import { test, expect } from '@playwright/test';
import { clickPart, openShopWithoutTour, switchGuidesOff } from '../game/kerf.ts';
import { gridOfHoles } from '../../src/game/auto-program.ts';
import { generateOrder, type Order, type ShapeName } from '../../src/game/orders.ts';

const folder = process.env.E2E_LOOK_DIR ?? 'e2e-results/look';

/** The first generated order of a shape, as the game itself would draw it at level 6. */
function orderOf(shape: ShapeName): Order {
  for (let seed = 1; seed < 2000; seed++) {
    const order = generateOrder(seed * 7919, { level: 6, materials: ['aluminium', 'brass'], now: 0, payBonus: 0 });
    if (order.shape === shape) return order;
  }
  throw new Error(`no ${shape} order found`);
}

test('captures a lever and a tee on the board and the bench', async ({ page }, testInfo) => {
  const shot = (name: string) => page.screenshot({ path: `${folder}/${testInfo.project.name}-${name}.png` });
  await openShopWithoutTour(page);
  const orders = [orderOf('lever'), orderOf('tee')];
  await page.evaluate((added) => {
    const shop = (window as unknown as { kerf: { state(): { time: number; reputation: number; board: unknown[] } } }).kerf.state();
    shop.reputation = 26;
    shop.board.length = 0;
    for (const order of added) shop.board.push({ ...order, expiresAt: shop.time + 400 });
  }, orders);
  await expect(page.getByRole('button', { name: /levers$/ })).toBeVisible();
  await shot('shapes-board');
  for (const order of orders) {
    await page.getByRole('button', { name: new RegExp(`${order.shape}s$`) }).click();
    await expect(page.getByLabel('Weight', { exact: true })).not.toHaveText('…');
    await switchGuidesOff(page);
    const tens = gridOfHoles(order.blank, order.minimumWall, 10);
    const sixes = gridOfHoles(order.blank, order.minimumWall, 6);
    const useTens = tens.length * 100 >= sixes.length * 36;
    await page.getByRole('button', { name: useTens ? 'Drill 10 mm' : 'Drill 6 mm' }).click();
    for (const cut of useTens ? tens : sixes) {
      if (cut.kind === 'hole') await clickPart(page, cut.x, cut.y);
    }
    await expect(page.getByRole('button', { name: /^Make \d+ on Line 1/ })).toBeEnabled({ timeout: 20_000 });
    await shot(`shapes-bench-${order.shape}`);
    await page.getByRole('button', { name: 'Close the bench' }).click();
  }
});
