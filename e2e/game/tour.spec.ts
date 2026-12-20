// Plan: e2e/game/plan.md, section 5
import { test, expect, type Page } from '@playwright/test';
import { clickPart, drillFourHoles, openFirstOrder, openNewShop, waitForFactory } from './kerf.ts';

const tour = (page: Page) => page.getByRole('region', { name: 'Tour' });

async function expectStep(page: Page, step: number, title: string, text: string): Promise<void> {
  const card = tour(page);
  await expect(card.getByText(`Step ${step} of 8`, { exact: true })).toBeVisible();
  await expect(card.getByRole('heading', { name: title })).toBeVisible();
  await expect(card.getByText(text, { exact: true })).toBeVisible();
}

const steps = {
  welcome: ['Welcome to Kerf', 'Clients send a metal blank and a weight limit. You drill it lighter, your line makes every copy, and the client pays. This tour takes you through your first order.'],
  open: ['Open your first order', 'Halden Aero wants 8 plates, each under 68 g. Click the order to put a plate on the bench.'],
  drill: ['Drill the plate', 'The plate weighs 71.1 g, 3.1 g too heavy. Click the plate to drill a 10 mm hole. Keep clear of the dashed rings: the client’s bolts go there.'],
  under: ['Get under the limit', 'Sculta cut the hole and weighed the part. Keep drilling until the weight is under 68 g.'],
  walls: ['Keep the walls strong', 'Holes too close together leave a thin wall, and the client refuses it. Keep the thinnest wall at 3 mm or more.'],
  make: ['Send it to the line', 'Click “Make 8 on Line 1”. The shop buys the aluminium and Line 1 starts cutting.'],
  watch: ['Watch your line', 'Line 1 saws, drills, checks and packs each plate, then a truck delivers them. To wait less, click “Four times speed”.'],
  paid: ['Paid: now grow the shop', 'Spend your cash in the Shop on bigger drills, faster machines and more lines. Deliver on time to reach the next level.'],
} as const;

/** A new shop with the tour taken to step 3: started, and the first order on the bench. */
async function tourOnTheBench(page: Page): Promise<void> {
  await openNewShop(page);
  await tour(page).getByRole('button', { name: 'Start the tour' }).click();
  await openFirstOrder(page);
  await expectStep(page, 3, ...steps.drill);
}

/** Continues from step 3 to step 6: four holes drilled and the walls step read. */
async function tourAtMake(page: Page): Promise<void> {
  await drillFourHoles(page);
  await expectStep(page, 5, ...steps.walls);
  await tour(page).getByRole('button', { name: 'Next' }).click();
  await expectStep(page, 6, ...steps.make);
}

test('A first visit is walked from the welcome to the bench', { tag: ['@plan-5.1'] }, async ({ page }) => {
  await test.step('Step 1: open Kerf', async () => {
    await openNewShop(page);
    await expectStep(page, 1, ...steps.welcome);
    await expect(tour(page).getByRole('button', { name: 'Start the tour' })).toBeVisible();
    await expect(tour(page).getByRole('button', { name: 'Skip tour' })).toBeVisible();
  });
  await test.step('Step 2: start the tour', async () => {
    await tour(page).getByRole('button', { name: 'Start the tour' }).click();
    await expectStep(page, 2, ...steps.open);
    await expect(page.getByRole('button', { name: /^Order from Halden Aero/ })).toHaveAttribute('data-tour-ring', '');
  });
  await test.step('Step 3: open the order', async () => {
    await openFirstOrder(page);
  });
  await expectStep(page, 3, ...steps.drill);
});

