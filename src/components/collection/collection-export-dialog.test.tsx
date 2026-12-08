import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { collectionExportCopy as x } from "../../lib/copy/collection-export";
import { CollectionExportDialog, SLOW_MS } from "./collection-export-dialog";

vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

const counts = { cards: 2431, tokens: 46 };
const press = () => fireEvent.click(screen.getAllByTestId(/^collection-export-download/)[0]);

function pending() {
  let settle!: (v: { file: string; skippedTokens: number }) => void;
  let fail!: (e: unknown) => void;
  const download = vi.fn(
    (signal: AbortSignal) =>
      new Promise<{ file: string; skippedTokens: number }>((res, rej) => {
        settle = res;
        fail = rej;
        signal.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
      }),
  );
  return { download, settle: (v: { file: string; skippedTokens: number }) => settle(v), fail: (e: unknown) => fail(e) };
}

describe("CollectionExportDialog", () => {
  afterEach(() => vi.useRealTimers());

  it("says what the file holds, and only adds the filter line when asked", () => {
    const { rerender } = render(<CollectionExportDialog counts={counts} onClose={() => {}} download={vi.fn()} />);
    expect(screen.getAllByText(x.line(2431, 46)).length).toBeGreaterThan(0);
    expect(screen.queryByText(x.whole)).toBeNull();
    rerender(<CollectionExportDialog counts={counts} filtered onClose={() => {}} download={vi.fn()} />);
    expect(screen.getAllByText(x.whole).length).toBeGreaterThan(0);
  });

  it("Waits: busy at once, label kept, never natively disabled, a second press is ignored, then Saved", async () => {
    const d = pending();
    render(<CollectionExportDialog counts={counts} onClose={() => {}} download={d.download} />);
    const button = screen.getAllByTestId("collection-export-download")[0];
    press();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).toHaveTextContent(x.download);
    press();
    expect(d.download).toHaveBeenCalledTimes(1);
    await act(async () => d.settle({ file: "the-99-collection-2026-12-08.csv", skippedTokens: 2 }));
    expect(screen.getAllByText(x.saved("the-99-collection-2026-12-08.csv")).length).toBeGreaterThan(0);
    expect(screen.getAllByText(x.skippedTokens(2)).length).toBeGreaterThan(0);
    expect(button).not.toHaveAttribute("aria-busy");
  });

  it("past 2 s the slow line shows", () => {
    vi.useFakeTimers();
    const d = pending();
    render(<CollectionExportDialog counts={counts} onClose={() => {}} download={d.download} />);
    press();
    expect(screen.queryByText(x.slow)).toBeNull();
    act(() => void vi.advanceTimersByTime(SLOW_MS + 10));
    expect(screen.getAllByText(x.slow).length).toBeGreaterThan(0);
  });

  it("a refusal is one line under the press, and the next press clears it", async () => {
    const d = pending();
    render(<CollectionExportDialog counts={counts} onClose={() => {}} download={d.download} />);
    press();
    await act(async () => d.fail(new Error("export 401")));
    expect(screen.getAllByText(x.refused).length).toBeGreaterThan(0);
    press();
    expect(screen.queryByText(x.refused)).toBeNull();
  });

  it("closing while busy aborts the request and draws nothing", async () => {
    const d = pending();
    const onClose = vi.fn();
    render(<CollectionExportDialog counts={counts} onClose={onClose} download={d.download} />);
    press();
    fireEvent.click(screen.getAllByLabelText(x.closeAria)[0]);
    expect(d.download.mock.calls[0][0].aborted).toBe(true);
    expect(onClose).toHaveBeenCalled();
    await act(async () => {});
    expect(screen.queryByText(x.refused)).toBeNull();
  });
});
