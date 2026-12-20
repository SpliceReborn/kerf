// Plan: e2e/game/plan.md, section 2
import { test, expect } from '@playwright/test';
import { aimAtPart, clickPart, cutsOf, drillFourHoles, flangeOrderId, guidesShown, openFirstOrder, openFlangeOrder, openNewShop, pagePointOfPart } from './kerf.ts';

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
  // The two buttons are told apart by their words too.
  await pressed('Mirror left to right').toHaveText('Mirror ↔');
  await pressed('Mirror top to bottom').toHaveText('Mirror ↕');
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

test('A hole is caught by the line through the client’s bolt holes, and a guide shows it', { tag: ['@plan-2.12'] }, async ({ page }) => {
  await openFirstOrder(page);
  const weight = page.getByLabel('Weight', { exact: true });
  await test.step('Step 1: aim near the line of the upper bolt holes', async () => {
    await aimAtPart(page, -17.4, 18.4);
    await expect.poll(() => guidesShown(page)).toBe(1);
  });
  await test.step('Step 2: click', async () => {
    await clickPart(page, -17.4, 18.4);
    await expect(weight).toHaveText('69.9 g');
    expect(await cutsOf(page, 'order-first')).toEqual([{ kind: 'hole', x: -17, y: 19, diameter: 10 }]);
  });
  await test.step('Step 3: a second hole, level with the first', async () => {
    await clickPart(page, 16.2, 18.6);
    await expect(weight).toHaveText('68.6 g');
    expect((await cutsOf(page, 'order-first'))[1]).toEqual({ kind: 'hole', x: 16, y: 19, diameter: 10 });
  });
  await test.step('Step 4: aim near the centre', async () => {
    await aimAtPart(page, 0.3, -0.5);
  });
  await expect.poll(() => guidesShown(page)).toBe(2);
  await aimAtPart(page, 5.3, 7.4);
  await expect.poll(() => guidesShown(page)).toBe(0);
  await clickPart(page, 5.3, 7.4);
  await expect(weight).toHaveText('67.3 g');
  expect((await cutsOf(page, 'order-first'))[2]).toEqual({ kind: 'hole', x: 5, y: 7, diameter: 10 });
  // The click put the keyboard's focus on the part: that alone draws no outline at the centre.
  expect(await guidesShown(page)).toBe(0);
  // Almost on a whole millimetre, well off the guide: the whole millimetre has it.
  await clickPart(page, -5.1, 18.1);
  await expect.poll(async () => (await cutsOf(page, 'order-first'))[3]).toEqual({ kind: 'hole', x: -5, y: 18, diameter: 10 });
});

test('On a round part the guides find the spot halfway between two bolts', { tag: ['@plan-2.13'] }, async ({ page }) => {
  await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
  await openFlangeOrder(page);
  await test.step('Step 1: the 6 mm drill, aimed near the bolt circle between two bolts', async () => {
    await page.getByRole('button', { name: 'Drill 6 mm' }).click();
    await aimAtPart(page, 18.3, 30.9);
    await expect.poll(() => guidesShown(page)).toBe(2);
  });
  await test.step('Step 2: click', async () => {
    const weight = page.getByLabel('Weight', { exact: true });
    const before = await weight.textContent();
    await clickPart(page, 18.3, 30.9);
    await expect(weight).not.toHaveText(before ?? '');
  });
  const [hole] = await cutsOf(page, flangeOrderId);
  expect(hole!.diameter).toBe(6);
  // 36 mm from the centre at 60 degrees.
  expect(hole!.x).toBeCloseTo(18, 2);
  expect(hole!.y).toBeCloseTo(31.177, 2);
});

