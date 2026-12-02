import { describe, expect, it } from "vitest";
import { cardScore, statPoints } from "../src/lib/scoring/cardScore";
import { averageItemLevel, gearScore, itemScore } from "../src/lib/scoring/gearScore";
import { realmType, roleForSpec } from "../src/lib/blizzard/mapping";
import type { EquippedItem } from "../src/lib/blizzard/client";

const tops = { gearScore: 792, itemLevel: 80, honorableKills: 32473 };

describe("card score", () => {
  it("gives the HK world leader 60 HK points and nobody more", () => {
    expect(statPoints({ level: 60, itemLevel: 0, gearScore: 0, honorableKills: 32473 }, tops).hk).toBe(60);
    expect(statPoints({ level: 60, itemLevel: 0, gearScore: 0, honorableKills: 50000 }, tops).hk).toBe(60);
  });

  it("ranges from about 10 to 180", () => {
    expect(cardScore({ level: 10, itemLevel: 0, gearScore: 0, honorableKills: 0 }, tops)).toBe(10);
    expect(cardScore({ level: 60, itemLevel: 80, gearScore: 792, honorableKills: 32473 }, tops)).toBe(180);
  });

  it("applies weekly weights per stat", () => {
    const c = { level: 50, itemLevel: 40, gearScore: 396, honorableKills: 0 };
    expect(cardScore(c, tops)).toBe(80); // 50 + 30 + 0
    expect(cardScore(c, tops, { level: 1, gear: 2, hk: 0.5 })).toBe(110);
  });

  it("can use item level instead of gear score", () => {
    const c = { level: 60, itemLevel: 40, gearScore: 0, honorableKills: 0 };
    expect(cardScore(c, tops, undefined, "itemLevel")).toBe(90);
  });
});

const item = (slot: string, quality: string, level: number, inv?: string): EquippedItem => ({
  slot: { type: slot },
  quality: { type: quality },
  level: { value: level },
  ...(inv && { inventory_type: { type: inv } }),
});

describe("gear score", () => {
  it("scores an epic chest piece like the GearScore addon", () => {
    // (76 - 26) / 1.2 * 1 * 1.8618 = 77.575 -> 77
    expect(itemScore(item("CHEST", "EPIC", 76))).toBe(77);
  });

  it("doubles two-handed weapons and ignores shirts", () => {
    expect(itemScore(item("MAIN_HAND", "EPIC", 76, "TWOHWEAPON"))).toBe(155);
    expect(itemScore(item("SHIRT", "COMMON", 1))).toBe(0);
  });

  it("weights a hunter's ranged weapon heavily", () => {
    expect(itemScore(item("RANGED", "EPIC", 76), true)).toBeGreaterThan(itemScore(item("RANGED", "EPIC", 76)));
  });

  it("lands a full raid set in the 700-800 range", () => {
    const slots = ["HEAD", "NECK", "SHOULDER", "BACK", "CHEST", "WRIST", "HANDS", "WAIST", "LEGS", "FEET",
      "FINGER_1", "FINGER_2", "TRINKET_1", "TRINKET_2", "OFF_HAND", "RANGED"];
    const items = [...slots.map((s) => item(s, "EPIC", 66)), item("MAIN_HAND", "EPIC", 66)];
    const gs = gearScore(items, "Warrior");
    expect(gs).toBeGreaterThan(700);
    expect(gs).toBeLessThan(800);
    expect(averageItemLevel(items)).toBe(66);
  });
});

describe("mapping", () => {
  it("renames Blizzard's realm types to ours", () => {
    expect(realmType("NORMAL")).toBe("PVE");
    expect(realmType("RP")).toBe("RP_PVE");
    expect(realmType("PVP")).toBe("PVP");
    expect(realmType("RPPVP")).toBe("RP_PVP");
  });

  it("works out roles from specs", () => {
    expect(roleForSpec("Paladin", "Protection")).toBe("TANK");
    expect(roleForSpec("Priest", "Holy")).toBe("HEALER");
    expect(roleForSpec("Druid", "Restoration")).toBe("HEALER");
    expect(roleForSpec("Mage", "Frost")).toBe("DPS");
    expect(roleForSpec("Rogue", undefined)).toBeNull();
  });
});
