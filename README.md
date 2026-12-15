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
