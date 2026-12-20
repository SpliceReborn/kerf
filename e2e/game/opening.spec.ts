// Plan: e2e/game/plan.md, section 1
import { test, expect, type Page } from '@playwright/test';
import { addRepeatOrders, drillFourHoles, openFirstOrder, openNewShop, openShopWithoutTour, waitForFactory } from './kerf.ts';

test('A first visit builds the factory and offers one order to start with', { tag: ['@plan-1.1'] }, async ({ page }) => {
  await test.step('Step 1: open Kerf', async () => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole('heading', { name: 'KERF' })).toBeVisible();
    await waitForFactory(page);
  });
  await test.step('Step 2: the cash, level and first order', async () => {
    await expect(page.getByLabel('Cash')).toHaveText('$600');
    await expect(page.getByText('Level 1', { exact: true })).toBeVisible();
    const board = page.getByRole('region', { name: 'Orders' });
    await expect(board.getByRole('button', { name: /^Order from/ })).toHaveCount(1);
    await expect(board.getByRole('button', { name: 'Order from Halden Aero: 8 plates' })).toBeVisible();
    const tour = page.getByRole('region', { name: 'Tour' });
    await expect(tour.getByText('Step 1 of 8', { exact: true })).toBeVisible();
    await expect(tour.getByRole('heading', { name: 'Welcome to Kerf' })).toBeVisible();
    await expect(page.getByText(/\d+ models, \d+ parts, [\d,]+ triangles: built by Sculta in your browser/)).toBeVisible();
  });
});

test('Coming back finds the shop as it was left', { tag: ['@plan-1.2'] }, async ({ page }) => {
  await test.step('Step 1: start the Halden Aero order', async () => {
    await openNewShop(page);
    await openFirstOrder(page);
    await drillFourHoles(page);
    await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
    await expect(page.getByLabel('Cash')).toHaveText('$577');
  });
  await test.step('Step 2: reload after five seconds', async () => {
    // A fixed wait on purpose: the scenario is about coming back after time has passed.
    await page.waitForTimeout(5000);
    await page.reload();
    await waitForFactory(page);
  });
  await expect(page.getByLabel('Cash')).toHaveText('$577');
  await expect(page.getByLabel(/^Line 1: \d of 8 packed$/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Order from Halden Aero/ })).toHaveCount(0);
});

test('After ten minutes away the shop has finished the order and says so', { tag: ['@plan-1.3'] }, async ({ page }) => {
  await openNewShop(page);
  await openFirstOrder(page);
  await drillFourHoles(page);
  await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
  await expect(page.getByLabel('Cash')).toHaveText('$577');
  const away = page.getByRole('dialog', { name: 'While you were away' });
  await test.step('Step 1: come back ten minutes later', async () => {
    await comeBackLater(page, 10);
    await expect(away).toBeVisible();
    await expect(away.getByText('The shop kept working for 10 minutes.')).toBeVisible();
    for (const [label, value] of [['Orders delivered', '1'], ['Cash', '+$207'], ['Reputation', '+1']] as const) {
      await expect(away.locator('.away-row', { hasText: label }).locator('dd')).toHaveText(value);
    }
  });
  await test.step('Step 2: carry on', async () => {
    await away.getByRole('button', { name: 'Carry on' }).click();
    await expect(away).toBeHidden();
  });
  await expect(page.getByLabel('Cash')).toHaveText('$783');
  await expect(page.getByText('Idle: pick an order')).toBeVisible();
  await expect(page.getByText(/Halden Aero paid/)).toHaveCount(0);
});

/** Runs before the game on the next load: moves the save Kerf writes as it closes into the past. */
async function comeBackLater(page: Page, minutes: number): Promise<void> {
  await page.addInitScript((away) => {
    const saved = localStorage.getItem('kerf-save');
    if (!saved || sessionStorage.getItem('moved-back')) return;
    const shop = JSON.parse(saved) as { savedAt: number };
    shop.savedAt -= away * 60 * 1000;
    localStorage.setItem('kerf-save', JSON.stringify(shop));
    sessionStorage.setItem('moved-back', 'yes');
  }, minutes);
  await page.reload();
  await waitForFactory(page);
}

