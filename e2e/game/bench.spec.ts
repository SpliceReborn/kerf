// Plan: e2e/game/plan.md, section 2
import { test, expect } from '@playwright/test';
import { clickPart, drillFourHoles, openFirstOrder, openNewShop } from './kerf.ts';

test.beforeEach(async ({ page }) => {
  await openNewShop(page);
});

test('Drilling under the weight limit lets the order start', { tag: ['@plan-2.1'] }, async ({ page }) => {
  const make = page.getByRole('button', { name: 'Make 8 on Line 1' });
  await test.step('Step 1: open the order', async () => {
    await openFirstOrder(page);
    await expect(page.getByText('3.1 g over: cut more')).toBeVisible();
    await expect(make).toBeDisabled();
    await expect(page.getByText('Over the weight limit')).toBeVisible();
  });
  await test.step('Step 2: drill four 10 mm holes', async () => {
    await expect(page.getByRole('button', { name: 'Drill 10 mm' })).toHaveAttribute('aria-pressed', 'true');
    await drillFourHoles(page);
  });
  await test.step('Step 3: read the gauges', async () => {
    await expect(page.getByLabel('Weight', { exact: true })).toHaveText('66.1 g');
    await expect(page.getByText('1.9 g under: +$1.72 a part')).toBeVisible();
    await expect(page.getByLabel('Thinnest wall')).toHaveText('4.0 mm');
    await expect(page.getByLabel('Profit for the order')).toHaveText('$183');
  });
  await expect(make).toBeEnabled();
});

