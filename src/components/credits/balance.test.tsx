import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { creditsCopy } from "../../lib/copy/credits";
import { creditsPageCopy } from "../../lib/copy/credits-page";
import { writtenForYouCopy } from "../../lib/copy/discovery";
import { stripDay, welcomeCreditsCopy } from "../../lib/copy/welcome-credits";
import { buildCreditsModel } from "../../lib/payments/page-model";
import { welcomeSheet, type WelcomeFacts } from "../../lib/payments/welcome-sheet";
import { Balance } from "./balance";
import { CreditUsesContext, type CreditUses } from "./credit-uses-context";

const NOW = new Date("2026-10-21T12:00:00Z");
const AT = new Date("2026-11-20T18:00:00Z");
const SOON = new Date("2026-10-24T06:00:00Z");

function cells(at: Date, welcome = 9) {
  const built = buildCreditsModel({
    switchOn: true,
    allowance: { used: 0, limit: 1, nextAt: null, welcome, welcomeExpiresAt: at },
    history: [],
    offers: [],
    now: NOW,
  });
  if (!built.sees) throw new Error("unseen");
  return built.model.cells;
}
const facts: WelcomeFacts = { lot: "partly", units: 15, left: 9, expiresAtMs: AT.getTime(), days: 30, teaser: true, free: 1 };
const sheet = welcomeSheet({ written: writtenForYouCopy.rows, cards: 12, decks: 0, groups: [] })!;
const cell = () => document.querySelector('[data-cell="welcome"]') as HTMLElement;

describe("the Welcome cell's line", () => {
  it("says when the lot expires, in the reader's own day, then Where they work on its own line", async () => {
    const uses: CreditUses = { suggestedTwo: true, upgradeUnits: null, lot: facts, standing: null, payments: true, sheet };
    render(<CreditUsesContext.Provider value={async () => uses}><main><Balance total={10} cells={cells(AT)} freeLimit={1} nextAtMs={null} welcome={{ facts, sheet }} /></main></CreditUsesContext.Provider>);
    const line = cell().querySelector("[data-welcome-expires]")!;
    expect(line.textContent).toBe(`expire ${stripDay(AT)}`);
    expect(line.getAttribute("data-welcome-expires")).toBe("held");
    expect(cell().querySelector("br")).not.toBeNull();
    fireEvent.click(within(cell()).getByRole("button", { name: welcomeCreditsCopy.strip.where }));
    const dialog = await screen.findByRole("dialog", { name: welcomeCreditsCopy.sheet.title });
    // Opened from /credits, Get more credits is absent: the reader is already there.
    expect(within(dialog).queryByRole("link", { name: new RegExp(creditsCopy.getMore) })).toBeNull();
  });

  it("counts the week's free credits out of 3", () => {
    render(<main><Balance total={2} cells={[{ key: "free", value: 2 }]} freeLimit={3} nextAtMs={null} weekly /></main>);
    expect(document.querySelector('[data-cell="free"]')!.textContent).toContain(`2${creditsPageCopy.bal.freeOf(3)}`);
  });

  it("within three days it reads the expiring form in --warning", () => {
    render(<Balance total={10} cells={cells(SOON)} freeLimit={1} nextAtMs={null} welcome={{ facts, sheet }} />);
    const line = cell().querySelector("[data-welcome-expires]")!;
    expect(line.textContent).toBe(`expire in 3 days, ${stripDay(SOON)}`);
    expect(line.className).toContain("var(--warning)");
  });

  it("one credit left expires, singular", () => {
    render(<Balance total={2} cells={cells(AT, 1)} freeLimit={1} nextAtMs={null} welcome={null} />);
    expect(cell().querySelector("[data-welcome-expires]")!.textContent).toBe(`expires ${stripDay(AT)}`);
  });

  it("reads credit, not credits, for a total of one", () => {
    const { rerender } = render(<Balance total={1} cells={cells(AT)} freeLimit={1} nextAtMs={null} welcome={null} />);
    expect(screen.getByText(creditsPageCopy.bal.total(1))).toBeTruthy();
    rerender(<Balance total={2} cells={cells(AT)} freeLimit={1} nextAtMs={null} welcome={null} />);
    expect(screen.getByText(creditsPageCopy.bal.total(2))).toBeTruthy();
    expect(screen.getByRole("region", { name: creditsPageCopy.bal.total(2) })).toBeTruthy();
    rerender(<Balance total={0} cells={cells(AT)} freeLimit={1} nextAtMs={null} welcome={null} />);
    expect(screen.getByText(creditsPageCopy.bal.total(0))).toBeTruthy();
    // The leaf must still tell one from many: the draws above agree with the
    // function by construction, so this is what pins the singular.
    expect(creditsPageCopy.bal.total(1)).not.toBe(creditsPageCopy.bal.total(2));
  });

  it("with every row off the date stands alone", () => {
    render(<Balance total={10} cells={cells(AT)} freeLimit={1} nextAtMs={null} welcome={null} />);
    expect(cell().querySelector("[data-welcome-expires]")!.textContent).toBe(`expire ${stripDay(AT)}`);
    expect(within(cell()).queryByRole("button")).toBeNull();
  });
});
