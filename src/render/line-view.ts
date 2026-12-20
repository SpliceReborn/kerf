// One production line on the floor: belt, five stations, the parts on it, the tote and the
// truck. Everything moves from the game state each frame, so the picture never drifts from
// the rules.
import * as THREE from 'three';
import type { ModelLibrary, ModelName } from './model-library.ts';
import { edgesOfPart, lampMaterial, partEdgeMaterial, stockMaterials } from './materials.ts';
import type { Effects } from './effects.ts';
import type { PartStages } from './part-geometry.ts';
import {
  beltTop,
  bridgeHeight,
  carriageOffset,
  quillOffset,
  robotReach,
  robotShoulderHeight,
  sawAxle,
  scannerHeight,
  spindleOffsetX,
  tipRestHeight,
  toteFloor,
} from '../models/station-models.ts';
import { cutOutline, plungeSteps, type Cut, type Tier } from '../game/parts.ts';
import { bounds, type Point } from '../game/shapes.ts';
import { stationOrder, stationPositions, truckSeconds, type Job, type Line, type PartOnLine } from '../game/state.ts';
import {
  cutAt,
  drillPhases,
  inspectionPhases,
  machiningSchedule,
  millPhases,
  packerPhases,
  sawPhases,
  toteSlide,
  truckPhases,
  type MachiningSchedule,
} from '../game/line-motion.ts';

/** World centimetres per part millimetre: parts are shown about four times life size. */
export const partScale = 0.38;
export const lineSpacing = 230;
export const lineOriginX = -280;
export const roadX = 500;
export const lineZ = (index: number) => -index * lineSpacing;
export const stationX = (station: number) => lineOriginX + stationPositions[station]!;

const packerX = stationX(4);
const robotBase = new THREE.Vector3(packerX + 42, 0, -44);
const totePosition = new THREE.Vector3(packerX + 92, 0, 0);
const throughHeight = beltTop - 1.5;
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const lerp = THREE.MathUtils.lerp;

/** A job's machining schedule, with the sizes the picture needs. */
interface Plan extends MachiningSchedule {
  stageCount: number;
  halfLength: number;
  thickness: number;
}

const plans = new WeakMap<Job, Plan>();

function planFor(job: Job): Plan {
  let plan = plans.get(job);
  if (plan) return plan;
  const schedule = machiningSchedule(job);
  const box = bounds(job.order.blank.outline);
  plan = {
    ...schedule,
    stageCount: schedule.order.length * plungeSteps + 1,
    halfLength: ((box.maxX - box.minX) / 2) * partScale,
    thickness: job.order.blank.thickness * partScale,
  };
  plans.set(job, plan);
  return plan;
}

function plungeProgress(within: number, start: number, end: number): number {
  return clamp01((within - start) / (end - start));
}

/** Production stage to show for a part, from where it is and how far its station has got. */
function stageFor(part: PartOnLine, plan: Plan, stationSeconds: (station: number) => number): number {
  const drillCount = plan.drill.cuts.length;
  const finished = plan.order.length * plungeSteps;
  const afterDrill = drillCount * plungeSteps;
  const station = stationOrder[part.station];
  if (part.status === 'moving') return part.station <= 1 ? 0 : part.station === 2 ? afterDrill : finished;
  const f = clamp01(part.worked / Math.max(1e-6, stationSeconds(part.station)));
  if (station === 'feeder') return 0;
  if (station === 'drill' && drillCount > 0) {
    const { slot, within } = cutAt(plan.drill, f);
    const steps = Math.floor(plungeProgress(within, drillPhases.travel, drillPhases.plunge) * plungeSteps);
    return slot * plungeSteps + Math.min(steps, plungeSteps);
  }
  if (station === 'mill' && plan.mill.cuts.length > 0) {
    const { slot, within } = cutAt(plan.mill, f);
    const steps = Math.floor(plungeProgress(within, millPhases.travel, millPhases.loops) * plungeSteps);
    return afterDrill + slot * plungeSteps + Math.min(steps, plungeSteps);
  }
  return finished;
}

