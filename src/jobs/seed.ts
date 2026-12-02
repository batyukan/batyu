// Fills the pack pool by reading guild rosters and adding their members (level 10+).
// WoW Forever's API has no leaderboards or character lists, but guild rosters work.
//
// Usage:
//   npm run seed                          starter guilds + the guilds of every tracked character
//   npm run seed -- eu:nihilum us:obsidlan  only these guilds (region:guild-slug)
//   npm run seed -- --max 200             stop after adding 200 new characters (default 3000)
//
// Run it again any time: characters already tracked are skipped, and guilds of players
// who have logged in since are picked up.

import { getGuildRoster, NotFoundError, type Region } from "../lib/blizzard/client";
import { characterSlug } from "../lib/blizzard/mapping";
import { syncCharacter } from "../lib/characters";
import { prisma } from "../lib/db";
import { isRegion } from "../lib/auth/battlenet";
import { PACK_MIN_LEVEL } from "../lib/game/rules";

// Guilds of the sample characters from step 2: about 1,750 characters at level 10+.
const STARTER_GUILDS = [
  "eu:nihilum",
  "eu:bad-decisions",
  "eu:veil-of-ruin",
  "eu:select-stealth-partner",
  "us:obsidlan",
  "us:almost-bis",
];

const CONCURRENCY = Number(process.env.SEED_CONCURRENCY ?? 6);

type Guild = { region: Region; slug: string };

function parseArgs(argv: string[]) {
  let max = 3000;
  const guilds: Guild[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--max") max = Number(argv[++i]);
    else {
      const [region, slug] = argv[i].split(":");
      if (!isRegion(region) || !slug) throw new Error(`Expected region:guild-slug, got "${argv[i]}"`);
      guilds.push({ region, slug });
    }
  }
  return { max, guilds };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let guilds = args.guilds;
  if (!guilds.length) {
    const tracked = await prisma.character.findMany({
      where: { guildSlug: { not: null } },
      distinct: ["region", "guildSlug"],
      select: { region: true, guildSlug: true },
    });
    const all = [...STARTER_GUILDS.map((g) => g.split(":")), ...tracked.map((t) => [t.region, t.guildSlug!])];
    guilds = [...new Set(all.map(([r, s]) => `${r}:${s}`))].map((g) => {
      const [region, slug] = g.split(":");
      return { region: region as Region, slug };
    });
  }
  console.log(`Reading ${guilds.length} guild rosters, adding up to ${args.max} new characters`);

  const counts = { added: 0, skipped: 0, failed: 0 };
  // Characters we've started fetching, so parallel workers stop exactly at --max.
  let started = 0;
  for (const guild of guilds) {
    if (started >= args.max) break;
    let members;
    try {
      members = (await getGuildRoster(guild.region, guild.slug)).members ?? [];
    } catch (e) {
      console.error(`Guild ${guild.region}:${guild.slug}:`, e instanceof NotFoundError ? "not found" : (e as Error).message);
      continue;
    }
    const slugs = members
      .filter((m) => m.character.level >= PACK_MIN_LEVEL)
      .map((m) => m.character.slug ?? characterSlug([m.character.name, m.character.surname].filter(Boolean).join(" ")));
    const known = new Set(
      (
        await prisma.character.findMany({
          where: { region: guild.region, slug: { in: slugs } },
          select: { slug: true },
        })
      ).map((c) => c.slug),
    );
    const todo = slugs.filter((s) => !known.has(s));
    counts.skipped += slugs.length - todo.length;

    let next = 0;
    const before = counts.added;
    async function worker() {
      while (next < todo.length && started < args.max) {
        const slug = todo[next++];
        started++;
        try {
          const { character } = await syncCharacter(prisma, guild.region, slug);
          if (character) counts.added++;
        } catch (e) {
          counts.failed++;
          console.error(`Failed ${guild.region}/${slug}:`, (e as Error).message);
        }
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    console.log(`${guild.region}:${guild.slug}: ${counts.added - before} added, ${slugs.length - todo.length} already tracked`);
  }

  const pool = await prisma.character.count({ where: { missingSince: null, level: { gte: PACK_MIN_LEVEL } } });
  console.log("Done", counts, `Pack pool: ${pool} characters`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
