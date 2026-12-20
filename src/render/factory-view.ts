import * as THREE from 'three';
import type { Stage } from './stage.ts';
import type { ModelLibrary } from './model-library.ts';
import { Effects } from './effects.ts';
import { LineView, lineSpacing, lineZ, roadX, stationX } from './line-view.ts';
import { PartGeometryStore, jobKey } from './part-geometry.ts';
import { beltTexture, lampMaterial } from './materials.ts';
import { currentBeltSpeed, owns, type GameState } from '../game/state.ts';

export const maximumLines = 4;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

interface Reveal {
  object: THREE.Object3D;
  delay: number;
  restY: number;
  restScale: number;
}

export class FactoryView {
  readonly lines: LineView[] = [];
  readonly store = new PartGeometryStore();
  private effects = new Effects();
  private reveals: Reveal[] = [];
  private revealClock = 0;
  private stage: Stage;
  private activeKeys = '';
  /** On the floor in front of Line 1 once a foreman is hired. */
  private foremanDesk: THREE.Group;
  private foremanLamp: THREE.Mesh;
  private foremanScreen: THREE.Mesh;

  constructor(stage: Stage, library: ModelLibrary) {
    this.stage = stage;
    const slab = library.copy('slab');
    slab.position.set(-30, 0, -((maximumLines - 1) * lineSpacing) / 2);
    const walkway = library.copy('walkway');
    const road = library.copy('road');
    road.position.set(roadX, 0, -((maximumLines - 1) * lineSpacing) / 2);
    stage.scene.add(slab, walkway, road, this.effects.group);
    for (let i = 0; i < maximumLines; i++) {
      const view = new LineView(library, i, this.effects);
      this.lines.push(view);
      stage.scene.add(view.group);
    }
    this.foremanDesk = library.copy('foremanDesk');
    this.foremanDesk.position.set(stationX(0) - 50, 0, 125);
    this.foremanDesk.visible = false;
    this.foremanLamp = this.foremanDesk.getObjectByName('lamp') as THREE.Mesh;
    this.foremanScreen = this.foremanDesk.getObjectByName('screen') as THREE.Mesh;
    stage.scene.add(this.foremanDesk);
    // The opening: the floor first, then each line's machines drop into place in order.
    let delay = 0;
    for (const object of [slab, road, walkway]) {
      this.reveals.push({ object, delay, restY: object.position.y, restScale: object.scale.x });
      delay += 0.12;
    }
    for (const view of this.lines) {
      const pieces = view.group.children.flatMap((child) => child.children);
      for (const piece of pieces) {
        this.reveals.push({ object: piece, delay, restY: piece.position.y, restScale: piece.scale.x });
        delay += 0.035;
      }
    }
  }

  /** Camera framing for the lines the shop owns. */
  frameOwned(count: number, instant = false): void {
    const last = Math.max(0, count - 1);
    // Wide enough to take in the stock rack on the left and the truck road on the right.
    const centre = new THREE.Vector3(40, 30, (lineZ(0) + lineZ(last)) / 2 - 10);
    this.stage.frame(centre, 320 + last * 110, instant);
  }

  sync(state: GameState, seconds: number, realSeconds: number): void {
    this.playReveal(realSeconds);
    beltTexture.offset.x -= (currentBeltSpeed(state) / 4) * seconds;
    const keys = new Set<string>();
    for (const view of this.lines) {
      const line = state.lines.find((l) => l.index === view.index) ?? null;
      view.showGhost = view.index === state.lines.length;
      const job = line?.job;
      const key = job ? jobKey(job.order.id, job.cuts) : '';
      if (job) keys.add(key);
      const stages = job ? this.store.stagesFor(key, job.order.blank, job.cuts) : null;
      view.update(line, state.time, seconds, stages, job ? this.store.finishedFor(key) : undefined);
    }
    this.showForeman(state);
    // After the lines have let go of finished jobs, their shapes can be freed.
    const activeKeys = [...keys].join('|');
    if (activeKeys !== this.activeKeys) {
      this.activeKeys = activeKeys;
      this.store.keepOnly(keys);
    }
    this.effects.update(realSeconds);
  }

  /** The desk appears when the foreman is hired; its lamp is green while a job the foreman started runs. */
  private showForeman(state: GameState): void {
    const hired = owns(state, 'foreman');
    if (hired && !this.foremanDesk.visible) {
      // Drops into place as the machines did at the opening.
      this.reveals.push({ object: this.foremanDesk, delay: this.revealClock, restY: 0, restScale: 1 });
      // Out of sight until its first frame of the drop, so it never flashes at rest first.
      this.foremanDesk.scale.setScalar(0.001);
    }
    this.foremanDesk.visible = hired;
    if (!hired) return;
    const working = state.lines.some((line) => line.job?.startedByForeman);
    this.foremanLamp.material = lampMaterial(working ? 'running' : 'off');
    this.foremanScreen.material = lampMaterial('running');
  }

  private playReveal(seconds: number): void {
    if (this.reveals.length === 0) return;
    // With "reduce motion" on, everything stands in place at once: no drop.
    this.revealClock += reducedMotion.matches ? 60 : seconds;
    let pending = false;
    for (const reveal of this.reveals) {
      const t = (this.revealClock - reveal.delay) / 0.45;
      if (t < 1) pending = true;
      const eased = t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3);
      reveal.object.position.y = reveal.restY + (1 - eased) * 140;
      reveal.object.scale.setScalar(Math.max(0.001, eased * reveal.restScale));
    }
    if (!pending) {
      for (const reveal of this.reveals) {
        reveal.object.position.y = reveal.restY;
        reveal.object.scale.setScalar(reveal.restScale);
      }
      this.reveals = [];
    }
  }

  /** Screen position (CSS pixels) of a world point, or null when it is behind the camera. */
  screenPosition(world: THREE.Vector3): { x: number; y: number } | null {
    const projected = world.clone().project(this.stage.camera);
    if (projected.z > 1) return null;
    const canvas = this.stage.renderer.domElement;
    return { x: ((projected.x + 1) / 2) * canvas.clientWidth, y: ((1 - projected.y) / 2) * canvas.clientHeight };
  }
}
