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
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |

### Accounts

Browsing needs no setup. To turn on sign-in, copy `.env.example` to
`.env.local`, fill it in, then run `npm run db:migrate`.

## Roadmap

1. **Browse:** home page and anime detail pages (done)
2. **Find:** search and filters (done)
3. **Accounts:** Discord and Google login and watchlists with ratings (done)
4. **Lootboxes:** a daily box of collectable characters, rarer the more popular
   they are, with a double box every 7th day and trade-ins: 10 cards for a new
   box. The lineup lists the popular characters, hidden until you find them
   (done)
5. **More to browse:** manga, characters and voice actors (done)
6. **Seasonal calendar:** what airs on which day (done)
7. **Public profiles:** change your picture and description, pick your top 5
   favorite anime, and show off your list and character collection (done)
8. **Design:** a paper cut-out sky and town in light blue; every color lives in
   `src/app/globals.css` (done)

### Going live

The site needs a host that runs Next.js and shares its `use cache: remote`
storage between servers, such as Vercel. Set every variable from `.env.example`
there, with `BETTER_AUTH_URL` as the live address and a new
`BETTER_AUTH_SECRET`. Then add the live redirect URLs to the Discord and Google
apps.

### Future notes

- **Better character popularity.** Rankings and card rarities use AniList's
  favorite counts, and some of the top characters feel out of place. Look into
  blending in a second source, such as MyAnimeList favorites, or votes from
  Anibase members.
- **Dark mode** for the whole site.

## Data rules

AniList's terms forbid mass collection of its data. Fetch on demand through
`src/lib/anilist.ts` and cache briefly; don't copy the catalogue into a database.
