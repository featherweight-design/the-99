/**
 * `COLLECTION_SAME_INFO_ENABLED`: whether a reader's Collection tiles and rows show the same facts on every sort
 * (`design/design_handoff_the99_collection_same_info/`): the set symbol in its rarity's color, the price always, and the date
 * added in card details. Off, both are as they shipped before it. Exactly `'true'` turns it on; every caller passes the
 * reader's resolved env (`requestFlags`). For everyone on 2027-01-20, when the switch goes; until then on Hugh's account alone.
 */
export function sameInfoEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.COLLECTION_SAME_INFO_ENABLED === "true";
}
