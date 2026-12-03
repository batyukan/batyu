// One PvE zone: its 10 fights and the team picker for the next one.

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { toCardData } from "../../../components/card/card";
import { TeamPicker } from "../../../components/site/TeamPicker";
import styles from "../../../components/site/site.module.css";
import { currentUser } from "../../../lib/auth/currentUser";
import { prisma } from "../../../lib/db";
import { FIGHTS_PER_ZONE, fightFor, fightReward, ruleLabel, ZONE_CLEAR_BONUS, zoneById } from "../../../lib/game/pve";
import { loadTops, toTeamCard } from "../../../lib/game/pveServer";
import { formatCoins } from "../../../lib/game/rules";

export const dynamic = "force-dynamic";

export default async function ZonePage({ params }: { params: Promise<{ zone: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/");
  const zone = zoneById((await params).zone);
  if (!zone) notFound();

  const [progress, cards, tops] = await Promise.all([
    prisma.pveProgress.findUnique({ where: { userId_zone: { userId: user.id, zone: zone.id } } }),
    prisma.collectedCard.findMany({
      where: { userId: user.id, character: { level: { gte: zone.min, lte: zone.max } } },
      include: { character: true },
    }),
    loadTops(prisma),
  ]);
  const wins = progress?.wins ?? 0;
  const done = wins >= FIGHTS_PER_ZONE;
  const fights = Array.from({ length: FIGHTS_PER_ZONE }, (_, i) => fightFor(zone, i + 1));
  const next = done ? null : fights[wins];

  return (
    <main className={`${styles.main} ${styles.wide}`}>
      <p className={styles.muted}>
        <Link href="/pve" style={{ color: "#e8a93a" }}>
          ← All zones
        </Link>
      </p>
      <h1 className={styles.title}>{zone.name}</h1>
      <p className={styles.lead}>
        Level {zone.min}-{zone.max}. Only characters in this range can fight here. Each win pays{" "}
        {formatCoins(fightReward(zone))}, and the last fight adds {formatCoins(ZONE_CLEAR_BONUS)}.
        {zone.haunted && " This zone is haunted: a team of 5 ghost cards scores double."}
      </p>

      <ol className={styles.fightList}>
        {fights.map((f) => (
          <li
            key={f.number}
            className={`${styles.fight} ${f.number <= wins ? styles.fightWon : ""} ${f.number === wins + 1 ? styles.fightNext : ""}`}
          >
            <strong>{f.number === FIGHTS_PER_ZONE ? "Boss" : `Fight ${f.number}`}</strong>
            <span>Target {f.target}</span>
            <small>{ruleLabel(f.rule)}</small>
          </li>
        ))}
      </ol>

      {next ? (
        <TeamPicker
          zone={zone.id}
          fight={next}
          tops={tops}
          cards={cards.map((c) => ({ card: toCardData(c.character), team: toTeamCard(c.character) }))}
        />
      ) : (
        <div className={styles.notice}>You cleared {zone.name} and earned its {formatCoins(fightReward(zone) * FIGHTS_PER_ZONE + ZONE_CLEAR_BONUS)}. Well
          played! Pick another zone from <Link href="/pve" style={{ color: "#e8a93a" }}>the map</Link>.</div>
      )}
    </main>
  );
}
