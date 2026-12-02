// One character: the card, its stats and gains, and how many copies are out there.
// The market's buy and sell buttons will go here.

import Link from "next/link";
import { notFound } from "next/navigation";
import { toCardData } from "../../../components/card/card";
import { CharacterCard } from "../../../components/card/CharacterCard";
import styles from "../../../components/site/site.module.css";
import { currentUser } from "../../../lib/auth/currentUser";
import { prisma } from "../../../lib/db";
import { loadTops } from "../../../lib/game/pveServer";
import { cardScore } from "../../../lib/scoring/cardScore";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;

export default async function CharacterPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const user = await currentUser();
  const character = await prisma.character.findUnique({ where: { id }, include: { owner: { select: { battletag: true } } } });
  if (!character) notFound();

  const now = Date.now();
  const [weekAgo, monthAgo, first, copies, collectors, mine, tops] = await Promise.all([
    prisma.characterSnapshot.findFirst({ where: { characterId: id, day: { gte: new Date(now - 7 * DAY) } }, orderBy: { day: "asc" } }),
    prisma.characterSnapshot.findFirst({ where: { characterId: id, day: { gte: new Date(now - 30 * DAY) } }, orderBy: { day: "asc" } }),
    prisma.characterSnapshot.findFirst({ where: { characterId: id }, orderBy: { day: "asc" } }),
    prisma.collectedCard.aggregate({ where: { characterId: id }, _sum: { count: true } }),
    prisma.collectedCard.count({ where: { characterId: id } }),
    user ? prisma.collectedCard.findUnique({ where: { userId_characterId: { userId: user.id, characterId: id } } }) : null,
    loadTops(prisma),
  ]);

  const stats = [
    { label: "Level", key: "level" as const },
    { label: "Gear score", key: "gearScore" as const },
    { label: "Honorable kills", key: "honorableKills" as const },
  ];
  const gainOf = (snap: typeof first, key: (typeof stats)[number]["key"]) => (snap ? character[key] - snap[key] : null);
  const fmtGain = (n: number | null) => (n === null ? "–" : n > 0 ? `+${n.toLocaleString("en-US")}` : n.toLocaleString("en-US"));

  return (
    <main className={styles.main}>
      <p className={styles.muted}>
        <Link href="/characters" style={{ color: "#e8a93a" }}>
          ← All characters
        </Link>
      </p>
      <div className={styles.characterPage}>
        <div>
          <CharacterCard card={toCardData(character)} />
        </div>
        <div className={styles.characterInfo}>
          <h1 className={styles.title}>
            {character.name} {character.surname ?? ""}
          </h1>
          <p className={styles.lead} style={{ marginBottom: 0 }}>
            Level {character.level} {character.race} {character.className}
            {character.spec ? ` (${character.spec})` : ""}
            {character.guild ? ` of <${character.guild}>` : ""}.{" "}
            {character.owner ? `Played by ${character.owner.battletag.split("#")[0]}, who has joined the site.` : ""}
          </p>

          <table className={styles.statTable}>
            <thead>
              <tr>
                <th />
                <th>Now</th>
                <th>This week</th>
                <th>This month</th>
                <th>Since tracked</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.key}>
                  <th>{s.label}</th>
                  <td>{character[s.key].toLocaleString("en-US")}</td>
                  <td>{fmtGain(gainOf(weekAgo, s.key))}</td>
                  <td>{fmtGain(gainOf(monthAgo, s.key))}</td>
                  <td>{fmtGain(gainOf(first, s.key))}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className={styles.stats}>
            <div className={styles.stat}>
              <strong>{cardScore(character, tops)}</strong>
              <span>card score (of 180)</span>
            </div>
            <div className={styles.stat}>
              <strong>{copies._sum.count ?? 0}</strong>
              <span>copies collected</span>
            </div>
            <div className={styles.stat}>
              <strong>{collectors}</strong>
              <span>{collectors === 1 ? "collector" : "collectors"}</span>
            </div>
            {user && (
              <div className={styles.stat}>
                <strong>{mine?.count ?? 0}</strong>
                <span>in your collection</span>
              </div>
            )}
          </div>
          <p className={styles.muted}>Buying and selling this card will be possible here once the market opens.</p>
        </div>
      </div>
    </main>
  );
}
