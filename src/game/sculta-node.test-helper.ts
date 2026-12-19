// Runs Sculta scripts in Node for the unit tests (the browser uses a worker instead).
import { loadSculta } from 'sculta-3d';

export async function measurePart(script: string): Promise<{ volume: number; thinnestWall: number | null; components: number }> {
  const engine = await loadSculta();
  const session = engine.createSession();
  try {
    const observation = session.eval(script, { strict: true });
    if (!observation.ok) throw new Error(observation.text);
    const invariants = session.invariants('part');
    return {
      volume: invariants.volume,
      thinnestWall: session.features('part').features.wall_thickness?.min ?? null,
      components: invariants.components,
    };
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
