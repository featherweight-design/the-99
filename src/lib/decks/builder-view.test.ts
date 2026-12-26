import { describe, expect, it } from "vitest";
import { deckViewSearch, initialBuilderView, readBuilderView, readDeckBody, readHubTool, tabQuery } from "./builder-view";

describe("readBuilderView", () => {
  it("takes the tab a URL names", () => {
    expect(readBuilderView("tuning")).toBe("tuning");
    expect(readBuilderView("games")).toBe("games");
    expect(readBuilderView("deck")).toBe("deck");
    // `versions` is a tab like any other and an arrival may name it, so a
    // fallback here would land a hand-written URL meant for the rail on
    // `Your deck` with nothing to say it had missed.
    expect(readBuilderView("versions")).toBe("versions");
  });

  // The parameter is reader-supplied: an absent, repeated or invented value has
  // to land on the deck rather than on a tab that does not exist.
  it("falls back to the deck for anything it does not recognise", () => {
    expect(readBuilderView(undefined)).toBe("deck");
    expect(readBuilderView("shopping")).toBe("deck");
    expect(readBuilderView("")).toBe("deck");
    expect(readBuilderView(["consider", "games"])).toBe("deck");
  });

  // Tool discovery B2: Consider is a Tuning tool, and the retired tab's name opens Tuning with Consider open.
  it("opens Tuning, with Consider asked of its hub, for the retired ?tab=consider", () => {
    expect(readBuilderView("consider")).toBe("tuning");
    expect(readHubTool("consider")).toBe("consider");
    expect([readBuilderView("refine"), readHubTool("refine")]).toEqual(["tuning", "refine"]);
    for (const v of [undefined, "", "tuning", "analysis", ["consider"]]) expect(readHubTool(v)).toBeNull();
  });

  it("writes the address that reopens a tab with its tool: Consider's, and every other tab as itself", () => {
    expect(tabQuery("tuning", "consider")).toBe("consider");
    expect(tabQuery("tuning", "refine")).toBe("refine");
    expect(readBuilderView(tabQuery("tuning", "consider"))).toBe("tuning");
    expect(readHubTool(tabQuery("tuning", "consider"))).toBe("consider");
    expect(tabQuery("tuning")).toBe("tuning");
    expect(tabQuery("analysis", null)).toBe("analysis");
  });
});

describe("initialBuilderView", () => {
  // The row draws no Versions cell on a deck with no version, so opening on that
  // tab would leave every cell unselected above an empty panel.
  it("sends a versions arrival to the deck when there is no version to show", () => {
    expect(initialBuilderView("versions", 0)).toBe("deck");
  });

  it("opens on the rail when the deck has versions", () => {
    expect(initialBuilderView("versions", 1)).toBe("versions");
    expect(initialBuilderView("versions", 12)).toBe("versions");
  });

  // The count decides the versions arm only. A deck with no version still has a
  // decklist, a Tuning tab and a game log.
  it("leaves every other tab alone however many versions there are", () => {
    expect(initialBuilderView("tuning", 0)).toBe("tuning");
    expect(initialBuilderView("games", 0)).toBe("games");
    expect(initialBuilderView("deck", 3)).toBe("deck");
  });
});

describe("readDeckBody (?panel=, About PR 6a)", () => {
  it("takes Shopping, Stats or Notes and nothing else", () => {
    expect(readDeckBody("shopping")).toBe("shopping");
    expect(readDeckBody("stats")).toBe("stats");
    expect(readDeckBody("notes")).toBe("notes");
    for (const v of [undefined, "", "list", "analysis", ["stats", "notes"]]) expect(readDeckBody(v)).toBeNull();
  });
});

describe("deckViewSearch", () => {
  it("names a tab by ?tab=, a body by ?panel=, Your deck by neither, keeping every other parameter", () => {
    expect(deckViewSearch("", "analysis")).toBe("?tab=analysis");
    expect(deckViewSearch("?tab=games&table=t1", "versions")).toBe("?table=t1&tab=versions");
    expect(deckViewSearch("?tab=analysis", "notes")).toBe("?panel=notes");
    expect(deckViewSearch("?panel=stats&tab=games", "your-deck")).toBe("");
    expect(deckViewSearch("?x=1", "shopping")).toBe("?x=1&panel=shopping");
    // Tuning reads as Analysis but is its own tab.
    expect(deckViewSearch("?panel=stats", "analysis", "tuning")).toBe("?tab=tuning");
  });
});

describe("the view a URL can ask for", () => {
  it("parses analysis as a tab name", () => {
    expect(readBuilderView("analysis")).toBe("analysis");
  });

  it("opens on analysis, which always draws", () => {
    expect(initialBuilderView("analysis", 3)).toBe("analysis");
    expect(initialBuilderView("analysis", 0)).toBe("analysis");
  });

  it("still sends versions-on-a-brew to the decklist", () => {
    expect(initialBuilderView("versions", 0)).toBe("deck");
    expect(initialBuilderView("versions", 2)).toBe("versions");
  });
});
