import "./lib/env.mjs";
import { fetchManapoolSealed, parseSealedPayload, saveSealedPrices, sealedTablesExist } from "../src/lib/manapool/sealed";

/** Saves the day's Mana Pool sealed prices (docs/agents/catalog-prices-precons.md, "Sealed prices"). */
async function main(): Promise<void> {
  if (!(await sealedTablesExist())) {
    console.log("Sealed prices not saved: this database has not applied their migration yet.");
    return;
  }
  const feed = parseSealedPayload(await fetchManapoolSealed());
  const r = await saveSealedPrices(feed);
  console.log(r.olderThan
    ? `Sealed prices not saved: the feed (${feed.asOf.toISOString()}) is older than ${r.olderThan}, already saved.`
    : `Saved ${r.written} sealed products for ${r.day}; skipped ${feed.skipped} unusable entries and ${feed.unpriced} with no price, collapsed ${feed.collapsed} duplicates.`);
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
