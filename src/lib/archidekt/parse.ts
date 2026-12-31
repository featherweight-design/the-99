// Archidekt's deck JSON (`GET /api/decks/{id}/`) into the rows the deck import already matches. Pure, and every assumption about their
// shape is here: the API is public but not documented, so a payload that does not fit reads as null, never as a smaller deck.
import type { CollectionRow } from "../manabox/parse";
import { DECK_NAME_MAX } from "../decks/deck-name";

export type ArchidektDeck = {
  /** Cleaned to what `validateDeckName` takes; "" when nothing is left of it. */
  name: string;
  /** The cards in the deck, one row a card, `line` counting from 1. Sideboard, maybeboard and any category left out of the deck are not here. */
  rows: CollectionRow[];
  /** The `line`s under Archidekt's Commander category: one, or both of a pair. */
  commanderLines: Set<number>;
};

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Never in a Commander deck, whatever the category's own setting says: the import leaves both behind from a list too. */
const LEFT_OUT = new Set(["sideboard", "maybeboard"]);

function finishOf(modifier: unknown): CollectionRow["finish"] {
  const m = text(modifier).toLowerCase();
  return m === "foil" ? "foil" : m === "etched" ? "etched" : "nonfoil";
}

function deckName(v: unknown): string {
  return text(v).replace(/[\u0000-\u001F\u007F-\u009F]+/g, " ").trim().slice(0, DECK_NAME_MAX).trim();
}

export function parseArchidektDeck(body: unknown): ArchidektDeck | null {
  if (!isObject(body) || !Array.isArray(body.cards)) return null;

  const out = new Set(LEFT_OUT);
  for (const c of Array.isArray(body.categories) ? body.categories : []) {
    if (isObject(c) && c.includedInDeck === false) out.add(text(c.name).toLowerCase());
  }

  const rows: CollectionRow[] = [];
  const commanderLines = new Set<number>();
  for (const entry of body.cards) {
    if (!isObject(entry) || !isObject(entry.card)) return null;
    const { card } = entry;
    const oracle = isObject(card.oracleCard) ? card.oracleCard : {};
    const edition = isObject(card.edition) ? card.edition : {};
    const name = text(oracle.name);
    const quantity = entry.quantity;
    if (name === "" || typeof quantity !== "number" || !Number.isSafeInteger(quantity)) return null;
    if (quantity <= 0) continue;

    const categories = (Array.isArray(entry.categories) ? entry.categories : []).map((c) => text(c).toLowerCase());
    // A card's first category is the one Archidekt files it under, and the one that says whether it is in the deck.
    if (categories.length > 0 && out.has(categories[0])) continue;

    const line = rows.length + 1;
    if (categories.includes("commander")) commanderLines.add(line);
    rows.push({
      name,
      setCode: text(edition.editioncode).toLowerCase(),
      collectorNumber: text(card.collectorNumber),
      quantity,
      scryfallId: text(card.uid).toLowerCase() || null,
      finish: finishOf(entry.modifier),
      condition: null,
      line,
    });
  }
  return { name: deckName(body.name), rows, commanderLines };
}
