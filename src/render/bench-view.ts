// The design bench: the client's blank at full size on a drafting sheet. The player points at
// its top face; this view turns pointer positions into millimetres and draws the guides.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createStudioEnvironment } from './studio-environment.ts';
import { disposeEdgesOfPart, edgesOfPart, palette, partEdgeMaterial, stockMaterials } from './materials.ts';
import type { Blank, MaterialName } from '../game/parts.ts';
import type { Guide } from '../game/alignment.ts';
import { bounds, circle, type Gap, type Point, type Polygon } from '../game/shapes.ts';

const inkColour = new THREE.Color('#2c4c9c');
const warningColour = new THREE.Color('#d6402b');

// Made once and shared: the guides change on every pointer move, their materials never do.
const boltRingMaterial = new THREE.LineDashedMaterial({ color: inkColour, dashSize: 1.6, gapSize: 1.2, transparent: true, opacity: 0.8, depthTest: false });
const ghostMaterials = {
  allowed: new THREE.LineBasicMaterial({ color: inkColour, depthTest: false, transparent: true }),
  refused: new THREE.LineBasicMaterial({ color: warningColour, depthTest: false, transparent: true }),
};
// Green and unbroken: a dashed ink line would read as one more keep-out ring around a bolt hole.
const alignmentMaterial = new THREE.LineBasicMaterial({ color: new THREE.Color('#1d7f55'), transparent: true, opacity: 0.9, depthTest: false });
const thinWallLineMaterial = new THREE.LineBasicMaterial({ color: warningColour, depthTest: false, transparent: true });
const thinWallDotMaterial = new THREE.MeshBasicMaterial({ color: warningColour, depthTest: false });
const thinWallDot = new THREE.CircleGeometry(0.7, 16);

/** Empties a group and frees its shapes; the materials above are shared and stay. */
function clearGroup(group: THREE.Group): void {
  for (const child of group.children) {
    if (child instanceof THREE.Line && child.geometry) child.geometry.dispose();
  }
  group.clear();
}

function paperTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.fillStyle = `#${palette.sheet.getHexString()}`;
  context.fillRect(0, 0, size, size);
  // One texture repeat is 50 mm: fine lines every 5 mm, heavier every 10.
  for (let i = 0; i <= 10; i++) {
    const p = (i / 10) * size;
    context.strokeStyle = i % 2 === 0 ? 'rgba(44, 76, 156, 0.2)' : 'rgba(44, 76, 156, 0.08)';
    context.lineWidth = i % 2 === 0 ? 2 : 1;
    context.beginPath();
    context.moveTo(p, 0);
    context.lineTo(p, size);
    context.moveTo(0, p);
    context.lineTo(size, p);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A closed outline drawn on the part's top face (part millimetres; Sculta y becomes -z). */
function outlineObject(polygon: Polygon, height: number, material: THREE.LineBasicMaterial | THREE.LineDashedMaterial): THREE.LineLoop {
  const points = polygon.map((p) => new THREE.Vector3(p.x, height, -p.y));
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), material);
  // Only a dashed line needs to know how far along it each point lies.
  if (material instanceof THREE.LineDashedMaterial) line.computeLineDistances();
  line.renderOrder = 10;
  return line;
}

export interface BenchPointer {
  point: Point;
  /** True when the pointer is over the part's top face (or near it). */
  onPart: boolean;
}

