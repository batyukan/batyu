// What a card shows, and how stored character data becomes card data.

import type { Ruleset } from "../../lib/blizzard/mapping";

export type Faction = "ALLIANCE" | "HORDE";

export type CardData = {
  name: string;
  surname: string | null;
  race: string;
  faction: Faction;
  level: number;
  itemLevel: number;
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
  race: string;
  faction: Faction;
  level: number;
  itemLevel: number;
  gearScore: number;
  honorableKills: number;
  ruleset: Ruleset;
  region: string;
  portraitUrl: string | null;
}): CardData {
  return {
    name: c.name,
    surname: c.surname,
    race: c.race,
    faction: c.faction,
    level: c.level,
    itemLevel: c.itemLevel,
    gearScore: c.gearScore,
    honorableKills: c.honorableKills,
    ruleset: c.ruleset,
    region: c.region,
    portraitUrl: c.portraitUrl,
  };
}
