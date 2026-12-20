// Look run: repeat orders with "Make again" on the board, and the "While you were away" dialog.
import { test, expect } from '@playwright/test';
import { addRepeatOrders, openShopWithoutTour, waitForFactory } from '../game/kerf.ts';

const folder = process.env.E2E_LOOK_DIR ?? 'e2e-results/look';

test('captures repeat orders and the return after time away', async ({ page }, testInfo) => {
  const shot = (name: string) => page.screenshot({ path: `${folder}/${testInfo.project.name}-${name}.png` });
  await openShopWithoutTour(page);
  await addRepeatOrders(page, 2);
  const board = page.getByRole('region', { name: 'Orders' });
  await expect(board.getByRole('button', { name: /^Make again on Line 1/ })).toHaveCount(2);
  await shot('repeat-orders');
  // The second repeat order is due 20 seconds after it starts: its button warns.
  await page.evaluate(() => {
    const shop = (window as unknown as { kerf: { state(): { board: Array<{ id: string; allowedSeconds: number }> } } }).kerf.state();
    shop.board.find((order) => order.id === 'repeat-spec-1')!.allowedSeconds = 20;
  });
  const late = board.getByRole('button', { name: /^Late on Line 1/ });
  await expect(late).toBeVisible();
  // On a phone the third card is off to the right of the board.
  await late.scrollIntoViewIfNeeded();
  await shot('repeat-orders-late');
  await board.getByRole('button', { name: /^Make again on Line 1/ }).first().click();
  await expect(board.getByRole('button', { name: /^Every line is busy/ })).toBeVisible();
  await shot('repeat-orders-line-busy');

  // The save Kerf writes as it closes is moved ten minutes into the past before the next load.
  await page.addInitScript(() => {
    const saved = localStorage.getItem('kerf-save');
    if (!saved || sessionStorage.getItem('moved-back')) return;
    const shop = JSON.parse(saved) as { savedAt: number };
    shop.savedAt -= 10 * 60 * 1000;
    localStorage.setItem('kerf-save', JSON.stringify(shop));
    sessionStorage.setItem('moved-back', 'yes');
  });
  await page.reload();
  await waitForFactory(page);
  await expect(page.getByRole('dialog', { name: 'While you were away' })).toBeVisible();
  // Fixed wait on purpose: the dialog's quarter-second entrance.
  await page.waitForTimeout(400);
  await shot('while-away');
});
