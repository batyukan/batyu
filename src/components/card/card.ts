// What a card shows, and how stored character data becomes card data.

import type { Ruleset } from "../../lib/blizzard/mapping";

export type Faction = "ALLIANCE" | "HORDE";

export type CardData = {
  name: string;
  surname: string | null;
  guild: string | null;
  race: string;
  className: string;
  faction: Faction;
  level: number;
  gearScore: number;
  honorableKills: number;
  ruleset: Ruleset;
  region: string;
  // The small avatar URL stored by the data pipeline (Blizzard's render server).
  portraitUrl: string | null;
  // Party role from the armory (null = unknown, fights as damage).
  role?: "TANK" | "HEALER" | "DPS" | null;
  // Gone from the armory (deleted, renamed or transferred): the card becomes a grey ghost.
  ghost?: boolean;
  // A numbered copy (#1 to #5): shown as a foil card with its number.
  serial?: number;
};

export const RULESET_LABEL: Record<Ruleset, string> = {
  PVE: "PvE",
  PVP: "PvP",
  RP_PVE: "RP-PvE",
  RP_PVP: "RP-PvP",
};

// The game's class colours, used for the character's name. Shaman is lightened
// from #0070DD so it stays readable on the dark name plate.
export const CLASS_COLOR: Record<string, string> = {
  Druid: "#FF7C0A",
  Hunter: "#AAD372",
  Mage: "#3FC7EB",
  Paladin: "#F48CBA",
  Priest: "#FFFFFF",
  Rogue: "#FFF468",
  Shaman: "#2E8FFF",
  Warlock: "#8788EE",
  Warrior: "#C69B6D",
};

// Blizzard's faction emblems, cut out of its 56 x 56 icons (ui_hordeicon,
// ui_allianceicon) so they have transparent backgrounds. Served from public/.
export const FACTION_EMBLEM: Record<Faction, string> = {
  ALLIANCE: "/emblems/alliance.png",
  HORDE: "/emblems/horde.png",
};

export const FACTION_LABEL: Record<Faction, string> = { ALLIANCE: "Alliance", HORDE: "Horde" };

// Blizzard serves a full-body transparent render next to every avatar:
// .../6691111-avatar.jpg -> .../6691111-main-raw.png
export function renderUrl(portraitUrl: string | null): string | null {
  if (!portraitUrl || !/-avatar\.jpg$/.test(portraitUrl)) return null;
  return portraitUrl.replace(/-avatar\.jpg$/, "-main-raw.png");
}

export function initials(card: Pick<CardData, "name" | "surname">): string {
  return (card.name[0] + (card.surname?.[0] ?? "")).toUpperCase();
}

export const formatNumber = (n: number) => n.toLocaleString("en-US");

export function toCardData(c: {
  name: string;
  surname: string | null;
  guild: string | null;
  race: string;
  className: string;
  faction: Faction;
  level: number;
  gearScore: number;
  honorableKills: number;
  ruleset: Ruleset;
  region: string;
  portraitUrl: string | null;
  missingSince?: Date | null;
  role?: "TANK" | "HEALER" | "DPS" | null;
}, serial?: number | null): CardData {
  return {
    name: c.name,
    surname: c.surname,
    guild: c.guild,
    race: c.race,
    className: c.className,
    faction: c.faction,
    level: c.level,
    gearScore: c.gearScore,
    honorableKills: c.honorableKills,
    ruleset: c.ruleset,
    region: c.region,
    portraitUrl: c.portraitUrl,
    role: c.role ?? null,
    ghost: !!c.missingSince,
    ...(serial ? { serial } : {}),
  };
}