test('After time away with nothing in production, one line says the board has changed', { tag: ['@plan-1.5'] }, async ({ page }) => {
  await openShopWithoutTour(page);
  await test.step('Step 1: come back ten minutes later', async () => {
    await comeBackLater(page, 10);
  });
  await expect(page.getByText('New orders came in: the board has changed')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'While you were away' })).toHaveCount(0);
  await expect(page.getByLabel('Cash')).toHaveText('$600');
});

/** A test browser cannot switch tabs for ten minutes: the page is told it is hidden, its clock is moved on, and it is told it shows again. */
async function hideTabFor(page: Page, minutes: number): Promise<void> {
  await page.evaluate((away) => {
    const tell = (state: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    tell('hidden');
    const clock = Date.now.bind(Date);
    Date.now = () => clock() + away * 60 * 1000;
    tell('visible');
  }, minutes);
}

test('With the bench open, Escape closes the "While you were away" dialog and not the bench', { tag: ['@plan-1.7'] }, async ({ page }) => {
  await openNewShop(page);
  await openFirstOrder(page);
  await drillFourHoles(page);
  await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
  await expect(page.getByLabel('Cash')).toHaveText('$577');
  await addRepeatOrders(page, 1);
  await page.getByRole('button', { name: /^Order from Halden Aero: 12 plates/ }).click();
  const bench = page.getByRole('dialog', { name: 'Halden Aero' });
  await expect(bench).toBeVisible();
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText('66.1 g');
  const away = page.getByRole('dialog', { name: 'While you were away' });
  await test.step('Step 1: hide the tab and show it ten minutes later', async () => {
    await hideTabFor(page, 10);
    await expect(away).toBeVisible();
  });
  await test.step('Step 2: Escape', async () => {
    await page.keyboard.press('Escape');
  });
  await expect(away).toBeHidden();
  await expect(bench).toBeVisible();
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText('66.1 g');
});

test('A tab hidden for ten minutes is worked through when it shows again', { tag: ['@plan-1.6'] }, async ({ page }) => {
  await openNewShop(page);
  await openFirstOrder(page);
  await drillFourHoles(page);
  await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
  await expect(page.getByLabel('Cash')).toHaveText('$577');
  const away = page.getByRole('dialog', { name: 'While you were away' });
  await test.step('Step 1: hide the tab and show it ten minutes later', async () => {
    // A test browser cannot switch tabs for ten minutes: the page is told it is hidden, its
    // clock is moved on, and it is told it shows again.
    await page.evaluate(() => {
      const tell = (state: 'hidden' | 'visible') => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
        document.dispatchEvent(new Event('visibilitychange'));
      };
      tell('hidden');
      const clock = Date.now.bind(Date);
      Date.now = () => clock() + 10 * 60 * 1000;
      tell('visible');
    });
    await expect(away).toBeVisible();
    for (const [label, value] of [['Orders delivered', '1'], ['Cash', '+$207']] as const) {
      await expect(away.locator('.away-row', { hasText: label }).locator('dd')).toHaveText(value);
    }
  });
  await test.step('Step 2: carry on', async () => {
    await away.getByRole('button', { name: 'Carry on' }).click();
  });
  await expect(page.getByLabel('Cash')).toHaveText('$783');
  await expect(page.getByText('Idle: pick an order')).toBeVisible();
});

test('If the factory cannot be built, Kerf says why and offers to reload', { tag: ['@plan-1.4'] }, async ({ page }) => {
  // Sculta's engine file never arrives.
  await page.route('**/*.wasm*', (route) => route.abort());
  await test.step('Step 1: open Kerf', async () => {
    await page.goto('/');
  });
  const problem = page.getByRole('alert');
  await expect(problem.getByRole('heading', { name: 'Kerf could not start' })).toBeVisible({ timeout: 30_000 });
  await expect(problem.getByText('Sculta, the engine that cuts every part, did not load. Check the connection, then reload.')).toBeVisible();
  await expect(problem.getByRole('button', { name: 'Reload' })).toBeFocused();
  await expect(page.getByText('Sculta is building the factory')).toHaveCount(0);
});
