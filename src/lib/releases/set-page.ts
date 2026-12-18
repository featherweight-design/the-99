// Set release C12: the set page's Deck ▾ filter (`?deck=`) on a release's main set, before EDHREC has the set. The
// release page's "N more in the set ›" links there, counting the release-day colour fits, and Deck ▾ otherwise reads
// EDHREC pages, which hold none of a new set's cards for about two weeks. So from the release's moment until
// `edhrecOn`, a deck's fits on that page are its colour fits in that set; from `edhrecOn` the shipped EDHREC rule.

import { db } from "../../db";
import { loadSetDeckFits, type SetDeckFit } from "../sets/deck-fits";
import { loadSetGrid } from "../sets/read";
import type { Store } from "../stores/rows";
import { releaseEnabled } from "./flag";
import { loadReleaseColourFits, type ReleaseDeckFits } from "./fits";
import { RELEASES, releaseByCode, releaseMoment, type ReleaseRecord } from "./records";

/** The release whose main set this is, while it reads colour fits for this reader; else null. */
export function colourFitsRelease(code: string, env: NodeJS.ProcessEnv, now: Date): ReleaseRecord | null {
  const record = releaseByCode(code);
  if (!record || record.code !== code.toLowerCase() || !releaseEnabled(env)) return null;
  return now >= releaseMoment(record) && now.toISOString().slice(0, 10) < record.edhrecOn ? record : null;
}

/** The release page a set's head links to (C19): either of the release's codes, once out, with the reader's switch on. */
export function setPageRelease(code: string, env: NodeJS.ProcessEnv, now: Date): { href: string } | null {
  const c = code.toLowerCase();
  const record = RELEASES.find((r) => r.codes.includes(c));
  return record && releaseEnabled(env) && now >= releaseMoment(record) ? { href: `/release/${record.code}` } : null;
}

/** Each deck's fits replaced by its colour fits among this set's cards (`setOracles`); `inDeck` kept. Pure. */
export function withColourFits(fits: readonly SetDeckFit[], colour: readonly ReleaseDeckFits[], setOracles: ReadonlySet<string>): SetDeckFit[] {
  const by = new Map(colour.map((d) => [d.deckId, d.cards.map((x) => x.oracleId).filter((id) => setOracles.has(id))]));
  return fits.map((f) => ({ ...f, fits: by.get(f.id) ?? [] }));
}

/** The set page's Deck ▾ fits: the shipped EDHREC rule, or, for `release` (`colourFitsRelease`), its colour fits in this set. */
export async function loadSetPageDeckFits(userId: string, code: string, release: ReleaseRecord | null, store: Store): Promise<SetDeckFit[]> {
  const fits = await loadSetDeckFits(userId, code);
  if (!release) return fits;
  const [colour, grid] = await Promise.all([loadReleaseColourFits(userId, release.codes, db), loadSetGrid(userId, code, store)]);
  return withColourFits(fits, colour, new Set(grid?.printings.map((p) => p.oracleId) ?? []));
}
