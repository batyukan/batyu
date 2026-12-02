// Minimal Battle.net API client for WoW Forever character data.
// Uses the client-credentials flow; the token is cached until shortly before it expires.

export type Region = "us" | "eu" | "kr" | "tw";

const TOKEN_URL = "https://oauth.battle.net/token";

// WoW Forever's API namespaces aren't documented yet, so they are configurable.
// "{region}" is replaced with us, eu, kr or tw.
const PROFILE_NAMESPACE = process.env.BNET_PROFILE_NAMESPACE ?? "profile-classic1x-{region}";
const DYNAMIC_NAMESPACE = process.env.BNET_DYNAMIC_NAMESPACE ?? "dynamic-classic1x-{region}";

let cachedToken: { value: string; expiresAt: number } | null = null;

export class NotFoundError extends Error {}

export async function getAccessToken(fetchImpl: typeof fetch = fetch): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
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
    // Back off on rate limits (Blizzard allows about 36,000 calls an hour per client).
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    if (!res.ok) throw new Error(`Battle.net ${path} failed: ${res.status}`);
    return (await res.json()) as T;
  }
}

const charPath = (realmSlug: string, name: string) =>
  `/profile/wow/character/${encodeURIComponent(realmSlug)}/${encodeURIComponent(name.toLowerCase())}`;

// Only the fields we use are typed; the API returns more.
export interface ProfileResponse {
  name: string;
  level: number;
  faction: { type: "ALLIANCE" | "HORDE" };
  race: { name: string };
  character_class: { name: string };
  active_spec?: { name: string };
  realm: { slug: string; name: string };
  last_login_timestamp?: number;
  equipped_item_level?: number;
  average_item_level?: number;
}

export interface EquippedItem {
  slot: { type: string };
  quality: { type: string };
  level?: { value: number };
  inventory_type?: { type: string };
}

export interface EquipmentResponse {
  equipped_items?: EquippedItem[];
}

export interface PvpSummaryResponse {
  honorable_kills?: number;
}

export interface MediaResponse {
  assets?: { key: string; value: string }[];
}

export interface RealmResponse {
  name: string;
  slug: string;
  type: { type: string };
}

export const getProfile = (region: Region, realmSlug: string, name: string, f?: typeof fetch) =>
  get<ProfileResponse>(region, charPath(realmSlug, name), PROFILE_NAMESPACE, f);

export const getEquipment = (region: Region, realmSlug: string, name: string, f?: typeof fetch) =>
  get<EquipmentResponse>(region, charPath(realmSlug, name) + "/equipment", PROFILE_NAMESPACE, f);

export const getPvpSummary = (region: Region, realmSlug: string, name: string, f?: typeof fetch) =>
  get<PvpSummaryResponse>(region, charPath(realmSlug, name) + "/pvp-summary", PROFILE_NAMESPACE, f);

export const getMedia = (region: Region, realmSlug: string, name: string, f?: typeof fetch) =>
  get<MediaResponse>(region, charPath(realmSlug, name) + "/character-media", PROFILE_NAMESPACE, f);

export const getRealm = (region: Region, realmSlug: string, f?: typeof fetch) =>
  get<RealmResponse>(region, `/data/wow/realm/${encodeURIComponent(realmSlug)}`, DYNAMIC_NAMESPACE, f);

// Test hook so each test starts without a cached token.
export function resetTokenCache() {
  cachedToken = null;
}
