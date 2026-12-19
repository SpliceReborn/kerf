// Not a behaviour check: saves screenshots of the scene for judging the look by eye.
// Run: E2E_BASE_URL=http://localhost:4380 npx playwright test e2e/look --project=desktop
// E2E_LOOK_PATH picks the page (default "/"), E2E_LOOK_FRAMES and E2E_LOOK_GAP the frames.
import { test, expect } from '@playwright/test';

const folder = process.env.E2E_LOOK_DIR ?? 'test-results/look';
const path = process.env.E2E_LOOK_PATH ?? '/';
const frames = Number(process.env.E2E_LOOK_FRAMES ?? 3);
const gap = Number(process.env.E2E_LOOK_GAP ?? 1300);

test('captures the factory floor once Sculta has built it', async ({ page }, testInfo) => {
  test.setTimeout(60_000 + frames * gap);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto(path);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  for (let moment = 1; moment <= frames; moment++) {
    // Fixed waits on purpose: the point is frames at different moments of the animation.
    await page.waitForTimeout(gap);
    await page.screenshot({ path: `${folder}/${testInfo.project.name}-${moment}.png` });
  }
  expect(errors).toEqual([]);
});
