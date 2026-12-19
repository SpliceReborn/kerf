import * as THREE from 'three';
import { runSculta } from '../sculta/client.ts';
import { parseGlb } from './load-glb.ts';
import { productionStagePart, productionStageScripts, type Blank, type Cut } from '../game/parts.ts';

export interface PartStages {
  /** Index 0 is the sawn blank; then plungeSteps entries per cut, in machining order. */
  stages: THREE.BufferGeometry[];
}

/**
 * Production stages for each job, built by Sculta in the background the moment a job starts.
 * Until they arrive, the line shows the finished part the bench already made.
 */
export class PartGeometryStore {
  private stages = new Map<string, PartStages | 'loading' | 'failed'>();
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
    if (known === 'loading' || known === 'failed') return null;
    if (known) return known;
    this.stages.set(key, 'loading');
    void this.load(key, blank, cuts);
    return null;
  }

  private async load(key: string, blank: Blank, cuts: Cut[]): Promise<void> {
    const scripts = productionStageScripts(blank, cuts);
    const results = await runSculta(scripts.map((script, index) => ({ script, glb: productionStagePart(index) })));
    const stages: THREE.BufferGeometry[] = [];
    for (const result of results) {
      if (!result.ok || !result.glb) {
        console.error('Sculta could not build a production stage', result.error);
        this.stages.set(key, 'failed');
        return;
      }
      const meshes = await parseGlb(result.glb);
      stages.push([...meshes.values()][0]!.geometry);
    }
    this.stages.set(key, { stages });
    if (!this.finished.has(key)) this.finished.set(key, stages.at(-1)!);
  }
}

/** Order ids repeat when a new shop starts, so the cuts are part of the key. */
export function jobKey(orderId: string, cuts: unknown): string {
  return `${orderId}:${JSON.stringify(cuts)}`;
}
