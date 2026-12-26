# Feature posts: New in The 99

Handoff `design/design_handoff_the99_feature_posts/`. Behind `FEATURE_POSTS_ENABLED`, which All features leaves out. A page per big feature at `/new/<slug>`, the list at `/new`, a card on Home and a row on About. Not to be confused with `/announcements`, which holds Wizards' posts.

## Where things are

- `src/lib/copy/news-posts.ts`: every word of every page, one entry per post. `src/lib/copy/news.ts`: the words they share.
- `src/lib/news/posts.ts`: everything about a post that is not a word (address, day, switch, pictures, links, cards). `posts.test.ts` fails when the two disagree on the number of steps or places.
- `src/lib/news/shots.ts` and `public/news/<shot>-{p,d}.webp`: the pictures, at phone and desktop width.
- `src/lib/news/home-rule.ts`: which post Home shows. `src/lib/news/yours.ts`: the reader's commanders with strategies.

## Rules

- **A post is out only while its feature is on for the reader** (`live`). A feature with no switch names none.
- **Set `day` to the day the feature turns on for everyone.** Home shows a post only to accounts that existed before the day after it (`dayAfter`, against `check_in_state.first_seen_at`). Lore and Strategies carry placeholder days.
- **Home shows the newest live post and never the one before.** Opened or closed, it is `new:<id>` in `user_prefs.about_seen_ids`: no table of its own.
- **Copy**: `note` is Hugh speaking, so it alone may use an exclamation mark. `went` is for a curious reader who was not there for the build: say what was tested, how many, and what the result means, and explain a term such as precon or EDHREC. Pictures show the deck the page talks about, or the page says it was another test.
- `/new` is public (`src/proxy.ts`) and in the sitemap while the app-wide switch is on.

## To add one

Its words, its entry in `posts.ts`, its pictures with their sizes, and a state in `src/lib/preview/screens.ts` (`newPosts`), so it can be edited on staging before its feature is on.
