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
