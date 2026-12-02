// A balance shown the way the game shows money: "12 [gold] 40 [silver]".
// Balances are stored in silver; 100 silver = 1 gold.

import { formatCoins, splitCoins } from "../../lib/game/rules";
import styles from "./site.module.css";

export function Coin({ kind }: { kind: "gold" | "silver" | "copper" }) {
  return <span className={`${styles.coin} ${styles[kind]}`} aria-hidden="true" />;
}

export function Coins({ silver, showZero = false }: { silver: number; showZero?: boolean }) {
  const c = splitCoins(silver);
  return (
    <span className={styles.coins} aria-label={formatCoins(silver)} title={formatCoins(silver)}>
      {c.gold > 0 && (
        <span className={styles.coinPart}>
          {c.gold.toLocaleString("en-US")}
          <Coin kind="gold" />
        </span>
      )}
      {(c.silver > 0 || c.gold === 0 || showZero) && (
        <span className={styles.coinPart}>
          {c.silver}
          <Coin kind="silver" />
        </span>
      )}
    </span>
  );
}
