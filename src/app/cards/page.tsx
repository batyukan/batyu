// Preview of the character card with real sample characters: /cards

import { CharacterCard } from "../../components/card/CharacterCard";
import { SAMPLE_CARDS } from "../../components/card/sampleCards";

export const metadata = { title: "Cards · WoW Forever Cards" };

export default function CardsPreview() {
  return (
    <main style={{ padding: "40px max(5vw, 16px)" }}>
      <h1 style={{ color: "#e8a93a", fontFamily: "Cinzel, Georgia, serif", margin: "0 0 24px" }}>Card preview</h1>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        {SAMPLE_CARDS.map((c) => (
          <CharacterCard key={`${c.region}-${c.name}-${c.surname}`} card={c} />
        ))}
      </div>
    </main>
  );
}
