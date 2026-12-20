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

test('A dot on "Shop" says something new can be bought', { tag: ['@plan-4.3'] }, async ({ page }) => {
  const shopButton = page.getByRole('button', { name: 'Shop', exact: true });
  await test.step('Step 1: no dot while the tour runs', async () => {
    await expect(page.getByRole('region', { name: 'Tour' })).toBeVisible();
    await expect(shopButton).not.toHaveClass(/has-news/);
  });
  await test.step('Step 2: skip the tour', async () => {
    await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
    await expect(shopButton).toHaveClass(/has-news/);
    await expect(shopButton).toHaveAccessibleDescription('Something new can be bought');
  });
  await test.step('Step 3: open and close the shop', async () => {
    await shopButton.click();
    await page.getByRole('button', { name: 'Close the shop' }).click();
  });
  await expect(shopButton).not.toHaveClass(/has-news/);
  await expect(shopButton).toHaveAccessibleDescription('');
});

test('Escape closes the shop', { tag: ['@plan-4.4'] }, async ({ page }) => {
  await page.getByRole('button', { name: 'Shop', exact: true }).click();
  const shop = page.getByRole('complementary', { name: 'Shop' });
  await expect(shop).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(shop).toBeHidden();
});