test('"Repeat" drills one hole as an even ring around the centre', { tag: ['@plan-2.14'] }, async ({ page }) => {
  await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
  await openFlangeOrder(page);
  const weight = page.getByLabel('Weight', { exact: true });
  const repeat = page.getByRole('button', { name: 'Repeat around the centre' });
  const copies = page.getByRole('group', { name: 'Copies around the centre' });
  await expect(weight).toHaveText('91.5 g');
  await test.step('Step 1: Repeat', async () => {
    await expect(repeat).toHaveText('Repeat');
    await repeat.click();
    await expect(repeat).toHaveAttribute('aria-pressed', 'true');
    await expect(copies.getByRole('status')).toHaveText('×6');
    await expect(copies.getByRole('button', { name: 'Fewer copies' })).toBeVisible();
    await expect(copies.getByRole('button', { name: 'More copies' })).toBeVisible();
  });
  await test.step('Step 2: one click, six holes', async () => {
    await clickPart(page, 20, 0);
    await expect(weight).toHaveText('84.0 g');
    const cuts = await cutsOf(page, flangeOrderId);
    expect(cuts).toHaveLength(6);
    cuts.forEach((cut, index) => {
      expect(cut.x).toBeCloseTo(20 * Math.cos((index * Math.PI) / 3), 2);
      expect(cut.y).toBeCloseTo(20 * Math.sin((index * Math.PI) / 3), 2);
    });
  });
  await test.step('Step 3: Undo takes all six back', async () => {
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(weight).toHaveText('91.5 g');
    expect(await cutsOf(page, flangeOrderId)).toHaveLength(0);
  });
  await test.step('Step 4: four copies', async () => {
    await copies.getByRole('button', { name: 'Fewer copies' }).click();
    await copies.getByRole('button', { name: 'Fewer copies' }).click();
    await expect(copies.getByRole('status')).toHaveText('×4');
    await clickPart(page, 20, 0);
    await expect(weight).not.toHaveText('91.5 g');
    const cuts = await cutsOf(page, flangeOrderId);
    expect(cuts).toHaveLength(4);
    expect(cuts[1]!.x).toBeCloseTo(0, 2);
    expect(cuts[1]!.y).toBeCloseTo(20, 2);
  });
  await test.step('Step 5: Erase takes all four', async () => {
    await page.getByRole('button', { name: 'Erase' }).click();
    await clickPart(page, 0, 20);
    await expect(weight).toHaveText('91.5 g');
    expect(await cutsOf(page, flangeOrderId)).toHaveLength(0);
  });
  await test.step('Step 6: Undo, then Repeat off', async () => {
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await cutsOf(page, flangeOrderId)).length).toBe(4);
    await repeat.click();
    await page.getByRole('button', { name: 'Drill 10 mm' }).click();
  });
  await expect(repeat).toHaveAttribute('aria-pressed', 'false');
  await expect(copies).toBeHidden();
  await clickPart(page, 16, 16);
  await expect.poll(async () => (await cutsOf(page, flangeOrderId)).length).toBe(5);
  // Erase takes one hole at a time again.
  await page.getByRole('button', { name: 'Erase' }).click();
  await clickPart(page, 0, 20);
  await expect.poll(async () => (await cutsOf(page, flangeOrderId)).length).toBe(4);

  // Other words: the hint for a tool that cannot make these copies, and the ends of the count.
  await page.evaluate(() => {
    (window as unknown as { kerf: { state(): { lines: Array<{ hasMill: boolean }>; coached: string[] } } }).kerf.state().lines[0]!.hasMill = true;
    (window as unknown as { kerf: { state(): { coached: string[] } } }).kerf.state().coached.push('tip-mill');
  });
  await repeat.click();
  await copies.getByRole('button', { name: 'Fewer copies' }).click();
  await page.getByRole('button', { name: 'Pocket' }).click();
  await expect(page.getByText('A pocket repeats 2 or 4 times: this one is cut once')).toBeVisible();
  await copies.getByRole('button', { name: 'Fewer copies' }).click();
  await expect(copies.getByRole('status')).toHaveText('×2');
  await expect(copies.getByRole('button', { name: 'Fewer copies' })).toBeDisabled();
  await expect(page.getByText('A pocket repeats 2 or 4 times: this one is cut once')).toBeHidden();

  // Another order starts with Repeat off.
  await page.getByRole('button', { name: 'Close the bench' }).click();
  await openFirstOrder(page);
  await expect(repeat).toHaveAttribute('aria-pressed', 'false');
});

test('The bench says why the client wants the part lighter, and where cuts may go', { tag: ['@plan-2.15'] }, async ({ page, isMobile }) => {
  await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
  await openFirstOrder(page);
  const bench = page.getByRole('dialog', { name: 'Halden Aero' });
  const reason = bench.getByText('It flies: every gram left in the part is fuel burnt.');
  const rules = bench.getByText('Cut where you like, but keep off the dashed rings and leave no wall thinner than 3 mm.');
  await expect(reason).toBeVisible();
  await expect(rules).toBeVisible();
  // A laptop keeps the two sentences; a phone gives their room to the gauges after the first cut.
  await clickPart(page, 0, 0);
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText('69.9 g');
  if (isMobile) await expect(reason).toBeHidden();
  else await expect(reason).toBeVisible();
});

