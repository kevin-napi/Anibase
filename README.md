# Anistub

An anime database, built with Next.js. Anime data comes from the
[AniList API](https://docs.anilist.co).

## Development

Requires Node.js 22.18 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

| Command               | What it does                                        |
| --------------------- | --------------------------------------------------- |
| `npm test`            | Unit tests                                          |
| `npm run lint`        | ESLint                                              |
| `npm run build`       | Type check and production build                     |
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:migrate`  | Apply migrations to `DATABASE_URL`                  |

### Accounts

Browsing needs no setup. To turn on sign-in, copy `.env.example` to
`.env.local`, fill it in, then run `npm run db:migrate`.

## Roadmap

1. **Browse:** home page and anime detail pages (done)
2. **Find:** one search for anime, manga, characters, voices and the forum, and
   filters for anime and manga (done)
3. **Accounts:** Discord and Google login, and anime and manga lists with
   ratings, which can be imported from AniList and MyAnimeList (done)
4. **Lootboxes:** a daily box of collectable characters, rarer the more popular
   they are, with a double box every 7th day and trade-ins: 10 cards for a new
   box. The lineup lists the popular characters, hidden until you find them
   (done)
5. **More to browse:** manga, characters and voice actors (done)
6. **Seasonal calendar:** what airs on which day, and what's coming in the next
   four seasons (done)
7. **Public profiles:** a passport with your picture, description and stamps,
   your top 5 favorite anime, manga, characters and voice actors, your whole
   list as covers or a table, and your character collection (done)
8. **Reviews:** one per person for each anime or manga, signed with their
   public profile; others can report them to moderators (done)
9. **Friends:** add each other from profiles or by username, with a similarity
   bar that compares the anime both have watched, or block people (done)
10. **Forum:** boards with topics and replies, images, spoilers, quotes and
    polls; the boards are listed in `src/lib/forum.ts`. A bell tells people when
    someone replies to their topic or quotes them (done)
11. **Messages:** friends can write to each other in private (done)
12. **Design:** a paper cut-out sky and town in light blue, with a
    night version for dark mode; every color lives in `src/app/globals.css` (done)

### Back burner

Ideas for later, in no order:

- More for Shasho: upcoming anime and events, looking up characters,
  profiles, similarity, and the daily box
- A private contact address on the privacy page (`src/app/privacy/page.tsx`),
  which only points to the public feedback board for now
- Posts from X shown on the site
- Shasho on the site too, as a bot that sends new users a welcome message

Features other sites have and this one doesn't, the best fit for a group of friends
first:

- What friends gave an anime, on its page
- What to watch together: what several friends all plan to watch, and a draw from it
- Private notes on what's on your list
- Rewatches, with a date for each
- Only your own shows on the calendar, and a feed for calendar apps
- A notification when something you finished gets a sequel
- What friends watched and scored lately, on one page
- Trading cards with friends, and a wishlist of characters
- Downloading your list as a file
- Your own lists on a theme, also together with friends
- A watch order for long series
- Similar anime on each page, and recommending one to a friend
- A daily game of guessing an anime or character
- A bingo card or a league for each season
- Sending changes to an AniList account too

### Holidays

The site dresses up for the days in `HOLIDAYS` in `src/lib/holiday.ts`: New Year,
Valentine's Day, the cherry blossoms, Tanabata, Halloween and Christmas. A script
in the page decides that by the visitor's own date, so pages can still be made in
advance. For another one, add:

- **Its days** to `HOLIDAYS`
- **What hangs below the header, what falls, and its things in the town** to the
  end of `src/app/globals.css`, along with a `@custom-variant`, so that class
  names can start with it
- **What Shasho wears** to `src/components/holidays.tsx`

To see one, change the date of your device.

### Shasho, the Discord bot

She posts the welcome message, the rules and buttons for picking roles. She runs
on the website: Discord calls `/api/discord` when someone presses a button. What
she says is in `src/lib/shasho.ts`.

1. Create an app at https://discord.com/developers/applications, and set
   `DISCORD_BOT_PUBLIC_KEY` and `DISCORD_BOT_TOKEN` where the site is hosted.
2. Once that's deployed, save `https://<the site>/api/discord` as the app's
   Interactions Endpoint URL. That also adds her commands. Later ones add
   themselves within minutes; after changing one, clear the URL and save it again.
3. Invite her with the permissions View Channels, Send Messages, Embed Links and
   Manage Roles, and the scopes `bot` and `applications.commands`.
4. In each channel, type `/post` and choose the message. Only people who can
   manage the server see that command.

Anyone can use `/anime` and `/manga` to look up a title. She picks the one with
that name among the 25 most popular results, or else the most popular. The whole
channel sees the answer. Lookups share the site's AniList limit, but leave the last
requests for opening pages.

`/episodes start` makes her announce new episodes in that channel, for the same
anime that get episode topics, and `/episodes stop` ends it. For that, something
has to POST to `/api/discord/timetable`, without a password. A job on cron-job.org
does so every 30 minutes; more often would keep the database awake all month. As a
backup there's `.github/workflows/timetable.yml`, but GitHub only runs that a few
times a day, and turns it off after 60 days without a commit. Episodes that aired
over 12 hours ago aren't announced any more. To notify the "New episodes" role, she
needs "Mention @everyone, @here, and All Roles" in that channel.
`/episodes test` posts the latest one as an example, without notifying anyone.

The first `/post` makes the roles she hands out (`ROLE_NAMES`). She uses roles
that already have those names, and anyone can take them, so check first that they
don't open private channels.

### Gifts

Admins can give boxes and cards in our own Discord server, with `/gift boxes`,
`/gift card` and `/gift log`. Set `DISCORD_SERVER_ID` to that server's id where the
site is hosted, and Shasho adds the command there within minutes. Without it, there
are no gifts and no log.

- **Who:** admins and owners, not other moderators, and nobody while they're muted.
  The `moderator` table decides that, not Discord, so they need their Discord
  account connected on Anistub.
  Discord only shows the command to people who can manage the server; Server Settings,
  Integrations can show it to a role too.
- **Limits:** 10 boxes and 5 cards a day for each admin, and nothing for
  themselves (`src/lib/gifts.ts`). Owners have no limits.
- **In private:** only the admin sees her answers. She tells the receiver in a
  private message, without saying who gave it. If they don't take those, she makes a
  private thread with them in the channel where the command was used. For that she
  needs Create Private Threads and Send Messages in Threads, and they have to be able
  to see that channel. People with Manage Threads can see private threads too.
- **Odds and stamps:** gift boxes have the odds of a daily box, and don't count for
  the streak. Cards that an admin picked can be traded in and count as found, but
  not for the headliner stamp or the odds check.
- **The log:** `bot_log` has every gift, also refused ones, and every use of `/post`
  and `/episodes` in that server. Deleting messages or accounts doesn't change it, and
  neither the site nor Shasho can. Rows go after a year. Cards that were only looked
  up are in the table, but not in `/gift log`.

### Browse pages

`/anime` and `/manga` are for people who don't know what they want yet, as a
trip by train: each genre is a ticket to a place, the rows are trains with a
cover in every window, and themes are the stops of seven lines, all on the map at
`/anime/themes`. The full lists with filters are at `/search` and
`/manga/search`; old `/manga?genre=...` addresses lead there.

The search box on them finds titles of that kind on Enter. While someone types, it
only suggests genres and themes, as those need no request to AniList
(`src/lib/browse-stops.ts`). The page of a theme has one that only finds titles
with that theme.

AniList misses parts of words: "cyber" doesn't find "Cyberpunk". So every search
for a title also looks through the 600 most popular anime or manga, or the theme's
200, which are kept for a day (`findOwn` in `src/lib/anilist.ts`). Whole names come
first, then whole words and starts of them, then other parts of words. Sorted
another way, a search with more than 50 matches on AniList has only those.

The lists count as 12 requests each and 4 for a theme. The popular ones only load
while 20 would be left, so after a release it can take an hour or two until all are
there: searches and the job that wakes Shasho load a few at a time. Until then, and
for titles that aren't on them, there's only what AniList finds.

- **A genre's character:** change the AniList id in `GENRE_TICKETS` in
  `src/lib/browse.ts`. Its color is in `src/app/globals.css` and its scenery in
  `src/components/genre-scene.tsx`.
- **A theme:** edit `THEME_LINES` in `src/lib/themes.ts`. `tag` is AniList's exact
  name for it. A line has room for four or five.
- **The rows:** `browseRows` in `src/lib/browse.ts`. Each is a search, which its
  "See all" opens.

AniList counts every list in a request towards its 30 a minute. The rows of
`/anime` count as 4 and those of `/manga` as 5, at most about once an hour, and
the characters as 1 a day for both. "Surprise me" chooses from 100 to 200
well-rated titles, but only 12 anime and 12 manga within an hour, so that
clicking on and on can't use up the limit. A search for everything counts as 5.
Those and list imports wait when fewer than 10 would be left, so that pages keep
opening, and once AniList refuses a request, nothing asks again until it's ready
(see `src/lib/allowance.ts`).

### Top 100s

`/top` and `/top/manga` show five lists each, on a board like the ones at a
station. To add or change one, edit `TOP_LISTS` in `src/lib/top.ts`. AniList does
the ranking; people's ratings on Anistub don't count yet.

### Stamps

The badges on profiles are called stamps, as they're in a passport. They aren't
stored anywhere: `src/lib/badges.ts` has the rules, and `getBadgeFacts` in
`src/lib/passport-data.ts` counts what they need when a page is shown. They give
nothing, so cheating gains nothing.

- **To add or change one:** edit `BADGES` in `src/lib/badges.ts`, easiest first.
  An entry has the texts, the goal, what it counts, and its look: a shape, an ink
  from `src/app/globals.css` and a line drawing of 24 by 24.
- **To count something new:** add it to `BadgeFacts` and `getBadgeFacts`. If
  people can hide it, it belongs in `list` or `collection`, and the badge needs
  the matching `from`. Then others see neither the stamp nor whether it's earned.
- **What can be lost:** streaks count the longest one ever, and traded cards still
  count. The rest follows what's there now, such as friends and reviews, without
  what moderators removed.

### Up next

The home page starts with the next episodes of what the visitor is watching
(`src/lib/up-next.ts`), six at most and three on phones. A show that's still airing
only counts the episodes that are out, so it stays away until there's a new one,
unless AniList has no schedule for it. The strip is left out when it takes longer
than a second to load, or when AniList's limit is almost used up.

### Year recap

`/list/recap` shows what someone finished in a year: hours, favorites, genres,
months, studio, average score and box streak (`src/lib/recap.ts`). "Save as
picture" draws the same year as a poster of a train, on the server, in
`src/app/list/recap/picture/route.tsx`, 30 times a day per person at most
(`recap_log`). Both are only for the person themselves. A name with letters that the
fonts in `src/assets` don't have is left off, as Google would be asked for those.

It goes by `list_entry.finished_on`. Completing something sets that to the
visitor's own day; rating it later keeps it, and starting over clears it. Imports
take it from the other site, and fill it in where it was missing. Nobody knows it
for older entries, so those stay out until their owner picks a month at
`/list/recap/dates` or a day on its own page. Until the
end of January, the recap opens on the year before. A month is saved as its first day.

### Stats

`/list/stats` shows what someone's whole list says, for anime and manga: time or
chapters, scores, years, genres, studios, and where they differ from everyone on
AniList (`src/lib/stats.ts`). It's only for the person themselves. It counts what
they started, without rewatches, as lists don't have those. Averages of a genre or
studio need five scores. Very long lists can need more than one try, as AniList is
asked about 50 titles at a time.

### Testing boxes

Under `npm run dev`, the daily box page also has free test boxes and a check of
the odds, once the daily box is open. Production builds leave them out.

### Episode topics

The Episodes board fills itself: visits to the forum open topics for episodes
that aired in the last week, if the anime is popular enough (see
`src/lib/episodes.ts`). People rate episodes there from 1 to 5, and anime pages
show the averages.

### Notifications

The bell tells people about new forum topics, replies, friend requests, messages
from friends, and planned anime whose first episode airs within a day. The anime
come from the timetable: the job that wakes Shasho makes those
notifications too, also without a Discord bot (see `src/lib/airing-notices.ts`).
Anime that AniList has no airing times for don't get any. Topics on the Episodes
board, which the site starts itself, don't notify anyone. Notifications about
anime are deleted after 30 days, and new topics are only news for as long. Those
about topics, friends and messages have no rows of their own: they come from
`post`, `friendship` and `conversation_member`. A row in `notification` for a
topic's opening post means that someone has read it.

Each kind has a switch in the account settings. For a new one, add a column to
`notification_settings` and a line to `SWITCHES` in `src/lib/notifications.ts`,
and check it where the notifications are made.

### Messages

Only friends can write to each other, in plain text, up to 2,000 characters and
30 messages in 10 minutes (see `src/lib/messages.ts`). Once a friendship ends,
both can still read the conversation. An open conversation looks for new messages
every 30 seconds.

A conversation's address has the other person's id, and `src/lib/message-data.ts`
always looks it up together with the signed-in person's, so nobody can reach one
they aren't part of. Moderators only see single messages that someone reported.

Deleting an account deletes its conversations for both people. Messages with an
open report are copied to `kept_message` first, whoever wrote them, until a
moderator is done with them. With a copy, moderators can still ban a writer who
deleted their account: the ban applies once they sign up with the same login.

### Images in posts

Browsers shrink pictures before uploading them, and they are kept in the
database, up to 50 MB per person and 500 MB in all (see
`src/lib/image-data.ts`). Move them to object storage if the forum outgrows
that.

### Uploaded profile pictures

Owners, and people they allow at `/moderation/staff`, can upload a picture on
their own passport. The browser sends only the chosen part, and the server draws
it again at 480 by 640 (`src/lib/picture-file.ts`), which drops everything else in
the file. Everyone has one at most, in `profile_picture`, and it's deleted once
their profile uses something else.

One person can upload 20 a day, a picture takes up to 150 KB, and all of them
together up to 50 MB, apart from the 500 MB for posts (see
`src/lib/picture-data.ts`). Whoever can ban or mute someone can also remove their
picture.

### Pictures of characters

Staff, and people who can upload a profile picture, can add up to 10 pictures to
a character on its page. The browser crops them to the shape of a card, and the
server makes them again at 450 by 700, one by one, like profile pictures. They're
kept in `character_picture`. One person can add 100 a day, and all of them
together 150 MB (`src/lib/gallery-data.ts`).

Whoever owns the card can use one as their profile picture, and then can't trade
their last copy of it. Staff and whoever added a picture can remove it. Profiles
with it go back to the character's picture from AniList.

### Two databases

Neon has two branches: `production` for the live site and `development`, with
the same tables but none of its data, for `.env.local`. When the tables change,
run `npm run db:migrate` against both, `development` first. A build for the
live site stops when `production` is behind, so the old version stays up.

### Logs

On the server, `src/lib/log.ts` leaves the values of queries out of whatever is
logged, as those can be messages or sign-in codes. Locally they stay in.

### Moderators

Whoever changes or deletes a reported post or review, or deletes their account,
doesn't get out of the report: `kept_post` has a copy for moderators, with its
pictures in `kept_image`, until they're done with it. These pictures have 150 MB
of their own, 30 MB for each writer (see `src/lib/kept-data.ts`).

Moderators settle reported reviews, posts and messages at `/moderation`, can pin
and close forum topics, and can ban people from posting for a while or for good.
One person can send 20 reports a day (`REPORTS_PER_DAY` in `src/lib/review.ts`).

There are three roles, each with a badge of its own. The rules are in
`src/lib/staff.ts`, `src/lib/staff-data.ts` and `src/lib/ban-data.ts`.

- **Moderators** can do all of the above.
- **Admins** can also give gifts (see "Gifts") and mute staff.
- **Owners** can also give gifts without limits, even to themselves, and choose the
  moderators and admins at `/moderation/staff`. To make someone an owner, add their
  user id to the `moderator` table of that database, with `is_owner`.

Nobody can ban staff. Owners and admins can mute admins and moderators for an hour,
a day or a week, but never an owner or themselves. A mute does what a ban does, and
is a row in `ban` with `is_mute`. Muted staff keep their moderation tools, but can't
decide on what they wrote themselves, give gifts, or use `/post` and `/episodes` in
our own Discord server. Only owners and admins who aren't muted can lift the mute of
someone on the team. It goes on if they lose their role, and then any moderator can
lift it.

Bans outlast deleted accounts by keeping a code of the logins made with
`BETTER_AUTH_SECRET`, so changing that secret lets people who delete their
account come back.

### Tests

`npm test` runs the tests. The ones that need a database look for a Postgres server
and are skipped without one. Point them at any that lets you create databases;
they make their own and delete it again:

```bash
TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres npm test
```

`.github/workflows/tests.yml` runs them on every push, with a database, along with
ESLint and the type check. It doesn't keep Vercel from publishing: for that, have
Vercel wait for it (Settings, Deployment Checks), or protect `main` on GitHub.

### Going live

The site needs a host that runs Next.js and shares its `use cache: remote`
storage between servers, such as Vercel. Set every variable from `.env.example`
there, with `BETTER_AUTH_URL` as the live address and a new
`BETTER_AUTH_SECRET`. Then add the live redirect URLs to the Discord and Google
apps.

## Data rules

AniList's terms forbid mass collection of its data. Fetch on demand through
`src/lib/anilist.ts` and cache briefly; don't copy the catalogue into a database.
