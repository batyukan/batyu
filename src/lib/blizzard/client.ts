// Minimal Battle.net API client for WoW Forever character data.
// Uses the client-credentials flow; the token is cached until shortly before it expires.
//
// WoW Forever has no realms. A character is addressed by region plus a slug made of
// first name and surname ("tommy-diamondhorn"), and carries a ruleset (PvP, Normal,
// Roleplay, Roleplay PvP) instead of a realm type.

export type Region = "us" | "eu" | "kr" | "tw";

const TOKEN_URL = "https://oauth.battle.net/token";

// "{region}" is replaced with us, eu, kr or tw. Confirmed against the live API in Dec 2026.
const PROFILE_NAMESPACE = process.env.BNET_PROFILE_NAMESPACE ?? "profile-forever-{region}";
// Item data. WoW Forever's own static namespace is versioned ("static-1.60.1_70399-forever-us")
// and is read from each item's link; it lacks many items, so Classic Era's is the fallback.
const STATIC_FALLBACK_NAMESPACE = process.env.BNET_STATIC_FALLBACK_NAMESPACE ?? "static-classic1x-{region}";

let cachedToken: { value: string; expiresAt: number } | null = null;
// Calls made at the same time share one token request.
let pendingToken: Promise<string> | null = null;

export class NotFoundError extends Error {}

export async function getAccessToken(fetchImpl: typeof fetch = fetch): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  pendingToken ??= requestToken(fetchImpl).finally(() => {
    pendingToken = null;
  });
  return pendingToken;
}

async function requestToken(fetchImpl: typeof fetch): Promise<string> {
  const id = process.env.BNET_CLIENT_ID;
  const secret = process.env.BNET_CLIENT_SECRET;
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
  // With both values set (local dev), send them as Basic auth. Without them, we assume a proxy
  // adds the Authorization header to requests for oauth.battle.net, as a Claude cloud
  // environment's Network secret does, so the secret never sits in this process.
  if (id && secret) {
    headers.Authorization = "Basic " + Buffer.from(`${id}:${secret}`).toString("base64");
  }
  const res = await fetchImpl(TOKEN_URL, { method: "POST", headers, body: "grant_type=client_credentials" });
  if (!res.ok) {
    const hint = id && secret ? "" : " (BNET_CLIENT_ID/BNET_CLIENT_SECRET are unset and no proxy added credentials)";
    throw new Error(`Battle.net token request failed: ${res.status}${hint}`);
  }
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
  return cachedToken.value;
}

const ns = (template: string, region: Region) => template.replace("{region}", region);

async function get<T>(region: Region, path: string, namespace: string, fetchImpl: typeof fetch = fetch): Promise<T> {
  const token = await getAccessToken(fetchImpl);
  const url = `https://${region}.api.blizzard.com${path}?namespace=${encodeURIComponent(ns(namespace, region))}&locale=en_US`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 404) throw new NotFoundError(path);
    // Back off on rate limits (Blizzard allows about 36,000 calls an hour per client)
    // and on the occasional server error.
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    if (!res.ok) throw new Error(`Battle.net ${path} failed: ${res.status}`);
    return (await res.json()) as T;
  }
}

const charPath = (slug: string) => `/profile/wow/character/${encodeURIComponent(slug)}`;

// Only the fields we use are typed; the API returns more.
export interface ProfileResponse {
  id: number;
  name: string;
  surname?: string;
  level: number;
  faction: { type: "ALLIANCE" | "HORDE" };
  race: { name: string };
  character_class: { name: string };
  guild?: { name: string; slug?: string };
  ruleset?: { id: number; name: string };
  last_login_timestamp?: number;
}

export interface EquippedItem {
  item?: { id: number; key?: { href: string } };
  slot: { type: string };
  quality: { type: string };
  // Item level. The equipment endpoint doesn't send it; we fill it in from item data.
  level?: { value: number };
  requirements?: { level?: { value: number } };
  inventory_type?: { type: string };
}

export interface EquipmentResponse {
  equipped_items?: EquippedItem[];
}

export interface PvpSummaryResponse {
  honorable_kills?: number;
  pvp_rank?: number;
}

export interface MediaResponse {
  assets?: { key: string; value: string }[];
}

