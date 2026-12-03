// Dungeons: bosses in a row for 5-card teams, with a weekly lockout and loot.

import Link from "next/link";
import { redirect } from "next/navigation";
import { PveTabs } from "../../../components/site/PveTabs";
import styles from "../../../components/site/site.module.css";
import { currentUser } from "../../../lib/auth/currentUser";
import { prisma } from "../../../lib/db";
import { bossReward, DUNGEONS } from "../../../lib/game/dungeons";
import { eligible, TEAM_SIZE } from "../../../lib/game/pve";
import { dungeonKills, restingToday } from "../../../lib/game/pveServer";
import { formatCoins } from "../../../lib/game/rules";

export const metadata = { title: "Dungeons · WoW Forever Cards" };
export const dynamic = "force-dynamic";

export default async function Dungeons() {
  const user = await currentUser();
  if (!user) redirect("/");
  const [kills, cards, resting] = await Promise.all([
    dungeonKills(prisma, user.id),
    prisma.collectedCard.findMany({ where: { userId: user.id }, select: { characterId: true, character: { select: { level: true } } } }),
    restingToday(prisma, user.id),
  ]);
  const ready = cards.filter((c) => !resting.has(c.characterId));

  return (
    <main className={`${styles.main} ${styles.wide}`}>
      <h1 className={styles.title}>PvE</h1>
      <PveTabs active="/pve/dungeons" ready={ready.length} total={cards.length} />
      <p className={styles.lead}>
        Each dungeon is a few bosses in a row. Every boss needs a team of {TEAM_SIZE} cards in the dungeon's level range
        with a tank and a healer, and has its own bonus. Bosses pay silver every week, and the last boss drops a random
        card. Dungeons reset every Monday at 00:00 UTC.
      </p>
      <div className={styles.zoneGrid}>
        {DUNGEONS.map((d) => {
          const k = kills.get(d.id) ?? 0;
          const n = d.bosses.length;
          const fit = ready.filter((c) => eligible(d, c.character)).length;
          return (
            <Link key={d.id} href={`/pve/dungeons/${d.id}`} className={`${styles.zone} ${k >= n ? styles.zoneDone : ""}`}>
              <span className={styles.zoneLevels}>
                Level {d.min}-{d.max}
              </span>
              <strong className={styles.zoneName}>
                {d.name}
                {d.haunted && <span className={`${styles.tagPill} ${styles.tagGhost}`}>Haunted</span>}
              </strong>
              <span className={styles.zoneBar}>
                <span style={{ width: `${(k / n) * 100}%` }} />
              </span>
              <span className={styles.zoneMeta}>
                <span>{k >= n ? "Cleared this week" : `${k} / ${n} bosses`}</span>
                <span className={fit < TEAM_SIZE ? styles.zoneShort : ""}>{fit} ready</span>
              </span>
              <span className={styles.zoneMeta}>
                <span>{formatCoins(bossReward(d))} per boss + loot</span>
                <span>Native: {d.natives.join(", ")}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
