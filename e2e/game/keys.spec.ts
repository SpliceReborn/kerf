// Plan: e2e/game/plan.md, section 7
import { test, expect } from '@playwright/test';
import { openShopWithoutTour } from './kerf.ts';

test.beforeEach(async ({ page }) => {
  await openShopWithoutTour(page);
});

test('Space pauses the shop and starts it again at the speed it had', { tag: ['@plan-7.1'] }, async ({ page }) => {
  const size = page.viewportSize()!;
  const paused = page.getByRole('radio', { name: 'Pause' });
  const fourTimes = page.getByRole('radio', { name: 'Four times speed' });
  await test.step('Step 1: four times speed, then Space with the focus still on the button', async () => {
    await fourTimes.click();
    await page.keyboard.press('Space');
    await expect(paused).toBeChecked();
  });
  await test.step('Step 2: Space again', async () => {
    await page.keyboard.press('Space');
    await expect(fourTimes).toBeChecked();
  });
  await test.step('Step 3: the same after a click on the floor', async () => {
    await page.mouse.click(size.width / 2, size.height * 0.45);
    await page.keyboard.press('Space');
    await expect(paused).toBeChecked();
    await page.keyboard.press('Space');
  });
  await expect(fourTimes).toBeChecked();
});

test('"Reset view" appears once the camera is moved, and puts the shop back in view', { tag: ['@plan-7.2'] }, async ({ page }) => {
  const size = page.viewportSize()!;
  const resetView = page.getByRole('button', { name: 'Reset view' });
  const label = page.getByText('Idle: pick an order');
  await expect(label).toBeVisible();
  const before = (await label.boundingBox())!;
  await test.step('Step 1: no button before the floor is touched', async () => {
    await expect(resetView).toBeHidden();
  });
  await test.step('Step 2: drag the floor to the right', async () => {
    const y = size.height * 0.45;
    await page.mouse.move(size.width * 0.5, y);
    await page.mouse.down();
    await page.mouse.move(size.width * 0.5 + 90, y, { steps: 6 });
    await page.mouse.up();
    await expect(resetView).toBeVisible();
    await expect.poll(async () => Math.abs((await label.boundingBox())!.x - before.x)).toBeGreaterThan(30);
  });
  await test.step('Step 3: reset the view', async () => {
    await resetView.click();
  });
  await expect(resetView).toBeHidden();
  await expect.poll(async () => Math.abs((await label.boundingBox())!.x - before.x), { timeout: 10_000 }).toBeLessThan(3);
});
