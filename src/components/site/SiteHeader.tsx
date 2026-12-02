// The bar along the top of every page: logo, links and the player's silver.

import Link from "next/link";
import { currentUser } from "../../lib/auth/currentUser";
import styles from "./site.module.css";

export async function SiteHeader() {
  const user = await currentUser();
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.logo}>
        WoW Forever Cards
      </Link>
      {user && (
        <nav className={styles.nav}>
          <Link href="/" className={styles.navLink}>
            Packs
          </Link>
          <Link href="/collection" className={styles.navLink}>
            Collection
          </Link>
          <span className={styles.silver} title="Silver" aria-label={`${user.silver} silver`}>
            <span className={styles.coin} aria-hidden="true" />
            {user.silver.toLocaleString("en-US")}
          </span>
          <span className={styles.who}>{user.battletag}</span>
          <form action="/api/auth/logout" method="post">
            <button className={styles.linkButton} type="submit">
              Log out
            </button>
          </form>
        </nav>
      )}
    </header>
  );
}
