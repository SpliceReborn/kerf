// The whole game as plain data, and the rules that move it forward. No rendering here: the
// factory view reads this state each frame and animates what it finds.
import {
  levelFor,
  linesOwned,
  materialsUnlocked,
  millLevel,
  millPrice,
  nextTier,
  startingUpgrades,
  tierPrices,
  upgrades,
} from './catalog.ts';
import {
  earningsPerPart,
  generateOrder,
  latePayShare,
  scrapValuePerPart,
  stockCostPerPart,
  type Order,
} from './orders.ts';
import { roundedRectangle } from './shapes.ts';
import { needsMill, stationTimes, tierSpeed, type Cut, type StationKind, type StationTimes, type Tier } from './parts.ts';

export const saveVersion = 1;

/** Station order along every line, and where each stands (centimetres from the line start). */
export const stationOrder: StationKind[] = ['feeder', 'drill', 'mill', 'inspection', 'packer'];
export const stationSpacing = 130;
export const stationPositions = stationOrder.map((_, index) => index * stationSpacing);
/** Closest two parts may sit on the belt. */
export const partSpacing = 52;
export const beltSpeed = 46;

export interface PartOnLine {
  id: number;
  /** Centimetres from the line start. */
  position: number;
  /** Index into stationOrder of the station the part is at or heading to. */
  station: number;
  status: 'moving' | 'working';
  /** Seconds of work done at the current station. */
  worked: number;
}

export interface Job {
  order: Order;
  cuts: Cut[];
  /** Finished weight Sculta measured on the bench, in grams. */
  weight: number;
  /** Seconds per part at each station, after machine tiers. */
  times: StationTimes;
  startedAt: number;
  dueAt: number;
  started: number;
  packed: number;
  /** Set when the last part is packed: the truck leaves at this time and the money lands. */
  shipsAt?: number;
  finishedAt?: number;
  /** Stock bought for the whole order when it started. */
  stockSpent: number;
  /** Set when the foreman started this job, not the player. */
  startedByForeman?: true;
}

export interface Line {
  index: number;
  hasMill: boolean;
  drillTier: Tier;
  millTier: Tier;
  job: Job | null;
  parts: PartOnLine[];
}

export interface Delivery {
  lineIndex: number;
  clientIndex: number;
  amount: number;
  late: boolean;
  reputation: number;
  at: number;
}

export interface GameState {
  version: number;
  time: number;
  cash: number;
  reputation: number;
  owned: string[];
  lines: Line[];
  board: Order[];
  nextOrderAt: number;
  nextSeed: number;
  nextPartId: number;
  /** Repeat orders waiting to appear on the board. */
  repeats: Array<{ order: Order; appearsAt: number }>;
  deliveries: Delivery[];
  completedOrders: number;
  /** Ids of the coach marks the player has finished. */
  coached: string[];
  /** Cuts drawn on the bench for orders not yet started, by order id. */
  drafts: Record<string, Cut[]>;
  /** Clock time of the last save, in milliseconds: how long the shop was left alone. */
  savedAt?: number;
}

function newLine(index: number): Line {
  return { index, hasMill: false, drillTier: 1, millTier: 1, job: null, parts: [] };
}

/** The first order is fixed: a plain aluminium plate that teaches drilling. */
export function firstOrder(now: number): Order {
  return {
    id: 'order-first',
    clientIndex: 0,
    shape: 'plate',
    blank: {
      outline: roundedRectangle({ x: 0, y: 0 }, 84, 54, 6),
      thickness: 6,
      material: 'aluminium',
      boltHoles: [
        { x: -34, y: -19, diameter: 6 },
        { x: 34, y: -19, diameter: 6 },
        { x: 34, y: 19, diameter: 6 },
        { x: -34, y: 19, diameter: 6 },
      ],
    },
    quantity: 8,
    payPerPart: 24,
    weightLimit: 68,
    bonusPerGram: 0.9,
    minimumWall: 3,
    allowedSeconds: 300,
    expiresAt: now + 100000,
  };
}

export function newGame(): GameState {
  return {
    version: saveVersion,
    time: 0,
    cash: 600,
    reputation: 0,
    owned: [...startingUpgrades],
    lines: [newLine(0)],
    board: [firstOrder(0)],
    nextOrderAt: 25,
    nextSeed: 1000,
    nextPartId: 1,
    repeats: [],
    deliveries: [],
    completedOrders: 0,
    coached: [],
    drafts: {},
  };
}

/**
 * A shop read back from its saved text, or a new shop when there is none or it cannot be used.
 * Fields added after the first release are filled in, so an older save keeps working without
 * a new `saveVersion` (which would throw the player's shop away).
 */
