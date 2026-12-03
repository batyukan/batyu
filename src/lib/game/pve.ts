// PvE: every zone of the map is a set of 10 fights. A 5-card team beats a fight when its team score
// reaches the fight's target. Zones only accept characters inside their level range, so early zones
// need low-level cards. Wins pay a little silver, once per fight, so the content is finite.
// Everything here is plain data and maths, shared by the server and the team picker in the browser.

import { cardScore, type CardStats, type ScaleTops, type Weights } from "../scoring/cardScore";

export const TEAM_SIZE = 5;
export const FIGHTS_PER_ZONE = 10;

// Haunted zones give an all-ghost team a bigger set bonus.
export type Zone = { id: string; name: string; min: number; max: number; haunted?: boolean };

// Classic zones from level 10 up (packs only hold characters at level 10 or above).
export const ZONES: Zone[] = [
  { id: "westfall", name: "Westfall", min: 10, max: 20 },
  { id: "the-barrens", name: "The Barrens", min: 10, max: 25 },
  { id: "loch-modan", name: "Loch Modan", min: 10, max: 20 },
  { id: "silverpine-forest", name: "Silverpine Forest", min: 10, max: 20, haunted: true },
  { id: "darkshore", name: "Darkshore", min: 10, max: 20 },
  { id: "redridge-mountains", name: "Redridge Mountains", min: 15, max: 25 },
  { id: "stonetalon-mountains", name: "Stonetalon Mountains", min: 15, max: 27 },
  { id: "ashenvale", name: "Ashenvale", min: 18, max: 30 },
  { id: "duskwood", name: "Duskwood", min: 18, max: 30, haunted: true },
  { id: "wetlands", name: "Wetlands", min: 20, max: 30 },
  { id: "hillsbrad-foothills", name: "Hillsbrad Foothills", min: 20, max: 30 },
  { id: "thousand-needles", name: "Thousand Needles", min: 25, max: 35 },
  { id: "alterac-mountains", name: "Alterac Mountains", min: 30, max: 40 },
  { id: "arathi-highlands", name: "Arathi Highlands", min: 30, max: 40 },
  { id: "desolace", name: "Desolace", min: 30, max: 40 },
  { id: "stranglethorn-vale", name: "Stranglethorn Vale", min: 30, max: 45 },
  { id: "dustwallow-marsh", name: "Dustwallow Marsh", min: 35, max: 45 },
  { id: "badlands", name: "Badlands", min: 35, max: 45 },
  { id: "swamp-of-sorrows", name: "Swamp of Sorrows", min: 35, max: 45 },
  { id: "feralas", name: "Feralas", min: 40, max: 50 },
  { id: "tanaris", name: "Tanaris", min: 40, max: 50 },
  { id: "the-hinterlands", name: "The Hinterlands", min: 40, max: 50 },
  { id: "searing-gorge", name: "Searing Gorge", min: 43, max: 50 },
  { id: "azshara", name: "Azshara", min: 45, max: 55 },
  { id: "felwood", name: "Felwood", min: 48, max: 55, haunted: true },
  { id: "ungoro-crater", name: "Un'Goro Crater", min: 48, max: 55 },
  { id: "blasted-lands", name: "Blasted Lands", min: 45, max: 55 },
  { id: "burning-steppes", name: "Burning Steppes", min: 50, max: 58 },
  { id: "western-plaguelands", name: "Western Plaguelands", min: 51, max: 58, haunted: true },
  { id: "eastern-plaguelands", name: "Eastern Plaguelands", min: 53, max: 60, haunted: true },
  { id: "winterspring", name: "Winterspring", min: 55, max: 60 },
  { id: "silithus", name: "Silithus", min: 55, max: 60 },
];

export const zoneById = (id: string) => ZONES.find((z) => z.id === id);

// ---- Rewards (in silver) ----

// Each fight pays once, the first time it's won. Clearing a zone (its 10th fight) adds a bonus.
export const fightReward = (zone: Zone) => Math.ceil(zone.max / 4);
export const ZONE_CLEAR_BONUS = 50;

// ---- Synergies, from the plan. Tune here. ----

export const SYNERGY = {
  // 3 DPS, 1 tank, 1 healer, from each character's active spec.
  classicGroup: 1.25,
  sameRuleset: 1.25,
  sameRegion: 1.25,
  allDifferentClasses: 1.25,
  // A team mixing Alliance and Horde.
  mixedFaction: 0.5,
  // Ghosts (characters gone from the armory) each count a bit less...
  ghostCard: 0.85,
  // ...but a team of 5 ghosts gets a set bonus, bigger in haunted zones.
  ghostSet: 1.5,
  ghostSetHaunted: 2,
};

// ---- Fight rules ----

export type Rule =
  | { kind: "none" }
  | { kind: "weight"; stat: keyof Weights; times: number }
  | { kind: "class"; className: string; times: number }
  | { kind: "needs"; role: "TANK" | "HEALER" }
  | { kind: "boss" };

export type Fight = { zone: Zone; number: number; target: number; rule: Rule };

const CLASSES = ["Druid", "Hunter", "Mage", "Paladin", "Priest", "Rogue", "Shaman", "Warlock", "Warrior"];

