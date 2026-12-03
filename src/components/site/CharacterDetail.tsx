// One character: the card, its stats and gains, copies out there, and its market (buy, or sell your copies).
// Shown as a pop-up when clicked anywhere on the site, and as a full page when its link is opened directly.

import { notFound } from "next/navigation";
import { toCardData } from "../card/card";
import { CharacterCard } from "../card/CharacterCard";
import { Coins } from "./Coins";
import { LocalTime } from "./LocalTime";
import { ListingButton, PriceForm } from "./MarketControls";
import styles from "./site.module.css";
import { currentUser } from "../../lib/auth/currentUser";
import { prisma } from "../../lib/db";
import { loadTops } from "../../lib/game/pveServer";
import { NUMBERED_COPIES } from "../../lib/game/rules";
import { cardScore } from "../../lib/scoring/cardScore";

const DAY = 24 * 60 * 60 * 1000;

export async function CharacterDetail({ id }: { id: number }) {
  if (!Number.isInteger(id) || id <= 0) notFound();
  const user = await currentUser();
  const character = await prisma.character.findUnique({ where: { id }, include: { owner: { select: { battletag: true } } } });
  if (!character) notFound();

  const now = Date.now();
  const [weekAgo, monthAgo, first, copies, collectors, mine, tops, listings, lastSale, offers, numbered] = await Promise.all([
    prisma.characterSnapshot.findFirst({ where: { characterId: id, day: { gte: new Date(now - 7 * DAY) } }, orderBy: { day: "asc" } }),
    prisma.characterSnapshot.findFirst({ where: { characterId: id, day: { gte: new Date(now - 30 * DAY) } }, orderBy: { day: "asc" } }),
    prisma.characterSnapshot.findFirst({ where: { characterId: id }, orderBy: { day: "asc" } }),
    prisma.collectedCard.aggregate({ where: { characterId: id }, _sum: { count: true } }),
    prisma.collectedCard.count({ where: { characterId: id } }),
    user ? prisma.collectedCard.findUnique({ where: { userId_characterId: { userId: user.id, characterId: id } } }) : null,
    loadTops(prisma),
    prisma.listing.findMany({
      where: { characterId: id, status: "ACTIVE" },
      orderBy: [{ price: "asc" }, { id: "asc" }],
      take: 20,
      include: { seller: { select: { battletag: true } } },
    }),
    prisma.listing.findFirst({ where: { characterId: id, status: "SOLD" }, orderBy: { closedAt: "desc" } }),
    prisma.offer.findMany({
      where: { characterId: id, status: "ACTIVE" },
      orderBy: [{ price: "desc" }, { id: "asc" }],
      take: 20,
      include: { bidder: { select: { battletag: true } } },
    }),
    prisma.numberedCard.findMany({
      where: { characterId: id },
      orderBy: { serial: "asc" },
      include: { user: { select: { battletag: true } } },
    }),
  ]);
  const owned = mine?.count ?? 0;
  const mySerials = user ? numbered.filter((n) => n.userId === user.id).map((n) => n.serial) : [];
  const plain = owned - mySerials.length;
  const name = (battletag: string) => battletag.split("#")[0];

  const stats = [
    { label: "Level", key: "level" as const },
    { label: "Gear score", key: "gearScore" as const },
    { label: "Honorable kills", key: "honorableKills" as const },
  ];
  const gainOf = (snap: typeof first, key: (typeof stats)[number]["key"]) => (snap ? character[key] - snap[key] : null);
  const fmtGain = (n: number | null) => (n === null ? "–" : n > 0 ? `+${n.toLocaleString("en-US")}` : n.toLocaleString("en-US"));

  return (
      <div className={styles.characterPage}>
        <div>
          <CharacterCard card={toCardData(character, mySerials[0])} />
          <section className={styles.numberedList}>
            <h2 className={styles.panelTitle} style={{ fontSize: 15 }}>
              Numbered foil copies
            </h2>
            <ol>
              {Array.from({ length: NUMBERED_COPIES }, (_, i) => {
                const n = numbered.find((x) => x.serial === i + 1);
                return (
                  <li key={i}>
                    <span className={styles.serial}>#{i + 1}</span>
                    {n ? (
                      n.user ? (
                        <span>{name(n.user.battletag)}</span>
                      ) : (
                        <span className={styles.muted}>On the market</span>
                      )
                    ) : i === 0 ? (
                      <span className={styles.muted}>Kept for the character's player</span>
                    ) : (
                      <span className={styles.muted}>Not pulled yet</span>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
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

          {character.missingSince && (
            <div className={`${styles.notice} ${styles.ghostNotice}`} style={{ margin: 0 }}>
              Ghost since <LocalTime iso={character.missingSince.toISOString()} />: this character is gone from the armory
              (deleted, renamed or transferred). Its stats are frozen and it no longer drops from packs. Ghosts count a
              bit less in PvE, but a team of 5 ghosts gets a set bonus.
            </div>
          )}
          <p className={styles.muted} style={{ marginTop: -8 }}>
            Stats from the armory, updated <LocalTime iso={character.updatedAt.toISOString()} withTime />.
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
            {mine && (
              <div className={styles.stat}>
                <strong>
                  <LocalTime iso={mine.firstObtainedAt.toISOString()} />
                </strong>
                <span>first obtained</span>
              </div>
            )}
          </div>
          <section className={`${styles.panel} ${styles.marketSection}`}>
            <h2 className={styles.panelTitle}>Market</h2>
            <p className={styles.muted}>
              {listings.length ? `${listings.length} for sale` : "None for sale"} ·{" "}
              {offers.length ? `${offers.length} ${offers.length === 1 ? "offer" : "offers"}` : "no offers"}
              {lastSale && (
                <>
                  {" "}
                  · last sold for <Coins silver={lastSale.price} />
                </>
              )}
            </p>

            {(listings.length > 0 || offers.length > 0) && (
              <ul className={styles.board} style={{ marginTop: 0 }}>
                {listings.map((l) => (
                  <li key={`l${l.id}`} className={styles.boardRow}>
                    <span className={`${styles.tagPill} ${l.serial ? styles.tagFoil : ""}`} style={{ marginLeft: 0 }}>
                      {l.serial ? `Foil #${l.serial}` : "For sale"}
                    </span>
                    <span className={styles.boardName}>{name(l.seller.battletag)}</span>
                    <span className={styles.price}>
                      <Coins silver={l.price} />
                    </span>
                    {user && l.sellerId !== user.id && <ListingButton action="buy" listingId={l.id} label="Buy" />}
                    {user && l.sellerId === user.id && <ListingButton action="cancel" listingId={l.id} label="Cancel" secondary />}
                  </li>
                ))}
                {offers.map((o) => (
                  <li key={`o${o.id}`} className={styles.boardRow}>
                    <span className={`${styles.tagPill} ${styles.tagOffer}`} style={{ marginLeft: 0 }}>
                      Offer
                    </span>
                    <span className={styles.boardName}>{name(o.bidder.battletag)}</span>
                    <span className={styles.price}>
                      <Coins silver={o.price} />
                    </span>
                    {user && o.bidderId !== user.id && plain > 0 && (
                      <ListingButton action="fill" offerId={o.id} label="Sell to them" />
                    )}
                    {user && o.bidderId === user.id && (
                      <ListingButton action="cancel-offer" offerId={o.id} label="Cancel" secondary />
                    )}
                  </li>
                ))}
              </ul>
            )}

            {user ? (
              <>
                {owned > 0 && (
                  <>
                    <h3 className={styles.panelTitle} style={{ fontSize: 15 }}>
                      Sell a copy (you have {owned})
                    </h3>
                    <PriceForm
                      mode="sell"
                      characterId={id}
                      suggested={listings[0]?.price ?? lastSale?.price ?? null}
                      plain={plain}
                      serials={mySerials}
                    />
                  </>
                )}
                <h3 className={styles.panelTitle} style={{ fontSize: 15 }}>
                  Make an offer
                </h3>
                <PriceForm mode="offer" characterId={id} suggested={offers[0]?.price ?? lastSale?.price ?? null} />
              </>
            ) : (
              <p className={styles.muted}>Log in to buy, sell or make offers.</p>
            )}
          </section>
        </div>
      </div>
  );
}
