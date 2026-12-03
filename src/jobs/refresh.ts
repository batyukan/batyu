// Daily refresh: updates every tracked character, then recalculates the
// top values that card scores are scaled against.
// Run with: npm run refresh

import { resolveBattles } from "../lib/game/conquest";
import { settleEnded } from "../lib/game/market";
import { prisma } from "../lib/db";
import { syncCharacter } from "../lib/characters";
import type { Region } from "../lib/blizzard/client";

// Stays well under Blizzard's limit of 100 requests a second.
const CONCURRENCY = Number(process.env.REFRESH_CONCURRENCY ?? 8);
// Characters below level 10 aren't tracked.
const MIN_LEVEL = 10;

async function main() {
  const characters = await prisma.character.findMany({
    where: { level: { gte: MIN_LEVEL } },
    select: { id: true, region: true, slug: true },
    orderBy: { updatedAt: "asc" },
  });

  const counts = { updated: 0, unchanged: 0, missing: 0, failed: 0 };
  let next = 0;
  async function worker() {
    while (next < characters.length) {
      const c = characters[next++];
      try {
        const { result } = await syncCharacter(prisma, c.region as Region, c.slug);
        counts[result]++;
      } catch (e) {
        counts.failed++;
        console.error(`Failed ${c.region}/${c.slug}:`, (e as Error).message);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const top = await prisma.character.aggregate({
    where: { missingSince: null },
    _max: { gearScore: true, itemLevel: true, honorableKills: true },
  });
  for (const [key, value] of Object.entries(top._max)) {
    if (value == null) continue;
    await prisma.setting.upsert({
      where: { key: `top.${key}` },
      create: { key: `top.${key}`, value: String(value) },
      update: { value: String(value) },
    });
  }

  // Shown in the site footer as "Card data updated".
  const finished = new Date().toISOString();
  await prisma.setting.upsert({
    where: { key: "data.refreshedAt" },
    create: { key: "data.refreshedAt", value: finished },
    update: { value: finished },
  });

  // Close any auctions and listings that ran out of time while nobody was on the site.
  let settled = 0;
  for (let n; (n = await settleEnded(prisma)) > 0; ) settled += n;
  await resolveBattles(prisma);

  console.log(`Refreshed ${characters.length} characters`, counts, "tops", top._max, `settled ${settled} listings`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
