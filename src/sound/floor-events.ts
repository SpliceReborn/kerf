// Turns what changed on the factory floor since the last frame into the short sounds to play.
// It only reads the game state, as the views do: the rules know nothing about sound.
import { level, stationOrder, type GameState } from '../game/state.ts';
import type { LineActivity } from '../game/line-motion.ts';
import type { SoundName } from './sound-recipes.ts';

/** Where on a line a sound comes from: a station of `stationOrder`, or the truck's dock. */
export type FloorPlace = number | 'dock';

export interface FloorEvent {
  sound: SoundName;
  /** Line it happened on; left out for sounds that belong to the whole shop. */
  line?: number;
  place?: FloorPlace;
}

interface LineSeen {
  orderId: string | null;
  packed: number;
  inspected: boolean;
  gripping: boolean;
  truckStopped: boolean;
  toteLoaded: boolean;
  late: boolean;
}

const packer = stationOrder.indexOf('packer');
const inspection = stationOrder.indexOf('inspection');

export class FloorWatcher {
  private state: GameState | null = null;
  private orders = new Set<string>();
  private lines = new Map<number, LineSeen>();
  private completedOrders = 0;
  private level = 1;

  /** Compares the state with the last call. The first call for a shop only takes note. */
  watch(state: GameState, activities: LineActivity[]): FloorEvent[] {
    const events: FloorEvent[] = [];
    const first = state !== this.state;
    this.state = state;

    const orders = new Set(state.board.map((order) => order.id));
    if (!first && [...orders].some((id) => !this.orders.has(id))) events.push({ sound: 'order-arrives' });
    this.orders = orders;

    state.lines.forEach((line, index) => {
      const activity = activities[index];
      const job = line.job;
      const seen: LineSeen = {
        orderId: job?.order.id ?? null,
        packed: job?.packed ?? 0,
        inspected: activity?.inspected ?? false,
        gripping: activity?.gripping ?? false,
        truckStopped: activity?.truckStopped ?? false,
        toteLoaded: activity?.toteLoaded ?? false,
        late: Boolean(job && job.shipsAt === undefined && state.time > job.dueAt),
      };
      const before = this.lines.get(line.index);
      this.lines.set(line.index, seen);
      if (first || !before) return;
      const at = (sound: SoundName, place: FloorPlace) => events.push({ sound, line: line.index, place });
      if (seen.orderId && seen.orderId !== before.orderId) at('line-starts', 0);
      // Within one order only: a new order starts with everything at rest.
      if (!seen.orderId || seen.orderId !== before.orderId) return;
      if (seen.inspected && !before.inspected) at('scan-passed', inspection);
      if (seen.gripping && !before.gripping) at('robot-grips', packer);
      if (seen.packed > before.packed) at('part-stacked', packer);
      if (seen.truckStopped && !before.truckStopped) at('air-brake', 'dock');
      if (seen.toteLoaded && !before.toteLoaded) at('tote-loaded', 'dock');
      if (seen.late && !before.late) at('running-late', 0);
    });

    if (!first && state.completedOrders > this.completedOrders) {
      for (const delivery of state.deliveries.slice(this.completedOrders - state.completedOrders)) {
        events.push({ sound: delivery.late ? 'late-payment' : 'payment', line: delivery.lineIndex, place: 'dock' });
      }
    }
    this.completedOrders = state.completedOrders;
    const currentLevel = level(state);
    if (!first && currentLevel > this.level) events.push({ sound: 'level-up' });
    this.level = currentLevel;
    return events;
  }
}

/** Where the player is looking from, flattened onto the floor. */
export interface Listener {
  /** The point on the floor at the centre of the view, in centimetres. */
  x: number;
  z: number;
  /** Distance from the camera to that point. */
  distance: number;
  /** Direction of "right on screen" along the floor, length 1. */
  rightX: number;
  rightZ: number;
}

/** Camera distance at which a machine at the centre of the view plays at its plain level. */
const plainDistance = 900;

/** How loud and how far to one side a point on the floor is heard: zooming in turns it up. */
export function hearing(listener: Listener, x: number, z: number): { gain: number; pan: number } {
  const dx = x - listener.x;
  const dz = z - listener.z;
  const zoom = Math.pow(Math.max(0.45, Math.min(1.8, plainDistance / listener.distance)), 0.8);
  // About a third of the distance is the half-width of the view: beyond it, things fade.
  const offCentre = Math.hypot(dx, dz) / (listener.distance * 0.35);
  const focus = 1 / (1 + offCentre * offCentre);
  const across = (dx * listener.rightX + dz * listener.rightZ) / (listener.distance * 0.3);
  return { gain: zoom * (0.35 + 0.65 * focus), pan: Math.max(-1, Math.min(1, across)) * 0.6 };
}

/** Several machines of one kind are louder than one, but not several times louder. */
export function combinedLevel(sum: number): number {
  return 1 - Math.exp(-sum);
}
