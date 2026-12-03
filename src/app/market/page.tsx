// The market: cards for sale, your own listings, and recent sales.

import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { CLASS_COLOR, FACTION_EMBLEM } from "../../components/card/card";
import { Chips, pageHref, type Params } from "../../components/site/Chips";
import { Coins } from "../../components/site/Coins";
import { ListingButton } from "../../components/site/MarketControls";
import styles from "../../components/site/site.module.css";
import { currentUser } from "../../lib/auth/currentUser";
import { prisma } from "../../lib/db";
import { AUCTION_HOURS, MARKET_FEE_PERCENT, MAX_ACTIVE_AUCTIONS, MAX_ACTIVE_LISTINGS, MIN_PACKS_TO_SELL } from "../../lib/game/rules";
import { TimeLeft } from "../../components/site/TimeLeft";
import { CLASS_NAMES, cleanFilters } from "../../lib/leaderboards";

export const metadata = { title: "Market · WoW Forever Cards" };
export const dynamic = "force-dynamic";

const PER_PAGE = 50;
const TABS = [
  ["", "For sale"],
  ["auctions", "Auctions"],
  ["offers", "Offers"],
  ["mine", "My listings and offers"],
  ["sold", "Recent sales"],
] as const;
const SORTS = {
  cheap: { label: "Cheapest", orderBy: [{ price: "asc" }, { id: "asc" }] },
  new: { label: "Newest", orderBy: [{ id: "desc" }] },
  level: { label: "Highest level", orderBy: [{ character: { level: "desc" } }, { price: "asc" }] },
} satisfies Record<string, { label: string; orderBy: Prisma.ListingOrderByWithRelationInput[] }>;
type Sort = keyof typeof SORTS;

const CLASS_OPTIONS = [["", "All classes"], ...CLASS_NAMES.map((c) => [c, c] as const)] as const;
const FACTION_OPTIONS = [["", "Both factions"], ["ALLIANCE", "Alliance"], ["HORDE", "Horde"]] as const;

const character = {
  select: { id: true, name: true, surname: true, level: true, race: true, className: true, faction: true, portraitUrl: true },
} as const;

