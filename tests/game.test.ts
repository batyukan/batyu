import { beforeAll, describe, expect, it } from "vitest";
import { createSessionValue, readSessionValue } from "../src/lib/auth/session";
import { slugCandidates } from "../src/lib/auth/battlenet";
import { canClaim, formatCoins, isAdmin, newReferralCode, nextClaimAt, normalizeReferralCode, sellerPayout, splitCoins, utcDay } from "../src/lib/game/rules";

beforeAll(() => {
  process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123";
});

describe("sessions", () => {
  it("reads back the player id it signed", () => {
    expect(readSessionValue(createSessionValue(42))).toBe(42);
  });

  it("rejects a cookie whose player id was changed", () => {
    const [, expires, sig] = createSessionValue(42).split(".");
    expect(readSessionValue(`43.${expires}.${sig}`)).toBeNull();
  });

  it("rejects expired and malformed cookies", () => {
    const old = createSessionValue(42, Date.now() - 31 * 24 * 60 * 60 * 1000);
    expect(readSessionValue(old)).toBeNull();
    expect(readSessionValue("garbage")).toBeNull();
    expect(readSessionValue(undefined)).toBeNull();
  });
});

describe("daily silver", () => {
  const now = new Date("2026-12-02T21:00:00Z");

  it("can be claimed once per UTC day", () => {
    expect(canClaim(null, now)).toBe(true);
    expect(canClaim(utcDay(now), now)).toBe(false);
    expect(canClaim(new Date("2026-12-01"), now)).toBe(true);
  });

  it("opens again at the next UTC midnight", () => {
    expect(nextClaimAt(now).toISOString()).toBe("2026-12-03T00:00:00.000Z");
  });
});

describe("invite codes", () => {
  it("are 8 characters without look-alikes", () => {
    const code = newReferralCode();
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
  });

  it("are read case-insensitively and junk is ignored", () => {
    expect(normalizeReferralCode("abcd2345")).toBe("ABCD2345");
    expect(normalizeReferralCode("<script>")).toBeNull();
    expect(normalizeReferralCode(null)).toBeNull();
  });
});

describe("account characters", () => {
  it("take the slug from WoW Forever's realm-less character link", () => {
    expect(
      slugCandidates({
        character: { href: "https://us.api.blizzard.com/profile/wow/character/tommy-diamondhorn?namespace=profile-forever-us" },
        name: "Tommy",
        surname: "Diamondhorn",
      }),
    ).toEqual(["tommy-diamondhorn"]);
  });

  it("fall back to the name when the link has a realm in it", () => {
    expect(
      slugCandidates({
        character: { href: "https://eu.api.blizzard.com/profile/wow/character/some-realm/batyu?namespace=x" },
        name: "Batyu",
        surname: "Kan",
      }),
    ).toEqual(["batyu-kan"]);
  });
});

describe("gold and silver", () => {
  it("shows 100 silver as 1 gold", () => {
    expect(splitCoins(250)).toEqual({ gold: 2, silver: 50 });
    expect(formatCoins(250)).toBe("2 gold 50 silver");
    expect(formatCoins(100)).toBe("1 gold");
    expect(formatCoins(20)).toBe("20 silver");
    expect(formatCoins(0)).toBe("0 silver");
  });
});

describe("admins", () => {
  it("match BattleTags from the setting, ignoring case and spaces", () => {
    expect(isAdmin("Jakab#2101", " jakab#2101 , other#1")).toBe(true);
    expect(isAdmin("Someone#1", "jakab#2101")).toBe(false);
    expect(isAdmin("Someone#1", undefined)).toBe(false);
  });
});

describe("market fee", () => {
  it("keeps 5% of each sale, rounded in the market's favour, and pays at least 1 silver", () => {
    expect(sellerPayout(100)).toBe(95);
    expect(sellerPayout(120)).toBe(114);
    expect(sellerPayout(10)).toBe(9);
    expect(sellerPayout(1)).toBe(1);
  });
});

describe("numbered copies", () => {
  it("hand out the smallest free number from #2, and none once all are taken", async () => {
    const { nextPackSerial } = await import("../src/lib/game/numbered");
    expect(nextPackSerial([])).toBe(2);
    expect(nextPackSerial([1, 2, 4])).toBe(3);
    expect(nextPackSerial([2, 3, 4, 5])).toBe(null);
  });
});

describe("auctions", () => {
  it("need each bid to beat the last by 5%, and at least 1 silver", async () => {
    const { minNextBid } = await import("../src/lib/game/rules");
    expect(minNextBid(null, 50)).toBe(50);
    expect(minNextBid(100, 50)).toBe(105);
    expect(minNextBid(10, 10)).toBe(11);
    expect(minNextBid(1001, 10)).toBe(1052);
  });

  it("show the time left in days, hours or minutes", async () => {
    const { formatLeft } = await import("../src/components/site/TimeLeft");
    expect(formatLeft(26 * 3600_000)).toBe("1d 2h left");
    expect(formatLeft(3 * 3600_000 + 12 * 60_000)).toBe("3h 12m left");
    expect(formatLeft(90_000)).toBe("2m left");
    expect(formatLeft(0)).toBe("Ending…");
  });
});
