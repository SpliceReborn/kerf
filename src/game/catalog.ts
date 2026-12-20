// What the shop can buy, and the reputation each level needs.
import type { MaterialName, Tier } from './parts.ts';

/** Reputation needed for each level; index 0 is level 1. */
export const levelThresholds = [0, 3, 7, 12, 18, 26, 36, 50];

export function levelFor(reputation: number): number {
  let level = 1;
  levelThresholds.forEach((threshold, index) => {
    if (reputation >= threshold) level = index + 1;
  });
  return level;
}

export function reputationForNextLevel(reputation: number): { from: number; to: number } | null {
  const level = levelFor(reputation);
  if (level >= levelThresholds.length) return null;
  return { from: levelThresholds[level - 1]!, to: levelThresholds[level]! };
}

export type ToolName = 'drill-6' | 'drill-10' | 'drill-16' | 'drill-24' | 'pocket' | 'slot' | 'triangle';

export interface Upgrade {
  id: string;
  title: string;
  /** One short line: what it lets you do. */
  effect: string;
  price: number;
  level: number;
  icon: string;
}

/** Shop-wide upgrades, bought once. Per-line machines are listed separately (lineUpgrades). */
export const upgrades: Upgrade[] = [
  { id: 'drill-16', title: '16 mm drill', effect: 'Bigger holes', price: 450, level: 1, icon: 'drill' },
  { id: 'line-2', title: 'Line 2', effect: 'Run two orders at once', price: 2200, level: 2, icon: 'line' },
  { id: 'steel', title: 'Steel orders', effect: 'Heavier, slower, better paid', price: 900, level: 3, icon: 'steel' },
  { id: 'slot', title: 'Slot cutter', effect: 'Mill long slots', price: 1100, level: 3, icon: 'slot' },
  { id: 'sales', title: 'Sales desk', effect: 'One more order on the board, 10% more pay', price: 2400, level: 3, icon: 'sales' },
  { id: 'drill-24', title: '24 mm hole saw', effect: 'Large round cut-outs', price: 1600, level: 4, icon: 'drill' },
  { id: 'line-3', title: 'Line 3', effect: 'A third line', price: 7500, level: 4, icon: 'line' },
  { id: 'brass', title: 'Brass orders', effect: 'Heavy, gleaming, well paid', price: 2200, level: 4, icon: 'brass' },
  { id: 'triangle', title: 'Isogrid cutter', effect: 'Mill triangle pockets', price: 2800, level: 5, icon: 'triangle' },
  { id: 'fast-belts', title: 'Fast belts', effect: 'Parts move 40% faster', price: 3200, level: 5, icon: 'belt' },
  { id: 'titanium', title: 'Titanium orders', effect: 'Light, slow to cut, best paid', price: 6000, level: 6, icon: 'titanium' },
  { id: 'foreman', title: 'Foreman', effect: 'Starts repeat orders on idle lines', price: 5000, level: 6, icon: 'foreman' },
  { id: 'line-4', title: 'Line 4', effect: 'A fourth line', price: 16000, level: 6, icon: 'line' },
];

export const startingUpgrades = ['drill-6', 'drill-10', 'line-1'];

export function materialsUnlocked(owned: Set<string>): MaterialName[] {
  const list: MaterialName[] = ['aluminium'];
  if (owned.has('steel')) list.push('steel');
  if (owned.has('brass')) list.push('brass');
  if (owned.has('titanium')) list.push('titanium');
  return list;
}

export function linesOwned(owned: Set<string>): number {
  return [1, 2, 3, 4].filter((n) => owned.has(`line-${n}`)).length;
}

/** Price of putting a mill on a line, and of each machine tier. */
export const millPrice = 1400;
export const millLevel = 2;
export const tierPrices: Record<'drill' | 'mill', Record<2 | 3, { price: number; level: number }>> = {
  drill: { 2: { price: 1200, level: 2 }, 3: { price: 4200, level: 5 } },
  mill: { 2: { price: 2200, level: 3 }, 3: { price: 6500, level: 6 } },
};

export function nextTier(tier: Tier): 2 | 3 | null {
  return tier === 1 ? 2 : tier === 2 ? 3 : null;
}

export const drillSizes: Array<{ tool: ToolName; diameter: number }> = [
  { tool: 'drill-6', diameter: 6 },
  { tool: 'drill-10', diameter: 10 },
  { tool: 'drill-16', diameter: 16 },
  { tool: 'drill-24', diameter: 24 },
];

/** What reaching a level puts within reach: shop upgrades and machines, by their titles. */
export function unlockedAtLevel(level: number): string[] {
  const names = upgrades.filter((upgrade) => upgrade.level === level).map((upgrade) => upgrade.title);
  if (level === millLevel) names.unshift('Mill');
  for (const machine of ['drill', 'mill'] as const) {
    for (const tier of [2, 3] as const) {
      if (tierPrices[machine][tier].level === level) names.push(`${machine === 'drill' ? 'Drill' : 'Mill'} ${tier === 2 ? 'Mk II' : 'Mk III'}`);
    }
  }
  return names;
}