export class BenchView {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 1, 5000);
  private controls: OrbitControls;
  private part = new THREE.Mesh(undefined, stockMaterials.aluminium);
  private edges = new THREE.LineSegments(undefined, partEdgeMaterial);
  private boltRings = new THREE.Group();
  private ghost = new THREE.Group();
  private alignment = new THREE.Group();
  private marker = new THREE.Group();
  private thickness = 6;
  private raycaster = new THREE.Raycaster();
  private running = false;
  private resizeObserver: ResizeObserver;
  /** Where the thinnest-wall label should sit, in canvas pixels; null when hidden. */
  markerLabel: { x: number; y: number; text: string } | null = null;
  private markerMidpoint: THREE.Vector3 | null = null;
  onFrame: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.canvas = this.renderer.domElement;
    this.canvas.classList.add('bench-canvas');
    container.appendChild(this.canvas);

    this.scene.background = palette.sheet.clone();
    this.scene.environment = createStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.55;
    const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
    sun.position.set(-120, 260, 140);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 10, far: 800 });
    sun.shadow.radius = 3;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun, new THREE.HemisphereLight('#eef0f6', '#8f887a', 0.6));

    const texture = paperTexture();
    texture.repeat.set(40, 40);
    // Offset so grid lines fall on whole 10 mm marks through the part's origin.
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }));
    sheet.rotation.x = -Math.PI / 2;
    sheet.receiveShadow = true;
    this.scene.add(sheet);

    this.part.castShadow = true;
    this.part.receiveShadow = true;
    this.part.add(this.edges);
    this.scene.add(this.part, this.boltRings, this.alignment, this.ghost, this.marker);

    this.controls = new OrbitControls(this.camera, this.canvas);
    // Pointer drags belong to the tools; the camera turns with the right button or two fingers.
    this.controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE } as unknown as typeof this.controls.mouseButtons;
    this.controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE } as unknown as typeof this.controls.touches;
    this.controls.enableDamping = true;
    this.controls.minPolarAngle = 0;
    this.controls.maxPolarAngle = 1.1;
    this.controls.enablePan = false;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
  }

  private resize(): void {
    const parent = this.canvas.parentElement!;
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Sets up a new blank: guides, camera, material. The shape arrives later from Sculta. */
  showBlank(blank: Blank, minimumWall: number): void {
    this.thickness = blank.thickness;
    this.setMaterial(blank.material);
    clearGroup(this.boltRings);
    for (const hole of blank.boltHoles) {
      this.boltRings.add(outlineObject(circle({ x: hole.x, y: hole.y }, hole.diameter / 2 + minimumWall, 48), blank.thickness + 0.05, boltRingMaterial));
    }
    const box = bounds(blank.outline);
    const size = Math.max(box.maxX - box.minX, (box.maxY - box.minY) * 1.4);
    const centre = new THREE.Vector3((box.minX + box.maxX) / 2, 0, -(box.minY + box.maxY) / 2);
    this.controls.target.copy(centre);
    this.camera.position.copy(centre).add(new THREE.Vector3(0, size * 2.7, size * 1.05));
    this.controls.update();
    this.resize();
  }

  setMaterial(material: MaterialName): void {
    this.part.material = stockMaterials[material];
  }

  /** Shows a new shape from Sculta and frees the one before: the bench owns every shape it shows. */
  setShape(geometry: THREE.BufferGeometry): void {
    const previous = this.part.geometry;
    this.part.geometry = geometry;
    this.edges.geometry = edgesOfPart(geometry);
    if (previous !== geometry) {
      disposeEdgesOfPart(previous);
      previous.dispose();
    }
  }

  shape(): THREE.BufferGeometry | null {
    return this.part.geometry.attributes.position ? this.part.geometry : null;
  }

  /** The tool's outline under the pointer, and each copy of it: ink where it can cut, red where it cannot. */
  showGhost(outlines: Polygon[], allowed: boolean | boolean[]): void {
    clearGroup(this.ghost);
    outlines.forEach((outline, index) => {
      const fits = typeof allowed === 'boolean' ? allowed : allowed[index];
      this.ghost.add(outlineObject(outline, this.thickness + 0.1, fits ? ghostMaterials.allowed : ghostMaterials.refused));
    });
  }

  clearGhost(): void {
    clearGroup(this.ghost);
    clearGroup(this.alignment);
  }

  /** The guides the aim is caught by, with a small cross where the cut's centre lands. */
  showAlignment(guides: Guide[], at: Point): void {
    clearGroup(this.alignment);
    if (guides.length === 0) return;
    const height = this.thickness + 0.08;
    const line = (from: Point, to: Point, material: THREE.LineBasicMaterial | THREE.LineDashedMaterial) => {
      const object = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(from.x, height, -from.y), new THREE.Vector3(to.x, height, -to.y)]), material);
      object.renderOrder = 9;
      this.alignment.add(object);
    };
    for (const guide of guides) {
      if (guide.kind === 'line') line(guide.from, guide.to, alignmentMaterial);
      else this.alignment.add(outlineObject(circle(guide.centre, guide.radius, 96), height, alignmentMaterial));
    }
    const arm = 1.4;
    line({ x: at.x - arm, y: at.y }, { x: at.x + arm, y: at.y }, alignmentMaterial);
    line({ x: at.x, y: at.y - arm }, { x: at.x, y: at.y + arm }, alignmentMaterial);
  }

  /** How many guides show, for the specs. */
  alignmentCount(): number {
    return Math.max(0, this.alignment.children.length - 2);
  }

  /** A red dimension line across the thinnest wall, with end ticks. */
  showThinWall(gap: Gap | null, label: string): void {
    clearGroup(this.marker);
    this.markerMidpoint = null;
    this.markerLabel = null;
    if (!gap) return;
    const height = this.thickness + 0.15;
    const from = new THREE.Vector3(gap.from.x, height, -gap.from.y);
    const to = new THREE.Vector3(gap.to.x, height, -gap.to.y);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), thinWallLineMaterial);
    line.renderOrder = 11;
    this.marker.add(line);
    for (const end of [from, to]) {
      const dot = new THREE.Mesh(thinWallDot, thinWallDotMaterial);
      dot.rotation.x = -Math.PI / 2;
      dot.position.copy(end);
      dot.renderOrder = 12;
      this.marker.add(dot);
    }
    this.markerMidpoint = from.clone().add(to).multiplyScalar(0.5);
    this.markerLabel = { x: 0, y: 0, text: label };
  }

  /** Converts a pointer event to part millimetres on the top face. */
  pointerAt(event: PointerEvent): BenchPointer {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.thickness);
    const hit = new THREE.Vector3();
    const onPlane = this.raycaster.ray.intersectPlane(plane, hit);
    const onPart = this.part.geometry.attributes.position ? this.raycaster.intersectObject(this.part, false).length > 0 : false;
    return { point: onPlane ? { x: hit.x, y: -hit.z } : { x: 0, y: 0 }, onPart };
  }

  /** Screen pixels to a millimetre on the part's top face, at the middle of the view. */
  pixelsPerMillimetre(): number {
    const middle = { x: this.controls.target.x, y: -this.controls.target.z };
    const from = this.pagePointOf(middle);
    const to = this.pagePointOf({ x: middle.x + 10, y: middle.y });
    return Math.hypot(to.x - from.x, to.y - from.y) / 10;
  }

  /** Page coordinates of a point on the part's top face, for the specs. */
  pagePointOf(point: Point): { x: number; y: number } {
    const projected = new THREE.Vector3(point.x, this.thickness, -point.y).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: rect.left + ((projected.x + 1) / 2) * rect.width, y: rect.top + ((1 - projected.y) / 2) * rect.height };
  }

  graphicsMemory(): { geometries: number; textures: number } {
    return { ...this.renderer.info.memory };
  }

  /** Prepares the bench's shaders while the game loads, so the first opening does not stall. */
  async prepareShaders(): Promise<void> {
    const box = new THREE.BoxGeometry(10, 2, 10);
    const outline = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]);
    const stand = new THREE.Mesh(box, this.part.material);
    stand.castShadow = stand.receiveShadow = true;
    const samples = [
      stand,
      new THREE.LineSegments(edgesOfPart(box), partEdgeMaterial),
      new THREE.LineLoop(outline, boltRingMaterial),
      new THREE.LineLoop(outline, ghostMaterials.allowed),
      new THREE.Line(outline, thinWallLineMaterial),
      new THREE.Mesh(thinWallDot, thinWallDotMaterial),
    ];
    this.scene.add(...samples);
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
      // One hidden frame as well: the shadow pass has shaders of its own.
      this.renderer.render(this.scene, this.camera);
    } finally {
      this.scene.remove(...samples);
      disposeEdgesOfPart(box);
      box.dispose();
      outline.dispose();
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.renderer.setAnimationLoop(() => {
      this.controls.update();
      if (this.markerMidpoint && this.markerLabel) {
        const projected = this.markerMidpoint.clone().project(this.camera);
        this.markerLabel.x = ((projected.x + 1) / 2) * this.canvas.clientWidth;
        this.markerLabel.y = ((1 - projected.y) / 2) * this.canvas.clientHeight;
      }
      this.renderer.render(this.scene, this.camera);
      this.onFrame?.();
    });
  }

  stop(): void {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  /** Paper colour, for panels that sit beside the canvas. */
  static readonly paper = palette.paper;
}
