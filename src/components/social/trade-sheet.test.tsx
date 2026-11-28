// The trade picker draws a card a Yes already promised as promised, never hides it (addendum-promised C1–C6).
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tradeCopy as t } from "../../lib/copy/trades";
import { socialCopy } from "../../lib/copy/social";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import type { FriendSpareLine } from "../../lib/social/spares";
import type { PromisedTo } from "../../lib/social/trade-reads";
import { TradeSheet, type TradeOpen } from "./trade-sheet";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("../shell/pending-reporter", () => ({ PendingReporter: () => null }));
vi.mock("./spare-answer", () => ({ useSpareToast: () => ({ fail: vi.fn(), show: vi.fn() }) }));
vi.mock("../../app/friends/trade-actions", () => ({
  answerTradeAction: vi.fn(), counterTradeAction: vi.fn(), markTradedAction: vi.fn(), openTradeAction: vi.fn(),
  proposeTradeAction: vi.fn(), rescindTradeAction: vi.fn(), reviseTradeAction: vi.fn(), withdrawTradeAction: vi.fn(),
}));

afterEach(cleanup);

const COLIN = { publicId: "6b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", displayName: named("Colin"), commander: null };
const ASH = { publicId: "7b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", displayName: named("Ash"), commander: null };
const ORGANIC = "0b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const SOL = "1b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const LATH = "3b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";

const line = (oracleId: string, name: string, over: Partial<FriendSpareLine> = {}): FriendSpareLine => ({
  oracleId, name, imageUri: null, typeLine: "Sorcery", colorIdentity: [], spare: 1, committed: 0, committedToReader: 0, onWishlist: false, ...over,
});
const PROMISE: PromisedTo = { requestId: "9b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", friend: ASH, copies: 1, at: "2026-11-26T18:00:00.000Z" };

function sheet({ theirs = [], yours = [], promised = {}, open = { kind: "new" } as TradeOpen, onClose = () => {} }: {
  theirs?: FriendSpareLine[]; yours?: FriendSpareLine[]; promised?: Record<string, PromisedTo[]>; open?: TradeOpen; onClose?: () => void;
}) {
  return render(
    <TradeSheet friend={COLIN} open={open} held={false} theirSpares={theirs} yourSpares={yours} offered={{}} promised={promised}
      prices={{ store: "manapool", cents: {}, dated: null } as never} onClose={onClose} onOpen={() => {}} />,
  );
}
const tile = (name: string) => screen.getAllByTestId("trade-pick-tile").find((el) => el.textContent?.includes(name))!;
const toYours = () => fireEvent.click(screen.getByTestId("trade-pick-you"));

describe("the friend's side", () => {
  it("draws Promised in Add's place for a card another friend's Yes holds, says no one, and adds nothing on a press", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { committed: 1 }), line(SOL, "Sol Ring")] });
    const card = tile("Organic Extinction");
    expect(within(card).queryByTestId("trade-pick-press")).toBeNull();
    const label = within(card).getByTestId("trade-pick-promised");
    expect(label.textContent).toContain(t.promised);
    expect(label.textContent).toContain(t.promisedAria.theirs("Organic Extinction"));
    expect(label.textContent).not.toContain("Ash");
    expect(within(card).queryByTestId("trade-chip-offered")).toBeNull();
    fireEvent.click(label);
    expect(within(tile("Sol Ring")).getByTestId("trade-pick-press").getAttribute("aria-pressed")).toBe("false");
  });

  it("reads Agreed when the friend's Yes went to the reader", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { committed: 1, committedToReader: 1 })] });
    const label = within(tile("Organic Extinction")).getByTestId("trade-pick-promised");
    expect(label.textContent).toContain(socialCopy.friendPage.spares.chipYours);
    expect(plain(label.textContent ?? "")).toContain(plain(t.agreedAria("Organic Extinction", COLIN.displayName)));
  });

  it("keeps Add on a part-promised card with the copies still free", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { spare: 3, committed: 1 })] });
    const press = within(tile("Organic Extinction")).getByTestId("trade-pick-press");
    expect(within(press).getByTestId("trade-pick-free").textContent).toBe(t.free(2));
    expect(press.getAttribute("aria-label")).toBe(t.addAria("Organic Extinction", undefined, { n: 2, of: 3 }));
    fireEvent.click(press);
    expect(press.getAttribute("aria-pressed")).toBe("true");
    expect(within(press).queryByTestId("trade-pick-free")).toBeNull();
  });
});

describe("your side", () => {
  it("names who in a lock chip, keys the lock, and leaves the Wants count to what can still be added", () => {
    sheet({
      yours: [line(ORGANIC, "Organic Extinction", { committed: 1, onWishlist: true }), line(LATH, "Lathliss", { onWishlist: true })],
      promised: { [ORGANIC]: [PROMISE] },
    });
    toYours();
    const card = tile("Organic Extinction");
    const label = within(card).getByTestId("trade-pick-promised");
    expect(plain(label.textContent ?? "")).toContain(plain(t.promisedAria.yours("Organic Extinction", [ASH.displayName])));
    const chip = within(card).getByTestId("trade-chip-offered");
    expect(plain(chip.textContent ?? "")).toContain("Ash");
    expect(within(card).getByTestId("trade-chip-wants")).toBeTruthy();
    const key = screen.getByTestId("trade-pick-key");
    expect(key.textContent).toContain(t.key.promised);
    expect(key.textContent).toContain(t.key.wants);
    expect(plain(document.body.textContent ?? "")).toContain(plain(t.wantsListed(COLIN.displayName, 1)));
  });

  it("opens the promise popover: the Yes day, and Open › to the Of you tab, closing the sheet", () => {
    const onClose = vi.fn();
    sheet({ yours: [line(ORGANIC, "Organic Extinction", { committed: 1 })], promised: { [ORGANIC]: [PROMISE] }, onClose });
    toYours();
    fireEvent.click(within(tile("Organic Extinction")).getByTestId("trade-chip-offered"));
    const pop = screen.getByTestId("trade-offered-pop");
    expect(pop.getAttribute("aria-label")).toBe(t.promisedPop.title);
    const row = within(pop).getByTestId("trade-promised-row");
    expect(row.textContent).toContain(t.promisedPop.line("Nov 26"));
    const open = within(row).getByRole("link");
    expect(open.getAttribute("href")).toBe("/friends/requests?tab=ofYou");
    fireEvent.click(open);
    expect(onClose).toHaveBeenCalled();
  });

  it("keeps the ask-back's own Yes card in the trade and removable-proof, not Promised", () => {
    const open: TradeOpen = {
      kind: "askBack", fromRequestId: PROMISE.requestId, yes: { oracleId: ORGANIC, name: "Organic Extinction", imageUri: null },
    } as TradeOpen;
    sheet({ yours: [line(ORGANIC, "Organic Extinction", { committed: 1 })], promised: { [ORGANIC]: [PROMISE] }, open });
    toYours();
    const card = tile("Organic Extinction");
    expect(within(card).queryByTestId("trade-pick-promised")).toBeNull();
    expect(within(card).getByTestId("trade-pick-press").getAttribute("aria-pressed")).toBe("true");
  });
});
