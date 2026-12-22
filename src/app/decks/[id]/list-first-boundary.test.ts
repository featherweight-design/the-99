// The page end of "show the card list first" (Hugh, 2026-12-21): a plain open sends the list and streams the rest, the
// rest's slow reads start only once the list's prices and labels have landed, and every other open waits for everything. The page loads
// too much to render in a unit test, so this reads its source, as `landing-boundary.test.ts` does. What the client draws
// meanwhile is `deck-stage.test.tsx`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const text = readFileSync(join(process.cwd(), "src/app/decks/[id]/page.tsx"), "utf8");
/** The statement a `const` starts, up to the next top-level `const` of the body. */
const statement = (name: string) => {
  const at = text.indexOf(`const ${name} = `);
  expect(at, name).toBeGreaterThan(-1);
  return text.slice(at, text.indexOf("\n  const ", at + 1));
};

describe("the deck page sends its card list first", () => {
  it("streams only a bare address that is no Server Action's refresh, for a deck with cards", () => {
    expect(statement("plain")).toMatch(/Object\.keys\(query\)\.length === 0\s+&& !isServerActionRequest\(/);
    expect(text).toContain("const streams = plain && detail.cards.length > 0;");
    expect(text).toContain("const whole = streams ? null : await restRead;");
    expect(text).toContain("rest={whole ?? restRead}");
  });

  it("starts the slow reads on the rest's turn", () => {
    for (const read of ["inDeckCombosRead", "nearCombosRead", "suggestionsRead", "recentSetRead", "strategyRead", "printedInSetsRead"]) {
      expect(statement(read), read).toContain("restTurn.then(");
    }
    expect(statement("restRead")).toContain("await restTurn;");
  });

  it("gives them their turn once the list's prices and labels have landed", () => {
    expect(statement("restTurn")).toContain("d.cards.length > 0 ? listFigures : undefined");
    expect(text).toMatch(/await Promise\.all\(\[pricedRead, labelsRead\]\);\n {2}restMayStart\(\);/);
  });

  it("asks for every read the list waits on before that turn, so the rest never queues in front of one", () => {
    const turn = text.indexOf("  restMayStart();\n");
    for (const read of [
      "tokensRead", "maybeRead", "tagsRead", "guidedGateRead", "preconLinkRead", "dismissedRead", "pricePicksRead", "notesRead",
      "statsJobsRead", "statsLandsRead", "statsSourcesRead", "statsAverageRead", "initialNotices", "storedPermits", "shoppingLimitRead",
    ]) {
      const at = text.indexOf(`const ${read} = `);
      expect(at, read).toBeGreaterThan(-1);
      expect(at, read).toBeLessThan(turn);
    }
    expect(text).not.toContain("await readDismissedSuggestions(");
  });

  it("asks for the guided run after the deck's cards, so a run that ends in between is drawn over the cards it wrote", () => {
    expect(text.indexOf("const guidedGateRead = ")).toBeGreaterThan(text.indexOf("const detail = await detailRead;"));
  });

  it("times the list right before the page returns", () => {
    expect(text.slice(text.indexOf("  listReady();\n"))).toMatch(/^ {2}listReady\(\);\n {2}return \(/);
  });

  it("draws the late combo marks on the list, both commanders and the two sheets that share its rows", () => {
    const shell = readFileSync(join(process.cwd(), "src/components/decks/builder-shell.tsx"), "utf8");
    expect(shell).toContain("commander={listCommander}");
    expect(shell).toContain("partner={listPartner}");
    for (const sheet of ["<Decklist", "<PassSheet", "<RoleCardsSheet"]) {
      const at = shell.search(new RegExp(`${sheet}\\s`));
      expect(at, sheet).toBeGreaterThan(-1);
      expect(shell.slice(at, shell.indexOf("/>", at)), sheet).toContain("cards={listCards}");
    }
  });
});
