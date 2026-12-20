// Plan: e2e/game/plan.md, section 6
// A spec cannot listen. It reads what the sound player reports through `window.kerf.sound()`:
// the names of the sounds it played, the level of each machine voice, and the loudness
// measured after the "Sound effects" and "Music" switches.
import { test, expect, type Page } from '@playwright/test';
import { clickPart, drillFourHoles, openFirstOrder, openNewShop, soundStatus, waitForFactory } from './kerf.ts';

/** What the plan's words for each sound are called in the code. */
const sounds = {
  drill: 'drill-cut',
  doubleKnock: 'refusal',
  risingChime: 'under-limit',
  fallingBlip: 'undo',
  motorStartingUp: 'line-starts',
  cashRegister: 'payment',
} as const;

/** Quieter than this is silence: the meters read exactly 0 when nothing plays. */
const audible = 0.0005;

const settingsButton = (page: Page) => page.getByRole('button', { name: 'Settings', exact: true });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const soundSwitch = (page: Page, name: 'Sound' | 'Sound effects' | 'Music') => panel(page).getByRole('switch', { name, exact: true });
const volume = (page: Page) => panel(page).getByRole('slider', { name: 'Volume' });
const count = (played: string[], name: string) => played.filter((sound) => sound === name).length;
const musicHeard = (page: Page) => async () => (await soundStatus(page)).heard.music;
const machinesHeard = (page: Page) => async () => Object.values((await soundStatus(page)).machines).reduce((sum, level) => sum + level, 0);

/** A new shop with sound running: the click on "Start the tour" is the first click. */
async function openWithSoundOn(page: Page): Promise<void> {
  await openNewShop(page);
  await page.getByRole('button', { name: 'Start the tour' }).click();
  await expect.poll(musicHeard(page)).toBeGreaterThan(audible);
}

test('Sound starts with the first click, and "Settings" shows it on', { tag: ['@plan-6.1'] }, async ({ page }) => {
  await test.step('Step 1: open Kerf', async () => {
    await openNewShop(page);
    const status = await soundStatus(page);
    expect(status.started).toBe(false);
    expect(status.heard).toEqual({ effects: 0, music: 0 });
  });
  await test.step('Step 2: start the tour', async () => {
    await page.getByRole('button', { name: 'Start the tour' }).click();
    await expect.poll(musicHeard(page)).toBeGreaterThan(audible);
  });
  await test.step('Step 3: open Settings', async () => {
    await settingsButton(page).click();
    await expect(panel(page).getByRole('heading', { name: 'Settings' })).toBeVisible();
    for (const name of ['Sound', 'Sound effects', 'Music'] as const) await expect(soundSwitch(page, name)).toHaveAttribute('aria-checked', 'true');
    await expect(volume(page)).toHaveValue('70');
    await expect(panel(page).getByText('Playing: Morning shift, made in your browser')).toBeVisible();
    await expect(panel(page).getByText('Press M to turn all sound off or on')).toBeVisible();
  });
  await expect(panel(page).getByRole('button', { name: 'Show the tour' })).toBeVisible();
  await expect(panel(page).getByRole('button', { name: 'Start a new shop' })).toBeVisible();
});

test('The bench answers each cut with a sound', { tag: ['@plan-6.2'] }, async ({ page }) => {
  await openNewShop(page);
  await openFirstOrder(page);
  const weight = page.getByLabel('Weight', { exact: true });
  const played = async (name: string) => count((await soundStatus(page)).played, name);
  await test.step('Step 1: drill one hole', async () => {
    await clickPart(page, -17, 0);
    await expect.poll(() => played(sounds.drill)).toBe(1);
    await expect(weight).toHaveText('69.9 g');
  });
  await test.step('Step 2: click inside a dashed ring', async () => {
    await clickPart(page, -30, -16);
    await expect(page.getByText('Keep clear of the dashed rings: the client’s bolts need them')).toBeVisible();
    await expect.poll(() => played(sounds.doubleKnock)).toBe(1);
  });
  const drillAt = async (x: number, y: number) => {
    const before = await weight.textContent();
    await clickPart(page, x, y);
    await expect(weight).not.toHaveText(before ?? '');
  };
  await test.step('Step 3: two more holes take it under the limit', async () => {
    await drillAt(0, 0);
    expect(await played(sounds.risingChime)).toBe(0);
    await drillAt(17, 0);
    await expect.poll(() => played(sounds.drill)).toBe(3);
    await expect.poll(() => played(sounds.risingChime)).toBe(1);
  });
  await test.step('Step 4: a fourth hole', async () => {
    await drillAt(0, 14);
    await expect(weight).toHaveText('66.1 g');
    await expect.poll(() => played(sounds.drill)).toBe(4);
    expect(await played(sounds.risingChime)).toBe(1);
  });
  await test.step('Step 5: undo', async () => {
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => played(sounds.fallingBlip)).toBe(1);
    await expect(weight).not.toHaveText('66.1 g');
  });
  expect(await played(sounds.risingChime)).toBe(1);
});

