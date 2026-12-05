// Leaderboards for players (collections) and characters (current stats and gains from daily snapshots).
// Each board is one SQL query returning the top rows.

import { Prisma, type PrismaClient } from "@prisma/client";

export const TOP = 50;

// ---- Players ----

export const PLAYER_BOARDS = {
  cards: { label: "Most cards", unit: "cards" },
  unique: { label: "Most different characters", unit: "characters" },
  packs: { label: "Most packs opened", unit: "packs" },
  referrals: { label: "Most friends invited", unit: "friends" },
  copies: { label: "Most copies of one card", unit: "copies" },
  own: { label: "Most copies of own character", unit: "copies" },
  sellers: { label: "Top sellers", unit: "silver earned" },
} as const;

export type PlayerBoard = keyof typeof PLAYER_BOARDS;

export type PlayerRow = {
  userId: number;
  battletag: string;
  value: number;
  // For the copies boards: the character those copies are of.
  characterName?: string | null;
  characterSurname?: string | null;
  className?: string | null;
};

export async function playerBoard(db: PrismaClient, board: PlayerBoard): Promise<PlayerRow[]> {
  const rows = await db.$queryRaw<PlayerRow[]>(playerQuery(board));
  return rows.map((r) => ({ ...r, value: Number(r.value) }));
}

function playerQuery(board: PlayerBoard): Prisma.Sql {
  switch (board) {
    case "cards":
    case "unique":
      return Prisma.sql`
        SELECT u.id AS "userId", u.battletag, ${board === "cards" ? Prisma.sql`SUM(cc.count)` : Prisma.sql`COUNT(*)`} AS value
        FROM "CollectedCard" cc JOIN "User" u ON u.id = cc."userId"
        GROUP BY u.id ORDER BY value DESC, u.id LIMIT ${TOP}`;
    case "packs":
      return Prisma.sql`
        SELECT id AS "userId", battletag, "packsOpened" AS value FROM "User"
        WHERE "packsOpened" > 0 ORDER BY value DESC, id LIMIT ${TOP}`;
    case "referrals":
      return Prisma.sql`
        SELECT u.id AS "userId", u.battletag, COUNT(*) AS value
        FROM "User" f JOIN "User" u ON u.id = f."referredById"
        GROUP BY u.id ORDER BY value DESC, u.id LIMIT ${TOP}`;
    case "sellers":
      return Prisma.sql`
        SELECT u.id AS "userId", u.battletag, SUM(l.payout) AS value
        FROM "Listing" l JOIN "User" u ON u.id = l."sellerId"
        WHERE l.status = 'SOLD'
        GROUP BY u.id ORDER BY value DESC, u.id LIMIT ${TOP}`;
    case "copies":
    case "own":
      return Prisma.sql`
        SELECT u.id AS "userId", u.battletag, cc.count AS value,
          c.name AS "characterName", c.surname AS "characterSurname", c."className"
        FROM "CollectedCard" cc
        JOIN "User" u ON u.id = cc."userId"
        JOIN "Character" c ON c.id = cc."characterId"
        WHERE cc.count > 1 ${board === "own" ? Prisma.sql`AND c."ownerId" = cc."userId"` : Prisma.empty}
        ORDER BY value DESC, cc."firstObtainedAt" LIMIT ${TOP}`;
  }
}

// ---- Characters ----

export const STATS = {
  level: { label: "Level", column: "level" },
  gear: { label: "Gear score", column: "gearScore" },
  hk: { label: "Honorable kills", column: "honorableKills" },
} as const;

export type Stat = keyof typeof STATS;

// "now" ranks current values; the others rank how much a character gained in that period.
export const PERIODS = {
  now: { label: "Highest now", days: 0 },
  week: { label: "Gained this week", days: 7 },
  month: { label: "Gained this month", days: 30 },
  all: { label: "Gained all time", days: null },
} as const;

export type Period = keyof typeof PERIODS;

export type CharacterFilters = {
  region?: string;
  ruleset?: string;
  faction?: string;
  className?: string;
  // Part of a name or guild ("tommy", "diamond", "veil of ruin").
  q?: string;
  // Exact guild name (case-insensitive), from a guild link or chip.
  guild?: string;
  // "1": only ghosts (characters gone from the armory). Otherwise ghosts are left out.
  ghost?: string;
};

export const CLASS_NAMES = ["Druid", "Hunter", "Mage", "Paladin", "Priest", "Rogue", "Shaman", "Warlock", "Warrior"];

export type CharacterRow = {
  id: number;
  name: string;
  surname: string | null;
  guild: string | null;
  race: string;
  className: string;
  faction: "ALLIANCE" | "HORDE";
  region: string;
  ruleset: string;
  level: number;
  portraitUrl: string | null;
  ownerId: number | null;
  value: number;
  // Levels gained over the last 7 days (0 until a week of daily snapshots exists).
  levelWeek: number;
};

