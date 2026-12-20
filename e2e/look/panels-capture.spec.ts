// Look run: the progress panel, the "Start a new shop?" dialog, the bench's editing tools on a
// small phone, and the screen shown when Kerf cannot start.
import { test, expect } from '@playwright/test';
import { drillFourHoles, openFirstOrder, openShopWithoutTour } from '../game/kerf.ts';

const folder = process.env.E2E_LOOK_DIR ?? 'e2e-results/look';

test('captures the progress panel, the new shop question and the bench tools', async ({ page }, testInfo) => {
  const shot = (name: string) => page.screenshot({ path: `${folder}/${testInfo.project.name}-${name}.png` });
  await openShopWithoutTour(page);
  await page.getByRole('button', { name: /Level 1$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Level 1' })).toBeVisible();
  await shot('progress');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Start a new shop' }).click();
  await expect(page.getByRole('dialog', { name: 'Start a new shop?' })).toBeVisible();
  // Fixed wait on purpose: the dialog's quarter-second entrance.
  await page.waitForTimeout(400);
  await shot('new-shop-question');
  await page.getByRole('button', { name: 'Keep this shop' }).click();
  await page.keyboard.press('Escape');

  await openFirstOrder(page);
  await drillFourHoles(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  await shot('bench-edit-tools');
  if (testInfo.project.name === 'phone') {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.waitForTimeout(400);
    await shot('bench-edit-tools-360');
  }
});

test('captures the screen shown when Kerf cannot start', async ({ page }, testInfo) => {
  await page.route('**/*.wasm*', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Kerf could not start' })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${folder}/${testInfo.project.name}-could-not-start.png` });
});

test('captures the tip for the mill tools', async ({ page }, testInfo) => {
  await openShopWithoutTour(page);
  await page.evaluate(() => {
    (window as unknown as { kerf: { state(): { lines: Array<{ hasMill: boolean }> } } }).kerf.state().lines[0]!.hasMill = true;
  });
  await openFirstOrder(page);
  await expect(page.getByText('New tool: Pocket')).toBeVisible();
  // Fixed wait on purpose: the tip's quarter-second entrance.
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${folder}/${testInfo.project.name}-mill-tip.png` });
});
