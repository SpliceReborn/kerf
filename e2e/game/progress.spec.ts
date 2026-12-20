// Plan: e2e/game/plan.md, section 8
import { test, expect } from '@playwright/test';
import { openShopWithoutTour } from './kerf.ts';

test('The level opens what the next levels need and bring, and the last deliveries', { tag: ['@plan-8.1'] }, async ({ page }) => {
  await openShopWithoutTour(page);
  const panel = page.getByRole('dialog', { name: 'Level 1' });
  await test.step('Step 1: click the level', async () => {
    await page.getByRole('button', { name: /Level 1$/ }).click();
    await expect(panel).toBeVisible();
    await expect(panel.getByText('Reputation 0 of 3 for level 2.')).toBeVisible();
    const levelTwo = panel.getByRole('listitem').filter({ hasText: 'Level 2' });
    await expect(levelTwo.getByText('3 reputation')).toBeVisible();
    await expect(levelTwo.getByText('Mill, Line 2, Drill Mk II, orders for links')).toBeVisible();
    await expect(panel.getByText('None yet. Open an order on the board to make your first.')).toBeVisible();
  });
  await test.step('Step 2: Escape', async () => {
    await page.keyboard.press('Escape');
  });
  await expect(panel).toBeHidden();
});

test('Reaching a level says what it brings', { tag: ['@plan-8.2'] }, async ({ page }) => {
  await openShopWithoutTour(page);
  await test.step('Step 1: the reputation reaches 3', async () => {
    await page.evaluate(() => {
      (window as unknown as { kerf: { state(): { reputation: number } } }).kerf.state().reputation = 3;
    });
  });
  await expect(page.getByText('Now in the shop: Mill, Line 2, Drill Mk II. New orders: links')).toBeVisible();
  await expect(page.getByRole('button', { name: /Level 2$/ })).toBeVisible();
});
