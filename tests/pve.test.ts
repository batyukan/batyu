import { describe, expect, it } from "vitest";
import { CAPITALS, formatHold, holdSeconds } from "../src/lib/game/conquest";
import { bossFight, DUNGEONS } from "../src/lib/game/dungeons";
import { type Fight, fightBonuses, fightFor, FIGHTS_PER_ZONE, type TeamCard, teamScore, zoneById, ZONES } from "../src/lib/game/pve";
import { weekStart } from "../src/lib/game/rules";

const tops = { gearScore: 800, itemLevel: 80, honorableKills: 32000 };
const card = (id: number, extra: Partial<TeamCard> = {}): TeamCard => ({
  id,
  level: 20,
  itemLevel: 0,
  gearScore: 0,
  honorableKills: 0,
  className: ["Warrior", "Priest", "Mage", "Rogue", "Hunter"][id % 5],
  race: "Orc",
  role: id === 0 ? "TANK" : id === 1 ? "HEALER" : "DPS",
  faction: "HORDE",
  ruleset: "PVP",
  region: "eu",
  ...extra,
});
const plain = (extra: Partial<Fight> = {}): Fight => ({
  number: 1,
  name: "Fight 1",
  target: 1,
  rule: { kind: "none" },
  needs: [],
  natives: [],
  haunted: false,
  ...extra,
});

describe("PvE", () => {
  const westfall = zoneById("westfall")!;

  it("has unique zone ids, native races everywhere, and targets that climb to the boss", () => {
    expect(new Set(ZONES.map((z) => z.id)).size).toBe(ZONES.length);
    for (const z of ZONES) {
      expect(z.natives.length).toBeGreaterThan(0);
      const targets = Array.from({ length: FIGHTS_PER_ZONE }, (_, i) => fightFor(z, i + 1).target);
      expect([...targets].sort((a, b) => a - b)).toEqual(targets);
    }
    expect(fightFor(westfall, FIGHTS_PER_ZONE).needs).toEqual(["TANK", "HEALER"]);
  });

  it("multiplies the stacking synergies", () => {
    const r = teamScore([0, 1, 2, 3, 4].map((i) => card(i)), plain(), tops);
    expect(r.base).toBe(100);
    expect(r.synergies.map((s) => s.label)).toEqual(["3 DPS, 1 tank, 1 healer", "Same ruleset", "Same region", "5 different classes"]);
    expect(r.total).toBeCloseTo(100 * 1.25 ** 4, 0);
  });

  it("gives native races ×1.5 and lists every bonus", () => {
    const team = [0, 1, 2, 3, 4].map((i) => card(i, { race: i < 2 ? "Human" : "Orc" }));
    const f = plain({ natives: ["Human"], rule: { kind: "class", classNames: ["Mage"], times: 2 } });
    // Two Humans at 20 × 1.5, one Mage at 20 × 2, two others at 20.
    expect(teamScore(team, f, tops).base).toBe(30 + 30 + 40 + 20 + 20);
    expect(fightBonuses(f)).toEqual(["Mages count 2×", "Native Human ×1.5"]);
  });

  it("halves mixed-faction teams and blocks a boss without a healer", () => {
    const team = [0, 2, 3, 4, 5].map((i) => card(i, i === 5 ? { faction: "ALLIANCE" } : {}));
    const r = teamScore(team, fightFor(westfall, FIGHTS_PER_ZONE), tops);
    expect(r.synergies.some((s) => s.label === "Mixed factions")).toBe(true);
    expect(r.missing).toEqual(["a healer"]);
    expect(r.total).toBe(0);
  });

  it("weakens each ghost but rewards a full ghost team, more in haunted places", () => {
    const oneGhost = teamScore([0, 1, 2, 3, 4].map((i) => card(i, { ghost: i === 0 })), plain(), tops);
    expect(oneGhost.base).toBe(97);
    const ghosts = [0, 1, 2, 3, 4].map((i) => card(i, { ghost: true }));
    expect(teamScore(ghosts, plain(), tops).synergies.at(-1)).toEqual({ label: "Ghost party", times: 1.5 });
    expect(teamScore(ghosts, plain({ haunted: true }), tops).synergies.at(-1)).toEqual({ label: "Ghost party (haunted)", times: 2 });
  });
});

describe("dungeons", () => {
  it("have unique ids, bosses that need a tank and healer, and climbing targets", () => {
    expect(new Set(DUNGEONS.map((d) => d.id)).size).toBe(DUNGEONS.length);
    for (const d of DUNGEONS) {
      const fights = d.bosses.map((_, i) => bossFight(d, i + 1));
      expect(fights.every((f) => f.needs.length === 2)).toBe(true);
      const targets = fights.map((f) => f.target);
      expect([...targets].sort((a, b) => a - b)).toEqual(targets);
    }
  });

  it("reset on Monday 00:00 UTC", () => {
    expect(weekStart(new Date("2026-12-03T16:00:00Z")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(weekStart(new Date("2026-12-06T23:59:00Z")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(weekStart(new Date("2026-12-07T00:00:00Z")).toISOString()).toBe("2026-12-07T00:00:00.000Z");
  });
});

describe("conquest", () => {
  it("holds a city one second per 100 points of difference", () => {
    expect(holdSeconds(62000, 20000)).toBe(420);
    expect(formatHold(420)).toBe("7 minutes");
    expect(holdSeconds(19000, 20000)).toBe(0);
    expect(new Set(CAPITALS.map((c) => c.faction)).size).toBe(2);
  });
});
