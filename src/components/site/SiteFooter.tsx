// The bar along the bottom of every page: when the card data was last refreshed.

import { prisma } from "../../lib/db";
import { LocalTime } from "./LocalTime";
import styles from "./site.module.css";

async function dataUpdatedAt(): Promise<Date | null> {
  const saved = await prisma.setting.findUnique({ where: { key: "data.refreshedAt" } });
  if (saved) return new Date(saved.value);
  // Before the first refresh with this setting: the newest character update.
  const latest = await prisma.character.aggregate({ _max: { updatedAt: true } });
  return latest._max.updatedAt;
}

export async function SiteFooter() {
  const updated = await dataUpdatedAt().catch(() => null);
  return (
    <footer className={styles.footer}>
      <span>WoW Forever Cards · a fan site, not affiliated with Blizzard Entertainment</span>
      {updated && (
        <span>
          Card data updated <LocalTime iso={updated.toISOString()} withTime />
        </span>
      )}
    </footer>
  );
}
