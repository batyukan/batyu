// Leaderboards: players by their collections, characters by their stats and gains.

import Link from "next/link";
import { CLASS_COLOR, FACTION_EMBLEM, RULESET_LABEL } from "../../components/card/card";
import styles from "../../components/site/site.module.css";
import { currentUser } from "../../lib/auth/currentUser";
import { prisma } from "../../lib/db";
import {
  characterBoard,
  cleanFilters,
  PERIODS,
  type Period,
  PLAYER_BOARDS,
  type PlayerBoard,
  playerBoard,
  type Stat,
  STATS,
} from "../../lib/leaderboards";

export const metadata = { title: "Leaderboards · WoW Forever Cards" };
export const dynamic = "force-dynamic";

type Params = Record<string, string | undefined>;

const REGION_OPTIONS = [["", "All regions"], ["us", "US"], ["eu", "EU"], ["kr", "KR"], ["tw", "TW"]] as const;
const RULESET_OPTIONS = [["", "All rulesets"], ...Object.entries(RULESET_LABEL)] as const;
const FACTION_OPTIONS = [["", "Both factions"], ["ALLIANCE", "Alliance"], ["HORDE", "Horde"]] as const;

const pick = <T extends string>(value: string | undefined, options: Record<T, unknown>, fallback: T): T =>
  value && value in options ? (value as T) : fallback;

function href(params: Params, change: Params) {
  const merged = { ...params, ...change };
  const q = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => !!e[1]));
  return `/leaderboards${q.size ? `?${q}` : ""}`;
}

function Chips({ params, name, options, value }: { params: Params; name: string; options: readonly (readonly [string, string])[]; value: string }) {
  return (
    <nav className={styles.toolbar} style={{ marginBottom: 12 }}>
      {options.map(([key, label]) => (
        <Link
          key={key}
          href={href(params, { [name]: key || undefined })}
          className={`${styles.chip} ${key === value ? styles.chipActive : ""}`}
          aria-current={key === value ? "true" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

export default async function Leaderboards({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const user = await currentUser();
  const tab = params.tab === "players" ? "players" : "characters";

  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Leaderboards</h1>
      <p className={styles.lead}>
        Character gains are measured from the daily snapshots the site takes of every tracked character.
      </p>
      <Chips
        params={{}}
        name="tab"
        value={tab}
        options={[
          ["characters", "Characters"],
          ["players", "Players"],
        ]}
      />
      {tab === "players" ? <Players params={params} me={user?.id} /> : <Characters params={params} />}
    </main>
  );
}

async function Players({ params, me }: { params: Params; me?: number }) {
  const board = pick<PlayerBoard>(params.board, PLAYER_BOARDS, "cards");
  const rows = await playerBoard(prisma, board);
  const unit = PLAYER_BOARDS[board].unit;
  return (
    <>
      <Chips
        params={{ tab: "players" }}
        name="board"
        value={board === "cards" ? "" : board}
        options={(Object.keys(PLAYER_BOARDS) as PlayerBoard[]).map((k) => [k === "cards" ? "" : k, PLAYER_BOARDS[k].label])}
      />
      <ol className={styles.board}>
        {rows.length === 0 && <li className={styles.boardEmpty}>Nobody here yet.</li>}
        {rows.map((r, i) => (
          <li key={`${r.userId}-${i}`} className={`${styles.boardRow} ${r.userId === me ? styles.boardMe : ""}`}>
            <span className={styles.rank}>{i + 1}</span>
            <span className={styles.boardName}>
              {r.battletag.split("#")[0]}
              {r.characterName && (
                <small style={{ color: CLASS_COLOR[r.className ?? ""] }}>
                  {r.characterName} {r.characterSurname ?? ""}
                </small>
              )}
            </span>
            <span className={styles.boardValue}>
              {r.value.toLocaleString("en-US")} <small>{unit}</small>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

async function Characters({ params }: { params: Params }) {
  const stat = pick<Stat>(params.stat, STATS, "level");
  const period = pick<Period>(params.period, PERIODS, "now");
  const filters = cleanFilters(params);
  const rows = await characterBoard(prisma, stat, period, filters);
  const base: Params = { stat: params.stat, period: params.period, ...filters };
  const gain = period !== "now";

  return (
    <>
      <Chips
        params={base}
        name="stat"
        value={stat === "level" ? "" : stat}
        options={(Object.keys(STATS) as Stat[]).map((k) => [k === "level" ? "" : k, STATS[k].label])}
      />
      <Chips
        params={base}
        name="period"
        value={period === "now" ? "" : period}
        options={(Object.keys(PERIODS) as Period[]).map((k) => [k === "now" ? "" : k, PERIODS[k].label])}
      />
      <div className={styles.filterRow}>
        <Chips params={base} name="region" value={filters.region ?? ""} options={REGION_OPTIONS} />
        <Chips params={base} name="ruleset" value={filters.ruleset ?? ""} options={RULESET_OPTIONS} />
        <Chips params={base} name="faction" value={filters.faction ?? ""} options={FACTION_OPTIONS} />
      </div>
      <ol className={styles.board}>
        {rows.length === 0 && (
          <li className={styles.boardEmpty}>
            {gain ? "No gains recorded yet for this view. Gains appear after a few daily refreshes." : "No characters match."}
          </li>
        )}
        {rows.map((r, i) => (
          <li key={r.id} className={styles.boardRow}>
            <span className={styles.rank}>{i + 1}</span>
            {r.portraitUrl ? (
              <img className={styles.boardAvatar} src={r.portraitUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
            ) : (
              <span className={styles.boardAvatar} />
            )}
            <span className={styles.boardName}>
              <span style={{ color: CLASS_COLOR[r.className] }}>
                {r.name} {r.surname ?? ""}
              </span>
              <small>
                {r.level} {r.race} {r.className}
                {r.guild && ` · <${r.guild}>`} · {r.region.toUpperCase()} {RULESET_LABEL[r.ruleset as keyof typeof RULESET_LABEL]}
              </small>
            </span>
            <img className={styles.boardFaction} src={FACTION_EMBLEM[r.faction]} alt={r.faction === "HORDE" ? "Horde" : "Alliance"} />
            <span className={styles.boardValue}>
              {gain && "+"}
              {r.value.toLocaleString("en-US")}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
