# WoW Forever Cards

A website where players collect WoW Forever characters as cards, open daily packs, trade on a market and field 5-card teams.

This is step 1 of the plan: the character data pipeline.

## What's here

- `prisma/schema.prisma`: realms, characters and one snapshot per character per day (for "most gained" leaderboards).
- `src/lib/blizzard/client.ts`: Battle.net API client (token, profile, equipment, PvP summary, portrait, realm).
- `src/lib/scoring/cardScore.ts`: card score. Level, gear and honorable kills are each worth 0-60 points, so a card scores about 10-180. HK scales so the world leader gets 60, gear so the best tracked character gets 60.
- `src/lib/scoring/gearScore.ts`: gear score from equipped items, based on the GearScore addon formula, since the API doesn't provide one.
- `src/lib/characters.ts`: fetch and store one character. Skips gear and PvP calls when the character hasn't logged in since the last fetch, and refreshes portraits weekly.
- `src/jobs/refresh.ts`: daily refresh of every tracked character (level 10+), then updates the top values scores scale against.

## Setup

1. Copy `.env.example` to `.env` and fill in your Battle.net client ID and secret and a Postgres URL.
2. `npm install`
3. `npx prisma migrate dev` to create the tables.

## Commands

- `npm run fetch-character -- us <realm> <name>`: fetch one character and print it (and save it if `DATABASE_URL` is set).
- `npm run refresh`: refresh all tracked characters. Run it once a day.
- `npm test`: scoring and mapping tests.
- `npm run dev`: the website (a placeholder page for now).

## Open items

- WoW Forever's API namespaces aren't confirmed yet. They're set by `BNET_PROFILE_NAMESPACE` and `BNET_DYNAMIC_NAMESPACE` and will be checked against real characters.
- Feral druids count as DPS until we can read talents.
