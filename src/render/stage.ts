import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { N8AOPass } from 'n8ao';
import { palette } from './materials.ts';
import { createStudioEnvironment } from './studio-environment.ts';

/** Drafting-vellum ground: fine grid every 10 cm, heavier every metre. */
function makePaperTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.fillStyle = `#${palette.paper.getHexString()}`;
  context.fillRect(0, 0, size, size);
  const cells = 10;
  for (let i = 0; i <= cells; i++) {
    const position = (i / cells) * size;
    const major = i === 0 || i === cells;
    context.strokeStyle = major ? 'rgba(44, 76, 156, 0.26)' : 'rgba(44, 76, 156, 0.12)';
    context.lineWidth = major ? 6 : 3;
    context.beginPath();
    context.moveTo(position, 0);
    context.lineTo(position, size);
    context.moveTo(0, position);
    context.lineTo(size, position);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: MapControls;
  sun: THREE.DirectionalLight;
  /** Called every frame with seconds since the last frame. */
  onFrame: Set<(seconds: number) => void>;
  /** Fits the camera and shadow box to a region of the floor (in centimetres). */
  frame(center: THREE.Vector3, radius: number, instant?: boolean): void;
  /** True while something covers the whole floor: the game still runs, nothing is drawn. */
  hidden: boolean;
}

export function createStage(container: HTMLElement): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.localClippingEnabled = true;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = palette.paper.clone();
  scene.fog = new THREE.Fog(palette.paper.clone(), 2600, 5200);

  scene.environment = createStudioEnvironment(renderer);
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(26, 1, 10, 12000);
  camera.position.set(900, 1100, 1100);

  const controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = false;
  controls.minDistance = 260;
  controls.maxDistance = 3800;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.12;
  controls.zoomToCursor = true;

  const sun = new THREE.DirectionalLight('#fff1dc', 3.4);
  sun.position.set(-700, 1400, 600);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.8;
  sun.shadow.radius = 4;
  const shadowCamera = sun.shadow.camera;
  shadowCamera.near = 100;
  shadowCamera.far = 4000;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight('#eef0f6', '#8f887a', 0.35));

  // The paper is unlit so it keeps its colour; a shadow-only plane sits just above it.
  const paperTexture = makePaperTexture(renderer);
  paperTexture.repeat.set(200, 200);
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(20000, 20000),
    new THREE.MeshBasicMaterial({ map: paperTexture }),
  );
  paper.rotation.x = -Math.PI / 2;
  paper.position.y = -6.2;
  scene.add(paper);
  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(20000, 20000),
    new THREE.ShadowMaterial({ color: palette.shadow, opacity: 0.34 }),
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = -6;
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const occlusion = new N8AOPass(scene, camera, 1, 1);
  occlusion.configuration.aoRadius = 40;
  occlusion.configuration.distanceFalloff = 1.2;
  occlusion.configuration.intensity = 2.2;
  occlusion.configuration.color = palette.shadow.clone();
  // OutputPass applies the sRGB conversion; doing it here too washes the colours out.
  occlusion.configuration.gammaCorrection = false;
  occlusion.setQualityMode('Medium');
  composer.addPass(occlusion);
  composer.addPass(new OutputPass());

  const onFrame = new Set<(seconds: number) => void>();

  function resize(): void {
    const width = container.clientWidth;
    const height = container.clientHeight;
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  let framing: { center: THREE.Vector3; position: THREE.Vector3 } | null = null;

  function frame(center: THREE.Vector3, radius: number, instant = false): void {
    const direction = new THREE.Vector3(0.62, 0.86, 0.95).normalize();
    const fit = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.min(1, camera.aspect * 0.9);
    const position = center.clone().addScaledVector(direction, fit);
    if (instant) {
      camera.position.copy(position);
      controls.target.copy(center);
      framing = null;
    } else {
      framing = { center: center.clone(), position };
    }
    const shadowExtent = Math.max(radius * 1.6, 500);
    shadowCamera.left = -shadowExtent;
    shadowCamera.right = shadowExtent;
    shadowCamera.top = shadowExtent;
    shadowCamera.bottom = -shadowExtent;
    shadowCamera.updateProjectionMatrix();
    sun.target.position.copy(center);
    sun.position.copy(center).add(new THREE.Vector3(-700, 1400, 600));
    controls.maxDistance = Math.max(3800, fit * 1.6);
  }

  const stage: Stage = { renderer, scene, camera, controls, sun, onFrame, frame, hidden: false };
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const seconds = Math.min(clock.getDelta(), 0.1);
    if (framing) {
      camera.position.lerp(framing.position, 1 - Math.pow(0.002, seconds));
      controls.target.lerp(framing.center, 1 - Math.pow(0.002, seconds));
      if (camera.position.distanceTo(framing.position) < 1) framing = null;
    }
    controls.update();
    for (const callback of onFrame) callback(seconds);
    if (!stage.hidden) composer.render();
  });

  return stage;
}
