import { asc, count, eq } from "drizzle-orm";
import { db } from "../../db";
import { cards, commanderSupport } from "../../db/schema";
import { publicSlug } from "./slug";

/**
 * The sitemap (launch epic F3, PR 4; Hugh said go 2026-12-22): every public commander and card address, for search engines
 * and AI crawlers. CATALOG ONLY, like every loader here. `/sitemap.xml` is the index; `/sitemaps/<file>` is one part.
 *
 * - SPLIT AT 10,000, not the protocol's 50,000: about 36,000 card addresses in one file is over 3 MB of XML, near Vercel's
 *   4.5 MB response cap.
 * - The set listed is the set that answers: a card page exists for every `cards` row, a commander page for every
 *   `commander_support` row, in any state.
 * - Paged by oracle id, so an address stays in its file until the catalog grows.
 * - NO `lastmod`. The catalog is re-stamped daily whether or not a page changed, and a date that moves for nothing teaches a
 *   crawler to ignore it.
 * - Not in Next's data cache: a part can pass its 2 MB entry limit. The routes set a CDN lifetime instead.
 */
export const SITEMAP_PAGE = 10_000;

export type SitemapKind = "commanders" | "cards";
export type SitemapPart = { kind: SitemapKind; page: number };

/** `cards-2.xml` to its part, or null for anything else. Pages count from 1. */
export function parseSitemapFile(file: string): SitemapPart | null {
  const m = /^(commanders|cards)-([1-9]\d{0,2})\.xml$/.exec(file);
  return m ? { kind: m[1] as SitemapKind, page: Number(m[2]) } : null;
}

export const sitemapFile = ({ kind, page }: SitemapPart): string => `${kind}-${page}.xml`;

/** The parts that hold `total` addresses of one kind. */
export function partsFor(kind: SitemapKind, total: number): SitemapPart[] {
  return Array.from({ length: Math.ceil(total / SITEMAP_PAGE) }, (_, i) => ({ kind, page: i + 1 }));
}

/** Every part, commanders first. */
export async function loadSitemapParts(): Promise<SitemapPart[]> {
  const [[commander], [card]] = await Promise.all([
    db.select({ n: count() }).from(commanderSupport),
    db.select({ n: count() }).from(cards),
  ]);
  return [...partsFor("commanders", commander.n), ...partsFor("cards", card.n)];
}

/** Exported so the order and the window can be asserted from the rendered SQL. */
export function sitemapQuery({ kind, page }: SitemapPart) {
  const columns = { oracleId: cards.oracleId, name: cards.name };
  const from = kind === "cards"
    ? db.select(columns).from(cards).$dynamic()
    : db.select(columns).from(cards).innerJoin(commanderSupport, eq(commanderSupport.commanderOracleId, cards.oracleId)).$dynamic();
  return from.orderBy(asc(cards.oracleId)).limit(SITEMAP_PAGE).offset((page - 1) * SITEMAP_PAGE);
}

const PATH: Record<SitemapKind, string> = { commanders: "/commander/", cards: "/card/" };

/** One part's paths, in order; empty past the last page. */
export async function loadSitemapPaths(part: SitemapPart): Promise<string[]> {
  const rows = await sitemapQuery(part);
  return rows.map((r) => `${PATH[part.kind]}${publicSlug(r.name, r.oracleId)}`);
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

/** The same for every visitor, so the CDN keeps it: an hour fresh, a day stale while it is read again. A deploy clears it. */
export const SITEMAP_HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
} as const;
