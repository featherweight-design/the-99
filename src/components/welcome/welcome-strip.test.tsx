import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { creditsCopy } from "../../lib/copy/credits";
import { writtenForYouCopy } from "../../lib/copy/discovery";
import { stripDay, welcomeCreditsCopy } from "../../lib/copy/welcome-credits";
import { welcomeSheet, type WelcomeFacts, type WelcomeSheet } from "../../lib/payments/welcome-sheet";
import { CreditUsesContext, type CreditUses } from "../credits/credit-uses-context";

const dismiss = vi.hoisted(() => vi.fn(async () => ({ dismissed: true })));
vi.mock("../../app/welcome-actions", () => ({ dismissWelcomeStripAction: dismiss }));

const { WelcomeStrip, resetWelcomeStripClosed, stripSpends } = await import("./welcome-strip");

const AT = new Date("2026-11-20T18:00:00Z");
// The date never splits across two lines.
const DAY = stripDay(AT).replaceAll(" ", "\u00a0");
const facts = (over: Partial<WelcomeFacts> = {}): WelcomeFacts => ({
  lot: "held", units: 15, left: 15, expiresAtMs: AT.getTime(), days: 30, teaser: true, free: 1, ...over,
});
const SHEET: WelcomeSheet = welcomeSheet({ written: writtenForYouCopy.rows, cards: 0, decks: 0, groups: [] })!;

// The press reads the modal's data through the shell's loader (D9); the test supplies one.
const loader = vi.hoisted(() => vi.fn());
const withLoader = (ui: React.ReactElement, over: Partial<CreditUses> = {}) => {
  const uses: CreditUses = { suggestedTwo: true, upgradeUnits: null, lot: facts(), standing: null, payments: true, sheet: SHEET, ...over };
  loader.mockImplementation(async () => uses);
  return <CreditUsesContext.Provider value={loader}>{ui}</CreditUsesContext.Provider>;
};

const strip = () => screen.queryByRole("region", { name: welcomeCreditsCopy.region });

beforeEach(() => {
  resetWelcomeStripClosed();
  dismiss.mockClear();
});

