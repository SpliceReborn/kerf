import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSculta } from 'sculta-3d';
import * as models from './station-models.ts';

test('every factory model builds in strict mode', async () => {
  const engine = await loadSculta();
  const scripts: Record<string, string> = {
    conveyor: models.conveyorScript(400),
    slab: models.floorSlabScript(800, 600),
    walkway: models.walkwayScript(700, [100, 300]),
    road: models.roadScript(900),
  };
  for (const [name, value] of Object.entries(models)) {
    if (typeof value === 'string') scripts[name] = value;
  }
  const failures: string[] = [];
  for (const [name, script] of Object.entries(scripts)) {
    const session = engine.createSession();
    try {
      const observation = session.eval(script, { strict: true });
      if (!observation.ok) failures.push(`${name}: ${observation.text.slice(0, 300)}`);
      else if (observation.warnings.length) failures.push(`${name} warns: ${observation.warnings.join('; ').slice(0, 300)}`);
    } catch (error) {
      failures.push(`${name}: ${String(error).slice(0, 300)}`);
    } finally {
      session.free();
    }
  }
  assert.deepEqual(failures, []);
});
