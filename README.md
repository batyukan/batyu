# WoW Forever Cards

A website where players collect WoW Forever characters as cards, open daily packs, trade on a market and field 5-card teams.

Done so far: the character data pipeline (step 1), the card design (step 2), and Battle.net login, silver, packs and the collection (step 3).

## What's here

- `prisma/schema.prisma`: characters and one snapshot per character per day (for "most gained" leaderboards).
- `src/lib/blizzard/client.ts`: Battle.net API client (token, profile, equipment with item levels, PvP summary, specs, portrait).
- `src/lib/scoring/cardScore.ts`: card score. Level, gear and honorable kills are each worth 0-60 points, so a card scores about 10-180. HK scales so the world leader gets 60, gear so the best tracked character gets 60.
- `src/lib/scoring/gearScore.ts`: gear score from equipped items, based on the GearScore addon formula, since the API doesn't provide one.
- `src/lib/characters.ts`: fetch and store one character. Skips gear and PvP calls when the character hasn't logged in since the last fetch, and refreshes portraits weekly.
- `src/components/card/`: the character card (step 2). One design for every card, coloured by faction, showing portrait, name (in class colour), race, class, guild, level, region, ruleset, gear score and honorable kills, with the faction emblem in the top corner and faded behind the character (cut out of Blizzard's icons, in `public/emblems/`). Portraits hotlink Blizzard's full-body render (`-main-raw.png`, derived from the stored avatar URL), falling back to the avatar, then to initials. Preview it at `/cards` with real sample characters.
- Login (step 3): `src/lib/auth/`. Battle.net is the only login (OAuth, scopes `openid wow.profile`). Players pick their region on the home page. Sessions are a signed cookie that lasts 30 days.
- Silver, packs and invites (step 3): numbers in `src/lib/game/rules.ts`, logic in `src/lib/game/economy.ts`. 100 silver can be claimed once per UTC day and builds up; a pack costs 20 silver and gives one random tracked character (level 10+); duplicates stack. Each new player who joins through an invite link (`/?ref=CODE`) gives the inviter 100 silver. Claims and packs are single atomic database updates, so double clicks can't claim twice or overspend.
- Starter cards (step 3): on each login we read the WoW Forever characters on the player's Battle.net account, add any we don't track yet, and give one card of each character the first time we see the player owns it.
- Gold and silver: one wallet stored in silver, shown as gold and silver like the game (100 silver = 1 gold). The header shows the balance, the daily claim button and, once claimed, a countdown to the next claim, plus an "Invite friends" panel with the invite link.
- Admin page (`/admin`): add or remove gold and silver, reset the daily claim, and reset your collection back to your starter cards. Only for BattleTags listed in `ADMIN_BATTLETAGS` (in `src/lib/game/rules.ts`, or comma-separated in the Vercel setting of the same name), and it only changes the admin's own account.
- Pages: `/` (login page, or the pack table: 5 packs side by side, opened one by one or all at once), `/collection` (sortable, in a scrollable box with 6 cards per row on desktop), `/characters` (every character with stats: search, filters, ranked by current value or gains; clicking a character anywhere on the site opens it in a pop-up with the card, gains, card score, copies collected and its market; `/characters/[id]` opened directly shows the same as a full page), `/pve`, `/leaderboards` (players only), `/admin`, `/cards` (design preview).
- PvE (`src/lib/game/pve.ts`, first version): 32 Classic zones from level 10, each with 10 fights. A fight takes a team of 5 cards in the zone's level range and is won when the team score reaches its target. Team score = the cards' scores (0-180 each, `cardScore.ts`) with the fight's rule (a stat or class counting double, or needing a tank or healer; the boss needs both), times synergies: 3 DPS/1 tank/1 healer, same ruleset, same region and 5 different classes ×1.25 each, mixed factions ×0.5. Targets climb from what 5 ordinary mid-zone cards score to what 5 top-level cards score with two synergies. Each fight pays once (zone max level ÷ 4 silver), plus 50 silver for clearing a zone, so PvE is finite. Fights are deterministic, so a lost fight can be retried with a better team. Progress is in `PveProgress`, every fight in `PveAttempt`.
- Market (`src/lib/game/market.ts`, `/market`): list a copy for a price (it leaves your collection until it sells or you cancel), buy listed copies, or make an offer on any character (the silver is held) that anyone with a copy can sell into. Sellers pay a 5% fee (`MARKET_FEE_PERCENT` in `rules.ts`), which takes coins out of the game; up to 20 listings and 20 offers each. Every step is one transaction with guarded updates, so a double click or two buyers at once can't sell a card twice or spend coins twice.
- Leaderboards (`src/lib/leaderboards.ts`): players by most cards, most different characters, packs opened, friends invited, most copies of one card and of their own character, and top sellers; characters by level, gear score and honorable kills, either highest now or gained this week, this month or all time (from the daily snapshots), filtered by region, ruleset and faction. Top 50 each.
- `src/jobs/refresh.ts`: daily refresh of every tracked character (level 10+), then updates the top values scores scale against and saves the finish time (`data.refreshedAt`), shown in the site footer as "Card data updated".

## Setup

1. Copy `.env.example` to `.env` and fill in your Battle.net client ID and secret, a Postgres URL, `APP_URL` and `SESSION_SECRET`.
2. `npm install`
3. `npx prisma migrate dev` to create the tables (`npx prisma migrate deploy` on a live server).
4. On https://develop.battle.net, open the client and add `APP_URL/api/auth/callback` (for example `http://localhost:3000/api/auth/callback`) under Redirect URLs.

## Going live (Vercel + Neon, free)

The site runs on Vercel's free Hobby plan in Frankfurt (`vercel.json`), with a free Neon Postgres database in Frankfurt created from Vercel's Storage tab. The daily jobs run on GitHub Actions (`.github/workflows/refresh.yml`), since Vercel's free functions stop after a minute and a refresh takes about 12.

- Vercel settings: `BNET_CLIENT_ID` and `BNET_CLIENT_SECRET` under Environment Variables. Connecting the Neon database adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` itself. `APP_URL` defaults to the project's production domain, and `SESSION_SECRET` defaults to a key derived from the Battle.net secret, so both are optional.
- Each deploy runs `npm run vercel-build`: database migrations (over the unpooled connection), then `next build`.
- On develop.battle.net, add `https://<your domain>/api/auth/callback` under Redirect URLs.
- GitHub repository secrets `DATABASE_URL`, `BNET_CLIENT_ID` and `BNET_CLIENT_SECRET` let the "Card data" workflow run the refresh every day at 04:15 UTC and the guild seed on Mondays. Actions > Card data > Run workflow starts either one by hand (pick `seed` the first time to fill the pack pool).

## Commands

- `npm run fetch-character -- us "Tommy Diamondhorn"`: fetch one character and print it (and save it if `DATABASE_URL` is set).
- `npm run seed`: fill the pack pool from guild rosters (WoW Forever's API has no leaderboards or character lists, but guild rosters work). Reads six starter guilds plus the guild of every tracked character, adds members at level 10+, and skips characters already tracked. The starter guilds hold about 1,750 characters, which takes roughly 12 minutes. `npm run seed -- eu:nihilum --max 200` reads chosen guilds only. Run it again now and then: guilds of new players get picked up.
- `npm run refresh`: refresh all tracked characters. Run it once a day.
- `npm test`: scoring and mapping tests.
- `npm run dev`: the website.

## How WoW Forever's API differs

- There are no realms. A character is found by region and a slug of first name and surname (`tommy-diamondhorn`), in the `profile-forever-{region}` namespace. Instead of a realm type, each character has a ruleset: PvP, Normal, Roleplay or Roleplay PvP.
- The equipment endpoint doesn't send item levels, and there's no average item level on the profile. We look each item up in WoW Forever's item data, then in Classic Era's. Items in neither (WoW Forever's own versions, such as random "of Stamina" items) get required level + 5, the usual gap for Classic gear below raid level, and items with no required level either get the average of the character's other gear. Item data saying level 1 (PvP insignias) is kept, so those score 0. Item levels are cached per process.
- Specs come from the specializations endpoint: the tree with the most points in the active group.

## Open items

- The required level + 5 estimate is right for most leveling and dungeon gear but too low for raid gear (required level 60, item level 66-88). Gear scores match aotc.gg within 2 points on four characters, including the top one (Sealion Forever, EU, 792).
- Battle.net's account character list (`/profile/user/wow`) for WoW Forever hasn't been tried with a real login yet (it needs a player's own token). We take each character's slug from its link and fall back to "first name surname". If a login finds no characters, the server log says why.
- Packs draw from tracked characters only. `npm run seed` fills the pool from guild rosters; characters with no guild are only found when their owner logs in.
- Feral druids count as DPS until we can read talents.
- In a Claude cloud environment, Node's `fetch` only goes through the network proxy (which adds the Battle.net secret) when `NODE_USE_ENV_PROXY=1` is set.