export function restoreGame(saved: string | null): GameState {
  if (!saved) return newGame();
  try {
    const state = JSON.parse(saved) as GameState;
    if (state.version !== saveVersion || !Array.isArray(state.lines) || !Array.isArray(state.board)) return newGame();
    state.drafts ??= {};
    state.coached ??= [];
    state.repeats ??= [];
    state.deliveries ??= [];
    return state;
  } catch {
    return newGame();
  }
}

export function level(state: GameState): number {
  return levelFor(state.reputation);
}

export function owns(state: GameState, id: string): boolean {
  return state.owned.includes(id);
}

export function boardSize(state: GameState): number {
  return owns(state, 'sales') ? 4 : 3;
}

export function currentBeltSpeed(state: GameState): number {
  return owns(state, 'fast-belts') ? beltSpeed * 1.4 : beltSpeed;
}

export function anyMill(state: GameState): boolean {
  return state.lines.some((line) => line.hasMill);
}

// ---------------------------------------------------------------------------------------------
// Buying

export type Purchase =
  | { kind: 'upgrade'; id: string }
  | { kind: 'mill'; lineIndex: number }
  | { kind: 'tier'; lineIndex: number; machine: 'drill' | 'mill' };

export interface Offer {
  purchase: Purchase;
  price: number;
  level: number;
}

export function offerFor(state: GameState, purchase: Purchase): Offer | null {
  if (purchase.kind === 'upgrade') {
    const upgrade = upgrades.find((u) => u.id === purchase.id);
    if (!upgrade || owns(state, upgrade.id)) return null;
    return { purchase, price: upgrade.price, level: upgrade.level };
  }
  const line = state.lines[purchase.lineIndex];
  if (!line) return null;
  if (purchase.kind === 'mill') return line.hasMill ? null : { purchase, price: millPrice, level: millLevel };
  if (purchase.machine === 'mill' && !line.hasMill) return null;
  const tier = nextTier(purchase.machine === 'drill' ? line.drillTier : line.millTier);
  if (!tier) return null;
  return { purchase, ...tierPrices[purchase.machine][tier] };
}

export type BuyResult = { ok: true } | { ok: false; reason: 'level' | 'cash' | 'unavailable' | 'busy' };