// A small, stable hash so each zone's fights are the same for everyone, every time.
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function ruleFor(zone: Zone, number: number): Rule {
  if (number === FIGHTS_PER_ZONE) return { kind: "boss" };
  if (number === 1) return { kind: "none" };
  const h = hash(`${zone.id}:${number}`);
  switch (h % 6) {
    case 0:
      return { kind: "weight", stat: "gear", times: 2 };
    case 1:
      return { kind: "weight", stat: "hk", times: 2 };
    case 2:
      return { kind: "weight", stat: "level", times: 2 };
    case 3:
      return { kind: "class", className: CLASSES[(h >>> 3) % CLASSES.length], times: 2 };
    case 4:
      return { kind: "needs", role: (h >>> 3) % 2 ? "TANK" : "HEALER" };
    default:
      return { kind: "none" };
  }
}

export function ruleLabel(rule: Rule): string {
  switch (rule.kind) {
    case "none":
      return "No special rules";
    case "weight":
      return `${{ gear: "Gear", hk: "Honorable kills", level: "Level" }[rule.stat]} count ${rule.times}×`;
    case "class":
      return `${rule.className}s count ${rule.times}×`;
    case "needs":
      return `Needs a ${rule.role === "TANK" ? "tank" : "healer"}`;
    case "boss":
      return "Boss: needs a tank and a healer";
  }
}

// Fight 1 asks about what five ordinary cards from the middle of the zone score with no synergies.
// The boss asks for about what five cards at the zone's top level score with two synergies, so later
// fights need the zone's best cards and a well-built team. Targets climb evenly in between.
export function targetFor(zone: Zone, number: number) {
  const mid = (zone.min + zone.max) / 2;
  const first = TEAM_SIZE * mid * 1.05;
  const boss = TEAM_SIZE * zone.max * 2;
  return Math.round(first + ((boss - first) * (number - 1)) / (FIGHTS_PER_ZONE - 1));
}

export const fightFor = (zone: Zone, number: number): Fight => ({
  zone,
  number,
  target: targetFor(zone, number),
  rule: ruleFor(zone, number),
});

// ---- Team score ----

export type TeamCard = CardStats & {
  id: number;
  className: string;
  role: "TANK" | "HEALER" | "DPS" | null;
  faction: "ALLIANCE" | "HORDE";
  ruleset: string;
  region: string;
  ghost?: boolean;
};

export const eligible = (zone: Zone, card: Pick<TeamCard, "level">) => card.level >= zone.min && card.level <= zone.max;

export function cardPoints(card: TeamCard, rule: Rule, tops: ScaleTops) {
  const weights: Weights = { level: 1, gear: 1, hk: 1 };
  if (rule.kind === "weight") weights[rule.stat] = rule.times;
  const classTimes = rule.kind === "class" && rule.className === card.className ? rule.times : 1;
  return cardScore(card, tops, weights) * classTimes * (card.ghost ? SYNERGY.ghostCard : 1);
}

export type TeamResult = {
  base: number;
  synergies: { label: string; times: number }[];
  missing: string[];
  total: number;
};

export function teamScore(cards: TeamCard[], fight: Fight, tops: ScaleTops): TeamResult {
  const base = cards.reduce((sum, c) => sum + cardPoints(c, fight.rule, tops), 0);
  const synergies: TeamResult["synergies"] = [];
  const missing: string[] = [];
  const full = cards.length === TEAM_SIZE;

  if (full) {
    const roles = cards.map((c) => c.role ?? "DPS");
    const count = (r: string) => roles.filter((x) => x === r).length;
    if (count("TANK") === 1 && count("HEALER") === 1 && count("DPS") === 3)
      synergies.push({ label: "3 DPS, 1 tank, 1 healer", times: SYNERGY.classicGroup });
    if (new Set(cards.map((c) => c.ruleset)).size === 1) synergies.push({ label: "Same ruleset", times: SYNERGY.sameRuleset });
    if (new Set(cards.map((c) => c.region)).size === 1) synergies.push({ label: "Same region", times: SYNERGY.sameRegion });
    if (new Set(cards.map((c) => c.className)).size === TEAM_SIZE)
      synergies.push({ label: "5 different classes", times: SYNERGY.allDifferentClasses });
    if (cards.every((c) => c.ghost))
      synergies.push(
        fight.zone.haunted
          ? { label: "Ghost party (haunted zone)", times: SYNERGY.ghostSetHaunted }
          : { label: "Ghost party", times: SYNERGY.ghostSet },
      );
  }
  if (new Set(cards.map((c) => c.faction)).size > 1) synergies.push({ label: "Mixed factions", times: SYNERGY.mixedFaction });

  const needs = fight.rule.kind === "boss" ? (["TANK", "HEALER"] as const) : fight.rule.kind === "needs" ? [fight.rule.role] : [];
  for (const role of needs) {
    if (!cards.some((c) => c.role === role)) missing.push(role === "TANK" ? "a tank" : "a healer");
  }
  if (!full) missing.unshift(`${TEAM_SIZE - cards.length} more ${TEAM_SIZE - cards.length === 1 ? "card" : "cards"}`);

  const total = missing.length ? 0 : synergies.reduce((s, x) => s * x.times, base);
  return { base: Math.round(base * 10) / 10, synergies, missing, total: Math.round(total * 10) / 10 };
}