test('The hint line says what the last cut earned and what it cost in time', { tag: ['@plan-2.16'] }, async ({ page }) => {
  await openFirstOrder(page);
  const weight = page.getByLabel('Weight', { exact: true });
  const hint = page.locator('.bench-hint');
  await test.step('Step 1: one hole, still too heavy', async () => {
    await clickPart(page, -17, 0);
    await expect(weight).toHaveText('69.9 g');
    await expect(hint).toHaveText('1.9 g still to lose');
  });
  await test.step('Step 2: two more, under the limit', async () => {
    await clickPart(page, 0, 0);
    await expect(weight).toHaveText('68.6 g');
    await clickPart(page, 17, 0);
    await expect(weight).toHaveText('67.3 g');
    await expect(hint).toHaveText('Every gram under the limit earns a bonus. More cuts take longer');
  });
  await test.step('Step 3: a fourth hole', async () => {
    await clickPart(page, 0, 14);
    await expect(weight).toHaveText('66.1 g');
    await expect(hint).toHaveText('Last cut: +$1.15 and +0.6 s a part');
  });
  await test.step('Step 4: undo', async () => {
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(weight).toHaveText('67.3 g');
  });
  await expect(hint).toHaveText('Taken back: −$1.15 and −0.6 s a part');
});

test('The first round part points at "Repeat"', { tag: ['@plan-2.17'] }, async ({ page }) => {
  await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
  const tip = page.getByRole('complementary', { name: 'Tip' });
  const repeat = page.getByRole('button', { name: 'Repeat around the centre' });
  await test.step('Step 1: open the flange order', async () => {
    await openFlangeOrder(page);
    await expect(tip.getByText('Round part: try “Repeat”')).toBeVisible();
    await expect(tip.getByText('Choose “Repeat” and drill one hole: the bench copies it evenly around the centre, once for each of the client’s bolts.')).toBeVisible();
    await expect(tip.getByRole('button', { name: 'Got it' })).toBeVisible();
    await expect(repeat).toHaveAttribute('data-tip-ring', '');
  });
  await test.step('Step 2: Repeat', async () => {
    await repeat.click();
  });
  await expect(tip).toBeHidden();
  await expect(repeat).not.toHaveAttribute('data-tip-ring');
  // On a phone the side panel had scrolled to the note: the client's name is back in view.
  await expect(page.getByRole('heading', { name: 'Moro Cycles' })).toBeInViewport();
  await page.getByRole('button', { name: 'Close the bench' }).click();
  await page.getByRole('button', { name: /^Order from Moro Cycles/ }).click();
  await expect(page.getByRole('dialog', { name: 'Moro Cycles' })).toBeVisible();
  await expect(tip).toBeHidden();

  // "Got it" reads the note without turning "Repeat" on.
  await page.evaluate(() => {
    const shop = (window as unknown as { kerf: { state(): { coached: string[] } } }).kerf.state();
    shop.coached.splice(shop.coached.indexOf('tip-repeat'), 1);
  });
  await page.getByRole('button', { name: 'Close the bench' }).click();
  await page.getByRole('button', { name: /^Order from Moro Cycles/ }).click();
  await tip.getByRole('button', { name: 'Got it' }).click();
  await expect(tip).toBeHidden();
  await expect(repeat).toHaveAttribute('aria-pressed', 'false');
});

