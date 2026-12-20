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

/** Device pixels drawn per frame at most: a full-screen window on a 15-inch Retina laptop. */
const pixelBudget = 1440 * 900 * 4;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Where the distance haze starts and ends when the camera is close, in centimetres. */
const fogStart = 2600;
const fogEnd = 5200;

/** Frames slower than this (under 40 a second) for four seconds running lower the quality. */
const slowFrameSeconds = 1 / 40;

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
  /** Prepares the shaders of everything in the scene, shown or not, so none stalls a frame later. */
  prepareShaders(): Promise<void>;
  /** How finely the floor is drawn now: it steps down on a slow machine. */
  quality(): { pixelRatio: number; ambientOcclusion: boolean };
}

export function createStage(container: HTMLElement): Stage {
  // No antialias: every frame goes through the composer's own targets, so the canvas's
  // multisampling would only cost time.
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.localClippingEnabled = true;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = palette.paper.clone();
  const fog = new THREE.Fog(palette.paper.clone(), fogStart, fogEnd);
  scene.fog = fog;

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

  // N8AOPass draws the scene itself, so there is no RenderPass before it.
  const composer = new EffectComposer(renderer);
  const occlusion = new N8AOPass(scene, camera, 1, 1);
  occlusion.configuration.aoRadius = 40;
  occlusion.configuration.distanceFalloff = 1.2;
  occlusion.configuration.intensity = 2.2;
  occlusion.configuration.color = palette.shadow.clone();
  // OutputPass applies the sRGB conversion; doing it here too washes the colours out.
  occlusion.configuration.gammaCorrection = false;
  // Half resolution at Low quality looks the same at this camera distance and costs a third.
  occlusion.setQualityMode('Low');
  occlusion.configuration.halfRes = true;
  // The shadow catcher is a transparent plane over the whole floor; letting N8AO treat it as
  // transparent draws it a second time every frame for no visible difference.
  occlusion.configuration.transparencyAware = false;
  composer.addPass(occlusion);
  composer.addPass(new OutputPass());

  const onFrame = new Set<(seconds: number) => void>();

  let budget = pixelBudget;

  function resize(): void {
    const width = container.clientWidth;
    const height = container.clientHeight;
    // A big window or a slow machine draws fewer pixels per CSS pixel, never fewer than one.
    const pixelRatio = Math.min(window.devicePixelRatio, 2, Math.max(1, Math.sqrt(budget / Math.max(1, width * height))));
    renderer.setPixelRatio(pixelRatio);
    composer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  // Steps down when frames stay slow: first fewer pixels, then no ambient occlusion. A step
  // that does not speed frames up is undone and not tried again: something else is holding them
  // back, such as a power-saving mode that caps a page at 30 a second. It never steps back up,
  // so the picture does not keep changing on a machine near the limit.
  const recentFrames: number[] = [];
  let watchStarted = performance.now();
  let watching = true;
  let fewerPixelsHelps = true;
  let slowWindows = 0;
  let lastStep: { medianBefore: number; undo(): void } | null = null;
  function restartFrameWatch(): void {
    recentFrames.length = 0;
    watchStarted = performance.now();
  }
  function watchFrameTime(seconds: number): void {
    if (!watching) return;
    recentFrames.push(seconds);
    // Judged every two seconds of real time, on the middle frame, so one long frame decides
    // nothing and a very slow machine is not kept waiting.
    if (performance.now() - watchStarted < 2000 || recentFrames.length < 3) return;
    const median = recentFrames.sort((a, b) => a - b)[Math.floor(recentFrames.length / 2)]!;
    restartFrameWatch();
    if (lastStep) {
      const step = lastStep;
      lastStep = null;
      if (median > step.medianBefore * 0.85) {
        step.undo();
        return;
      }
    }
    slowWindows = median > slowFrameSeconds ? slowWindows + 1 : 0;
    if (slowWindows < 2) return;
    slowWindows = 0;
    stepDown(median);
  }
  function stepDown(medianBefore: number): void {
    if (fewerPixelsHelps && renderer.getPixelRatio() > 1) {
      const previousBudget = budget;
      // From the pixels drawn now, not the budget, so each step shows on a small screen too.
      budget = (renderer.getPixelRatio() * 0.8) ** 2 * container.clientWidth * container.clientHeight;
      resize();
      lastStep = {
        medianBefore,
        undo: () => {
          budget = previousBudget;
          resize();
          fewerPixelsHelps = false;
        },
      };
    } else if (composer.passes.includes(occlusion)) {
      const plainPass = new RenderPass(scene, camera);
      composer.removePass(occlusion);
      composer.insertPass(plainPass, 0);
      lastStep = {
        medianBefore,
        undo: () => {
          composer.removePass(plainPass);
          composer.insertPass(occlusion, 0);
          watching = false;
        },
      };
    } else {
      watching = false;
    }
  }

  let framing: { center: THREE.Vector3; position: THREE.Vector3 } | null = null;

  function frame(center: THREE.Vector3, radius: number, instant = false): void {
    const direction = new THREE.Vector3(0.62, 0.86, 0.95).normalize();
    const fit = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.min(1, camera.aspect * 0.9);
    const position = center.clone().addScaledVector(direction, fit);
    // With "reduce motion" on, the camera is put in place: a glide across the floor is the kind
    // of movement that setting asks to be spared.
    if (instant || reducedMotion.matches) {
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

  async function prepareShaders(): Promise<void> {
    // The renderer only prepares what is visible: show everything for the moment it takes,
    // and draw nothing meanwhile.
    const wasHidden = stage.hidden;
    stage.hidden = true;
    const hidden: THREE.Object3D[] = [];
    scene.traverse((object) => {
      if (!object.visible) {
        hidden.push(object);
        object.visible = true;
      }
    });
    try {
      await renderer.compileAsync(scene, camera);
      // One frame as well, still behind the intro: the shadow pass has shaders of its own.
      composer.render();
    } finally {
      for (const object of hidden) object.visible = false;
      stage.hidden = wasHidden;
    }
  }

  const quality = () => ({ pixelRatio: renderer.getPixelRatio(), ambientOcclusion: composer.passes.includes(occlusion) });
  const stage: Stage = { renderer, scene, camera, controls, sun, onFrame, frame, hidden: false, prepareShaders, quality };
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const seconds = Math.min(clock.getDelta(), 0.1);
    if (stage.hidden) restartFrameWatch();
    else watchFrameTime(seconds);
    if (framing) {
      camera.position.lerp(framing.position, 1 - Math.pow(0.002, seconds));
      controls.target.lerp(framing.center, 1 - Math.pow(0.002, seconds));
      if (camera.position.distanceTo(framing.position) < 1) framing = null;
    }
    controls.update();
    // The haze starts well behind what the camera looks at. A fixed start washed the whole shop
    // out on a phone, where three lines only fit from 5,000 cm away.
    const lookDistance = camera.position.distanceTo(controls.target);
    fog.near = Math.max(fogStart, lookDistance * 2.1);
    fog.far = Math.max(fogEnd, lookDistance * 4.2);
    for (const callback of onFrame) callback(seconds);
    if (!stage.hidden) composer.render();
  });

  return stage;
}
