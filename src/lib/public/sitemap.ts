import { asc, count, eq } from "drizzle-orm";
import { db } from "../../db";
import { cards, commanderSupport } from "../../db/schema";
import { catalogGeneration } from "../cache/catalog-generation";
import { DEPLOYMENT_ID } from "../cache/deployment";
import { cachedWhen } from "../cache/stored-when";
import { publicSlug } from "./slug";

/**
 * The sitemap (launch epic F3, PR 4; Hugh said go 2026-12-22): the home page and every public commander and card address, for search engines
 * and AI crawlers. CATALOG ONLY, like every loader here. `/sitemap.xml` is the index; `/sitemaps/<file>` is one part.
 *
 * - SPLIT AT 10,000, not the protocol's 50,000: about 36,000 card addresses in one file is over 3 MB of XML, near Vercel's
 *   4.5 MB response cap.
 * - The set listed is the set that answers: a card page exists for every `cards` row, a commander page for every
 *   `commander_support` row, in any state.
 * - NO `lastmod`. The catalog is re-stamped daily whether or not a page changed, and a date that moves for nothing teaches a
 *   crawler to ignore it.
 * - Each part's paths (about 0.5 MB, under the data cache's 2 MB an entry) are kept per catalog generation, so a crawler, or
 *   anyone varying the address to miss the CDN, costs no database read. A page past the end is refused from the cached counts.
 */
export const SITEMAP_PAGE = 10_000;

export type CatalogKind = "commanders" | "cards";
/** `site` is the app's own pages: today the home page alone. */
export type SitemapKind = "site" | CatalogKind;
const SITE_PATHS: readonly string[] = ["/"];
export type SitemapPart = { kind: SitemapKind; page: number };

/** `cards-2.xml` to its part, or null for anything else. Pages count from 1. */
export function parseSitemapFile(file: string): SitemapPart | null {
  const m = /^(site|commanders|cards)-([1-9]\d{0,2})\.xml$/.exec(file);
  return m ? { kind: m[1] as SitemapKind, page: Number(m[2]) } : null;
}

export const sitemapFile = ({ kind, page }: SitemapPart): string => `${kind}-${page}.xml`;

/** The parts that hold `total` addresses of one kind. */
export function partsFor(kind: CatalogKind, total: number): SitemapPart[] {
  return Array.from({ length: Math.ceil(total / SITEMAP_PAGE) }, (_, i) => ({ kind, page: i + 1 }));
}

/** Every part, uncached: the home page, then commanders, then cards. */
export async function loadSitemapParts(): Promise<SitemapPart[]> {
  const [[commander], [card]] = await Promise.all([
    db.select({ n: count() }).from(commanderSupport),
    db.select({ n: count() }).from(cards),
  ]);
  return [{ kind: "site", page: 1 }, ...partsFor("commanders", commander.n), ...partsFor("cards", card.n)];
}

/** Exported so the order and the window can be asserted from the rendered SQL. */
export function sitemapQuery(kind: CatalogKind, page: number) {
  const columns = { oracleId: cards.oracleId, name: cards.name };
  const from = kind === "cards"
    ? db.select(columns).from(cards).$dynamic()
    : db.select(columns).from(cards).innerJoin(commanderSupport, eq(commanderSupport.commanderOracleId, cards.oracleId)).$dynamic();
  return from.orderBy(asc(cards.oracleId)).limit(SITEMAP_PAGE).offset((page - 1) * SITEMAP_PAGE);
}

const PATH: Record<CatalogKind, string> = { commanders: "/commander/", cards: "/card/" };

/** One catalog part's paths, uncached, in order. */
export async function loadSitemapPaths(kind: CatalogKind, page: number): Promise<string[]> {
  const rows = await sitemapQuery(kind, page);
  return rows.map((r) => `${PATH[kind]}${publicSlug(r.name, r.oracleId)}`);
}

const REVALIDATE_S = 60 * 60 * 24;

/** The cache key, exported so a test can pin that the catalog moving moves it. */
export const sitemapKey = (generation: string, what: string, deployment: string = DEPLOYMENT_ID): string[] =>
  ["public-sitemap", `gen:${generation}`, `dep:${deployment}`, what];

/** Every part, cached. Not stored while either catalog table reads empty (a catalog mid-load). */
export async function readSitemapParts(): Promise<SitemapPart[]> {
  const both = (parts: SitemapPart[]) => (["commanders", "cards"] as const).every((kind) => parts.some((p) => p.kind === kind));
  return cachedWhen(sitemapKey(await catalogGeneration(), "parts"), loadSitemapParts, both, REVALIDATE_S);
}

/** One part's paths, cached, or null for a page past the end. */
export async function readSitemapPaths(part: SitemapPart): Promise<readonly string[] | null> {
  const parts = await readSitemapParts();
  if (!parts.some((p) => p.kind === part.kind && p.page === part.page)) return null;
  const { kind, page } = part;
  if (kind === "site") return SITE_PATHS;
  return cachedWhen(sitemapKey(await catalogGeneration(), sitemapFile(part)), () => loadSitemapPaths(kind, page), (paths) => paths.length > 0, REVALIDATE_S);
}

const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';

// Nothing is escaped: an origin, a part's file name and a public slug (`slug.ts`: a-z, 0-9 and hyphens) hold no XML character.
export function sitemapIndexXml(origin: string, parts: readonly SitemapPart[]): string {
  return `${XML}<sitemapindex ${NS}>\n${parts.map((p) => `<sitemap><loc>${origin}/sitemaps/${sitemapFile(p)}</loc></sitemap>`).join("\n")}\n</sitemapindex>\n`;
}

export function sitemapXml(origin: string, paths: readonly string[]): string {
  return `${XML}<urlset ${NS}>\n${paths.map((p) => `<url><loc>${origin}${p}</loc></url>`).join("\n")}\n</urlset>\n`;
}

/** The same for every visitor, so the CDN keeps it, for five minutes: turning the public pages off reaches it within that. */
export const SITEMAP_HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=300",
} as const;
