// Shared steps for the Kerf specs.
import { expect, type Page } from '@playwright/test';

/** Opens Kerf as a first visit: no saved shop, and the intro gone. */
export async function openNewShop(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await waitForFactory(page);
}

export async function waitForFactory(page: Page): Promise<void> {
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.locator('.intro')).toHaveCount(0);
}

export async function openFirstOrder(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Order from Halden Aero/ }).click();
  await expect(page.getByRole('dialog', { name: 'Halden Aero' })).toBeVisible();
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText('71.1 g');
}

/** Clicks the part on the bench at a point given in millimetres from its centre. */
export async function clickPart(page: Page, x: number, y: number): Promise<void> {
  const point = await page.evaluate(([px, py]) => (window as unknown as { kerf: { benchPoint(x: number, y: number): { x: number; y: number } } }).kerf.benchPoint(px!, py!), [x, y]);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.up();
}

/** The four holes the plan uses for the first order: 66.1 g, under the 68 g limit. */
export async function drillFourHoles(page: Page): Promise<void> {
  for (const [x, y] of [[-17, 0], [0, 0], [17, 0], [0, 14]] as const) {
    const before = await page.getByLabel('Weight', { exact: true }).textContent();
    await clickPart(page, x, y);
    await expect(page.getByLabel('Weight', { exact: true })).not.toHaveText(before ?? '');
  }
}

/** What the game's sound player reports: see `SoundStatus` in src/sound/sound-player.ts. */
export interface SoundStatus {
  started: boolean;
  settings: { sound: boolean; effects: boolean; music: boolean; volume: number };
  played: string[];
  machines: Record<'saw' | 'drill' | 'mill' | 'robot' | 'truck' | 'belt', number>;
  music: string | null;
  heard: { effects: number; music: number };
}

export function soundStatus(page: Page): Promise<SoundStatus> {
  return page.evaluate(() => (window as unknown as { kerf: { sound(): SoundStatus } }).kerf.sound());
}

/** A new shop with the tour skipped, for scenarios about a shop already under way. */
export async function openShopWithoutTour(page: Page): Promise<void> {
  await openNewShop(page);
  await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
}

/**
 * Puts repeat orders from Halden Aero on the board: 12 plates each, with the four holes of the
 * first order. Written into the running game through its test handle, as a client coming back
 * would leave them.
 */
export async function addRepeatOrders(page: Page, count: number): Promise<void> {
  await page.evaluate((orders) => {
    interface Shop {
      time: number;
      board: Array<Record<string, unknown>>;
      lines: Array<{ job: { order: Record<string, unknown> } | null }>;
    }
    const shop = (window as unknown as { kerf: { state(): Shop } }).kerf.state();
    // The first order is on the board, or already on Line 1.
    const first = shop.board.find((order) => order.id === 'order-first') ?? shop.lines[0]!.job!.order;
    const holes = [[-17, 0], [0, 0], [17, 0], [0, 14]].map(([x, y]) => ({ kind: 'hole', x, y, diameter: 10 }));
    for (let index = 0; index < orders; index++) {
      shop.board.push({ ...first, id: `repeat-spec-${index}`, quantity: 12, repeatCuts: holes, repeatWeight: 66.08, expiresAt: shop.time + 420 });
    }
  }, count);
}

/** Moves the pointer over the part, to a point in millimetres from its centre, without clicking. */
export async function aimAtPart(page: Page, x: number, y: number): Promise<void> {
  const point = await page.evaluate(([px, py]) => (window as unknown as { kerf: { benchPoint(x: number, y: number): { x: number; y: number } } }).kerf.benchPoint(px!, py!), [x, y]);
  await page.mouse.move(point.x, point.y);
}

/** How many guide lines the bench shows for the aim. */
export function guidesShown(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { kerf: { benchGuides(): number } }).kerf.benchGuides());
}

export interface DraftCut {
  kind: string;
  x: number;
  y: number;
  diameter?: number;
}

/** The cuts drawn so far for an order, as the game keeps them. */
export function cutsOf(page: Page, orderId: string): Promise<DraftCut[]> {
  return page.evaluate((id) => (window as unknown as { kerf: { state(): { drafts: Record<string, DraftCut[]> } } }).kerf.state().drafts[id] ?? [], orderId);
}

export const flangeOrderId = 'flange-spec';

/**
 * Puts an order from Moro Cycles on the board and opens it: a flange 88 mm across with an 18 mm
 * bore and six 6 mm bolts on a 72 mm circle, the first at 30 degrees. Written into the running
 * game through its test handle, as the order generator makes flanges.
 */
export async function openFlangeOrder(page: Page): Promise<void> {
  await page.evaluate((id) => {
    interface Shop {
      time: number;
      board: Array<Record<string, unknown>>;
    }
    const shop = (window as unknown as { kerf: { state(): Shop } }).kerf.state();
    const outline = Array.from({ length: 64 }, (_, index) => ({ x: 44 * Math.cos((index / 64) * Math.PI * 2), y: 44 * Math.sin((index / 64) * Math.PI * 2) }));
    const bolts = Array.from({ length: 6 }, (_, index) => {
      const angle = (index / 6) * Math.PI * 2 + Math.PI / 6;
      return { x: Math.round(36 * Math.cos(angle) * 100) / 100, y: Math.round(36 * Math.sin(angle) * 100) / 100, diameter: 6 };
    });
    shop.board.push({
      id,
      clientIndex: 1,
      shape: 'flange',
      blank: { outline, thickness: 6, material: 'aluminium', boltHoles: [{ x: 0, y: 0, diameter: 18 }, ...bolts] },
      quantity: 8,
      payPerPart: 30,
      weightLimit: 86,
      bonusPerGram: 0.9,
      minimumWall: 3,
      allowedSeconds: 300,
      expiresAt: shop.time + 100000,
    });
  }, flangeOrderId);
  await page.getByRole('button', { name: /^Order from Moro Cycles/ }).click();
  await expect(page.getByRole('dialog', { name: 'Moro Cycles' })).toBeVisible();
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText(/\d g$/);
}

/**
 * Switches the bench's guide lines off, if they are on. For runs that click a packed grid of
 * holes blind: a guide holds a click that lands within its reach, a pointer is only true to a
 * pixel (up to 0.4 mm on a phone), and the grid leaves no wall to spare.
 */
export async function switchGuidesOff(page: Page): Promise<void> {
  const guides = page.getByRole('button', { name: 'Guide lines' });
  if ((await guides.getAttribute('aria-pressed')) === 'true') await guides.click();
}

/** Page coordinates of a point on the part, in millimetres from its centre. */
export function pagePointOfPart(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  return page.evaluate(([px, py]) => (window as unknown as { kerf: { benchPoint(x: number, y: number): { x: number; y: number } } }).kerf.benchPoint(px!, py!), [x, y]);
}