test('The line is heard at work, "Pause" quiets the machines, and the payment rings', { tag: ['@plan-6.3'] }, async ({ page }) => {
  test.setTimeout(120_000);
  await openNewShop(page);
  const machine = (name: 'saw' | 'drill') => async () => (await soundStatus(page)).machines[name];
  await test.step('Step 1: start the order', async () => {
    await openFirstOrder(page);
    await drillFourHoles(page);
    await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
    await expect.poll(async () => (await soundStatus(page)).played).toContain(sounds.motorStartingUp);
    await expect.poll(machine('saw'), { intervals: [50] }).toBeGreaterThan(0.3);
    await expect.poll(machine('drill'), { intervals: [50] }).toBeGreaterThan(0.3);
  });
  await test.step('Step 2: pause', async () => {
    await page.getByRole('radio', { name: 'Pause' }).click();
    await expect.poll(machinesHeard(page)).toBe(0);
    await expect.poll(musicHeard(page)).toBeGreaterThan(audible);
  });
  await test.step('Step 3: four times speed until the client pays', async () => {
    await page.getByRole('radio', { name: 'Four times speed' }).click();
    await expect.poll(machinesHeard(page), { intervals: [50] }).toBeGreaterThan(0.3);
    await expect(page.getByText('Halden Aero paid $207')).toBeVisible({ timeout: 60_000 });
    await expect.poll(async () => (await soundStatus(page)).played).toContain(sounds.cashRegister);
  });
  await expect.poll(machinesHeard(page)).toBe(0);
});

test('"Sound effects" off silences the effects and keeps the music, also after a reload', { tag: ['@plan-6.4'] }, async ({ page }) => {
  await openWithSoundOn(page);
  await test.step('Step 1: switch Sound effects off', async () => {
    await settingsButton(page).click();
    await soundSwitch(page, 'Sound effects').click();
    await expect(soundSwitch(page, 'Sound effects')).toHaveAttribute('aria-checked', 'false');
    await expect(soundSwitch(page, 'Music')).toHaveAttribute('aria-checked', 'true');
    await expect.poll(musicHeard(page)).toBeGreaterThan(audible);
  });
  await test.step('Step 2: drill a hole', async () => {
    await page.keyboard.press('Escape');
    const before = (await soundStatus(page)).played.length;
    await openFirstOrder(page);
    await clickPart(page, 0, 0);
    await expect(page.getByLabel('Weight', { exact: true })).toHaveText('69.9 g');
    expect((await soundStatus(page)).played.slice(before)).toEqual([]);
    // The chime of the tour card rings out for a moment after the switch.
    await expect.poll(async () => (await soundStatus(page)).heard.effects).toBe(0);
  });
  await test.step('Step 3: reload and open Settings', async () => {
    await page.reload();
    await waitForFactory(page);
    await settingsButton(page).click();
  });
  await expect(soundSwitch(page, 'Sound effects')).toHaveAttribute('aria-checked', 'false');
  await expect(soundSwitch(page, 'Music')).toHaveAttribute('aria-checked', 'true');
});

