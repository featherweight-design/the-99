import { describe, expect, it, vi, beforeEach } from "vitest";

const previewUpload = vi.fn();
vi.mock("../../app/collection/actions", () => ({ previewUpload: (...a: unknown[]) => previewUpload(...a) }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import { readUpload } from "./upload-read";

const csv = (text: string) => new File([text], "cards.csv", { type: "text/csv" });

describe("readUpload", () => {
  beforeEach(() => {
    previewUpload.mockReset();
    previewUpload.mockResolvedValue({ rowCount: 1 });
  });

  it("names the missing column and sends nothing", async () => {
    const r = await readUpload(csv("Name,Foo\nSol Ring,1\n"));
    expect(r).toMatchObject({ ok: false, failure: { kind: "noColumn", column: "Quantity" } });
    expect(previewUpload).not.toHaveBeenCalled();
  });

  it("says a UTF-16 file is not UTF-8, not that a column is missing", async () => {
    const r = await readUpload(csv("N\u0000a\u0000m\u0000e\u0000,\u0000Q\u0000\n\u0000"));
    expect(r).toEqual({ ok: false, failure: { kind: "notUtf8" } });
    expect(previewUpload).not.toHaveBeenCalled();
  });

  it("says a file with a header and no card holds no cards", async () => {
    const r = await readUpload(csv("Name,Quantity\n"));
    expect(r).toEqual({ ok: false, failure: { kind: "noCards" } });
  });

  it("returns the server's preview for a readable file", async () => {
    const r = await readUpload(csv("Name,Quantity\nSol Ring,1\n"));
    expect(r).toEqual({ ok: true, preview: { rowCount: 1 } });
    expect(previewUpload).toHaveBeenCalledTimes(1);
  });

  it("turns a failed request into an upload failure instead of throwing", async () => {
    previewUpload.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const r = await readUpload(csv("Name,Quantity\nSol Ring,1\n"));
    expect(r).toEqual({ ok: false, failure: { kind: "upload" } });
  });

  it("carries the server's own refusal as its reason", async () => {
    previewUpload.mockRejectedValueOnce(new Error("We couldn't read this file: no rows"));
    const r = await readUpload(csv("Name,Quantity\nSol Ring,1\n"));
    expect(r).toEqual({ ok: false, failure: { kind: "refused", message: "We couldn't read this file: no rows" } });
  });
});