describe("WelcomeStrip, by state", () => {
  it("held: the count, the date in the reader's own day, Where they work and no ✕", () => {
    render(<main><WelcomeStrip facts={facts()} sheet={SHEET} place="first-run" /></main>);
    const s = strip()!;
    expect(s.textContent).toContain(`15 welcome credits to use by ${DAY}.`);
    expect(within(s).getByRole("button", { name: welcomeCreditsCopy.strip.where })).toBeTruthy();
    expect(within(s).queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(s.getAttribute("data-welcome-strip")).toBe("held");
    expect(s.className).toContain("var(--accent-dim)");
  });

  it("reward credits: the same lines, no ✕ while any are left, and the weekly credit once they are used", () => {
    const text = (over: Partial<WelcomeFacts>) => {
      const { unmount } = render(<WelcomeStrip facts={facts({ units: 10, weekly: true, ...over })} sheet={SHEET} place="dashboard" />);
      const s = strip()!;
      const seen = [s.textContent, within(s).queryByRole("button", { name: "Dismiss" }) !== null] as const;
      unmount();
      return seen;
    };
    const held = text({ left: 10 });
    expect(held[0]).toContain(`10 welcome credits to use by ${DAY}.`);
    expect(held[1]).toBe(false);
    expect(text({ lot: "partly", left: 6 })[0]).toContain(`6 of 10 welcome credits left, until ${DAY}.`);
    expect(text({ lot: "expiring", left: 4, days: 2 })[0]).toContain("4 welcome credits expire in 2 days.");
    const used = text({ lot: "usedUp", left: 0, teaser: false });
    expect(used[0]).toContain(welcomeCreditsCopy.strip.freeBack(1, true));
    expect(used[1]).toBe(true);
  });

  it("a daily lot closes only once it is used up, as a weekly one does", () => {
    const closes = (over: Partial<WelcomeFacts>) => {
      const { unmount } = render(<WelcomeStrip facts={facts(over)} sheet={SHEET} place="dashboard" />);
      const seen = within(strip()!).queryByRole("button", { name: "Dismiss" }) !== null;
      unmount();
      return seen;
    };
    expect(closes({ lot: "partly", left: 9 })).toBe(false);
    expect(closes({ lot: "expiring", left: 9, days: 3 })).toBe(false);
    expect(closes({ lot: "usedUp", left: 0 })).toBe(true);
  });

  it("partly spent says what is left", () => {
    render(<WelcomeStrip facts={facts({ lot: "partly", left: 9 })} sheet={SHEET} place="dashboard" />);
    expect(strip()!.textContent).toContain(`9 of 15 welcome credits left, until ${DAY}.`);
  });

  it("expiring: border, mark and count in --warning, never --danger", () => {
    render(<WelcomeStrip facts={facts({ lot: "expiring", left: 9, days: 3 })} sheet={SHEET} place="dashboard" />);
    const s = strip()!;
    expect(s.textContent).toContain("9 welcome credits expire in 3 days.");
    expect(s.className).toContain("var(--warning)");
    expect(s.innerHTML).not.toContain("--danger");
    expect(within(s).getByText("9 welcome credits").className).toContain("var(--warning)");
  });

  it("used up, teaser on: says so and links to /credits, with no Where they work", () => {
    render(<WelcomeStrip facts={facts({ lot: "usedUp", left: 0 })} sheet={SHEET} place="dashboard" />);
    const s = strip()!;
    expect(s.textContent).toContain("You’ve used all 15 welcome credits.");
    expect(within(s).getByRole("link", { name: welcomeCreditsCopy.strip.more }).getAttribute("href")).toBe("/credits");
    expect(within(s).queryByRole("button", { name: welcomeCreditsCopy.strip.where })).toBeNull();
    // K8 O3: the used-up mark draws in the muted ink, never translucent.
    expect(s.innerHTML).toContain("border-[color:var(--fg-muted)]");
    expect(s.innerHTML).not.toMatch(/opacity-50|saturate-/);
  });

  it("used up, teaser off: the free credit line and no link", () => {
    render(<WelcomeStrip facts={facts({ lot: "usedUp", left: 0, teaser: false })} sheet={SHEET} place="dashboard" />);
    const s = strip()!;
    expect(s.textContent).toContain(welcomeCreditsCopy.strip.freeBack(1));
    expect(within(s).queryByRole("link")).toBeNull();
  });

  it("used up, teaser off, a larger allowance: names how many come back", () => {
    render(<WelcomeStrip facts={facts({ lot: "usedUp", left: 0, teaser: false, free: 5 })} sheet={SHEET} place="dashboard" />);
    expect(strip()!.textContent).toContain("Your 5 free credits come back each day.");
  });

  it("is absent with no lot, an expired lot or a closed strip (no facts)", () => {
    render(<WelcomeStrip facts={null} sheet={SHEET} place="first-run" />);
    expect(strip()).toBeNull();
  });

  it("with every row off draws no Where they work", () => {
    render(<WelcomeStrip facts={facts()} sheet={null} place="first-run" />);
    expect(within(strip()!).queryByRole("button", { name: welcomeCreditsCopy.strip.where })).toBeNull();
  });
});

describe("WelcomeStrip, presses", () => {
  it("✕ calls the dismissal and hides the strip", async () => {
    render(<WelcomeStrip facts={facts({ lot: "usedUp", left: 0 })} sheet={SHEET} place="first-run" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    });
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(strip()).toBeNull();
  });

  it("a re-mount in the same document stays closed", async () => {
    const first = render(<WelcomeStrip facts={facts({ lot: "usedUp", left: 0 })} sheet={SHEET} place="first-run" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    });
    first.unmount();
    render(<WelcomeStrip facts={facts({ lot: "usedUp", left: 0 })} sheet={SHEET} place="first-run" />);
    expect(strip()).toBeNull();
  });

  it("Where they work opens the one credits modal, with Get more credits at its foot", async () => {
    render(withLoader(<main><WelcomeStrip facts={facts()} sheet={SHEET} place="first-run" /></main>));
    fireEvent.click(screen.getByRole("button", { name: welcomeCreditsCopy.strip.where }));
    const dialog = await screen.findByRole("dialog", { name: welcomeCreditsCopy.sheet.title });
    expect(within(dialog).getByRole("link", { name: new RegExp(creditsCopy.getMore) }).getAttribute("href")).toBe("/credits");
    expect(within(dialog).queryByText(/See packs/)).toBeNull();
    expect(loader).toHaveBeenCalledWith("home_strip");
  });

  it("with payments off the modal has no foot", async () => {
    render(withLoader(<main><WelcomeStrip facts={facts()} sheet={SHEET} place="first-run" /></main>, { payments: false }));
    fireEvent.click(screen.getByRole("button", { name: welcomeCreditsCopy.strip.where }));
    const dialog = await screen.findByRole("dialog", { name: welcomeCreditsCopy.sheet.title });
    expect(within(dialog).queryByRole("link", { name: new RegExp(creditsCopy.getMore) })).toBeNull();
  });

  it("as the search panel's foot it has no edge or fill, and counts Where they work from panel_foot", async () => {
    render(withLoader(<WelcomeStrip facts={facts()} sheet={SHEET} place="panel" />));
    const s = strip()!;
    expect(s.className).not.toContain("border");
    expect(s.className).not.toContain("bg-[color:var(--surface)]");
    fireEvent.click(within(s).getByRole("button", { name: welcomeCreditsCopy.strip.where }));
    await screen.findByRole("dialog", { name: welcomeCreditsCopy.sheet.title });
    expect(loader).toHaveBeenCalledWith("panel_foot");
  });
});

