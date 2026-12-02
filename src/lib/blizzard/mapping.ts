// Turns Battle.net responses into our own values.

import type { MediaResponse } from "./client";

export type Role = "TANK" | "HEALER" | "DPS";
export type RealmType = "PVE" | "PVP" | "RP_PVE" | "RP_PVP";

// Blizzard calls PvE realms "NORMAL" and RP-PvE realms "RP".
export function realmType(blizzardType: string): RealmType {
  switch (blizzardType.toUpperCase()) {
    case "PVP":
      return "PVP";
    case "RP":
      return "RP_PVE";
    case "RPPVP":
    case "RP_PVP":
      return "RP_PVP";
    default:
      return "PVE";
  }
}

const HEALER_SPECS = new Set(["Holy", "Discipline", "Restoration"]);
const TANK_SPECS = new Set(["Protection", "Guardian"]);

// Feral druids can tank or deal damage, so they count as DPS until we can read talents.
export function roleForSpec(className: string, spec: string | undefined): Role | null {
  if (!spec) return null;
  if (TANK_SPECS.has(spec)) return "TANK";
  if (HEALER_SPECS.has(spec) && className !== "Warrior") return "HEALER";
  return "DPS";
}

export function portraitFromMedia(media: MediaResponse): string | null {
  const assets = media.assets ?? [];
  return (assets.find((a) => a.key === "avatar") ?? assets.find((a) => a.key === "inset"))?.value ?? null;
}

// Character names in API paths are lowercase; realm slugs are already lowercase with dashes.
export const nameSlug = (name: string) => name.toLocaleLowerCase();
export const realmSlug = (realm: string) =>
  realm
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/\s+/g, "-");
