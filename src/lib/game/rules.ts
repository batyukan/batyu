// The numbers behind gold, silver, packs and invites. Change them here.
// Gold and silver share one wallet, stored in silver: 100 silver = 1 gold, as in the game.

export const DAILY_SILVER = 100;
export const PACK_COST = 20;
export const REFERRAL_REWARD = 100;
// Pack cards come from tracked characters at this level or above.
export const PACK_MIN_LEVEL = 10;
// Most characters a login imports from one account, to keep logins quick.
export const MAX_ACCOUNT_CHARACTERS = 30;
// Packs on the table at once on the pack page.
export const PACKS_PER_ROW = 5;

// Numbered foil copies per character. #1 is kept for the character's own player.
export const NUMBERED_COPIES = 5;

export const SILVER_PER_GOLD = 100;

// Splits a balance kept in silver into gold and silver, for display.
export const splitCoins = (silver: number) => ({
  gold: Math.floor(Math.max(silver, 0) / SILVER_PER_GOLD),
  silver: Math.max(silver, 0) % SILVER_PER_GOLD,
});

// "1 gold 20 silver", "20 silver", "1 gold".
export function formatCoins(silver: number) {
  const c = splitCoins(silver);
  const parts = [c.gold && `${c.gold.toLocaleString("en-US")} gold`, (c.silver || !c.gold) && `${c.silver} silver`];
  return parts.filter(Boolean).join(" ");
}

// Accounts that can open the admin page (grant coins, reset their own cards).
// BattleTags, any letter case, here or comma-separated in the ADMIN_BATTLETAGS setting on Vercel.
export const ADMIN_BATTLETAGS: string[] = ["The#2861"];

export function isAdmin(battletag: string, env = process.env.ADMIN_BATTLETAGS) {
  const tags = [...ADMIN_BATTLETAGS, ...(env ?? "").split(",")].map((t) => t.trim().toLowerCase()).filter(Boolean);
  return tags.includes(battletag.trim().toLowerCase());
}

// Days are UTC days, so the daily claim resets at the same moment for everyone.
export const utcDay = (d = new Date()) => new Date(d.toISOString().slice(0, 10));

// Monday 00:00 UTC of the week: weekly things (dungeon lockouts, conquest pledges) reset then.
export const weekStart = (d = new Date()) => {
  const day = utcDay(d);
  const sinceMonday = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - sinceMonday * 24 * 60 * 60 * 1000);
};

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

// Market: the share of each sale that disappears, so coins don't pile up forever (percent).
export const MARKET_FEE_PERCENT = 5;
// Most cards one player can have listed at once.
export const MAX_ACTIVE_LISTINGS = 20;
// Highest price allowed, in silver (10,000 gold).
export const MAX_LISTING_PRICE = 1_000_000;
// Lowest price for a sale, offer or starting bid, in silver, so cards can't be handed to a friend for nothing.
export const MIN_LISTING_PRICE = 10;
// Packs a player must have opened before they can sell (stops fresh extra accounts funnelling daily coins).
export const MIN_PACKS_TO_SELL = 10;
// Set-price listings come down after this long; auctions run this long.
export const LISTING_DAYS = 7;
export const AUCTION_HOURS = 24;
// Most auctions one player can run at once (they also count toward MAX_ACTIVE_LISTINGS).
export const MAX_ACTIVE_AUCTIONS = 5;
// A bid in an auction's last minutes pushes its end out to this long from the bid, so sniping doesn't pay.
export const AUCTION_EXTEND_MINUTES = 5;
// Each bid must beat the last by this much (percent, and at least 1 silver).
export const MIN_BID_RAISE_PERCENT = 5;
export const minNextBid = (highBid: number | null, start: number) =>
  highBid === null ? start : highBid + Math.max(1, Math.ceil((highBid * MIN_BID_RAISE_PERCENT) / 100));

// What the seller gets for a sale at this price, after the fee (at least 1 silver).
export const sellerPayout = (price: number) => Math.max(1, price - Math.ceil((price * MARKET_FEE_PERCENT) / 100));
