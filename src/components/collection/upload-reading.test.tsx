import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FirstReviewReading, ReadFailedBox } from "./upload-reading";
import { importReviewCopy } from "../../lib/copy/import-review";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { refreshCopy } from "../../lib/copy/refresh";

describe("FirstReviewReading", () => {
  it("draws the review's shape from the file's name, with Cancel live and Continue held", () => {
    const onCancel = vi.fn();
    render(<FirstReviewReading filename="cards.csv" state={{ stage: "reading" }} onCancel={onCancel} />);
    expect(screen.getByRole("status").textContent).toBe(importReviewCopy.review.reading);
    expect(screen.getByRole("heading", { name: importReviewCopy.review.titleFirst })).toBeTruthy();
    expect((screen.getByRole("button", { name: /Continue/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
  });

  it("fails in place with the reason and the ways on", () => {
    const onChoose = vi.fn();
    const onPaste = vi.fn();
    render(<FirstReviewReading filename="cards.csv" state={{ failure: { kind: "notUtf8" }, onChoose, onPaste }} onCancel={() => {}} />);
    expect(screen.getByRole("alert").textContent).toContain(importReviewCopy.errors.notUtf8Title);
    fireEvent.click(screen.getByRole("button", { name: importReviewCopy.errors.chooseAnother }));
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.firstRun.pasteList }));
    expect(onChoose).toHaveBeenCalled();
    expect(onPaste).toHaveBeenCalled();
    expect((screen.getByRole("button", { name: /Continue/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("ReadFailedBox", () => {
  it("offers Try again for a failed upload, with no bold line", () => {
    const onRetry = vi.fn();
    render(<ReadFailedBox failure={{ kind: "upload" }} onChoose={() => {}} onPaste={() => {}} onRetry={onRetry} />);
    expect(screen.getByRole("alert").querySelector("b")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.upload.retry }));
    expect(onRetry).toHaveBeenCalled();
  });
});
