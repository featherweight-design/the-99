/**
 * The Announcements ingest: sitemap → changed posts → parsed rows. Runs dark (no reader, no feed, no push).
 *
 * Every dependency is injected (`IngestDeps`), so the whole run is tested with a fake fetch and an in-memory store;
 * the database half is `ingest-store.ts`.
 *
 * - A post is fetched when it is new to the store or its sitemap `lastmod` differs from the stored one (ruling 4:
 *   an edit, a third deck list added, moves `lastmod`). A post that fails to fetch or parse stores nothing, so the
 *   next run tries it again.
 * - Sequential, `delayMs` between page fetches, a User-Agent naming the app, and a time budget: the back catalogue
 *   (608 posts, ~2.5s a page) fills over several runs.
 * - `baseline` is true for a post published before the ingest's first run (the earliest `first_seen_at`, or this
 *   run's start on an empty table): the back catalogue, however many runs it takes to read, never reads as new.
 * - The re-match pass (`rematchDecklists`): a list announced before its set reaches the catalog is stored with those
 *   names unmatched. Its post's `lastmod` never moves for that, so no fetch would fill them in: the pass re-derives every
 *   stored list with an unmatched name from what is stored (no fetch) against today's catalog, the commander's partner
 *   decision included, and writes back only the lists that changed.
 */
import type { AnnouncementFeedKind } from "../feed/kinds";
import { classifyAnnouncement, type AnnouncementKind } from "./classify";
import { htmlToText } from "./html";
import { parseDecklists, promisedDeckCount, type ParsedDeck } from "./decklists";
import { buildNameIndex, matchCardName } from "./match-names";
import { secondLineRole, type CommanderFacts } from "./pairing";
import { parseOnSale, withUsualTime } from "./on-sale";
import { parsePost, type AnnouncementPost } from "./post";
import { announcementPostsOf, parseSitemap, SITEMAP_URL, type SitemapEntry } from "./sitemap";
import { storyDue, type StoryPostRecord } from "./story";
import { collectingPosts, collectingSlugs, parseCommanderDeckNames, type CollectingSet } from "./collecting";

export const USER_AGENT = "The99/1.0 (Commander companion; announcements ingest)";

/**
 * The backfill floor (ruling 2): no alert for a post published before it. Measured over all 608 Announcements posts
 * in the sitemap on 2026-10-29 (42 classify as Commander decklists): Warhammer 40,000 Commander Decklists (2022-09-17) is the last Commander decklists
 * post drawn as plain HTML (`span.card-count`) that this parser cannot read; Starter Commander Decks Decklists
 * (`starter-commander-decks-decklists-2022-10-20`, published 2022-10-20T22:00Z) is the first after it, and every
 * one since uses `<deck-list>`. Before it the format is mixed (Innistrad: Midnight Hunt, 2021-09, already used it).
 */
export const DECKLIST_FLOOR = "2022-10-20T22:00:00.000Z";

/** How long a Commander decklists post may go with no lists, or fewer than it promised, before it alerts. */
export const INCOMPLETE_GRACE_MS = 3 * 24 * 60 * 60 * 1000;

export type ParseStatus = "ok" | "empty" | "incomplete";

/** What the store knows of a post, keyed by URL for the sitemap diff. */
export type KnownPost = {
  url: string;
  contentfulId: string;
  title: string;
  lastmod: string | null;
  kind: AnnouncementFeedKind;
  publishedAt: string;
  parseStatus: ParseStatus;
  firstSeenAt: string;
};

export type AnnouncementRecord = {
  contentfulId: string;
  url: string;
  slug: string | null;
  title: string;
  excerpt: string | null;
  heroImageUrl: string | null;
  publishedAt: string;
  kind: AnnouncementFeedKind;
  lastmod: string | null;
  lastFetchedAt: string;
  promisedDecks: number | null;
  parseStatus: ParseStatus;
  baseline: boolean;
  /** A Secret Lair post's sale (`on-sale.ts`); all null for another kind or a post that names none. */
  onSaleDate: string | null;
  onSaleAt: string | null;
  onSaleZone: string | null;
  preQueueAt: string | null;
  /** The hours are Secret Lair's usual ones (`USUAL_SALE`), not the post's own: a re-read keeps a stored hour of the same day over them. */
  onSaleAssumed: boolean;
  /** The run that first saved it started then (never the insert's own clock), so the first run's start is the baseline cutoff. Kept on a re-read. */
  firstSeenAt: string;
};

