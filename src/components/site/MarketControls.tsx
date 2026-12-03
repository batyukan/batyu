"use client";

// Market buttons: buy or cancel a listing, and the form to list a copy for sale.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatCoins, MARKET_FEE_PERCENT, sellerPayout, SILVER_PER_GOLD } from "../../lib/game/rules";
import styles from "./site.module.css";

async function post(body: object) {
  const res = await fetch("/api/market", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = ((await res?.json().catch(() => null)) ?? {}) as { error?: string };
  return res?.ok ? null : (data.error ?? "Something went wrong.");
}

// Buy or cancel a listing, or fill or cancel an offer.
export function ListingButton({
  action,
  listingId,
  offerId,
  label,
  secondary = false,
}: {
  action: "buy" | "cancel" | "fill" | "cancel-offer";
  listingId?: number;
  offerId?: number;
  label: React.ReactNode;
  secondary?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className={styles.listingAction}>
      <button
        className={`${styles.button} ${styles.small} ${secondary ? styles.secondary : ""}`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(await post({ action, listingId, offerId }));
          setBusy(false);
          router.refresh();
        }}
      >
        {busy ? "…" : label}
      </button>
      {error && <small role="alert">{error}</small>}
    </span>
  );
}

// Sets a price in gold and silver, then lists a copy ("sell") or places a bid ("offer").
export function PriceForm({
  mode,
  characterId,
  suggested,
  disabled = false,
  plain = 1,
  serials = [],
}: {
  mode: "sell" | "offer";
  characterId: number;
  suggested: number | null;
  disabled?: boolean;
  // When selling: how many plain copies you have, and the numbers of your numbered copies.
  plain?: number;
  serials?: number[];
}) {
  const router = useRouter();
  const start = suggested ?? 50;
  const [gold, setGold] = useState(String(Math.floor(start / SILVER_PER_GOLD)));
  const [silver, setSilver] = useState(String(start % SILVER_PER_GOLD));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // "" sells a plain copy; a number sells that numbered copy.
  const [copy, setCopy] = useState(plain > 0 || !serials.length ? "" : String(serials[0]));
  const price = (Number(gold) || 0) * SILVER_PER_GOLD + (Number(silver) || 0);
  const valid = Number.isInteger(price) && price >= 1;

  return (
    <form
      className={styles.sellForm}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        setBusy(true);
        const error = await post({
          action: mode === "sell" ? "list" : "offer",
          characterId,
          price,
          ...(mode === "sell" && copy && { serial: Number(copy) }),
        });
        setMessage(error ?? (mode === "sell" ? `Listed for ${formatCoins(price)}.` : `Offer of ${formatCoins(price)} placed.`));
        setBusy(false);
        router.refresh();
      }}
    >
      {mode === "sell" && serials.length > 0 && (
        <label className={styles.field}>
          Copy
          <select className={styles.input} value={copy} onChange={(e) => setCopy(e.target.value)}>
            {plain > 0 && <option value="">Plain copy</option>}
            {serials.map((n) => (
              <option key={n} value={n}>
                Foil #{n}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className={styles.field}>
        Gold
        <input className={styles.input} type="number" min={0} step={1} value={gold} onChange={(e) => setGold(e.target.value)} />
      </label>
      <label className={styles.field}>
        Silver
        <input className={styles.input} type="number" min={0} max={99} step={1} value={silver} onChange={(e) => setSilver(e.target.value)} />
      </label>
      <button className={`${styles.button} ${mode === "offer" ? styles.secondary : ""}`} type="submit" disabled={!valid || busy || disabled}>
        {busy ? "…" : mode === "sell" ? (copy ? `List foil #${copy}` : "List one copy") : "Make offer"}
      </button>
      <p className={styles.muted} style={{ flexBasis: "100%" }}>
        {!valid
          ? "Set a price of at least 1 silver."
          : mode === "sell"
            ? `You get ${formatCoins(sellerPayout(price))} when it sells (${MARKET_FEE_PERCENT}% market fee). The copy leaves your collection until it sells or you cancel.`
            : `${formatCoins(price)} is held from your wallet until someone sells to you or you cancel.`}
        {message && <strong style={{ display: "block", color: "#f0d9a8" }}>{message}</strong>}
      </p>
    </form>
  );
}
