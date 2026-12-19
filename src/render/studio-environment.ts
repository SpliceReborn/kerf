import * as THREE from 'three';

/**
 * A product-photography studio for reflections: a soft gradient surround with three bright
 * softboxes overhead. Seen from above, metal mostly mirrors the ceiling, so this is what
 * makes machined aluminium read as bright metal instead of grey plastic.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const studio = new THREE.Scene();
  const sphere = new THREE.SphereGeometry(100, 48, 24);
  const colours = new Float32Array(sphere.attributes.position!.count * 3);
  const top = new THREE.Color('#f7f5f0');
  const horizon = new THREE.Color('#bdb8ae');
  const floor = new THREE.Color('#5a5650');
  const colour = new THREE.Color();
  for (let i = 0; i < sphere.attributes.position!.count; i++) {
    const height = sphere.attributes.position!.getY(i) / 100;
    if (height > 0) colour.lerpColors(horizon, top, Math.pow(height, 0.6));
    else colour.lerpColors(horizon, floor, Math.pow(-height, 0.5));
    colour.toArray(colours, i * 3);
  }
  sphere.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  studio.add(new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  const softbox = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 4.8), side: THREE.DoubleSide });
  const boxes: Array<[number, number, number, number, number]> = [
    // x, y, z, width, depth
    [0, 60, 0, 70, 30],
    [-55, 45, 35, 40, 18],
    [50, 50, -40, 30, 50],
    // Opposite the camera: flat tops seen at the game's angle mirror this one, so parts gleam.
    [-45, 55, -55, 90, 60],
  ];
  // The big panel opposite the camera is dimmer: bright enough to make metal gleam, not so
  // bright that a flat part turns into a white card.
  const dimSoftbox = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.9, 1.85), side: THREE.DoubleSide });
  for (const [x, y, z, width, depth] of boxes) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), width === 90 ? dimSoftbox : softbox);
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  }
  const generator = new THREE.PMREMGenerator(renderer);
  const texture = generator.fromScene(studio, 0.02).texture;
  generator.dispose();
  return texture;
}