/** A point a fraction of the way round a closed outline. */
function alongOutline(outline: Point[], t: number): Point {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    lengths.push(length);
    total += length;
  }
  let distance = (((t % 1) + 1) % 1) * total;
  for (let i = 0; i < outline.length; i++) {
    if (distance <= lengths[i]!) {
      const a = outline[i]!;
      const b = outline[(i + 1) % outline.length]!;
      const u = lengths[i]! === 0 ? 0 : distance / lengths[i]!;
      return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) };
    }
    distance -= lengths[i]!;
  }
  return outline[0]!;
}

function cutCentre(cut: Cut): Point {
  if (cut.kind === 'slot') return { x: cut.x1, y: cut.y1 };
  return { x: cut.x, y: cut.y };
}

/** A part mesh with its drawn edges; swap shape with setPartGeometry. */
export function makePartMesh(material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(undefined, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.scale.setScalar(partScale);
  const edges = new THREE.LineSegments(undefined, partEdgeMaterial);
  edges.name = 'edges';
  mesh.add(edges);
  return mesh;
}

export function setPartGeometry(mesh: THREE.Mesh, geometry: THREE.BufferGeometry | undefined): void {
  mesh.visible = Boolean(geometry);
  if (!geometry || mesh.geometry === geometry) return;
  mesh.geometry = geometry;
  (mesh.getObjectByName('edges') as THREE.LineSegments).geometry = edgesOfPart(geometry);
}

class Gantry {
  readonly group = new THREE.Group();
  readonly bridge: THREE.Group;
  readonly carriage: THREE.Group;
  readonly quill: THREE.Group;
  readonly blade?: THREE.Group;
  private lamps: Record<'red' | 'amber' | 'green', THREE.Mesh>;
  private screen?: THREE.Mesh;
  /** What a Mk II and a Mk III machine wear: bands on the bridge and a kit on the head. */
  private tierParts: Array<{ tier: Tier; parts: THREE.Group[] }> = [];

  constructor(library: ModelLibrary, kind: 'saw' | 'drill' | 'mill', x: number) {
    const frame = library.copy('gantry');
    this.bridge = library.copy('bridge');
    const names: Record<typeof kind, [ModelName, ModelName]> = {
      saw: ['sawCarriage', 'sawArm'],
      drill: ['drillCarriage', 'drillQuill'],
      mill: ['millCarriage', 'millQuill'],
    };
    this.carriage = library.copy(names[kind][0]);
    this.quill = library.copy(names[kind][1]);
    this.bridge.position.y = bridgeHeight;
    this.carriage.position.y = carriageOffset;
    this.quill.position.y = quillOffset;
    this.bridge.add(this.carriage);
    this.carriage.add(this.quill);
    if (kind === 'saw') {
      this.blade = library.copy('sawBlade');
      // Sculta's (x, y, z) arrives as (x, z, -y).
      this.blade.position.set(sawAxle.x, sawAxle.z, 0);
      this.quill.add(this.blade);
    }
    if (kind !== 'saw') {
      const kits: Record<'drill' | 'mill', [ModelName, ModelName]> = { drill: ['drillKitTwo', 'drillKitThree'], mill: ['millKitTwo', 'millKitThree'] };
      ([2, 3] as const).forEach((tier, index) => {
        const bands = library.copy(tier === 2 ? 'tierBandsTwo' : 'tierBandsThree');
        const kit = library.copy(kits[kind][index]!);
        this.bridge.add(bands);
        this.carriage.add(kit);
        this.tierParts.push({ tier, parts: [bands, kit] });
      });
      this.showTier(1);
    }
    this.group.add(frame, this.bridge);
    this.group.position.x = x;
    const find = (name: string) => frame.getObjectByName(name) as THREE.Mesh;
    this.lamps = { red: find('lamp_red'), amber: find('lamp_amber'), green: find('lamp_green') };
    this.screen = find('screen');
    this.park(1);
  }

  showTier(tier: Tier): void {
    for (const entry of this.tierParts) for (const part of entry.parts) part.visible = entry.tier === tier;
  }

  /** Puts the spindle over a point in line coordinates, with the tip at a height. */
  aim(x: number, z: number, tipHeight: number): void {
    this.bridge.position.x = x - this.group.position.x - spindleOffsetX;
    this.carriage.position.z = z;
    this.quill.position.y = quillOffset - Math.max(0, tipRestHeight - tipHeight);
  }

  tip(): THREE.Vector3 {
    return new THREE.Vector3(this.group.position.x + this.bridge.position.x + spindleOffsetX, 0, this.carriage.position.z);
  }

  park(amount: number): void {
    this.bridge.position.x = lerp(this.bridge.position.x, -spindleOffsetX - 10, amount);
    this.carriage.position.z = lerp(this.carriage.position.z, -26, amount);
    this.quill.position.y = lerp(this.quill.position.y, quillOffset, amount);
  }

  signal(state: 'running' | 'waiting' | 'off'): void {
    this.lamps.green.material = lampMaterial(state === 'running' ? 'running' : 'off');
    this.lamps.amber.material = lampMaterial(state === 'waiting' ? 'waiting' : 'off');
    this.lamps.red.material = lampMaterial('off');
    if (this.screen) this.screen.material = lampMaterial(state === 'running' ? 'running' : 'off');
  }
}

class Robot {
  readonly group = new THREE.Group();
  private upper: THREE.Group;
  private fore: THREE.Group;
  readonly quill: THREE.Group;

  constructor(library: ModelLibrary) {
    const base = library.copy('robotBase');
    this.upper = library.copy('robotUpper');
    this.fore = library.copy('robotFore');
    this.quill = library.copy('robotQuill');
    this.upper.position.y = robotShoulderHeight;
    this.fore.position.x = robotReach.upper;
    this.quill.position.set(robotReach.fore, 3, 0);
    this.upper.add(this.fore);
    this.fore.add(this.quill);
    this.group.add(base, this.upper);
    this.group.position.copy(robotBase);
  }

  /** Two-joint reach: puts the suction cup over a point in line coordinates, raised by `lift`. */
  reach(target: THREE.Vector3, lift: number): void {
    const u = target.x - robotBase.x;
    const v = -(target.z - robotBase.z);
    const { upper, fore } = robotReach;
    const distance = THREE.MathUtils.clamp(Math.hypot(u, v), Math.abs(upper - fore) + 0.5, upper + fore - 0.5);
    const elbow = Math.acos(THREE.MathUtils.clamp((distance * distance - upper * upper - fore * fore) / (2 * upper * fore), -1, 1));
    const shoulder = Math.atan2(v, u) - Math.atan2(fore * Math.sin(elbow), upper + fore * Math.cos(elbow));
    this.upper.rotation.y = shoulder;
    this.fore.rotation.y = elbow;
    this.quill.position.y = 3 + lift;
  }

  /** Bottom of the suction cup, in line coordinates. */
  cupBottom(into: THREE.Vector3): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    this.quill.getWorldPosition(into);
    const parent = this.group.parent!;
    parent.worldToLocal(into);
    into.y -= 29;
    return into;
  }
}