export type DecklistRecord = {
  position: number;
  title: string | null;
  commanderCardId: string | null;
  commanderName: string | null;
  partnerCardId: string | null;
  partnerName: string | null;
  partnerRole: "co-commander" | "alternate" | null;
  /** The parser's second-line candidate (`ParsedDeck.commanderCandidate`), kept so a re-match can decide the partner again. */
  commanderCandidate: string | null;
  cardCount: number;
  cards: { name: string; count: number; cardId: string | null }[];
  unmatched: string[];
};

export type CatalogCard = CommanderFacts & { oracleId: string };

/** A stored list, with its post's row id: what the re-match pass reads and writes back. */
export type StoredDecklist = DecklistRecord & { announcementId: string };

export type IngestStore = {
  readKnown(): Promise<KnownPost[]>;
  /** Read once per run, and only when a fetched post carries deck lists. */
  readCatalog(): Promise<CatalogCard[]>;
  /** Upserts the post on its Contentful id (keeping `first_seen_at` and `baseline`) and replaces its deck lists. */
  save(post: AnnouncementRecord, decklists: DecklistRecord[]): Promise<void>;
  /** Every stored list with at least one unmatched name. */
  readUnmatched(): Promise<StoredDecklist[]>;
  /** Rewrites these lists' matches in place (the post row is untouched). */
  saveMatches(decklists: StoredDecklist[]): Promise<void>;
  /**
   * Moves the catalog generation (`stampCatalogRefresh`), called once at the end of a run that wrote a row. The
   * Announced group's sets and early lists ride inside each reader's cached Precons page, keyed on the generation, so
   * without it a reader saw a new post's tiles, count and `new` only when the cache's hour ran out.
   */
  stampCatalog(): Promise<void>;
};

/** A "Collecting <set>" feature post as stored (`collecting.ts`): its deck names, empty when it lists none yet. */
export type CollectingRecord = { url: string; slug: string; title: string; lastmod: string | null; deckNames: string[]; lastFetchedAt: string };

/** The database half of the collecting-post pass; optional on `IngestDeps` so a run without it reads announcements alone. */
export type CollectingStore = {
  /** The Commander sets still upcoming: the only sets whose collecting posts are worth a fetch. */
  readUpcomingSets(now: Date): Promise<CollectingSet[]>;
  /** The posts already read, among these slugs. */
  readKnown(slugs: string[]): Promise<{ url: string; lastmod: string | null }[]>;
  save(post: CollectingRecord): Promise<void>;
};

/**
 * The database half of the Magic Story pass (Lore handoff C2): the posts already read, and a new one's title and date.
 * Optional on `IngestDeps`, like the collecting pass.
 */
export type StoryStore = {
  readKnown(urls: string[]): Promise<string[]>;
  save(post: StoryPostRecord): Promise<void>;
};

export type IngestAlert =
  | { kind: "sitemap-unreadable"; status: number | null }
  | { kind: "story-failed" }
  | { kind: "fetch-failed"; url: string; status: number | null }
  | { kind: "parse-failed"; url: string; reason: string }
  | { kind: "unknown-sections"; url: string; sections: string[] }
  | { kind: "collecting-failed" }
  | { kind: "decklists-missing"; url: string; title: string; status: Exclude<ParseStatus, "ok"> };

export type IngestDeps = {
  fetchText(url: string, init: { headers: Record<string, string> }): Promise<{ status: number; text: string }>;
  store: IngestStore;
  /** Reads the deck names of an upcoming set's collecting post; absent, the pass is skipped. */
  collecting?: CollectingStore;
  /** Records new Magic Story posts' titles and dates; absent, the pass is skipped. */
  story?: StoryStore;
  alert(alert: IngestAlert): void;
  now(): Date;
  sleep(ms: number): Promise<void>;
  delayMs?: number;
  /** Stop starting new page fetches after this long (ms). */
  budgetMs?: number;
};

export type IngestReport = {
  posts: number; due: number; saved: number; failed: number; deferred: number;
  /** Stored lists the re-match pass changed (null when the pass did not run). */
  rematched: number | null;
  /** New Magic Story posts read this run (absent when the pass did not run); one that could not be read counts in `failed`. */
  stories?: number;
  alerts: number;
};

/**
 * The UTC hour the re-match pass runs even when nothing else read the catalog: once a day, after the 09:00 catalog
 * refresh and its copy to production. The catalog read is ~7 MB (35,572 cards, measured 2026-10-29), so not hourly; a run
 * that already read it for a fetched post re-matches for free.
 */
