// One printing on the row, the hover preview and card details (Hugh, 2026-10-12). A TILE draws no hover preview at all
// (its art is already about the size of one), and a row that carries prose previews on its name and thumbnail only; the
// guards for both are below, and everything in this first half is about the ROWS that do preview. Card details always
// resolves server-side (deck pick, then the printing the player owns, then the catalog's), so a hover
// preview that reads `cards.image_uri` shows a different printing from the card the same row opens: the
// Top-off list did exactly that, and the chain's own docstring said it was covered.
//
// This COMPUTES the hover surfaces by import: every component that imports `usePreviewRow` must be named
// below with the module that feeds it its art, and that module must call a resolver that applies the
// chain. A new hover surface fails until it is added here, which is the point: nobody has to remember.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

// Every test here but the guard's own failure paths reads and parses the whole source tree synchronously; vitest's 5s
// default is too short on a loaded machine (6s and more under load), so the file gets 30s. A false red, not a slow test.
vi.setConfig({ testTimeout: 30_000 });

// import.meta.url, not __dirname: Vitest runs tests as ESM.
const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The calls that apply the chain, or read the printing a version recorded (the version diff's own rule). */
export const RESOLVERS = new Set([
  "chainArt", "resolveOwnedPrintings", "resolveDeckOwnedPrintings", "withOwnedCardArt", "readRecordedPrintingArt",
  // The same reads that throw rather than swallow, for a caller that must tell "failed" from "owns none".
  "readOwnedPrintings", "readDeckOwnedPrintings",
]);

/** Components that draw a hover preview, mapped to the module whose read supplies the art they hand it. */
const FEEDERS: Record<string, string> = {
  // The Rules page's cards that moved, on the printing card details opens for the reader (`readRulesCards`).
  "components/about/rules/rules-page.tsx": "lib/rules-history/cards.ts",
  "components/decks/decklist-row.tsx": "lib/decks/read.ts",
  "components/decks/cuts-panel.tsx": "lib/decks/cuts-read.ts",
  // The shared name trigger itself draws the box; each CALLER that passes `preview` is a surface of its own:
  "components/cards/card-detail-context.tsx": "",
  "components/decks/lean-line.tsx": "lib/decks/read.ts",
  "components/decks/receipt-modal.tsx": "lib/decks/read.ts",
  "components/decks/suggestion-card.tsx": "lib/decks/tuning-read.ts",
  "components/decks/suggestion-line.tsx": "lib/decks/tuning-read.ts",
  "components/decks/mana-improve-door.tsx": "app/decks/mana-actions.ts",
  "components/decks/stand-in-rows.tsx": "lib/swaps/gather.ts",
  "components/decks/top-off-list.tsx": "app/decks/[id]/page.tsx",
  "components/decks/update-diff-row.tsx": "lib/decks/draft-state.ts",
  "components/decks/notes/note-tags.tsx": "lib/decks/notes-read.ts",
  "components/decks/synopsis-text.tsx": "lib/synopsis/read.ts",
  // The stages shape's card images (commander, stage, tip and Key card) preview the same art the marks do.
  "components/decks/synopsis-stages.tsx": "lib/synopsis/read.ts",
  "components/decks/version-diff.tsx": "lib/decks/versions.ts",
  "components/decks/benchmark-ledger.tsx": "lib/decks/read.ts",
  // Role Coverage's cards carry the printing the player owns (`resolveOwnedPrintings` on the commander page and on its retry).
  "components/commanders/coverage-chip.tsx": "app/commanders/[slug]/page.tsx",
  // The strategies' cards take the same page read's art (`strategiesView`).
  "components/commanders/strategy-ideas.tsx": "app/commanders/[slug]/page.tsx",
  // The deck's own rows are the art: the path's and the mana patterns' names are cards in the deck.
  "components/decks/upgrade-path.tsx": "lib/decks/read.ts",
  "components/decks/mana-balance-panel.tsx": "lib/decks/read.ts",
  "components/intake/read-as-bar.tsx": "lib/intake/rows.ts",
  // The hand-off's Bracket row names its cards from `loadCardChip`, read-as-bar's own chip (bracket reach PR 3b).
  "components/intake/hand-off-answers.tsx": "lib/intake/rows.ts",
  // The landing demo's Help me choose door passes the row's own `preview`: the printing is the one the exported fixture stored (`demo:export`), so no live feeder.
  "components/landing/demo/demo-steps.tsx": "",
  // Upgrade this precon's swap names (Hugh's bug c): the trigger is handed no art, so the preview reads the printing card
  // details opens, from the same read; there is no row-level feeder to apply the chain.
  "components/decks/precons/upgrade/result-view.tsx": "",
  // The demo's other steps pass `preview` the same way: the printing is the exported fixture's (`demo:export`), so no live feeder.
  "components/landing/demo/demo-step-deck.tsx": "",
  "components/landing/demo/demo-step-get-to-99.tsx": "",
  "components/landing/demo/demo-top-off.tsx": "",
  // The public deck list (public deck link L7) previews the deck's own printing, the one its row and tile draw (Hugh,
  // 2026-12-18). It reaches the list through `lib/social/public-deck.ts`, which takes the art the owner's deck read resolved
  // (this feeder, which applies the chain) and adds none of its own. Its press opens no card details but the card's public
  // page, a page about the card rather than this copy, which pictures the catalog's printing (listed in NOT_A_ROW below).
  "components/public/deck-list.tsx": "lib/decks/read.ts",
  // The pictures around a trade draw the image their own read chose, the printing on the trade where one is, and preview
  // that same image, so no row-level feeder applies the chain. None of them opens card details (NOT_A_ROW below).
  "components/social/trade-confirm.tsx": "",
  "components/social/trade-printing.tsx": "",
  "components/social/trade-rows.tsx": "",
  "components/social/waiting-on-you.tsx": "",
  "components/social/your-requests.tsx": "",
  // A trade sheet card previews the same image its details open with: the line's own `imageUri` from the trade read, so no row-level feeder applies the chain.
  "components/social/trade-tab.tsx": "",
  // Decks for your new cards: each card's own copy, and a combo's other piece as the reader's copy else the catalog's.
  "components/new-cards/new-cards-view.tsx": "lib/new-cards/read.ts",
  // The deck's own printing for a matched card or a half it holds, the reader's copy for the rest (`resolveDeckOwnedPrintings`).
  "components/decks/change-commander-sheet.tsx": "lib/commander-change/candidates.ts",
  // The Add a partner section's rows preview the same printings the sheet's candidates carry (`readPartnerAdd`).
  "components/decks/partner-add-section.tsx": "lib/commander-change/candidates.ts",
  // The combo's other piece previews the printing card details open outside a deck's own page: the reader's owned copy, else the catalog's (`withPartnerArt`).
  "components/cards/fits-rows.tsx": "lib/swaps/fits.ts",
  // Every card Find a deck's read names (its sentence, its cut, the deck's commanders): the printing card details
  // opens outside a deck's page, the reader's owned copy else the catalog's (`pickCards`).
  "components/cards/read-row.tsx": "lib/swaps/fits-read-run.ts",
  // Every card a notice names, down the chain card details uses (`loadDeckNotices`).
  "components/decks/notices-body.tsx": "lib/notices/read.ts",
  // The combos view's pair cards preview the printing card details opens: the reader's owned copy, else the catalog's (`loadCollectionCombos`).
  "components/collection/combos-view.tsx": "lib/combos/collection-combos.ts",
  // The button a row or tile IS: the owner (browser.tsx) passes each row's art from its own loader.
  "components/ui/preview-button.tsx": "",
  // The collection's own rows ARE the printing they draw: the collection list resolves its art per owned
  // printing (browse.ts), so there is no feeder to chain.
  "components/collection/rows-view.tsx": "",
  "components/decks/proxy-list-view.tsx": "lib/decks/proxy-list.ts",
  // By deck's rows too (`CartFactsRow`, cart v2 PR 5): the group no longer draws a name of its own.
  "components/decks/cart/cart-line.tsx": "lib/decks/cart-read.ts",
  "components/intake/choose-row.tsx": "lib/intake/rows.ts",
  // The picks a past run lists that have gone: the printing card details open (`chainArt` in `loadGonePicks`).
  "components/intake/past-run.tsx": "lib/intake/past-run.ts",
  // Home's What's new (menu and Home PR 6): a price drop's, a trade match's and a combo piece's card down the chain
  // card details uses (`chainArt` in `loadHomeFeed`'s lookups).
  "components/feed/feed-item.tsx": "lib/feed/home.ts",
  "components/commanders/synergy-row.tsx": "app/commanders/[slug]/page.tsx",
  // Tokens are not cards: a token row previews the printing it is pictured with (`assembleDeckTokens`), which is the one
  // its card details open on (`loadTokenDetail`), so there is no owned-printing chain to apply. Named so the list stays complete.
  "components/decks/token-makers.tsx": "",
  "components/decks/token-row.tsx": "",
  // A Maybeboard card previews the printing card details open on: the deck's pick, the owned printing, else the opening
  // printing (`chainArt` in `loadMaybeCards`). It read `cards.imageUri` before, a printing the reader may not own.
  "components/decks/maybe-box.tsx": "lib/decks/maybe-read.ts",
  // An announced set's revealed commander previews that set's printing and hands the same URL as the modal's art
  // (`art: imageUri`); a card not yet released has no printing the reader could own, so there is no chain to apply.
  "components/decks/precons/announced-parts.tsx": "",
  // Guided Ready's Key cards and role sheets: the owned printing, else the catalog's (`withOwnedCardArt` in `readDraftReady`).
  "components/decks/guided/guided-ready-v2.tsx": "lib/guided/v2/ready-read.ts",
  "components/decks/lineup/shared-card.tsx": "lib/lineup/load.ts",
  "components/decks/lineup/collection-card.tsx": "lib/lineup/collection-read.ts",
};

function walk(dir: string): string[] {
  return readdirSync(dir).filter((name) => !name.startsWith(".")).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** True when some `CardDetailTrigger` in the file hands `preview`: an opt-in call site of the shared trigger. */
function passesPreview(src: string): boolean {
  const file = ts.createSourceFile("row.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found = false;
  const visit = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(file) === "CardDetailTrigger"
      && node.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText(file) === "preview")) found = true;
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/**
 * Files that draw a hover preview: IMPORT `usePreviewRow` as a binding (a comment naming it is not a surface), or pass
 * `preview` to the shared trigger. The second is how a name or a plate previews, and each such call site hands the
 * trigger an `imageUri` its own loader chose, so each is a surface to feed-check like any other.
 */
export function hoverSurfaces(files: Record<string, string>): string[] {
  return Object.entries(files)
    .filter(([path, src]) => !/\.test\.tsx?$/.test(path)
      && (/import\s*\{[^}]*\b(?:usePreviewRow|PreviewButton)\b[^}]*\}\s*from/.test(src) || passesPreview(src)))
    .map(([path]) => path)
    .sort();
}

