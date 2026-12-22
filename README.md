# Anibase

An anime database, built with Next.js. Anime data comes from the
[AniList API](https://docs.anilist.co).

## Development

Requires Node.js 22.18 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run lint` | ESLint |
| `npm run build` | Type check and production build |

## Roadmap

1. **Browse:** home page and anime detail pages (done)
2. **Find:** search and filters (done), seasonal calendar
3. **Accounts:** Discord and Google login, watchlists and ratings
4. **Lootboxes:** collectable characters, rarer the more popular they are

## Data rules

AniList's terms forbid mass collection of its data. Fetch on demand through
`src/lib/anilist.ts` and cache briefly; don't copy the catalogue into a database.
