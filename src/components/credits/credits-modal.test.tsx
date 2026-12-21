import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { creditsCopy } from "../../lib/copy/credits";
import { showcaseCopy, writtenForYouCopy, welcomeFreeCopy } from "../../lib/copy/discovery";
import { landingCopy } from "../../lib/copy/landing";
import { refreshCopy } from "../../lib/copy/refresh";
import { sheetDay, welcomeCreditsCopy } from "../../lib/copy/welcome-credits";
import type { ShowcaseGroup } from "../../lib/discovery/showcase";
import { welcomeSheet, type WelcomeFacts } from "../../lib/payments/welcome-sheet";
import type { CreditUses } from "./credit-uses-context";
import { CreditsModal } from "./credits-modal";

const AT = new Date("2026-11-20T18:00:00Z");
const facts = (over: Partial<WelcomeFacts> = {}): WelcomeFacts => ({
  lot: "held", units: 15, left: 15, expiresAtMs: AT.getTime(), days: 30, teaser: true, free: 1, ...over,
});
const card = (id: string, state: ShowcaseGroup["cards"][number]["state"]) =>
  ({ id, copy: {}, credit: null, state, note: null }) as unknown as ShowcaseGroup["cards"][number];
const GROUPS: ShowcaseGroup[] = [
  { group: "start", cards: [card("help-me-choose", { kind: "page", href: "/decks/new/choose?tool=help-me-choose", label: "x" })] },
  { group: "tune", cards: [
    card("proposed-cuts", { kind: "deck", href: "/decks/d1?tool=proposed-cuts", deck: "D", more: 0 }),
    card("suggested-changes", { kind: "deck", href: "/decks/d1?tool=suggested-changes", deck: "D", more: 0 }),
  ] },
];
const sheet = (cards: number, decks: number) => welcomeSheet({ written: writtenForYouCopy.rows, cards, decks, groups: GROUPS, firstDeckId: "d1" })!;

function open(cards: number, decks: number, over: Partial<CreditUses> = {}, onCreditsPage = false) {
  const uses: CreditUses = { suggestedTwo: true, upgradeUnits: 2, lot: facts(), standing: null, payments: true, sheet: sheet(cards, decks), ...over };
  render(<main><CreditsModal uses={uses} onClose={() => {}} onCreditsPage={onCreditsPage} /></main>);
  return screen.getByRole("dialog", { name: welcomeCreditsCopy.sheet.title });
}
const tries = (d: HTMLElement) => [...d.querySelectorAll("[data-credits-try]")] as HTMLAnchorElement[];

afterEach(cleanup);

