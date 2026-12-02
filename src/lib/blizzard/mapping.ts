// Turns Battle.net responses into our own values.

import type { MediaResponse, SpecializationsResponse } from "./client";

export type Role = "TANK" | "HEALER" | "DPS";
export type Ruleset = "PVE" | "PVP" | "RP_PVE" | "RP_PVP";

// WoW Forever's rulesets by name: "PvP", "Normal", "Roleplay", "Roleplay PvP".
export function rulesetType(name: string | undefined): Ruleset {
  const n = (name ?? "").toLowerCase();
  const rp = n.includes("roleplay") || n === "rp";
  const pvp = n.includes("pvp");
  if (rp) return pvp ? "RP_PVP" : "RP_PVE";
  return pvp ? "PVP" : "PVE";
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

// The active spec is the one with the most talent points in the active group.
export function activeSpec(specs: SpecializationsResponse): string | undefined {
  const groups = specs.specialization_groups ?? [];
  const group = groups.find((g) => g.is_active) ?? groups[0];
  const best = [...(group?.specializations ?? [])].sort((a, b) => (b.spent_points ?? 0) - (a.spent_points ?? 0))[0];
  return best && (best.spent_points ?? 0) > 0 ? best.specialization_name : undefined;
}

// API slug for a character: first name and surname, lowercase, joined by a dash.
// "Tommy Diamondhorn" -> "tommy-diamondhorn".
export const characterSlug = (fullName: string) =>
  fullName
    .trim()
    .toLocaleLowerCase()
    .replace(/'/g, "")
    .replace(/[\s-]+/g, "-");

export const fullName = (p: { name: string; surname?: string }) => (p.surname ? `${p.name} ${p.surname}` : p.name);
