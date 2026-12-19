import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { namedMaterial } from './materials.ts';

const loader = new GLTFLoader();

/** Every named part of a Sculta scene, as meshes keyed by part name. */
export type PartMeshes = Map<string, THREE.Mesh>;

/**
 * Parses Sculta GLB bytes. Sculta exports Y-up, so its Z-up scripts arrive upright.
 * Materials whose name is in the library are swapped for the tuned shared material.
 */
export async function parseGlb(bytes: Uint8Array): Promise<PartMeshes> {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const gltf = await loader.parseAsync(buffer, '');
  const parts: PartMeshes = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const original = object.material as THREE.Material;
    const shared = namedMaterial(original.name);
    if (shared) {
      original.dispose();
      object.material = shared;
    }
    object.castShadow = true;
    object.receiveShadow = true;
    // Bake the node transform into the geometry so callers can place meshes freely.
    object.geometry.applyMatrix4(object.matrixWorld);
    object.position.set(0, 0, 0);
    object.rotation.set(0, 0, 0);
    object.scale.set(1, 1, 1);
    parts.set(object.name || object.parent?.name || `part${parts.size}`, object);
  });
  return parts;
}

/**
 * Sculta exports no texture coordinates. Projects them from above (world X and Z), so a
 * texture repeats every `centimetres` along the floor.
 */
export function projectUvsFromAbove(geometry: THREE.BufferGeometry, centimetres: number): void {
  const positions = geometry.getAttribute('position');
  const uvs = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++) {
    uvs[i * 2] = positions.getX(i) / centimetres;
    uvs[i * 2 + 1] = positions.getZ(i) / centimetres;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/** Wraps a set of part meshes in one group. */
export function groupOf(parts: PartMeshes, names?: string[]): THREE.Group {
  const group = new THREE.Group();
  for (const [name, mesh] of parts) {
    if (!names || names.includes(name)) group.add(mesh);
  }
  return group;
}
