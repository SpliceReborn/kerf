// Not a behaviour check: saves screenshots of the "Settings" panel and the top bar for judging
// the look, also at 360 px wide (a small phone), where the top bar is tightest.
import { test, expect } from '@playwright/test';

const folder = process.env.E2E_LOOK_DIR ?? 'test-results/look';

test('captures the settings panel', async ({ page }, testInfo) => {
  const shot = (name: string) => page.screenshot({ path: `${folder}/${testInfo.project.name}-${name}.png` });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.locator('.intro')).toHaveCount(0);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await shot('settings');
  await page.keyboard.press('m');
  await shot('settings-sound-off');
  await page.keyboard.press('m');
  await page.keyboard.press('Escape');
  if (testInfo.project.name === 'phone') {
    await page.setViewportSize({ width: 360, height: 740 });
    await shot('top-bar-360');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await shot('settings-360');
  }
});