export const REMATCH_UTC_HOUR = 11;

/**
 * A stored title that still holds a tag or an entity, from a row saved before titles were read as text (#3834). A plain
 * `&` (`Q&A`) and stray whitespace are not markup, so a clean title is never due on this count. A title whose source
 * escapes markup twice (`&amp;lt;`) would read the same after a fetch and stay due; no post is known to do that, and a
 * due post costs one request, sorted after every newer post.
 */
export function titleHoldsMarkup(title: string): boolean {
  const looksMarked = /<[^>]*>/.test(title) || /&(?:#x[0-9a-f]+|#\d+|[a-z]+);/i.test(title);
  return looksMarked && htmlToText(title) !== title; // an entity the decoder does not know (`&foo;`) would stay as it is
}

/**
 * The sitemap entries due a fetch: new to the store, edited since, or stored with a title that still holds markup (the
 * fetch re-parses it and the save rewrites it, with no change to the post's `lastmod`). Newest `lastmod` first, so new
 * posts lead.
 */
export function planFetches(entries: readonly SitemapEntry[], known: readonly KnownPost[]): SitemapEntry[] {
  const stored = new Map(known.map((k) => [k.url, k]));
  return entries
    .filter((e) => {
      const k = stored.get(e.url);
      return !k || k.lastmod !== e.lastmod || titleHoldsMarkup(k.title);
    })
    .sort((a, b) => (b.lastmod ?? "").localeCompare(a.lastmod ?? ""));
}

/**
 * A page that is no longer a post: taken down (404, 410), or redirected (the sitemap still lists two posts that
 * 302 to the home page, measured 2026-10-29; the fetch does not follow redirects). Not stored, not alerted, and
 * tried again next run, which is one request each.
 */
export function isGone(status: number | null): boolean {
  return status === 404 || status === 410 || (status !== null && status >= 300 && status < 400);
}

/**
 * The stored (and feed) key for a classifier kind: its "Other" is `wizards-news` (`ANNOUNCEMENT_KINDS`). Mapped here, at
 * the store's boundary, so the pure classifier keeps its own vocabulary and every row and later reader uses the feed's.
 */
export function feedKindOf(kind: AnnouncementKind): AnnouncementFeedKind {
  return kind === "other" ? "wizards-news" : kind;
}

export function parseStatusOf(kind: AnnouncementFeedKind, decks: readonly ParsedDeck[], promised: number | null): ParseStatus {
  if (kind !== "commander-decklists") return "ok";
  if (decks.length === 0) return "empty";
  return promised !== null && decks.length < promised ? "incomplete" : "ok";
}

/** Ruling 4: a Commander decklists post after the floor, still empty or short three days after it was published. */
export function overdue(post: Pick<KnownPost, "kind" | "parseStatus" | "publishedAt">, now: Date): boolean {
  return (
    post.kind === "commander-decklists" &&
    post.parseStatus !== "ok" &&
    post.publishedAt >= DECKLIST_FLOOR &&
    now.getTime() - Date.parse(post.publishedAt) >= INCOMPLETE_GRACE_MS
  );
}

export type CatalogLookup = { index: Map<string, string>; facts: Map<string, CatalogCard> };

export function catalogLookup(catalog: readonly CatalogCard[]): CatalogLookup {
  return {
    index: buildNameIndex(catalog.map((c) => [c.name, c.oracleId] as const)),
    facts: new Map(catalog.map((c) => [c.oracleId, c])),
  };
}

/** One parsed list as stored: every line kept, its card id where the catalog has it, the misses listed. */
export function decklistRecord(deck: Omit<ParsedDeck, "format">, position: number, lookup: CatalogLookup): DecklistRecord {
  const id = (name: string) => matchCardName(name, lookup.index);
  const cards = deck.cards.map((c) => ({ name: c.name, count: c.count, cardId: id(c.name) }));
  const unmatched = [...new Set(cards.filter((c) => c.cardId === null).map((c) => c.name))];
  const [commanderName = null, headerPartner = null] = deck.commanders;
  const commanderCardId = commanderName ? id(commanderName) : null;

  let partnerName: string | null = null;
  let partnerRole: DecklistRecord["partnerRole"] = null;
  if (headerPartner) {
    // A legacy header that names both is the post itself saying they pair.
    partnerName = headerPartner;
    partnerRole = "co-commander";
  } else if (deck.commanderCandidate) {
    const second = id(deck.commanderCandidate);
    const role = secondLineRole(
      commanderCardId ? lookup.facts.get(commanderCardId) ?? null : null,
      second ? lookup.facts.get(second) ?? null : null,
    );
    if (role) {
      partnerName = deck.commanderCandidate;
      partnerRole = role;
    }
  }
  return {
    position,
    title: deck.title,
    commanderCardId,
    commanderName,
    partnerCardId: partnerName ? id(partnerName) : null,
    partnerName,
    partnerRole,
    commanderCandidate: deck.commanderCandidate,
    cardCount: deck.cardCount,
    cards,
    unmatched,
  };
}

/**
 * A stored list as the parser gave it, for `decklistRecord` to derive again. A partner with no candidate came from a
 * legacy header that named both (`decklistRecord`'s first arm), so it is a confirmed commander; otherwise the
 * candidate is the second line, decided afresh against the catalog.
 */
export function parsedDeckOf(stored: DecklistRecord): Omit<ParsedDeck, "format"> {
  const commanders = stored.commanderName ? [stored.commanderName] : [];
  if (stored.commanderName && stored.partnerName && stored.commanderCandidate === null) commanders.push(stored.partnerName);
  return {
    title: stored.title,
    cards: stored.cards.map(({ name, count }) => ({ name, count })),
    cardCount: stored.cardCount,
    commanders,
    commanderCandidate: stored.commanderCandidate,
  };
}

const sameMatches = (a: DecklistRecord, b: DecklistRecord): boolean =>
  a.commanderCardId === b.commanderCardId && a.partnerCardId === b.partnerCardId && a.partnerName === b.partnerName &&
  a.partnerRole === b.partnerRole && a.unmatched.join("\n") === b.unmatched.join("\n") &&
  a.cards.every((c, i) => c.cardId === b.cards[i]?.cardId);

/** The stored lists whose matches today's catalog changes, re-derived (pure). */
export function rematchDecklists(stored: readonly StoredDecklist[], lookup: CatalogLookup): StoredDecklist[] {
  return stored.flatMap((d) => {
    const next = decklistRecord(parsedDeckOf(d), d.position, lookup);
    return sameMatches(d, next) ? [] : [{ ...next, announcementId: d.announcementId }];
  });
}

export function announcementRecord(
  post: AnnouncementPost,
  entry: SitemapEntry,
  kind: AnnouncementFeedKind,
  decks: readonly ParsedDeck[],
  at: { now: Date; firstRunAt: string; startedAt: string },
): AnnouncementRecord {
  const promised = promisedDeckCount([post.excerpt]);
  const sale = kind === "secret-lair" ? withUsualTime(parseOnSale(post.bodyHtml, post.publishedDate)) : null;
  return {
    contentfulId: post.contentfulId,
    url: entry.url,
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    heroImageUrl: post.heroImageUrl,
    publishedAt: post.publishedDate,
    kind,
    lastmod: entry.lastmod,
    lastFetchedAt: at.now.toISOString(),
    promisedDecks: promised,
    parseStatus: parseStatusOf(kind, decks, promised),
    baseline: post.publishedDate < at.firstRunAt,
    onSaleDate: sale?.date ?? null,
    onSaleAt: sale?.at ?? null,
    onSaleZone: sale?.zone ?? null,
    preQueueAt: sale?.preQueueAt ?? null,
    onSaleAssumed: sale?.assumed ?? false,
    firstSeenAt: at.startedAt,
  };
}

/**
 * The collecting posts due a fetch: those about a set still upcoming (`collectingSlugs`) that are new to the store or
 * edited since. Reads the upcoming sets only when the sitemap lists a collecting post at all.
 */
async function collectingDue(store: CollectingStore, entries: readonly SitemapEntry[], at: Date) {
  const posts = collectingPosts(entries);
  if (posts.length === 0) return [];
  const slugs = new Set((await store.readUpcomingSets(at)).flatMap(collectingSlugs));
  const mine = posts.filter((p) => slugs.has(p.slug));
  if (mine.length === 0) return [];
  const known = new Map((await store.readKnown([...slugs])).map((k) => [k.url, k.lastmod]));
  return mine.filter((p) => !known.has(p.url) || known.get(p.url) !== p.lastmod);
}

export async function runAnnouncementsIngest(deps: IngestDeps): Promise<IngestReport> {
  const { store, now, sleep } = deps;
  const delayMs = deps.delayMs ?? 1000;
  const budgetMs = deps.budgetMs ?? 240_000;
  const started = now();
  const headers = { "user-agent": USER_AGENT };
  let alerts = 0;
  const alert = (a: IngestAlert) => {
    alerts++;
    deps.alert(a);
  };
  const report = (r: Omit<IngestReport, "alerts">): IngestReport => ({ ...r, alerts });

  const sitemap = await deps.fetchText(SITEMAP_URL, { headers }).catch(() => null);
  const sitemapEntries = sitemap?.status === 200 ? parseSitemap(sitemap.text) : [];
  const entries = announcementPostsOf(sitemapEntries);
  if (entries.length === 0) {
    alert({ kind: "sitemap-unreadable", status: sitemap?.status ?? null });
    return report({ posts: 0, due: 0, saved: 0, failed: 0, deferred: 0, rematched: null });
  }

  const known = await store.readKnown();
  const firstRunAt = known.reduce((min, k) => (k.firstSeenAt < min ? k.firstSeenAt : min), started.toISOString());
  const due = planFetches(entries, known);
  const latest = new Map(known.map((k) => [k.url, k]));
  let lookup: CatalogLookup | null = null;
  let saved = 0;
  let failed = 0;
  let fetched = 0;
  // The collecting and story passes' fetches, apart from `fetched`, which `deferred` counts against `due`; a politeness
  // delay still follows every kind of fetch.
  let extraFetched = 0;
  let collected = 0;

  // The collecting posts of upcoming sets lead the run: a handful of fetches at most, and the back catalogue below can
  // spend the whole budget on the first runs. The whole pass is fenced: a missing table (a migration not yet applied) or a
  // database blip alerts once and the announcements below still run.
  if (deps.collecting) {
    try {
      const wanted = await collectingDue(deps.collecting, sitemapEntries, started);
      for (const entry of wanted) {
        if (now().getTime() - started.getTime() >= budgetMs) break;
        if (extraFetched > 0) {
          await sleep(delayMs);
          if (now().getTime() - started.getTime() >= budgetMs) break;
        }
        extraFetched++;
        const page = await deps.fetchText(entry.url, { headers }).catch(() => null);
        if (page?.status !== 200) {
          failed++;
          if (!isGone(page?.status ?? null)) alert({ kind: "fetch-failed", url: entry.url, status: page?.status ?? null });
          continue;
        }
        const parsed = parsePost(page.text, entry.url);
        if (!parsed.ok) {
          failed++;
          alert({ kind: "parse-failed", url: entry.url, reason: parsed.reason === "missing-fields" ? `missing ${parsed.missing.join(",")}` : parsed.reason });
          // Kept with no names at its lastmod, so a page that cannot be read is tried again only when it changes.
          await deps.collecting.save({ url: entry.url, slug: entry.slug, title: entry.slug, lastmod: entry.lastmod, deckNames: [], lastFetchedAt: now().toISOString() });
          continue;
        }
        await deps.collecting.save({
          url: entry.url, slug: entry.slug, title: parsed.post.title, lastmod: entry.lastmod,
          deckNames: parseCommanderDeckNames(parsed.post.bodyHtml), lastFetchedAt: now().toISOString(),
        });
        collected++;
      }
    } catch {
      alert({ kind: "collecting-failed" });
    }
  }

  // New Magic Story posts next: their title and date only, a few a run (`storyDue`), fenced like the collecting pass.
  let stories: number | undefined;
  if (deps.story) {
    stories = 0;
    try {
      const wanted = await storyDue(deps.story, sitemapEntries, started);
      for (const entry of wanted) {
        if (now().getTime() - started.getTime() >= budgetMs) break;
        if (extraFetched > 0) {
          await sleep(delayMs);
          if (now().getTime() - started.getTime() >= budgetMs) break;
        }
        extraFetched++;
        const page = await deps.fetchText(entry.url, { headers }).catch(() => null);
        // A post that will not read is stored, so it is not fetched (and alerted) again every hour and ten stuck posts never
        // hold newer ones out of the run: a page that parses wrong under its slug for an admin to match or dismiss, a page
        // that is gone as dismissed. Its sitemap `lastmod` stands in for the date it does not give. A transient failure
        // (5xx, timeout) stores nothing and is tried next run.
        const keep = (match: "pending" | "none") => deps.story!.save({
          url: entry.url, slug: entry.slug, title: entry.slug.replace(/[-_]+/g, " "), publishedAt: entry.lastmod ?? now().toISOString(),
          lastmod: entry.lastmod, lastFetchedAt: now().toISOString(), match,
        });
        if (page?.status !== 200) {
          failed++;
          if (isGone(page?.status ?? null)) await keep("none");
          else alert({ kind: "fetch-failed", url: entry.url, status: page?.status ?? null });
          continue;
        }
        const parsed = parsePost(page.text, entry.url);
        if (!parsed.ok) {
          failed++;
          alert({ kind: "parse-failed", url: entry.url, reason: parsed.reason === "missing-fields" ? `missing ${parsed.missing.join(",")}` : parsed.reason });
          await keep("pending");
          continue;
        }
        await deps.story.save({
          url: entry.url, slug: entry.slug, title: parsed.post.title, publishedAt: parsed.post.publishedDate,
          lastmod: entry.lastmod, lastFetchedAt: now().toISOString(),
        });
        stories++;
      }
    } catch {
      alert({ kind: "story-failed" });
    }
  }

  for (const entry of due) {
    if (now().getTime() - started.getTime() >= budgetMs) break;
    if (fetched + extraFetched > 0) {
      await sleep(delayMs);
      // The budget bounds when a fetch STARTS, so the politeness delay can spend the rest of it.
      if (now().getTime() - started.getTime() >= budgetMs) break;
    }
    fetched++;
    const page = await deps.fetchText(entry.url, { headers }).catch(() => null);
    if (page?.status !== 200) {
      failed++;
      if (!isGone(page?.status ?? null)) alert({ kind: "fetch-failed", url: entry.url, status: page?.status ?? null });
      continue;
    }
    const parsed = parsePost(page.text, entry.url);
    if (!parsed.ok) {
      failed++;
      alert({ kind: "parse-failed", url: entry.url, reason: parsed.reason === "missing-fields" ? `missing ${parsed.missing.join(",")}` : parsed.reason });
      continue;
    }
    const { decks, unknownSections } = parseDecklists(parsed.post.bodyHtml);
    const kind = feedKindOf(classifyAnnouncement({ title: parsed.post.title, url: entry.url, decks }));
    // Banned and Restricted posts draw 60-card lists with `<side-board>` and `<companion-card>` (11 posts, 2025–26):
    // expected there. Only a Commander decklists post with a section the parser skips is worth a look.
    if (unknownSections.length > 0 && kind === "commander-decklists") {
      alert({ kind: "unknown-sections", url: entry.url, sections: unknownSections });
    }
    if (decks.length > 0 && !lookup) lookup = catalogLookup(await store.readCatalog());
    const record = announcementRecord(parsed.post, entry, kind, decks, { now: now(), firstRunAt, startedAt: started.toISOString() });
    await store.save(record, lookup ? decks.map((d, i) => decklistRecord(d, i, lookup!)) : []);
    saved++;
    latest.set(entry.url, { ...record, firstSeenAt: latest.get(entry.url)?.firstSeenAt ?? record.firstSeenAt });
  }

  // DB only, after the fetches: the lists just saved were matched against this same catalog, so they come back unchanged.
  let rematched: number | null = null;
  if (lookup || started.getUTCHours() === REMATCH_UTC_HOUR) {
    const unmatched = await store.readUnmatched();
    rematched = 0;
    if (unmatched.length > 0) {
      lookup ??= catalogLookup(await store.readCatalog());
      const changed = rematchDecklists(unmatched, lookup);
      if (changed.length > 0) await store.saveMatches(changed);
      rematched = changed.length;
    }
  }

  // After every write, so a reader who misses the stamp by a moment keeps the old generation rather than meeting a new
  // one over half-written rows. A run that wrote nothing moves nothing: the hourly run must not retire every cache.
  if (saved > 0 || collected > 0 || (rematched ?? 0) > 0) await store.stampCatalog();

  const at = now();
  for (const post of latest.values()) {
    // `overdue` already requires a status other than ok; restated so the alert's type narrows.
    if (overdue(post, at) && post.parseStatus !== "ok") {
      alert({ kind: "decklists-missing", url: post.url, title: post.title, status: post.parseStatus });
    }
  }
  return report({ posts: entries.length, due: due.length, saved, failed, deferred: due.length - fetched, rematched, ...(stories === undefined ? {} : { stories }) });
}
