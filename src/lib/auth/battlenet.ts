// Battle.net login (OAuth authorization code flow) and the logged-in player's character list.
//
// Needs, on the server that hosts the site:
// - BNET_CLIENT_ID and BNET_CLIENT_SECRET from https://develop.battle.net
// - APP_URL, the site's address, so the redirect URI is APP_URL + /api/auth/callback.
//   That exact URI must be added to the client's Redirect URLs on develop.battle.net.

import type { Region } from "../blizzard/client";
import { characterSlug } from "../blizzard/mapping";

const AUTHORIZE_URL = "https://oauth.battle.net/authorize";
const TOKEN_URL = "https://oauth.battle.net/token";
const USERINFO_URL = "https://oauth.battle.net/userinfo";
const PROFILE_NAMESPACE = process.env.BNET_PROFILE_NAMESPACE ?? "profile-forever-{region}";

// Holds the login state, region and invite code during the trip to Battle.net and back.
export const OAUTH_COOKIE = "oauth_login";

export const REGIONS: { id: Region; label: string }[] = [
  { id: "us", label: "Americas" },
  { id: "eu", label: "Europe" },
  { id: "kr", label: "Korea" },
  { id: "tw", label: "Taiwan" },
];

export const isRegion = (r: unknown): r is Region => REGIONS.some((x) => x.id === r);

// The site's public address: APP_URL, else the production domain Vercel provides, else the request's own.
export const appUrl = (origin: string) =>
  process.env.APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : origin);

export const redirectUri = (origin: string) => `${appUrl(origin)}/api/auth/callback`;

export function authorizeUrl(state: string, origin: string): string {
  const id = process.env.BNET_CLIENT_ID;
  if (!id) throw new Error("BNET_CLIENT_ID is not set");
  const params = new URLSearchParams({
    client_id: id,
    response_type: "code",
    scope: "openid wow.profile",
    state,
    redirect_uri: redirectUri(origin),
  });
  return `${AUTHORIZE_URL}?${params}`;
}

// Swaps the code Battle.net sends back for the player's access token.
export async function exchangeCode(code: string, origin: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const id = process.env.BNET_CLIENT_ID;
  const secret = process.env.BNET_CLIENT_SECRET;
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
  // As in the data client: without a local secret, a proxy may add the Authorization header.
  if (id && secret) headers.Authorization = "Basic " + Buffer.from(`${id}:${secret}`).toString("base64");
  const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri(origin) });
  const res = await fetchImpl(TOKEN_URL, { method: "POST", headers, body: body.toString() });
  if (!res.ok) throw new Error(`Battle.net login failed: ${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

export async function getUserInfo(token: string, fetchImpl: typeof fetch = fetch) {
  const res = await fetchImpl(USERINFO_URL, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Battle.net user info failed: ${res.status}`);
  const json = (await res.json()) as { sub?: string | number; id?: number; battletag?: string };
  const battlenetId = String(json.sub ?? json.id ?? "");
  if (!battlenetId) throw new Error("Battle.net user info had no account id");
  return { battlenetId, battletag: json.battletag ?? "Adventurer" };
}

// Only the fields we use; the API sends more.
export interface AccountProfileResponse {
  wow_accounts?: {
    characters?: {
      character?: { href?: string };
      name?: string;
      surname?: string;
      // Guild rosters send this; the account list may too.
      slug?: string;
      level?: number;
    }[];
  }[];
}

export type AccountCharacter = { name: string; level: number; slugs: string[] };

// The slugs to try for one character on the account. WoW Forever has no realms, so the link's last
// path segment should be the slug ("tommy-diamondhorn"); the name is the fallback.
export function slugCandidates(c: { character?: { href?: string }; name?: string; surname?: string; slug?: string }): string[] {
  const out: string[] = [];
  if (c.slug) out.push(c.slug.toLowerCase());
  const href = c.character?.href;
  if (href) {
    const path = new URL(href).pathname.split("/character/")[1];
    if (path && !path.includes("/")) out.push(decodeURIComponent(path).toLowerCase());
  }
  // Never the first name alone when there's a surname: that could be someone else's character.
  if (c.name) out.push(characterSlug(c.surname ? `${c.name} ${c.surname}` : c.name));
  return [...new Set(out)];
}

// The WoW Forever characters on the logged-in player's account in one region.
export async function getAccountCharacters(
  token: string,
  region: Region,
  fetchImpl: typeof fetch = fetch,
): Promise<AccountCharacter[]> {
  const ns = PROFILE_NAMESPACE.replace("{region}", region);
  const url = `https://${region}.api.blizzard.com/profile/user/wow?namespace=${encodeURIComponent(ns)}&locale=en_US`;
  const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } });
  // 404: no WoW Forever characters in this region.
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Battle.net account profile failed: ${res.status}`);
  const json = (await res.json()) as AccountProfileResponse;
  return (json.wow_accounts ?? [])
    .flatMap((a) => a.characters ?? [])
    .map((c) => ({ name: c.name ?? "?", level: c.level ?? 0, slugs: slugCandidates(c) }))
    .filter((c) => c.slugs.length > 0);
}
