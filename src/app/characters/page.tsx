// Characters: every tracked character with its stats, to search, filter and rank.
// This is where the market will hook in: each row opens the character's own page.

import Link from "next/link";
import { CharacterCard } from "../../components/card/CharacterCard";
import { CLASS_COLOR, FACTION_EMBLEM, RULESET_LABEL, toCardData } from "../../components/card/card";
import { Chips, pageHref, type Params } from "../../components/site/Chips";
import styles from "../../components/site/site.module.css";
import { currentUser } from "../../lib/auth/currentUser";
import { prisma } from "../../lib/db";
import { formatCoins } from "../../lib/game/rules";
import { characterBoard, CLASS_NAMES, cleanFilters, matchingGuilds, PERIODS, type Period, type Stat, STATS } from "../../lib/leaderboards";

export const metadata = { title: "Characters · WoW Forever Cards" };
export const dynamic = "force-dynamic";

const PER_PAGE = 50;
const REGION_OPTIONS = [["", "All regions"], ["us", "US"], ["eu", "EU"], ["kr", "KR"], ["tw", "TW"]] as const;
const RULESET_OPTIONS = [["", "All rulesets"], ...Object.entries(RULESET_LABEL)] as const;
const FACTION_OPTIONS = [["", "Both factions"], ["ALLIANCE", "Alliance"], ["HORDE", "Horde"]] as const;
const CLASS_OPTIONS = [["", "All classes"], ...CLASS_NAMES.map((c) => [c, c] as const)] as const;