test('On the bench the tour follows the cuts to the Make button', { tag: ['@plan-5.2'] }, async ({ page }) => {
  await tourOnTheBench(page);
  await test.step('Step 1: drill 17 mm left of centre', async () => {
    await clickPart(page, -17, 0);
    await expectStep(page, 4, ...steps.under);
    await expect(page.getByRole('region', { name: 'Weight gauge' })).toHaveAttribute('data-tour-ring', '');
  });
  await test.step('Step 2: drill the other three holes', async () => {
    for (const [x, y] of [[0, 0], [17, 0], [0, 14]] as const) {
      const before = await page.getByLabel('Weight', { exact: true }).textContent();
      await clickPart(page, x, y);
      await expect(page.getByLabel('Weight', { exact: true })).not.toHaveText(before ?? '');
    }
    await expect(page.getByLabel('Weight', { exact: true })).toHaveText('66.1 g');
    await expectStep(page, 5, ...steps.walls);
    await expect(tour(page).getByRole('button', { name: 'Next' })).toBeVisible();
  });
  await test.step('Step 3: click Next', async () => {
    await tour(page).getByRole('button', { name: 'Next' }).click();
  });
  await expectStep(page, 6, ...steps.make);
  await expect(page.getByRole('button', { name: 'Make 8 on Line 1' })).toHaveAttribute('data-tour-ring', '');
});

test('The tour waits for the line, then ends at the Shop when the client pays', { tag: ['@plan-5.3'] }, async ({ page }) => {
  test.setTimeout(150_000);
  await tourOnTheBench(page);
  await tourAtMake(page);
  await test.step('Step 1: make the order', async () => {
    await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
    await expect(page.getByRole('dialog', { name: 'Halden Aero' })).toBeHidden();
    await expectStep(page, 7, ...steps.watch);
    await expect(tour(page).getByRole('button', { name: 'Got it' })).toBeVisible();
  });
  await test.step('Step 2: got it, four times speed, wait for the payment', async () => {
    await tour(page).getByRole('button', { name: 'Got it' }).click();
    await page.getByRole('radio', { name: 'Four times speed' }).click();
    await expect(tour(page)).toBeHidden();
    await expect(page.getByText('Halden Aero paid $207')).toBeVisible({ timeout: 90_000 });
    await expectStep(page, 8, ...steps.paid);
    await expect(page.getByRole('button', { name: 'Shop', exact: true })).toHaveAttribute('data-tour-ring', '');
  });
  await test.step('Step 3: open the shop', async () => {
    await page.getByRole('button', { name: 'Shop', exact: true }).click();
  });
  await expect(page.getByRole('complementary', { name: 'Shop' })).toBeVisible();
  await expect(tour(page)).toBeHidden();
  await page.reload();
  await waitForFactory(page);
  await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible();
  await expect(tour(page)).toBeHidden();
});

