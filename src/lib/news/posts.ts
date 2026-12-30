import { strategyIdeasEnabled } from "../commander-strategies/flag";
import { newsPostsCopy, type NewsPostCopy, type NewsPostId } from "../copy/news-posts";
import { guidedV2Enabled } from "../guided/v2/flag";
import { howDeckWinsEnabled } from "../how-deck-wins/flag";
import { loreEnabled } from "../lore/flag";
import { stackGuideEnabled } from "../rules/stack-flag";
import type { ShotId } from "./shots";

/**
 * The feature pages at `/new` (handoff `design/design_handoff_the99_feature_posts/`), newest first: everything about a post
 * that is not a word. The words are `lib/copy/news-posts.ts`, under the same id, one `steps` and one `where` entry each.
 *
 * To add one: its words there, its entry here, its pictures in `public/news/` with their sizes in `shots.ts`. A post whose feature
 * has a switch names it in `live`, so nobody reads about something they cannot open. Set `day` to the day the feature turns
 * on for everyone: Home shows a post only to accounts older than it.
 */
export type NewsPostSpec = {
  slug: string;
  /** The day the feature reached everyone, `YYYY-MM-DD`. Drawn as its month. */
  day: string;
  /** The feature's own switch. Absent: on for everyone. */
  live?: (env: NodeJS.ProcessEnv) => boolean;
  /** Where the button under the hook goes. */
  href: string;
  /** The feature uses AI: the page links to /ai. */
  ai?: true;
  steps: readonly ({ shot: ShotId; /** The picture goes on past its edge, so its foot fades. */ fade?: true } | { /** The stack guide's example, played on the page, where a picture would be. */ example: true })[];
  where: readonly { icon: NewsIcon; href: string }[];
  /** The middle card's art, blurred behind the head and drawn as the thumbnail in the list. */
  art: string;
  cards: readonly [string, string, string];
};
/** The nav glyph beside a place (`NavIcon`). */
export type NewsIcon = "/" | "/collection" | "/commanders" | "/discover" | "/decks" | "/friends";

