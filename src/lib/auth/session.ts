// Login sessions: a signed cookie holding the player's id and an expiry.
// The signature (HMAC-SHA256 with SESSION_SECRET) stops anyone forging another player's cookie.

import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "session";
export const SESSION_DAYS = 30;

// SESSION_SECRET if set. Otherwise a key derived from the Battle.net client secret, so a host
// needs one secret fewer (changing the Battle.net secret then logs everyone out).
function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  const bnet = process.env.BNET_CLIENT_SECRET;
  if (!s && bnet) return createHmac("sha256", bnet).update("batyu-session-key").digest("base64url");
  throw new Error("SESSION_SECRET must be set to a random string of at least 32 characters");
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function createSessionValue(userId: number, now = Date.now()): string {
  const payload = `${userId}.${now + SESSION_DAYS * 24 * 60 * 60 * 1000}`;
  return `${payload}.${sign(payload)}`;
}

// The player id in a session cookie, or null if it's missing, tampered with or expired.
export function readSessionValue(value: string | undefined, now = Date.now()): number | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [id, expires, signature] = parts;
  const expected = Buffer.from(sign(`${id}.${expires}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (!(Number(expires) > now)) return null;
  const userId = Number(id);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
};
