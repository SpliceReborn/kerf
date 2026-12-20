// Look run: the guide lines and "Repeat" on a flange with six bolts, and a guide on the plate.
import { test, expect } from '@playwright/test';
import { aimAtPart, clickPart, guidesShown, openFirstOrder, openFlangeOrder, openShopWithoutTour } from '../game/kerf.ts';

const folder = process.env.E2E_LOOK_DIR ?? 'e2e-results/look';

test('captures the guides and an even ring of holes', async ({ page }, testInfo) => {
  const shot = (name: string) => page.screenshot({ path: `${folder}/${testInfo.project.name}-${name}.png` });
  const weight = page.getByLabel('Weight', { exact: true });
  await openShopWithoutTour(page);
  await openFirstOrder(page);
  await aimAtPart(page, -17.4, 18.4);
  await expect.poll(() => guidesShown(page)).toBe(1);
  await shot('alignment-plate-guide');
  await page.getByRole('button', { name: 'Close the bench' }).click();

  await openFlangeOrder(page);
  await page.getByRole('button', { name: 'Drill 6 mm' }).click();
  await aimAtPart(page, 18.3, 30.9);
  await expect.poll(() => guidesShown(page)).toBe(2);
  await shot('alignment-flange-guides');

  // Six small holes on the bolt circle, one between each pair of bolts; six larger ones inside.
  await page.getByRole('button', { name: 'Repeat around the centre' }).click();
  await clickPart(page, 18.3, 30.9);
  await expect(weight).toHaveText('88.8 g');
  await page.getByRole('button', { name: 'Drill 10 mm' }).click();
  await clickPart(page, 21.2, 0.3);
  await expect(page.getByRole('button', { name: /^Make \d+ on Line 1/ })).toBeEnabled({ timeout: 20_000 });
  await aimAtPart(page, 10.1, 17.6);
  await shot('alignment-flange-ring');
});