test('Skipping the tour ends it for good and leaves the tip on the first order', { tag: ['@plan-5.4'] }, async ({ page }) => {
  const tip = page.getByText('Start here: open this order');
  await test.step('Step 1: open Kerf', async () => {
    await openNewShop(page);
    await expectStep(page, 1, ...steps.welcome);
  });
  await test.step('Step 2: tab to Skip tour and press Enter', async () => {
    const skip = tour(page).getByRole('button', { name: 'Skip tour' });
    for (let presses = 0; presses < 60; presses++) {
      if (await skip.evaluate((button) => button === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(tour(page)).toBeHidden();
    await expect(tip).toBeVisible();
  });
  await test.step('Step 3: reload', async () => {
    await page.reload();
    await waitForFactory(page);
  });
  await expect(tip).toBeVisible();
  await expect(tour(page)).toBeHidden();
});

test('Closing the bench takes the tour back to the order', { tag: ['@plan-5.5'] }, async ({ page }) => {
  await tourOnTheBench(page);
  await test.step('Step 1: close the bench', async () => {
    await page.getByRole('button', { name: 'Close the bench' }).click();
  });
  await expectStep(page, 2, ...steps.open);
});

test('Coming back to a line at work resumes the tour there', { tag: ['@plan-5.6'] }, async ({ page }) => {
  await tourOnTheBench(page);
  await tourAtMake(page);
  await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
  await expectStep(page, 7, ...steps.watch);
  await test.step('Step 1: reload after five seconds', async () => {
    // A fixed wait on purpose: the scenario is about coming back after time has passed.
    await page.waitForTimeout(5000);
    await page.reload();
    await waitForFactory(page);
  });
  await expectStep(page, 7, ...steps.watch);
});

test('"Show the tour" starts it again from the welcome', { tag: ['@plan-5.7'] }, async ({ page }) => {
  await openNewShop(page);
  await tour(page).getByRole('button', { name: 'Skip tour' }).click();
  await expect(tour(page)).toBeHidden();
  await test.step('Step 1: click Settings, then Show the tour', async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Show the tour' }).click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
  });
  await expectStep(page, 1, ...steps.welcome);
  await expect(page.getByText('Start here: open this order')).toBeHidden();
});

test('A wall that is too thin keeps the tour on step 5 until it is fixed', { tag: ['@plan-5.8'] }, async ({ page }) => {
  await tourOnTheBench(page);
  const weight = page.getByLabel('Weight', { exact: true });
  const make = page.getByRole('button', { name: 'Make 8 on Line 1' });
  const cutAt = async (x: number, y: number) => {
    const before = await weight.textContent();
    await clickPart(page, x, y);
    await expect(weight).not.toHaveText(before ?? '');
  };
  await test.step('Step 1: three holes, two of them too close', async () => {
    await cutAt(-6, 0);
    await cutAt(6, 0);
    await cutAt(0, 14);
    await expect(page.getByLabel('Thinnest wall')).toHaveText('2.0 mm');
    await expect(make).toBeDisabled();
    await expectStep(page, 5, 'Keep the walls strong', 'The red line marks a wall thinner than 3 mm, and the client refuses that. Choose “Erase”, click a hole next to the red line, then drill it further away.');
    await expect(tour(page).getByRole('button', { name: 'Next' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Wall gauge' })).toHaveAttribute('data-tour-ring', '');
  });
  await test.step('Step 2: erase one of the close holes', async () => {
    await page.getByRole('button', { name: 'Erase' }).click();
    await cutAt(6, 0);
    await expectStep(page, 4, ...steps.under);
  });
  await test.step('Step 3: drill it further away', async () => {
    await page.getByRole('button', { name: 'Drill 10 mm' }).click();
    await cutAt(17, 0);
    await expectStep(page, 5, ...steps.walls);
  });
  await test.step('Step 4: click Next', async () => {
    await tour(page).getByRole('button', { name: 'Next' }).click();
  });
  await expectStep(page, 6, ...steps.make);
  await expect(make).toBeEnabled();
});

test('A part cut in two keeps the tour on step 5, with the bench\'s own reason', { tag: ['@plan-5.9'] }, async ({ page }) => {
  await tourOnTheBench(page);
  await tourAtMake(page);
  const weight = page.getByLabel('Weight', { exact: true });
  const make = page.getByRole('button', { name: 'Make 8 on Line 1' });
  await test.step('Step 1: a column of holes from the bottom edge to the top edge', async () => {
    for (const y of [7, -8, -16, -24, 21, 26]) {
      const before = await weight.textContent();
      await clickPart(page, 0, y);
      await expect(weight).not.toHaveText(before ?? '');
    }
    await expect(page.getByText('The part falls apart')).toBeVisible();
    await expect(make).toBeDisabled();
    await expectStep(page, 5, 'Not ready to make yet', 'A cut splits the part in two. “Make 8 on Line 1” can be clicked once that is solved.');
    await expect(tour(page).getByRole('button', { name: 'Next' })).toHaveCount(0);
  });
  await test.step('Step 2: Undo twice', async () => {
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Undo' }).click();
  });
  await expectStep(page, 6, ...steps.make);
  await expect(make).toBeEnabled();
});
