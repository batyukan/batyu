// PvE scoring, shared by the server and the team picker in the browser. Three kinds of content use it:
// leveling zones (10 fights each, native races get a bonus), dungeons (a few bosses, weekly lockout,
// see dungeons.ts) and conquest (see conquest.ts). A 5-card team beats a fight when its team score
// reaches the fight's target. Each card can fight once a day (see pveServer.ts).
// Everything here is plain data and maths.

import { cardScore, type CardStats, type ScaleTops, type Weights } from "../scoring/cardScore";

export const TEAM_SIZE = 5;
export const FIGHTS_PER_ZONE = 10;

// natives: the races at home in the zone; each card of those races counts NATIVE_TIMES.
// Haunted zones give an all-ghost team a bigger set bonus.
export type Zone = { id: string; name: string; min: number; max: number; natives: string[]; haunted?: boolean };

// Classic zones from level 10 up (packs only hold characters at level 10 or above).
export const ZONES: Zone[] = [
  { id: "westfall", name: "Westfall", min: 10, max: 20, natives: ["Human"] },
  { id: "the-barrens", name: "The Barrens", min: 10, max: 25, natives: ["Orc", "Troll", "Tauren"] },
  { id: "loch-modan", name: "Loch Modan", min: 10, max: 20, natives: ["Dwarf", "Gnome"] },
  { id: "silverpine-forest", name: "Silverpine Forest", min: 10, max: 20, natives: ["Undead"], haunted: true },
  { id: "darkshore", name: "Darkshore", min: 10, max: 20, natives: ["Night Elf"] },
  { id: "redridge-mountains", name: "Redridge Mountains", min: 15, max: 25, natives: ["Human"] },
  { id: "stonetalon-mountains", name: "Stonetalon Mountains", min: 15, max: 27, natives: ["Tauren", "Night Elf"] },
  { id: "ashenvale", name: "Ashenvale", min: 18, max: 30, natives: ["Night Elf", "Orc"] },
  { id: "duskwood", name: "Duskwood", min: 18, max: 30, natives: ["Human"], haunted: true },
  { id: "wetlands", name: "Wetlands", min: 20, max: 30, natives: ["Dwarf"] },
  { id: "hillsbrad-foothills", name: "Hillsbrad Foothills", min: 20, max: 30, natives: ["Human", "Undead"] },
  { id: "thousand-needles", name: "Thousand Needles", min: 25, max: 35, natives: ["Tauren"] },
  { id: "alterac-mountains", name: "Alterac Mountains", min: 30, max: 40, natives: ["Human"] },
  { id: "arathi-highlands", name: "Arathi Highlands", min: 30, max: 40, natives: ["Human", "Orc"] },
  { id: "desolace", name: "Desolace", min: 30, max: 40, natives: ["Tauren", "Night Elf"] },
  { id: "stranglethorn-vale", name: "Stranglethorn Vale", min: 30, max: 45, natives: ["Troll"] },
  { id: "dustwallow-marsh", name: "Dustwallow Marsh", min: 35, max: 45, natives: ["Human", "Orc"] },
  { id: "badlands", name: "Badlands", min: 35, max: 45, natives: ["Orc", "Dwarf"] },
  { id: "swamp-of-sorrows", name: "Swamp of Sorrows", min: 35, max: 45, natives: ["Orc", "Troll"] },
  { id: "feralas", name: "Feralas", min: 40, max: 50, natives: ["Night Elf", "Tauren"] },
  { id: "tanaris", name: "Tanaris", min: 40, max: 50, natives: ["Gnome", "Troll"] },
  { id: "the-hinterlands", name: "The Hinterlands", min: 40, max: 50, natives: ["Dwarf", "Troll"] },
  { id: "searing-gorge", name: "Searing Gorge", min: 43, max: 50, natives: ["Dwarf"] },
  { id: "azshara", name: "Azshara", min: 45, max: 55, natives: ["Night Elf"] },
  { id: "felwood", name: "Felwood", min: 48, max: 55, natives: ["Night Elf"], haunted: true },
  { id: "ungoro-crater", name: "Un'Goro Crater", min: 48, max: 55, natives: ["Gnome", "Tauren"] },
  { id: "blasted-lands", name: "Blasted Lands", min: 45, max: 55, natives: ["Human", "Orc"] },
  { id: "burning-steppes", name: "Burning Steppes", min: 50, max: 58, natives: ["Orc", "Dwarf"] },
  { id: "western-plaguelands", name: "Western Plaguelands", min: 51, max: 58, natives: ["Undead", "Human"], haunted: true },
  { id: "eastern-plaguelands", name: "Eastern Plaguelands", min: 53, max: 60, natives: ["Undead"], haunted: true },
  { id: "winterspring", name: "Winterspring", min: 55, max: 60, natives: ["Night Elf"] },
  { id: "silithus", name: "Silithus", min: 55, max: 60, natives: ["Night Elf", "Troll"] },
];

export const zoneById = (id: string) => ZONES.find((z) => z.id === id);


// ---- Rewards (in silver) ----

// Each fight pays once, the first time it's won. Clearing a zone (its 10th fight) adds a bonus.
export const fightReward = (zone: Zone) => Math.ceil(zone.max / 4);
export const ZONE_CLEAR_BONUS = 50;

// ---- Bonuses. Tune here. ----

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

// Each card of a race at home in the zone counts this much more.
export const NATIVE_TIMES = 1.5;

// ---- Fights ----

