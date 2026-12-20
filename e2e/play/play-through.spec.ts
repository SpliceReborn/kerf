// A bot plays the shop for a few minutes at four times speed: it takes orders, drills a hole
// grid, makes repeat orders again and buys what it can afford. Not a scenario from the plan:
// it looks for faults that only show after the first order (errors in the console, an order
// that cannot be started, a line that stops). Runs when asked for, by path.
import { test, expect, type Page } from '@playwright/test';
import { clickPart, openShopWithoutTour, switchGuidesOff } from '../game/kerf.ts';
import { gridOfHoles } from '../../src/game/auto-program.ts';
import type { GameState } from '../../src/game/state.ts';

const playSeconds = Number(process.env.E2E_PLAY_SECONDS ?? 240);

const shop = (page: Page) => page.evaluate(() => (window as unknown as { kerf: { state(): GameState } }).kerf.state());

/** Opens the first order that is not a repeat, drills a grid that meets it, and makes it. */
async function designAndMake(page: Page, problems: string[]): Promise<boolean> {
  const state = await shop(page);
  const order = state.board.find((candidate) => !candidate.repeatCuts);
  if (!order || !state.lines.some((line) => !line.job)) return false;
  const card = page.getByRole('button', { name: /^Order from/ }).nth(state.board.indexOf(order));
  await card.click();
  const weight = page.getByLabel('Weight', { exact: true });
  await expect(weight).not.toHaveText('…');
  await switchGuidesOff(page);
  const tens = gridOfHoles(order.blank, order.minimumWall, 10);
  const sixes = gridOfHoles(order.blank, order.minimumWall, 6);
  const useTens = tens.length * 100 >= sixes.length * 36;
  await page.getByRole('button', { name: useTens ? 'Drill 10 mm' : 'Drill 6 mm' }).click();
  const make = page.getByRole('button', { name: /^Make \d+/ });
  for (const cut of useTens ? tens : sixes) {
    if (cut.kind !== 'hole') continue;
    await clickPart(page, cut.x, cut.y);
    // Stop as soon as the part passes: a real player would too.
    if (await make.isEnabled()) break;
  }
  try {
    await expect(make).toBeEnabled({ timeout: 8000 });
  } catch {
    const reason = (await page.locator('.make-reason').textContent()) ?? '';
    // Every line busy is fair: another order took the line while this one was drawn.
    if (!/busy/.test(reason)) problems.push(`${order.id} (${order.shape}, ${order.blank.material}) could not be made: ${reason}`);
    await page.getByRole('button', { name: 'Close the bench' }).click();
    return false;
  }
  await make.click();
  await expect(page.getByRole('dialog').filter({ has: page.locator('#bench-title') })).toBeHidden();
  return true;
}

/** Buys the first thing on offer that the shop can afford, by its button in the shop. */
async function buySomething(page: Page): Promise<string | null> {
  await page.getByRole('button', { name: 'Shop', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Shop' }).getByRole('heading', { name: 'Shop' })).toBeVisible();
  const offers = page.getByRole('complementary', { name: 'Shop' }).locator('button.buy:not(:disabled):not(.short)');
  let bought: string | null = null;
  if ((await offers.count()) > 0) {
    bought = await offers.first().getAttribute('aria-label');
    await offers.first().click();
  }
  await page.getByRole('button', { name: 'Close the shop' }).click();
  return bought;
}

test('a bot plays for a few minutes without a fault', async ({ page }) => {
  test.setTimeout((playSeconds + 120) * 1000);
  const errors: string[] = [];
  const problems: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await openShopWithoutTour(page);
  // A shop at level 6 with money to spend, so the few minutes cover four lines, mills, every
  // metal and the foreman, not only the first order.
  await page.evaluate(() => {
    const state = (window as unknown as { kerf: { state(): GameState } }).kerf.state();
    state.reputation = 26;
    // Enough for everything in the shop, the foreman and Line 4 included.
    state.cash = 150000;
  });
  const bought: string[] = [];
  for (let purchase = 0; purchase < 40; purchase++) {
    const item = await buySomething(page);
    if (!item) break;
    bought.push(item);
  }
  await page.getByRole('radio', { name: 'Four times speed' }).click();
  let made = 0;
  let madeAgain = 0;
  const end = Date.now() + playSeconds * 1000;
  while (Date.now() < end) {
    const again = page.getByRole('button', { name: /^Make again on Line/ });
    if ((await again.count()) > 0) {
      await again.first().click();
      madeAgain += 1;
    } else if (await designAndMake(page, problems)) {
      made += 1;
    }
    // A fixed pause on purpose: the bot looks at the shop about once a second.
    await page.waitForTimeout(1000);
  }
  const state = await shop(page);
  console.log(`made ${made} orders and ${madeAgain} again; bought ${bought.join(' | ')}; level reputation ${state.reputation}, cash ${Math.round(state.cash)}, delivered ${state.completedOrders}, late ${state.deliveries.filter((d) => d.late).length} of the last ${state.deliveries.length}`);
  expect(problems).toEqual([]);
  expect(errors).toEqual([]);
  expect(made + madeAgain).toBeGreaterThan(5);
  expect(state.completedOrders).toBeGreaterThan(3);
});
