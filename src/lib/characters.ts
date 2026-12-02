// Fetches a character from the armory and stores it, with today's snapshot.
// Keeps API calls low: gear and PvP are skipped when the character hasn't
// logged in since our last fetch, and portraits refresh weekly.

import type { Character, PrismaClient } from "@prisma/client";
import {
  getEquipment,
  getMedia,
  getProfile,
  getPvpSummary,
  getRealm,
  NotFoundError,
  type Region,
} from "./blizzard/client";
import { nameSlug, portraitFromMedia, realmType, roleForSpec } from "./blizzard/mapping";
import { averageItemLevel, gearScore } from "./scoring/gearScore";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export const today = () => new Date(new Date().toISOString().slice(0, 10));

async function ensureRealm(db: PrismaClient, region: Region, slug: string) {
  const existing = await db.realm.findUnique({ where: { region_slug: { region, slug } } });
  if (existing) return existing;
  const realm = await getRealm(region, slug);
  return db.realm.create({
    data: { region, slug: realm.slug, name: realm.name, type: realmType(realm.type.type) },
  });
}

export type SyncResult = "updated" | "unchanged" | "missing";

export async function syncCharacter(
  db: PrismaClient,
  region: Region,
  realmSlug: string,
  name: string,
  { force = false } = {},
): Promise<{ result: SyncResult; character?: Character }> {
  const realm = await ensureRealm(db, region, realmSlug);
  const slug = nameSlug(name);
  const existing = await db.character.findUnique({
    where: { realmId_nameSlug: { realmId: realm.id, nameSlug: slug } },
  });

  let profile;
  try {
    profile = await getProfile(region, realm.slug, slug);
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

  const [equipment, pvp, media] = await Promise.all([
    needsGear ? getEquipment(region, realm.slug, slug) : null,
    needsGear ? getPvpSummary(region, realm.slug, slug).catch(() => ({ honorable_kills: 0 })) : null,
    needsMedia ? getMedia(region, realm.slug, slug).catch(() => null) : null,
  ]);

  const className = profile.character_class.name;
  const spec = profile.active_spec?.name ?? null;
  const items = equipment?.equipped_items ?? [];
  const now = new Date();

  const data = {
    name: profile.name,
    faction: profile.faction.type,
    race: profile.race.name,
    className,
    spec,
    role: roleForSpec(className, spec ?? undefined),
    level: profile.level,
    lastLoginAt,
    missingSince: null,
    ...(equipment && {
      itemLevel: profile.equipped_item_level ?? averageItemLevel(items),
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
          realmId: realm.id,
          nameSlug: slug,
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