const REGIONS = ["us", "eu", "kr", "tw"];
const RULESETS = ["PVE", "PVP", "RP_PVE", "RP_PVP"];
const FACTIONS = ["ALLIANCE", "HORDE"];

// Only known values reach the query; anything else is ignored.
export function cleanFilters(f: CharacterFilters): CharacterFilters {
  return {
    region: f.region && REGIONS.includes(f.region) ? f.region : undefined,
    ruleset: f.ruleset && RULESETS.includes(f.ruleset) ? f.ruleset : undefined,
    faction: f.faction && FACTIONS.includes(f.faction) ? f.faction : undefined,
    className: f.className && CLASS_NAMES.includes(f.className) ? f.className : undefined,
    guild: typeof f.guild === "string" && f.guild.trim() ? f.guild.trim().slice(0, 60) : undefined,
    q: typeof f.q === "string" && f.q.trim() ? f.q.trim().slice(0, 40) : undefined,
    ghost: f.ghost === "1" ? "1" : undefined,
  };
}

export async function characterBoard(
  db: PrismaClient,
  stat: Stat,
  period: Period,
  filters: CharacterFilters,
  { page = 0, perPage = TOP, now = new Date() }: { page?: number; perPage?: number; now?: Date } = {},
): Promise<CharacterRow[]> {
  const f = cleanFilters(filters);
  const where = [f.ghost ? Prisma.sql`c."missingSince" IS NOT NULL` : Prisma.sql`c."missingSince" IS NULL`];
  if (f.region) where.push(Prisma.sql`c.region = ${f.region}::"Region"`);
  if (f.ruleset) where.push(Prisma.sql`c.ruleset = ${f.ruleset}::"Ruleset"`);
  if (f.faction) where.push(Prisma.sql`c.faction = ${f.faction}::"Faction"`);
  if (f.className) where.push(Prisma.sql`c."className" = ${f.className}`);
  if (f.guild) where.push(Prisma.sql`LOWER(c.guild) = LOWER(${f.guild})`);
  if (f.q) {
    const like = `%${f.q.replace(/[\\%_]/g, "\\$&")}%`;
    where.push(Prisma.sql`((c.name || ' ' || COALESCE(c.surname, '')) ILIKE ${like} OR COALESCE(c.guild, '') ILIKE ${like})`);
  }
  const limit = Prisma.sql`LIMIT ${perPage} OFFSET ${Math.max(0, page) * perPage}`;
  const col = Prisma.raw(`"${STATS[stat].column}"`);
  const fields = Prisma.sql`c.id, c.name, c.surname, c.guild, c.race, c."className", c.faction, c.region, c.ruleset, c.level, c."portraitUrl", c."ownerId"`;
  // Level a week ago: the first snapshot from the last 7 days.
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const levelWeek = Prisma.sql`COALESCE(c.level - (
    SELECT level FROM "CharacterSnapshot" WHERE "characterId" = c.id AND day >= ${weekAgo}::date ORDER BY day ASC LIMIT 1
  ), 0) AS "levelWeek"`;

  let rows: CharacterRow[];
  if (period === "now") {
    rows = await db.$queryRaw<CharacterRow[]>`
      SELECT ${fields}, ${levelWeek}, c.${col} AS value FROM "Character" c
      WHERE ${Prisma.join(where, " AND ")}
      ORDER BY value DESC, c.id ${limit}`;
  } else {
    // Gain = current value minus the first snapshot inside the period.
    const days = PERIODS[period].days;
    const since = days === null ? new Date(0) : new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    rows = await db.$queryRaw<CharacterRow[]>`
      SELECT ${fields}, ${levelWeek}, c.${col} - s.${col} AS value FROM "Character" c
      JOIN LATERAL (
        SELECT ${col} FROM "CharacterSnapshot"
        WHERE "characterId" = c.id AND day >= ${since}::date
        ORDER BY day ASC LIMIT 1
      ) s ON true
      WHERE ${Prisma.join(where, " AND ")} AND c.${col} - s.${col} > 0
      ORDER BY value DESC, c.id ${limit}`;
  }
  return rows.map((r) => ({ ...r, value: Number(r.value), levelWeek: Number(r.levelWeek) }));
}

// Guild names matching a search, with member counts, for the "show this guild" chips.
export async function matchingGuilds(db: PrismaClient, q: string, limit = 6) {
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await db.$queryRaw<{ guild: string; members: bigint }[]>`
    SELECT guild, COUNT(*) AS members FROM "Character"
    WHERE guild ILIKE ${like} AND "missingSince" IS NULL
    GROUP BY guild ORDER BY members DESC LIMIT ${limit}`;
  return rows.map((r) => ({ guild: r.guild, members: Number(r.members) }));
}
