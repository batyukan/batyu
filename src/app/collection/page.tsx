// The player's collection: one slot per character, with a count for duplicates.

import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { toCardData } from "../../components/card/card";
import { CharacterCard } from "../../components/card/CharacterCard";
import { LocalTime } from "../../components/site/LocalTime";
import styles from "../../components/site/site.module.css";
import { currentUser } from "../../lib/auth/currentUser";
import { prisma } from "../../lib/db";
import { NUMBERED_COPIES } from "../../lib/game/rules";

export const metadata = { title: "Collection · WoW Forever Cards" };
export const dynamic = "force-dynamic";

const SORTS = {
  recent: { label: "Newest", orderBy: { firstObtainedAt: "desc" } },
  level: { label: "Level", orderBy: { character: { level: "desc" } } },
  gear: { label: "Gear score", orderBy: { character: { gearScore: "desc" } } },
  hk: { label: "Honorable kills", orderBy: { character: { honorableKills: "desc" } } },
  copies: { label: "Copies", orderBy: { count: "desc" } },
} satisfies Record<string, { label: string; orderBy: Prisma.CollectedCardOrderByWithRelationInput }>;

type Sort = keyof typeof SORTS;

export default async function Collection({ searchParams }: { searchParams: Promise<{ sort?: string; view?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/");
  const { sort: requested, view } = await searchParams;
  const sort: Sort = requested && requested in SORTS ? (requested as Sort) : "recent";
  const foilView = view === "foil";
  const numbered = await prisma.numberedCard.findMany({
    where: { userId: user.id },
    include: { character: true },
    orderBy: [{ serial: "asc" }, { obtainedAt: "desc" }],
  });

  const cards = await prisma.collectedCard.findMany({
    where: { userId: user.id },
    include: { character: true },
    orderBy: [SORTS[sort].orderBy, { id: "desc" }],
  });
  const total = cards.reduce((n, c) => n + c.count, 0);
  const own = cards.filter((c) => c.character.ownerId === user.id).length;

  return (
    <main className={`${styles.main} ${styles.wide}`}>
      <h1 className={styles.title}>Your collection</h1>
      <div className={styles.stats}>
        <div className={styles.stat}>
          <strong>{cards.length}</strong>
          <span>different characters</span>
        </div>
        <div className={styles.stat}>
          <strong>{total}</strong>
          <span>cards in total</span>
        </div>
        <div className={styles.stat}>
          <strong>{user.packsOpened}</strong>
          <span>packs opened</span>
        </div>
        <div className={styles.stat}>
          <strong>{own}</strong>
          <span>of your own characters</span>
        </div>
        <div className={styles.stat}>
          <strong>{numbered.length}</strong>
          <span>numbered foils</span>
        </div>
      </div>

      <nav className={styles.toolbar} aria-label="Show">
        <Link href="/collection" className={`${styles.chip} ${!foilView ? styles.chipActive : ""}`} aria-current={!foilView ? "true" : undefined}>
          All cards
        </Link>
        <Link
          href="/collection?view=foil"
          className={`${styles.chip} ${foilView ? styles.chipActive : ""}`}
          aria-current={foilView ? "true" : undefined}
        >
          Numbered foils ({numbered.length})
        </Link>
      </nav>

      {foilView ? (
        numbered.length === 0 ? (
          <p className={styles.lead}>
            No numbered foils yet. The first {NUMBERED_COPIES} copies of every character are numbered: #1 belongs to the
            character's own player, and #2 to #{NUMBERED_COPIES} go to whoever pulls them first.
          </p>
        ) : (
          <div className={styles.collectionBox}>
            <div className={styles.cards}>
              {numbered.map((n) => (
                <Link key={n.id} href={`/characters/${n.character.id}`} scroll={false} className={`${styles.cardSlot} ${styles.fluidSlot}`}>
                  <CharacterCard card={toCardData(n.character, n.serial)} />
                  <span className={styles.obtained}>
                    Obtained <LocalTime iso={n.obtainedAt.toISOString()} />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )
      ) : cards.length === 0 ? (
        <p className={styles.lead}>
          No cards yet. <Link href="/" style={{ color: "#e8a93a" }}>Open a pack</Link> to get your first one.
        </p>
      ) : (
        <>
          <nav className={styles.toolbar} aria-label="Sort by">
            <span className={styles.muted}>Sort by</span>
            {(Object.keys(SORTS) as Sort[]).map((key) => (
              <Link
                key={key}
                href={key === "recent" ? "/collection" : `/collection?sort=${key}`}
                className={`${styles.chip} ${key === sort ? styles.chipActive : ""}`}
                aria-current={key === sort ? "true" : undefined}
              >
                {SORTS[key].label}
              </Link>
            ))}
          </nav>
          <div className={styles.collectionBox}>
          <div className={styles.cards}>
            {cards.map((c) => (
              <Link key={c.id} href={`/characters/${c.character.id}`} scroll={false} className={`${styles.cardSlot} ${styles.fluidSlot}`}>
                {c.count > 1 && (
                  <span className={styles.count} title={`${c.count} copies`}>
                    ×{c.count}
                  </span>
                )}
                <CharacterCard card={toCardData(c.character)} />
                <span className={styles.obtained}>
                  First obtained <LocalTime iso={c.firstObtainedAt.toISOString()} />
                </span>
              </Link>
            ))}
          </div>
          </div>
        </>
      )}
    </main>
  );
}
