// Home: the login page for visitors, and daily silver, packs and invites for players.

import { headers } from "next/headers";
import { CharacterCard } from "../components/card/CharacterCard";
import { SAMPLE_CARDS } from "../components/card/sampleCards";
import { ClaimButton } from "../components/site/ClaimButton";
import { CopyInvite } from "../components/site/CopyInvite";
import { PackOpener } from "../components/site/PackOpener";
import styles from "../components/site/site.module.css";
import { REGIONS } from "../lib/auth/battlenet";
import { currentUser } from "../lib/auth/currentUser";
import { prisma } from "../lib/db";
import { canClaim, DAILY_SILVER, nextClaimAt, normalizeReferralCode, PACK_COST, REFERRAL_REWARD } from "../lib/game/rules";

export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

const ERRORS: Record<string, string> = {
  cancelled: "Login was cancelled.",
  expired: "That login link expired. Please try again.",
  login: "Battle.net login didn't work. Please try again in a moment.",
  region: "Please pick a region.",
};

export default async function Home({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const user = await currentUser();
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  if (!user) return <Landing referral={normalizeReferralCode(params.ref)} error={error} />;

  const [invited, collected] = await Promise.all([
    prisma.user.count({ where: { referredById: user.id } }),
    prisma.collectedCard.aggregate({ where: { userId: user.id }, _sum: { count: true }, _count: true }),
  ]);
  const starters = Number(params.starters) || 0;
  const h = await headers();
  const origin = process.env.APP_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;

  return (
    <main className={styles.main}>
      {starters > 0 && (
        <div className={styles.notice}>
          Welcome! You got {starters} starter {starters === 1 ? "card" : "cards"} of your own characters. Find them in your
          collection.
        </div>
      )}
      <h1 className={styles.title}>Open a pack</h1>
      <p className={styles.lead}>
        Each pack holds one random WoW Forever character. You have {collected._sum.count ?? 0} cards of{" "}
        {collected._count} different characters.
      </p>
      <div className={styles.grid}>
        <section className={styles.panel} style={{ gridColumn: "1 / -1" }}>
          <PackOpener silver={user.silver} cost={PACK_COST} />
        </section>
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>Daily silver</h2>
          <p className={styles.muted}>
            Claim {DAILY_SILVER} silver once a day. Unclaimed days don't carry over, but your silver builds up. The day
            resets at midnight UTC.
          </p>
          <ClaimButton
            canClaim={canClaim(user.lastClaimDay)}
            amount={DAILY_SILVER}
            nextClaimAt={nextClaimAt().toISOString()}
          />
        </section>
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>Invite friends</h2>
          <p className={styles.muted}>
            You get {REFERRAL_REWARD} silver for each friend who joins with your link.{" "}
            {invited > 0 && `${invited} ${invited === 1 ? "friend has" : "friends have"} joined so far.`}
          </p>
          <CopyInvite url={`${origin}/?ref=${user.referralCode}`} />
        </section>
      </div>
    </main>
  );
}

function Landing({ referral, error }: { referral: string | null; error?: string }) {
  const fan = [SAMPLE_CARDS[1], SAMPLE_CARDS[0], SAMPLE_CARDS[3]];
  return (
    <main className={styles.main}>
      {error && <div className={`${styles.notice} ${styles.error}`}>{error}</div>}
      <div className={styles.hero}>
        <div>
          <h1 className={styles.title} style={{ fontSize: "clamp(32px, 5vw, 52px)" }}>
            Collect the heroes of WoW Forever
          </h1>
          <p className={styles.lead}>
            Every card is a real player's character, with their gear score and honorable kills straight from the armory.
            Log in with Battle.net to get cards of your own characters, claim silver every day and open packs.
          </p>
          {referral && <div className={styles.notice}>A friend invited you. Log in to join them.</div>}
          <form className={styles.loginForm} action="/api/auth/login" method="get">
            <label style={{ position: "absolute", left: -9999 }} htmlFor="region">
              Region
            </label>
            <select id="region" name="region" className={styles.select} defaultValue="eu">
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            {referral && <input type="hidden" name="ref" value={referral} />}
            <button className={styles.button} type="submit">
              Log in with Battle.net
            </button>
          </form>
          <div className={styles.steps}>
            <div className={styles.panel}>
              <h2 className={styles.panelTitle}>Your characters</h2>
              <p className={styles.muted}>Your first login gives you a card of each of your characters.</p>
            </div>
            <div className={styles.panel}>
              <h2 className={styles.panelTitle}>{DAILY_SILVER} silver a day</h2>
              <p className={styles.muted}>A pack costs {PACK_COST} silver and holds one random character.</p>
            </div>
          </div>
        </div>
        <div className={styles.fan} aria-hidden="true">
          {fan.map((c) => (
            <div key={c.name}>
              <CharacterCard card={c} />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