/** A real call to a resolver: a comment or a string that names one makes none. */
export function callsAnyOf(src: string, names: ReadonlySet<string>): boolean {
  const file = ts.createSourceFile("feeder.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found = false;
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
      if (names.has(name)) found = true;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

export const usesResolver = (src: string) => callsAnyOf(src, RESOLVERS);

describe("the hover-art guard's own failure paths", () => {
  it("finds a component that passes `preview` to the shared trigger, so its art source gets checked too", () => {
    expect(hoverSurfaces({
      "components/a.tsx": `import { CardDetailTrigger } from "../cards/card-detail-provider";\nexport const A = () => <CardDetailTrigger oracleId="x" name="X" imageUri="u" preview>X</CardDetailTrigger>;`,
      "components/b.tsx": `import { CardDetailTrigger } from "../cards/card-detail-provider";\nexport const B = () => <CardDetailTrigger oracleId="x" name="X">X</CardDetailTrigger>;`,
    })).toEqual(["components/a.tsx"]);
  });

  it("finds a component that imports usePreviewRow and ignores one that only mentions it", () => {
    expect(hoverSurfaces({
      "components/a.tsx": `import { usePreviewRow } from "./hover-preview";`,
      "components/b.tsx": `// borrowed from usePreviewRow\nexport const x = 1;`,
      "components/a.test.tsx": `import { usePreviewRow } from "./hover-preview";`,
    })).toEqual(["components/a.tsx"]);
    expect(hoverSurfaces({ "components/c.tsx": `import { HoverPreviewProvider, usePreviewRow } from "./hover-preview";` })).toEqual(["components/c.tsx"]);
  });

  it("calls a feeder that reads cards.image_uri with no resolver unresolved", () => {
    expect(usesResolver(`const rows = await db.select({ imageUri: cards.imageUri }).from(cards);`)).toBe(false);
    expect(usesResolver(`const art = await chainArt(userId, null, ids);`)).toBe(true);
  });

  it("does not take a comment or a string that names a resolver for a call to it", () => {
    expect(usesResolver(`// call chainArt(userId, null, ids) here\nconst note = "resolveOwnedPrintings(";\nexport const x = 1;`)).toBe(false);
  });
});

describe("every hover preview shows the printing card details opens", () => {
  const files: Record<string, string> = {};
  for (const path of walk(SRC)) {
    if (/\.tsx?$/.test(path)) files[relative(SRC, path)] = readFileSync(path, "utf8");
  }

  it("names every component that draws a hover preview", () => {
    expect(hoverSurfaces(files)).toEqual(Object.keys(FEEDERS).sort());
  });

  // The Top-off candidates arrive from the cached synergy read with the catalog's printing; the page must
  // APPLY the chain's map to them, not only read it (a read whose result is never used passes the check below).
  // The candidates are assembled by `assembleTopOffCandidates` (landing demo 6b-2A), which applies the chain.
  it("the deck page applies the chain's art to the Top-off candidates it hands the list", () => {
    expect(callsAnyOf(files["app/decks/[id]/page.tsx"], new Set(["assembleTopOffCandidates"]))).toBe(true);
    expect(files["lib/decks/assemble-cards.ts"], "lib/decks/assemble-cards.ts is not loaded").toBeDefined();
    expect(callsAnyOf(files["lib/decks/assemble-cards.ts"], new Set(["withChainArt"]))).toBe(true);
  });

  for (const [component, feeder] of Object.entries(FEEDERS)) {
    if (feeder === "") continue;
    it(`${component} is fed by ${feeder}, which applies the chain`, () => {
      expect(files[feeder], `${feeder} does not exist`).toBeDefined();
      expect(usesResolver(files[feeder])).toBe(true);
    });
  }
});

// ---- Every card ROW has BOTH a hover preview and a press that opens card details (Hugh, 2026-10-12) ----

const PRESS_BINDINGS = ["CardDetailTrigger", "CardDetailFlowTrigger", "useCardDetail", "useCardDetailActions", "useCardDetailIfAny", "useCardDetailActionsIfAny", "FullCardTrigger"];

const importsBinding = (src: string, name: string) =>
  new RegExp(`import\\s*(?:type\\s*)?\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from`).test(src);

/** Opens card details: imports the trigger or the hook as a binding (a comment naming one is not a press). */
export function hasPress(src: string): boolean {
  return PRESS_BINDINGS.some((name) => importsBinding(src, name));
}

/**
 * Draws a preview: imports `usePreviewRow` (a row that previews as a whole), or every `CardDetailTrigger` in the file
 * hands `preview` (a name or a plate that is the row), or the file draws its names as `PreviewButton`s (Find a deck's
 * inline card names). One trigger without `preview` leaves the file short whatever else it imports, so a file cannot
 * hide an unpreviewed name behind one that has it, or behind a `PreviewButton` beside it.
 */
export function hasHover(src: string): boolean {
  if (importsBinding(src, "usePreviewRow")) return true;
  const file = ts.createSourceFile("row.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let triggers = 0;
  let withPreview = 0;
  const visit = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(file) === "CardDetailTrigger") {
      triggers += 1;
      if (node.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText(file) === "preview")) withPreview += 1;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (triggers > 0 && withPreview < triggers) return false;
  return importsBinding(src, "PreviewButton") || (triggers > 0 && withPreview === triggers);
}

/** Rows with one half and not the other, excluding the named exceptions. */
export function rowGaps(files: Record<string, string>, exceptions: ReadonlySet<string>) {
  const gaps: { path: string; missing: "hover" | "press" }[] = [];
  for (const [path, src] of Object.entries(files)) {
    if (/\.test\.tsx?$/.test(path) || !path.endsWith(".tsx") || DEFINES_PRESS.has(path) || exceptions.has(path)) continue;
    const press = hasPress(src);
    const hover = hasHover(src);
    if (press && !hover) gaps.push({ path, missing: "hover" });
    if (hover && !press) gaps.push({ path, missing: "press" });
  }
  return gaps.sort((a, b) => a.path.localeCompare(b.path));
}

/** The modules that DEFINE the press and the preview. */
const DEFINES_PRESS = new Set([
  "components/cards/card-detail-context.tsx",
  "components/commanders/full-card-trigger.tsx",
  "components/decks/hover-preview.tsx",
  "components/ui/preview-button.tsx",
]);

/**
 * Rows whose two halves live in two files: the OWNER opens card details (`useCardDetail`) and mounts the
 * `HoverPreviewProvider`; each CHILD is the row or tile and draws the preview with `PreviewButton`, taking its press
 * from the owner as `onOpen`. Each half is checked where it lives, so neither file passes on the other's word.
 */
const COMPOSED_ROWS: Record<string, string[]> = {
  "components/collection/browser.tsx": ["components/collection/rows-view.tsx"],
  // The stand-ins sheet opens the stacked card and mounts the provider; its picks and rows draw the preview.
  "components/decks/stand-ins-sheet.tsx": ["components/decks/stand-in-rows.tsx"],
  // The spares-only modal's Replacing line is the stand-ins modal's own `ReplacingLine`, which previews the card.
  "components/social/spare-markers.tsx": ["components/decks/stand-in-rows.tsx"],
  // The You have it sheet's Replacing-style head line is the same `ReplacingLine`, under the sheet's own provider.
  "components/social/friend-wishlist-have.tsx": ["components/decks/stand-in-rows.tsx"],
};

/**
 * TILE views: a card drawn as its art at about the size of the hover preview, so the preview shows the reader what is
 * already in front of them (Hugh, 2026-10-12). They keep the press that opens card details and draw NO hover. A tile
 * that regains one fails below, and so does a row that is listed here and no longer a tile.
 */
const TILE_VIEWS = [
  "components/decks/deck-card-tile.tsx",
  "components/decks/suggestion-tile.tsx",
  "components/decks/read-only-card-tile.tsx",
  // A token in the deck's Card view: its art opens card details and it draws no hover, as every tile here.
  "components/decks/token-tile.tsx",
  // The wishlist's grid (Social R2): the collection's own tile, whose art opens card details.
  "components/wishlist/wishlist-view.tsx",
  // A friend's wishlist and spares on their page: view only, each card's art opens card details.
  "components/social/friend-wishlist.tsx",
  "components/social/friend-spares-tab.tsx",
  "components/collection/grid-view.tsx",
  "components/sets/set-cell.tsx",
  // The grid that owns the cells: it opens card details for them and mounts no provider.
  "components/sets/set-grid-view.tsx",
  // The release page owns its showcase SetCells the same way: it opens card details for them and draws no hover.
  "components/release/release-page.tsx",
  // Sample hand's dealt cards and draws: each is the whole card at hand size, and its press opens card details.
  "components/decks/sample-hand.tsx",
  // A role's cards on a guided build's Ready sheet: a grid of whole cards, three or four across.
  "components/decks/guided/guided-role-tile.tsx",
];

const HOVER_BINDINGS = ["usePreviewRow", "PreviewButton", "HoverPreviewProvider"];

/** The `*Tile` components in a file that draw a hover preview: a `preview` flag on a trigger, or a preview binding. */
export function tileComponentsThatPreview(src: string): string[] {
  const file = ts.createSourceFile("tile.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const draws = (body: ts.Node): boolean => {
    let hit = false;
    const visit = (node: ts.Node) => {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))
        && (HOVER_BINDINGS.includes(node.tagName.getText(file))
          || node.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText(file) === "preview"))) hit = true;
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && HOVER_BINDINGS.includes(node.expression.text)) hit = true;
      ts.forEachChild(node, visit);
    };
    visit(body);
    return hit;
  };
  const visitTop = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name && /Tile$/.test(node.name.text) && node.body && draws(node.body)) found.push(node.name.text);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && /Tile$/.test(node.name.text) && node.initializer
      && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)) && draws(node.initializer.body)) found.push(node.name.text);
    ts.forEachChild(node, visitTop);
  };
  visitTop(file);
  return found;
}

