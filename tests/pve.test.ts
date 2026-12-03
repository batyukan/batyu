import { describe, expect, it } from "vitest";
import { fightFor, FIGHTS_PER_ZONE, ruleFor, type TeamCard, teamScore, zoneById, ZONES } from "../src/lib/game/pve";

const tops = { gearScore: 800, itemLevel: 80, honorableKills: 32000 };
const card = (id: number, extra: Partial<TeamCard> = {}): TeamCard => ({
  id,
  level: 20,
  itemLevel: 0,
  gearScore: 0,
  honorableKills: 0,
  className: ["Warrior", "Priest", "Mage", "Rogue", "Hunter"][id % 5],
  role: id === 0 ? "TANK" : id === 1 ? "HEALER" : "DPS",
  faction: "HORDE",
  ruleset: "PVP",
  region: "eu",
  ...extra,
});

describe("PvE", () => {
  const westfall = zoneById("westfall")!;

  it("has unique zone ids and targets that climb to the boss", () => {
    expect(new Set(ZONES.map((z) => z.id)).size).toBe(ZONES.length);
    for (const z of ZONES) {
      const targets = Array.from({ length: FIGHTS_PER_ZONE }, (_, i) => fightFor(z, i + 1).target);
      expect([...targets].sort((a, b) => a - b)).toEqual(targets);
    }
    expect(ruleFor(westfall, FIGHTS_PER_ZONE).kind).toBe("boss");
  });

  it("multiplies the stacking synergies", () => {
    const team = [0, 1, 2, 3, 4].map((i) => card(i));
    const r = teamScore(team, { zone: westfall, number: 1, target: 1, rule: { kind: "none" } }, tops);
    expect(r.base).toBe(100);
    expect(r.synergies.map((s) => s.label)).toEqual([
      "3 DPS, 1 tank, 1 healer",
      "Same ruleset",
      "Same region",
      "5 different classes",
    ]);
    expect(r.total).toBeCloseTo(100 * 1.25 ** 4, 0);
  });

  it("halves mixed-faction teams and blocks a boss without a healer", () => {
    const team = [0, 2, 3, 4, 5].map((i) => card(i, i === 5 ? { faction: "ALLIANCE" } : {}));
    const boss = fightFor(westfall, FIGHTS_PER_ZONE);
    const r = teamScore(team, boss, tops);
    expect(r.synergies.some((s) => s.label === "Mixed factions")).toBe(true);
    expect(r.missing).toEqual(["a healer"]);
    expect(r.total).toBe(0);
  });

  it("weakens each ghost but rewards a full ghost team, more in haunted zones", () => {
    const rule = { kind: "none" } as const;
    const living = teamScore([0, 1, 2, 3, 4].map((i) => card(i)), { zone: westfall, number: 1, target: 1, rule }, tops);
    const oneGhost = teamScore(
      [0, 1, 2, 3, 4].map((i) => card(i, { ghost: i === 0 })),
      { zone: westfall, number: 1, target: 1, rule },
      tops,
    );
    expect(oneGhost.base).toBe(97);
    expect(oneGhost.synergies.some((s) => s.label.startsWith("Ghost party"))).toBe(false);

    const ghosts = [0, 1, 2, 3, 4].map((i) => card(i, { ghost: true }));
    const plain = teamScore(ghosts, { zone: westfall, number: 1, target: 1, rule }, tops);
    expect(plain.base).toBe(85);
    expect(plain.synergies.at(-1)).toEqual({ label: "Ghost party", times: 1.5 });
    expect(plain.total).toBeGreaterThan(living.total);

    const haunted = teamScore(ghosts, { zone: zoneById("duskwood")!, number: 1, target: 1, rule }, tops);
    expect(haunted.synergies.at(-1)).toEqual({ label: "Ghost party (haunted zone)", times: 2 });
  });
});
