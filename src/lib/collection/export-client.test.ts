import { describe, expect, it } from "vitest";
import { collectionExportCopy as x } from "../copy/collection-export";
import { ExportRefused, exportFileName, readExportReply } from "./export-client";

const reply = (over: { ok?: boolean; status?: number; type?: string | null; blob?: () => Promise<Blob> }) => ({
  ok: over.ok ?? true,
  status: over.status ?? 200,
  headers: new Headers(over.type === null ? {} : { "Content-Type": over.type ?? "text/csv; charset=utf-8" }),
  blob: over.blob ?? (async () => new Blob(["Type,Name\r\n"])),
});

describe("readExportReply: a file is saved only for a real CSV", () => {
  it("returns the blob of a text/csv 200", async () => {
    expect((await readExportReply(reply({}))).size).toBeGreaterThan(0);
  });
  it.each([
    ["a JSON 401", { ok: false, status: 401, type: "application/json" }],
    ["a 429", { ok: false, status: 429, type: "application/json" }],
    ["a 500", { ok: false, status: 500, type: "application/json" }],
    ["an HTML sign-in page answered 200", { type: "text/html; charset=utf-8" }],
    ["a reply with no Content-Type", { type: null }],
    ["an empty body", { blob: async () => new Blob([]) }],
    [
      "a body that dies mid-stream",
      {
        blob: async () => {
          throw new TypeError("network error");
        },
      },
    ],
  ])("refuses %s", async (_name, over) => {
    await expect(readExportReply(reply(over))).rejects.toThrow();
  });
  it("names its refusals", async () => {
    await expect(readExportReply(reply({ ok: false, status: 401 }))).rejects.toBeInstanceOf(ExportRefused);
  });
});

describe("exportFileName", () => {
  it("takes the name the route sent", () => {
    const h = new Headers({ "Content-Disposition": 'attachment; filename="the-99-collection-2026-12-08.csv"' });
    expect(exportFileName(h)).toBe("the-99-collection-2026-12-08.csv");
  });
  it("falls back to the copy's own name", () => {
    expect(exportFileName(new Headers(), new Date(2026, 11, 8, 12))).toBe(x.fileName("2026-12-08"));
  });
});