/** Height the cup must drop to touch a part on the belt: quill offset when touching. */
const cupRestBottom = robotShoulderHeight + 3 - 29;

export class LineView {
  readonly group = new THREE.Group();
  private built = new THREE.Group();
  private ghost = new THREE.Group();
  private millGhost = new THREE.Group();
  private saw: Gantry;
  private drill: Gantry;
  private mill: Gantry;
  private scanner: THREE.Group;
  private inspectionScreen: THREE.Mesh;
  private robot: Robot;
  private tote: THREE.Group;
  private truck: THREE.Group;
  private stockSheets: THREE.Mesh[] = [];
  private partMeshes = new Map<number, THREE.Mesh>();
  private stack: THREE.Mesh[] = [];
  private carried: THREE.Mesh;
  private lastStage = new Map<number, number>();
  private cupPoint = new THREE.Vector3();
  readonly index: number;
  private effects: Effects;

  constructor(library: ModelLibrary, index: number, effects: Effects) {
    this.index = index;
    this.effects = effects;
    this.group.position.z = lineZ(index);
    this.group.add(this.built, this.ghost);

    const conveyor = library.copy('conveyor');
    conveyor.position.x = (stationX(0) - 70 + packerX + 40) / 2;
    this.saw = new Gantry(library, 'saw', stationX(0));
    this.drill = new Gantry(library, 'drill', stationX(1));
    this.mill = new Gantry(library, 'mill', stationX(2));
    const inspection = library.copy('inspection');
    inspection.position.x = stationX(3);
    this.inspectionScreen = inspection.getObjectByName('screen') as THREE.Mesh;
    this.scanner = library.copy('scanner');
    this.scanner.position.set(stationX(3), scannerHeight, 0);
    this.robot = new Robot(library);
    this.tote = library.copy('tote');
    this.tote.position.copy(totePosition);
    const rack = library.copy('stockRack');
    rack.position.set(stationX(0) - 120, 0, 0);
    for (let i = 0; i < 5; i++) {
      const sheet = library.copy('stockSheet').children[0] as THREE.Mesh;
      sheet.position.set(stationX(0) - 120, 22 + i * 2.3, 0);
      sheet.material = stockMaterials.aluminium;
      this.stockSheets.push(sheet);
      this.built.add(sheet);
    }
    this.truck = library.copy('truck');
    this.truck.rotation.y = Math.PI / 2;
    this.truck.visible = false;
    this.carried = makePartMesh(stockMaterials.aluminium);
    this.carried.visible = false;

    this.built.add(conveyor, this.saw.group, this.drill.group, this.mill.group, inspection, this.scanner, this.robot.group, this.tote, rack, this.truck, this.carried);

    // Ghosts: the line drawn in ink before it is bought, and the mill slot before a mill is.
    const ghostParts: Array<[ModelName, number, number]> = [
      ['conveyor', conveyor.position.x, 0],
      ['gantry', stationX(0), 0],
      ['gantry', stationX(1), 0],
      ['gantry', stationX(2), 0],
      ['inspection', stationX(3), 0],
      ['robotBase', robotBase.x, robotBase.z],
      ['tote', totePosition.x, 0],
      ['stockRack', stationX(0) - 120, 0],
    ];
    for (const [name, x, z] of ghostParts) {
      const ghost = library.ghost(name);
      ghost.position.set(x, 0, z);
      this.ghost.add(ghost);
    }
    for (const name of ['gantry', 'millCarriage'] as ModelName[]) {
      const ghost = library.ghost(name);
      ghost.position.x = stationX(2);
      if (name === 'millCarriage') ghost.position.set(stationX(2) - spindleOffsetX - 10, bridgeHeight + carriageOffset, -26);
      this.millGhost.add(ghost);
    }
    this.built.add(this.millGhost);
    this.setOwned(false, false);
  }

