// Testing tools for admin accounts: add or remove coins, reset the daily claim, reset the collection.

import { notFound, redirect } from "next/navigation";
import { Coins } from "../../components/site/Coins";
import styles from "../../components/site/site.module.css";
import { currentUser } from "../../lib/auth/currentUser";
import { isAdmin } from "../../lib/game/rules";

export const metadata = { title: "Admin · WoW Forever Cards" };
export const dynamic = "force-dynamic";

export default async function Admin({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/");
  if (!isAdmin(user.battletag)) notFound();
  const { done } = await searchParams;

  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Admin</h1>
      <p className={styles.lead}>
        Testing tools. They only change your own account ({user.battletag}). You have <Coins silver={user.silver} />.
      </p>
      {done && <div className={styles.notice}>{done}</div>}
      <div className={styles.grid}>
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>Gold and silver</h2>
          <form action="/api/admin" method="post" className={styles.adminForm}>
            <input type="hidden" name="action" value="coins" />
            <label className={styles.field}>
              Gold
              <input className={styles.input} type="number" name="gold" min={0} step={1} defaultValue={10} />
            </label>
            <label className={styles.field}>
              Silver
              <input className={styles.input} type="number" name="silver" min={0} max={99} step={1} defaultValue={0} />
            </label>
            <div className={styles.packActions} style={{ justifyContent: "flex-start" }}>
              <button className={styles.button} type="submit" name="direction" value="add">
                Add
              </button>
              <button className={`${styles.button} ${styles.secondary}`} type="submit" name="direction" value="remove">
                Remove
              </button>
            </div>
          </form>
        </section>
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>Daily coins</h2>
          <p className={styles.muted}>Lets you press the claim button in the header again today.</p>
          <form action="/api/admin" method="post">
            <input type="hidden" name="action" value="reset-claim" />
            <button className={`${styles.button} ${styles.secondary}`} type="submit">
              Reset daily claim
            </button>
          </form>
        </section>
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>Collection</h2>
          <p className={styles.muted}>
            Removes every card and your pack history, then gives back one card of each of your own characters, like a
            first login. This can't be undone.
          </p>
          <form action="/api/admin" method="post">
            <input type="hidden" name="action" value="reset-cards" />
            <button className={`${styles.button} ${styles.danger}`} type="submit">
              Reset my collection
            </button>
          </form>
        </section>
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>PvE</h2>
          <p className={styles.muted}>Starts every zone over from fight 1. Coins already won are kept.</p>
          <form action="/api/admin" method="post">
            <input type="hidden" name="action" value="reset-pve" />
            <button className={`${styles.button} ${styles.danger}`} type="submit">
              Reset my PvE progress
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
