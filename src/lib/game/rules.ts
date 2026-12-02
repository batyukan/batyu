// The numbers behind silver, packs and invites. Change them here.

export const DAILY_SILVER = 100;
export const PACK_COST = 20;
export const REFERRAL_REWARD = 100;
// Pack cards come from tracked characters at this level or above.
export const PACK_MIN_LEVEL = 10;
// Most characters a login imports from one account, to keep logins quick.
export const MAX_ACCOUNT_CHARACTERS = 30;

// Days are UTC days, so the daily claim resets at the same moment for everyone.
export const utcDay = (d = new Date()) => new Date(d.toISOString().slice(0, 10));

export const canClaim = (lastClaimDay: Date | null, now = new Date()) =>
  !lastClaimDay || lastClaimDay.getTime() < utcDay(now).getTime();

// When the next claim opens: the next UTC midnight.
export const nextClaimAt = (now = new Date()) => new Date(utcDay(now).getTime() + 24 * 60 * 60 * 1000);

// Invite codes: 8 characters with no look-alikes (no 0/O, 1/I/L).
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function newReferralCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < 8; i++) code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return code;
}

export const normalizeReferralCode = (code: unknown) =>
  typeof code === "string" && /^[A-Za-z0-9]{4,16}$/.test(code) ? code.toUpperCase() : null;