export const NEWS_POSTS: Readonly<Record<NewsPostId, NewsPostSpec>> = {
  rules: {
    slug: "rules-at-your-table",
    // A placeholder until the day it turns on for everyone.
    day: "2027-03-15",
    live: stackGuideEnabled,
    href: "/rules",
    steps: [{ example: true }, { shot: "r2" }, { shot: "r3" }, { shot: "r4" }],
    where: [{ icon: "/", href: "/" }, { icon: "/discover", href: "/rules" }, { icon: "/collection", href: "/collection" }],
    art: "https://cards.scryfall.io/art_crop/front/4/f/4f616706-ec97-4923-bb1e-11a69fbaa1f8.jpg?1783909630",
    cards: [
      "https://cards.scryfall.io/normal/front/2/7/276f5cee-a501-4658-bd4d-7a044bf1ccbc.jpg?1783907345", // Craterhoof Behemoth
      "https://cards.scryfall.io/normal/front/4/f/4f616706-ec97-4923-bb1e-11a69fbaa1f8.jpg?1783909630", // Counterspell
      "https://cards.scryfall.io/normal/front/8/3/83d0b761-d694-4232-9f40-5bd8c82a05f1.jpg?1783906053", // Swan Song
    ],
  },
  strategies: {
    slug: "strategies-for-your-commander",
    // A placeholder until the day it turns on for everyone.
    day: "2027-02-24",
    live: strategyIdeasEnabled,
    href: "/commanders",
    ai: true,
    steps: [{ shot: "list", fade: true }, { shot: "how", fade: true }, { shot: "build" }, { shot: "refine", fade: true }],
    where: [{ icon: "/commanders", href: "/commanders" }, { icon: "/decks", href: "/decks/new" }, { icon: "/decks", href: "/decks" }],
    art: "https://cards.scryfall.io/art_crop/front/7/0/705b4d97-2f50-47f7-9053-d748f4337553.jpg?1783904538",
    cards: [
      "https://cards.scryfall.io/normal/front/a/5/a577ba08-0aa8-45be-aa83-d5078770127c.jpg?1783908078", // Edgar Markov
      "https://cards.scryfall.io/normal/front/7/0/705b4d97-2f50-47f7-9053-d748f4337553.jpg?1783904538", // Muldrotha, the Gravetide
      "https://cards.scryfall.io/normal/front/d/0/d0d33d52-3d28-4635-b985-51e126289259.jpg?1783930136", // Atraxa, Praetors' Voice
    ],
  },
  lore: {
    slug: "lore",
    // A placeholder until the first piece is out.
    day: "2027-02-15",
    live: loreEnabled,
    href: "/lore",
    steps: [{ shot: "l1" }, { shot: "l2", fade: true }, { shot: "l3", fade: true }],
    where: [{ icon: "/", href: "/" }, { icon: "/discover", href: "/lore" }],
    art: "https://cards.scryfall.io/art_crop/front/1/a/1ae63298-f198-4304-acca-d867835130d4.jpg?1794579717",
    cards: [
      "https://cards.scryfall.io/normal/front/8/5/85960e36-fe7b-4ec2-8e97-bcb41966a3f7.jpg?1794579727", // Goramou the Coral-Taken
      "https://cards.scryfall.io/normal/front/1/a/1ae63298-f198-4304-acca-d867835130d4.jpg?1794579717", // Salinae, the Ocean Mother
      "https://cards.scryfall.io/normal/front/6/8/68803f4c-4be7-489d-9edf-474e15d70191.jpg?1794627186", // Tecton, Malignant Ruin
    ],
  },
  wins: {
    slug: "how-this-deck-wins",
    day: "2026-12-25",
    live: howDeckWinsEnabled,
    href: "/decks",
    ai: true,
    steps: [{ shot: "w1" }, { shot: "w2" }, { shot: "w4", fade: true }],
    where: [{ icon: "/decks", href: "/decks" }],
    art: "https://cards.scryfall.io/art_crop/front/f/b/fb97e2a1-0e86-4c12-8d31-6ff7b825ca10.jpg?1783905133",
    cards: [
      "https://cards.scryfall.io/normal/front/0/b/0b12e4b7-2c45-4795-94d3-901f89b8f290.jpg?1783930692", // Fiery Emancipation
      "https://cards.scryfall.io/normal/front/f/b/fb97e2a1-0e86-4c12-8d31-6ff7b825ca10.jpg?1783905133", // Kratos, God of War
      "https://cards.scryfall.io/normal/front/c/5/c5323fe7-d9df-4287-ae13-d9db35f7973b.jpg?1783912998", // Disrupt Decorum
    ],
  },
  guided: {
    slug: "guided-build",
    day: "2026-12-21",
    live: guidedV2Enabled,
    href: "/decks/new",
    ai: true,
    steps: [{ shot: "g1" }, { shot: "g2", fade: true }, { shot: "g3", fade: true }],
    where: [{ icon: "/decks", href: "/decks/new" }, { icon: "/commanders", href: "/commanders" }],
    art: "https://cards.scryfall.io/art_crop/front/f/e/fe2fe8fa-3b99-44c1-bab9-922e5c864952.jpg?1784377043",
    cards: [
      "https://cards.scryfall.io/normal/front/8/a/8a448dbf-08a1-4145-a4b2-0265cc9f2e53.jpg?1783935094", // Ezuri, Renegade Leader
      "https://cards.scryfall.io/normal/front/f/e/fe2fe8fa-3b99-44c1-bab9-922e5c864952.jpg?1784377043", // Thranduil, the Elvenking
      "https://cards.scryfall.io/normal/front/8/d/8d4e5480-a287-4a25-b855-a26dae555b1c.jpg?1783909053", // Lathril, Blade of the Elves
    ],
  },
  trades: {
    slug: "trade-with-friends",
    day: "2026-11-28",
    href: "/friends",
    steps: [{ shot: "t1", fade: true }, { shot: "t2" }, { shot: "t3" }],
    where: [{ icon: "/friends", href: "/friends" }, { icon: "/decks", href: "/decks" }],
    art: "https://cards.scryfall.io/art_crop/front/d/f/dfb7c4b9-f2f4-4d4e-baf2-86551c8150fe.jpg?1783913339",
    cards: [
      "https://cards.scryfall.io/normal/front/d/a/daaa7b7e-76fc-47a0-a58d-1169be1aa335.jpg?1783906046", // Organic Extinction
      "https://cards.scryfall.io/normal/front/d/f/dfb7c4b9-f2f4-4d4e-baf2-86551c8150fe.jpg?1783913339", // Cyclonic Rift
      "https://cards.scryfall.io/normal/front/1/d/1d8b007b-3169-4ee3-80c7-781fc096fc7a.jpg?1783903215", // Skullclamp
    ],
  },
  tracker: {
    slug: "life-tracker",
    day: "2026-11-21",
    href: "/",
    steps: [{ shot: "p1" }, { shot: "p2" }, { shot: "p3" }],
    where: [{ icon: "/", href: "/" }, { icon: "/friends", href: "/friends" }],
    art: "https://cards.scryfall.io/art_crop/front/c/f/cfb80c75-4b1b-4f25-923a-933855e7345c.jpg?1783904269",
    cards: [
      "https://cards.scryfall.io/normal/front/b/c/bc4a65de-23b5-48f0-b8b7-94608eaced3e.jpg?1783913733", // Gishath, Sun's Avatar
      "https://cards.scryfall.io/normal/front/c/f/cfb80c75-4b1b-4f25-923a-933855e7345c.jpg?1783904269", // The Wise Mothman
      "https://cards.scryfall.io/normal/front/0/f/0fdae05f-7bdc-45fb-b9b9-e5ec3766f965.jpg?1783911896", // Queen Marchesa
    ],
  },
  changes: {
    slug: "suggested-changes-and-proposed-cuts",
    day: "2026-10-29",
    href: "/decks",
    ai: true,
    steps: [{ shot: "s1", fade: true }, { shot: "s2", fade: true }, { shot: "s3", fade: true }],
    where: [{ icon: "/decks", href: "/decks" }],
    art: "https://cards.scryfall.io/art_crop/front/5/b/5b8e092a-610d-4cea-bb92-65e01954b5c4.jpg?1783918417",
    cards: [
      "https://cards.scryfall.io/normal/front/1/4/14f42cc9-8b7f-4f8a-8d68-8480e668c239.jpg?1783915399", // Silent Arbiter
      "https://cards.scryfall.io/normal/front/5/b/5b8e092a-610d-4cea-bb92-65e01954b5c4.jpg?1783918417", // Crawlspace
      "https://cards.scryfall.io/normal/front/d/7/d7f0e720-3c32-4040-b663-7f99ad5bc810.jpg?1783942323", // Furnace of Rath
    ],
  },
  scan: {
    slug: "card-scanning",
    day: "2026-10-17",
    href: "/collection",
    ai: true,
    steps: [{ shot: "c1" }, { shot: "c2" }, { shot: "c3" }],
    where: [{ icon: "/collection", href: "/collection" }],
    art: "https://cards.scryfall.io/art_crop/front/3/0/30f23588-5064-48d9-a271-039df757f8d2.jpg?1783909663",
    cards: [
      "https://cards.scryfall.io/normal/front/6/a/6a9c39e4-a8cf-42dd-8d0e-45634b335546.jpg?1783909058", // Ghalta, Primal Hunger
      "https://cards.scryfall.io/normal/front/3/0/30f23588-5064-48d9-a271-039df757f8d2.jpg?1783909663", // Zimone, Mystery Unraveler
      "https://cards.scryfall.io/normal/front/8/e/8ee443cc-e17a-493b-9c93-1f9e141a30e4.jpg?1789644446", // Sol Ring
    ],
  },
};

export type NewsPost = NewsPostSpec & { id: NewsPostId; copy: NewsPostCopy; month: string };

/** `2026-12-25` as "December 2026", the same in every zone. */
const monthOf = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** Every post, newest first, whatever is switched on: the admin's preview draws all of them. */
export const ALL_POSTS: readonly NewsPost[] = (Object.keys(NEWS_POSTS) as NewsPostId[])
  .map((id) => ({ ...NEWS_POSTS[id], id, copy: newsPostsCopy[id], month: monthOf(NEWS_POSTS[id].day) }))
  .sort((a, b) => b.day.localeCompare(a.day));

/** The posts whose feature is on in this env, newest first. */
export const livePosts = (env: NodeJS.ProcessEnv): NewsPost[] => ALL_POSTS.filter((p) => p.live?.(env) ?? true);

export const newsHref = (p: Pick<NewsPostSpec, "slug">): string => `/new/${p.slug}`;
