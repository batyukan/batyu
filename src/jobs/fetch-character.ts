// Fetch one character from the armory and print what we'd store.
// Without DATABASE_URL it only prints; with it, it also saves the character.
// Usage: npm run fetch-character -- us whitemane tommy

import { getEquipment, getMedia, getProfile, getPvpSummary, getRealm, type Region } from "../lib/blizzard/client";
import { portraitFromMedia, realmSlug, realmType, roleForSpec } from "../lib/blizzard/mapping";
import { averageItemLevel, gearScore } from "../lib/scoring/gearScore";

async function main() {
  const [region, realm, name] = process.argv.slice(2);
  if (!region || !realm || !name) {
    console.error("Usage: npm run fetch-character -- <us|eu|kr|tw> <realm> <name>");
    process.exit(1);
  }
  const r = region as Region;
  const slug = realmSlug(realm);

  if (process.env.DATABASE_URL) {
    const { prisma } = await import("../lib/db");
    const { syncCharacter } = await import("../lib/characters");
    const out = await syncCharacter(prisma, r, slug, name, { force: true });
    console.log(out);
    await prisma.$disconnect();
    return;
  }

  const [realmInfo, profile, equipment, pvp, media] = await Promise.all([
    getRealm(r, slug),
    getProfile(r, slug, name),
    getEquipment(r, slug, name),
    getPvpSummary(r, slug, name).catch(() => ({ honorable_kills: 0 })),
    getMedia(r, slug, name).catch(() => ({ assets: [] })),
  ]);
  const items = equipment.equipped_items ?? [];
  const className = profile.character_class.name;
  console.log({
    name: profile.name,
    region: r,
    realm: realmInfo.name,
    realmType: realmType(realmInfo.type.type),
    faction: profile.faction.type,
    race: profile.race.name,
    class: className,
    spec: profile.active_spec?.name ?? null,
    role: roleForSpec(className, profile.active_spec?.name),
    level: profile.level,
    itemLevel: profile.equipped_item_level ?? averageItemLevel(items),
    gearScore: gearScore(items, className),
    honorableKills: pvp.honorable_kills ?? 0,
    portrait: portraitFromMedia(media),
  });
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
