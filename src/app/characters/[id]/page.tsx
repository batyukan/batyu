// A character's own page, for links opened directly. Clicks inside the site show it as a pop-up instead.

import Link from "next/link";
import { notFound } from "next/navigation";
import { CharacterDetail } from "../../../components/site/CharacterDetail";
import styles from "../../../components/site/site.module.css";

export const dynamic = "force-dynamic";

export default async function CharacterPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return (
    <main className={styles.main}>
      <p className={styles.muted}>
        <Link href="/characters" style={{ color: "#e8a93a" }}>
          ← All characters
        </Link>
      </p>
      <CharacterDetail id={id} />
    </main>
  );
}