describe("CreditsModal", () => {
  it("orders the status line, the With credits card, Free always, then Get more credits", () => {
    const d = open(12, 2);
    const parts = ["[data-credits-status]", `[data-credits-try="overview"]`, "[data-credits-free]", "[data-credits-more]"].map((q) => d.querySelector(q)!);
    for (let i = 1; i < parts.length; i++) expect(parts[i - 1].compareDocumentPosition(parts[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(d.textContent).toContain(landingCopy.credits.paid.title);
    expect(d.textContent).toContain(landingCopy.credits.free.sub);
  });

  it("the where line is the Try it link, named Try tool, where", () => {
    const d = open(12, 2);
    const link = d.querySelector('[data-credits-try="overview"]') as HTMLAnchorElement;
    const r = writtenForYouCopy.rows[0];
    expect(link.getAttribute("aria-label")).toBe(welcomeCreditsCopy.sheet.tryLink(r.name, r.where));
    expect(link.textContent).toBe(r.where);
    expect(link.getAttribute("href")).toBe("/decks/d1?tab=analysis");
  });

  it("with a deck: links wherever a landing exists, free rows included, and no free pill or cost text on them", () => {
    const d = open(12, 2);
    expect(tries(d).map((a) => a.getAttribute("data-credits-try"))).toEqual([
      "overview", "suggested", "look-deeper", "help-me-choose", "find-a-deck-read", "upgrade", "guided", "consider", "mana-balance", "find-a-deck",
    ]);
    const free = d.querySelector("[data-credits-free]")!;
    expect(free.textContent).not.toMatch(/credit\b/);
    expect(free.textContent).toContain(landingCopy.credits.free.items.join(" · "));
    expect(d.querySelector("[data-credits-line]")).toBeNull();
    for (const row of welcomeFreeCopy.rows) expect(free.textContent).toContain(row.name);
  });

  it("costs read 1 credit, 1–2 credits for Suggested changes, N credits for Upgrade and 3 for the Guided build (guided v2)", () => {
    const d = open(12, 2);
    expect(d.textContent).toContain(landingCopy.credits.suggestedV2);
    expect(d.textContent).toContain(landingCopy.credits.many(2));
    expect(d.textContent).toContain(landingCopy.credits.many(3));
    expect(d.textContent).toContain(landingCopy.credits.paid.chipGuided);
  });

  it("before a collection: the lock line once and no links", () => {
    const d = open(0, 0);
    expect(within(d).getAllByText(refreshCopy.firstRun.step2Locked)).toHaveLength(1);
    expect(tries(d)).toHaveLength(0);
  });

  it("cards and no deck: Help me choose, Upgrade and the Guided build lead as links, the needs-a-deck line once over the rest", () => {
    const d = open(12, 0);
    expect(within(d).getAllByText(showcaseCopy.needsADeck)).toHaveLength(1);
    expect(tries(d).map((a) => a.getAttribute("href"))).toEqual(["/decks/new/choose?tool=help-me-choose", "/decks/precons", "/decks/new"]);
    const line = d.querySelector('[data-credits-line="reason"]')!;
    const guided = d.querySelector('[data-credits-try="guided"]')!;
    expect(guided.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("Get more credits is a foot while payments are on, and absent on /credits or with payments off", () => {
    expect(within(open(12, 2)).getByRole("link", { name: new RegExp(creditsCopy.getMore) }).getAttribute("href")).toBe("/credits");
    cleanup();
    expect(open(12, 2, {}, true).querySelector("[data-credits-more]")).toBeNull();
    cleanup();
    expect(open(12, 2, { payments: false }).querySelector("[data-credits-more]")).toBeNull();
  });

  it("the old teaser (the strip's more link) is not in the modal; the Get more credits foot is", () => {
    const d = open(12, 2);
    expect(d.textContent).not.toContain(welcomeCreditsCopy.strip.more);
    expect(d.querySelector("[data-credits-more]")).not.toBeNull();
  });

  it("status: a live lot says what is left, expiring turns --warning, never --danger", () => {
    const d = open(12, 2, { lot: facts({ lot: "expiring", left: 9, days: 3 }) });
    const status = d.querySelector("[data-credits-status]")!;
    expect(status.textContent).toContain(`9 welcome credits expire in 3 days, on ${sheetDay(AT)}.`);
    expect(status.className).toContain("var(--warning)");
    expect(d.innerHTML).not.toContain("--danger");
  });

  it("status: more than one free credit a day is named, and a partly spent lot says what is left", () => {
    expect(open(12, 2, { lot: facts({ free: 5 }) }).querySelector("[data-credits-status]")!.textContent).toContain("Your 5 free credits each day are spent first.");
    cleanup();
    expect(open(12, 2, { lot: facts({ lot: "partly", left: 9 }) }).querySelector("[data-credits-status]")!.textContent).toContain(`9 of your 15 welcome credits are left, until ${sheetDay(AT)}.`);
  });

  it("status: with no credit left the standing line stands in; with a lot and credits, no other line", () => {
    const d = open(12, 2, { lot: null, standing: { total: 1, nextAtMs: null } });
    expect(d.querySelector("[data-credits-status='spent']")!.textContent).toBe(creditsCopy.standing(0, 1, null));
    cleanup();
    expect(open(12, 2, { lot: null }).querySelector("[data-credits-status]")).toBeNull();
  });
});
