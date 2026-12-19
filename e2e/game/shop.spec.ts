// Plan: e2e/game/plan.md, section 4
import { test, expect } from '@playwright/test';
import { openNewShop } from './kerf.ts';

test.beforeEach(async ({ page }) => {
  await openNewShop(page);
});

test('Upgrades above the shop’s level are locked', { tag: ['@plan-4.1'] }, async ({ page }) => {
  await test.step('Step 1: open the shop', async () => {
    await page.getByRole('button', { name: 'Shop', exact: true }).click();
  });
  const shop = page.getByRole('complementary', { name: 'Shop' });
  await expect(shop.getByRole('button', { name: 'Add a mill: needs level 2' })).toBeDisabled();
  await expect(shop.getByRole('button', { name: 'Line 2: needs level 2' })).toBeDisabled();
  await expect(shop.getByRole('button', { name: '16 mm drill: $450' })).toBeEnabled();
});

test('Buying the 16 mm drill takes the money and unlocks the tool', { tag: ['@plan-4.2'] }, async ({ page }) => {
  await test.step('Step 1: buy the 16 mm drill', async () => {
    await page.getByRole('button', { name: 'Shop', exact: true }).click();
    await page.getByRole('button', { name: '16 mm drill: $450' }).click();
    await expect(page.getByText('Bought')).toBeVisible();
    await expect(page.getByLabel('Cash')).toHaveText('$150');
  });
  await test.step('Step 2: open the order on the bench', async () => {
    await page.getByRole('button', { name: 'Close the shop' }).click();
    await page.getByRole('button', { name: /^Order from Halden Aero/ }).click();
  });
  await page.getByRole('button', { name: 'Drill 16 mm' }).click();
  await expect(page.getByRole('button', { name: 'Drill 16 mm' })).toHaveAttribute('aria-pressed', 'true');
});
