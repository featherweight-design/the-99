// The deck page prices its rows through the deck's printing picks (deck printings PR 3). The rule
// itself is `priceFor`'s and is unit tested beside it; what only this file can say is that the
// page's one price read carries the deck's held picks, and that the rows and both commanders (and
// so the Shopping strip and the Money card, which read the rows) take their figure through
// `priceFor` rather than the oracle-keyed map, which would ignore every pick.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const PAGE = join(process.cwd(), "src/app/decks/[id]/page.tsx");
const src = ts.createSourceFile(PAGE, readFileSync(PAGE, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function calls(name: string): ts.CallExpression[] {
  const out: ts.CallExpression[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.expression.getText(src) === name) out.push(node);
    ts.forEachChild(node, visit);
  };
  visit(src);
  return out;
}

describe("the deck page's prices", () => {
  it("passes this deck's held picks to its one price read", () => {
    const [read, ...more] = calls("loadPrices");
    expect(read).toBeDefined();
    expect(more).toHaveLength(0);
    // Then no extra oracle ids, then the reader's store (store choice), so the picks and the figures come from one store.
    expect(read.arguments).toHaveLength(4);
    expect(read.arguments[1].getText(src)).toBe("await pricePicksRead");
    // The picks are asked for ahead of the price read, once, for this deck alone.
    const picks = calls("readHeldPricePicks");
    expect(picks.map((c) => c.getText(src))).toEqual(["readHeldPricePicks(userId, [id])"]);
    let at: ts.Node = picks[0];
    while (!ts.isVariableDeclaration(at)) at = at.parent;
    expect(at.name.getText(src)).toBe("pricePicksRead");
    expect(read.arguments[3].getText(src)).toBe("await storeRead");
  });

  // The price rule lives in `assembleDeckCards`/`priceRow` (src/lib/decks/assemble-cards.ts) since landing demo 6b-1, so
  // the demo exporter builds the same rows; the page hands it this deck's id and its one price read.
  it("prices each row and both commanders through priceFor, for this deck", () => {
    const [assemble, ...more] = calls("assembleDeckCards");
    expect(assemble).toBeDefined();
    expect(more).toHaveLength(0);
    const arg = assemble.arguments[0].getText(src);
    expect(arg).toContain("deckId: id");
    expect(arg).toContain("priced");
    const file = readFileSync(join(process.cwd(), "src/lib/decks/assemble-cards.ts"), "utf8");
    // The deck rows' rule only: the Top-off candidates in the same file are oracle-priced on purpose (no pick holds them).
    const start = file.indexOf("export function priceRow");
    const lib = file.slice(start, file.indexOf("export function assembleTopOffCandidates"));
    expect(start).toBeGreaterThanOrEqual(0);
    expect(lib).toContain("priceFor(priced, deckId, card.oracleId)");
    expect(lib).not.toContain(".prices.get(");
    for (const use of ["detail.cards.map(withPrice)", "withPrice(detail.commander)", "withPrice(detail.partner)"]) {
      expect(lib).toContain(use);
    }
  });
});
