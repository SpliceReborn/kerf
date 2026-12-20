// Runs Sculta scripts in Node for the unit tests (the browser uses a worker instead).
import { loadSculta } from 'sculta-3d';
import { measurePart as measure } from '../sculta/measure.ts';
import type { WallCheck } from './parts.ts';

export async function measurePart(script: string, walls?: WallCheck): Promise<{ volume: number; thinnestWall: number | null; components: number }> {
  const engine = await loadSculta();
  const session = engine.createSession();
  try {
    const observation = session.eval(script, { strict: true });
    if (!observation.ok) throw new Error(observation.text);
    // The same rule the browser's worker uses.
    const measured = measure(session, 'part', walls);
    return { volume: measured.volume, thinnestWall: measured.thinnestWall, components: measured.pieces };
  } finally {
    session.free();
  }
}

export async function runStages(scripts: string[], parts: string[]): Promise<number[]> {
  const engine = await loadSculta();
  const session = engine.createSession();
  try {
    return scripts.map((script, index) => {
      const observation = session.eval(script, { strict: true });
      if (!observation.ok) throw new Error(`stage ${index}: ${observation.text}`);
      return session.invariants(parts[index]!).volume;
    });
  } finally {
    session.free();
  }
}
