import { describe, expect, it } from "vitest";
import { showcaseCopy, writtenForYouCopy } from "../copy/discovery";
import { refreshCopy } from "../copy/refresh";
import type { ShowcaseGroup } from "../discovery/showcase";
import { daysUntil, expiringAt, lotFacts, stripFacts, tourCreditsFor, welcomeSheet } from "./welcome-sheet";
import { welcomeSheetFor } from "./welcome-read";
import type { WelcomeState } from "./welcome-state";

const rows = writtenForYouCopy.rows;
const NOW = new Date("2026-10-21T12:00:00Z");
const AT = new Date("2026-11-20T12:00:00Z");

/** A showcase with Help me choose's page and the two deck tools on the decks given (null: nothing fits). */
function groups(deck: string | null): ShowcaseGroup[] {
  const card = (id: string, state: ShowcaseGroup["cards"][number]["state"]) =>
    ({ id, copy: {}, credit: null, state, note: null }) as unknown as ShowcaseGroup["cards"][number];
  const deckState = deck ? { kind: "deck" as const, href: `/decks/${deck}?tool=x`, deck: "D", more: 0 } : { kind: "none" as const, line: "x", door: null };
  return [
    { group: "start", cards: [card("help-me-choose", { kind: "page", href: "/decks/new/choose?tool=help-me-choose", label: showcaseCopy.tools["help-me-choose"].name })] },
    { group: "tune", cards: [card("proposed-cuts", deckState), card("suggested-changes", deckState)] },
  ];
}

describe("welcomeSheet", () => {
  it("before a collection: no Try it, the shipped lock line once over every row", () => {
    const s = welcomeSheet({ written: rows, cards: 0, decks: 0, groups: groups("d1") })!;
    expect(s.shape).toBe("locked");
    expect(s.line).toEqual({ kind: "lock", text: refreshCopy.firstRun.step2Locked });
    expect(s.lead).toEqual([]);
    expect(s.rows.map((r) => r.id)).toEqual(rows.map((r) => r.id));
    expect(s.rows.every((r) => r.tryHref === null)).toBe(true);
  });

  it("cards and no deck: Help me choose, Upgrade this precon and the Guided build lead with their Try it, the reason line once over the other four", () => {
    const s = welcomeSheet({ written: rows, cards: 12, decks: 0, groups: groups(null) })!;
    expect(s.shape).toBe("noDeck");
    expect(s.lead.map((r) => [r.id, r.tryHref])).toEqual([
      ["help-me-choose", "/decks/new/choose?tool=help-me-choose"],
      ["upgrade", "/decks/precons"],
      ["guided", "/decks/new"],
    ]);
    expect(s.line).toEqual({ kind: "reason", text: showcaseCopy.needsADeck });
    expect(s.rows.map((r) => r.id)).toEqual(["overview", "suggested", "look-deeper", "find-a-deck-read"]);
    expect(s.rows.every((r) => r.tryHref === null)).toBe(true);
  });

  it("with a deck: About's order, Try it on the tools with a landing the resolver gives", () => {
    const s = welcomeSheet({ written: rows, cards: 12, decks: 2, groups: groups("d1"), firstDeckId: "d1" })!;
    expect(s.shape).toBe("decks");
    expect(s.line).toBeNull();
    expect(s.rows.map((r) => [r.id, r.tryHref])).toEqual([
      ["overview", "/decks/d1?tab=analysis"],
      ["suggested", "/decks/d1?tool=x"],
      ["look-deeper", "/decks/d1?tool=x"],
      ["help-me-choose", "/decks/new/choose?tool=help-me-choose"],
      ["find-a-deck-read", "/collection?avail=free"],
      ["upgrade", "/decks/precons"],
      ["guided", "/decks/new"],
    ]);
  });

  it("the free block: Consider, Mana Balance and Find a deck, with a landing only once a deck exists", () => {
    const withDeck = welcomeSheet({ written: rows, cards: 12, decks: 2, groups: groups("d1"), firstDeckId: "d1" })!;
    expect(withDeck.free.map((r) => [r.id, r.tryHref])).toEqual([
      ["consider", "/decks/d1?tab=consider"],
      ["mana-balance", "/decks/d1?tab=tuning"],
      ["find-a-deck", "/collection?avail=free"],
    ]);
    for (const [cards, decks] of [[0, 0], [12, 0]]) {
      const s = welcomeSheet({ written: rows, cards, decks, groups: groups(null) })!;
      expect(s.free.map((r) => r.id)).toEqual(["consider", "mana-balance", "find-a-deck"]);
      expect(s.free.every((r) => r.tryHref === null)).toBe(true);
    }
  });

  it("with a deck nothing fits, a deck tool's row has no Try it", () => {
    const s = welcomeSheet({ written: rows, cards: 12, decks: 1, groups: groups(null) })!;
    expect(s.rows.find((r) => r.id === "suggested")!.tryHref).toBeNull();
  });

  it("is absent with every row off", () => {
    expect(welcomeSheet({ written: null, cards: 12, decks: 1, groups: groups("d1") })).toBeNull();
    expect(welcomeSheet({ written: [], cards: 12, decks: 1, groups: groups("d1") })).toBeNull();
  });
});