export default async function Market({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const user = await currentUser();
  const tab =
    params.tab === "mine" && user
      ? "mine"
      : params.tab === "sold"
        ? "sold"
        : params.tab === "offers"
          ? "offers"
          : params.tab === "auctions"
            ? "auctions"
            : "";
  const now = new Date();
  const sort: Sort = params.sort && params.sort in SORTS ? (params.sort as Sort) : "cheap";
  const filters = cleanFilters(params);
  const page = Math.max(0, Math.min(1000, Number(params.page) || 0));

  const characterWhere: Prisma.CharacterWhereInput = {
    ...(filters.className && { className: filters.className }),
    ...(filters.faction && { faction: filters.faction as "ALLIANCE" | "HORDE" }),
    ...(filters.q && {
      OR: [
        { name: { contains: filters.q, mode: "insensitive" } },
        { surname: { contains: filters.q, mode: "insensitive" } },
      ],
    }),
  };

  const where: Prisma.ListingWhereInput =
    tab === "mine"
      ? { sellerId: user!.id, status: "ACTIVE" }
      : tab === "sold"
        ? { status: "SOLD", character: characterWhere }
        : {
            status: "ACTIVE",
            kind: tab === "auctions" ? "AUCTION" : "FIXED",
            endsAt: { gt: now },
            character: characterWhere,
          };
  const orderBy: Prisma.ListingOrderByWithRelationInput[] =
    tab === "sold"
      ? [{ closedAt: "desc" }]
      : tab === "auctions"
        ? sort === "new"
          ? [{ id: "desc" }]
          : sort === "level"
            ? [{ character: { level: "desc" } }, { endsAt: "asc" }]
            : [{ endsAt: "asc" }, { id: "asc" }]
        : SORTS[sort].orderBy;

  // Open offers: everyone's on the Offers tab, your own on My listings and offers.
  const offers =
    tab === "offers" || tab === "mine"
      ? await prisma.offer.findMany({
          where: tab === "mine" ? { bidderId: user!.id, status: "ACTIVE" } : { status: "ACTIVE", character: characterWhere },
          orderBy: [{ price: "desc" }, { id: "asc" }],
          take: 200,
          include: { character, bidder: { select: { battletag: true } } },
        })
      : [];
  const owned = user
    ? new Set(
        (
          await prisma.collectedCard.findMany({
            where: { userId: user.id, characterId: { in: offers.map((o) => o.characterId) } },
            select: { characterId: true },
          })
        ).map((c) => c.characterId),
      )
    : new Set<number>();

  // Auctions you're winning, on My listings and offers.
  const myBids =
    tab === "mine"
      ? await prisma.listing.findMany({
          where: { highBidderId: user!.id, status: "ACTIVE" },
          orderBy: { endsAt: "asc" },
          include: { character, seller: { select: { battletag: true } } },
        })
      : [];

  const rows = tab === "offers" ? [] : await prisma.listing.findMany({
    where,
    orderBy,
    skip: page * PER_PAGE,
    take: PER_PAGE + 1,
    include: {
      character,
      seller: { select: { battletag: true } },
      buyer: { select: { battletag: true } },
      highBidder: { select: { battletag: true } },
    },
  });
  const hasNext = rows.length > PER_PAGE;
  const shown = rows.slice(0, PER_PAGE);

  const base: Params = { tab: tab || undefined, sort: params.sort, ...filters };
  const path = "/market";

  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Market</h1>
      <p className={styles.lead}>
        Buy cards at a set price, bid in {AUCTION_HOURS}-hour auctions, or sell to other players' offers. To sell, bid or
        make an offer, click any character. Sellers pay a {MARKET_FEE_PERCENT}% fee on each sale, can list up to{" "}
        {MAX_ACTIVE_LISTINGS} cards at a time (of them {MAX_ACTIVE_AUCTIONS} auctions), and can start selling after opening{" "}
        {MIN_PACKS_TO_SELL} packs.
      </p>

      <Chips path={path} params={{}} name="tab" value={tab} options={user ? TABS : TABS.filter(([k]) => k !== "mine")} />

      {tab !== "mine" && (
        <>
          <form action={path} method="get" className={styles.searchRow}>
            {Object.entries(base)
              .filter(([k, v]) => v && k !== "q")
              .map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
            <input
              className={styles.inviteInput}
              type="search"
              name="q"
              defaultValue={filters.q ?? ""}
              placeholder="Search by name"
              aria-label="Search by name"
            />
            <button className={`${styles.button} ${styles.secondary}`} type="submit">
              Search
            </button>
          </form>
          {(tab === "" || tab === "auctions") && (
            <Chips
              path={path}
              params={base}
              name="sort"
              value={sort === "cheap" ? "" : sort}
              options={(Object.keys(SORTS) as Sort[]).map((k) => [
                k === "cheap" ? "" : k,
                tab === "auctions" && k === "cheap" ? "Ending soonest" : SORTS[k].label,
              ])}
            />
          )}
          <div className={styles.filterRow}>
            <Chips path={path} params={base} name="className" value={filters.className ?? ""} options={CLASS_OPTIONS} />
            <Chips path={path} params={base} name="faction" value={filters.faction ?? ""} options={FACTION_OPTIONS} />
          </div>
        </>
      )}

      {offers.length > 0 && (
        <>
          {tab === "mine" && <h2 className={styles.sectionTitle} style={{ marginTop: 16 }}>Your offers</h2>}
          <ul className={styles.board}>
            {offers.map((o) => {
              const c = o.character;
              return (
                <li key={o.id} className={styles.boardRow}>
                  <Link href={`/characters/${c.id}`} scroll={false} className={`${styles.boardName} ${styles.boardLink}`} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    {c.portraitUrl ? (
                      <img className={styles.boardAvatar} src={c.portraitUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
                    ) : (
                      <span className={styles.boardAvatar} />
                    )}
                    <span className={styles.boardName}>
                      <span style={{ color: CLASS_COLOR[c.className] }}>
                        {c.name} {c.surname ?? ""}
                      </span>
                      <small>
                        {c.level} {c.race} {c.className} · wanted by {o.bidder.battletag.split("#")[0]}
                      </small>
                    </span>
                  </Link>
                  <span className={`${styles.tagPill} ${styles.tagOffer}`}>Offer</span>
                  <span className={styles.price}>
                    <Coins silver={o.price} />
                  </span>
                  {user && o.bidderId !== user.id && owned.has(o.characterId) && (
                    <ListingButton action="fill" offerId={o.id} label="Sell to them" />
                  )}
                  {user && o.bidderId === user.id && <ListingButton action="cancel-offer" offerId={o.id} label="Cancel" secondary />}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {tab === "offers" && offers.length === 0 && (
        <ul className={styles.board}>
          <li className={styles.boardEmpty}>No open offers. Make one from any character's pop-up.</li>
        </ul>
      )}
      {tab === "mine" && myBids.length > 0 && (
        <>
          <h2 className={styles.sectionTitle} style={{ marginTop: 16 }}>Auctions you're winning</h2>
          <ul className={styles.board}>
            {myBids.map((l) => (
              <li key={l.id} className={styles.boardRow}>
                <Link href={`/characters/${l.character.id}`} scroll={false} className={`${styles.boardName} ${styles.boardLink}`}>
                  <span style={{ color: CLASS_COLOR[l.character.className] }}>
                    {l.character.name} {l.character.surname ?? ""}
                  </span>
                  <small>
                    sold by {l.seller.battletag.split("#")[0]} · <TimeLeft iso={l.endsAt!.toISOString()} now={now.getTime()} />
                  </small>
                </Link>
                {l.kind === "AUCTION" && <span className={`${styles.tagPill} ${styles.tagAuction}`}>Auction</span>}
              {l.serial && <span className={`${styles.tagPill} ${styles.tagFoil}`}>Foil #{l.serial}</span>}
                <span className={`${styles.tagPill} ${styles.tagWinning}`}>Your bid</span>
                <span className={styles.price}>
                  <Coins silver={l.highBid ?? l.price} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {tab === "mine" && <h2 className={styles.sectionTitle} style={{ marginTop: 16 }}>Your listings</h2>}

      {tab !== "offers" && (
      <ul className={styles.board}>
        {shown.length === 0 && (
          <li className={styles.boardEmpty}>
            {tab === "mine"
              ? "You have nothing listed. Click a card in your collection to sell a spare copy."
              : tab === "sold"
                ? "No sales yet."
                : tab === "auctions"
                  ? "No auctions running. Start one from any card you own."
                  : "Nothing for sale right now."}
          </li>
        )}
        {shown.map((l) => {
          const c = l.character;
          return (
            <li key={l.id} className={styles.boardRow}>
              <Link href={`/characters/${c.id}`} scroll={false} className={`${styles.boardName} ${styles.boardLink}`} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                {c.portraitUrl ? (
                  <img className={styles.boardAvatar} src={c.portraitUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
                ) : (
                  <span className={styles.boardAvatar} />
                )}
                <span className={styles.boardName}>
                  <span style={{ color: CLASS_COLOR[c.className] }}>
                    {c.name} {c.surname ?? ""}
                  </span>
                  <small>
                    {c.level} {c.race} {c.className} ·{" "}
                    {tab === "sold" ? (
                      `${l.seller.battletag.split("#")[0]} → ${l.buyer?.battletag.split("#")[0] ?? "?"}`
                    ) : l.kind === "AUCTION" ? (
                      <>
                        {l.bids ? `${l.bids} ${l.bids === 1 ? "bid" : "bids"}` : "no bids yet"} · by{" "}
                        {l.seller.battletag.split("#")[0]} · <TimeLeft iso={l.endsAt!.toISOString()} now={now.getTime()} />
                      </>
                    ) : (
                      `sold by ${l.seller.battletag.split("#")[0]}`
                    )}
                  </small>
                </span>
              </Link>
              {l.kind === "AUCTION" && <span className={`${styles.tagPill} ${styles.tagAuction}`}>Auction</span>}
              {l.serial && <span className={`${styles.tagPill} ${styles.tagFoil}`}>Foil #{l.serial}</span>}
              <img className={styles.boardFaction} src={FACTION_EMBLEM[c.faction]} alt={c.faction === "HORDE" ? "Horde" : "Alliance"} />
              <span className={styles.price}>
                <Coins silver={l.kind === "AUCTION" ? (l.highBid ?? l.price) : l.price} />
              </span>
              {tab === "" && user && l.sellerId !== user.id && <ListingButton action="buy" listingId={l.id} label="Buy" />}
              {tab !== "sold" && tab !== "mine" && user && l.sellerId === user.id && <span className={styles.tagPill}>Yours</span>}
              {tab === "auctions" && user && l.sellerId !== user.id && (
                <Link href={`/characters/${c.id}`} scroll={false} className={`${styles.button} ${styles.small}`}>
                  {l.highBidderId === user.id ? "Winning" : "Bid"}
                </Link>
              )}
              {tab === "mine" && !(l.kind === "AUCTION" && l.bids > 0) && (
                <ListingButton action="cancel" listingId={l.id} label="Cancel" secondary />
              )}
            </li>
          );
        })}
      </ul>
      )}

      {(page > 0 || hasNext) && (
        <nav className={styles.packActions} style={{ marginTop: 16 }}>
          {page > 0 && (
            <Link className={`${styles.button} ${styles.secondary}`} href={pageHref(path, base, { page: page > 1 ? String(page - 1) : undefined })}>
              Previous
            </Link>
          )}
          {hasNext && (
            <Link className={`${styles.button} ${styles.secondary}`} href={pageHref(path, base, { page: String(page + 1) })}>
              Next
            </Link>
          )}
        </nav>
      )}
    </main>
  );
}