test('Guide lines can be switched off, and Alt aims without them', { tag: ['@plan-2.18'] }, async ({ page, isMobile }) => {
  test.skip(isMobile, 'Alt and G need a keyboard; the switch under a finger is in 2.19');
  await openFirstOrder(page);
  const guides = page.getByRole('button', { name: 'Guide lines' });
  await test.step('Step 1: on at first', async () => {
    await expect(guides).toHaveText('Guides');
    await expect(guides).toHaveAttribute('aria-pressed', 'true');
  });
  await test.step('Step 2: off, and no guide shows', async () => {
    await guides.click();
    await expect(guides).toHaveAttribute('aria-pressed', 'false');
    await aimAtPart(page, -17.4, 18.3);
    await expect.poll(() => guidesShown(page)).toBe(0);
  });
  await test.step('Step 3: the click lands on whole millimetres', async () => {
    await clickPart(page, -17.4, 18.3);
    await expect.poll(() => cutsOf(page, 'order-first')).toEqual([{ kind: 'hole', x: -17, y: 18, diameter: 10 }]);
  });
  await test.step('Step 4: G switches them on; Alt aims without them', async () => {
    await page.keyboard.press('g');
    await expect(guides).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.down('Alt');
    await aimAtPart(page, 16.2, 18.6);
    await expect.poll(() => guidesShown(page)).toBe(0);
    await clickPart(page, 16.2, 18.6);
    await page.keyboard.up('Alt');
  });
  await expect.poll(async () => (await cutsOf(page, 'order-first'))[1]).toEqual({ kind: 'hole', x: 16, y: 19, diameter: 10 });

  // Alt acts at once, without moving the pointer.
  await aimAtPart(page, -5.3, 18.6);
  await expect.poll(() => guidesShown(page)).toBe(1);
  await page.keyboard.down('Alt');
  await expect.poll(() => guidesShown(page)).toBe(0);
  await page.keyboard.up('Alt');
  await expect.poll(() => guidesShown(page)).toBe(1);
  // So does G, also for an aim made with the arrow keys.
  await page.mouse.move(2, 2);
  await page.getByRole('application').focus();
  // One step away and back: the aim is at the centre of the plate, where two guides cross.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => guidesShown(page)).toBe(2);
  await page.keyboard.press('g');
  await expect.poll(() => guidesShown(page)).toBe(0);
  await page.keyboard.press('g');
  await expect.poll(() => guidesShown(page)).toBe(2);

  // The switch is a way of working: it stays as set for the next order.
  await guides.click();
  await page.getByRole('button', { name: 'Close the bench' }).click();
  await openFirstOrderAgain(page);
  await expect(guides).toHaveAttribute('aria-pressed', 'false');
});

/** Opens the first order when it already has cuts, so its weight is no longer that of the blank. */
async function openFirstOrderAgain(page: import('@playwright/test').Page): Promise<void> {
  await page.getByRole('button', { name: /^Order from Halden Aero/ }).click();
  await expect(page.getByRole('dialog', { name: 'Halden Aero' })).toBeVisible();
}

test('A ring that does not fit everywhere is cut where it fits, and the hint says so', { tag: ['@plan-2.14'] }, async ({ page }) => {
  await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
  await openFlangeOrder(page);
  const copies = page.getByRole('group', { name: 'Copies around the centre' });
  await page.getByRole('button', { name: 'Repeat around the centre' }).click();
  await copies.getByRole('button', { name: 'Fewer copies' }).click();
  await copies.getByRole('button', { name: 'Fewer copies' }).click();
  await expect(copies.getByRole('status')).toHaveText('×4');
  // On the bolt circle, halfway between two bolts: the copies a quarter turn on land on bolts.
  await page.getByRole('button', { name: 'Drill 6 mm' }).click();
  await clickPart(page, 36, 0);
  await expect.poll(async () => (await cutsOf(page, flangeOrderId)).length).toBe(2);
  const hint = page.locator('.bench-hint');
  await expect(hint).toHaveText('2 of 4 copies cut: the others would touch a dashed ring or miss the part');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(hint).not.toHaveText(/copies cut/);
});

