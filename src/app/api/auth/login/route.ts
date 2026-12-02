// Starts Battle.net login: /api/auth/login?region=eu&ref=CODE

import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, isRegion, OAUTH_COOKIE } from "../../../../lib/auth/battlenet";
import { normalizeReferralCode } from "../../../../lib/game/rules";

export async function GET(req: NextRequest) {
  const region = req.nextUrl.searchParams.get("region");
  if (!isRegion(region)) return NextResponse.redirect(new URL("/?error=region", req.url));
  const ref = normalizeReferralCode(req.nextUrl.searchParams.get("ref"));
  const state = randomBytes(16).toString("base64url");

  const res = NextResponse.redirect(authorizeUrl(state, req.nextUrl.origin));
  // Remembered for the trip to Battle.net and back; the state guards against forged logins.
  res.cookies.set(OAUTH_COOKIE, JSON.stringify({ state, region, ref }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });
  return res;
}
