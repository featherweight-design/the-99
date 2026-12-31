/**
 * `SCANNER_RELEASE_ENABLED`: whether a reader has the new scanner (`design/design_handoff_the99_scanner_release/`): a screen that holds
 * still, a price and set symbol with each card, and Review over the camera. Off, the scanner is the one shipped before it. Exactly
 * `'true'` turns it on; every caller passes the reader's resolved env (`requestFlags`). For everyone on 2027-01-20, when the
 * switch and `scanner-view-shipped.tsx` go; until then on Hugh's account alone.
 */
export function scannerReleaseEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.SCANNER_RELEASE_ENABLED === "true";
}
