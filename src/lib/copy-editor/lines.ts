// Every line of copy as the editor's list shows it: grouped by the part of the app it belongs to, a line with its
// variations as one entry. The list is how a writer reaches words no page can show on demand: an email, a push, an error,
// an empty page, a toast, what only a screen reader hears.
import type { copyEditorCopy } from "../copy/copy-editor";
import { baseKey } from "./edits";
import type { EditorRow } from "./rows";

export type AreaId = keyof typeof copyEditorCopy.list.areas;

/** Which copy files make up each area, in the order the list draws them. `lines.test.ts` holds every file to exactly one. */
export const AREAS: Record<AreaId, readonly string[]> = {
  home: ["home", "feed", "moments", "refresh", "tours"],
  collection: ["collection", "collection-browse", "collection-edit", "collection-added", "collection-export", "collection-price", "collection-sources", "collection-tour", "collection-value", "added-copy", "card-assignments", "card-carousel", "card-mark", "card-note", "card-search", "card-surfaces", "foil-mark", "folders", "import-review", "issue-inspector", "new-cards", "quick-filters", "scan-lab", "tokens", "withheld-fields"],
  commanders: ["commanders", "commanders-hidden", "commanders-place", "commanders-plane", "commanders-tour", "commander-discovery", "commander-explained", "commander-row", "discovery", "lanes", "strategies", "strategy-ideas", "strategy-focus", "strength", "synergy-discovery", "help-me-choose", "help-me-choose-history", "help-me-choose-intro", "find-a-deck"],
  decks: ["decks-builder", "decks-stats", "deck-card-tags", "deck-description", "deck-flip", "deck-import", "deck-notes", "deck-order", "deck-printings", "deck-sort", "deck-state-marks", "deck-stats", "deck-tour", "deck-versioning", "availability", "change-commander", "partner-add", "locked-cards", "maybe", "move-copy", "proxies", "replace", "sample-hand", "card-tags"],
  tuning: ["deck-analysis", "deck-benchmarks", "deck-cuts", "deck-tuning", "deck-tuning-games", "how-deck-wins", "tuning-hub", "tuning-hub-shortcuts", "tuning-intro", "combo-awareness", "combos-close", "mana-balance", "request-history", "suggested-changes-v2", "suggested-changes-v2-price", "swap-tools", "synopsis", "top-off", "upgrade-path"],
  guided: ["guided-build", "words-read", "wait-phrase"],
  shopping: ["all-decks-cart", "i-got-it", "price", "recommendations", "store", "wishlist"],
  sets: ["precons", "precon-upgrade", "precon-price", "release", "set-collections"],
  friends: ["social", "friend-links", "friend-page-tour", "friend-share", "friends-tour", "trades"],
  games: ["game-history", "game-log", "game-matchups", "game-seats", "rule-zero", "stack-guide", "tracker", "tracker-seatings"],
  messages: ["emails", "push", "push-settings", "notices", "invites"],
  signedOut: ["landing", "join", "open-sign-up", "public-deck", "public-pages", "tester-note", "launch-note", "arrivals"],
  account: ["account", "credits", "credits-page", "rewards", "declaration", "settings", "theme", "themes", "welcome-credits"],
  about: ["about", "about-pages", "rules", "rules-history", "lore", "lore-arcs", "news", "news-posts", "fan-content-notice"],
  legal: ["legal/privacy", "legal/shared", "legal/terms", "legal/ai-use", "ai-use"],
  shared: ["shell", "labels", "color-labels", "dollars", "filter-chassis", "number-words", "pwa", "pwa-install", "report", "search-field"],
  admin: ["admin", "admin-lore", "copy-editor", "free-credit-alert", "preview-screens"],
};

/** One line: the row that stands for it, and every wording it can take. */
export type Line = { row: EditorRow; wordings: readonly EditorRow[] };
export type AreaLines = { id: AreaId; lines: readonly Line[] };

const fileOf = (key: string) => key.slice("src/lib/copy/".length, key.indexOf("#")).replace(/\.ts$/, "");

/** The areas with their lines, in `AREAS` order. A file no area names falls to `shared`, so a new one is never out of reach. */
export function linesByArea(rows: readonly EditorRow[]): AreaLines[] {
  const area = new Map<string, AreaId>();
  for (const id of Object.keys(AREAS) as AreaId[]) for (const f of AREAS[id]) area.set(f, id);
  const files = new Map<string, Map<string, EditorRow[]>>();
  for (const r of rows) {
    if (r.readOnly) continue;
    const file = fileOf(r.key);
    const lines = files.get(file) ?? new Map<string, EditorRow[]>();
    files.set(file, lines);
    const base = baseKey(r.key);
    lines.set(base, [...(lines.get(base) ?? []), r]);
  }
  const out = new Map<AreaId, Line[]>((Object.keys(AREAS) as AreaId[]).map((id) => [id, []]));
  const order = Object.values(AREAS).flat();
  const at = (f: string) => (order.includes(f) ? order.indexOf(f) : order.length);
  for (const [file, lines] of [...files].sort(([a], [b]) => at(a) - at(b))) {
    for (const wordings of lines.values()) {
      const worded = wordings.filter((w) => w.text.trim() !== "");
      // A line with no words in any wording has nothing to show or edit.
      if (worded.length > 0) out.get(area.get(file) ?? "shared")!.push({ row: worded.find((w) => !w.part) ?? worded[0], wordings });
    }
  }
  return [...out].filter(([, lines]) => lines.length > 0).map(([id, lines]) => ({ id, lines }));
}

/** Straight quotes and one space, so a phrase typed or pasted from a page finds a line with typeset marks. */
const plain = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

/** The wording a row shows: one with an unsent edit, else the first the search matches, else the line's own. */
export function shownWording(line: Line, query: string, edited: ReadonlyMap<string, string>): EditorRow {
  const q = plain(query);
  return line.wordings.find((w) => edited.has(w.key)) ?? (q ? line.wordings.find((w) => plain(w.text).includes(q)) : undefined) ?? line.row;
}

/** The areas with only the lines whose words or key hold the query; an area with none is left out. An edited line is found by its new words too. */
export function searchLines(areas: readonly AreaLines[], query: string, edited: ReadonlyMap<string, string>): AreaLines[] {
  const q = plain(query);
  if (!q) return [...areas];
  const hit = (l: Line) => l.wordings.some((w) => plain(w.text).includes(q) || plain(edited.get(w.key) ?? "").includes(q)) || l.row.key.toLowerCase().includes(q);
  return areas.map((a) => ({ id: a.id, lines: a.lines.filter(hit) })).filter((a) => a.lines.length > 0);
}
