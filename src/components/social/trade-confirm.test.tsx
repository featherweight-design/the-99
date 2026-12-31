// The trade confirm opens at the press (Hugh, 2026-12-24): on its shapes, or on the list this session kept. Confirm writes
// only what a read of this opening listed, never a kept list.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const a = vi.hoisted(() => ({ previewConfirmAction: vi.fn(), confirmTradeAction: vi.fn(), undoTradeConfirmAction: vi.fn() }));
vi.mock("../../app/friends/trade-actions", () => a);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));

import { tradeCopy } from "../../lib/copy/trades";
import { named } from "../../lib/person-name/mint";
import { keepRead, noteReader } from "../../lib/session/session-reads";
import { confirmKey } from "../../lib/social/trade-session";
import { TOAST_MS } from "../collection/edit-toast-frame";
import { TRADE_UNDO_MS, TradeConfirmHost, useTradeConfirm } from "./trade-confirm";

const line = (name: string) => ({ oracleId: name, name, setName: "Set", setCode: "abc", collectorNumber: "1", finish: "nonfoil", sign: "add", image: null });
const preview = (name: string) => ({ ok: true, add: [line(name)], remove: [], skipped: [] });
function Press() {
  const confirm = useTradeConfirm()!;
  return <button type="button" onClick={() => confirm.open({ tradeId: "t1", friend: named("Peter"), day: "Dec 23" })}>update</button>;
}
const open = () => {
  render(<TradeConfirmHost><Press /></TradeConfirmHost>);
  fireEvent.click(screen.getByText("update"));
};
const go = () => screen.getByTestId("trade-confirm-go");

beforeEach(() => { vi.resetAllMocks(); noteReader("me"); });
afterEach(() => { cleanup(); noteReader(null); });

describe("the receipt's window", () => {
  const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const undo = () => screen.queryByTestId("trade-confirm-undo");
  beforeEach(async () => {
    vi.useFakeTimers();
    a.previewConfirmAction.mockResolvedValue(preview("Opt"));
    a.confirmTradeAction.mockResolvedValue({ ok: true, added: 1, removed: 0, skipped: [], fallback: 0 });
    a.undoTradeConfirmAction.mockResolvedValue({ ok: true });
    open();
    await tick(0);
    fireEvent.click(go());
    await tick(0);
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("keeps Undo up for 20 seconds, then leaves", async () => {
    expect(TRADE_UNDO_MS).toBe(20_000);
    expect(undo()).toBeTruthy();
    await tick(TRADE_UNDO_MS - 1000);
    expect(undo()).toBeTruthy();
    await tick(1500);
    expect(undo()).toBeNull();
  });

  it("once undone, leaves after a toast's usual window", async () => {
    // A real press focuses the button, which then leaves without a blur.
    act(() => undo()!.focus());
    fireEvent.click(undo()!);
    await tick(0);
    expect(screen.getByText(tradeCopy.confirm.undone)).toBeTruthy();
    await tick(TOAST_MS - 1000);
    expect(screen.getByText(tradeCopy.confirm.undone)).toBeTruthy();
    await tick(1500);
    expect(screen.queryByText(tradeCopy.confirm.undone)).toBeNull();
  });
});

describe("the trade confirm", () => {
  it("draws a kept list at the press, and Confirm waits for this opening's own read", async () => {
    keepRead(confirmKey("t1"), preview("Opt"));
    let land!: (v: unknown) => void;
    a.previewConfirmAction.mockReturnValue(new Promise((r) => { land = r; }));
    a.confirmTradeAction.mockReturnValue(new Promise(() => {}));
    open();
    expect(screen.getByTestId("trade-confirm").textContent).toContain("Opt");
    fireEvent.click(go());
    expect(a.confirmTradeAction).not.toHaveBeenCalled();
    await act(async () => { land(preview("Ponder")); });
    expect(screen.getByTestId("trade-confirm").textContent).toContain("Ponder");
    await act(async () => { fireEvent.click(go()); });
    expect(a.confirmTradeAction).toHaveBeenCalledWith("t1", { add: {}, remove: {} });
  });

  it("changes a printing before Confirm, sends it, and offers no choice where there is one", async () => {
    const choice = (setCode: string, finishes?: string[]) => ({ key: `${setCode}|1|nonfoil`, setCode, setName: setCode.toUpperCase(), number: "1", finish: "nonfoil", imageUri: null, cents: null, ...(finishes ? { finishes } : {}) });
    a.previewConfirmAction.mockResolvedValue({
      ok: true, skipped: [], add: [{ ...line("Opt"), prints: [choice("abc", ["nonfoil"]), choice("dom", ["nonfoil", "foil"])] }], remove: [{ ...line("Ponder"), sign: "remove", prints: [choice("abc")] }],
    });
    a.confirmTradeAction.mockReturnValue(new Promise(() => {}));
    open();
    await act(async () => {});
    const press = screen.getAllByTestId("trade-print");
    expect(press).toHaveLength(1);
    fireEvent.click(press[0]);
    const chooser = screen.getByTestId("trade-print-chooser");
    fireEvent.click(within(chooser).getAllByRole("radio")[1]);
    fireEvent.click(screen.getByRole("radio", { name: tradeCopy.confirm.finish.foil }));
    fireEvent.click(screen.getByTestId("trade-print-go"));
    expect(screen.queryByTestId("trade-print-chooser")).toBeNull();
    expect(screen.getByTestId("trade-confirm").textContent).toContain(tradeCopy.confirm.printingShort("dom", "1"));
    await act(async () => { fireEvent.click(go()); });
    expect(a.confirmTradeAction).toHaveBeenCalledWith("t1", { add: { Opt: "dom|1|foil" }, remove: {} });
  });

  it("with nothing kept draws its shapes; a failed read says so with no shapes, and Try again reads again", async () => {
    let fail!: (e: Error) => void;
    a.previewConfirmAction.mockReturnValueOnce(new Promise((_, no) => { fail = no; })).mockResolvedValueOnce(preview("Opt"));
    open();
    expect(screen.getByTestId("trade-confirm-loading")).toBeTruthy();
    await act(async () => { fail(new Error("offline")); });
    expect(screen.getByTestId("trade-confirm-failed")).toBeTruthy();
    expect(screen.queryByTestId("trade-confirm-loading")).toBeNull();
    await act(async () => { fireEvent.click(go()); });
    expect(a.confirmTradeAction).not.toHaveBeenCalled();
    expect(screen.getByTestId("trade-confirm").textContent).toContain("Opt");
  });
});
