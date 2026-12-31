/**
 * Card Kingdom's and TCGplayer's sealed products, fetched and read down to what a precon's price needs
 * (docs/agents/catalog-prices-precons.md, "Precon prices"). Mana Pool's own feed is `manapool/sealed.ts`. The parsers are
 * pure and throw on a payload that is not the feed we know, so a run fails where it is seen and the last prices stand.
 */
import { dollarsToCents } from "./rows";
import { tcgplayerProductUrl } from "./tcgplayer";

/** One sealed product at one store. `setCode` is null where the store names no set; `quantity` where it gives no count. */
export type SealedOffer = {
  name: string;
  setCode: string | null;
  tcgplayerProductId: number | null;
  priceCents: number;
  marketCents: number | null;
  quantity: number | null;
  url: string;
};
/** `day` is the store's own date for its prices, never the wall clock. */
export type SealedOffers = { day: string; offers: SealedOffer[] };

const HEADERS = { accept: "application/json", "user-agent": "the-99 (+https://the-99.dev)" };
const TIMEOUT_MS = 60_000;
const ATTEMPTS = 3;
const RETRY_MS = 5_000;
const DAY = /^\d{4}-\d{2}-\d{2}/;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The body is read inside the retry: a connection dropped partway through it is a failed attempt like any other. */
async function get<T>(url: string, read: (res: Response) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`${url} responded ${res.status} ${res.statusText}`);
      return await read(res);
    } catch (error) {
      if (attempt >= ATTEMPTS) throw error;
      await wait(RETRY_MS * attempt);
    }
  }
}

const json = (res: Response): Promise<unknown> => res.json();

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

// ---- Card Kingdom ----

/** Public and unauthenticated, as their singles pricelist is; about 2,400 products on 2026-12-31. */
export const CARDKINGDOM_SEALED_URL = "https://api.cardkingdom.com/api/sealed_pricelist";

/** Card Kingdom sells a Secret Lair deck under its drop's name, which never says Commander. */
const SECRET_LAIR = "Secret Lair";

/** Only what could be a Commander deck. A price at quantity 0 is kept: it is what the deck costs when they have it. */
export function parseCardKingdomSealed(payload: unknown): SealedOffers {
  const p = isRecord(payload) ? payload : {};
  const meta = isRecord(p.meta) ? p.meta : {};
  if (typeof meta.created_at !== "string" || !DAY.test(meta.created_at)) throw new Error("Card Kingdom sealed: meta.created_at is not a date");
  if (typeof meta.base_url !== "string" || !/^https:\/\//.test(meta.base_url)) throw new Error("Card Kingdom sealed: meta.base_url is not an https URL");
  if (!Array.isArray(p.data)) throw new Error("Card Kingdom sealed: data is not an array");
  const origin = new URL(meta.base_url).origin;
  const offers: SealedOffer[] = [];
  for (const row of p.data as unknown[]) {
    if (!isRecord(row) || typeof row.name !== "string" || typeof row.edition !== "string" || typeof row.url !== "string") continue;
    const lair = row.edition === SECRET_LAIR;
    if (!lair && !/commander/i.test(`${row.name} ${row.edition}`)) continue;
    const priceCents = dollarsToCents(row.price_retail);
    const quantity = row.qty_retail;
    if (priceCents === null || typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 0) continue;
    let url: URL;
    try { url = new URL(row.url, meta.base_url); } catch { continue; }
    if (url.origin !== origin) continue;
    offers.push({ name: row.name, setCode: lair ? "SLD" : null, tcgplayerProductId: null, priceCents, marketCents: null, quantity, url: url.href });
  }
  if (offers.length === 0) throw new Error("Card Kingdom sealed: no usable rows; the feed's shape may have moved");
  return { day: meta.created_at.slice(0, 10), offers };
}

export const loadCardKingdomSealed = async (): Promise<SealedOffers> => parseCardKingdomSealed(await get(CARDKINGDOM_SEALED_URL, json));

// ---- TCGplayer, through TCGCSV ----

/** A volunteer's daily copy of TCGplayer's catalog, by group (a set). It asks for a pause between requests and a named caller. */
const TCGCSV = "https://tcgcsv.com";
const TCGCSV_PAUSE_MS = 100;
/**
 * About 150 requests, a minute or two: no set is started past this, so a slow site fails here, not at the workflow's own
 * limit. The last set begun can add six and a half minutes (two requests, each three timeouts and their waits).
 */
const TCGCSV_LIMIT_MS = 10 * 60_000;
const MAGIC = 1;

const results = (payload: unknown, what: string): Record<string, unknown>[] => {
  const p = isRecord(payload) ? payload : {};
  if (p.success !== true || !Array.isArray(p.results)) throw new Error(`TCGCSV ${what}: not a result list`);
  return (p.results as unknown[]).filter(isRecord);
};

/** The groups of the sets asked for. A set can have more than one (Planechase shares March of the Machine Commander's code). */
export function parseTcgcsvGroups(payload: unknown, setCodes: ReadonlySet<string>): { groupId: number; setCode: string }[] {
  return results(payload, "groups").flatMap((g) => {
    const setCode = typeof g.abbreviation === "string" ? g.abbreviation.toUpperCase() : "";
    return setCodes.has(setCode) && Number.isSafeInteger(g.groupId) ? [{ groupId: g.groupId as number, setCode }] : [];
  });
}

const dollars = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null);

