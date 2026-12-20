import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { WordsReadBack } from "./words-read-back";
import { wordsReadCopy as copy } from "../../lib/copy/words-read";
import type { WordsChip } from "../../lib/words/rules";
import type { WordsReadState } from "../../lib/words/state";

const chips: WordsChip[] = [
  { id: "k", hard: true, label: "Keep Approach of the Second Sun", rule: { kind: "keep", oracleId: "o1", name: "Approach of the Second Sun" } },
  { id: "a", hard: true, label: "No Cyclonic Rift", rule: { kind: "avoid", oracleId: "o2", name: "Cyclonic Rift" } },
  { id: "l", hard: false, label: "Fewer lands", rule: { kind: "lands", lean: "fewer" } },
];
const read = (removed: string[] = []): WordsReadState => ({ at: "read", read: { wordsKey: "w", chips }, removed });
const noop = () => {};
const draw = (state: WordsReadState, h: Partial<{ onRemove: (id: string) => void; onPutBack: () => void; onRetry: () => void }> = {}) =>
  render(<WordsReadBack state={state} onRemove={h.onRemove ?? noop} onPutBack={h.onPutBack ?? noop} onRetry={h.onRetry ?? noop} />);

describe("WordsReadBack (guided D9)", () => {
  it("draws nothing while idle", () => {
    const { container } = draw({ at: "idle" });
    expect(container.firstChild).toBeNull();
  });

  it("splits chips into a Must list (hard) and a Leans toward list (soft) (C3)", () => {
    draw(read());
    const must = screen.getByRole("list", { name: copy.must });
    const leans = screen.getByRole("list", { name: copy.leans });
    expect(within(must).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Keep Approach of the Second Sun×", "No Cyclonic Rift×"]);
    expect(within(leans).getByText("Fewer lands")).toBeTruthy();
    expect(screen.getByText(copy.line)).toBeTruthy();
  });

  it("names each × Remove {label}, not Remove filter (C4)", () => {
    const onRemove = vi.fn();
    draw(read(), { onRemove });
    fireEvent.click(screen.getByRole("button", { name: copy.removeAria("Fewer lands") }));
    expect(onRemove).toHaveBeenCalledWith("l");
  });

  it("moves focus to the head when the pressed button goes away", () => {
    const { rerender } = draw(read());
    fireEvent.click(screen.getByRole("button", { name: copy.removeAria("Fewer lands") }));
    rerender(<WordsReadBack state={read(["l"])} onRemove={noop} onPutBack={noop} onRetry={noop} />);
    expect(document.activeElement).toBe(screen.getByText(copy.head));
  });

  it("lists removed chips with Put back, and drops an emptied row (C5)", () => {
    const onPutBack = vi.fn();
    draw(read(["l"]), { onPutBack });
    expect(screen.queryByRole("list", { name: copy.leans })).toBeNull();
    expect(screen.getByText(copy.removed(["Fewer lands"]))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy.putBack }));
    expect(onPutBack).toHaveBeenCalled();
  });

  it("keeps the Removed line when every chip is removed, without the help line", () => {
    draw(read(["k", "a", "l"]));
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByText(copy.line)).toBeNull();
    expect(screen.getByRole("button", { name: copy.putBack })).toBeTruthy();
  });

  it("says nothing was held when the read found no chips (C7)", () => {
    draw({ at: "read", read: { wordsKey: "w", chips: [] }, removed: [] });
    expect(screen.getByText(copy.none)).toBeTruthy();
  });

  it("shows the section wait while reading (C6)", () => {
    const { container } = draw({ at: "reading" });
    expect(screen.getByRole("status").textContent).toContain(copy.reading);
    expect(container.querySelector("[data-pending-mark]")).not.toBeNull();
  });

  it("offers Try again on a failed read, and not past the day's limit (C8, C9)", () => {
    const onRetry = vi.fn();
    const { rerender } = draw({ at: "failed" }, { onRetry });
    expect(screen.getByRole("alert").textContent).toBe(copy.failed);
    fireEvent.click(screen.getByRole("button", { name: copy.retry }));
    expect(onRetry).toHaveBeenCalled();
    rerender(<WordsReadBack state={{ at: "skipped" }} onRemove={noop} onPutBack={noop} onRetry={noop} />);
    expect(screen.getByRole("alert").textContent).toBe(copy.skipped);
    expect(screen.queryByRole("button", { name: copy.retry })).toBeNull();
    expect(screen.getByText(copy.failedLine)).toBeTruthy();
  });

  it("sets the head apart from You wrote's mono label (C13)", () => {
    draw(read());
    const head = screen.getByText(copy.head);
    expect(head.className).toContain("font-sans");
    expect(head.className).toContain("font-semibold");
    expect(head.className).not.toContain("uppercase");
  });
});