  /** Only the next line the shop can buy is drawn; later ones stay off the floor. */
  showGhost = false;

  setOwned(owned: boolean, hasMill: boolean): void {
    this.built.visible = owned;
    this.ghost.visible = !owned && this.showGhost;
    this.mill.group.visible = hasMill;
    this.millGhost.visible = !hasMill;
  }

  /** World position of a point on this line, for anchoring labels. */
  anchor(station: number, height = 120): THREE.Vector3 {
    return new THREE.Vector3(stationX(station), height, lineZ(this.index));
  }

  update(line: Line | null, time: number, seconds: number, stages: PartStages | null, finished: THREE.BufferGeometry | undefined): void {
    this.setOwned(line !== null, line?.hasMill ?? false);
    if (!line) return;
    this.drill.showTier(line.drillTier);
    this.mill.showTier(line.millTier);
    const job = line.job;
    const material = job ? stockMaterials[job.order.blank.material] : stockMaterials.aluminium;
    for (const sheet of this.stockSheets) sheet.material = material;
    this.saw.blade?.rotateX(seconds * 30);

    if (!job) {
      for (const mesh of this.partMeshes.values()) this.built.remove(mesh);
      this.partMeshes.clear();
      this.clearStack();
      for (const gantry of [this.saw, this.drill, this.mill]) {
        gantry.park(1 - Math.pow(0.02, seconds));
        gantry.signal('off');
      }
      this.scanner.position.x = stationX(3);
      this.inspectionScreen.material = lampMaterial('off');
      this.robot.reach(new THREE.Vector3(packerX + 10, 0, -10), 20);
      this.carried.visible = false;
      this.truck.visible = false;
      this.tote.visible = true;
      this.tote.position.copy(totePosition);
      return;
    }

    const plan = planFor(job);
    const stationSeconds = (station: number) => job.times[stationOrder[station]!];
    const geometryFor = (stage: number) => stages?.stages[Math.min(stage, stages.stages.length - 1)] ?? finished;
    const working = (station: number) => line.parts.find((p) => p.status === 'working' && p.station === station);

    // Parts on the belt.
    const seen = new Set<number>();
    for (const part of line.parts) {
      seen.add(part.id);
      let mesh = this.partMeshes.get(part.id);
      if (!mesh) {
        mesh = makePartMesh(material);
        this.partMeshes.set(part.id, mesh);
        this.built.add(mesh);
      }
      const stage = stageFor(part, plan, stationSeconds);
      setPartGeometry(mesh, geometryFor(stage));
      mesh.material = material;
      mesh.position.set(lineOriginX + part.position, beltTop, 0);
      const previous = this.lastStage.get(part.id) ?? stage;
      if (stage > previous && stationOrder[part.station] !== 'feeder') {
        const tip = (part.station === 1 ? this.drill : this.mill).tip();
        this.effects.chipsAt(this.toWorld(tip.setY(beltTop + plan.thickness)), 10, beltTop);
      }
      this.lastStage.set(part.id, stage);
    }
    for (const [id, mesh] of this.partMeshes) {
      if (!seen.has(id)) {
        this.built.remove(mesh);
        this.partMeshes.delete(id);
        this.lastStage.delete(id);
      }
    }

    this.animateSaw(working(0), stationSeconds(0), plan, seconds);
    this.animateDrill(working(1), stationSeconds(1), plan, seconds);
    this.animateMill(working(2), stationSeconds(2), plan, seconds, line.hasMill);
    this.animateInspection(working(3), stationSeconds(3));
    this.animatePacker(working(4), stationSeconds(4), plan, geometryFor(plan.stageCount), material, job);
    this.animateShipping(job, time);
  }

