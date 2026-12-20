import type { JobRequest, JobResponse, Step, StepResult } from './protocol.ts';

// Two workers: one keeps the design bench responsive while the other builds factory models
// and production stages in the background.
type Lane = 'interactive' | 'background';

class WorkerLane {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private nextId = 1;
  private pending = new Map<number, (response: JobResponse) => void>();
  /** Set when the worker itself could not start: every job then fails at once, none waits for ever. */
  private failure: string | null = null;

  constructor() {
    this.worker.onmessage = (event: MessageEvent<JobResponse>) => {
      const resolve = this.pending.get(event.data.id);
      this.pending.delete(event.data.id);
      resolve?.(event.data);
    };
    this.worker.onerror = (event) => {
      this.failure = event.message || 'its worker did not start';
      for (const [id, resolve] of this.pending) resolve({ id, results: [], fatal: this.failure });
      this.pending.clear();
    };
  }

  run(steps: Step[]): Promise<JobResponse> {
    const id = this.nextId++;
    if (this.failure !== null) return Promise.resolve({ id, results: [], fatal: this.failure });
    const request: JobRequest = { id, steps };
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.worker.postMessage(request);
    });
  }
}

const lanes: Partial<Record<Lane, WorkerLane>> = {};

function lane(name: Lane): WorkerLane {
  return (lanes[name] ??= new WorkerLane());
}

/** Total time spent inside Sculta, for the "built in your browser" counter. */
export const scultaStatistics = { jobs: 0, steps: 0, milliseconds: 0 };

export async function runSculta(steps: Step[], laneName: Lane = 'background'): Promise<StepResult[]> {
  const response = await lane(laneName).run(steps);
  if (response.fatal) throw new Error(`Sculta engine failed to load: ${response.fatal}`);
  scultaStatistics.jobs += 1;
  for (const result of response.results) {
    scultaStatistics.steps += 1;
    scultaStatistics.milliseconds += result.milliseconds;
  }
  return response.results;
}

/** Runs one script and returns every named part as GLB bytes. Throws when Sculta rejects it. */
export async function buildModel(script: string): Promise<Uint8Array> {
  const [result] = await runSculta([{ script, glb: 'scene' }]);
  if (!result?.ok || !result.glb) throw new Error(`Sculta could not build a model: ${result?.error ?? 'no result'}`);
  return result.glb;
}
