// Leaderboards: players ranked by their collections. Character stats live on /characters.

import { CLASS_COLOR } from "../../components/card/card";
import { Chips, type Params } from "../../components/site/Chips";
import styles from "../../components/site/site.module.css";
import { currentUser } from "../../lib/auth/currentUser";
import { prisma } from "../../lib/db";
import { PLAYER_BOARDS, type PlayerBoard, playerBoard } from "../../lib/leaderboards";

export const metadata = { title: "Leaderboards · WoW Forever Cards" };
export const dynamic = "force-dynamic";

export default async function Leaderboards({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const user = await currentUser();
  const board: PlayerBoard = params.board && params.board in PLAYER_BOARDS ? (params.board as PlayerBoard) : "cards";
  const rows = await playerBoard(prisma, board);
  const unit = PLAYER_BOARDS[board].unit;

  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Leaderboards</h1>
      <p className={styles.lead}>The top collectors. For the strongest characters and biggest gains, see Characters.</p>
      <Chips
        path="/leaderboards"
        params={{}}
        name="board"
        value={board === "cards" ? "" : board}
        options={(Object.keys(PLAYER_BOARDS) as PlayerBoard[]).map((k) => [k === "cards" ? "" : k, PLAYER_BOARDS[k].label])}
      />
      <ol className={styles.board}>
        {rows.length === 0 && <li className={styles.boardEmpty}>Nobody here yet.</li>}
        {rows.map((r, i) => (
          <li key={`${r.userId}-${i}`} className={`${styles.boardRow} ${r.userId === user?.id ? styles.boardMe : ""}`}>
            <span className={`${styles.rank} ${i < 3 ? styles.rankTop : ""}`}>{i + 1}</span>
            <span className={styles.boardName}>
              {r.battletag.split("#")[0]}
              {r.characterName && (
                <small style={{ color: CLASS_COLOR[r.className ?? ""] }}>
                  {r.characterName} {r.characterSurname ?? ""}
                </small>
              )}
            </span>
            <span className={styles.boardValue}>
              {r.value.toLocaleString("en-US")} <small>{unit}</small>
            </span>
          </li>
        ))}
      </ol>
    </main>
  );
}
