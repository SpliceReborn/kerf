// Plan: e2e/game/plan.md, section 3
import { test, expect } from '@playwright/test';
import { addRepeatOrders, drillFourHoles, openFirstOrder, openNewShop, openShopWithoutTour } from './kerf.ts';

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

test('A repeat order is made again with one click', { tag: ['@plan-3.2'] }, async ({ page }) => {
  await openShopWithoutTour(page);
  await addRepeatOrders(page, 2);
  const board = page.getByRole('region', { name: 'Orders' });
  const makeAgain = board.getByRole('button', { name: /^Make again on Line 1/ });
  await test.step('Step 1: two repeat orders, each with "Make again"', async () => {
    await expect(board.getByRole('img', { name: 'Repeat order' })).toHaveCount(2);
    await expect(makeAgain).toHaveCount(2);
  });
  await test.step('Step 2: make the first again', async () => {
    await makeAgain.first().click();
    await expect(page.getByText('Line 1 is cutting')).toBeVisible();
    await expect(page.getByText('Halden Aero: 12 plates, as last time')).toBeVisible();
    await expect(board.getByRole('img', { name: 'Repeat order' })).toHaveCount(1);
    await expect(page.getByLabel('Cash')).toHaveText('$565');
    await expect(page.getByLabel('Line 1: 0 of 12 packed')).toBeVisible();
  });
  const waiting = board.getByRole('button', { name: /^Every line is busy/ });
  await expect(waiting).toHaveCount(1);
  await expect(waiting).toBeDisabled();
});

test('The foreman starts a repeat order on an idle line, and says so', { tag: ['@plan-3.3'] }, async ({ page }) => {
  await openShopWithoutTour(page);
  await page.evaluate(() => (window as unknown as { kerf: { state(): { owned: string[] } } }).kerf.state().owned.push('foreman'));
  await test.step('Step 1: a repeat order arrives', async () => {
    await addRepeatOrders(page, 1);
  });
  await expect(page.getByText('The foreman started Line 1')).toBeVisible();
  await expect(page.getByText('Halden Aero: 12 plates, as last time')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Orders' }).getByRole('img', { name: 'Repeat order' })).toHaveCount(0);
  await expect(page.getByLabel('Line 1: 0 of 12 packed')).toBeVisible();
});

test('A repeat order that would be late says so on its button', { tag: ['@plan-3.4'] }, async ({ page }) => {
  await openShopWithoutTour(page);
  await addRepeatOrders(page, 1);
  // Due 20 seconds after it starts: Line 1 needs about a minute for 12 plates.
  await page.evaluate(() => {
    const shop = (window as unknown as { kerf: { state(): { board: Array<{ id: string; allowedSeconds: number }> } } }).kerf.state();
    shop.board.find((order) => order.id === 'repeat-spec-0')!.allowedSeconds = 20;
  });
  const late = page.getByRole('region', { name: 'Orders' }).getByRole('button', { name: /^Late on Line 1: paid 60%/ });
  await test.step('Step 1: the button warns', async () => {
    await expect(late).toBeEnabled();
    await expect(late).toHaveClass(/late/);
  });
  await test.step('Step 2: start it anyway', async () => {
    await late.click();
  });
  await expect(page.getByText('Line 1 is cutting')).toBeVisible();
  await expect(page.getByLabel('Line 1: 0 of 12 packed')).toBeVisible();
});