/** Tags that are a row's own shell: a hover handler spread on one of them previews for the WHOLE row. */
const ROW_SHELL_TAGS = new Set(["li", "article", "div", "tr", "section", "ul", "p"]);

/**
 * The elements that carry a `usePreviewRow` result as their own handlers while being a row's shell: `const h =
 * usePreviewRow(...)` then `<li {...h}>`. Such a row previews wherever the pointer is on it, which covers any prose in
 * it (the reason under a proposed cut). A handler on a name, a thumbnail or a button is not found here.
 *
 * A row drawn by another file takes its handlers as a `rowHandlers` prop (the Top off row, split 5g), so the same result
 * spread into that prop's object (`rowHandlers={{ ...open, ...h }}`) is a whole-row preview too, named by the component it
 * is handed to.
 */
export function wholeRowHover(src: string): string[] {
  const file = ts.createSourceFile("row.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const handlers = new Set<string>();
  const collect = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isCallExpression(node.initializer)
      && ts.isIdentifier(node.initializer.expression) && node.initializer.expression.text === "usePreviewRow") handlers.add(node.name.text);
    ts.forEachChild(node, collect);
  };
  collect(file);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(file);
      for (const a of node.attributes.properties) {
        // The handlers' result spread on a row shell directly.
        if (ROW_SHELL_TAGS.has(tag) && ts.isJsxSpreadAttribute(a) && ts.isIdentifier(a.expression) && handlers.has(a.expression.text)) found.push(tag);
        // Or handed to the component that draws the row, in a `rowHandlers` object (any component, not a shell tag).
        if (ts.isJsxAttribute(a) && a.name.getText(file) === "rowHandlers" && a.initializer && ts.isJsxExpression(a.initializer)
          && a.initializer.expression && ts.isObjectLiteralExpression(a.initializer.expression)
          && a.initializer.expression.properties.some((p) => ts.isSpreadAssignment(p) && ts.isIdentifier(p.expression) && handlers.has(p.expression.text))) found.push(tag);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/**
 * Plain rows that preview as a whole row: a line of data with no prose to cover (a decklist row, a diff row, a stand-in
 * row, a ledger line). A row that carries descriptive text previews on its name and thumbnail ONLY, and is not listed
 * here; when unsure it is not listed (Hugh, 2026-10-12). Adding a file is a decision that shows up in a diff.
 */
const WHOLE_ROW_OK: Record<string, string> = {
  "components/decks/decklist-row.tsx": "the decklist row: name, cost and marks on one line",
  // The top-off row's shell is drawn by `top-off-rows.tsx` from a `rowHandlers` prop; `top-off-list.tsx` builds them (the open press
  // and `usePreviewRow`, merged) and hands them down, which `wholeRowHover` reads as the spread on the shell.
  "components/decks/top-off-list.tsx": "a Consider row: type, cost, availability and synergy figures, no paragraph",
  "components/decks/update-diff-row.tsx": "a draft diff row: name, tag and figures on one or two lines",
  "components/decks/version-diff.tsx": "a version diff row: one line, name and cost",
  "components/decks/benchmark-ledger.tsx": "a ledger line: name, one truncated clause and a figure; the row is the one button",
  "components/decks/stand-in-rows.tsx": "a one-line stand-in and a spares sheet's replacing line: name, price and availability; a pick, which prints its rules text, previews from its picture and name only",
  "components/decks/token-makers.tsx": "a maker line: a name and nothing else",
  "components/social/trade-confirm.tsx": "a card on Update your collection: its picture, name and printing, no paragraph",
  "components/public/deck-list.tsx": "the public deck's row: the decklist row's line (name, cost, ×N), read-only",
};

/**
 * Triggers that are a card's HEADER or a door, not a row in a list: the commander's own title, the doors that
 * open a swap or a printing sheet, the pull sheet's head. A press and no preview is what they are.
 */
const NOT_A_ROW = new Set<string>([
  // Opens a notification's card on landing and draws nothing: no row, so nothing to hover.
  "components/push/push-landing.tsx",
  "components/commanders/detail.tsx",
  // Its cards do open: the press is `onOpenCard`, handed down from card details, which this row is drawn in. Held below.
  "components/cards/read-row.tsx",
  "components/cards/change-copy-door.tsx",
  "components/decks/change-commander-door.tsx",
  // Registers a box inside card details; it closes the card and opens the sheet, and draws no card row.
  "components/decks/commander-box.tsx",
  "components/decks/got-it-door.tsx",
  "components/decks/pull-control.tsx",
  "components/decks/spine-desktop.tsx",
  "components/decks/spine-mobile.tsx",
  "components/decks/stand-in-door.tsx",
  // Request history rows press into card details and draw no hover, as Your requests does not: their picture is the catalog's
  // image, and a preview of it would show a printing other than the one details opens (#2984).
  "components/social/request-history.tsx",
  // A file with a row or a name that previews AND a tile that does not: the tile half is held by the `*Tile` guard below.
  "components/decks/precons/announced-parts.tsx",
  "components/decks/receipt-modal.tsx",
  // Card search's results: each row already draws the card's art, and a press hands over to card details through
  // the history (`afterDialogsReleased`); there is no pointer to rest on the phone, and the desktop field's rows are PR D's.
  "components/card-search/search-layer.tsx",
  // Quick-add's results (Small items 2 item 6b): a search popup like card search's, whose rows already draw the card's
  // thumbnail; the name cell opens card details and the board draws no hover preview over the field.
  "components/decks/quick-add-bar.tsx",
  // The public deck list (public deck link L8): a signed-out page has no card details, so a row's press is a link to the
  // card's public page, not a card-details press. It still previews on hover, as the decklist row does.
  "components/public/deck-list.tsx",
  // The other way round: a small or cropped picture that previews and opens nothing. In a request's or a trade's row the
  // row's own press answers it; in Which printing? a press picks the printing; Update your collection only lists what changes.
  "components/social/trade-confirm.tsx",
  "components/social/trade-printing.tsx",
  "components/social/trade-rows.tsx",
  "components/social/waiting-on-you.tsx",
  "components/social/your-requests.tsx",
]);

describe("the row guard's own failure paths", () => {
  it("calls a component with a press and no preview a gap, and one with both clean", () => {
    const press = `import { CardDetailTrigger } from "../cards/card-detail-provider";\nexport const A = () => <CardDetailTrigger oracleId="x" name="X">X</CardDetailTrigger>;`;
    const both = `import { CardDetailTrigger } from "../cards/card-detail-provider";\nexport const A = () => <CardDetailTrigger oracleId="x" name="X" preview>X</CardDetailTrigger>;`;
    const hoverOnly = `import { usePreviewRow } from "./hover-preview";\nexport const A = () => null;`;
    expect(rowGaps({ "components/a.tsx": press }, new Set())).toEqual([{ path: "components/a.tsx", missing: "hover" }]);
    expect(rowGaps({ "components/a.tsx": both }, new Set())).toEqual([]);
    expect(rowGaps({ "components/a.tsx": hoverOnly }, new Set())).toEqual([{ path: "components/a.tsx", missing: "press" }]);
  });

  it("calls a file short when one trigger has `preview` and another does not", () => {
    const mixed = `import { CardDetailTrigger } from "../cards/card-detail-provider";\nexport const A = () => <p><CardDetailTrigger oracleId="a" name="A" preview>A</CardDetailTrigger><CardDetailTrigger oracleId="b" name="B">B</CardDetailTrigger></p>;`;
    expect(rowGaps({ "components/a.tsx": mixed }, new Set())).toEqual([{ path: "components/a.tsx", missing: "hover" }]);
  });

  it("finds a handler spread on a row's own shell and not one on a name, a thumbnail or a button", () => {
    const shell = `import { usePreviewRow } from "./hover-preview";\nexport function R({ c }) { const h = usePreviewRow(c.imageUri); return <article {...h}><button>{c.name}</button></article>; }`;
    const name = `import { usePreviewRow } from "./hover-preview";\nexport function R({ c }) { const h = usePreviewRow(c.imageUri); return <article><span {...h}><button>{c.name}</button></span><button {...h}>x</button></article>; }`;
    expect(wholeRowHover(shell)).toEqual(["article"]);
    expect(wholeRowHover(name)).toEqual([]);
    // Spread of something that is not a usePreviewRow result, and a result spread nowhere.
    expect(wholeRowHover(`export function R({ p }) { return <li {...p} />; }`)).toEqual([]);
    expect(wholeRowHover(`export function R({ c }) { const h = usePreviewRow(c.imageUri); return <li />; }`)).toEqual([]);
    // The same result handed to a row drawn elsewhere as its `rowHandlers` is a whole-row preview, and an unrelated object is not.
    expect(wholeRowHover(`export function R({ c }) { const h = usePreviewRow(c.imageUri); return <RowView rowHandlers={{ ...open, ...h }} />; }`)).toEqual(["RowView"]);
    expect(wholeRowHover(`export function R({ c }) { const h = usePreviewRow(c.imageUri); return <RowView rowHandlers={{ ...open }} />; }`)).toEqual([]);
    expect(wholeRowHover(`export function R({ c }) { const h = usePreviewRow(c.imageUri); return <RowView other={{ ...h }} />; }`)).toEqual([]);
  });

  it("finds a tile that previews through only one of its triggers, which `hasHover` would miss", () => {
    const one = `import { CardDetailTrigger } from "../cards/card-detail-provider";\nexport const A = () => <p><CardDetailTrigger oracleId="a" name="A" preview>A</CardDetailTrigger><CardDetailTrigger oracleId="b" name="B">B</CardDetailTrigger></p>;`;
    expect(hasHover(one)).toBe(false);
    expect(passesPreview(one)).toBe(true);
  });

  it("takes a `PreviewButton` import for the hover half, so a name drawn as one is not a gap", () => {
    const named = `import { useCardDetailIfAny } from "./card-detail-provider";\nimport { PreviewButton } from "../ui/preview-button";\nexport const A = () => <PreviewButton imageUri="u" type="button">X</PreviewButton>;`;
    expect(hasHover(named)).toBe(true);
    expect(rowGaps({ "components/a.tsx": named }, new Set())).toEqual([]);
    // ...but not when a plain trigger beside it has no `preview`: that name still has no hover.
    const mixed = `import { CardDetailTrigger } from "../cards/card-detail-provider";\nimport { PreviewButton } from "../ui/preview-button";\nexport const A = () => <p><PreviewButton imageUri="u" type="button">X</PreviewButton><CardDetailTrigger oracleId="b" name="B">B</CardDetailTrigger></p>;`;
    expect(hasHover(mixed)).toBe(false);
    expect(rowGaps({ "components/a.tsx": mixed }, new Set())).toEqual([{ path: "components/a.tsx", missing: "hover" }]);
  });

  it("does not take a comment, a string or a different element's `preview` for a half", () => {
    const comment = `// uses CardDetailTrigger and usePreviewRow\nexport const A = () => <Other preview />;`;
    expect(hasPress(comment)).toBe(false);
    expect(hasHover(comment)).toBe(false);
  });
});

describe("every card row has a hover preview and a press that opens card details", () => {
  const files: Record<string, string> = {};
  for (const path of walk(SRC)) {
    if (/\.tsx$/.test(path)) files[relative(SRC, path)] = readFileSync(path, "utf8");
  }

  it("has no row with one half and not the other, beyond the headers and doors", () => {
    const composed = new Set(Object.entries(COMPOSED_ROWS).flatMap(([owner, children]) => [owner, ...children]));
    expect(rowGaps(files, new Set([...NOT_A_ROW, ...composed, ...TILE_VIEWS]))).toEqual([]);
  });

  it("tile views draw no hover preview, only the press (a tile already shows the art at preview size)", () => {
    for (const tile of TILE_VIEWS) {
      expect(files[tile], `${tile} does not exist`).toBeDefined();
      const bound = HOVER_BINDINGS.filter((name) => importsBinding(files[tile], name));
      expect(bound, `${tile} draws a hover preview`).toEqual([]);
      // ANY trigger opting in is a hover: `hasHover` wants every one to, which is the row guard's rule, not a tile's.
      expect(passesPreview(files[tile]), `${tile} passes \`preview\` to a trigger`).toBe(false);
    }
  });

  it("no component named *Tile draws a hover preview, wherever it lives (Hugh, 2026-10-16 UTC)", () => {
    // `TILE_VIEWS` names whole files; this is the other half: a tile that shares a file with a row (the Announced group's
    // revealed commander) is found by its COMPONENT's name, over every component in the tree.
    const offenders = Object.entries(files)
      .filter(([path]) => !/\.test\.tsx$/.test(path))
      .flatMap(([path, src]) => tileComponentsThatPreview(src).map((name) => `${path}: ${name}`));
    expect(offenders).toEqual([]);
  });

  it("finds a tile that previews, through either the trigger's flag or a preview binding, and leaves a row beside it alone", () => {
    const src = `
      export function RevealedTile() { return <CardDetailTrigger oracleId="a" preview>x</CardDetailTrigger>; }
      export function OtherTile() { const h = usePreviewRow(1); return <li {...h} />; }
      export const ArrowTile = () => <PreviewButton onOpen={() => {}} />;
      export function QuietTile() { return <CardDetailTrigger oracleId="a">x</CardDetailTrigger>; }
      export function RevealedCard() { return <CardDetailTrigger oracleId="a" preview>x</CardDetailTrigger>; }
    `;
    expect(tileComponentsThatPreview(src).sort()).toEqual(["ArrowTile", "OtherTile", "RevealedTile"]);
  });

  it("previews a whole row only for the plain rows named for it, so a row with prose previews on its name and thumbnail", () => {
    const whole = Object.entries(files)
      .filter(([path, src]) => !/\.test\.tsx$/.test(path) && wholeRowHover(src).length > 0)
      .map(([path]) => path)
      .sort();
    expect(whole.filter((path) => !(path in WHOLE_ROW_OK))).toEqual([]);
    expect(Object.keys(WHOLE_ROW_OK).filter((path) => !whole.includes(path))).toEqual([]);
  });

  it("composed rows: the owner mounts the provider and opens details, each child draws the preview", () => {
    for (const [owner, children] of Object.entries(COMPOSED_ROWS)) {
      expect(importsBinding(files[owner], "HoverPreviewProvider"), `${owner} mounts no provider`).toBe(true);
      expect(hasPress(files[owner]), `${owner} opens no card details`).toBe(true);
      for (const child of children) {
        // A child previews through `PreviewButton` or a row shell of its own (`usePreviewRow`).
        expect(importsBinding(files[child], "PreviewButton") || importsBinding(files[child], "usePreviewRow"), `${child} draws no preview`).toBe(true);
      }
    }
  });

  it("names only triggers that still are a header or a door", () => {
    const stale = [...NOT_A_ROW].filter((path) => !(path in files && rowGaps({ [path]: files[path] }, new Set()).length > 0));
    expect(stale).toEqual([]);
  });
});

// ---- ONE opening printing for a card the reader does not own (PR D, Hugh 2026-10-12) ----
//
// Card details opens an unowned card on the printing `openingScryfallId` picks (the oracle's own when the shop
// carries it, else the cheapest live one). A preview that drew `cards.image_uri` showed another printing for the
// cards it matters for. The rule lives in `lib/cards/opening-printing.ts` alone: card details and `chainArt`'s
// fallback apply it, and a surface that previews a card goes through `chainArt`. A module that reads the
// primitives itself is a surface resolving its own printing, so it must be named here, which is a decision that
// shows up in a diff rather than a habit.

const OPENING_MODULE = "opening-printing";

/** The modules that may import the primitives, each with why. */
const OPENING_USERS: Record<string, string> = {
  "lib/cards/chain-art.ts": "the fallback every `chainArt` caller gets",
  "lib/collection/card-detail.ts": "the press itself: the printing the modal opens on",
  "lib/intake/rows.ts": "Help me choose's commander rows read the whole opening art beside the owned printing",
  "app/commanders/[slug]/page.tsx": "the synergy panel's unowned cards, beside its owned-printing read",
  "lib/commander-strategies/deck.ts": "Refine strategy's unowned cards, beside its owned-printing read, as on the commander's page",
  "lib/decks/deck-opponents-read.ts": "the Games tab thumbnails of the commanders a game was played against, on the printing card details opens",
  "lib/decks/opponent-commanders.ts": "the game log's anyone-seat search draws each unowned commander on the printing card details opens",
  "lib/decks/proxy-list.ts": "a proxy row names the set and rarity of the printing it draws, so it takes the whole printing",
};

/**
 * Source files (ts and tsx) that import the module in ANY value form: named, namespace or default import, a
 * re-export, a dynamic `import()` or a `require`. Not the primitives by name, so `import * as opening` or a lazy
 * `await import(...)` cannot reach them unlisted. Tests and the module itself aside.
 */
export function openingImporters(files: Record<string, string>): string[] {
  const reaches = new RegExp(`(?:\\bfrom\\s*|\\bimport\\s*\\(\\s*|\\brequire\\s*\\(\\s*|^\\s*import\\s+)["'][^"']*${OPENING_MODULE}["']`, "m");
  return Object.entries(files)
    .filter(([path]) => !/\.test\.tsx?$/.test(path) && path !== "lib/cards/opening-printing.ts")
    .filter(([, src]) => reaches.test(src))
    .map(([path]) => path)
    .sort();
}

describe("the opening-printing guard's own failure paths", () => {
  it("finds a module reaching the primitives by any import form, and ignores a test, a comment and a sibling module", () => {
    expect(openingImporters({
      "lib/a.ts": `import { loadOpeningArt } from "../cards/opening-printing";`,
      "lib/b.ts": `import { openingScryfallId, liveCents } from "./opening-printing";`,
      "lib/ns.ts": `import * as opening from "../cards/opening-printing";`,
      "lib/dyn.ts": `export const f = async () => (await import("../cards/opening-printing")).loadOpeningArt([]);`,
      "lib/req.ts": `const o = require("../cards/opening-printing");`,
      "lib/bare.ts": `import "../cards/opening-printing";`,
      "lib/reexp.ts": `export { loadOpeningArt } from "../cards/opening-printing";`,
      "lib/multi.ts": `import {\n  loadOpeningArt,\n} from "../cards/opening-printing";`,
      "lib/c.test.ts": `import { loadOpeningArt } from "../cards/opening-printing";`,
      "lib/d.ts": `// loadOpeningArt from opening-printing\nexport const x = 1;`,
      "lib/e.ts": `import { somethingElse } from "../cards/opening-printing-other";`,
    })).toEqual(["lib/a.ts", "lib/b.ts", "lib/bare.ts", "lib/dyn.ts", "lib/multi.ts", "lib/ns.ts", "lib/reexp.ts", "lib/req.ts"]);
  });
});

describe("one opening printing", () => {
  const sources: Record<string, string> = {};
  for (const path of walk(SRC)) {
    if (/\.tsx?$/.test(path)) sources[relative(SRC, path)] = readFileSync(path, "utf8");
  }

  it("is read only by the modules named for it, so a surface cannot resolve its own", () => {
    expect(openingImporters(sources).filter((path) => !(path in OPENING_USERS))).toEqual([]);
  });

  it("names only modules that still import it", () => {
    const importers = new Set(openingImporters(sources));
    expect(Object.keys(OPENING_USERS).filter((path) => !importers.has(path))).toEqual([]);
  });
});

// ---- Find a deck: every card named inline previews and opens (Hugh, 2026-10-12) ----
//
// The read's marks take their press from the view (`onOpenCard`), not from `CardDetailTrigger`, so the row guard
// above cannot see them. This holds them directly: every `Mark` hands an `imageUri`, the mark IS a `PreviewButton`,
// and the view mounts the provider both it and the free list's reason line draw from.
/** Named exceptions: a card whose name opens it but never previews it, and why. */
const INLINE_NO_HOVER: Record<string, string> = {
  readCard: "the card the read is for: its image is already on screen, in the view's head and the details under it",
};

/** Every JSX element of `tag` in the file, and whether it passes `attr`. */
function elementsOf(src: string, tag: string, attr: string): boolean[] {
  const file = ts.createSourceFile("row.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: boolean[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(file) === tag) {
      out.push(node.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText(file) === attr));
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

describe("Find a deck's inline card names", () => {
  it("calls a Mark with no imageUri a gap", () => {
    expect(elementsOf(`const A = () => <p><Mark id="a" name="A" imageUri={null} /><Mark id="b" name="B" /></p>;`, "Mark", "imageUri")).toEqual([true, false]);
  });

  const row = readFileSync(join(SRC, "components/cards/read-row.tsx"), "utf8");
  const view = readFileSync(join(SRC, "components/cards/fits-view-drawing.tsx"), "utf8");

  it("hands every Mark its art, and draws the mark as a PreviewButton", () => {
    const marks = elementsOf(row, "Mark", "imageUri");
    expect(marks.length).toBeGreaterThanOrEqual(3);
    expect(marks.every(Boolean)).toBe(true);
    expect(elementsOf(row, "PreviewButton", "imageUri")).toContain(true);
    expect(elementsOf(row, "Mark", "onOpenCard").every(Boolean)).toBe(true);
    expect(elementsOf(view, "ReadRow", "onOpenCard")).toEqual([true]);
  });

  it("previews under the view's own provider", () => {
    expect(importsBinding(view, "HoverPreviewProvider")).toBe(true);
    expect(elementsOf(view, "HoverPreviewProvider", "waitForMove")).toEqual([true]);
  });

  it("withholds the preview only for the exceptions named here", () => {
    for (const name of Object.keys(INLINE_NO_HOVER)) expect(row).toMatch(new RegExp(`id === ${name} \\? null`));
    // No other id is turned away: the one place art is withheld names only the listed exceptions.
    expect([...row.matchAll(/id === (\w+) \? null/g)].map((m) => m[1]).sort()).toEqual(Object.keys(INLINE_NO_HOVER).sort());
  });
});

/**
 * A preview is drawn only under a `HoverPreviewProvider`: with none above it, `preview` and `usePreviewRow` do nothing and
 * say nothing. These surfaces shipped that way (Hugh, 2026-12-31), so the file that mounts the provider for each is named
 * here: the one that draws the surface on that screen.
 */
const MOUNTED_BY: Record<string, { draws: string; surface: string }> = {
  "components/social/trade-sheet.tsx": { draws: "TradeBox", surface: "a trade's cards and the picker's" },
  "components/social/trade-confirm.tsx": { draws: "Group", surface: "Update your collection's cards" },
  "components/social/trade-rows.tsx": { draws: "TradePicture", surface: "the small pictures in a trade's row" },
  "components/social/waiting-on-you.tsx": { draws: "TradeRow", surface: "the small pictures in a request's row" },
  "components/social/your-requests.tsx": { draws: "RequestPicture", surface: "the small pictures in your own requests" },
  "components/commanders/strategy-ideas.tsx": { draws: "Groups", surface: "the commander page's strategies" },
  "components/decks/guided/guided-sheet.tsx": { draws: "IdeaCard", surface: "the strategies a build starts from" },
  "components/decks/guided/guided-result-view.tsx": { draws: "GamePlan", surface: "a finished build's How it plays" },
  "components/decks/precons/upgrade/result-view.tsx": { draws: "Swap", surface: "Upgrade this precon's swaps" },
  "components/decks/update-entry.tsx": { draws: "UpdateDiff", surface: "a deck import's changes" },
  "components/new-cards/new-cards-view.tsx": { draws: "DeckGroup", surface: "the new cards under each deck" },
  "components/decks/token-deck-box.tsx": { draws: "TokenMakers", surface: "a token's In this deck" },
};

/** True when some element named `tag` sits inside a `HoverPreviewProvider` element in this file. */
export function drawnUnderProvider(src: string, tag: string): boolean {
  const file = ts.createSourceFile("mount.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found = false;
  const visit = (node: ts.Node, under: boolean) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && under && node.tagName.getText(file) === tag) found = true;
    const inside = under || (ts.isJsxElement(node) && node.openingElement.tagName.getText(file) === "HoverPreviewProvider");
    ts.forEachChild(node, (child) => visit(child, inside));
  };
  visit(file, false);
  return found;
}

describe("a hover preview has a provider to draw in", () => {
  it("tells an element inside a provider from one beside it", () => {
    expect(drawnUnderProvider("const A = () => <HoverPreviewProvider><ul><Row /></ul></HoverPreviewProvider>;", "Row")).toBe(true);
    expect(drawnUnderProvider("const A = () => <><HoverPreviewProvider><p /></HoverPreviewProvider><Row /></>;", "Row")).toBe(false);
  });

  for (const [path, { draws, surface }] of Object.entries(MOUNTED_BY)) {
    it(`mounts one over ${surface}`, () => {
      expect(drawnUnderProvider(readFileSync(join(SRC, path), "utf8"), draws)).toBe(true);
    });
  }
});
