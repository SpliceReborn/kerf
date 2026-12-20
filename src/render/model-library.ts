import * as THREE from 'three';
import { buildModel } from '../sculta/client.ts';
import { parseGlb, projectUvsFromAbove, type PartMeshes } from './load-glb.ts';
import * as models from '../models/station-models.ts';
import { palette } from './materials.ts';

export type ModelName =
  | 'conveyor'
  | 'gantry'
  | 'bridge'
  | 'drillCarriage'
  | 'drillQuill'
  | 'millCarriage'
  | 'millQuill'
  | 'tierBandsTwo'
  | 'tierBandsThree'
  | 'drillKitTwo'
  | 'drillKitThree'
  | 'millKitTwo'
  | 'millKitThree'
  | 'foremanDesk'
  | 'sawCarriage'
  | 'sawArm'
  | 'sawBlade'
  | 'stockRack'
  | 'stockSheet'
  | 'inspection'
  | 'scanner'
  | 'robotBase'
  | 'robotUpper'
  | 'robotFore'
  | 'robotQuill'
  | 'tote'
  | 'truck'
  | 'slab'
  | 'walkway'
  | 'road';

/** Belt length of one line: from the stock rack's feed to the end of the packing station. */
export const conveyorLength = 640;
export const slabSize = { length: 900, depth: 1060 };

export const scripts: Record<ModelName, string> = {
  conveyor: models.conveyorScript(conveyorLength),
  gantry: models.gantryFrameScript,
  bridge: models.bridgeScript,
  drillCarriage: models.drillCarriageScript,
  drillQuill: models.drillQuillScript,
  millCarriage: models.millCarriageScript,
  millQuill: models.millQuillScript,
  tierBandsTwo: models.tierBandsTwoScript,
  tierBandsThree: models.tierBandsThreeScript,
  drillKitTwo: models.drillKitTwoScript,
  drillKitThree: models.drillKitThreeScript,
  millKitTwo: models.millKitTwoScript,
  millKitThree: models.millKitThreeScript,
  foremanDesk: models.foremanDeskScript,
  sawCarriage: models.sawCarriageScript,
  sawArm: models.sawArmScript,
  sawBlade: models.sawBladeScript,
  stockRack: models.stockRackScript,
  stockSheet: models.stockSheetScript,
  inspection: models.inspectionFrameScript,
  scanner: models.scannerScript,
  robotBase: models.robotBaseScript,
  robotUpper: models.robotUpperArmScript,
  robotFore: models.robotForearmScript,
  robotQuill: models.robotQuillScript,
  tote: models.toteScript,
  truck: models.truckScript,
  slab: models.floorSlabScript(slabSize.length, slabSize.depth),
  walkway: models.walkwayScript(slabSize.length - 60, [-115, -345, -575, -805].map((z) => -z)),
  road: models.roadScript(2600),
};

export interface ModelLibrary {
  /** A fresh copy of a model: new meshes sharing the built geometry and materials. */
  copy(name: ModelName): THREE.Group;
  /** The same model drawn as ink lines, for things not yet bought. */
  ghost(name: ModelName): THREE.Group;
  /** How many models Sculta built, their parts, and the time it took. */
  statistics: { models: number; parts: number; triangles: number };
}

const inkLines = new THREE.LineBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.5, depthWrite: false });
const edgeCache = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();

function edgesOf(geometry: THREE.BufferGeometry): THREE.EdgesGeometry {
  let edges = edgeCache.get(geometry);
  if (!edges) {
    edges = new THREE.EdgesGeometry(geometry, 30);
    edgeCache.set(geometry, edges);
  }
  return edges;
}

/**
 * Builds every factory model with Sculta, reporting each as it lands so the intro can show
 * the factory assembling itself.
 */
export async function buildLibrary(onModel: (name: ModelName, done: number, total: number) => void): Promise<ModelLibrary> {
  const built = new Map<ModelName, PartMeshes>();
  const names = Object.keys(scripts) as ModelName[];
  const statistics = { models: 0, parts: 0, triangles: 0 };
  let done = 0;
  await Promise.all(
    names.map(async (name) => {
      const parts = await parseGlb(await buildModel(scripts[name]));
      // Sculta exports no texture coordinates; the belt needs them for its moving ribs.
      if (name === 'conveyor') projectUvsFromAbove(parts.get('belt')!.geometry, 4);
      built.set(name, parts);
      statistics.models += 1;
      statistics.parts += parts.size;
      for (const mesh of parts.values()) statistics.triangles += (mesh.geometry.index?.count ?? 0) / 3;
      onModel(name, ++done, names.length);
    }),
  );
  return {
    statistics,
    copy(name) {
      const group = new THREE.Group();
      group.name = name;
      for (const [partName, mesh] of built.get(name)!) {
        const clone = mesh.clone();
        clone.name = partName;
        group.add(clone);
      }
      return group;
    },
    ghost(name) {
      const group = new THREE.Group();
      group.name = `${name}-ghost`;
      for (const mesh of built.get(name)!.values()) group.add(new THREE.LineSegments(edgesOf(mesh.geometry), inkLines));
      return group;
    },
  };
}
