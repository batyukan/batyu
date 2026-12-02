// Battle.net sends the player back here after they log in.

import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode, getAccountCharacters, getUserInfo, isRegion, OAUTH_COOKIE } from "../../../../lib/auth/battlenet";
import { createSessionValue, SESSION_COOKIE, sessionCookieOptions } from "../../../../lib/auth/session";
import { prisma } from "../../../../lib/db";
import { findOrCreateUser, importAccountCharacters } from "../../../../lib/game/economy";

export async function GET(req: NextRequest) {
  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/?error=${reason}`, req.url));
    res.cookies.delete(OAUTH_COOKIE);
    return res;
  };

  let saved: { state?: string; region?: string; ref?: string | null } = {};
  try {
    saved = JSON.parse(req.cookies.get(OAUTH_COOKIE)?.value ?? "{}");
  } catch {}
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (req.nextUrl.searchParams.get("error")) return fail("cancelled");
  if (!code || !state || state !== saved.state || !isRegion(saved.region)) return fail("expired");
  const region = saved.region;

  let userId: number;
  let starters = 0;
  try {
    const token = await exchangeCode(code, req.nextUrl.origin);
    const info = await getUserInfo(token);
    const { user } = await findOrCreateUser(prisma, { ...info, region }, saved.ref ?? null);
    userId = user.id;
    // A failure here shouldn't block the login; their characters are picked up next time.
    try {
      const characters = await getAccountCharacters(token, region);
      starters = await importAccountCharacters(prisma, user.id, region, characters);
    } catch (e) {
      console.error("Couldn't load the account's characters:", (e as Error).message);
    }
  } catch (e) {
    console.error("Login failed:", (e as Error).message);
    return fail("login");
  }

  const res = NextResponse.redirect(new URL(starters ? `/?starters=${starters}` : "/", req.url));
  res.cookies.delete(OAUTH_COOKIE);
  res.cookies.set(SESSION_COOKIE, createSessionValue(userId), sessionCookieOptions);
  return res;
}
