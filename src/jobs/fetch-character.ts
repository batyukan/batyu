// Fetch one character from the armory and print what we'd store.
// Without DATABASE_URL it only prints; with it, it also saves the character.
// Usage: npm run fetch-character -- us "Tommy Diamondhorn"   (or: us tommy-diamondhorn)

import {
  getEquipmentWithLevels,
  getMedia,
  getProfile,
  getPvpSummary,
  getSpecializations,
  type Region,
} from "../lib/blizzard/client";
import { activeSpec, characterSlug, fullName, portraitFromMedia, roleForSpec, rulesetType } from "../lib/blizzard/mapping";
import { averageItemLevel, gearScore } from "../lib/scoring/gearScore";

async function main() {
  const [region, ...nameParts] = process.argv.slice(2);
  if (!region || !nameParts.length) {
    console.error('Usage: npm run fetch-character -- <us|eu|kr|tw> "<First> <Surname>"');
    process.exit(1);
  }
  const r = region as Region;
  const slug = characterSlug(nameParts.join(" "));

  if (process.env.DATABASE_URL) {
    const { prisma } = await import("../lib/db");
    const { syncCharacter } = await import("../lib/characters");
    const out = await syncCharacter(prisma, r, slug, { force: true });
    console.log(out);
    await prisma.$disconnect();
    return;
  }

  const [profile, equipment, pvp, media, specs] = await Promise.all([
    getProfile(r, slug),
    getEquipmentWithLevels(r, slug),
    getPvpSummary(r, slug).catch(() => ({ honorable_kills: 0, pvp_rank: undefined })),
    getMedia(r, slug).catch(() => ({ assets: [] })),
    getSpecializations(r, slug).catch(() => ({})),
  ]);
  const items = equipment.equipped_items ?? [];
  const className = profile.character_class.name;
  const spec = activeSpec(specs);
  console.log({
    name: fullName(profile),
    slug,
    region: r,
    ruleset: rulesetType(profile.ruleset?.name),
    guild: profile.guild?.name ?? null,
    faction: profile.faction.type,
    race: profile.race.name,
    class: className,
    spec: spec ?? null,
    role: roleForSpec(className, spec),
    level: profile.level,
    itemLevel: averageItemLevel(items),
    gearScore: gearScore(items, className),
    honorableKills: pvp.honorable_kills ?? 0,
    pvpRank: pvp.pvp_rank ?? null,
    portrait: portraitFromMedia(media),
  });
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
