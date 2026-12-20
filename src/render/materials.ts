import * as THREE from 'three';

// Sculta scripts name a material (`mat("enamel")`); the page swaps in these tuned materials, so
// every model shares one look whatever colour its script used.
const library = new Map<string, THREE.Material>();

function physical(name: string, parameters: THREE.MeshPhysicalMaterialParameters): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial(parameters);
  material.name = name;
  library.set(name, material);
  return material;
}

// A look run that compares page colours sets this before the game loads; players never do.
const trialColours = (globalThis as { kerfTrialColours?: { paper?: string; sheet?: string } }).kerfTrialColours;

export const palette = {
  paper: new THREE.Color(trialColours?.paper ?? '#ebe8e1'),
  /** The drafting sheet under the part on the bench: a little lighter than the page. */
  sheet: new THREE.Color(trialColours?.sheet ?? '#efece5'),
  ink: new THREE.Color('#2c4c9c'),
  shadow: new THREE.Color('#2a2a38'),
};

physical('enamel', { color: '#ebe6da', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 1.4 });
physical('enamel_dark', { color: '#c9c4b8', roughness: 0.5, clearcoat: 0.2 });
physical('graphite', { color: '#2b2d32', roughness: 0.62 });
physical('graphite_soft', { color: '#45484f', roughness: 0.7 });
physical('steel', { color: '#c4c9d0', metalness: 1, roughness: 0.24, envMapIntensity: 2.2 });
physical('dark_steel', { color: '#7b818a', metalness: 1, roughness: 0.34, envMapIntensity: 2 });
physical('signal', { color: '#ee5a24', roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 1.4 });
export const beltTexture = makeBeltTexture();
physical('rubber', { color: '#ffffff', map: beltTexture, roughness: 0.86 });
physical('concrete', { color: '#a8a49b', roughness: 0.9 });
physical('paint', { color: '#f1efe8', roughness: 0.7 });
physical('asphalt', { color: '#4a4b4f', roughness: 0.95 });
physical('rubber_solid', { color: '#232428', roughness: 0.85 });
physical('tote', { color: '#2c4c9c', roughness: 0.55, clearcoat: 0.2 });
physical('glass_dark', { color: '#1d2530', roughness: 0.08, metalness: 0.2, envMapIntensity: 2.2 });
physical('scan_light', { color: '#7fb4ff', emissive: '#8fc0ff', emissiveIntensity: 2.4, roughness: 0.3 });
physical('wood', { color: '#b88a5a', roughness: 0.8 });
// Plain see-through glass: real transmission draws the whole scene a second time each frame.
physical('glass', { color: '#dfe9ee', roughness: 0.08, transparent: true, opacity: 0.45 });
physical('lamp_green', { color: '#2b8f5a', emissive: '#3dd68c', emissiveIntensity: 1.6, roughness: 0.3 });
physical('lamp_amber', { color: '#a06a10', emissive: '#ffb020', emissiveIntensity: 1.6, roughness: 0.3 });
physical('lamp_red', { color: '#8f2b2b', emissive: '#ff4a3d', emissiveIntensity: 1.6, roughness: 0.3 });
physical('lamp_off', { color: '#3a3c40', roughness: 0.3 });

/** Fine ribs across the belt; the line scrolls its offset so the belt visibly runs. */
function makeBeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#2a2b2f';
  context.fillRect(0, 0, 64, 64);
  context.fillStyle = '#34353a';
  for (let x = 0; x < 64; x += 16) context.fillRect(x, 0, 5, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  // One rib every 4 cm along the belt (the box UVs span 0..1 per face, so the line sets repeat).
  return texture;
}

// Stock materials for the parts a shop makes.
export const stockMaterials = {
  aluminium: physical('aluminium', { color: '#c9ced5', metalness: 1, roughness: 0.34, envMapIntensity: 1.7 }),
  steel: physical('mild_steel', { color: '#8e969f', metalness: 1, roughness: 0.38, envMapIntensity: 1.7 }),
  titanium: physical('titanium', { color: '#a19cb0', metalness: 1, roughness: 0.34, envMapIntensity: 1.7 }),
  brass: physical('brass', { color: '#cfa24e', metalness: 1, roughness: 0.3, envMapIntensity: 1.8 }),
};

/** Fine dark lines along a part's edges, as on a drawing: they make holes read from afar. */
export const partEdgeMaterial = new THREE.LineBasicMaterial({ color: '#1f2125', transparent: true, opacity: 0.45 });
const partEdges = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();

export function edgesOfPart(geometry: THREE.BufferGeometry): THREE.EdgesGeometry {
  let edges = partEdges.get(geometry);
  if (!edges) {
    edges = new THREE.EdgesGeometry(geometry, 35);
    partEdges.set(geometry, edges);
  }
  return edges;
}

export function disposeEdgesOfPart(geometry: THREE.BufferGeometry): void {
  partEdges.get(geometry)?.dispose();
  partEdges.delete(geometry);
}

export function namedMaterial(name: string): THREE.Material | undefined {
  return library.get(name);
}

export function lampMaterial(state: 'running' | 'waiting' | 'blocked' | 'off'): THREE.Material {
  const name = { running: 'lamp_green', waiting: 'lamp_amber', blocked: 'lamp_red', off: 'lamp_off' }[state];
  return library.get(name)!;
}
