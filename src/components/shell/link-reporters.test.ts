import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// Navigation pending, PR 2: a press on any `<Link>` into another route has to reach the provider,
// or a slow navigation sits on the old page with nothing said. `useLinkStatus` is only readable
// inside the link, so every `<Link>` carries a reporting child — `PendingPip`, `PendingTrack` or
// the mark-less `PendingReporter` — unless it is named below with the reason it needs none.
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const REPORTERS = new Set(["PendingPip", "PendingTrack", "PendingReporter"]);

// Keyed `file :: href expression`, so a new link in a listed file is not exempted by accident.
// A KEPT route (`/decks/[id]`, `…/changes`, `…/import`, `/decks/new/choose`) keeps its own
// loading.tsx, which commits at press and ends pending before any mark could paint; a same-page
// anchor never navigates. Not quite so for `/decks/[id]` from a list left open past the prefetch's
// life (about five minutes): the tile, Home's rows and the Stats names report, so the deck's
// skeleton shows (`pendingRouteFor`). The rest sit in panels that rarely stay open that long.
const KEPT = "a kept route: its own screen commits at press";
// The ? panel's links: a press closes the panel or sheet, which unmounts the link (PR #2023 review).
const EXEMPT: Record<string, string> = {
  "components/cards/card-detail-blocks.tsx :: `/decks/${id}`": KEPT,
  "components/cards/fits-rows.tsx :: `/decks/${deck.id}`": KEPT,
  "components/decks/combo-where-line.tsx :: `/decks/${deck.id}`": KEPT,
  "components/cards/fits-rows.tsx :: `/decks/${id}`": KEPT,
  "components/cards/read-row.tsx :: `/decks/${deckId}`": KEPT,
  "components/collection/add-cards-sheet.tsx :: PICK_FROM_COLLECTION_HREF":
    "its press closes the sheet, which unmounts the row, so the navigation runs through usePendingPush and the provider reports it",
  "components/card-search/ask-results.tsx :: ABOUT_TOOLS_HREF":
    "Every tool, in About: its press closes the search, which unmounts the link before any mark could paint",
  "components/collection/collection-cards-menu.tsx :: \"/collection/replace\"":
    "its press closes the Cards menu sheet, which unmounts the row, so the navigation runs through the shell's pending push and the provider reports it",
  "components/shell/credit-chip.tsx :: \"/credits\"":
    "its press closes the menu, which unmounts the chip, so the navigation runs through usePendingPush and the provider reports it",
  "components/tracker/spine.tsx :: back.href":
    "Back to the table in the strip's Menu: the table page is a kept screen that commits at press",
  "components/tracker/result.tsx :: backHref":
    "✕ and Back on the result: the table page is a kept screen that commits at press",
  "components/tracker/result.tsx :: logHref": KEPT,
  "components/decks/deck-card-overflow.tsx :: `/decks/${deckId}/import`": KEPT,
  "components/decks/deck-card.tsx :: noticesHref(deck.id)": KEPT,
  // The to-do card's one link press is the pending row's Review, onto `…/changes`.
  "components/decks/todo-card.tsx :: press.href": KEPT,
  "components/decks/proxy-list-view.tsx :: `/decks/${deck.id}`": KEPT,
  "components/decks/review-changes.tsx :: `/decks/${deckId}`": KEPT,
  "components/decks/update-diff-row.tsx :: `/decks/${deck.sourceDeckId}`": KEPT,
  "components/ui/intent-prefetch-link.tsx :: href":
    "forwards its caller's children; each call site is swept as a Link with its own href",
  "components/intake/choose-history.tsx :: row.href": KEPT,
  "components/intake/hand-off-answers.tsx :: changeHref": KEPT,
  "components/intake/history-link.tsx :: href": KEPT,
  "components/intake/past-run.tsx :: `/decks/${p.deck.id}`": KEPT,
  "components/intake/past-run.tsx :: historyHref": KEPT,
  "components/intake/narrow-note.tsx :: changeHref": KEPT,
  "components/intake/narrow-note.tsx :: optionHref(choose, o)": KEPT,
  "components/intake/read-panel.tsx :: changeHref": KEPT,
  "components/intake/read-as-bar.tsx :: changeHref": KEPT,
  "components/intake/read-as-bar.tsx :: startOverHref": KEPT,
  "components/intake/search-failed.tsx :: changeHref": KEPT,
  "components/ui/availability-marker.tsx :: `/decks/${text.deck.id}`": KEPT,
  "components/shell/account-menu.tsx :: link.href":
    "the press closes the menu and unmounts the link (About or Admin), so AccountMenu reports the transition instead",
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return entry.endsWith(".tsx") && !entry.includes(".test.") ? [full] : [];
  });
}