describe("the strip's named spends (addendum-guided-wait N2)", () => {
  const DECKS: WelcomeSheet = welcomeSheet({ written: writtenForYouCopy.rows, cards: 40, decks: 2, groups: [] })!;

  it("names a spend only when the sheet lists it as runnable and the lot can pay for one run", () => {
    expect(DECKS.shape).toBe("decks");
    expect(stripSpends(DECKS, 15)).toEqual({ guided: true, upgrade: true });
    expect(stripSpends(DECKS, 2)).toEqual({ guided: false, upgrade: true });
    expect(stripSpends(DECKS, 1)).toEqual({ guided: false, upgrade: false });
    expect(stripSpends(SHEET, 15)).toEqual({ guided: false, upgrade: false });
    expect(stripSpends(null, 15)).toEqual({ guided: false, upgrade: false });
    const noUpgrade: WelcomeSheet = { ...DECKS, lead: DECKS.lead.filter((r) => r.id !== "upgrade" && r.id !== "guided"), rows: DECKS.rows.filter((r) => r.id !== "upgrade" && r.id !== "guided") };
    expect(stripSpends(noUpgrade, 15)).toEqual({ guided: false, upgrade: false });
  });

  it("draws Build a deck and Upgrade a precon, then more opens Where credits work", () => {
    render(<WelcomeStrip facts={facts()} sheet={DECKS} place="dashboard" />);
    const s = strip()!;
    expect(within(s).getByRole("link", { name: welcomeCreditsCopy.strip.tryGuided }).getAttribute("href")).toBe("/decks/new");
    expect(within(s).getByRole("link", { name: welcomeCreditsCopy.strip.tryUpgrade }).getAttribute("href")).toBe("/decks/precons");
    expect(within(s).getByRole("button", { name: welcomeCreditsCopy.strip.more2 })).toBeTruthy();
    expect(within(s).queryByRole("button", { name: welcomeCreditsCopy.strip.where })).toBeNull();
  });
});
