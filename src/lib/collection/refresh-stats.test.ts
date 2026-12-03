import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({ execute: vi.fn(async (..._a: unknown[]) => ({ rows: [] })) }));
vi.mock("../../db", () => ({ db: { execute: stub.execute } }));

import { analyzeCollectionItems, BULK_WRITE_ROWS, refreshCollectionStats } from "./refresh-stats";

const statement = () => JSON.stringify(stub.execute.mock.calls[0][0]);

describe("refreshCollectionStats", () => {
  beforeEach(() => {
    stub.execute.mockReset();
    stub.execute.mockResolvedValue({ rows: [] });
  });

  it("analyzes collection_items after a bulk write", async () => {
    await refreshCollectionStats(BULK_WRITE_ROWS);
    expect(stub.execute).toHaveBeenCalledTimes(1);
    expect(statement().toLowerCase()).toContain("analyze collection_items");
  });

  it("leaves a small write to autovacuum", async () => {
    await refreshCollectionStats(BULK_WRITE_ROWS - 1);
    expect(stub.execute).not.toHaveBeenCalled();
  });

  it("analyzes an upload of any size", async () => {
    await analyzeCollectionItems();
    expect(stub.execute).toHaveBeenCalledTimes(1);
  });

  it("never fails the write it follows", async () => {
    stub.execute.mockRejectedValueOnce(new Error("permission denied"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(refreshCollectionStats(5000)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

// The fix is the call at each bulk write path: a unit test of the helper alone stays green when a call is deleted.
describe("bulk write paths refresh the statistics", () => {
  const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  it("replaceCollection (upload confirm) calls it", () => {
    expect(source("./import.ts")).toMatch(/await analyzeCollectionItems\(\)/);
  });
  it("applyCollectionChange calls it after its transaction", () => {
    expect(source("./write.ts")).toMatch(/status === "applied" && !opts\.dryRun\) \{\s+if \(change\.kind === "replace"\) await analyzeCollectionItems\(\);\s+else await refreshCollectionStats\(/);
  });
});
