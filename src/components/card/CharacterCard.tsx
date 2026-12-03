"use client";

// The character card. Every card has the same layout; only the faction
// changes its colours and emblem.

import { useState } from "react";
import { type CardData, CLASS_COLOR, FACTION_EMBLEM, FACTION_LABEL, RULESET_LABEL, formatNumber, initials, renderUrl } from "./card";
import { NUMBERED_COPIES } from "../../lib/game/rules";
import styles from "./CharacterCard.module.css";

type Props = {
  card: CardData;
  // Card size: everything is in em, so 16 gives a 280 x 392 px card.
  size?: number;
};

export function CharacterCard({ card, size = 16 }: Props) {
  // Try the full-body render first, then the small avatar, then initials.
  const sources = [renderUrl(card.portraitUrl), card.portraitUrl].filter((s): s is string => !!s);
  const [failed, setFailed] = useState(0);
  const src = sources[failed];
  const isRender = src !== undefined && src === sources[0] && sources.length === 2;
  const fullName = card.surname ? `${card.name} ${card.surname}` : card.name;

  const stats = [
    { label: "Gear score", value: card.gearScore },
    { label: "Honorable kills", value: card.honorableKills },
  ];

  return (
    <article className={styles.card} data-faction={card.faction} data-ghost={card.ghost ? "" : undefined}
      data-foil={card.serial ? "" : undefined}
      style={{ fontSize: size }}
      aria-label={`${fullName}${card.ghost ? " (ghost)" : ""}${card.serial ? ` #${card.serial} of ${NUMBERED_COPIES}` : ""} card`}
    >
      <div className={styles.frame}>
      <div className={styles.inner}>
        <div className={styles.art}>
          <img className={styles.emblem} src={FACTION_EMBLEM[card.faction]} alt="" />
          {src ? (
            <img
              key={src}
              className={isRender ? styles.render : styles.avatar}
              src={src}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setFailed((n) => n + 1)}
            />
          ) : (
            <span className={styles.initials} aria-hidden="true">
              {initials(card)}
            </span>
          )}
          <div className={styles.level} title={`Level ${card.level}`}>
            <span>
              <span className={styles.levelNumber}>{card.level}</span>
              <span className={styles.levelLabel}>LVL</span>
            </span>
          </div>
          <RoleBadge role={card.role ?? "DPS"} />
          <img className={styles.cornerEmblem} src={FACTION_EMBLEM[card.faction]} alt={FACTION_LABEL[card.faction]} />
          <div className={styles.tags}>
            {card.serial && (
              <span className={`${styles.tag} ${styles.foilTag}`} title={`Numbered copy ${card.serial} of ${NUMBERED_COPIES}`}>
                #{card.serial}/{NUMBERED_COPIES}
              </span>
            )}
            {card.ghost && <span className={`${styles.tag} ${styles.ghostTag}`}>Ghost</span>}
            <span className={styles.tag}>{card.region.toUpperCase()}</span>
            <span className={styles.tag}>{RULESET_LABEL[card.ruleset]}</span>
          </div>
        </div>

        <div className={styles.plate}>
          <h3 className={styles.name} style={{ color: CLASS_COLOR[card.className] }}>
            {card.name}
            {card.surname && <span className={styles.surname}>{card.surname}</span>}
          </h3>
          <p className={styles.meta}>
            {card.race} {card.className}
          </p>
          {card.guild && <p className={styles.guild}>&lt;{card.guild}&gt;</p>}
        </div>

        <dl className={styles.stats}>
          {stats.map((s) => (
            <div key={s.label} className={styles.stat}>
              <dt className={styles.statLabel}>{s.label}</dt>
              <dd className={styles.statValue}>{formatNumber(s.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      </div>
    </article>
  );
}

const ROLE_NAME = { TANK: "Tank", HEALER: "Healer", DPS: "Damage" } as const;

// A round role icon under the level: blue shield, green cross, red sword.
function RoleBadge({ role }: { role: keyof typeof ROLE_NAME }) {
  return (
    <div className={styles.role} data-role={role} title={ROLE_NAME[role]} role="img" aria-label={ROLE_NAME[role]}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {role === "TANK" && (
          <path d="M12 2.5 4.5 5.2v6.1c0 4.6 3.1 8.6 7.5 10.2 4.4-1.6 7.5-5.6 7.5-10.2V5.2L12 2.5Z" fill="url(#roleSilver)" stroke="#2b3240" strokeWidth="1" />
        )}
        {role === "HEALER" && (
          <path d="M9.2 3h5.6v6.2H21v5.6h-6.2V21H9.2v-6.2H3V9.2h6.2V3Z" fill="#fbf3cf" stroke="#3c5a2a" strokeWidth="1" />
        )}
        {role === "DPS" && (
          <g stroke="#2b1a1a" strokeWidth="0.9" strokeLinejoin="round">
            <path d="M21 3 20.4 6.6 11.2 15.8 8.2 12.8 17.4 3.6Z" fill="url(#roleSilver)" />
            <path d="M5.4 11.6 12.4 18.6 10.8 20.2 3.8 13.2Z" fill="#e0b84f" />
            <path d="M8.6 16.8 4.6 20.8 3.2 19.4 7.2 15.4Z" fill="#8a5530" />
          </g>
        )}
        <defs>
          <linearGradient id="roleSilver" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f4f6fa" />
            <stop offset="1" stopColor="#8d97a8" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