test('A cut inside a bolt hole’s dashed ring is refused', { tag: ['@plan-2.2'] }, async ({ page }) => {
  await openFirstOrder(page);
  await test.step('Step 1: drill inside the bottom-left ring', async () => {
    await clickPart(page, -30, -16);
  });
  await expect(page.getByText('Keep clear of the dashed rings: the client’s bolts need them')).toBeVisible();
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText('71.1 g');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('Two holes too close together leave a wall that is too thin', { tag: ['@plan-2.3'] }, async ({ page }) => {
  await openFirstOrder(page);
  await test.step('Step 1: drill two holes 12 mm apart', async () => {
    await clickPart(page, -6, 0);
    await expect(page.getByLabel('Weight', { exact: true })).toHaveText('69.9 g');
    await clickPart(page, 6, 0);
  });
  await expect(page.getByLabel('Thinnest wall')).toHaveText('2.0 mm');
  await expect(page.getByText('Under 3 mm: too thin')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make 8 on Line 1' })).toBeDisabled();
  await expect(page.getByText('A wall is thinner than the minimum')).toBeVisible();
});

test('Mirroring drills both sides at once, and Undo takes the pair back', { tag: ['@plan-2.4'] }, async ({ page }) => {
  await openFirstOrder(page);
  await test.step('Step 1: mirror and drill once', async () => {
    await page.getByRole('button', { name: 'Mirror left to right' }).click();
    await clickPart(page, -17, 0);
    await expect(page.getByLabel('Weight', { exact: true })).toHaveText('68.6 g');
  });
  await test.step('Step 2: undo', async () => {
    await page.getByRole('button', { name: 'Undo' }).click();
  });
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText('71.1 g');
});

test('Pockets wait for a mill', { tag: ['@plan-2.5'] }, async ({ page }) => {
  await openFirstOrder(page);
  await test.step('Step 1: choose Pocket', async () => {
    await page.getByRole('button', { name: 'Pocket', exact: true }).click();
  });
  await expect(page.getByText('Needs a mill on a line')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Drill 10 mm' })).toHaveAttribute('aria-pressed', 'true');
});

test('Opening the bench starts with the 10 mm drill and mirroring off', { tag: ['@plan-2.6'] }, async ({ page }) => {
  const pressed = (name: string) => expect(page.getByRole('button', { name, exact: true }));
  await openFirstOrder(page);
  await test.step('Step 1: choose mirroring and the 6 mm drill', async () => {
    await page.getByRole('button', { name: 'Mirror left to right' }).click();
    await page.getByRole('button', { name: 'Drill 6 mm' }).click();
    await pressed('Mirror left to right').toHaveAttribute('aria-pressed', 'true');
    await pressed('Drill 6 mm').toHaveAttribute('aria-pressed', 'true');
  });
  await test.step('Step 2: close the bench and open the order again', async () => {
    await page.getByRole('button', { name: 'Close the bench' }).click();
    await openFirstOrder(page);
  });
  await pressed('Drill 10 mm').toHaveAttribute('aria-pressed', 'true');
  await pressed('Mirror left to right').toHaveAttribute('aria-pressed', 'false');
  await pressed('Mirror top to bottom').toHaveAttribute('aria-pressed', 'false');
});

test('Undo takes a cut back and Redo puts it back', { tag: ['@plan-2.7'] }, async ({ page }) => {
  await openFirstOrder(page);
  const weight = page.getByLabel('Weight', { exact: true });
  const undo = page.getByRole('button', { name: 'Undo' });
  const redo = page.getByRole('button', { name: 'Redo' });
  await test.step('Step 1: nothing to undo or redo yet', async () => {
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
  });
  await test.step('Step 2: drill the centre', async () => {
    await clickPart(page, 0, 0);
    await expect(weight).toHaveText('69.9 g');
    await expect(undo).toBeEnabled();
    await expect(redo).toBeDisabled();
  });
  await test.step('Step 3: Undo', async () => {
    await undo.click();
    await expect(weight).toHaveText('71.1 g');
    await expect(redo).toBeEnabled();
  });
  await test.step('Step 4: Redo', async () => {
    await redo.click();
    await expect(weight).toHaveText('69.9 g');
    await expect(redo).toBeDisabled();
  });
  await test.step('Step 5: Undo, then a new cut', async () => {
    await undo.click();
    await expect(weight).toHaveText('71.1 g');
    await clickPart(page, -17, 0);
  });
  await expect(weight).toHaveText('69.9 g');
  await expect(redo).toBeDisabled();
});

test('An order open on the bench does not leave the board', { tag: ['@plan-2.8'] }, async ({ page }) => {
  await openFirstOrder(page);
  await drillFourHoles(page);
  // The order's time on the board runs out in two seconds.
  await page.evaluate(() => {
    const shop = (window as unknown as { kerf: { state(): { time: number; board: Array<{ id: string; expiresAt: number }> } } }).kerf.state();
    shop.board.find((order) => order.id === 'order-first')!.expiresAt = shop.time + 2;
  });
  await test.step('Step 1: wait five seconds on the bench', async () => {
    // A fixed wait on purpose: the scenario is about time passing with the bench open.
    await page.waitForTimeout(5000);
  });
  await test.step('Step 2: make it', async () => {
    await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
  });
  await expect(page.getByRole('dialog', { name: 'Halden Aero' })).toBeHidden();
  await expect(page.getByLabel('Line 1: 0 of 8 packed')).toBeVisible();
});

test('The first time a line has a mill, the bench points at "Pocket"', { tag: ['@plan-2.9'] }, async ({ page }) => {
  await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
  await page.evaluate(() => {
    (window as unknown as { kerf: { state(): { lines: Array<{ hasMill: boolean }> } } }).kerf.state().lines[0]!.hasMill = true;
  });
  const tip = page.getByRole('complementary', { name: 'New tool' });
  await test.step('Step 1: open the order', async () => {
    await openFirstOrder(page);
    await expect(tip.getByText('New tool: Pocket')).toBeVisible();
    await expect(tip.getByText('Your line has a mill. Choose “Pocket” and drag across the part: a pocket takes off far more than a hole, and takes the mill longer.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pocket' })).toHaveAttribute('data-tip-ring', '');
    // The note is clear of the part: a hole can be drilled while it shows.
    await clickPart(page, 0, 0);
    await expect(page.getByLabel('Weight', { exact: true })).toHaveText('69.9 g');
    await expect(tip).toBeVisible();
  });
  await test.step('Step 2: Got it', async () => {
    await tip.getByRole('button', { name: 'Got it' }).click();
    await expect(tip).toBeHidden();
    await expect(page.getByRole('button', { name: 'Pocket' })).not.toHaveAttribute('data-tip-ring');
  });
  await test.step('Step 3: close the bench and open the order again', async () => {
    await page.getByRole('button', { name: 'Close the bench' }).click();
    await page.getByRole('button', { name: /^Order from Halden Aero/ }).click();
  });
  // The hole drilled in step 1 was kept as a draft.
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText('69.9 g');
  await expect(tip).toBeHidden();
});

test('The bench takes the keyboard while it is open, and gives it back to the order’s card', { tag: ['@plan-2.11'] }, async ({ page }) => {
  const card = page.getByRole('button', { name: /^Order from Halden Aero/ });
  const bench = page.getByRole('dialog', { name: 'Halden Aero' });
  await test.step('Step 1: open the order with the keyboard', async () => {
    await card.focus();
    await page.keyboard.press('Enter');
    await expect(bench).toBeVisible();
    await expect(bench).toBeFocused();
    await expect(page.locator('.floor')).toHaveAttribute('inert', '');
  });
  await test.step('Step 2: Escape', async () => {
    await page.keyboard.press('Escape');
  });
  await expect(bench).toBeHidden();
  await expect(page.locator('.floor')).not.toHaveAttribute('inert');
  await expect(card).toBeFocused();
});

test('The part can be drilled and erased with the keyboard alone', { tag: ['@plan-2.10'] }, async ({ page }) => {
  await openFirstOrder(page);
  const weight = page.getByLabel('Weight', { exact: true });
  await test.step('Step 1: focus the part and press Enter', async () => {
    await page.getByRole('application', { name: 'The part: arrow keys aim, Enter cuts, Delete erases' }).focus();
    await page.keyboard.press('Enter');
    await expect(weight).toHaveText('69.9 g');
  });
  await test.step('Step 2: aim 17 mm to the left and press Enter', async () => {
    for (let press = 0; press < 3; press++) await page.keyboard.press('Shift+ArrowLeft');
    for (let press = 0; press < 2; press++) await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await expect(weight).toHaveText('68.6 g');
  });
  await test.step('Step 3: Delete', async () => {
    await page.keyboard.press('Delete');
  });
  await expect(weight).toHaveText('69.9 g');
});
