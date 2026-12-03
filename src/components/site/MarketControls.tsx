"use client";

// Market buttons: buy or cancel a listing, and the form to list a copy for sale.

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AUCTION_HOURS,
  formatCoins,
  LISTING_DAYS,
  MARKET_FEE_PERCENT,
  MIN_LISTING_PRICE,
  sellerPayout,
  SILVER_PER_GOLD,
} from "../../lib/game/rules";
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

// Sets a price in gold and silver, then lists a copy ("sell", at a set price or by auction),
// makes an offer ("offer"), or bids on an auction ("bid", with listingId and the lowest bid allowed).
export function PriceForm({
  mode,
  characterId,
  listingId,
  suggested,
  disabled = false,
  plain = 1,
  serials = [],
}: {
  mode: "sell" | "offer" | "bid";
  characterId: number;
  listingId?: number;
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
  const [auction, setAuction] = useState(false);
  const price = (Number(gold) || 0) * SILVER_PER_GOLD + (Number(silver) || 0);
  const lowest = mode === "bid" ? (suggested ?? MIN_LISTING_PRICE) : MIN_LISTING_PRICE;
  const valid = Number.isInteger(price) && price >= lowest;

  return (
    <form
      className={styles.sellForm}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        setBusy(true);
        const error = await post(
          mode === "bid"
            ? { action: "bid", listingId, price }
            : {
                action: mode === "sell" ? "list" : "offer",
                characterId,
                price,
                ...(mode === "sell" && copy && { serial: Number(copy) }),
                ...(mode === "sell" && auction && { auction: true }),
              },
        );
        setMessage(
          error ??
            (mode === "bid"
              ? `You bid ${formatCoins(price)}. You're the highest bidder.`
              : mode === "offer"
                ? `Offer of ${formatCoins(price)} placed.`
                : auction
                  ? `Auction started at ${formatCoins(price)}.`
                  : `Listed for ${formatCoins(price)}.`),
        );
        setBusy(false);
        router.refresh();
      }}
    >
      {mode === "sell" && (
        <label className={styles.field}>
          Sell as
          <select className={styles.input} value={auction ? "auction" : ""} onChange={(e) => setAuction(e.target.value === "auction")}>
            <option value="">Set price</option>
            <option value="auction">Auction ({AUCTION_HOURS}h)</option>
          </select>
        </label>
      )}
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
        {busy
          ? "…"
          : mode === "bid"
            ? "Bid"
            : mode === "offer"
              ? "Make offer"
              : auction
                ? `Auction ${copy ? `foil #${copy}` : "one copy"}`
                : copy
                  ? `List foil #${copy}`
                  : "List one copy"}
      </button>
      <p className={styles.muted} style={{ flexBasis: "100%" }}>
        {!valid
          ? `${mode === "bid" ? "Bid" : "Set a price of"} at least ${formatCoins(lowest)}.`
          : mode === "bid"
            ? `${formatCoins(price)} is held from your wallet. If someone outbids you, you get it straight back.`
            : mode === "offer"
              ? `${formatCoins(price)} is held from your wallet until someone sells to you or you cancel.`
              : auction
                ? `Bidding starts at ${formatCoins(price)} and runs ${AUCTION_HOURS} hours; the highest bid wins (${MARKET_FEE_PERCENT}% market fee). If nobody bids, the copy comes back to you.`
                : `You get ${formatCoins(sellerPayout(price))} when it sells (${MARKET_FEE_PERCENT}% market fee). The copy leaves your collection until it sells, you cancel, or it expires after ${LISTING_DAYS} days.`}
        {message && <strong style={{ display: "block", color: "#f0d9a8" }}>{message}</strong>}
      </p>
    </form>
  );
}
