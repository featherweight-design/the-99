/**
 * `PRECON_PRICES_ENABLED`: whether a reader sees what a sealed precon costs at their store and can set a price alert on it
 * (`design/design_handoff_the99_precon_prices/`). Exactly `'true'` turns it on; every caller passes the reader's resolved
 * env (`requestFlags`). On Hugh's account alone until it is released to everyone on 2027-01-20, when the switch goes.
 */
export function preconPricesEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.PRECON_PRICES_ENABLED === "true";
}
