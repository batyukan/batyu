// One dungeon: its bosses, this week's progress, and the team picker for the next boss.

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { toCardData } from "../../../../components/card/card";
import { TeamPicker } from "../../../../components/site/TeamPicker";
import styles from "../../../../components/site/site.module.css";
import { currentUser } from "../../../../lib/auth/currentUser";
import { prisma } from "../../../../lib/db";
import { bossFight, bossReward, dungeonById } from "../../../../lib/game/dungeons";
import { fightBonuses, NATIVE_TIMES } from "../../../../lib/game/pve";
import { dungeonKills, loadTops, restingToday, toTeamCard } from "../../../../lib/game/pveServer";
import { formatCoins } from "../../../../lib/game/rules";

export const dynamic = "force-dynamic";

export default async function DungeonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/");
  const dungeon = dungeonById((await params).id);
  if (!dungeon) notFound();

  const [kills, cards, tops, resting] = await Promise.all([
    dungeonKills(prisma, user.id),
    prisma.collectedCard.findMany({
      where: { userId: user.id, character: { level: { gte: dungeon.min, lte: dungeon.max } } },
      include: { character: true },
    }),
    loadTops(prisma),
    restingToday(prisma, user.id),
  ]);
  const k = kills.get(dungeon.id) ?? 0;
  const fights = dungeon.bosses.map((_, i) => bossFight(dungeon, i + 1));
  const next = fights[k];

  return (
    <main className={`${styles.main} ${styles.wide}`}>
      <p className={styles.muted}>
        <Link href="/pve/dungeons" style={{ color: "#e8a93a" }}>
          ← All dungeons
        </Link>
      </p>
      <h1 className={styles.title}>{dungeon.name}</h1>
      <p className={styles.lead}>
        Level {dungeon.min}-{dungeon.max}. Every boss needs a tank and a healer. Each boss pays{" "}
        {formatCoins(bossReward(dungeon))} every week, and the last one drops a random card. At home here:{" "}
        {dungeon.natives.join(", ")} (×{NATIVE_TIMES} each).
        {dungeon.haunted && " Haunted: a team of 5 ghost cards scores double."} Resets Monday 00:00 UTC.
      </p>

      <ol className={styles.fightList}>
        {fights.map((f) => (
          <li key={f.number} className={`${styles.fight} ${f.number <= k ? styles.fightWon : ""} ${f.number === k + 1 ? styles.fightNext : ""}`}>
            <strong>{f.name}</strong>
            <span>Target {f.target}</span>
            <small>{fightBonuses({ ...f, natives: [], needs: [], haunted: false }).join(" · ") || "No special bonus"}</small>
          </li>
        ))}
      </ol>

      {next ? (
        <TeamPicker
          target={{ url: "/api/pve/dungeon", body: { dungeon: dungeon.id } }}
          fight={next}
          tops={tops}
          cards={cards.map((c) => ({ card: toCardData(c.character), team: toTeamCard(c.character), resting: resting.has(c.characterId) }))}
        />
      ) : (
        <div className={styles.notice}>
          You cleared {dungeon.name} this week. It opens again on Monday. Try{" "}
          <Link href="/pve/dungeons" style={{ color: "#e8a93a" }}>another dungeon</Link>.
        </div>
      )}
    </main>
  );
}
