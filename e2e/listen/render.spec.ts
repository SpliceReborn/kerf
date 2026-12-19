// Not a behaviour check of the game: renders every sound to a WAV file with a picture of its
// spectrum and a loudness figure, for judging the sound without (or before) listening.
// Run on the dev server: E2E_BASE_URL=http://localhost:4380 npx playwright test e2e/listen --project=desktop
// E2E_LISTEN_DIR picks the folder (default test-results/listen). Pictures and loudness need ffmpeg.
import { test, expect } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Rendered } from '../../src/sound-board.ts';

const folder = process.env.E2E_LISTEN_DIR ?? 'test-results/listen';
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

/** Loudest 0.4 seconds and whole-file loudness, in LUFS (how loud a person hears it; -23 is broadcast speech). */
function loudness(file: string): { momentary: number; integrated: number } {
  const log = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'apad=pad_dur=0.5,ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const momentary = [...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map((match) => Number(match[1]));
  const integrated = /Integrated loudness:\s*I:\s*(-?[\d.]+)/.exec(log)?.[1];
  return { momentary: Math.max(...momentary, -120), integrated: Number(integrated ?? -120) };
}

test('renders every sound to a file and measures it', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/sounds.html');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  const rendered = await page.evaluate(() => (window as unknown as { kerfSounds: { renderEverything(): Promise<Rendered[]> } }).kerfSounds.renderEverything());
  mkdirSync(folder, { recursive: true });
  const rows: string[] = ['| Sound | Kind | Seconds | Peak | Loudest 0.4 s (LUFS) | Whole (LUFS) |', '|---|---|---|---|---|---|'];
  for (const sound of rendered) {
    const file = `${folder}/${sound.name}.wav`;
    writeFileSync(file, Buffer.from(sound.wav, 'base64'));
    let heard = { momentary: NaN, integrated: NaN };
    if (hasFfmpeg) {
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-lavfi', 'showspectrumpic=s=900x360:legend=1:scale=log:fscale=log', `${folder}/${sound.name}.png`]);
      heard = loudness(file);
    }
    rows.push(`| ${sound.name} | ${sound.kind} | ${sound.seconds.toFixed(2)} | ${sound.peak.toFixed(3)} | ${heard.momentary.toFixed(1)} | ${heard.integrated.toFixed(1)} |`);
    expect.soft(sound.level, `${sound.name} is not silent`).toBeGreaterThan(0.001);
    expect.soft(sound.peak, `${sound.name} does not distort`).toBeLessThan(1);
    if (sound.kind === 'sound') expect.soft(sound.lastSample, `${sound.name} ends on silence`).toBeLessThan(0.001);
  }
  writeFileSync(`${folder}/report.md`, `# Kerf sounds, rendered ${new Date().toISOString()}\n\n${rows.join('\n')}\n`);
  console.log(rows.join('\n'));
});
