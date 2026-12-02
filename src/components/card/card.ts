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

// Blizzard's own faction emblems from its icon server (56 x 56 JPEGs),
// hotlinked like the portraits.
export const FACTION_ICON: Record<Faction, string> = {
  ALLIANCE: "https://render.worldofwarcraft.com/us/icons/56/ui_allianceicon.jpg",
  HORDE: "https://render.worldofwarcraft.com/us/icons/56/ui_hordeicon.jpg",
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
}): CardData {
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
  };
}
