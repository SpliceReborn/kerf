// Plan: e2e/game/plan.md, section 7
import { test, expect } from '@playwright/test';
import { drillFourHoles, openFirstOrder, openShopWithoutTour, waitForFactory } from './kerf.ts';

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
    await expect(fourTimes).toBeChecked();
  });
  await test.step('Step 4: Space on a speed that is not chosen presses it', async () => {
    await page.getByRole('radio', { name: 'Double speed' }).focus();
    await page.keyboard.press('Space');
  });
  await expect(page.getByRole('radio', { name: 'Double speed' })).toBeChecked();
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

test('With "reduce motion" on, the camera does not fly in when a line starts', { tag: ['@plan-7.3'] }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The shop opened before the setting was applied: open it again with the setting on.
  await page.reload();
  await waitForFactory(page);
  const idle = page.getByText('Idle: pick an order');
  await expect(idle).toBeVisible();
  const before = (await idle.boundingBox())!;
  await test.step('Step 1: start the first order', async () => {
    await openFirstOrder(page);
    await drillFourHoles(page);
    await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
  });
  await test.step('Step 2: wait two seconds', async () => {
    // A fixed wait on purpose: without the setting the camera has flown to the drill by now.
    await page.waitForTimeout(2000);
  });
  const label = page.getByLabel(/^Line 1: \d of 8 packed$/);
  await expect(label).toBeVisible();
  const after = (await label.boundingBox())!;
  // The same anchor on the floor. The busy label is a different shape, so its foot is compared,
  // with room for its padding: when the camera flies in, the label moves hundreds of pixels.
  expect(Math.abs(after.x + after.width / 2 - (before.x + before.width / 2))).toBeLessThan(12);
  expect(Math.abs(after.y + after.height - (before.y + before.height))).toBeLessThan(12);
});
