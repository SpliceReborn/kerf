// Messages between the page and the Sculta worker. A job runs its steps in order in one fresh
// session, so a later step can build on a part an earlier step made (`p = p | cut(...)`).

import type { WallCheck } from '../game/parts.ts';

export interface Step {
  script: string;
  /** Export the named part as GLB, or 'scene' for every named part as separate nodes. */
  glb?: string;
  /** Measure the named part (volume, thinnest wall, bounds). */
  measure?: string;
  /** With `measure`: the walls Sculta measures exactly, on top of its sampled wall analysis. */
  walls?: WallCheck;
  /** Draw a dimensioned blueprint of every named part. */
  blueprint?: boolean;
}

export interface Measurement {
  volume: number;
  /** Thinnest wall Sculta found, in model units (null when it found none to measure). */
  thinnestWall: number | null;
  boundsMin: [number, number, number];
  boundsMax: [number, number, number];
  watertight: boolean;
  triangles: number;
  /** Separate solid pieces: more than one means a cut split the part. */
  pieces: number;
}

export interface StepResult {
  ok: boolean;
  error?: string;
  glb?: Uint8Array;
  measurement?: Measurement;
  blueprint?: string;
  milliseconds: number;
}

export interface JobRequest {
  id: number;
  steps: Step[];
}

export interface JobResponse {
  id: number;
  results: StepResult[];
  /** Set when the engine could not load at all. */
  fatal?: string;
}