export function buy(state: GameState, purchase: Purchase): BuyResult {
  const offer = offerFor(state, purchase);
  if (!offer) return { ok: false, reason: 'unavailable' };
  if (level(state) < offer.level) return { ok: false, reason: 'level' };
  if (state.cash < offer.price) return { ok: false, reason: 'cash' };
  if (purchase.kind !== 'upgrade') {
    // Machines are swapped between orders, never while a line is cutting.
    const line = state.lines[purchase.lineIndex]!;
    if (line.job) return { ok: false, reason: 'busy' };
  }
  state.cash -= offer.price;
  if (purchase.kind === 'upgrade') {
    state.owned.push(purchase.id);
    const lineNumber = /^line-(\d)$/.exec(purchase.id)?.[1];
    if (lineNumber) state.lines.push(newLine(Number(lineNumber) - 1));
  } else {
    const line = state.lines[purchase.lineIndex]!;
    if (purchase.kind === 'mill') line.hasMill = true;
    else if (purchase.machine === 'drill') line.drillTier = nextTier(line.drillTier)!;
    else line.millTier = nextTier(line.millTier)!;
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Starting a job

export type StartRefusal = 'busy' | 'needs-mill' | 'too-heavy' | 'missing' | 'cash';
export type StartResult = { ok: true } | { ok: false; reason: StartRefusal };

/** Stock for a whole order is bought up front, so a line never stops halfway for lack of cash. */
export function stockCostFor(order: Order): number {
  return Math.round(stockCostPerPart(order.blank) * order.quantity * 100) / 100;
}

export function canRun(line: Line, cuts: Cut[]): boolean {
  return !line.job && (line.hasMill || !needsMill(cuts));
}

export function tieredTimes(line: Line, base: StationTimes): StationTimes {
  return {
    ...base,
    drill: base.drill * tierSpeed[line.drillTier],
    mill: base.mill * tierSpeed[line.millTier],
  };
}

export function startJob(state: GameState, orderId: string, lineIndex: number, cuts: Cut[], weight: number): StartResult {
  const order = state.board.find((o) => o.id === orderId);
  const line = state.lines[lineIndex];
  if (!order || !line) return { ok: false, reason: 'missing' };
  if (line.job) return { ok: false, reason: 'busy' };
  if (needsMill(cuts) && !line.hasMill) return { ok: false, reason: 'needs-mill' };
  if (weight > order.weightLimit) return { ok: false, reason: 'too-heavy' };
  const stock = stockCostFor(order);
  if (state.cash < stock) return { ok: false, reason: 'cash' };
  state.cash -= stock;
  state.board = state.board.filter((o) => o.id !== orderId);
  delete state.drafts[orderId];
  line.job = {
    order,
    cuts,
    weight,
    times: tieredTimes(line, stationTimes(order.blank, cuts)),
    startedAt: state.time,
    dueAt: state.time + order.allowedSeconds,
    started: 0,
    packed: 0,
    stockSpent: stock,
  };
  return { ok: true };
}

/** `late`: the line cannot finish the order before it is due, so it would be paid as late. */
export type MakeAgainCheck = { ok: true; line: Line; late: boolean } | { ok: false; reason: 'busy' | 'needs-mill' | 'cash' | 'missing' };

/**
 * The idle line that would make a repeat order again with its saved cuts, or why none can.
 * Of the idle lines that can run it, the one that finishes soonest.
 */
export function lineForRepeat(state: GameState, order: Order): MakeAgainCheck {
  const cuts = order.repeatCuts;
  if (!cuts || order.repeatWeight === undefined) return { ok: false, reason: 'missing' };
  if (needsMill(cuts) && !anyMill(state)) return { ok: false, reason: 'needs-mill' };
  const idle = state.lines.filter((candidate) => canRun(candidate, cuts));
  if (idle.length === 0) return { ok: false, reason: 'busy' };
  if (state.cash < stockCostFor(order)) return { ok: false, reason: 'cash' };
  const seconds = idle.map((candidate) => secondsToMake(state, candidate, order, cuts));
  const soonest = Math.min(...seconds);
  return { ok: true, line: idle[seconds.indexOf(soonest)]!, late: soonest > order.allowedSeconds };
}

/** Starts a repeat order on the idle line that finishes it soonest, with the cuts that made it last time. */
export function makeAgain(state: GameState, orderId: string): { ok: true; lineIndex: number } | { ok: false; reason: StartRefusal } {
  const order = state.board.find((o) => o.id === orderId);
  if (!order) return { ok: false, reason: 'missing' };
  const check = lineForRepeat(state, order);
  if (!check.ok) return check;
  const result = startJob(state, order.id, check.line.index, order.repeatCuts!, order.repeatWeight!);
  return result.ok ? { ok: true, lineIndex: check.line.index } : result;
}

/** Seconds per part on this line for a job: the slowest station sets the pace. */
export function secondsPerPart(times: StationTimes, speed: number): number {
  const travel = stationSpacing / speed;
  return Math.max(times.feeder, times.drill, times.mill, times.inspection, times.packer, partSpacing / speed) + travel * 0.15;
}

/**
 * Seconds from starting an order on a line to its last part packed: what the bench shows as
 * "All 8 ready in ...", and what decides whether a line would deliver late.
 */
export function secondsToMake(state: GameState, line: Line, order: Order, cuts: Cut[]): number {
  const times = tieredTimes(line, stationTimes(order.blank, cuts));
  const speed = currentBeltSpeed(state);
  const stations = [times.feeder, times.drill, times.mill, times.inspection, times.packer];
  // The first part visits every station and rides the whole belt. Each part after it leaves
  // one turn of the slowest station later, plus the time the next part takes to move up.
  const firstPart = stations.reduce((total, seconds) => total + seconds, 0) + ((stationOrder.length - 1) * stationSpacing) / speed;
  const eachNext = Math.max(...stations) + partSpacing / speed + 0.1;
  // Half a second over, never under: a line said to be in time must be (a test compares this
  // with the line simulation; it used to come out 5 to 45 seconds short).
  return firstPart + (order.quantity - 1) * eachNext + 0.5;
}

// ---------------------------------------------------------------------------------------------
// Time passing

function stationSeconds(job: Job, station: number): number {
  return job.times[stationOrder[station]!];
}

function stepLine(state: GameState, line: Line, seconds: number): void {
  const job = line.job;
  if (!job) return;
  if (job.shipsAt !== undefined) {
    if (state.time >= job.shipsAt) finishJob(state, line);
    return;
  }
  const speed = currentBeltSpeed(state);
  // Front of the line first, so each part sees where the one ahead has already moved to.
  line.parts.sort((a, b) => b.position - a.position);
  const leaving: PartOnLine[] = [];
  line.parts.forEach((part, index) => {
    const ahead = index > 0 ? line.parts[index - 1] : undefined;
    if (part.status === 'working') {
      part.worked += seconds;
      if (part.worked >= stationSeconds(job, part.station)) {
        if (part.station === stationOrder.length - 1) {
          leaving.push(part);
          return;
        }
        part.status = 'moving';
        part.station = nextStationWithWork(job, part.station);
        part.worked = 0;
      }
      return;
    }
    const target = stationPositions[part.station]!;
    const limit = ahead ? ahead.position - partSpacing : Infinity;
    part.position = Math.min(part.position + speed * seconds, target, limit);
    const stationBusy = line.parts.some((other) => other !== part && other.status === 'working' && other.station === part.station);
    if (part.position >= target - 0.01 && !stationBusy) {
      part.position = target;
      part.status = 'working';
      part.worked = 0;
    }
  });
  for (const part of leaving) {
    line.parts = line.parts.filter((p) => p !== part);
    job.packed += 1;
  }
  // Feed a new blank when the saw is clear.
  const sawClear = !line.parts.some((part) => part.position < partSpacing);
  if (job.started < job.order.quantity && sawClear) {
    job.started += 1;
    line.parts.push({ id: state.nextPartId++, position: 0, station: 0, status: 'working', worked: 0 });
  }
  if (job.packed >= job.order.quantity) {
    job.finishedAt = state.time;
    job.shipsAt = state.time + truckSeconds;
  }
}

/** How long the truck takes to back in, load and pull away. */
export const truckSeconds = 6;

function nextStationWithWork(job: Job, station: number): number {
  let next = station + 1;
  while (next < stationOrder.length - 1 && stationSeconds(job, next) <= 0) next += 1;
  return next;
}

export function payoutFor(job: Job): { amount: number; late: boolean; reputation: number } {
  const late = (job.finishedAt ?? Infinity) > job.dueAt;
  const perPart = earningsPerPart(job.order, job.weight) + scrapValuePerPart(job.order.blank, job.weight);
  const amount = perPart * job.order.quantity * (late ? latePayShare : 1);
  const underLimit = 1 - job.weight / job.order.weightLimit;
  const reputation = late ? -1 : underLimit >= 0.1 ? 2 : 1;
  return { amount: Math.round(amount * 100) / 100, late, reputation };
}

function finishJob(state: GameState, line: Line): void {
  const job = line.job!;
  const payout = payoutFor(job);
  state.cash += payout.amount;
  state.reputation = Math.max(0, state.reputation + payout.reputation);
  state.completedOrders += 1;
  state.deliveries.push({
    lineIndex: line.index,
    clientIndex: job.order.clientIndex,
    amount: payout.amount,
    late: payout.late,
    reputation: payout.reputation,
    at: state.time,
  });
  if (state.deliveries.length > 20) state.deliveries.shift();
  // Half of happy clients come back for the same part.
  const random = Math.abs(Math.sin(state.nextSeed * 12.9898)) % 1;
  if (!payout.late && random < 0.55) {
    const seed = state.nextSeed++;
    state.repeats.push({
      appearsAt: state.time + 45 + (seed % 60),
      order: {
        ...job.order,
        id: `repeat-${seed.toString(36)}`,
        quantity: job.order.quantity + 4,
        // More parts, and time in proportion: with the first order's time, a chain of repeats ends up late.
        allowedSeconds: Math.round((job.order.allowedSeconds * (job.order.quantity + 4)) / job.order.quantity / 10) * 10,
        repeatCuts: job.cuts,
        repeatWeight: job.weight,
        // Set when it reaches the board. Not Infinity: saves are JSON, which cannot hold it.
        expiresAt: 1e12,
      },
    });
  }
  line.job = null;
  line.parts = [];
}

/** An order open on the bench keeps at least this long on the board, so it cannot vanish mid-design. */
export const heldOrderSeconds = 60;

/**
 * Orders that stay on the board whatever their time: the one open on the bench, and during
 * time away every order the player has drawn cuts for.
 */
export type HeldOrders = readonly string[];

function refillBoard(state: GameState, heldOrders: HeldOrders): void {
  for (const id of heldOrders) {
    const held = state.board.find((order) => order.id === id);
    if (held && held.expiresAt - state.time < heldOrderSeconds) held.expiresAt = state.time + heldOrderSeconds;
  }
  // Checked 20 times a game second: most steps find nothing to do, and make no new lists.
  if (state.board.some((order) => order.expiresAt <= state.time)) {
    for (const order of state.board) if (order.expiresAt <= state.time) delete state.drafts[order.id];
    state.board = state.board.filter((order) => order.expiresAt > state.time);
  }
  const repeatsDue = state.repeats.some((repeat) => repeat.appearsAt <= state.time);
  for (const repeat of repeatsDue ? [...state.repeats] : []) {
    if (repeat.appearsAt <= state.time && state.board.length < boardSize(state)) {
      repeat.order.expiresAt = state.time + 420;
      state.board.push(repeat.order);
      state.repeats = state.repeats.filter((r) => r !== repeat);
    }
  }
  if (state.time >= state.nextOrderAt && state.board.length < boardSize(state)) {
    const seed = state.nextSeed++;
    state.board.push(
      generateOrder(seed * 7919, {
        level: level(state),
        materials: materialsUnlocked(new Set(state.owned)),
        now: state.time,
        payBonus: owns(state, 'sales') ? 0.1 : 0,
      }),
    );
    state.nextOrderAt = state.time + 18 + (seed % 17);
  }
}

/**
 * The foreman starts waiting repeat orders on idle lines that can run them. Not the order open
 * on the bench, nor one with a draft: the player is changing its cuts, and would find it gone
 * or made with the old ones.
 */
function foremanStartsRepeats(state: GameState, heldOrders: HeldOrders): void {
  if (!owns(state, 'foreman') || !state.board.some((order) => order.repeatCuts)) return;
  const playersOwn = (order: Order) => heldOrders.includes(order.id) || (state.drafts[order.id]?.length ?? 0) > 0;
  for (const order of state.board.filter((o) => o.repeatCuts && !playersOwn(o))) {
    // Never an order that would be late: that costs reputation, and the foreman works unseen.
    const check = lineForRepeat(state, order);
    if (!check.ok || check.late) continue;
    const result = makeAgain(state, order.id);
    if (result.ok) state.lines[result.lineIndex]!.job!.startedByForeman = true;
  }
}

/**
 * Advances the game by `seconds`, in small steps so fast-forward keeps the same rules.
 * `heldOrderId` is the order open on the bench, if any: it stays on the board meanwhile.
 */
export function advance(state: GameState, seconds: number, heldOrderId: string | null = null, alsoHeld: HeldOrders = []): void {
  const heldOrders = heldOrderId === null ? alsoHeld : [heldOrderId, ...alsoHeld];
  let remaining = seconds;
  while (remaining > 0) {
    const step = Math.min(remaining, 0.05);
    remaining -= step;
    state.time += step;
    for (const line of state.lines) stepLine(state, line, step);
    refillBoard(state, heldOrders);
    foremanStartsRepeats(state, heldOrders);
  }
}

export function linesAvailable(state: GameState): number {
  return linesOwned(new Set(state.owned));
}

// ---------------------------------------------------------------------------------------------
// Time away

/**
 * The shop keeps working this long after the player leaves, at normal speed. Two hours cost
 * about 0.2 s to work through on a laptop, behind the opening title.
 */
export const longestAwaySeconds = 2 * 3600;
/** Shorter absences (a reload, a glance at another tab) change nothing. */
export const shortestAwaySeconds = 30;

export interface AwayReport {
  /** Seconds the shop worked alone, after the cap. */
  seconds: number;
  /** True when the player was away longer than the shop keeps working. */
  capped: boolean;
  orders: number;
  late: number;
  /** Cash now, less cash before: stock the foreman bought is already taken off. */
  cashChange: number;
  reputationChange: number;
  levelBefore: number;
  levelAfter: number;
}

/**
 * Runs the shop for the time the player was away, with the same rules as play: lines finish
 * their orders, the board turns over, and the foreman (if hired) keeps starting repeat orders.
 */
export function advanceWhileAway(state: GameState, awaySeconds: number, heldOrderId: string | null = null): AwayReport {
  const seconds = Math.min(awaySeconds, longestAwaySeconds);
  const before = { cash: state.cash, reputation: state.reputation, level: level(state) };
  let orders = 0;
  let late = 0;
  // What the player had drawn cuts for when leaving is still there on the return: order and cuts.
  const drafted = Object.keys(state.drafts).filter((id) => state.drafts[id]!.length > 0);
  // In half minutes: `deliveries` keeps only the last 20, and no half minute brings that many.
  for (let remaining = seconds; remaining > 0; remaining -= 30) {
    const completed = state.completedOrders;
    advance(state, Math.min(remaining, 30), heldOrderId, drafted);
    const fresh = state.completedOrders - completed;
    if (fresh === 0) continue;
    orders += fresh;
    late += state.deliveries.slice(-fresh).filter((delivery) => delivery.late).length;
  }
  return {
    seconds,
    capped: awaySeconds > longestAwaySeconds,
    orders,
    late,
    cashChange: Math.round((state.cash - before.cash) * 100) / 100,
    reputationChange: state.reputation - before.reputation,
    levelBefore: before.level,
    levelAfter: level(state),
  };
}
