# Wizards posts: one notification per post, rules on top (R3, approved 2026-12-14)

Push for Wizards' Announcements posts (`secret-lair`, `commander-decklists`, `wizards-news`). On Dec 14, 2026 the Commander
Brackets Beta Update and the Commander Banned and Restricted Announcement landed together, and the Holiday Promo Card two
hours later. Home listed all three, but the phone showed only the promo. Bug: #3894.

Canvas: https://claude.ai/artifact/BSFqKCCcwDS2Zf822wyqZZ (boards The calls, On the phone). R1 (one rebuilt push, "N new
posts") and R2 (one push, lead post's words, no art) are superseded by R3, Hugh's pick on 2026-12-14.

## Cause (from code; production outbox not read)
- `toMessage` (`src/lib/push/message.ts`) tags every post push with its KIND. `public/sw.js` `showPush` passes `tag` to
  `showNotification`, so a newer same-tag notification silently replaces the older one.
- The two rules posts most likely went out in one flush as "Wizards news: 2 new posts". The promo came in a later
  15-minute run, after those rows were sent, so it went out alone with the same tag and replaced them.
- Also possible: `showPush` draws nothing while an app window is focused (Q3).
- `classifyAnnouncement` (`src/lib/announcements/classify.ts`) has no rules class. Brackets and B&R are plain `wizards-news`.

## The calls (P1–P6)
- **P1 Every post is its own notification.** A Wizards post push is tagged by its post (`<kind>:<key>`, as `spare-request`
  and `trade` already are) and never collapsed, live or in the morning release. `collapse` groups each Announcements item
  alone. A drop's sale-time push is unchanged.
- **P2 Rules posts are told apart.** The classifier flags a post as rules when its title names Brackets, Game Changers,
  Banned and Restricted (or B&R) or the Commander Format Panel. The post stays in its kind: no new Settings tick, no
  migration of `wizards_announcements.kind`. Where the flag lives (a column or computed at read) is engineering's call.
- **P3 Rules land on top.** One run's post pushes go out lowest rank first: other news, Secret Lair, Commander decklists,
  then rules. The rules post is the newest notification and sits on top of the shade. `planDevice` already sends oldest
  first, so this changes its sort for Announcements items: by rank, then by time. A post in a later run sits above
  earlier ones (newest first, like every app); every post stays.
- **P4 Each keeps today's single-post words.** Its title with the trailing date cut (`– December 14, 2026`: a dash
  followed by a date at the end of the title), its summary (or "Read it on Wizards."), and its hero as `image`. A tap
  opens the post through `/out/wizards/<id>`. The `many.post` copy ("N new posts") goes unused for posts.
- **P5 The 9 AM release follows P3**: one notification per held post, in rank order, rules last.
- **P6 Out of scope:** how Home announces the brackets change (#3893).

## Open questions (drawn answers stand until Hugh rules)
- **Q1** Does a rules post push when the reader unticked its kind? Drawn: no, it follows the tick.
- **Q2** Does a rules post skip the overnight hold? Drawn: no. Superseded by #3897 (whether to keep the hold at all).
- **Q3** Show the push while the app is open in front? Drawn: no change.
- **Q4** Cap a busy 9 AM release? Drawn: no cap. Also covered by #3897.

## Tests to add
- `message.test.ts`: two posts of one kind give two messages with distinct tags; the date suffix is cut.
- `plan.test.ts`: a rules post and a promo in one run → the promo is sent first and the rules post last; the morning release orders by rank.
- `classify.test.ts`: rules flag on the Dec 14 titles; none on the Holiday Promo Card or Secret Lair titles.

## Evidence
Hugh's screenshots, Dec 14:
- Home: https://github.com/featherweight-design/the-99/blob/design-assets/issues/2026-12-14/wizards-home-today-three-posts.png?raw=true
- Phone: https://github.com/featherweight-design/the-99/blob/design-assets/issues/2026-12-14/wizards-push-only-promo.png?raw=true
