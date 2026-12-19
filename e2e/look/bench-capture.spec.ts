// Not a behaviour check: drives the first order through the bench and saves screenshots.
import { test, expect } from '@playwright/test';

const folder = process.env.E2E_LOOK_DIR ?? 'test-results/look';

test('captures the bench and the line making the first order', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.locator('.intro')).toHaveCount(0);
  await page.getByRole('button', { name: /Order from Halden Aero/ }).click();
  const bench = page.getByRole('dialog', { name: 'Halden Aero' });
  await expect(bench).toBeVisible();
  await expect(page.getByLabel('Weight', { exact: true })).not.toHaveText('…');
  await page.screenshot({ path: `${folder}/${testInfo.project.name}-bench-empty.png` });
  const canvas = page.locator('.bench-canvas');
  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const spread = Math.min(box.width, box.height) / 9;
  for (const [dx, dy] of [[-1.3, 0], [0, 0], [1.3, 0], [0, -1]]) {
    await page.mouse.move(cx + dx! * spread, cy + dy! * spread);
    await page.mouse.down();
    await page.mouse.up();
  }
  await expect(page.getByRole('button', { name: /^Make 8 on Line 1/ })).toBeEnabled();
  await page.mouse.move(cx + spread * 0.65, cy + spread * 0.5);
  await page.screenshot({ path: `${folder}/${testInfo.project.name}-bench-cut.png` });
  await page.getByRole('button', { name: /^Make 8 on Line 1/ }).click();
  await expect(bench).toBeHidden();
  await page.getByRole('radio', { name: 'Four times speed' }).click();
  for (const moment of [1, 2, 3, 4, 5, 6]) {
    // Fixed waits on purpose: frames of the line at work.
    await page.waitForTimeout(moment < 5 ? 3500 : 1200);
    await page.screenshot({ path: `${folder}/${testInfo.project.name}-line-${moment}.png` });
  }
  expect(errors).toEqual([]);
});