  private toWorld(point: THREE.Vector3): THREE.Vector3 {
    return point.clone().add(this.group.position);
  }

  private animateSaw(part: PartOnLine | undefined, total: number, plan: Plan, seconds: number): void {
    if (!part) {
      this.saw.park(1 - Math.pow(0.02, seconds));
      this.saw.signal('waiting');
      return;
    }
    this.saw.signal('running');
    const f = clamp01(part.worked / total);
    const mesh = this.partMeshes.get(part.id);
    if (mesh) mesh.position.x = stationX(0) - 90 * (1 - ease(clamp01(f / sawPhases.feed)));
    const bladeX = stationX(0) - plan.halfLength - 2;
    const cutting = clamp01((f - sawPhases.feed) / (sawPhases.lift - sawPhases.feed));
    const lowered = f < sawPhases.feed ? 0 : f < sawPhases.lift ? 1 : 1 - clamp01((f - sawPhases.lift) / (1 - sawPhases.lift));
    const tipHeight = lerp(tipRestHeight, tipRestHeight - 14, ease(lowered));
    this.saw.aim(bladeX, lerp(30, -30, cutting), tipHeight);
    // Nothing new flies while the game is paused.
    if (seconds > 0 && f > sawPhases.sparksFrom && f < sawPhases.sparksTo) {
      this.effects.sparksAt(this.toWorld(new THREE.Vector3(bladeX, beltTop + plan.thickness, lerp(30, -30, cutting))), 3, beltTop);
    }
  }

