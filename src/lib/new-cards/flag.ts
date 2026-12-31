/**
 * `NEW_CARDS_ENABLED`: whether a reader has Decks for your new cards (`design/design_handoff_the99_new_cards/`): the page at
 * `/collection/new-cards`, the line above the Collection list, and the button on the Add cards receipt. Exactly `'true'` turns
 * it on; every caller passes the reader's resolved env (`requestFlags`). For everyone on 2027-02-10, when the switch goes;
 * until then on Hugh's account alone.
 */
export function newCardsEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.NEW_CARDS_ENABLED === "true";
}
