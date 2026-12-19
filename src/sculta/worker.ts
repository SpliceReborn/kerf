/// <reference lib="webworker" />
// Runs the Sculta engine off the main thread, so cutting a part never stalls the animation.
import { loadSculta, type ScultaEngine, type ScultaSession } from 'sculta-3d/edge';
import wasmUrl from 'sculta-3d/sculta.wasm?url';
import type { JobRequest, JobResponse, Measurement, Step, StepResult } from './protocol.ts';

let enginePromise: Promise<ScultaEngine> | null = null;

function getEngine(): Promise<ScultaEngine> {
  enginePromise ??= loadSculta(fetch(wasmUrl));
  return enginePromise;
}

function measure(session: ScultaSession, part: string): Measurement {
  const invariants = session.invariants(part);
  const wall = session.features(part).features.wall_thickness;
  return {
    volume: invariants.volume,
    thinnestWall: wall ? wall.min : null,
    boundsMin: invariants.bbox_min,
    boundsMax: invariants.bbox_max,
    watertight: invariants.watertight,
    triangles: invariants.tris,
    pieces: invariants.components,
  };
}

function runStep(session: ScultaSession, step: Step): StepResult {
  const started = performance.now();
  const observation = session.eval(step.script, { strict: true });
  if (!observation.ok) {
    return { ok: false, error: observation.text.slice(0, 400), milliseconds: performance.now() - started };
  }
  const result: StepResult = { ok: true, milliseconds: 0 };
  if (step.glb) {
    result.glb = step.glb === 'scene' ? session.exportSceneBytes('glb') : session.exportBytes('glb', { part: step.glb });
  }
  if (step.measure) result.measurement = measure(session, step.measure);
  if (step.blueprint) result.blueprint = session.exportSceneSvg();
  result.milliseconds = performance.now() - started;
  return result;
}

self.onmessage = async (event: MessageEvent<JobRequest>) => {
  const { id, steps } = event.data;
  let engine: ScultaEngine;
  try {
    engine = await getEngine();
  } catch (error) {
    const response: JobResponse = { id, results: [], fatal: String(error) };
    self.postMessage(response);
    return;
  }
  const session = engine.createSession();
  const results: StepResult[] = [];
  try {
    for (const step of steps) {
      let result: StepResult;
      try {
        result = runStep(session, step);
      } catch (error) {
        result = { ok: false, error: error instanceof Error ? error.message : String(error), milliseconds: 0 };
      }
      results.push(result);
      // Later steps build on this one, so stop at the first failure.
      if (!result.ok) break;
    }
  } finally {
    session.free();
  }
  const transfers = results.flatMap((result) => (result.glb ? [result.glb.buffer as ArrayBuffer] : []));
  const response: JobResponse = { id, results };
  self.postMessage(response, transfers);
};
