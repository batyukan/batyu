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