test('A finger shows where the cut will land before it cuts', { tag: ['@plan-2.19'] }, async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a touch screen');
  await openFirstOrder(page);
  const client = await page.context().newCDPSession(page);
  const finger = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => {
    const point = await pagePointOfPart(page, x, y);
    await client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 }] });
  };
  await test.step('Step 1: press and hold', async () => {
    await finger('touchStart', -10, 12);
    expect(await cutsOf(page, 'order-first')).toEqual([]);
  });
  await test.step('Step 2: slide to the line of the upper bolt holes', async () => {
    await finger('touchMove', -17, 18.6);
    await expect.poll(() => guidesShown(page)).toBe(1);
    expect(await cutsOf(page, 'order-first')).toEqual([]);
  });
  await test.step('Step 3: lift', async () => {
    await finger('touchEnd');
  });
  await expect.poll(() => cutsOf(page, 'order-first')).toEqual([{ kind: 'hole', x: -17, y: 19, diameter: 10 }]);

  // Sliding off the part and lifting there cuts nothing and refuses nothing.
  await finger('touchStart', 0, 0);
  await finger('touchMove', 70, 0);
  await finger('touchEnd');
  await expect(page.locator('.bench-hint')).not.toHaveText('That misses the part');
  expect(await cutsOf(page, 'order-first')).toHaveLength(1);

  // Erasing wants a tap: a finger that slides across a hole leaves it.
  await page.getByRole('button', { name: 'Erase' }).click();
  await finger('touchStart', -17, 19);
  await finger('touchMove', -12, 17);
  await finger('touchEnd');
  expect(await cutsOf(page, 'order-first')).toHaveLength(1);
  await finger('touchStart', -17, 19);
  await finger('touchEnd');
  await expect.poll(async () => (await cutsOf(page, 'order-first')).length).toBe(0);
  // A phone has the "Guides" switch too: it is how a finger gets the spot beside a guide.
  const guides = page.getByRole('button', { name: 'Guide lines' });
  await expect(guides).toHaveAttribute('aria-pressed', 'true');
  await guides.click();
  await expect(guides).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Drill 10 mm' }).click();
  await finger('touchStart', -17, 18.6);
  await finger('touchEnd');
  await expect.poll(() => cutsOf(page, 'order-first')).toEqual([{ kind: 'hole', x: -17, y: 19, diameter: 10 }]);
  await finger('touchStart', 10.2, 18.4);
  await finger('touchEnd');
  await expect.poll(async () => (await cutsOf(page, 'order-first'))[1]).toEqual({ kind: 'hole', x: 10, y: 18, diameter: 10 });
});

test('"Move" picks a cut up and puts it down somewhere else', { tag: ['@plan-2.20'] }, async ({ page }) => {
  await openFirstOrder(page);
  const weight = page.getByLabel('Weight', { exact: true });
  const hint = page.locator('.bench-hint');
  const drag = async (from: [number, number], to: [number, number], check?: () => Promise<void>) => {
    const start = await pagePointOfPart(page, ...from);
    const end = await pagePointOfPart(page, ...to);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await check?.();
    await page.mouse.up();
  };
  await test.step('Step 1: one hole, 5 mm above the centre line', async () => {
    await clickPart(page, -17, 5);
    await expect(weight).toHaveText('69.9 g');
  });
  await test.step('Step 2: Move', async () => {
    await page.getByRole('button', { name: 'Move', exact: true }).click();
    await expect(hint).toHaveText('Drag a cut to move it');
  });
  await test.step('Step 3: drag it to the centre line', async () => {
    await drag([-17, 5], [-16.6, 0.4], async () => {
      await expect.poll(() => guidesShown(page)).toBe(1);
    });
    await expect.poll(() => cutsOf(page, 'order-first')).toEqual([{ kind: 'hole', x: -17, y: 0, diameter: 10 }]);
    await expect(weight).toHaveText('69.9 g');
  });
  await test.step('Step 4: onto a dashed ring is refused', async () => {
    await drag([-17, 0], [-34, 19]);
    await expect(hint).toHaveText('Keep clear of the dashed rings: the client’s bolts need them');
    expect(await cutsOf(page, 'order-first')).toEqual([{ kind: 'hole', x: -17, y: 0, diameter: 10 }]);
  });
  await test.step('Step 5: Undo', async () => {
    await page.getByRole('button', { name: 'Undo' }).click();
  });
  await expect.poll(() => cutsOf(page, 'order-first')).toEqual([{ kind: 'hole', x: -17, y: 5, diameter: 10 }]);

  // With the keyboard: Enter picks up, the arrow keys move, Enter puts down.
  await page.getByRole('application').focus();
  for (let step = 0; step < 3; step++) await page.keyboard.press('Shift+ArrowLeft');
  for (let step = 0; step < 2; step++) await page.keyboard.press('ArrowLeft');
  for (let step = 0; step < 5; step++) await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(hint).toHaveText('Arrow keys move it, Enter puts it down');
  for (let step = 0; step < 5; step++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => cutsOf(page, 'order-first')).toEqual([{ kind: 'hole', x: -17, y: 0, diameter: 10 }]);

  // With a mirror on, the copy the cut was made with moves too.
  await page.getByRole('button', { name: 'Clear all cuts' }).click();
  await page.getByRole('button', { name: 'Mirror left to right' }).click();
  await page.getByRole('button', { name: 'Drill 10 mm' }).click();
  await clickPart(page, -17, 5);
  await expect(weight).toHaveText('68.6 g');
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await drag([-17, 5], [-20, -8]);
  await expect.poll(async () => (await cutsOf(page, 'order-first')).map((cut) => [cut.x, cut.y])).toEqual([[-20, -8], [20, -8]]);
});

