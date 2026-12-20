// Look run: machine tiers (Mk I, II and III side by side) and the foreman's desk on the floor.
import { test, expect } from '@playwright/test';
import { addRepeatOrders, openShopWithoutTour } from '../game/kerf.ts';

const folder = process.env.E2E_LOOK_DIR ?? 'e2e-results/look';

interface Shop {
  reputation: number;
  cash: number;
  owned: string[];
  lines: Array<{ index: number; hasMill: boolean; drillTier: number; millTier: number; job: null; parts: [] }>;
}

test('captures machine tiers and the foreman at work', async ({ page }, testInfo) => {
  const shot = (name: string) => page.screenshot({ path: `${folder}/${testInfo.project.name}-${name}.png` });
  await openShopWithoutTour(page);
  // Three lines, one of each tier, written straight into the running game.
  await page.evaluate(() => {
    const shop = (window as unknown as { kerf: { state(): Shop } }).kerf.state();
    shop.reputation = 40;
    shop.cash = 20000;
    shop.owned.push('line-2', 'line-3', 'foreman');
    shop.lines[0]!.hasMill = true;
    shop.lines.push({ index: 1, hasMill: true, drillTier: 2, millTier: 2, job: null, parts: [] });
    shop.lines.push({ index: 2, hasMill: true, drillTier: 3, millTier: 3, job: null, parts: [] });
  });
  await expect(page.getByText('Line 3', { exact: true })).toBeVisible();
  // The lines were not bought through the shop, so the camera still frames one: a small drag,
  // then "Reset view", frames all three.
  const size = page.viewportSize()!;
  await page.mouse.move(size.width * 0.5, size.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(size.width * 0.5 + 20, size.height * 0.45, { steps: 3 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Reset view' }).click();
  // Fixed wait on purpose: the camera glides out and the desk drops into place.
  await page.waitForTimeout(2500);
  await shot('tiers-overview');

  // Closer: zoom in on the drills and mills.
  await page.mouse.move(size.width * 0.42, size.height * 0.4);
  for (let step = 0; step < 6; step++) await page.mouse.wheel(0, -240);
  await page.waitForTimeout(900);
  await shot('tiers-close');

  await addRepeatOrders(page, 1);
  // The foreman takes the idle line that finishes soonest: Line 3, with the Mk III drill.
  await expect(page.getByText('The foreman started Line 3')).toBeVisible();
  await shot('foreman-started');
});
