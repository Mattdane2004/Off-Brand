# Off Brand

A daily logo design game: short rounds that train your eye for colour, shape and detail.

## How it's built and hosted

- **Code:** Vite + React + TypeScript, in this repo.
- **Hosting:** Cloudflare Workers (static assets). `wrangler.jsonc` tells Cloudflare to serve the built `dist` folder.
- **Deploys:** Cloudflare is connected to this repo. Every push to `main` builds and goes live automatically.

## Run it locally

```
npm install
npm run dev
```

## Cloudflare build settings

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

## Game modes

- **Daily:** the same five rounds for everyone, new at midnight UTC, one go per day. Signed-in players go on the daily leaderboard. The server re-scores every submission from the answers, so scores can't be faked.
- **Free play:** five random rounds at Easy, Medium or Hard. Your best per difficulty is saved in the browser.
- **Rounds:** Colour match (rebuild a famous brand colour from memory), Missing piece, Spot the fake, Name that logo.
- **Logos:** 165 real brand logos from [Simple Icons](https://simpleicons.org) (CC0 data; the trademarks belong to their owners). They live in `src/game/brands.json`. To add or remove brands, edit the lists in `scripts/build-brands.cjs` and run `node scripts/build-brands.cjs`.

## How the pieces fit

- `src/` is the React site. `src/game/` holds the round generator and scoring, shared with the server.
- `worker/index.ts` is the Cloudflare Worker that answers `/api/*` (email log in and sign up, score submission, leaderboard).
- The leaderboard lives in a Cloudflare D1 database called `off-brand-db`. Its tables are in `migrations/`.

## Accounts

Players sign up with a display name, email and password. Passwords are hashed with PBKDF2-SHA256 in the Worker; there is no password reset yet.
