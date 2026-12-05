// The Trades rows' diamond (boards L1 and RH): it marks an offer to answer, Trade offer and Countered, and no other row,
// not even the rows that wait on the reader (Needs a look, Accepted, Traded by them), which carry their own kicker ink.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { named } from "../../lib/person-name/mint";
import type { TradeListRow } from "../../lib/social/trade-reads";
import type { RowState } from "../../lib/social/trade-rules";
import { tradeCopy as t } from "../../lib/copy/trades";
import { TradeRows } from "./trade-rows";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../../app/friends/trade-actions", () => ({ clearTradeAction: vi.fn(), markTradedAction: vi.fn() }));
vi.mock("../../app/friends/spare-actions", () => ({}));
// The confirm host is its own suite; here it exists, so the Update press draws.
vi.mock("./trade-confirm", () => ({ useTradeConfirm: () => ({ open: vi.fn(), reread: vi.fn() }) }));

const NOW = new Date("2026-11-27T12:00:00Z");
const STATES: [RowState, boolean][] = [
  ["offer", true], ["countered", true], ["look", true], ["accepted", true], ["themMarked", true],
  ["offered", false], ["youMarked", false], ["traded", false], ["declined", false], ["withdrawn", false], ["rescinded", false], ["expired", false],
];
const row = (state: RowState, waitsOnYou: boolean): TradeListRow => ({
  id: state, friend: { publicId: `f-${state}`, displayName: named("Colin"), commander: null },
  row: { state, waitsOnYou, byYou: false }, status: "open" as TradeListRow["status"],
  theirs: ["Ghalta"], yours: ["Lathliss"], theirImage: null, yourImage: null, goneName: "Giada",
  daysLeft: 9, createdAt: NOW, at: NOW,
} as TradeListRow);

afterEach(cleanup);

describe("TradeRows", () => {
  it("draws the diamond on Trade offer and Countered only", () => {
    render(<TradeRows rows={STATES.map(([s, w]) => row(s, w))} now={NOW} onOpen={() => {}} />);
    const marked = screen.getAllByTestId("trade-row").filter((li) => li.querySelector(".rotate-45")).map((li) => li.dataset.rowState);
    expect(marked).toEqual(["offer", "countered"]);
  });

  const traded = (confirmed: boolean, daysAgo: number): TradeListRow =>
    ({ ...row("traded", !confirmed && daysAgo < 3), confirmed, tradedAt: new Date(NOW.getTime() - daysAgo * 86_400_000) });

  it("a Traded row waits on the reader until they confirm: Update collection, no ✕ (C7)", () => {
    render(<TradeRows rows={[traded(false, 1)]} now={NOW} onOpen={() => {}} fold />);
    expect(screen.getByRole("button", { name: t.confirm.update })).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(t.row.clearAria, "i") })).toBeNull();
    expect(screen.getByText(t.row.updateLine)).toBeTruthy();
  });

  it("after the reader confirms, the line says so and ✕ clears it (C8)", () => {
    render(<TradeRows rows={[traded(true, 1)]} now={NOW} onOpen={() => {}} fold />);
    expect(screen.queryByRole("button", { name: t.confirm.update })).toBeNull();
    expect(screen.getByText(/Your collection is updated\./)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: new RegExp(t.row.clearAria, "i") }).length).toBe(1);
  });

  it("three days on, a Friends row folds; confirmed keeps ✕, unconfirmed keeps Update collection (C9)", () => {
    render(<TradeRows rows={[traded(true, 4), traded(false, 4)]} now={NOW} onOpen={() => {}} fold />);
    const rows = screen.getAllByTestId("trade-row");
    expect(rows.map((li) => li.hasAttribute("data-folded"))).toEqual([true, true]);
    expect(rows[0].querySelector("button")?.getAttribute("aria-label") ?? "").toMatch(new RegExp(t.row.clearAria, "i"));
    expect(rows[1].textContent).toContain(t.row.updateFolded);
  });

  it("Request history never folds: the same trade stays a full row", () => {
    render(<TradeRows rows={[traded(true, 4)]} now={NOW} onOpen={() => {}} />);
    expect(screen.getByTestId("trade-row").hasAttribute("data-folded")).toBe(false);
  });

  it("a record (Request history Trades tab) draws no ✕ on a confirmed row, where the Friends list does (C11)", () => {
    const { rerender } = render(<TradeRows rows={[traded(true, 4)]} now={NOW} onOpen={() => {}} />);
    expect(screen.getAllByRole("button", { name: new RegExp(t.row.clearAria, "i") }).length).toBe(1);
    rerender(<TradeRows rows={[traded(true, 4)]} now={NOW} onOpen={() => {}} record />);
    expect(screen.queryByRole("button", { name: new RegExp(t.row.clearAria, "i") })).toBeNull();
  });

  const marked = (confirmed: boolean, daysAgo: number): TradeListRow =>
    ({ ...row("youMarked", !confirmed && daysAgo < 3), confirmed, tradedAt: new Date(NOW.getTime() - daysAgo * 86_400_000) });

  it("an accepted trade the reader marked but has not confirmed waits on them: Update collection, no ✕ (D3)", () => {
    render(<TradeRows rows={[marked(false, 1)]} now={NOW} onOpen={() => {}} fold />);
    expect(screen.getByRole("button", { name: t.confirm.update })).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(t.row.clearAria, "i") })).toBeNull();
  });

  it("once confirmed, the marked row waits on the friend: Open, no Update collection (D2)", () => {
    render(<TradeRows rows={[marked(true, 1)]} now={NOW} onOpen={() => {}} fold />);
    expect(screen.queryByRole("button", { name: t.confirm.update })).toBeNull();
    expect(screen.getByTestId("trade-row-open")).toBeTruthy();
    expect(screen.queryByText(t.row.updateLine)).toBeNull();
  });

  it("an unconfirmed marked row folds three days after the reader's own mark and keeps Update collection (F1)", () => {
    render(<TradeRows rows={[marked(false, 4)]} now={NOW} onOpen={() => {}} fold />);
    const li = screen.getByTestId("trade-row");
    expect(li.hasAttribute("data-folded")).toBe(true);
    expect(li.dataset.rowState).toBe("youMarked");
    expect(li.textContent).toContain(t.row.updateFolded);
  });
});
