// Dungeons: a few bosses in a row, each fought by a 5-card team in the dungeon's level range that
// always needs a tank and a healer. Every boss has its own bonus. Progress resets every Monday (a weekly
// lockout), and each boss pays silver every week; the last boss also drops a random card.

import { type Fight, type Rule, TEAM_SIZE } from "./pve";

export type Boss = { name: string; rule: Rule };
export type Dungeon = { id: string; name: string; min: number; max: number; natives: string[]; haunted?: boolean; bosses: Boss[] };

const cls = (classNames: string[], times = 1.5): Rule => ({ kind: "class", classNames, times });
const stat = (s: "gear" | "hk" | "level", times = 1.5): Rule => ({ kind: "weight", stat: s, times });
const none: Rule = { kind: "none" };

export const DUNGEONS: Dungeon[] = [
  { id: "ragefire-chasm", name: "Ragefire Chasm", min: 13, max: 18, natives: ["Orc", "Troll"], bosses: [
    { name: "Taragaman the Hungerer", rule: cls(["Warrior", "Shaman"]) },
    { name: "Bazzalan", rule: cls(["Priest", "Mage"]) },
  ] },
  { id: "wailing-caverns", name: "Wailing Caverns", min: 17, max: 24, natives: ["Tauren", "Night Elf"], bosses: [
    { name: "Lady Anacondra", rule: cls(["Druid", "Hunter"]) },
    { name: "Lord Pythas", rule: none },
    { name: "Mutanus the Devourer", rule: stat("level") },
  ] },
  { id: "deadmines", name: "The Deadmines", min: 17, max: 26, natives: ["Human"], bosses: [
    { name: "Rhahk'Zor", rule: cls(["Warrior", "Rogue"]) },
    { name: "Sneed", rule: stat("gear") },
    { name: "Edwin VanCleef", rule: cls(["Rogue", "Hunter"]) },
  ] },
  { id: "shadowfang-keep", name: "Shadowfang Keep", min: 22, max: 30, natives: ["Undead"], haunted: true, bosses: [
    { name: "Baron Silverlaine", rule: cls(["Priest", "Paladin"]) },
    { name: "Commander Springvale", rule: stat("hk") },
    { name: "Archmage Arugal", rule: cls(["Mage", "Warlock"]) },
  ] },
  { id: "blackfathom-deeps", name: "Blackfathom Deeps", min: 24, max: 32, natives: ["Night Elf"], bosses: [
    { name: "Ghamoo-ra", rule: none },
    { name: "Twilight Lord Kelris", rule: cls(["Priest", "Druid"]) },
    { name: "Aku'mai", rule: stat("gear") },
  ] },
  { id: "stockade", name: "The Stockade", min: 24, max: 32, natives: ["Human"], bosses: [
    { name: "Kam Deepfury", rule: cls(["Paladin", "Warrior"]) },
    { name: "Bazil Thredd", rule: stat("hk") },
  ] },
  { id: "gnomeregan", name: "Gnomeregan", min: 29, max: 38, natives: ["Gnome", "Dwarf"], bosses: [
    { name: "Viscous Fallout", rule: cls(["Mage", "Warlock"]) },
    { name: "Electrocutioner 6000", rule: stat("gear") },
    { name: "Mekgineer Thermaplugg", rule: cls(["Rogue", "Hunter"]) },
  ] },
  { id: "razorfen-kraul", name: "Razorfen Kraul", min: 29, max: 38, natives: ["Tauren"], bosses: [
    { name: "Agathelos the Raging", rule: cls(["Warrior", "Druid"]) },
    { name: "Charlga Razorflank", rule: cls(["Priest", "Shaman"]) },
  ] },
  { id: "scarlet-monastery", name: "Scarlet Monastery", min: 34, max: 45, natives: ["Undead"], bosses: [
    { name: "Bloodmage Thalnos", rule: cls(["Mage", "Warlock"]) },
    { name: "Arcanist Doan", rule: stat("level") },
    { name: "Herod", rule: cls(["Warrior", "Rogue"]) },
    { name: "High Inquisitor Whitemane", rule: cls(["Priest", "Paladin"]) },
  ] },
  { id: "razorfen-downs", name: "Razorfen Downs", min: 37, max: 46, natives: ["Tauren"], haunted: true, bosses: [
    { name: "Mordresh Fire Eye", rule: cls(["Priest", "Paladin"]) },
    { name: "Amnennar the Coldbringer", rule: cls(["Mage", "Shaman"]) },
  ] },
  { id: "uldaman", name: "Uldaman", min: 41, max: 51, natives: ["Dwarf"], bosses: [
    { name: "Revelosh", rule: none },
    { name: "Ironaya", rule: stat("gear") },
    { name: "Archaedas", rule: cls(["Warrior", "Paladin"]) },
  ] },
  { id: "zulfarrak", name: "Zul'Farrak", min: 44, max: 54, natives: ["Troll"], bosses: [
    { name: "Antu'sul", rule: cls(["Hunter", "Shaman"]) },
    { name: "Witch Doctor Zum'rah", rule: cls(["Priest", "Paladin"]) },
    { name: "Chief Ukorz Sandscalp", rule: stat("hk") },
  ] },
  { id: "maraudon", name: "Maraudon", min: 46, max: 55, natives: ["Tauren", "Night Elf"], bosses: [
    { name: "Noxxion", rule: cls(["Druid", "Shaman"]) },
    { name: "Landslide", rule: stat("gear") },
    { name: "Princess Theradras", rule: cls(["Mage", "Hunter"]) },
  ] },
  { id: "sunken-temple", name: "Sunken Temple", min: 50, max: 56, natives: ["Troll"], bosses: [
    { name: "Jammal'an the Prophet", rule: cls(["Priest", "Shaman"]) },
    { name: "Shade of Eranikus", rule: cls(["Druid", "Warlock"]) },
  ] },
  { id: "blackrock-depths", name: "Blackrock Depths", min: 52, max: 60, natives: ["Dwarf"], bosses: [
    { name: "Lord Roccor", rule: cls(["Shaman", "Mage"]) },
    { name: "General Angerforge", rule: stat("hk") },
    { name: "Golem Lord Argelmach", rule: stat("gear") },
    { name: "Emperor Dagran Thaurissan", rule: cls(["Warrior", "Rogue"]) },
  ] },
  { id: "lower-blackrock-spire", name: "Lower Blackrock Spire", min: 55, max: 60, natives: ["Orc"], bosses: [
    { name: "Highlord Omokk", rule: cls(["Warrior", "Paladin"]) },
    { name: "War Master Voone", rule: stat("hk") },
    { name: "Overlord Wyrmthalak", rule: cls(["Mage", "Hunter"]) },
  ] },
  { id: "dire-maul", name: "Dire Maul", min: 55, max: 60, natives: ["Night Elf"], bosses: [
    { name: "Alzzin the Wildshaper", rule: cls(["Druid", "Hunter"]) },
    { name: "Immol'thar", rule: cls(["Warlock", "Mage"]) },
    { name: "King Gordok", rule: cls(["Warrior", "Rogue"]) },
  ] },
  { id: "scholomance", name: "Scholomance", min: 58, max: 60, natives: ["Undead"], haunted: true, bosses: [
    { name: "Rattlegore", rule: cls(["Warrior", "Paladin"]) },
    { name: "Ras Frostwhisper", rule: cls(["Mage", "Shaman"]) },
    { name: "Darkmaster Gandling", rule: cls(["Priest", "Paladin"]) },
  ] },
  { id: "stratholme", name: "Stratholme", min: 58, max: 60, natives: ["Human", "Undead"], haunted: true, bosses: [
    { name: "The Unforgiven", rule: cls(["Priest", "Paladin"]) },
    { name: "Balnazzar", rule: stat("gear") },
    { name: "Baron Rivendare", rule: cls(["Warrior", "Rogue", "Paladin"]) },
  ] },
];

export const dungeonById = (id: string) => DUNGEONS.find((d) => d.id === id);

// Bosses climb from about a leveling zone's boss (5 cards at the top level with two synergies)
// to half again as much, so the last boss needs the dungeon's best cards and a strong team.
export function bossTarget(d: Dungeon, number: number) {
  const n = d.bosses.length;
  const start = TEAM_SIZE * d.max * 2;
  const end = TEAM_SIZE * d.max * 3;
  return Math.round(n === 1 ? end : start + ((end - start) * (number - 1)) / (n - 1));
}

export const bossFight = (d: Dungeon, number: number): Fight => ({
  number,
  name: d.bosses[number - 1].name,
  target: bossTarget(d, number),
  rule: d.bosses[number - 1].rule,
  needs: ["TANK", "HEALER"],
  natives: d.natives,
  haunted: !!d.haunted,
});

// Silver for each boss, every week. The last boss also drops a random card.
export const bossReward = (d: Dungeon) => Math.ceil(d.max / 2);