  private animateDrill(part: PartOnLine | undefined, total: number, plan: Plan, seconds: number): void {
    if (!part || plan.drill.cuts.length === 0) {
      this.drill.park(1 - Math.pow(0.02, seconds));
      this.drill.signal('waiting');
      return;
    }
    this.drill.signal('running');
    const f = clamp01(part.worked / total);
    const { slot, within } = cutAt(plan.drill, f);
    const centre = cutCentre(plan.order[plan.drill.cuts[slot]!]!);
    const previous = slot > 0 ? cutCentre(plan.order[plan.drill.cuts[slot - 1]!]!) : { x: -30, y: 30 };
    const partX = lineOriginX + part.position;
    const travel = ease(clamp01(within / drillPhases.travel));
    const x = partX + lerp(previous.x, centre.x, travel) * partScale;
    const z = -lerp(previous.y, centre.y, travel) * partScale;
    const down = within < drillPhases.travel ? 0 : within < drillPhases.plunge ? plungeProgress(within, drillPhases.travel, drillPhases.plunge) : 1 - ease(plungeProgress(within, drillPhases.plunge, 1));
    this.drill.aim(x, z, lerp(tipRestHeight, throughHeight, down));
  }

  private animateMill(part: PartOnLine | undefined, total: number, plan: Plan, seconds: number, hasMill: boolean): void {
    if (!hasMill) return;
    if (!part || plan.mill.cuts.length === 0) {
      this.mill.park(1 - Math.pow(0.02, seconds));
      this.mill.signal(plan.mill.cuts.length === 0 ? 'off' : 'waiting');
      return;
    }
    this.mill.signal('running');
    const f = clamp01(part.worked / total);
    const { slot, within } = cutAt(plan.mill, f);
    const cut = plan.order[plan.mill.cuts[slot]!]!;
    // Trace a little inside the outline: the cutter's edge, not its centre, follows the line.
    const outline = cutOutline(cut).map((p) => {
      const c = cutCentre(cut);
      return cut.kind === 'slot' ? p : { x: c.x + (p.x - c.x) * 0.82, y: c.y + (p.y - c.y) * 0.82 };
    });
    const start = outline[0]!;
    const previousCut = slot > 0 ? cutOutline(plan.order[plan.mill.cuts[slot - 1]!]!)[0]! : { x: -30, y: 30 };
    const partX = lineOriginX + part.position;
    const partTop = beltTop + plan.thickness;
    let point: Point;
    let height: number;
    if (within < millPhases.travel) {
      const t = ease(within / millPhases.travel);
      point = { x: lerp(previousCut.x, start.x, t), y: lerp(previousCut.y, start.y, t) };
      height = tipRestHeight;
    } else if (within < millPhases.loops) {
      const progress = (within - millPhases.travel) / (millPhases.loops - millPhases.travel);
      const loop = Math.min(plungeSteps - 1, Math.floor(progress * plungeSteps));
      point = alongOutline(outline, progress * plungeSteps - loop);
      height = loop === plungeSteps - 1 ? throughHeight : partTop - ((loop + 1) / plungeSteps) * plan.thickness;
      if (seconds > 0 && Math.random() < 0.5) {
        this.effects.chipsAt(this.toWorld(new THREE.Vector3(partX + point.x * partScale, partTop, -point.y * partScale)), 1, beltTop);
      }
    } else {
      point = start;
      height = lerp(throughHeight, tipRestHeight, ease((within - millPhases.loops) / (1 - millPhases.loops)));
    }
    this.mill.aim(partX + point.x * partScale, -point.y * partScale, height);
  }

  private animateInspection(part: PartOnLine | undefined, total: number): void {
    if (!part) {
      this.scanner.position.x = lerp(this.scanner.position.x, stationX(3) - 26, 0.1);
      this.inspectionScreen.material = lampMaterial('off');
      return;
    }
    const f = clamp01(part.worked / total);
    this.scanner.position.x = stationX(3) + lerp(-26, 26, ease(clamp01(f / inspectionPhases.scan)));
    this.inspectionScreen.material = lampMaterial(f > inspectionPhases.scan ? 'running' : 'off');
  }

