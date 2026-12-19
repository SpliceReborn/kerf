import * as THREE from 'three';
import { runSculta } from '../sculta/client.ts';
import { parseGlb } from './load-glb.ts';
import { disposeEdgesOfPart, edgesOfPart } from './materials.ts';
import { productionStagePart, productionStageScripts, type Blank, type Cut } from '../game/parts.ts';

export interface PartStages {
  /** Index 0 is the sawn blank; then plungeSteps entries per cut, in machining order. */
  stages: THREE.BufferGeometry[];
}

/**
 * Production stages for each job, built by Sculta in the background the moment a job starts.
 * Until they arrive, the line shows the finished part the bench already made.
 */
/** Marks a job whose stages are on their way; a fresh one per request, so a late answer is known. */
interface Loading {
  loading: true;
}

export class PartGeometryStore {
  private stages = new Map<string, PartStages | Loading | 'failed'>();
  private finished = new Map<string, THREE.BufferGeometry>();

  /** The bench hands over its finished part so the line has something to show at once. */
  rememberFinished(key: string, geometry: THREE.BufferGeometry): void {
    this.finished.set(key, geometry);
  }

  finishedFor(key: string): THREE.BufferGeometry | undefined {
    return this.finished.get(key);
  }

  stagesFor(key: string, blank: Blank, cuts: Cut[]): PartStages | null {
    const known = this.stages.get(key);
    // After a failure the line keeps showing the finished part rather than asking again.
    if (known === 'failed' || (known && 'loading' in known)) return null;
    if (known) return known;
    const loading: Loading = { loading: true };
    this.stages.set(key, loading);
    void this.load(key, loading, blank, cuts);
    return null;
  }

  private async load(key: string, loading: Loading, blank: Blank, cuts: Cut[]): Promise<void> {
    const scripts = productionStageScripts(blank, cuts);
    const results = await runSculta(scripts.map((script, index) => ({ script, glb: productionStagePart(index) })));
    const stages: THREE.BufferGeometry[] = [];
    for (const result of results) {
      if (!result.ok || !result.glb) {
        console.error('Sculta could not build a production stage', result.error);
        for (const geometry of stages) disposePart(geometry);
        if (this.stages.get(key) === loading) this.stages.set(key, 'failed');
        return;
      }
      // One stage per task, edges included, so a long job never holds up a frame.
      const geometry = [...(await parseGlb(result.glb)).values()][0]!.geometry;
      edgesOfPart(geometry);
      stages.push(geometry);
      await nextTask();
    }
    // The job may have finished while its stages were on their way.
    if (this.stages.get(key) !== loading) {
      for (const geometry of stages) disposePart(geometry);
      return;
    }
    this.stages.set(key, { stages });
    if (!this.finished.has(key)) this.finished.set(key, stages.at(-1)!);
  }

  /** Frees the shapes of jobs no longer on any line. */
  keepOnly(keys: Set<string>): void {
    const freed = new Set<THREE.BufferGeometry>();
    for (const [key, known] of this.stages) {
      if (keys.has(key)) continue;
      if (typeof known === 'object' && 'stages' in known) for (const geometry of known.stages) freed.add(geometry);
      this.stages.delete(key);
    }
    for (const [key, geometry] of this.finished) {
      if (keys.has(key)) continue;
      freed.add(geometry);
      this.finished.delete(key);
    }
    for (const geometry of freed) disposePart(geometry);
  }
}

function disposePart(geometry: THREE.BufferGeometry): void {
  disposeEdgesOfPart(geometry);
  geometry.dispose();
}

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Order ids repeat when a new shop starts, so the cuts are part of the key. */
export function jobKey(orderId: string, cuts: unknown): string {
  return `${orderId}:${JSON.stringify(cuts)}`;
}