describe("welcomeSheetFor", () => {
  // Every row's switch is retired (always on): the Analysis tab's (the Overview, and Suggested changes and Look deeper with
  // their own), the swap tools' (Find a deck's read) and Help me choose's. A reader with none set draws every row.
  const ON = {} as unknown as NodeJS.ProcessEnv;

  it("draws the rows whose caption lines survive the reader's switches", () => {
    const s = welcomeSheetFor(ON, { cards: 0, decks: [] })!;
    expect(s.rows.map((r) => r.id)).toEqual(["overview", "suggested", "look-deeper", "help-me-choose", "find-a-deck-read"]);
  });

  it("draws Help me choose's row whatever its retired switch says", () => {
    const s = welcomeSheetFor({ ...ON, HELP_ME_CHOOSE_ENABLED: "off" }, { cards: 0, decks: [] })!;
    expect(s.rows.map((r) => r.id)).toContain("help-me-choose");
  });

  it("draws the Overview, Suggested changes and Look deeper whatever their retired switches say", () => {
    const ids = (env: Record<string, string>) => welcomeSheetFor(env as unknown as NodeJS.ProcessEnv, { cards: 0, decks: [] })!.rows.map((r) => r.id);
    const all = ["overview", "suggested", "look-deeper", "help-me-choose", "find-a-deck-read"];
    expect(ids({ TUNING_ENABLED: "off", PROPOSED_CUTS_ENABLED: "off" })).toEqual(all);
    expect(ids({ ANALYSIS_TAB_ENABLED: "off" })).toEqual(all);
  });

  it("follows PRECON_UPGRADE_ENABLED: on, Upgrade this precon and the Guided build are the last rows; off, the five shipped ones", () => {
    const ids = (env: NodeJS.ProcessEnv) => welcomeSheetFor(env, { cards: 0, decks: [] })!.rows.map((r) => r.id);
    expect(ids({ ...ON, PRECON_UPGRADE_ENABLED: "true" })).toEqual(["overview", "suggested", "look-deeper", "help-me-choose", "find-a-deck-read", "upgrade", "guided"]);
    expect(ids(ON)).not.toContain("upgrade");
    expect(ids(ON)).not.toContain("guided");
  });

  it("follows SUGGESTED_CHANGES_V2_ENABLED: on, the Suggested changes row says v2's cost; off, the shipped one", () => {
    const row = (env: NodeJS.ProcessEnv) => welcomeSheetFor(env, { cards: 0, decks: [] })!.rows.find((r) => r.id === "suggested")!;
    const on = row({ ...ON, SUGGESTED_CHANGES_V2_ENABLED: "true" });
    expect(on.short).toBe(writtenForYouCopy.suggestedV2.short);
    expect(on.cost).toBe(writtenForYouCopy.suggestedV2.cost);
    const off = row(ON);
    expect(off.short).toBe(writtenForYouCopy.rows[1].short);
    expect(off.cost).toBe(writtenForYouCopy.rows[1].cost);
    expect(`${off.short} ${off.cost}`).not.toMatch(/\b2\b/);
    // It has no parent left: the Analysis tab's retired name set off keeps v2's row.
    expect(row({ ANALYSIS_TAB_ENABLED: "off", SUGGESTED_CHANGES_V2_ENABLED: "true" } as unknown as NodeJS.ProcessEnv).cost).toBe(writtenForYouCopy.suggestedV2.cost);
  });

  // No row has a live switch (every one retired), so with every live switch off every row is left.
  it("draws every row with every live switch off", () => {
    const s = welcomeSheetFor({} as unknown as NodeJS.ProcessEnv, { cards: 0, decks: [] })!;
    expect(s.shape).toBe("locked");
    expect(s.rows.map((r) => r.id)).toEqual(["overview", "suggested", "look-deeper", "help-me-choose", "find-a-deck-read"]);
  });
});