test('"Music" off stops the music, and "Volume" is kept, also after a reload', { tag: ['@plan-6.5'] }, async ({ page }) => {
  await openWithSoundOn(page);
  await test.step('Step 1: switch Music off', async () => {
    await settingsButton(page).click();
    await soundSwitch(page, 'Music').click();
    await expect(soundSwitch(page, 'Music')).toHaveAttribute('aria-checked', 'false');
    await expect(panel(page).getByText('Music is off')).toBeVisible();
    await expect.poll(musicHeard(page)).toBeLessThan(audible);
  });
  await test.step('Step 2: set Volume to 30', async () => {
    await volume(page).fill('30');
  });
  await test.step('Step 3: reload and open Settings', async () => {
    await page.reload();
    await waitForFactory(page);
    await settingsButton(page).click();
  });
  await expect(soundSwitch(page, 'Music')).toHaveAttribute('aria-checked', 'false');
  await expect(volume(page)).toHaveValue('30');
  await expect.poll(async () => (await soundStatus(page)).started).toBe(true);
  const status = await soundStatus(page);
  expect(status.music).toBeNull();
  expect(status.heard.music).toBe(0);
});

test('The M key turns all sound off and on', { tag: ['@plan-6.6'] }, async ({ page }) => {
  await openWithSoundOn(page);
  await test.step('Step 1: press M', async () => {
    await page.keyboard.press('m');
    await expect(page.getByText('Sound off', { exact: true })).toBeVisible();
    await expect(page.getByText('Press M to turn it back on')).toBeVisible();
    await expect.poll(musicHeard(page)).toBe(0);
  });
  await test.step('Step 2: open Settings', async () => {
    await settingsButton(page).click();
    await expect(soundSwitch(page, 'Sound')).toHaveAttribute('aria-checked', 'false');
    for (const name of ['Sound effects', 'Music'] as const) {
      await expect(soundSwitch(page, name)).toBeDisabled();
      await expect(soundSwitch(page, name)).toHaveAttribute('aria-checked', 'true');
    }
    await expect(volume(page)).toBeDisabled();
    await expect(volume(page)).toHaveValue('70');
    await expect(panel(page).getByText('All sound is off')).toBeVisible();
  });
  await test.step('Step 3: press M again', async () => {
    await page.keyboard.press('m');
  });
  await expect(page.getByText('Sound on', { exact: true })).toBeVisible();
  await expect(page.getByText('Press M to turn it off')).toBeVisible();
  await expect(soundSwitch(page, 'Sound')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(musicHeard(page)).toBeGreaterThan(audible);
});

test('A new shop keeps the sound choices', { tag: ['@plan-6.7'] }, async ({ page }) => {
  await openNewShop(page);
  await page.getByRole('button', { name: 'Shop', exact: true }).click();
  await page.getByRole('button', { name: '16 mm drill: $450' }).click();
  await expect(page.getByLabel('Cash')).toHaveText('$150');
  // On a phone the open shop covers the top bar.
  await page.getByRole('button', { name: 'Close the shop' }).click();
  await settingsButton(page).click();
  await soundSwitch(page, 'Music').click();
  await expect(soundSwitch(page, 'Music')).toHaveAttribute('aria-checked', 'false');
  const question = page.getByRole('dialog', { name: 'Start a new shop?' });
  await test.step('Step 1: ask for a new shop', async () => {
    await panel(page).getByRole('button', { name: 'Start a new shop' }).click();
    await expect(question).toBeVisible();
    await expect(question.getByText('This shop, its machines and its cash are lost. Your sound choices are kept.')).toBeVisible();
    await expect(question.getByRole('button', { name: 'Keep this shop' })).toBeFocused();
  });
  await test.step('Step 2: keep this shop', async () => {
    await question.getByRole('button', { name: 'Keep this shop' }).click();
    await expect(question).toBeHidden();
    await expect(page.getByLabel('Cash')).toHaveText('$150');
  });
  await test.step('Step 3: ask again and start a new shop', async () => {
    await panel(page).getByRole('button', { name: 'Start a new shop' }).click();
    await question.getByRole('button', { name: 'Start a new shop' }).click();
    await expect(page.getByLabel('Cash')).toHaveText('$600');
    await expect(panel(page)).toBeHidden();
  });
  await test.step('Step 4: open Settings', async () => {
    await settingsButton(page).click();
  });
  await expect(soundSwitch(page, 'Music')).toHaveAttribute('aria-checked', 'false');
});

test('"Settings" closes with Escape, with a click outside it, and when the shop opens', { tag: ['@plan-6.8'] }, async ({ page }) => {
  await openNewShop(page);
  await test.step('Step 1: open Settings and press Escape', async () => {
    await settingsButton(page).click();
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
    await expect(settingsButton(page)).toBeFocused();
  });
  await test.step('Step 2: open Settings and click the factory floor', async () => {
    await settingsButton(page).click();
    await expect(panel(page)).toBeVisible();
    // Bare floor at both sizes: left of the panel, between the top bar and the tour card.
    const size = page.viewportSize()!;
    await page.mouse.click(size.width * 0.3, size.height * 0.4);
    await expect(panel(page)).toBeHidden();
  });
  await test.step('Step 3: open Settings and click Shop', async () => {
    await settingsButton(page).click();
    await expect(panel(page)).toBeVisible();
    await page.getByRole('button', { name: 'Shop', exact: true }).click();
  });
  await expect(page.getByRole('complementary', { name: 'Shop' })).toBeVisible();
  await expect(panel(page)).toBeHidden();
});

/** Three seconds of a plain tone as a WAV file: stands in for a music file. */
function toneFile(): Buffer {
  const rate = 22050;
  const samples = rate * 3;
  const file = Buffer.alloc(44 + samples * 2);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + samples * 2, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) file.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 220) * 12000), 44 + i * 2);
  return file;
}

