// Card score: three stats, each worth 0-60 points.
//   Progression: level (capped at 60).
//   Gear: gear score (or item level), scaled so the best tracked character gets 60.
//   Battle readiness: honorable kills, scaled so the world leader gets 60.
// A card scores between about 10 and 180. Weekly weights multiply each stat.

export type GearStat = "gearScore" | "itemLevel";

export interface CardStats {
  level: number;
  itemLevel: number;
  gearScore: number;
  honorableKills: number;
}

export interface ScaleTops {
  // Highest values among tracked characters; each maps to 60 points.
  gearScore: number;
  itemLevel: number;
  honorableKills: number;
}

export interface Weights {
  level: number;
  gear: number;
  hk: number;
}

export const MAX_POINTS = 60;
export const EVEN_WEIGHTS: Weights = { level: 1, gear: 1, hk: 1 };

const scaled = (value: number, top: number) => (top > 0 ? Math.min(value / top, 1) * MAX_POINTS : 0);

export function statPoints(c: CardStats, tops: ScaleTops, gearStat: GearStat = "gearScore") {
  return {
    level: Math.min(Math.max(c.level, 0), MAX_POINTS),
    gear: gearStat === "gearScore" ? scaled(c.gearScore, tops.gearScore) : scaled(c.itemLevel, tops.itemLevel),
    hk: scaled(c.honorableKills, tops.honorableKills),
  };
}

export function cardScore(
  c: CardStats,
  tops: ScaleTops,
  weights: Weights = EVEN_WEIGHTS,
  gearStat: GearStat = "gearScore",
): number {
  const p = statPoints(c, tops, gearStat);
  const score = p.level * weights.level + p.gear * weights.gear + p.hk * weights.hk;
  return Math.round(score * 10) / 10;
}