describe("the lot's facts", () => {
  const lot: WelcomeState = { kind: "partly", lot: "partly", units: 15, left: 9, expiresAt: AT, teaser: true };

  it("draws the strip for a live lot, never for none or dismissed", () => {
    expect(stripFacts(lot, NOW, 1)).toEqual({ lot: "partly", units: 15, left: 9, expiresAtMs: AT.getTime(), days: 30, teaser: true, free: 1 });
    expect(stripFacts({ kind: "none" }, NOW, 1)).toBeNull();
    expect(stripFacts({ ...lot, kind: "dismissed" }, NOW, 1)).toBeNull();
  });

  it("keeps a dismissed lot for the /credits cell's sheet", () => {
    expect(lotFacts({ ...lot, kind: "dismissed" }, NOW, 1)?.left).toBe(9);
    expect(lotFacts({ kind: "none" }, NOW, 1)).toBeNull();
  });

  it("counts whole days up, never under one, and warns inside three", () => {
    expect(daysUntil(new Date(NOW.getTime() + 2.5 * 86_400_000), NOW)).toBe(3);
    expect(daysUntil(new Date(NOW.getTime() + 60_000), NOW)).toBe(1);
    expect(expiringAt(new Date(NOW.getTime() + 3 * 86_400_000), NOW)).toBe(true);
    expect(expiringAt(new Date(NOW.getTime() + 3 * 86_400_000 + 1), NOW)).toBe(false);
    expect(expiringAt(NOW, NOW)).toBe(false);
  });
});

describe("tourCreditsFor", () => {
  it("lists the sheet's rows, lead first, as name, pill and cost; null with no sheet", () => {
    const s = welcomeSheet({ written: rows, cards: 12, decks: 0, groups: groups(null) })!;
    const list = tourCreditsFor(s)!;
    expect(list.map((r) => r.id)).toEqual([...s.lead, ...s.rows].map((r) => r.id));
    expect(list.find((r) => r.id === "upgrade")).toEqual({ id: "upgrade", name: writtenForYouCopy.rows[5].name, short: writtenForYouCopy.rows[5].tour, cost: writtenForYouCopy.rows[5].tourCost });
    expect(Object.keys(list[0]).sort()).toEqual(["cost", "id", "name", "short"]);
    // Each chip is the row's tour form, never the sheet's bare pill (Hugh's walkthrough, 2026-11-29).
    expect(list.map((r) => r.short)).toEqual([...s.lead, ...s.rows].map((r) => writtenForYouCopy.rows.find((w) => w.id === r.id)!.tour));
    // Each chip's screen-reader line is the row's tour cost, in the chip's own unit, never the sheet's `per search` line.
    const written = (id: string) => writtenForYouCopy.rows.find((w) => w.id === id)!;
    expect(list.map((r) => r.cost)).toEqual([...s.lead, ...s.rows].map((r) => written(r.id).tourCost));
    for (const r of list) expect(r.cost).not.toMatch(/per (search|read)|each/);
    // The free block never reaches the tour: it lists only what spends a credit.
    expect(list.some((r) => r.id === "consider" || r.id === "find-a-deck")).toBe(false);
    expect(tourCreditsFor(null)).toBeNull();
  });
});
