// Simple original faction emblems drawn as the card's background watermark.

export function Crest({ faction, className }: { faction: "ALLIANCE" | "HORDE"; className?: string }) {
  return faction === "ALLIANCE" ? (
    <svg className={className} viewBox="0 0 100 120" aria-hidden="true">
      <path
        fill="currentColor"
        d="M50 4 92 18v38c0 28-18 48-42 60C26 104 8 84 8 56V18Z M50 16 20 26v30c0 21 12 37 30 47 18-10 30-26 30-47V26Z"
        fillRule="evenodd"
      />
      <path fill="currentColor" d="M50 28 56 50 78 56 56 62 50 88 44 62 22 56 44 50Z" />
    </svg>
  ) : (
    <svg className={className} viewBox="0 0 100 120" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M50 14a46 46 0 1 0 0.01 0Z M50 26a34 34 0 1 1-0.01 0Z"
        transform="translate(0 4)"
      />
      <path
        fill="currentColor"
        d="M50 6 58 34 50 30 42 34Z M50 114 42 86 50 90 58 86Z M14 64 34 56 32 64 34 72Z M86 64 66 72 68 64 66 56Z"
      />
      <path fill="currentColor" d="M36 46 50 40 64 46 60 82 50 88 40 82Z" />
    </svg>
  );
}
