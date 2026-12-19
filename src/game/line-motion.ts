// What every machine on a line is doing at one moment, worked out from the game state alone.
// The line view draws from these phases and the sound follows them, so picture and sound
// cannot drift apart.
import { cutTimings, machiningOrder, type Cut } from './parts.ts';
import { stationOrder, truckSeconds, type Job, type Line, type PartOnLine } from './state.ts';

/** The cuts one station makes on a part, and when each starts (as a share of the station's time). */
export interface StationSchedule {
  /** Indexes into the machining order. */
  cuts: number[];
  starts: number[];
  total: number;
}

export interface MachiningSchedule {
  order: Cut[];
  drill: StationSchedule;
  mill: StationSchedule;
}

const schedules = new WeakMap<Job, MachiningSchedule>();

export function machiningSchedule(job: Job): MachiningSchedule {
  let schedule = schedules.get(job);
  if (schedule) return schedule;
  const timings = cutTimings(job.order.blank, job.cuts);
  const stationSchedule = (station: 'drill' | 'mill'): StationSchedule => {
    const list = timings.filter((timing) => timing.station === station);
    const total = list.reduce((sum, timing) => sum + timing.seconds, 0);
    let running = 0;
    const starts = list.map((timing) => {
      const start = running / total;
      running += timing.seconds;
      return start;
    });
    return { cuts: list.map((timing) => timing.cutIndex), starts, total };
  };
  schedule = { order: machiningOrder(job.order.blank, job.cuts), drill: stationSchedule('drill'), mill: stationSchedule('mill') };
  schedules.set(job, schedule);
  return schedule;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** Which cut of a station's list is under way at share `done` of its time, and how far through it. */
export function cutAt(schedule: StationSchedule, done: number): { slot: number; within: number } {
  let slot = 0;
  for (let i = 0; i < schedule.starts.length; i++) if (done >= schedule.starts[i]!) slot = i;
  const start = schedule.starts[slot]!;
  const end = slot + 1 < schedule.starts.length ? schedule.starts[slot + 1]! : 1;
  return { slot, within: clamp01((done - start) / Math.max(1e-6, end - start)) };
}

// Each phase is the share of the work time at which it ends.
/** The blank slides in, the blade crosses it (throwing sparks), then lifts. */
export const sawPhases = { feed: 0.4, sparksFrom: 0.42, sparksTo: 0.88, lift: 0.9 };
/** Per hole: move over it, plunge, pull out. */
export const drillPhases = { travel: 0.3, plunge: 0.8 };
/** Per pocket or slot: move to it, trace it layer by layer, pull out. */
export const millPhases = { travel: 0.15, loops: 0.9 };
/** The scanner crosses the part, then the screen shows the result. */
export const inspectionPhases = { scan: 0.8 };
/** The robot swings to the part, drops, grips and lifts, carries, lowers, lets go and rises. */
export const packerPhases = { reach: 0.25, grip: 0.35, lift: 0.45, carry: 0.75, lower: 0.85 };
/** Seconds after the last part is packed: the truck stops at the dock, then pulls away loaded. */
export const truckPhases = { arrive: 2, loaded: 3.6 };
/** The tote starts sliding into the truck just after it stops, and takes this long. */
export const toteSlide = { wait: 0.2, seconds: 1.2 };

export function workDone(part: PartOnLine, job: Job): number {
  return clamp01(part.worked / Math.max(1e-6, job.times[stationOrder[part.station]!]));
}

export interface LineActivity {
  /** 0 to 1: how hard each machine works. A spindle between cuts hums at a low level. */
  saw: number;
  drill: number;
  mill: number;
  /** Diameter of the hole under the drill, in millimetres; 0 while the drill is idle. */
  drillDiameter: number;
  /** The inspection screen shows its result for the part under the arch. */
  inspected: boolean;
  /** 0 to 1: how fast the robot arm moves. */
  robot: number;
  /** The suction cup holds a part. */
  gripping: boolean;
  /** 0 to 1: how close the truck is to the dock; 0 with no truck. */
  truckNear: number;
  /** 0 to 1: how hard the truck's engine works. */
  truckEngine: number;
  truckStopped: boolean;
  toteLoaded: boolean;
  /** A part is riding the belt between stations. */
  beltCarries: boolean;
}

const spindleBetweenCuts = 0.3;

export function lineActivity(line: Line, time: number): LineActivity {
  const activity: LineActivity = {
    saw: 0,
    drill: 0,
    mill: 0,
    drillDiameter: 0,
    inspected: false,
    robot: 0,
    gripping: false,
    truckNear: 0,
    truckEngine: 0,
    truckStopped: false,
    toteLoaded: false,
    beltCarries: false,
  };
  const job = line.job;
  if (!job) return activity;
  const schedule = machiningSchedule(job);
  for (const part of line.parts) {
    if (part.status === 'moving') {
      activity.beltCarries = true;
      continue;
    }
    const done = workDone(part, job);
    const station = stationOrder[part.station];
    if (station === 'feeder') {
      if (done > sawPhases.sparksFrom && done < sawPhases.sparksTo) activity.saw = 1;
      else if (done >= sawPhases.feed && done <= sawPhases.lift) activity.saw = spindleBetweenCuts;
    } else if (station === 'drill' && schedule.drill.cuts.length > 0) {
      const { slot, within } = cutAt(schedule.drill, done);
      const cut = schedule.order[schedule.drill.cuts[slot]!]!;
      activity.drill = within >= drillPhases.travel && within < drillPhases.plunge ? 1 : spindleBetweenCuts;
      activity.drillDiameter = cut.kind === 'hole' ? cut.diameter : 0;
    } else if (station === 'mill' && schedule.mill.cuts.length > 0 && line.hasMill) {
      const { within } = cutAt(schedule.mill, done);
      activity.mill = within >= millPhases.travel && within < millPhases.loops ? 1 : spindleBetweenCuts;
    } else if (station === 'inspection') {
      activity.inspected = done > inspectionPhases.scan;
    } else if (station === 'packer') {
      const sideways = done < packerPhases.reach || (done >= packerPhases.lift && done < packerPhases.carry);
      activity.robot = sideways ? 1 : 0.6;
      activity.gripping = done >= packerPhases.grip && done < packerPhases.lower;
    }
  }
  if (job.shipsAt !== undefined) {
    const sinceCalled = truckSeconds - (job.shipsAt - time);
    if (sinceCalled < truckPhases.arrive) {
      const arrived = clamp01(sinceCalled / truckPhases.arrive);
      activity.truckNear = 1 - Math.pow(1 - arrived, 3);
      activity.truckEngine = 0.7 - 0.5 * arrived;
    } else if (sinceCalled < truckPhases.loaded) {
      activity.truckNear = 1;
      activity.truckEngine = 0.15;
    } else {
      const left = clamp01((sinceCalled - truckPhases.loaded) / (truckSeconds - truckPhases.loaded));
      activity.truckNear = 1 - Math.pow(left, 1.4);
      activity.truckEngine = 0.5 + 0.5 * left;
    }
    activity.truckStopped = sinceCalled >= truckPhases.arrive;
    activity.toteLoaded = sinceCalled >= truckPhases.arrive + toteSlide.wait + toteSlide.seconds;
  }
  return activity;
}
