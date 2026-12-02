// Fetches a character from the armory and stores it, with today's snapshot.
// Keeps API calls low: gear and PvP are skipped when the character hasn't
// logged in since our last fetch, and portraits refresh weekly.

import type { Character, PrismaClient } from "@prisma/client";
import {
  getEquipmentWithLevels,
  getMedia,
  getProfile,
  getPvpSummary,
  getSpecializations,
  NotFoundError,
  type Region,
} from "./blizzard/client";
import { activeSpec, portraitFromMedia, roleForSpec, rulesetType } from "./blizzard/mapping";
import { averageItemLevel, gearScore } from "./scoring/gearScore";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export const today = () => new Date(new Date().toISOString().slice(0, 10));

export type SyncResult = "updated" | "unchanged" | "missing";

export async function syncCharacter(
  db: PrismaClient,
  region: Region,
  slug: string,
  { force = false } = {},
): Promise<{ result: SyncResult; character?: Character }> {
  const existing = await db.character.findUnique({ where: { region_slug: { region, slug } } });

  let profile;
  try {
    profile = await getProfile(region, slug);
  } catch (e) {
    if (e instanceof NotFoundError && existing) {
      await db.character.update({
        where: { id: existing.id },
        data: { missingSince: existing.missingSince ?? new Date() },
      });
      return { result: "missing" };
    }
    throw e;
  }

  const lastLoginAt = profile.last_login_timestamp ? new Date(profile.last_login_timestamp) : null;
  const playedSinceFetch =
    !existing?.gearFetchedAt || !lastLoginAt || lastLoginAt > existing.gearFetchedAt;
  const needsGear = force || playedSinceFetch;
  const needsMedia =
    force || !existing?.mediaFetchedAt || Date.now() - existing.mediaFetchedAt.getTime() > WEEK_MS;

  // Specs change with talents, so they're fetched along with gear.
  const [equipment, pvp, media, specs] = await Promise.all([
    needsGear ? getEquipmentWithLevels(region, slug) : null,
    needsGear ? getPvpSummary(region, slug).catch(() => ({ honorable_kills: 0 })) : null,
    needsMedia ? getMedia(region, slug).catch(() => null) : null,
    needsGear ? getSpecializations(region, slug).catch(() => null) : null,
  ]);

  const className = profile.character_class.name;
  const spec = specs ? (activeSpec(specs) ?? null) : (existing?.spec ?? null);
  const items = equipment?.equipped_items ?? [];
  const now = new Date();

  const data = {
    blizzardId: profile.id,
    name: profile.name,
    surname: profile.surname ?? null,
    ruleset: rulesetType(profile.ruleset?.name),
    guild: profile.guild?.name ?? null,
    guildSlug: profile.guild?.slug ?? null,
    faction: profile.faction.type,
    race: profile.race.name,
    className,
    spec,
    role: roleForSpec(className, spec ?? undefined),
    level: profile.level,
    lastLoginAt,
    missingSince: null,
    ...(equipment && {
      itemLevel: averageItemLevel(items),
      gearScore: gearScore(items, className),
      gearFetchedAt: now,
    }),
    ...(pvp && { honorableKills: pvp.honorable_kills ?? 0 }),
    ...(media && { portraitUrl: portraitFromMedia(media), mediaFetchedAt: now }),
  };

  const character = existing
    ? await db.character.update({ where: { id: existing.id }, data })
    : await db.character.create({
        data: {
          region,
          slug,
          itemLevel: 0,
          gearScore: 0,
          honorableKills: 0,
          ...data,
        },
      });

  // A snapshot every day, even when nothing changed, keeps gain queries simple.
  const day = today();
  const snap = {
    level: character.level,
    itemLevel: character.itemLevel,
    gearScore: character.gearScore,
    honorableKills: character.honorableKills,
  };
  await db.characterSnapshot.upsert({
    where: { characterId_day: { characterId: character.id, day } },
    create: { characterId: character.id, day, ...snap },
    update: snap,
  });

  return { result: needsGear ? "updated" : "unchanged", character };
}
