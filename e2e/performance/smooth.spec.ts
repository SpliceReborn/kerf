// Plan: e2e/performance/plan.md, section 1
// Opt-in, like the look runs: npx playwright test e2e/performance --project=desktop
import { test, expect, type Page } from '@playwright/test';
import { clickPart, drillFourHoles, openFirstOrder, openNewShop, waitForFactory } from '../game/kerf.ts';
import { lateShop } from './late-shop.ts';

// Darren's 15-inch MacBook Air: a 1440 by 900 window at full Retina resolution.
test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
test.skip(({ isMobile }) => isMobile, 'The targets are set for a laptop screen');

/** Records the time between frames from the moment the page starts. */
async function recordFrames(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const frames: number[] = [];
    (window as unknown as { frameTimes: number[] }).frameTimes = frames;
    let last = performance.now();
    const tick = (now: number) => {
      frames.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function startCounting(page: Page): Promise<void> {
  await page.evaluate(() => ((window as unknown as { frameTimes: number[] }).frameTimes.length = 0));
}

async function frameTimes(page: Page): Promise<{ median: number; slowest: number; ninetyFifth: number; count: number }> {
  const times = await page.evaluate(() => [...(window as unknown as { frameTimes: number[] }).frameTimes].sort((a, b) => a - b));
  const at = (share: number) => times[Math.min(times.length - 1, Math.floor(share * times.length))] ?? 0;
  return { median: at(0.5), ninetyFifth: at(0.95), slowest: at(1), count: times.length };
}

function expectSixtyFramesASecond(measured: Awaited<ReturnType<typeof frameTimes>>): void {
  const summary = JSON.stringify(measured);
  expect(measured.count, summary).toBeGreaterThan(300);
  expect(measured.median, summary).toBeLessThanOrEqual(17.5);
  expect(measured.ninetyFifth, summary).toBeLessThanOrEqual(20);
  expect(measured.slowest, summary).toBeLessThanOrEqual(50);
}

test('The floor keeps 60 frames a second while the first order is made at four times speed', { tag: ['@plan-1.1'] }, async ({ page }) => {
  await recordFrames(page);
  await test.step('Step 1: open the order, drill four holes, make it', async () => {
    await openNewShop(page);
    await openFirstOrder(page);
    await drillFourHoles(page);
    await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
  });
  await test.step('Step 2: four times speed for ten seconds', async () => {
    await page.getByRole('radio', { name: 'Four times speed' }).click();
    await startCounting(page);
    // A fixed wait on purpose: the scenario watches the floor for ten seconds.
    await page.waitForTimeout(10_000);
  });
  expectSixtyFramesASecond(await frameTimes(page));
});

test('A late shop with four busy lines keeps 60 frames a second at four times speed', { tag: ['@plan-1.2'] }, async ({ page }) => {
  await recordFrames(page);
  await test.step('Step 1: open Kerf with the saved shop', async () => {
    await page.goto('/');
    await page.evaluate((save) => localStorage.setItem('kerf-save', save), JSON.stringify(lateShop()));
    await page.reload();
    await waitForFactory(page);
    await expect(page.getByLabel(/^Line 4: \d+ of \d+ packed$/)).toBeVisible();
  });
  await test.step('Step 2: four times speed for ten seconds', async () => {
    await page.getByRole('radio', { name: 'Four times speed' }).click();
    await startCounting(page);
    // A fixed wait on purpose: the scenario watches the floor for ten seconds.
    await page.waitForTimeout(10_000);
  });
  expectSixtyFramesASecond(await frameTimes(page));
});

test('Opening the bench and cutting never stalls a frame', { tag: ['@plan-1.3'] }, async ({ page }) => {
  await recordFrames(page);
  await openNewShop(page);
  const weight = page.getByLabel('Weight', { exact: true });
  await test.step('Step 1: open the order', async () => {
    await startCounting(page);
    const clicked = Date.now();
    await page.getByRole('button', { name: /^Order from Halden Aero/ }).click();
    await expect(weight).toHaveText('71.1 g');
    expect(Date.now() - clicked).toBeLessThanOrEqual(500);
  });
  await test.step('Step 2: drill four holes', async () => {
    for (const [x, y] of [[-17, 0], [0, 0], [17, 0], [0, 14]] as const) {
      const before = await weight.textContent();
      const clicked = Date.now();
      await clickPart(page, x, y);
      await expect(weight).not.toHaveText(before ?? '');
      expect(Date.now() - clicked, `cut at ${x}, ${y}`).toBeLessThanOrEqual(150);
    }
  });
  expect((await frameTimes(page)).slowest).toBeLessThanOrEqual(50);
});

test('Using the bench does not keep taking graphics memory', { tag: ['@plan-1.4'] }, async ({ page }) => {
  const weight = page.getByLabel('Weight', { exact: true });
  const benchShapes = () => page.evaluate(() => (window as unknown as { kerf: { graphicsMemory(): { bench: { geometries: number } } } }).kerf.graphicsMemory().bench.geometries);
  const pointerAway = () => page.mouse.move(1430, 890);
  await openNewShop(page);
  let afterOne = 0;
  await test.step('Step 1: open the order and drill one hole', async () => {
    await openFirstOrder(page);
    await clickPart(page, -17, 0);
    await expect(weight).not.toHaveText('71.1 g');
    await pointerAway();
    afterOne = await benchShapes();
  });
  await test.step('Step 2: sweep the pointer, drill, undo all, drill again', async () => {
    const left = await page.evaluate(() => (window as unknown as { kerf: { benchPoint(x: number, y: number): { x: number; y: number } } }).kerf.benchPoint(-35, 0));
    const right = await page.evaluate(() => (window as unknown as { kerf: { benchPoint(x: number, y: number): { x: number; y: number } } }).kerf.benchPoint(35, 0));
    for (let sweep = 0; sweep < 3; sweep++) {
      await page.mouse.move(left.x, left.y);
      await page.mouse.move(right.x, right.y, { steps: 30 });
      await page.mouse.move(left.x, left.y, { steps: 30 });
    }
    for (const [x, y] of [[0, 0], [17, 0], [0, 14]] as const) {
      const before = await weight.textContent();
      await clickPart(page, x, y);
      await expect(weight).not.toHaveText(before ?? '');
    }
    for (let undo = 0; undo < 4; undo++) await page.getByRole('button', { name: 'Undo' }).click();
    await expect(weight).toHaveText('71.1 g');
    await drillFourHoles(page);
    await expect(weight).toHaveText('66.1 g');
    await pointerAway();
  });
  const afterAll = await benchShapes();
  expect(Math.abs(afterAll - afterOne), `${afterOne} shapes after step 1, ${afterAll} after step 2`).toBeLessThanOrEqual(2);
});