function links(file: string): { href: string; reports: boolean }[] {
  const text = readFileSync(file, "utf8");
  if (!/from ["'](next\/link|[./@\w-]*intent-prefetch-link)["']/.test(text)) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: { href: string; reports: boolean }[] = [];
  const imports = sf.statements.filter(ts.isImportDeclaration);
  // The tag is whatever name this file binds next/link's default export to, never the literal
  // `Link`: `import AppLink from "next/link"` is valid, and a literal match would skip its links.
  // `IntentPrefetchLink` is a Link too (it renders one around its caller's children), so its call
  // sites are swept like any other; the wrapper's own forwarding `<Link>` is exempt below.
  const linkNames = new Set<string>();
  const nextLink = imports
    .find((d) => ts.isStringLiteral(d.moduleSpecifier) && d.moduleSpecifier.text === "next/link")
    ?.importClause?.name?.getText(sf);
  if (nextLink) linkNames.add(nextLink);
  for (const d of imports) {
    if (!ts.isStringLiteral(d.moduleSpecifier) || !d.moduleSpecifier.text.endsWith("intent-prefetch-link")) continue;
    const named = d.importClause?.namedBindings;
    if (named && ts.isNamedImports(named)) {
      for (const el of named.elements) {
        if ((el.propertyName ?? el.name).getText(sf) === "IntentPrefetchLink") linkNames.add(el.name.getText(sf));
      }
    }
  }
  if (linkNames.size === 0) return [];
  const tagOf = (n: ts.JsxOpeningLikeElement) => n.tagName.getText(sf);
  const hrefOf = (n: ts.JsxOpeningLikeElement) => {
    const attr = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === "href");
    const init = attr && ts.isJsxAttribute(attr) ? attr.initializer : undefined;
    if (!init) return "(none)";
    return ts.isJsxExpression(init) ? (init.expression?.getText(sf) ?? "") : init.getText(sf);
  };
  const hasReporter = (n: ts.Node): boolean => {
    let hit = false;
    const walk = (c: ts.Node) => {
      if ((ts.isJsxSelfClosingElement(c) || ts.isJsxOpeningElement(c)) && REPORTERS.has(tagOf(c))) hit = true;
      if (!hit) ts.forEachChild(c, walk);
    };
    ts.forEachChild(n, walk);
    return hit;
  };
  const visit = (n: ts.Node) => {
    if (ts.isJsxElement(n) && linkNames.has(tagOf(n.openingElement))) {
      found.push({ href: hrefOf(n.openingElement), reports: hasReporter(n) });
    } else if (ts.isJsxSelfClosingElement(n) && linkNames.has(tagOf(n))) {
      found.push({ href: hrefOf(n), reports: false });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

describe("every Link reports its pending state", () => {
  const all = sourceFiles(SRC).flatMap((file) =>
    links(file).map((l) => ({ ...l, key: `${relative(SRC, file)} :: ${l.href}` })),
  );

  it("finds the links it is sweeping", () => {
    expect(all.length).toBeGreaterThan(30);
  });

  it("carries a reporter in every Link, or names why it needs none", () => {
    expect(all.filter((l) => !l.reports && !(l.key in EXEMPT)).map((l) => l.key)).toEqual([]);
  });

  it("names no exemption that has gone stale", () => {
    const keys = new Set(all.filter((l) => !l.reports).map((l) => l.key));
    expect(Object.keys(EXEMPT).filter((k) => !keys.has(k))).toEqual([]);
  });
});