test('Music files in the music folder play in place of the built-in music', { tag: ['@plan-6.9'] }, async ({ page }) => {
  await page.route('**/music/tracks.json', (route) => route.fulfill({ json: { tracks: [{ file: 'shift-change.wav', title: 'Shift change' }] } }));
  await page.route('**/music/shift-change.wav', (route) => route.fulfill({ contentType: 'audio/wav', body: toneFile() }));
  await test.step('Step 1: open Kerf, start the tour and open Settings', async () => {
    await openNewShop(page);
    await page.getByRole('button', { name: 'Start the tour' }).click();
    await settingsButton(page).click();
  });
  await expect(panel(page).getByText('Playing: Shift change')).toBeVisible();
  await expect.poll(async () => (await soundStatus(page)).music).toBe('Shift change');
  await expect.poll(musicHeard(page)).toBeGreaterThan(audible);
});

test('"Settings" lists the keys', { tag: ['@plan-6.11'] }, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'a phone has no keys: the list is not shown there');
  await openNewShop(page);
  const keys = panel(page).locator('details');
  await test.step('Step 1: open Settings', async () => {
    await settingsButton(page).click();
    await expect(keys.getByText('Keys', { exact: true })).toBeVisible();
    await expect(keys.getByText('Pause, and start again')).toBeHidden();
  });
  await test.step('Step 2: open Keys', async () => {
    // With the keyboard: Space on the heading opens the list, and does not pause the shop.
    await keys.getByText('Keys', { exact: true }).focus();
    await page.keyboard.press('Space');
    await expect(page.getByRole('radio', { name: 'Normal speed' })).toBeChecked();
  });
  for (const [key, does] of [['Space', 'Pause, and start again'], ['M', 'All sound off, and on'], ['Esc', 'Close the bench, the shop or a panel']] as const) {
    await expect(keys.locator('.key-row', { hasText: does }).locator('dt')).toHaveText(key);
  }
  for (const key of ['1 2 3 4', 'P S T Y', 'E', 'D', 'X V', 'R', 'G', 'Ctrl+Z', 'Arrows']) await expect(keys.getByText(key, { exact: true })).toBeVisible();
});

test('"Settings" says Kerf is free software and links to its source', { tag: ['@plan-6.12'] }, async ({ page }) => {
  await openNewShop(page);
  await settingsButton(page).click();
  await expect(panel(page).getByText('Kerf is free software under the GPL, version 3 or later, built on Sculta.')).toBeVisible();
  const source = panel(page).getByRole('link', { name: 'Source code' });
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute('href', 'https://github.com/SpliceReborn/kerf');
  await expect(source).toHaveAttribute('target', '_blank');
});
