// Look run: other page colours and other message styles, side by side with today's, for
// Darren to choose from (20 Dec 2026). Nothing in the game changes: the run swaps colours and
// styles in the page it has open. Pictures: <folder>/alternatives/.
import { test, expect, type Page } from '@playwright/test';
import { drillFourHoles, openFirstOrder, openNewShop } from '../game/kerf.ts';

const folder = `${process.env.E2E_LOOK_DIR ?? 'e2e-results/look'}/alternatives`;

/** Page colours: the three paper tones of the page, and the two the 3D scenes use. */
const papers: Record<string, { paper: string; raised: string; sunk: string; sheet: string } | null> = {
  'paper-1-cream-today': null,
  'paper-2-cool-grey': { paper: '#e4e7ea', raised: '#f4f5f6', sunk: '#d8dce0', sheet: '#e9ecef' },
  'paper-3-plain-white': { paper: '#eeeeec', raised: '#fbfbfa', sunk: '#e2e2df', sheet: '#f2f2f0' },
};

/** Message styles: how a message shows paid, late or refused without the bar down its side. */
const messages: Record<string, string> = {
  'messages-1-side-bar-today': '',
  'messages-2-dot': `
    .toast { border-left: 1px solid var(--rule); padding-left: 32px; position: relative; }
    .toast::before { content: ''; position: absolute; left: 13px; top: 14px; width: 9px; height: 9px; border-radius: 50%; background: var(--ink); }
    .toast.paid::before { background: var(--good); }
    .toast.late::before, .toast.refused::before { background: var(--bad); }
    .toast.level::before { background: var(--signal); }
    .tour { border-left: 1px solid var(--rule); padding-left: 14px; }`,
  'messages-3-tinted': `
    .toast { border: 1px solid color-mix(in srgb, var(--ink) 40%, transparent); background: color-mix(in srgb, var(--ink) 8%, var(--paper-raised)); }
    .toast.paid { border-color: color-mix(in srgb, var(--good) 45%, transparent); background: color-mix(in srgb, var(--good) 9%, var(--paper-raised)); }
    .toast.late, .toast.refused { border-color: color-mix(in srgb, var(--bad) 45%, transparent); background: color-mix(in srgb, var(--bad) 8%, var(--paper-raised)); }
    .toast.level { border-color: color-mix(in srgb, var(--signal) 45%, transparent); background: color-mix(in srgb, var(--signal) 9%, var(--paper-raised)); }
    .tour { border: 1px solid color-mix(in srgb, var(--signal) 50%, transparent); padding-left: 14px; }`,
};

/** Adds styles that outlive a reload and win over the game's own, whichever loads last. */
async function addStyles(page: Page, css: string): Promise<void> {
  await page.addInitScript((styles) => {
    document.addEventListener('DOMContentLoaded', () => {
      const node = document.createElement('style');
      node.textContent = styles;
      document.head.append(node);
    });
  }, css);
}

for (const [name, colours] of Object.entries(papers)) {
  test(`captures the page colour "${name}"`, async ({ page }, testInfo) => {
    const shot = (moment: string) => page.screenshot({ path: `${folder}/${testInfo.project.name}-${name}-${moment}.png` });
    if (colours) {
      await page.addInitScript((trial) => {
        (window as unknown as { kerfTrialColours: unknown }).kerfTrialColours = trial;
      }, { paper: colours.paper, sheet: colours.sheet });
      await addStyles(page, `:root:root { --paper: ${colours.paper}; --paper-raised: ${colours.raised}; --paper-sunk: ${colours.sunk}; background: ${colours.paper}; }`);
    }
    await openNewShop(page);
    await shot('1-floor');
    await page.getByRole('region', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click();
    await openFirstOrder(page);
    await drillFourHoles(page);
    await expect(page.getByRole('button', { name: 'Make 8 on Line 1' })).toBeEnabled();
    // Fixed waits on purpose, here and below: the picture wants colours that have stopped changing.
    await page.waitForTimeout(400);
    await shot('2-bench');
    await page.getByRole('button', { name: 'Make 8 on Line 1' }).click();
    await page.waitForTimeout(9000);
    await shot('3-line-running');
  });
}

for (const [name, css] of Object.entries(messages)) {
  test(`captures the message style "${name}"`, async ({ page }, testInfo) => {
    if (css) await addStyles(page, css);
    await openNewShop(page);
    // One message of each kind, through the game's own message maker.
    await page.evaluate(() => {
      const show = (window as unknown as { kerf: { toast(title: string, detail: string, kind: string): void } }).kerf.toast;
      show('Halden Aero paid $207', 'On time. Reputation +1', 'paid');
      show('Moro Cycles paid $118', 'Late: paid 60%. Reputation -1', 'late');
      show('Not started', 'Every line is busy', 'refused');
      show('Level 2', 'New in the shop: Line 2', 'level');
    });
    await expect(page.locator('.toast')).toHaveCount(4);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${folder}/${testInfo.project.name}-${name}.png` });
  });
}
