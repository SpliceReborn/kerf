// Plan: e2e/game/plan.md, section 3
import { test, expect } from '@playwright/test';
import { drillFourHoles, openFirstOrder, openNewShop } from './kerf.ts';

test('The line makes, packs and ships the order, and the client pays', { tag: ['@plan-3.1'] }, async ({ page }) => {
  test.setTimeout(120_000);
  await openNewShop(page);
  await test.step('Steps 1-2: open the order and drill four holes', async () => {
    await openFirstOrder(page);
    await drillFourHoles(page);
  });
  await test.step('Step 3: make it on Line 1', async () => {
    await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
    await expect(page.getByRole('dialog', { name: 'Halden Aero' })).toBeHidden();
    await expect(page.getByLabel('Cash')).toHaveText('$577');
    await expect(page.getByLabel('Line 1: 0 of 8 packed')).toBeVisible();
  });
  await test.step('Step 4: run at four times speed until it ships', async () => {
    await page.getByRole('radio', { name: 'Four times speed' }).click();
    await expect(page.getByLabel('Line 1: 8 of 8 packed')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Shipping')).toBeVisible();
  });
  await expect(page.getByText('Halden Aero paid $207')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('On time. +1 reputation')).toBeVisible();
  await expect(page.getByLabel('Cash')).toHaveText('$783');
  await expect(page.getByText('Idle: pick an order')).toBeVisible();
});
