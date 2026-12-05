// /friends/table/[id] (Rule 0 PR 3): not found for a table the reader is not seated at; the
// open table draws the read, and a table whose night has ended draws the expired page (L4, H3).
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TABLES } from "../../../../lib/social/rule-zero-fixtures";

const m = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  loadTable: vi.fn(),
  loadClosedTable: vi.fn(),
  markSeatNoticeSeen: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("../result-actions", () => ({ gameLoggedAction: async () => null }));
vi.mock("../actions", () => ({ markTableSeen: async () => true, markSeatNoticeSeenAction: async () => true }));
vi.mock("../../../../lib/auth", () => ({ requireUserId: m.requireUserId }));
vi.mock("../../../../lib/social/rule-zero-notice", () => ({ markSeatNoticeSeen: m.markSeatNoticeSeen }));
vi.mock("../../../../lib/social/rule-zero-table", () => ({ loadTable: m.loadTable, loadClosedTable: m.loadClosedTable }));

import TablePage from "./page";
import { named } from "../../../../lib/person-name/mint";
import { ruleZeroCopy } from "../../../../lib/copy/rule-zero";
import { socialCopy } from "../../../../lib/copy/social";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const page = async (query: Record<string, string> = {}) => render(await TablePage({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve(query) }));

beforeEach(() => {
  vi.clearAllMocks();
  m.requireUserId.mockResolvedValue("user_viewer");
  m.loadTable.mockResolvedValue(null);
  m.loadClosedTable.mockResolvedValue(null);
});

describe("TablePage", () => {
  it("is not found for a table the reader is not seated at, open or closed", async () => {
    await expect(page()).rejects.toThrow("NOT_FOUND");
    expect(m.loadTable).toHaveBeenCalledWith("user_viewer", ID);
    expect(m.loadClosedTable).toHaveBeenCalledWith("user_viewer", ID);
  });

  it("draws the open table's read and seats, and reads no closed table", async () => {
    m.loadTable.mockResolvedValue(TABLES.T2);
    await page();
    expect(screen.getByTestId("table-body")).toBeInTheDocument();
    expect(screen.getAllByTestId("table-seat")).toHaveLength(4);
    expect(m.loadClosedTable).not.toHaveBeenCalled();
  });

  it("draws ‹ Home on the back row only for ?from=home, else ‹ Friends (D10 G3)", async () => {
    m.loadTable.mockResolvedValue(TABLES.T2);
    const { unmount } = await page({ from: "home" });
    expect(screen.getAllByRole("link", { name: ruleZeroCopy.page.backHome }).every((a) => a.getAttribute("href") === "/")).toBe(true);
    unmount();
    await page({ from: "elsewhere" });
    expect(screen.queryByRole("link", { name: ruleZeroCopy.page.backHome })).toBeNull();
    expect(screen.getAllByRole("link", { name: socialCopy.friendPage.back }).length).toBeGreaterThan(0);
  });

  it("writes nothing while rendering: the seat notice is marked seen by TableLive, not by the GET", async () => {
    m.loadTable.mockResolvedValue(TABLES.T2);
    await page();
    expect(m.markSeatNoticeSeen).not.toHaveBeenCalled();
    expect(screen.getByTestId("table-body")).toBeInTheDocument();
  });

  it("draws the expired page when the night has ended", async () => {
    m.loadClosedTable.mockResolvedValue({ tableId: ID, viewerDeckId: null, podName: named("Thursday night"), setBy: named("Colin"), how: { kind: "morning", at: new Date("2026-10-17T11:00:00Z") }, faces: [{ name: named("Colin"), artCropUri: null }], games: [], viewerDeckName: null, pastKept: false, endedAt: new Date("2026-10-17T11:00:00Z") });
    await page();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(ruleZeroCopy.expired.title);
    expect(screen.getByText(/Thursday night’s table closed at 6 am, at least 4 hours after Colin set it/)).toBeInTheDocument();
  });

  it("draws the method tags on the read's provenance sheet", async () => {
    m.loadTable.mockResolvedValue(TABLES.T1);
    await page();
    fireEvent.click(screen.getByRole("button", { name: /How we make these decisions/ }));
    const sheet = screen.getByRole("dialog", { name: /How we make these decisions/ });
    expect(sheet.querySelectorAll("[data-method]").length).toBeGreaterThan(0);
  });
});
