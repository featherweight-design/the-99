import "./lib/env.mjs";
import { fetchManapoolSealed, parseSealedPayload, saveSealedPrices, sealedTablesExist } from "../src/lib/manapool/sealed";
import { insideCents, loadKnownDecks, manapoolOffers, manapoolProductIds, preconPriceRows, preconPriceTablesExist, savePreconPrices } from "../src/lib/precons/price-save";
import type { Store } from "../src/lib/stores/rows";
import { loadCardKingdomSealed, loadTcgplayerSealed, type SealedOffers } from "../src/lib/stores/sealed";

/** Saves the day's Mana Pool sealed prices (docs/agents/catalog-prices-precons.md, "Sealed prices"). False when its feed is older than ours. */
async function saveManapool(): Promise<boolean> {
  const feed = parseSealedPayload(await fetchManapoolSealed());
  const r = await saveSealedPrices(feed);
  console.log(r.olderThan
    ? `Sealed prices not saved: the feed (${feed.asOf.toISOString()}) is older than ${r.olderThan}, already saved.`
    : `Saved ${r.written} sealed products for ${r.day}; skipped ${feed.skipped} unusable entries and ${feed.unpriced} with no price, collapsed ${feed.collapsed} duplicates.`);
  return r.olderThan === null;
}

/** TCGplayer last: it takes the most requests, so a slow day there costs no other store its own. */
const ORDER: readonly Store[] = ["manapool", "cardkingdom", "tcgplayer"];

/** What each precon costs at each store that day ("Precon prices"), then the price alerts it sets off. Returns the stores that failed. */
async function savePrecons(manapoolRead: boolean): Promise<number> {
  if (!(await preconPriceTablesExist())) {
    console.log("Precon prices not saved: this database has not applied their migration yet.");
    return 0;
  }
  const decks = await loadKnownDecks();
  const load: Record<Store, () => Promise<SealedOffers | null>> = {
    // Its own tables, written just above: a failed fetch or a stale feed leaves the newest saved day, which must not read as checked now.
    manapool: async () => (manapoolRead ? manapoolOffers() : null),
    tcgplayer: () => loadTcgplayerSealed(new Set(decks.map((d) => d.setCode.toUpperCase()))),
    cardkingdom: loadCardKingdomSealed,
  };
  let failed = 0;
  for (const store of ORDER) {
    try {
      const feed = await load[store]();
      if (!feed) continue;
      const rows = preconPriceRows(feed.offers, decks, store === "tcgplayer" ? await manapoolProductIds(decks) : undefined);
      // Extra to the price: losing it must not lose a day that can never be fetched again.
      const inside = await insideCents(store).catch((error) => { failed++; console.error(`${store}: no figure for the cards inside:`, error); return new Map<string, number>(); });
      const r = await savePreconPrices(store, feed.day, rows, inside);
      console.log(r.olderThan ? `${store}: ${r.day} is older than ${r.olderThan}, already saved.` : `${store}: ${r.written} precons priced for ${r.day}.`);
    } catch (error) {
      failed++;
      console.error(`${store}: precons not priced this run (its last day stands):`, error);
    }
  }
  try {
    const { noticePreconAlerts } = await import("../src/lib/precons/price-notice");
    const a = await noticePreconAlerts(process.env);
    console.log(`Precon price alerts: ${a.noticed} went off of ${a.alerts} (${a.switchedOff} switched off, ${a.failed} failed).`);
    failed += a.failed;
  } catch (error) {
    failed++;
    console.error("Precon price alerts were not checked this run (the prices stand):", error);
  }
  return failed;
}

async function main(): Promise<number> {
  if (!(await sealedTablesExist())) {
    console.log("Sealed prices not saved: this database has not applied their migration yet.");
    return 0;
  }
  let read = false;
  let failed = 0;
  try { read = await saveManapool(); } catch (error) { failed = 1; console.error("Mana Pool's sealed prices were not saved:", error); }
  return failed + (await savePrecons(read));
}

main().then((failed) => process.exit(failed > 0 ? 1 : 0), (error) => { console.error(error); process.exit(1); });
