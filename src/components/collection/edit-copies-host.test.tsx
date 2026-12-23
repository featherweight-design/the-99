import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import type { EditResult } from "./edit-copies-sheet";

const settle = vi.fn(async () => {});
vi.mock("../../app/collection/edit-actions", () => ({ settleCollectionWrite: () => settle() }));

let sheetClose: (r: EditResult) => void = () => {};
vi.mock("./add-cards-sheet", () => ({
  AddCardsSheet: (p: { mode: string; card: { name: string }; onClose: (r: EditResult) => void }) => {
    sheetClose = p.onClose;
    return <div role="dialog" aria-label={`${p.mode} ${p.card.name}`} />;
  },
}));
const announce = vi.fn();
const arm = vi.fn();
const saved = vi.fn();
vi.mock("./edit-toast", () => ({ announceEditToast: (t: unknown) => announce(t), armEditToast: () => arm(), announceCollectionSaved: () => saved() }));

const { EditCopiesHost } = await import("./edit-copies-host");

const c = collectionEditCopy.copies;
const r = collectionEditCopy.remove;
const card = { oracleId: "o", name: "Sol Ring", imageUri: null };
const onRedraw = vi.fn();
const onGone = vi.fn();
const onCover = vi.fn();
const onDone = vi.fn();
const onPrepare = vi.fn(async () => {});
const onRefresh = vi.fn();

const mount = () => render(<EditCopiesHost card={card} opener={null} onCover={onCover} onGone={onGone} onPrepare={onPrepare} onRedraw={onRedraw} onRefresh={onRefresh} onDone={onDone} />);
const close = (res: EditResult) => act(async () => sheetClose(res));

beforeEach(() => {
  for (const f of [settle, onRedraw, onGone, onCover, onDone, onPrepare, onRefresh, announce, arm, saved]) f.mockClear();
  settle.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe("the Edit copies host", () => {

  it("opens the sheet in edit mode for the card", () => {
    mount();
    expect(screen.getByRole("dialog", { name: "edit Sol Ring" })).toBeTruthy();
  });

  it("hands the card straight back and reads it again, settling and announcing nothing, when the sheet closes unsaved", async () => {
    mount();
    expect(onCover).toHaveBeenLastCalledWith(true);
    await close({ saved: null });
    expect(onCover).toHaveBeenLastCalledWith(false);
    expect(onRedraw).not.toHaveBeenCalled();
    expect(onGone).not.toHaveBeenCalled();
    // A stale answer, or a save whose reply was lost, also closes unsaved: the count under it may be old.
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(settle).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
  });

  it("announces the toast BEFORE the write is settled, and settles before the card is read again", async () => {
    mount();
    const order: string[] = [];
    announce.mockImplementationOnce(() => void order.push("toast"));
    settle.mockImplementationOnce(async () => void order.push("settle"));
    onRedraw.mockImplementationOnce(() => void order.push("redraw"));
    await close({ saved: { entryId: "e1", removed: false, total: 6, copiesRemoved: 5 } });
    expect(order).toEqual(["toast", "settle", "redraw"]);
    expect(onPrepare).toHaveBeenCalledTimes(1);
    expect(arm).toHaveBeenCalledTimes(1); // the countdown starts once the sheet has closed
    expect(saved).toHaveBeenCalledTimes(1); // and the place head re-reads its totals
    expect(announce).toHaveBeenCalledWith({ entryId: "e1", removed: false, text: c.saved("Sol Ring", 6) });
  });

  it("keeps the sheet up until the card has been read again, and only then closes it and redraws the card", async () => {
    mount();
    let finish: () => void = () => {};
    onPrepare.mockImplementationOnce(() => new Promise<void>((resolve) => void (finish = resolve)));
    await close({ saved: { entryId: "e1", removed: false, total: 6, copiesRemoved: 5 } });
    expect(screen.queryByRole("dialog")).toBeTruthy();
    expect(onRedraw).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onRedraw).toHaveBeenCalledTimes(1);
  });

  it("reads nothing for a card it removed", async () => {
    mount();
    await close({ saved: { entryId: "e2", removed: true, total: 0, copiesRemoved: 5 } });
    expect(onPrepare).not.toHaveBeenCalled();
  });

  it("takes a card it removed away with the sheet, and its toast names the copies", async () => {
    mount();
    await close({ saved: { entryId: "e2", removed: true, total: 0, copiesRemoved: 5 } });
    expect(onRedraw).not.toHaveBeenCalled();
    expect(onGone).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith({ entryId: "e2", removed: true, text: r.toast("Sol Ring", 5) });
  });

  it("retries a failing settle, and takes the card away rather than show stale counts when it never lands", async () => {
    mount();
    settle.mockRejectedValue(new Error("down"));
    await close({ saved: { entryId: "e1", removed: false, total: 6, copiesRemoved: 5 } });
    expect(settle).toHaveBeenCalledTimes(3);
    expect(onRedraw).not.toHaveBeenCalled();
    expect(onGone).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalled(); // the write DID commit
    expect(onDone).toHaveBeenCalled();
  });

  describe("an optimistic save (3.12)", () => {
    const optimistic = (send: () => Promise<{ k: "applied"; entryId: string } | { k: "unchanged" } | { k: "stale" } | { k: "failed" }>, held = 5) =>
      ({ saved: null, optimistic: { total: 6, held, send } }) satisfies EditResult;

    it("closes the sheet and redraws the card with the change before the request answers", async () => {
      mount();
      let answer: (o: { k: "applied"; entryId: string }) => void = () => {};
      const send = vi.fn(() => new Promise<{ k: "applied"; entryId: string }>((resolve) => void (answer = resolve)));
      await close(optimistic(send));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(onRedraw).toHaveBeenCalledWith(1);
      expect(announce).not.toHaveBeenCalled();
      expect(onDone).not.toHaveBeenCalled();
      await act(async () => answer({ k: "applied", entryId: "e9" }));
      expect(announce).toHaveBeenCalledWith({ entryId: "e9", removed: false, text: c.saved("Sol Ring", 6) });
      expect(onRefresh).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("says so and re-reads the card when the write fails", async () => {
      mount();
      await close(optimistic(async () => ({ k: "failed" })));
      expect(announce).toHaveBeenCalledWith({ entryId: "", removed: false, done: true, text: c.failed });
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    it("says the copies changed elsewhere on a stale answer", async () => {
      mount();
      await close(optimistic(async () => ({ k: "stale" })));
      expect(announce).toHaveBeenCalledWith({ entryId: "", removed: false, done: true, text: c.stale });
    });

    it("says nothing but takes a patched count back when the server found nothing to change", async () => {
      mount();
      await close(optimistic(async () => ({ k: "unchanged" })));
      expect(announce).not.toHaveBeenCalled();
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    it("says nothing and reads nothing when nothing was patched and nothing changed", async () => {
      mount();
      await close(optimistic(async () => ({ k: "unchanged" }), 6));
      expect(announce).not.toHaveBeenCalled();
      expect(onRefresh).not.toHaveBeenCalled();
    });
  });
});
