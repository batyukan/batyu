// The three kinds of PvE, as tabs at the top of each PvE page, with today's card count.

import Link from "next/link";
import styles from "./site.module.css";

const TABS = [
  ["/pve", "Leveling zones"],
  ["/pve/dungeons", "Dungeons"],
  ["/pve/conquest", "Conquest"],
] as const;

export function PveTabs({ active, ready, total }: { active: (typeof TABS)[number][0]; ready: number; total: number }) {
  return (
    <div className={styles.pveTabs}>
      <nav className={styles.toolbar} aria-label="PvE">
        {TABS.map(([href, label]) => (
          <Link key={href} href={href} className={`${styles.chip} ${href === active ? styles.chipActive : ""}`} aria-current={href === active ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <span className={styles.muted}>
        {ready} of {total} cards ready today. Each card fights once a day (resets at 00:00 UTC).
      </span>
    </div>
  );
}
