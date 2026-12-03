// Gear score from equipped items, based on the formula of the GearScore addon
// (the same idea community sites use). Blizzard's API doesn't provide it.
// A fully raid-geared level 60 lands around 700-800.

import type { EquippedItem } from "../blizzard/client";

// Weight of each slot relative to a chest piece.
const SLOT_MOD: Record<string, number> = {
  HEAD: 1,
  NECK: 0.5625,
  SHOULDER: 0.75,
  BACK: 0.5625,
  CHEST: 1,
  WRIST: 0.5625,
  HANDS: 0.75,
  WAIST: 0.75,
  LEGS: 1,
  FEET: 0.75,
  FINGER_1: 0.5625,
  FINGER_2: 0.5625,
  TRINKET_1: 0.5625,
  TRINKET_2: 0.5625,
  MAIN_HAND: 1,
  OFF_HAND: 1,
  RANGED: 0.3164,
};

// [A, B] per quality for item levels up to 120.
const FORMULA: Record<number, [number, number]> = {
  4: [26, 1.2],
  3: [0.75, 1.8],
  2: [8, 2],
  1: [0, 2.25],
};

const QUALITY: Record<string, number> = {
  POOR: 0,
  COMMON: 1,
  UNCOMMON: 2,
  RARE: 3,
  EPIC: 4,
  LEGENDARY: 5,
  ARTIFACT: 5,
};

const TWO_HAND = new Set(["TWOHWEAPON", "RANGED", "RANGEDRIGHT"]);

export function itemScore(item: EquippedItem): number {
  const slot = item.slot.type;
  let mod = SLOT_MOD[slot];
  if (mod === undefined) return 0; // shirt, tabard, ammo
  const ilvl = item.level?.value ?? 0;
  let quality = QUALITY[item.quality.type] ?? 1;
  let scale = 1;
  if (quality === 5) {
    scale = 1.3;
    quality = 4;
  } else if (quality <= 1) {
    scale = 0.005;
    quality = 2;
  }
  if (slot === "MAIN_HAND" && TWO_HAND.has(item.inventory_type?.type ?? "")) mod = 2;
  // The old GearScore addon gave hunters a ranged-weapon boost (×5.3 on the bow, ×0.32 on melee).
  // WoW Forever's own numbers don't use it, and it pushed hunters ~250 too high, so every class
  // is scored the same way.
  const [a, b] = FORMULA[quality];
  const score = ((ilvl - a) / b) * mod * 1.8618 * scale;
  return Math.max(0, Math.floor(score));
}

// className is kept for callers; the score no longer depends on it.
export function gearScore(items: EquippedItem[], _className?: string): number {
  return items.reduce((sum, item) => sum + itemScore(item), 0);
}

// Average item level over the slots that count, the way the game shows it.
// Level-1 items (PvP insignias in WoW Forever's data) are left out so they don't drag it down.
export function averageItemLevel(items: EquippedItem[]): number {
  const counted = items.filter((i) => SLOT_MOD[i.slot.type] !== undefined && (i.level?.value ?? 0) > 1);
  if (!counted.length) return 0;
  const total = counted.reduce((s, i) => s + (i.level?.value ?? 0), 0);
  return Math.round(total / counted.length);
}
