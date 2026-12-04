// Home: the login page for visitors, and the pack table for players.

import Link from "next/link";
import { CharacterCard } from "../components/card/CharacterCard";
import { SAMPLE_CARDS } from "../components/card/sampleCards";
import { PackOpener } from "../components/site/PackOpener";
import styles from "../components/site/site.module.css";
import { REGIONS } from "../lib/auth/battlenet";
import { currentUser } from "../lib/auth/currentUser";
import { prisma } from "../lib/db";
import { DAILY_SILVER, formatCoins, normalizeReferralCode, PACK_COST, PACKS_PER_ROW } from "../lib/game/rules";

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

  const collected = await prisma.collectedCard.aggregate({
    where: { userId: user.id },
    _sum: { count: true },
    _count: true,
  });
  const welcome = user.welcomePacks.length;

  return (
    <main className={`${styles.main} ${styles.wide}`}>
      {welcome > 0 && (
        <>
          <h1 className={styles.title}>Welcome packs</h1>
          <p className={styles.lead}>
            Welcome! Your first packs are free and hold your own characters, as copy #1: a numbered foil kept for the
            character's own player.
          </p>
          <section className={styles.panel} style={{ marginBottom: 32 }}>
            <PackOpener silver={user.silver} cost={0} perRow={Math.min(welcome, PACKS_PER_ROW)} welcome={welcome} />
          </section>
        </>
      )}
      <h1 className={styles.title}>Open packs</h1>
      <p className={styles.lead}>
        Each pack holds one random WoW Forever character and costs {formatCoins(PACK_COST)}. Click the packs one by one,
        or open them all at once. You have {collected._sum.count ?? 0} cards of {collected._count} different characters.
      </p>
      <section className={styles.panel}>
        <PackOpener silver={user.silver} cost={PACK_COST} perRow={PACKS_PER_ROW} />
      </section>
      <p className={styles.muted} style={{ marginTop: 16 }}>
        Claim {formatCoins(DAILY_SILVER)} every day with the button at the top. Unclaimed days don't carry over, but your
        coins build up. The day resets at midnight UTC.
      </p>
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
            Log in with Battle.net to get cards of your own characters, claim gold every day and open packs.
          </p>
          {referral && <div className={styles.notice}>A friend invited you. Log in to join them.</div>}
          <form id="login" className={styles.loginForm} action="/api/auth/login" method="get">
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
            <Link className={`${styles.button} ${styles.secondary}`} href="/characters">
              Browse cards first
            </Link>
          </form>
          <details className={styles.safety}>
            <summary>Is this safe?</summary>
            <ul>
              <li>
                You type your password only on Blizzard&apos;s own login page: check that the address bar shows
                {" "}<strong>battle.net</strong>. This site never sees your password.
              </li>
              <li>
                Blizzard only shares your BattleTag and your World of Warcraft character list with us. We get no email,
                no password, no payment details, and we can&apos;t change anything on your account.
              </li>
              <li>You can remove the site&apos;s access any time in your Battle.net account settings.</li>
              <li>Cards, gold and silver are just for fun. Nothing costs real money.</li>
            </ul>
          </details>
          <div className={styles.steps}>
            <div className={styles.panel}>
              <h2 className={styles.panelTitle}>Your characters</h2>
              <p className={styles.muted}>Your first login gives you a card of each of your characters.</p>
            </div>
            <div className={styles.panel}>
              <h2 className={styles.panelTitle}>{formatCoins(DAILY_SILVER)} a day</h2>
              <p className={styles.muted}>A pack costs {formatCoins(PACK_COST)} and holds one random character.</p>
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