  private animatePacker(part: PartOnLine | undefined, total: number, plan: Plan, finished: THREE.BufferGeometry | undefined, material: THREE.Material, job: Job): void {
    const pick = new THREE.Vector3(packerX, 0, 0);
    const stackTop = toteFloor + this.stack.length * plan.thickness;
    const place = new THREE.Vector3(totePosition.x, 0, 0);
    const touchPart = beltTop + plan.thickness - cupRestBottom;
    const touchStack = stackTop + plan.thickness - cupRestBottom;
    this.carried.visible = false;
    this.syncStack(Math.min(job.packed, 8), finished, material, plan.thickness);
    if (!part) {
      this.robot.reach(new THREE.Vector3(packerX + 10, 0, -10), 20);
      return;
    }
    const f = clamp01(part.worked / total);
    const mesh = this.partMeshes.get(part.id);
    let target = pick;
    let lift = 20;
    let carrying = false;
    const { reach, grip, lift: lifted, carry, lower } = packerPhases;
    if (f < reach) {
      target = new THREE.Vector3().lerpVectors(new THREE.Vector3(packerX + 10, 0, -10), pick, ease(f / reach));
    } else if (f < grip) {
      lift = lerp(20, touchPart, ease((f - reach) / (grip - reach)));
    } else if (f < lifted) {
      lift = lerp(touchPart, 22, ease((f - grip) / (lifted - grip)));
      carrying = true;
    } else if (f < carry) {
      target = new THREE.Vector3().lerpVectors(pick, place, ease((f - lifted) / (carry - lifted)));
      lift = 22;
      carrying = true;
    } else if (f < lower) {
      target = place;
      lift = lerp(22, touchStack, ease((f - carry) / (lower - carry)));
      carrying = true;
    } else {
      target = place;
      lift = lerp(touchStack, 20, ease((f - lower) / (1 - lower)));
      if (mesh) mesh.visible = false;
      setPartGeometry(this.carried, finished);
      this.carried.material = material;
      this.carried.position.set(totePosition.x, stackTop, 0);
    }
    this.robot.reach(target, lift);
    if (carrying && mesh) {
      const cup = this.robot.cupBottom(this.cupPoint);
      mesh.position.set(cup.x, cup.y - plan.thickness, cup.z);
    }
  }

  private syncStack(count: number, geometry: THREE.BufferGeometry | undefined, material: THREE.Material, thickness: number): void {
    while (this.stack.length < count && geometry) {
      const mesh = makePartMesh(material);
      setPartGeometry(mesh, geometry);
      const i = this.stack.length;
      mesh.position.set(totePosition.x + Math.sin(i * 7.1) * 0.8, toteFloor + i * thickness, Math.cos(i * 3.3) * 0.8);
      mesh.rotation.y = Math.sin(i * 5.3) * 0.03;
      this.stack.push(mesh);
      this.tote.parent!.add(mesh);
    }
    while (this.stack.length > count) this.built.remove(this.stack.pop()!);
    for (const mesh of this.stack) {
      setPartGeometry(mesh, geometry);
      mesh.material = material;
    }
  }

  private clearStack(): void {
    for (const mesh of this.stack) this.built.remove(mesh);
    this.stack = [];
  }

  private animateShipping(job: Job, time: number): void {
    if (job.shipsAt === undefined) {
      this.truck.visible = false;
      this.tote.position.copy(totePosition);
      return;
    }
    const t = truckSeconds - (job.shipsAt - time);
    this.truck.visible = true;
    const { arrive, loaded } = truckPhases;
    let truckZ: number;
    if (t < arrive) truckZ = lerp(1500, 0, 1 - Math.pow(1 - t / arrive, 3));
    else if (t < loaded) truckZ = 0;
    else truckZ = lerp(0, -1700, Math.pow((t - loaded) / (truckSeconds - loaded), 2.2));
    this.truck.position.set(roadX, 0, truckZ);
    // The pallet slides into the truck, then rides away inside it.
    const slide = ease(clamp01((t - arrive - toteSlide.wait) / toteSlide.seconds));
    const toteX = lerp(totePosition.x, roadX, slide);
    const shift = toteX - totePosition.x;
    this.tote.position.set(toteX, 0, t < loaded ? 0 : truckZ);
    for (const mesh of this.stack) {
      mesh.position.x = totePosition.x + shift;
      mesh.position.z = t < loaded ? 0 : truckZ;
    }
  }
}
