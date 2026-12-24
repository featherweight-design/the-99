// The trade confirm opens at the press (Hugh, 2026-12-24): on its shapes, or on the list this session kept. Confirm writes
// only what a read of this opening listed, never a kept list.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const a = vi.hoisted(() => ({ previewConfirmAction: vi.fn(), confirmTradeAction: vi.fn(), undoTradeConfirmAction: vi.fn() }));
vi.mock("../../app/friends/trade-actions", () => a);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));

import { named } from "../../lib/person-name/mint";
import { keepRead, noteReader } from "../../lib/session/session-reads";
import { confirmKey } from "../../lib/social/trade-session";
import { TradeConfirmHost, useTradeConfirm } from "./trade-confirm";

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
    expect(a.confirmTradeAction).toHaveBeenCalledWith("t1");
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