export interface SpecializationsResponse {
  specialization_groups?: {
    is_active?: boolean;
    specializations?: { specialization_name: string; spent_points?: number }[];
  }[];
}

export interface ItemResponse {
  level?: number;
  required_level?: number;
}

export interface GuildRosterResponse {
  members?: { character: { slug?: string; name: string; surname?: string; level: number } }[];
}

// WoW Forever guilds have no realm either: /data/wow/guild/{guild-slug}/roster.
export const getGuildRoster = (region: Region, guildSlug: string, f?: typeof fetch) =>
  get<GuildRosterResponse>(region, `/data/wow/guild/${encodeURIComponent(guildSlug)}/roster`, PROFILE_NAMESPACE, f);

export const getProfile = (region: Region, slug: string, f?: typeof fetch) =>
  get<ProfileResponse>(region, charPath(slug), PROFILE_NAMESPACE, f);

export const getEquipment = (region: Region, slug: string, f?: typeof fetch) =>
  get<EquipmentResponse>(region, charPath(slug) + "/equipment", PROFILE_NAMESPACE, f);

export const getPvpSummary = (region: Region, slug: string, f?: typeof fetch) =>
  get<PvpSummaryResponse>(region, charPath(slug) + "/pvp-summary", PROFILE_NAMESPACE, f);

export const getMedia = (region: Region, slug: string, f?: typeof fetch) =>
  get<MediaResponse>(region, charPath(slug) + "/character-media", PROFILE_NAMESPACE, f);

export const getSpecializations = (region: Region, slug: string, f?: typeof fetch) =>
  get<SpecializationsResponse>(region, charPath(slug) + "/specializations", PROFILE_NAMESPACE, f);

// Item levels never change, so they're cached for the life of the process.
const itemLevelCache = new Map<string, number | null>();

async function lookupItemLevel(region: Region, item: EquippedItem, f?: typeof fetch): Promise<number | null> {
  const id = item.item?.id;
  if (!id) return null;
  const foreverNs = item.item?.key?.href ? new URL(item.item.key.href).searchParams.get("namespace") : null;
  for (const namespace of [foreverNs, STATIC_FALLBACK_NAMESPACE]) {
    if (!namespace) continue;
    try {
      const data = await get<ItemResponse>(region, `/data/wow/item/${id}`, namespace, f);
      // Taken as given, even level 1 (PvP insignias): aotc.gg scores those as 0 too.
      if (data.level && data.level >= (data.required_level ?? 0)) return data.level;
    } catch (e) {
      if (!(e instanceof NotFoundError)) throw e;
    }
  }
  return null;
}

// Item level of one equipped item. When Blizzard has no item data (WoW Forever's own items,
// such as random-suffix versions), it is estimated as required level + 5, the usual gap for
// Classic gear below raid level.
export async function itemLevel(region: Region, item: EquippedItem, f?: typeof fetch): Promise<number | null> {
  const key = `${region}:${item.item?.id}`;
  let level = itemLevelCache.get(key);
  if (level === undefined) {
    level = await lookupItemLevel(region, item, f);
    itemLevelCache.set(key, level);
  }
  if (level != null) return level;
  const req = item.requirements?.level?.value;
  return req ? req + 5 : null;
}

const COSMETIC_SLOTS = new Set(["SHIRT", "TABARD", "AMMO"]);

// Equipment with each item's level filled in.
export async function getEquipmentWithLevels(region: Region, slug: string, f?: typeof fetch) {
  const equipment = await getEquipment(region, slug, f);
  const raw = equipment.equipped_items ?? [];
  const levels = await Promise.all(raw.map((i) => itemLevel(region, i, f)));
  // An item with no item data and no required level (some new WoW Forever items)
  // gets the average of the character's other gear rather than counting as 0.
  const known = raw
    .map((i, n) => (COSMETIC_SLOTS.has(i.slot.type) ? null : levels[n]))
    .filter((l): l is number => l != null);
  const fallback = known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null;
  const items = raw.map((i, n) => {
    const level = levels[n] ?? (COSMETIC_SLOTS.has(i.slot.type) ? null : fallback);
    return level == null ? i : { ...i, level: { value: level } };
  });
  return { ...equipment, equipped_items: items };
}

// Test hook so each test starts without cached data.
export function resetTokenCache() {
  cachedToken = null;
  pendingToken = null;
  itemLevelCache.clear();
}