/** One group's sealed products with a lowest price. A card has a collector number; a sealed product has none. */
export function parseTcgcsvGroup(products: unknown, prices: unknown, setCode: string): SealedOffer[] {
  const low = new Map<number, { priceCents: number; marketCents: number | null }>();
  for (const r of results(prices, "prices")) {
    const priceCents = dollars(r.lowPrice);
    if (priceCents === null || !Number.isSafeInteger(r.productId)) continue;
    const held = low.get(r.productId as number);
    if (!held || priceCents < held.priceCents) low.set(r.productId as number, { priceCents, marketCents: dollars(r.marketPrice) });
  }
  return results(products, "products").flatMap((p) => {
    const price = low.get(p.productId as number);
    if (!price || typeof p.name !== "string") return [];
    if (Array.isArray(p.extendedData) && p.extendedData.some((e) => isRecord(e) && e.name === "Number")) return [];
    const id = p.productId as number;
    return [{ name: p.name, setCode, tcgplayerProductId: id, ...price, quantity: null, url: tcgplayerProductUrl(id) }];
  });
}

/**
 * Every sealed product of these sets. All or nothing: a set that failed to load would otherwise read as sold out, so one
 * failure past its retries fails the run and the last prices stand.
 */
export async function loadTcgplayerSealed(setCodes: ReadonlySet<string>): Promise<SealedOffers> {
  const started = Date.now();
  const day = (await get(`${TCGCSV}/last-updated.txt`, (res) => res.text())).trim();
  if (!DAY.test(day)) throw new Error("TCGCSV last-updated.txt is not a date");
  const groups = parseTcgcsvGroups(await get(`${TCGCSV}/tcgplayer/${MAGIC}/groups`, json), setCodes);
  if (groups.length === 0) throw new Error("TCGCSV groups: none of our sets; the feed's shape may have moved");
  const offers: SealedOffer[] = [];
  for (const { groupId, setCode } of groups) {
    if (Date.now() - started > TCGCSV_LIMIT_MS) throw new Error(`TCGCSV: ${offers.length} products read when the time ran out`);
    const base = `${TCGCSV}/tcgplayer/${MAGIC}/${groupId}`;
    await wait(TCGCSV_PAUSE_MS);
    const products = await get(`${base}/products`, json);
    await wait(TCGCSV_PAUSE_MS);
    offers.push(...parseTcgcsvGroup(products, await get(`${base}/prices`, json), setCode));
  }
  return { day: day.slice(0, 10), offers };
}
