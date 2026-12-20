// Makes the factory floor heard: every frame it sets how loud each kind of machine is from what
// the lines are doing and where the camera looks, and plays the short sounds for what changed.
import type * as THREE from 'three';
import { lineActivity, type LineActivity } from '../game/line-motion.ts';
import { stationPositions, type GameState } from '../game/state.ts';
import { lineOriginX, lineZ, roadX } from '../render/line-view.ts';
import { combinedLevel, FloorWatcher, hearing, type FloorPlace, type Listener } from './floor-events.ts';
import { drillPitch, machineNames, type MachineName } from './machine-loops.ts';
import type { SoundPlayer } from './sound-player.ts';

/** Station each machine stands at, as an index into `stationOrder`. */
const machinePlace: Record<MachineName, FloorPlace> = { saw: 0, drill: 1, mill: 2, robot: 4, truck: 'dock', belt: 2 };

const placeX = (place: FloorPlace) => (place === 'dock' ? roadX : lineOriginX + stationPositions[place]!);

interface Heard {
  sum: number;
  pan: number;
}

export class FloorSounds {
  private player: SoundPlayer;
  private camera: THREE.Camera;
  private lookingAt: THREE.Vector3;
  private watcher = new FloorWatcher();
  private listener: Listener = { x: 0, z: 0, distance: 1000, rightX: 1, rightZ: 0 };
  private heard = Object.fromEntries(machineNames.map((name) => [name, { sum: 0, pan: 0 }])) as Record<MachineName, Heard>;

  /** `lookingAt` is the point the camera circles: the centre of the view on the floor. */
  constructor(player: SoundPlayer, camera: THREE.Camera, lookingAt: THREE.Vector3) {
    this.player = player;
    this.camera = camera;
    this.lookingAt = lookingAt;
  }

  /** After a jump in time: the next look only takes note, as the first look at a shop does. */
  forgetWhatItSaw(): void {
    this.watcher = new FloorWatcher();
  }

  /** Call every frame. `paused` silences the machines; `benchOpen` dulls the whole floor. */
  sync(state: GameState, paused: boolean, benchOpen: boolean): void {
    this.updateListener();
    this.player.setFloorMuffled(benchOpen);
    for (const name of machineNames) this.heard[name].sum = this.heard[name].pan = 0;
    const activities: LineActivity[] = [];
    let drillDiameter = 0;
    let truckEngine = 0;
    for (const line of state.lines) {
      const activity = lineActivity(line, state.time);
      activities.push(activity);
      if (paused) continue;
      this.add('saw', line.index, activity.saw);
      this.add('drill', line.index, activity.drill);
      this.add('mill', line.index, activity.mill);
      this.add('robot', line.index, activity.robot);
      this.add('truck', line.index, activity.truckNear);
      this.add('belt', line.index, activity.beltCarries ? 1 : 0);
      if (activity.drill >= 1) drillDiameter = Math.max(drillDiameter, activity.drillDiameter);
      truckEngine = Math.max(truckEngine, activity.truckEngine);
    }
    for (const name of machineNames) {
      const { sum, pan } = this.heard[name];
      const pitch = name === 'drill' ? drillPitch(drillDiameter || 10) : name === 'truck' ? 0.8 + 0.7 * truckEngine : 1;
      this.player.setMachine(name, combinedLevel(sum), sum > 0 ? pan / sum : 0, pitch);
    }
    for (const event of this.watcher.watch(state, activities)) {
      if (event.line === undefined || event.place === undefined) {
        this.player.play(event.sound);
        continue;
      }
      const { gain, pan } = hearing(this.listener, placeX(event.place), lineZ(event.line));
      // A touch of pitch change, so eight parts stacked in a row do not sound stamped out.
      this.player.play(event.sound, { gain: Math.min(1.4, gain), pan, rate: 0.96 + Math.random() * 0.08, onFloor: true });
    }
  }

  private add(name: MachineName, line: number, amount: number): void {
    if (amount <= 0) return;
    const { gain, pan } = hearing(this.listener, placeX(machinePlace[name]), lineZ(line));
    const heard = this.heard[name];
    heard.sum += amount * gain;
    heard.pan += amount * gain * pan;
  }

  private updateListener(): void {
    const listener = this.listener;
    const elements = this.camera.matrixWorld.elements;
    const length = Math.hypot(elements[0]!, elements[2]!) || 1;
    listener.x = this.lookingAt.x;
    listener.z = this.lookingAt.z;
    listener.distance = this.camera.position.distanceTo(this.lookingAt);
    listener.rightX = elements[0]! / length;
    listener.rightZ = elements[2]! / length;
  }
}
