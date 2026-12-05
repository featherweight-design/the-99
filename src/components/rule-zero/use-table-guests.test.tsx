// A table already drawn re-reads its guests when this device rewrites them (a reseat keeps the table id).
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { writeTableGuests } from "../../lib/tracker/table-guests";
import { useTableGuests } from "./use-table-guests";

describe("useTableGuests", () => {
  beforeEach(() => localStorage.clear());

  it("reads the stored guests after mount", () => {
    writeTableGuests("t1", [{ key: "g1", name: "Sam" }], Date.now() + 3_600_000);
    const { result } = renderHook(() => useTableGuests("t1"));
    expect(result.current.map((g) => g.name)).toEqual(["Sam"]);
  });

  it("re-reads when the guests are rewritten under the same table id", () => {
    const { result } = renderHook(() => useTableGuests("t1"));
    expect(result.current).toEqual([]);
    act(() => writeTableGuests("t1", [{ key: "g2", name: "Rae" }], Date.now() + 3_600_000));
    expect(result.current.map((g) => g.name)).toEqual(["Rae"]);
    act(() => writeTableGuests("t1", [], 0));
    expect(result.current).toEqual([]);
  });
});
