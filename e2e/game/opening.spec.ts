// Plan: e2e/game/plan.md, section 1
import { test, expect } from '@playwright/test';
import { drillFourHoles, openFirstOrder, openNewShop, waitForFactory } from './kerf.ts';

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