test('"Move" works under a finger', { tag: ['@plan-2.20'] }, async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a touch screen');
  await openFirstOrder(page);
  await clickPart(page, -17, 5);
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText('69.9 g');
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  const client = await page.context().newCDPSession(page);
  const finger = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => {
    const point = await pagePointOfPart(page, x, y);
    await client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 }] });
  };
  await finger('touchStart', -17, 5);
  await finger('touchMove', -17, 2);
  await finger('touchMove', -16.6, 0.4);
  await expect.poll(() => guidesShown(page)).toBe(1);
  await finger('touchEnd');
  await expect.poll(() => cutsOf(page, 'order-first')).toEqual([{ kind: 'hole', x: -17, y: 0, diameter: 10 }]);
});

test('A pocket placed with one click lands where its outline showed', { tag: ['@plan-2.13'] }, async ({ page }) => {
  await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
  await page.evaluate(() => {
    const shop = (window as unknown as { kerf: { state(): { lines: Array<{ hasMill: boolean }>; coached: string[] } } }).kerf.state();
    shop.lines[0]!.hasMill = true;
    shop.coached.push('tip-mill', 'tip-repeat');
  });
  await openFlangeOrder(page);
  await page.getByRole('button', { name: 'Pocket' }).click();
  await aimAtPart(page, 12.3, 20.5);
  await expect.poll(() => guidesShown(page)).toBe(1);
  await clickPart(page, 12.3, 20.5);
  await expect.poll(async () => (await cutsOf(page, flangeOrderId)).length).toBe(1);
  const [pocket] = await cutsOf(page, flangeOrderId);
  // On the line from the centre at 60 degrees, 24 mm out: not the whole millimetres beside it.
  expect(pocket!.kind).toBe('pocket');
  expect(pocket!.x).toBeCloseTo(12, 2);
  expect(pocket!.y).toBeCloseTo(20.785, 2);
});

test('The arrow keys stop on a guide that lies on a half millimetre', { tag: ['@plan-2.12'] }, async ({ page }) => {
  await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
  // A plate from Moro Cycles with two bolt holes 33.5 mm either side of the centre.
  await page.evaluate(() => {
    const shop = (window as unknown as { kerf: { state(): { time: number; board: Array<Record<string, unknown>> } } }).kerf.state();
    shop.board.push({
      id: 'half-spec',
      clientIndex: 1,
      shape: 'plate',
      blank: {
        outline: [{ x: -42, y: -20 }, { x: 42, y: -20 }, { x: 42, y: 20 }, { x: -42, y: 20 }],
        thickness: 6,
        material: 'aluminium',
        boltHoles: [{ x: -33.5, y: 0, diameter: 6 }, { x: 33.5, y: 0, diameter: 6 }],
      },
      quantity: 8,
      payPerPart: 20,
      weightLimit: 50,
      bonusPerGram: 0.5,
      minimumWall: 3,
      allowedSeconds: 300,
      expiresAt: shop.time + 100000,
    });
  });
  await page.getByRole('button', { name: /^Order from Moro Cycles/ }).click();
  await expect(page.getByLabel('Weight', { exact: true })).toHaveText(/\d g$/);
  await page.getByRole('button', { name: 'Drill 6 mm' }).click();
  await page.getByRole('application').focus();
  // Up 12, then left: 33 presses reach 33 mm, one more stops on the bolt's line at 33.5.
  for (let step = 0; step < 2; step++) await page.keyboard.press('Shift+ArrowUp');
  for (let step = 0; step < 2; step++) await page.keyboard.press('ArrowUp');
  for (let step = 0; step < 6; step++) await page.keyboard.press('Shift+ArrowLeft');
  for (let step = 0; step < 3; step++) await page.keyboard.press('ArrowLeft');
  await expect.poll(() => guidesShown(page)).toBe(0);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => guidesShown(page)).toBe(1);
  await page.keyboard.press('Enter');
  await expect.poll(() => cutsOf(page, 'half-spec')).toEqual([{ kind: 'hole', x: -33.5, y: 12, diameter: 6 }]);
  // The next press goes on to the whole millimetre: no press is lost.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await cutsOf(page, 'half-spec'))[1]).toEqual({ kind: 'hole', x: -34, y: 12, diameter: 6 });
});
