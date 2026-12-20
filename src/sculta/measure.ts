// How a part is measured: one rule for the worker in the browser and the unit tests in Node.
import type { ScultaSession } from 'sculta-3d';
import type { WallCheck } from '../game/parts.ts';
import type { Measurement } from './protocol.ts';

const clearanceLine = /^query: clearance\(wall_(\d+), wall_(\d+)\): (CLEAR min_dist=([\d.]+)|INTERSECTING|CONTACT)/;

/**
 * Thinnest of the listed walls, by Sculta's exact distance between the two solids of each pair.
 * Solids that run into each other are one opening and have no wall; solids that only touch
 * leave a wall of nothing.
 */
function thinnestListedWall(session: ScultaSession, walls: WallCheck): number | null {
  if (walls.pairs.length === 0) return null;
  const names = walls.solids.map((_, index) => `wall_${index}`);
  const script = [
    ...walls.solids.map((solid, index) => `${names[index]} = ${solid}`),
    ...walls.pairs.map(([a, b]) => `clearance(${names[a]}, ${names[b]})`),
  ].join('\n');
  const observation = session.eval(script, { strict: true });
  if (!observation.ok) throw new Error(`Sculta could not measure the walls: ${observation.text.slice(0, 300)}`);
  const answers = observation.text.split('\n').map((line) => clearanceLine.exec(line)).filter((match) => match !== null);
  // An answer that cannot be read fails the measurement: it must never pass as "no thin wall".
  if (answers.length !== walls.pairs.length) throw new Error(`Sculta answered ${answers.length} of ${walls.pairs.length} wall questions`);
  let thinnest: number | null = null;
  for (const answer of answers) {
    if (answer[3] === 'INTERSECTING') continue;
    const distance = answer[3] === 'CONTACT' ? 0 : Number(answer[4]);
    if (thinnest === null || distance < thinnest) thinnest = distance;
  }
  // The solids were only for measuring: later steps and exports must not see them.
  session.eval(names.map((name) => `del("${name}")`).join('\n'), { strict: true });
  return thinnest;
}

/**
 * Measures a named part. The thinnest wall is the smaller of two Sculta measurements:
 * 1. its wall analysis, which samples the surface (about 120 points) and can miss a thin wall;
 * 2. its exact distance between the openings listed in `walls`.
 */
export function measurePart(session: ScultaSession, part: string, walls?: WallCheck): Measurement {
  const invariants = session.invariants(part);
  const sampled = session.features(part).features.wall_thickness?.min ?? null;
  const listed = walls ? thinnestListedWall(session, walls) : null;
  const thinnestWall = sampled === null ? listed : listed === null ? sampled : Math.min(sampled, listed);
  return {
    volume: invariants.volume,
    thinnestWall,
    boundsMin: invariants.bbox_min,
    boundsMax: invariants.bbox_max,
    watertight: invariants.watertight,
    triangles: invariants.tris,
    pieces: invariants.components,
  };
}
