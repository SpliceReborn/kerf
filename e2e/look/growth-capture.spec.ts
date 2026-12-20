// Not a behaviour check: a grown shop (two lines, mills, slots, isogrid, brass) for judging the
// look. Cash and reputation are set directly; everything bought goes through the interface.
import { test, expect, type Page } from '@playwright/test';
import { gridOfHoles } from '../../src/game/auto-program.ts';
import type { Order } from '../../src/game/orders.ts';

const folder = process.env.E2E_LOOK_DIR ?? 'test-results/look';

type Kerf = { kerf: { state(): { reputation: number; cash: number; board: Order[] }; benchPoint(x: number, y: number): { x: number; y: number } } };

async function clickPart(page: Page, x: number, y: number): Promise<void> {
  const point = await page.evaluate(([px, py]) => (window as unknown as Kerf).kerf.benchPoint(px!, py!), [x, y]);
  await page.mouse.click(point.x, point.y);
}

async function dragOnPart(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  const start = await page.evaluate(([px, py]) => (window as unknown as Kerf).kerf.benchPoint(px!, py!), from);
  const end = await page.evaluate(([px, py]) => (window as unknown as Kerf).kerf.benchPoint(px!, py!), to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
}

test('captures a grown shop', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const shot = (name: string) => page.screenshot({ path: `${folder}/${testInfo.project.name}-${name}.png` });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  // Fixed waits on purpose: frames of the opening, as the machines drop into place.
  await page.waitForTimeout(250);
  await shot('reveal-1');
  await page.waitForTimeout(900);
  await shot('reveal-2');
  await expect(page.locator('.intro')).toHaveCount(0);

  await page.evaluate(() => {
    const game = (window as unknown as Kerf).kerf.state();
    game.reputation = 18;
    game.cash = 40000;
  });
  await page.getByRole('button', { name: /^Build Line 2/ }).click();
  await page.getByRole('button', { name: 'Shop', exact: true }).click();
  for (const name of [/^Add a mill: /, /^Add a mill: /, /^Slot cutter: /, /^Isogrid cutter: /, /^Brass orders: /]) {
    await page.getByRole('button', { name }).first().click();
  }
  await page.getByRole('button', { name: 'Close the shop' }).click();
  await shot('two-lines');

  await page.getByRole('button', { name: /^Order from Halden Aero/ }).click();
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText('71.1 g');
  await page.getByRole('button', { name: 'Mirror left to right' }).click();
  await page.getByRole('button', { name: 'Slot', exact: true }).click();
  await dragOnPart(page, [-26, -8], [-10, -8]);
  await page.getByRole('button', { name: 'Isogrid up' }).click();
  // 20 mm out, so the wall to the middle triangle is 3.6 mm: at 16 mm it was 0.5 mm.
  await clickPart(page, -20, 9);
  await page.getByRole('button', { name: 'Isogrid down' }).click();
  await clickPart(page, 0, 4);
  await expect(page.getByRole('button', { name: /^Make 8 on Line 1/ })).toBeEnabled();
  await shot('bench-slot-isogrid');
  await page.getByRole('button', { name: 'Client drawing' }).click();
  await expect(page.getByRole('img', { name: /Dimensioned drawing/ })).toBeVisible();
  await shot('client-drawing');
  await page.getByRole('button', { name: 'Close the drawing' }).click();
  await page.getByRole('button', { name: /^Make 8 on Line 1/ }).click();
  await page.waitForTimeout(2500);
  await shot('swoop');

  // A second order, made in brass, on Line 2.
  await page.getByRole('radio', { name: 'Four times speed' }).click();
  await expect(page.getByRole('button', { name: /^Order from/ }).first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole('radio', { name: 'Normal speed' }).click();
  const order = await page.evaluate(() => {
    const game = (window as unknown as Kerf).kerf.state();
    const first = game.board[0]!;
    first.blank.material = 'brass';
    return first;
  });
  await page.getByRole('button', { name: /^Order from/ }).first().click();
  await expect(page.getByLabel('Weight', { exact: true })).not.toHaveText('…');
  // Guides off: this clicks a packed grid blind, and a guide would hold the clicks that land near it.
  const guides = page.getByRole('button', { name: 'Guide lines' });
  if ((await guides.getAttribute('aria-pressed')) === 'true') await guides.click();
  const tens = gridOfHoles(order.blank, order.minimumWall, 10);
  const sixes = gridOfHoles(order.blank, order.minimumWall, 6);
  const useTens = tens.length * 100 >= sixes.length * 36;
  // The bench opens with the 10 mm drill: a grid of 6 mm holes drilled with it splits the part.
  await page.getByRole('button', { name: useTens ? 'Drill 10 mm' : 'Drill 6 mm' }).click();
  for (const cut of useTens ? tens : sixes) {
    if (cut.kind === 'hole') await clickPart(page, cut.x, cut.y);
  }
  await page.getByRole('radio', { name: 'Line 2' }).click();
  await expect(page.getByRole('button', { name: /on Line 2$/ })).toBeEnabled({ timeout: 20_000 });
  await shot('bench-brass');
  await page.getByRole('button', { name: /on Line 2$/ }).click();
  await page.getByRole('radio', { name: 'Double speed' }).click();
  for (const moment of [1, 2, 3, 4]) {
    await page.waitForTimeout(4000);
    await shot(`running-${moment}`);
  }
  expect(errors).toEqual([]);
});