export type Role = "TANK" | "HEALER";

export type Rule =
  | { kind: "none" }
  | { kind: "weight"; stat: keyof Weights; times: number }
  | { kind: "class"; classNames: string[]; times: number };

// A fight anywhere: its target, its bonus rule, the roles it needs, and the races at home there.
export type Fight = {
  number: number;
  name: string;
  target: number;
  rule: Rule;
  needs: Role[];
  natives: string[];
  haunted: boolean;
};

const CLASSES = ["Druid", "Hunter", "Mage", "Paladin", "Priest", "Rogue", "Shaman", "Warlock", "Warrior"];

// A small, stable hash so each zone's fights are the same for everyone, every time.
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Zone fights: 1 has no rules, 10 is the boss (needs a tank and a healer), and the rest get one
// stable random twist: a stat or a class counts double, or a tank or healer is needed.
export function zoneFightSetup(zone: Zone, number: number): { rule: Rule; needs: Role[] } {
  if (number === FIGHTS_PER_ZONE) return { rule: { kind: "none" }, needs: ["TANK", "HEALER"] };
  if (number === 1) return { rule: { kind: "none" }, needs: [] };
  const h = hash(`${zone.id}:${number}`);
  switch (h % 6) {
    case 0:
      return { rule: { kind: "weight", stat: "gear", times: 2 }, needs: [] };
    case 1:
      return { rule: { kind: "weight", stat: "hk", times: 2 }, needs: [] };
    case 2:
      return { rule: { kind: "weight", stat: "level", times: 2 }, needs: [] };
    case 3:
      return { rule: { kind: "class", classNames: [CLASSES[(h >>> 3) % CLASSES.length]], times: 2 }, needs: [] };
    case 4:
      return { rule: { kind: "none" }, needs: [(h >>> 3) % 2 ? "TANK" : "HEALER"] };
    default:
      return { rule: { kind: "none" }, needs: [] };
  }
}

const plural = (c: string) => `${c}s`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function ruleLabel(rule: Rule): string | null {
  switch (rule.kind) {
    case "none":
      return null;
    case "weight":
      return `${{ gear: "Gear", hk: "Honorable kills", level: "Level" }[rule.stat]} counts ${rule.times}×`;
    case "class":
      return `${list(rule.classNames.map(plural))} count ${rule.times}×`;
  }
}

// Everything that changes a fight's score, as short lines for the page: shown before you fight.
export function fightBonuses(fight: Fight): string[] {
  const out: string[] = [];
  const rule = ruleLabel(fight.rule);
  if (rule) out.push(rule);
  if (fight.natives.length) out.push(`Native ${list(fight.natives)} ×${NATIVE_TIMES}`);
  if (fight.needs.length) out.push(`Needs ${list(fight.needs.map((r) => (r === "TANK" ? "a tank" : "a healer")))}`);
  if (fight.haunted) out.push(`Haunted: 5 ghosts ×${SYNERGY.ghostSetHaunted}`);
  return out;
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
  number,
  name: number === FIGHTS_PER_ZONE ? "Boss" : `Fight ${number}`,
  target: targetFor(zone, number),
  ...zoneFightSetup(zone, number),
  natives: zone.natives,
  haunted: !!zone.haunted,
});

// ---- Team score ----

export type TeamCard = CardStats & {
  id: number;
  className: string;
  race: string;
  role: "TANK" | "HEALER" | "DPS" | null;
  faction: "ALLIANCE" | "HORDE";
  ruleset: string;
  region: string;
  ghost?: boolean;
};

export const eligible = (range: { min: number; max: number }, card: Pick<TeamCard, "level">) =>
  card.level >= range.min && card.level <= range.max;

export function cardPoints(card: TeamCard, fight: Pick<Fight, "rule" | "natives">, tops: ScaleTops) {
  const { rule } = fight;
  const weights: Weights = { level: 1, gear: 1, hk: 1 };
  if (rule.kind === "weight") weights[rule.stat] = rule.times;
  const classTimes = rule.kind === "class" && rule.classNames.includes(card.className) ? rule.times : 1;
  const native = fight.natives.includes(card.race) ? NATIVE_TIMES : 1;
  return cardScore(card, tops, weights) * classTimes * native * (card.ghost ? SYNERGY.ghostCard : 1);
}

export type TeamResult = {
  base: number;
  synergies: { label: string; times: number }[];
  missing: string[];
  total: number;
};

export function teamScore(cards: TeamCard[], fight: Fight, tops: ScaleTops): TeamResult {
  const base = cards.reduce((sum, c) => sum + cardPoints(c, fight, tops), 0);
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
        fight.haunted
          ? { label: "Ghost party (haunted)", times: SYNERGY.ghostSetHaunted }
          : { label: "Ghost party", times: SYNERGY.ghostSet },
      );
  }
  if (new Set(cards.map((c) => c.faction)).size > 1) synergies.push({ label: "Mixed factions", times: SYNERGY.mixedFaction });

  for (const role of fight.needs) {
    if (!cards.some((c) => c.role === role)) missing.push(role === "TANK" ? "a tank" : "a healer");
  }
  if (!full) missing.unshift(`${TEAM_SIZE - cards.length} more ${TEAM_SIZE - cards.length === 1 ? "card" : "cards"}`);

  const total = missing.length ? 0 : synergies.reduce((s, x) => s * x.times, base);
  return { base: Math.round(base * 10) / 10, synergies, missing, total: Math.round(total * 10) / 10 };
}
