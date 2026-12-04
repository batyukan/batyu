// The bar along the top of every page: logo, links, the player's gold and silver and the daily claim.

import { headers } from "next/headers";
import Link from "next/link";
import { appUrl } from "../../lib/auth/battlenet";
import { currentUser } from "../../lib/auth/currentUser";
import { prisma } from "../../lib/db";
import { canClaim, DAILY_SILVER, formatCoins, isAdmin, nextClaimAt, REFERRAL_REWARD } from "../../lib/game/rules";
import { HeaderInvite } from "./HeaderInvite";
import { HeaderWallet } from "./HeaderWallet";
import styles from "./site.module.css";

export async function SiteHeader() {
  const user = await currentUser();
  let inviteUrl = "";
  let invited = 0;
  if (user) {
    const h = await headers();
    inviteUrl = `${appUrl(`${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`)}/?ref=${user.referralCode}`;
    invited = await prisma.user.count({ where: { referredById: user.id } });
  }
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.logo}>
        WoW Forever Cards
      </Link>
      {!user && (
        <nav className={styles.nav}>
          <Link href="/characters" className={styles.navLink}>
            Browse cards
          </Link>
          <Link href="/market" className={styles.navLink}>
            Market
          </Link>
          <Link href="/leaderboards" className={styles.navLink}>
            Leaderboards
          </Link>
          <Link href="/#login" className={`${styles.button} ${styles.headerLogin}`}>
            Log in
          </Link>
        </nav>
      )}
      {user && (
        <>
          <nav className={styles.nav}>
            <Link href="/" className={styles.navLink}>
              Packs
            </Link>
            <Link href="/collection" className={styles.navLink}>
              Collection
            </Link>
            <Link href="/characters" className={styles.navLink}>
              Characters
            </Link>
            <Link href="/market" className={styles.navLink}>
              Market
            </Link>
            <Link href="/pve" className={styles.navLink}>
              PvE
            </Link>
            <Link href="/leaderboards" className={styles.navLink}>
              Leaderboards
            </Link>
            <HeaderInvite url={inviteUrl} reward={formatCoins(REFERRAL_REWARD)} invited={invited} />
            {isAdmin(user.battletag) && (
              <Link href="/admin" className={styles.navLink}>
                Admin
              </Link>
            )}
            <form action="/api/auth/logout" method="post" className={styles.mobileOnly}>
              <button className={`${styles.navLink} ${styles.navButton}`} type="submit">
                Log out
              </button>
            </form>
          </nav>
          <HeaderWallet
            silver={user.silver}
            canClaim={canClaim(user.lastClaimDay)}
            amount={DAILY_SILVER}
            nextClaimAt={nextClaimAt().toISOString()}
          />
          <div className={styles.account}>
            <span className={styles.who}>{user.battletag}</span>
            <form action="/api/auth/logout" method="post">
              <button className={styles.linkButton} type="submit">
                Log out
              </button>
            </form>
          </div>
        </>
      )}
    </header>
  );
}