export default async function Characters({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const user = await currentUser();
  const stat: Stat = params.stat && params.stat in STATS ? (params.stat as Stat) : "level";
  const period: Period = params.period && params.period in PERIODS ? (params.period as Period) : "now";
  const filters = cleanFilters(params);
  const page = Math.max(0, Math.min(1000, Number(params.page) || 0));
  const gain = period !== "now";

  // One extra row tells whether there is a next page.
  const rows = await characterBoard(prisma, stat, period, filters, { page, perPage: PER_PAGE + 1 });
  const hasNext = rows.length > PER_PAGE;
  const shown = rows.slice(0, PER_PAGE);
  const mine = user
    ? new Map(
        (
          await prisma.collectedCard.findMany({
            where: { userId: user.id, characterId: { in: shown.map((r) => r.id) } },
            select: { characterId: true, count: true },
          })
        ).map((c) => [c.characterId, c.count]),
      )
    : new Map<number, number>();

  const prices = new Map(
    (
      await prisma.listing.groupBy({
        by: ["characterId"],
        where: { status: "ACTIVE", characterId: { in: shown.map((r) => r.id) } },
        _min: { price: true },
      })
    ).map((g) => [g.characterId, g._min.price!]),
  );

  const guilds = filters.q && !filters.guild ? await matchingGuilds(prisma, filters.q) : [];
  const guildCount = filters.guild
    ? await prisma.character.count({ where: { guild: { equals: filters.guild, mode: "insensitive" }, missingSince: null } })
    : 0;

  // Cards (the default) or a ranked list.
  const listView = params.view === "list";
  const full = listView ? new Map() : new Map((await prisma.character.findMany({ where: { id: { in: shown.map((r) => r.id) } } })).map((c) => [c.id, c]));

  const base: Params = { stat: params.stat, period: params.period, view: params.view, ...filters };
  const path = "/characters";

  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Characters</h1>
      <p className={styles.lead}>
        Every character in the packs, with their stats. Search by name or guild, and rank them by what they have now, or by
        what they gained this week, this month or all time. Click a character to see its card.
        {!user && " No login needed to look around."}
      </p>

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
          placeholder="Search by name or guild"
          aria-label="Search by name or guild"
        />
        <button className={`${styles.button} ${styles.secondary}`} type="submit">
          Search
        </button>
      </form>

      {guilds.length > 0 && (
        <nav className={styles.toolbar} aria-label="Guilds">
          <span className={styles.muted}>Show a whole guild:</span>
          {guilds.map((g) => (
            <Link key={g.guild} className={styles.chip} href={pageHref(path, base, { guild: g.guild, q: undefined, page: undefined })}>
              &lt;{g.guild}&gt; · {g.members}
            </Link>
          ))}
        </nav>
      )}
      {filters.guild && (
        <div className={styles.guildBanner}>
          <h2 className={styles.panelTitle} style={{ margin: 0 }}>
            &lt;{filters.guild}&gt;
          </h2>
          <span className={styles.muted}>{guildCount} cards</span>
          <Link className={`${styles.chip} ${styles.chipActive}`} href={pageHref(path, base, { guild: undefined, page: undefined })}>
            Clear guild ×
          </Link>
        </div>
      )}
      <Chips
        path={path}
        params={base}
        name="view"
        value={listView ? "list" : ""}
        options={[
          ["", "Cards"],
          ["list", "List"],
        ]}
      />
      <Chips
        path={path}
        params={base}
        name="stat"
        value={stat === "level" ? "" : stat}
        options={(Object.keys(STATS) as Stat[]).map((k) => [k === "level" ? "" : k, STATS[k].label])}
      />
      <Chips
        path={path}
        params={base}
        name="period"
        value={period === "now" ? "" : period}
        options={(Object.keys(PERIODS) as Period[]).map((k) => [k === "now" ? "" : k, PERIODS[k].label])}
      />
      <div className={styles.filterRow}>
        <Chips path={path} params={base} name="region" value={filters.region ?? ""} options={REGION_OPTIONS} />
        <Chips path={path} params={base} name="ruleset" value={filters.ruleset ?? ""} options={RULESET_OPTIONS} />
        <Chips path={path} params={base} name="faction" value={filters.faction ?? ""} options={FACTION_OPTIONS} />
        <Chips path={path} params={base} name="className" value={filters.className ?? ""} options={CLASS_OPTIONS} />
        <Chips
          path={path}
          params={base}
          name="ghost"
          value={filters.ghost ?? ""}
          options={[
            ["", "Active characters"],
            ["1", "Ghosts"],
          ]}
        />
      </div>

      {!listView && (
        <div className={styles.collectionBox}>
          {shown.length === 0 && <p className={styles.muted}>{gain ? "No gains recorded for this view yet." : "No characters match."}</p>}
          <div className={styles.cards}>
            {shown.map((r) => {
              const c = full.get(r.id);
              if (!c) return null;
              return (
                <Link key={r.id} href={`/characters/${r.id}`} scroll={false} className={`${styles.cardSlot} ${styles.fluidSlot}`}>
                  {mine.get(r.id) && (
                    <span className={styles.count} title={`You have ${mine.get(r.id)}`}>
                      ×{mine.get(r.id)}
                    </span>
                  )}
                  <CharacterCard card={toCardData(c)} />
                  <span className={styles.obtained}>
                    {r.levelWeek > 0 ? <span className={styles.gainText}>+{r.levelWeek} lvl this week</span> : "No levels this week"}
                    {(stat !== "level" || gain) && ` · ${gain ? "+" : ""}${r.value.toLocaleString("en-US")} ${STATS[stat].label.toLowerCase()}`}
                    {prices.has(r.id) && ` · from ${formatCoins(prices.get(r.id)!)}`}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {listView && (
      <ol className={styles.board} start={page * PER_PAGE + 1}>
        {shown.length === 0 && (
          <li className={styles.boardEmpty}>
            {filters.ghost
              ? "No ghosts yet. A character becomes a ghost when it disappears from the armory."
              : gain
                ? "No gains recorded for this view yet. Gains show up after a few daily refreshes."
                : "No characters match."}
          </li>
        )}
        {shown.map((r, i) => (
          <li key={r.id}>
            <Link href={`/characters/${r.id}`} scroll={false} className={`${styles.boardRow} ${styles.boardLink}`}>
              <span className={`${styles.rank} ${page === 0 && i < 3 ? styles.rankTop : ""}`}>{page * PER_PAGE + i + 1}</span>
              {r.portraitUrl ? (
                <img className={styles.boardAvatar} src={r.portraitUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
              ) : (
                <span className={styles.boardAvatar} />
              )}
              <span className={styles.boardName}>
                <span style={{ color: CLASS_COLOR[r.className] }}>
                  {r.name} {r.surname ?? ""}
                  {r.ownerId && <span className={styles.tagPill}>Player</span>}
                  {mine.get(r.id) && <span className={`${styles.tagPill} ${styles.tagMine}`}>You have ×{mine.get(r.id)}</span>}
                  {r.levelWeek > 0 && (
                    <span className={`${styles.tagPill} ${styles.tagGain}`} title="Levels gained in the last 7 days">
                      +{r.levelWeek} lvl this week
                    </span>
                  )}
                  {prices.has(r.id) && <span className={styles.tagPill}>For sale from {formatCoins(prices.get(r.id)!)}</span>}
                </span>
                <small>
                  {r.level} {r.race} {r.className}
                  {r.guild && ` · <${r.guild}>`} · {r.region.toUpperCase()}{" "}
                  {RULESET_LABEL[r.ruleset as keyof typeof RULESET_LABEL]}
                </small>
              </span>
              <img className={styles.boardFaction} src={FACTION_EMBLEM[r.faction]} alt={r.faction === "HORDE" ? "Horde" : "Alliance"} />
              <span className={styles.boardValue}>
                {gain && "+"}
                {r.value.toLocaleString("en-US")}
                <small> {STATS[stat].label.toLowerCase()}</small>
              </span>
            </Link>
          </li>
        ))}
      </ol>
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
