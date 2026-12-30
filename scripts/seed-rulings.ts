import "./lib/env.mjs";
import { fetchRulings, rulingsTableExists, saveRulings } from "../src/lib/scryfall/rulings";

/** Saves every card's rulings (docs/agents/catalog-ingest-quirks.md, "Rulings"). */
async function main(): Promise<void> {
  if (!(await rulingsTableExists())) {
    console.log("Rulings not saved: this database has not applied their migration yet.");
    return;
  }
  const feed = await fetchRulings();
  const { changed, removed } = await saveRulings(feed);
  console.log(`Rulings: ${feed.rulings} from Wizards for ${feed.cards.size} cards (${feed.notWizards} from others left out); ${changed} cards written, ${removed} removed.`);
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
