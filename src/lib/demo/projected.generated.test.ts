import { describe, expect, it } from "vitest";

import { demoScanRules } from "../../../scripts/lib/demo-scan-rules";
import { swapToolsCopy } from "../copy/swap-tools";
import { formatCents, priceOf, priceState } from "../decks/price";
import { scanNames } from "./name-scan";
import { CARD_CHUNKS, CARD_CHUNK_BUDGETS, chunkCardIds, demoCardIds, demoDeckCardIds, failedReads, utf8Bytes } from "./project-cards";
import { committedProjected, projected } from "./projected";
import { projectedJson } from "./projected.generated";
import { guidedCardIds } from "./guided-cards";
import { exampleBuild } from "../guided/example";
import { decodeCardDetails, mergeCardChunks } from "./card-details";
import { committedCardChunks as chunkJson } from "./card-details/all";

// The committed file is shown to every visitor, so it is checked as committed. Until the export has run it is null and the
// shape checks have nothing to hold; the name scan always runs.
describe("the committed projected data", () => {
  it("names no real person, email, handle, account id or profile URL", () => {
    expect(scanNames(projectedJson, demoScanRules)).toEqual([]);
    // The card details' chunk is shown on a press: the same scan, its keys as the export scans them.
    for (const json of Object.values(chunkJson)) expect(scanNames(json, demoScanRules)).toEqual([]);
  });

  // The file as committed, in whichever format: format 1 until lane 02 regenerates it after PR 6b-2 merges (the deck,
  // cuts, Mana Balance, Top off and Which deck steps arrive with format 2). Steps 1 to 6 are checked in either.
  const file = committedProjected();
  const data = projected();

  it.skipIf(file === null)("is a format this code reads, and hands the deck steps out only on format 2 or 3", () => {
    expect([1, 2, 3]).toContain(file!.format);
    if (file!.format === 2 || file!.format === 3) expect(data).toBe(file);
    else expect(data).toBeNull();
  });

  // The Upgrade step (step 8 of ten) draws only where the fixture carries one: a file without it leaves the tour a step shorter.
  it.skipIf(!data?.upgrade)("holds an upgrade run whose swaps the step can draw", () => {
    const up = data!.upgrade!;
    expect(up.precon.length).toBeGreaterThan(0);
    expect(up.panel.runs.some((r) => r.id === up.runId)).toBe(true);
  });

  it.skipIf(file === null)("holds steps 1 to 6, in the shapes the drawing halves take", () => {
    const steps = file!;
    expect(steps.collection.cards.length).toBeGreaterThan(0);
    expect(steps.collection.totalCards).toBeGreaterThanOrEqual(steps.collection.uniqueCards);
    expect(steps.commanders.rows.length).toBeGreaterThan(0);
    expect(steps.commanders.rankBySlug).toBeInstanceOf(Map);
    for (const r of steps.commanders.rows) expect(steps.commanders.rankBySlug.get(r.slug)).toBeGreaterThan(0);
    // `--write` refuses without the paid run, so a committed file holds every model-backed step.
    expect(steps.choose).not.toBeNull();
    expect(steps.overview).not.toBeNull();
    expect(steps.suggested).not.toBeNull();
    expect(steps.analysis.reading.profile).toBeTruthy();
  });

  // SKIPPED while the committed file is format 1: lane 02 regenerates it on format 2 after this merges, and then it holds.
  it.skipIf(data === null)("holds the three decks and steps 7 and 8, on the fixture's own deck states", () => {
    for (const role of ["played", "over", "under"] as const) {
      const deck = data!.decks[role];
      expect(deck.cards.length).toBeGreaterThan(0);
      // Card details page from the commander on into the deck: every row is a sibling, after the commanders.
      expect(deck.siblings[0].oracleId).toBe(deck.commander.oracleId);
      expect(deck.siblings.length).toBe(deck.cards.length + (deck.partner ? 2 : 1));
    }
    expect(data!.cuts.over).toBeGreaterThan(0);
    expect(data!.topOff.openSlots).toBeGreaterThan(0);
    expect(data!.topOff.deckOracleIds).toBeInstanceOf(Set);
    expect(data!.mana.cards).toBeGreaterThan(0);
    // Step 8 opens the card the fixture shares between decks: its free list must have landed, about that card.
    expect(data!.fits.list.read?.card.oracleId).toBe(data!.fits.card.oracleId);
    expect(data!.fits.countsKnown).toBe(true);
    // The Buy step opens on cards of its own Shopping list, each with a pick, and a pick's savings are counted from the price its row draws.
    const buying = new Set(data!.decks.under.cards.map((c) => c.oracleId));
    expect(Object.keys(data!.buyWays.cards).length).toBeGreaterThan(0);
    for (const [id, way] of Object.entries(data!.buyWays.cards)) {
      expect(buying).toContain(id);
      expect(way.picks.length).toBeGreaterThan(0);
      const price = data!.decks.under.cards.find((c) => c.oracleId === id)!.price!;
      const shown = priceOf(price, priceState(price, data!.decks.under.newestAsOf))!;
      // The rule the app serves by, at the price the row draws: a pick is free, or half that price or less.
      for (const pick of way.picks) expect(pick.free || pick.cents! * 2 <= shown, pick.name).toBe(true);
      for (const pick of way.picks) if (!pick.free) expect(pick.saves, pick.name).toBe(swapToolsCopy.sheet.saves(formatCents(shown - pick.cents!)));
    }
  });

  const guidedIds = guidedCardIds(exampleBuild.run);
  // Step 5l-c: the card details, by step (`chunkCardIds`).
  const chunks = Object.fromEntries(CARD_CHUNKS.map((c) => [c, decodeCardDetails(chunkJson[c])]));
  const cards = mergeCardChunks(CARD_CHUNKS.map((c) => chunks[c]));
  // The chunks are committed: every one must read (a chunk left unwritten or in another format fails here), every card a press
  // opens has its details in its own step's chunk or the shared one, and each chunk fits its budget.
  it("holds card details for every card a press opens, each step's in its chunk, inside the budgets", () => {
    expect(data).not.toBeNull();
    for (const c of CARD_CHUNKS) expect(chunks[c], `the ${c} chunk reads`).not.toBeNull();
    const details = cards!.cardDetails;
    for (const id of demoCardIds(data!, guidedIds)) expect(details[id]?.oracleId, id).toBe(id);
    const ids = chunkCardIds(data!, guidedIds);
    for (const c of CARD_CHUNKS) {
      for (const id of ids[c]) expect(Object.hasOwn(chunks[c]!.cardDetails, id), `${c} ${id}`).toBe(true);
      // Counted as the file holds it (prices packed), deck combos included, as the export counts it.
      expect(utf8Bytes(chunkJson[c]), c).toBeLessThanOrEqual(CARD_CHUNK_BUDGETS[c]);
    }
    // A deck step's combo override is for a card that step opens.
    const byRole = demoDeckCardIds(data!);
    for (const role of ["played", "over", "under"] as const) {
      for (const id of Object.keys(cards!.deckCombos[role])) expect(byRole[role], `${role} ${id}`).toContain(id);
    }
    expect(failedReads(details)).toEqual([]);
  });
});
