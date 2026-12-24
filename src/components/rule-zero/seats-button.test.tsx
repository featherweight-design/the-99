// The setter's Seats on a friends table (D10 addendum, G3/E4): it reopens Who's playing with the picks and the guests kept
// on this device, and Done reseats through the Home start's own `seatTable`, keeping or dropping the guests with the table.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  refresh: vi.fn(),
  seats: vi.fn(),
  setup: vi.fn(),
  seatTable: vi.fn(),
  done: null as null | ((picks: unknown[]) => Promise<unknown>),
  initial: undefined as undefined | unknown[],
  loading: false as boolean | undefined,
  retry: undefined as undefined | (() => void),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: m.refresh }) }));
vi.mock("../../app/friends/table/setup-actions", () => ({ loadTableSetupAction: m.setup, loadFriendsTableSeatsAction: m.seats, reseatTableAction: vi.fn() }));
vi.mock("../tracker/quick-play", () => ({ seatTable: m.seatTable }));
vi.mock("../tracker/who-sheet", () => ({
  WhoSheet: (p: { initial?: unknown[]; loading?: boolean; onRetry?: () => void; onDone: (picks: unknown[]) => Promise<unknown> }) => {
    m.initial = p.initial;
    m.loading = p.loading;
    m.retry = p.onRetry;
    m.done = p.onDone;
    return <div data-testid="who-sheet" />;
  },
}));

import { ruleZeroCopy as copy } from "../../lib/copy/rule-zero";
import { readTableGuests, writeTableGuests } from "../../lib/tracker/table-guests";
import { SeatsButton } from "./seats-button";

const FAR = Date.now() + 3_600_000;
const SETUP = { decks: [], friends: [], ownArt: null, picks: [{ kind: "you" as const, deck: null }] };

beforeEach(() => {
  localStorage.clear();
  m.seats.mockResolvedValue(SETUP);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  m.loading = undefined;
  m.retry = undefined;
});

describe("SeatsButton on a friends table", () => {
  it("reopens Who's playing with the table's picks and this device's guests, never the pod setup", async () => {
    writeTableGuests("t1", [{ key: "g1", name: "Sam" }], FAR);
    render(<SeatsButton tableId="t1" friendsTable />);
    fireEvent.click(screen.getByRole("button", { name: copy.page.seats }));
    await waitFor(() => expect(m.loading).toBe(false));
    expect(m.setup).not.toHaveBeenCalled();
    expect(m.initial).toEqual([SETUP.picks[0], { kind: "guest", key: "g1", name: "Sam" }]);
  });

  it("Done reseats the same table, keeps the guests and redraws the page", async () => {
    m.seatTable.mockResolvedValue({ kind: "done", table: { id: "t1" } });
    render(<SeatsButton tableId="t1" friendsTable />);
    fireEvent.click(screen.getByRole("button", { name: copy.page.seats }));
    await waitFor(() => expect(m.loading).toBe(false));
    await m.done!([{ kind: "you", deck: null }, { kind: "guest", key: "g2", name: "Ana" }]);
    expect(m.seatTable.mock.calls[0][1]).toMatchObject({ table: "t1" });
    await waitFor(() => expect(m.refresh).toHaveBeenCalled());
    expect(readTableGuests("t1")).toEqual([{ key: "g2", name: "Ana" }]);
  });

  it("dropping every friend closes the table, so its guests go with it", async () => {
    writeTableGuests("t1", [{ key: "g1", name: "Sam" }], FAR);
    m.seatTable.mockResolvedValue({ kind: "done", table: null });
    render(<SeatsButton tableId="t1" friendsTable />);
    fireEvent.click(screen.getByRole("button", { name: copy.page.seats }));
    await waitFor(() => expect(m.loading).toBe(false));
    await m.done!([{ kind: "you", deck: null }, { kind: "guest", key: "g1", name: "Sam" }]);
    expect(readTableGuests("t1")).toEqual([]);
  });

  it("opens at the press on its loading rows, before the table's seats are read", async () => {
    m.seats.mockReturnValue(new Promise(() => {}));
    render(<SeatsButton tableId="t1" friendsTable />);
    fireEvent.click(screen.getByRole("button", { name: copy.page.seats }));
    expect(screen.getByTestId("who-sheet")).toBeTruthy();
    expect(m.loading).toBe(true);
    expect(m.retry).toBeUndefined();
  });

  it("a read that fails keeps the sheet open with its retry, and the retry fills it", async () => {
    m.seats.mockRejectedValueOnce(new Error("offline"));
    render(<SeatsButton tableId="t1" friendsTable />);
    fireEvent.click(screen.getByRole("button", { name: copy.page.seats }));
    await waitFor(() => expect(m.retry).toBeTruthy());
    expect(screen.getByTestId("who-sheet")).toBeTruthy();
    act(() => m.retry!());
    await waitFor(() => expect(m.loading).toBe(false));
  });

  it("a table that closed meanwhile redraws the page instead of opening the sheet", async () => {
    m.seats.mockResolvedValue(null);
    render(<SeatsButton tableId="t1" friendsTable />);
    fireEvent.click(screen.getByRole("button", { name: copy.page.seats }));
    await waitFor(() => expect(m.refresh).toHaveBeenCalled());
    expect(screen.queryByTestId("who-sheet")).toBeNull();
  });
});
