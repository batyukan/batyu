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
import { MIN_PACKS_TO_SELL, minNextBid, NUMBERED_COPIES } from "../../lib/game/rules";
import { TimeLeft } from "./TimeLeft";
import { cardScore } from "../../lib/scoring/cardScore";

const DAY = 24 * 60 * 60 * 1000;
const HISTORY = 10;

export async function CharacterDetail({ id }: { id: number }) {
  if (!Number.isInteger(id) || id <= 0) notFound();
  const user = await currentUser();
  const character = await prisma.character.findUnique({ where: { id }, include: { owner: { select: { battletag: true } } } });
  if (!character) notFound();

  const now = Date.now();
  const [weekAgo, monthAgo, first, copies, collectors, mine, tops, listings, soldListings, offers, numbered, soldOffers] = await Promise.all([
    prisma.characterSnapshot.findFirst({ where: { characterId: id, day: { gte: new Date(now - 7 * DAY) } }, orderBy: { day: "asc" } }),
    prisma.characterSnapshot.findFirst({ where: { characterId: id, day: { gte: new Date(now - 30 * DAY) } }, orderBy: { day: "asc" } }),
    prisma.characterSnapshot.findFirst({ where: { characterId: id }, orderBy: { day: "asc" } }),
    prisma.collectedCard.aggregate({ where: { characterId: id }, _sum: { count: true } }),
    prisma.collectedCard.count({ where: { characterId: id } }),
    user ? prisma.collectedCard.findUnique({ where: { userId_characterId: { userId: user.id, characterId: id } } }) : null,
    loadTops(prisma),
    prisma.listing.findMany({
      where: { characterId: id, status: "ACTIVE", endsAt: { gt: new Date(now) } },
      orderBy: [{ kind: "asc" }, { price: "asc" }, { id: "asc" }],
      take: 20,
      include: { seller: { select: { battletag: true } }, highBidder: { select: { battletag: true } } },
    }),
    prisma.listing.findMany({
      where: { characterId: id, status: "SOLD" },
      orderBy: { closedAt: "desc" },
      take: HISTORY,
      select: { price: true, closedAt: true, kind: true, serial: true },
    }),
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
    prisma.offer.findMany({
      where: { characterId: id, status: "SOLD" },
      orderBy: { closedAt: "desc" },
      take: HISTORY,
      select: { price: true, closedAt: true },
    }),
  ]);
  // Price history: the latest sales of every kind (set price, auction, offer), newest first.
  const sales = [
    ...soldListings.map((l) => ({ price: l.price, at: l.closedAt!, how: l.kind === "AUCTION" ? "Auction" : "Bought", serial: l.serial })),
    ...soldOffers.map((o) => ({ price: o.price, at: o.closedAt!, how: "Offer", serial: null })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, HISTORY);
  const plainSales = sales.filter((x) => !x.serial);
  const average = plainSales.length ? Math.round(plainSales.reduce((n, x) => n + x.price, 0) / plainSales.length) : null;
  const lastSale = sales[0] ?? null;
  const canSell = !!user && user.packsOpened >= MIN_PACKS_TO_SELL;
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
            {character.guild && (
              <>
                {" "}of{" "}
                <a href={`/characters?guild=${encodeURIComponent(character.guild)}`} style={{ color: "#e8c37a" }} title="See every card from this guild">
                  &lt;{character.guild}&gt;
                </a>
              </>
            )}
            .{" "}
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
              {average !== null && plainSales.length > 1 && (
                <>
                  {" "}
                  · average <Coins silver={average} />
                </>
              )}
            </p>

            {(listings.length > 0 || offers.length > 0) && (
              <ul className={styles.board} style={{ marginTop: 0 }}>
                {listings.map((l) =>
                  l.kind === "AUCTION" ? (
                    <li key={`l${l.id}`} className={`${styles.boardRow} ${styles.auctionRow}`}>
                      <span className={`${styles.tagPill} ${styles.tagAuction}`} style={{ marginLeft: 0 }}>
                        Auction
                      </span>
                      {l.serial && <span className={`${styles.tagPill} ${styles.tagFoil}`}>Foil #{l.serial}</span>}
                      <span className={styles.boardName}>
                        {name(l.seller.battletag)}
                        <small>
                          {l.bids
                            ? `${l.bids} ${l.bids === 1 ? "bid" : "bids"}, highest by ${name(l.highBidder?.battletag ?? "?")}`
                            : "No bids yet"}{" "}
                          · <TimeLeft iso={l.endsAt!.toISOString()} now={now} />
                        </small>
                      </span>
                      <span className={styles.price}>
                        <Coins silver={l.highBid ?? l.price} />
                      </span>
                      {user && l.sellerId === user.id && !l.bids && (
                        <ListingButton action="cancel" listingId={l.id} label="Cancel" secondary />
                      )}
                      {user && l.sellerId !== user.id && l.highBidderId === user.id && (
                        <span className={`${styles.tagPill} ${styles.tagWinning}`}>You're winning</span>
                      )}
                      {user && l.sellerId !== user.id && l.highBidderId !== user.id && (
                        <div className={styles.bidForm}>
                          <PriceForm mode="bid" characterId={id} listingId={l.id} suggested={minNextBid(l.highBid, l.price)} />
                        </div>
                      )}
                    </li>
                  ) : (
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
                  ),
                )}
                {offers.map((o) => (
                  <li key={`o${o.id}`} className={styles.boardRow}>
                    <span className={`${styles.tagPill} ${styles.tagOffer}`} style={{ marginLeft: 0 }}>
                      Offer
                    </span>
                    <span className={styles.boardName}>{name(o.bidder.battletag)}</span>
                    <span className={styles.price}>
                      <Coins silver={o.price} />
                    </span>
                    {user && o.bidderId !== user.id && plain > 0 && canSell && (
                      <ListingButton action="fill" offerId={o.id} label="Sell to them" />
                    )}
                    {user && o.bidderId === user.id && (
                      <ListingButton action="cancel-offer" offerId={o.id} label="Cancel" secondary />
                    )}
                  </li>
                ))}
              </ul>
            )}

            {sales.length > 0 && (
              <>
                <h3 className={styles.panelTitle} style={{ fontSize: 15 }}>
                  Price history
                </h3>
                <ul className={styles.history}>
                  {sales.map((x, i) => (
                    <li key={i}>
                      <LocalTime iso={x.at.toISOString()} />
                      <span className={styles.muted}>
                        {x.how}
                        {x.serial ? ` · foil #${x.serial}` : ""}
                      </span>
                      <Coins silver={x.price} />
                    </li>
                  ))}
                </ul>
              </>
            )}

            {user ? (
              <>
                {owned > 0 && !canSell && (
                  <p className={styles.muted}>
                    You can sell once you've opened {MIN_PACKS_TO_SELL} packs (you've opened {user.packsOpened}). Buying,
                    bidding and offers work right away.
                  </p>
                )}
                {owned > 0 && canSell && (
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
              <p className={styles.muted}>Log in to buy, bid, sell or make offers.</p>
            )}
          </section>
        </div>
      </div>
  );
}
