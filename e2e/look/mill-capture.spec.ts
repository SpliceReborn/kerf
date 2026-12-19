// Not a behaviour check: a richer shop buys a mill, mills pockets, and the line cuts them.
import { test, expect } from '@playwright/test';

const folder = process.env.E2E_LOOK_DIR ?? 'test-results/look';

test('captures the mill cutting pockets', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.locator('.intro')).toHaveCount(0);
  await page.evaluate(() => {
    const game = (window as unknown as { kerf: { state(): { reputation: number; cash: number } } }).kerf.state();
    game.reputation = 8;
    game.cash = 20000;
  });
  await page.getByRole('button', { name: 'Shop', exact: true }).click();
  await page.getByRole('button', { name: /^Add a mill: \$1,400/ }).click();
  await page.getByRole('button', { name: /^16 mm drill:/ }).click();
  await page.screenshot({ path: `${folder}/${testInfo.project.name}-shop.png` });
  await page.getByRole('button', { name: 'Close the shop' }).click();

  await page.getByRole('button', { name: /Order from Halden Aero/ }).click();
  await expect(page.getByLabel('Weight', { exact: true })).not.toHaveText('…');
  await page.getByRole('button', { name: 'Mirror left to right' }).click();
  await page.getByRole('button', { name: 'Pocket', exact: true }).click();
  const box = (await page.locator('.bench-canvas').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const unit = Math.min(box.width, box.height) / 12;
  await page.mouse.move(cx - unit * 2.6, cy - unit * 1.2);
  await page.mouse.down();
  await page.mouse.move(cx - unit * 0.6, cy + unit * 1.2, { steps: 6 });
  await page.mouse.up();
  await page.mouse.move(cx + unit * 0.4, cy - unit * 2.2);
  await page.screenshot({ path: `${folder}/${testInfo.project.name}-bench-pockets.png` });
  await expect(page.getByRole('button', { name: /^Make 8 on Line 1/ })).toBeEnabled();
  await page.getByRole('button', { name: /^Make 8 on Line 1/ }).click();
  await page.getByRole('radio', { name: 'Double speed' }).click();
  for (const moment of [1, 2, 3, 4]) {
    // Fixed waits on purpose: frames of the mill at work.
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${folder}/${testInfo.project.name}-mill-${moment}.png` });
  }
  expect(errors).toEqual([]);
});
