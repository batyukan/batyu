// PvE: the map's zones, each with 10 fights to win with 5-card teams.

import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "../../components/site/site.module.css";
import { currentUser } from "../../lib/auth/currentUser";
import { prisma } from "../../lib/db";
import { eligible, FIGHTS_PER_ZONE, fightReward, SYNERGY, TEAM_SIZE, ZONE_CLEAR_BONUS, ZONES } from "../../lib/game/pve";
import { formatCoins } from "../../lib/game/rules";

export const metadata = { title: "PvE · WoW Forever Cards" };
export const dynamic = "force-dynamic";

export default async function Pve() {
  const user = await currentUser();
  if (!user) redirect("/");
  const [progress, cards] = await Promise.all([
    prisma.pveProgress.findMany({ where: { userId: user.id } }),
    prisma.collectedCard.findMany({ where: { userId: user.id }, select: { character: { select: { level: true } } } }),
  ]);
  const wins = new Map(progress.map((p) => [p.zone, p.wins]));
  const cleared = progress.filter((p) => p.wins >= FIGHTS_PER_ZONE).length;

  return (
    <main className={`${styles.main} ${styles.wide}`}>
      <h1 className={styles.title}>PvE</h1>
      <p className={styles.lead}>
        Each zone has {FIGHTS_PER_ZONE} fights. Send a team of {TEAM_SIZE} cards in the zone's level range; the team
        wins when its score reaches the fight's target. Every fight pays coins the first time you win it, and clearing a
        zone adds {formatCoins(ZONE_CLEAR_BONUS)}. Ghost cards (characters gone from the armory) count{" "}
        {Math.round((1 - SYNERGY.ghostCard) * 100)}% less each, but a team of 5 ghosts gets ×{SYNERGY.ghostSet}, or ×
        {SYNERGY.ghostSetHaunted} in haunted zones. You've cleared {cleared} of {ZONES.length} zones.
      </p>
      <div className={styles.zoneGrid}>
        {ZONES.map((z) => {
          const w = wins.get(z.id) ?? 0;
          const ready = cards.filter((c) => eligible(z, c.character)).length;
          const done = w >= FIGHTS_PER_ZONE;
          return (
            <Link key={z.id} href={`/pve/${z.id}`} className={`${styles.zone} ${done ? styles.zoneDone : ""}`}>
              <span className={styles.zoneLevels}>
                Level {z.min}-{z.max}
              </span>
              <strong className={styles.zoneName}>
                {z.name}
                {z.haunted && <span className={`${styles.tagPill} ${styles.tagGhost}`}>Haunted</span>}
              </strong>
              <span className={styles.zoneBar}>
                <span style={{ width: `${(w / FIGHTS_PER_ZONE) * 100}%` }} />
              </span>
              <span className={styles.zoneMeta}>
                <span>{done ? "Cleared" : `${w} / ${FIGHTS_PER_ZONE} fights`}</span>
                <span className={ready < TEAM_SIZE ? styles.zoneShort : ""}>
                  {ready} {ready === 1 ? "card" : "cards"} fit
                </span>
              </span>
              <span className={styles.zoneMeta}>
                <span>{formatCoins(fightReward(z))} per fight</span>
              </span>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
