// QuickPlay's mount (#3567): a logged game is set aside on a fresh Start and kept on a reload, and `?from=` leaves the
// address bar once read, so a reload is never a fresh Start.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Game } from "../../lib/tracker/engine";
import { playTableId } from "../../lib/tracker/storage";
import { mirrorUrl } from "../../lib/url/mirror";
import { QuickPlay } from "./quick-play";

vi.mock("../../app/friends/table/setup-actions", () => ({ closeTableAction: vi.fn(), loadFriendsTableAction: vi.fn(), setFriendsTableAction: vi.fn() }));
vi.mock("../../app/friends/table/result-actions", () => ({ saveTableResultAction: vi.fn(async () => ({ ok: true })), undoTableResultAction: vi.fn(), gameLoggedAction: vi.fn(async () => null) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock("../../lib/url/mirror", () => ({ mirrorUrl: vi.fn() }));
const h = vi.hoisted(() => ({ go: vi.fn(), sheet: null as null | { newGame?: boolean; initial?: unknown[]; onClose: () => void; onDone: (p: unknown[]) => Promise<unknown> } }));
vi.mock("./play-surface", () => ({ PlaySurface: (p: { onNewGame: (go: () => void) => void }) => <button onClick={() => p.onNewGame(h.go)}>new game</button> }));
vi.mock("./who-sheet", () => ({
  WhoSheet: (p: NonNullable<typeof h.sheet>) => {
    h.sheet = p;
    return <div data-testid="who" />;
  },
}));

const MARKER = "0123456789abcdef";
const KEY = `the99.tracker.${playTableId(MARKER)}`;
const seats = [{ seat: 0, you: true, name: "Hugh", art: null, partnerArt: null, commander: "Sai", partner: null, deck: "Sai", deckId: "d1" }];
const logged: Game = {
  config: { tableId: playTableId(MARKER), startingLife: 40, seats: [{ seat: 0, commanders: 1 }, { seat: 1, commanders: 1 }], first: 0, layout: "phone-2", startedAt: 0, snapshot: { players: seats as never, roster: "" } },
  log: [{ t: "life", seat: 1, delta: -40 }],
  endedAt: 1,
  loggedAt: 2,
};

const open = async (from: "home" | "direct") => {
  render(<QuickPlay marker={MARKER} decks={[]} start={null} from={from} />);
  await act(async () => {});
};

beforeEach(() => {
  window.localStorage.setItem(KEY, JSON.stringify({ v: 1, game: logged, expiresAt: Date.now() + 3_600_000 }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("QuickPlay mount", () => {
  it("sets a logged game aside on a Start from Home, and takes ?from= off the address bar", async () => {
    window.history.replaceState(null, "", "/play?from=home");
    await open("home");
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(vi.mocked(mirrorUrl)).toHaveBeenCalledTimes(1);
    expect(new URL(vi.mocked(mirrorUrl).mock.calls[0][0] as URL).searchParams.has("from")).toBe(false);
  });

  it("keeps a logged game on a reload (a direct open)", async () => {
    window.history.replaceState(null, "", "/play");
    await open("direct");
    expect(window.localStorage.getItem(KEY)).not.toBeNull();
    expect(vi.mocked(mirrorUrl)).not.toHaveBeenCalled();
  });
});

describe("QuickPlay Start a new game", () => {
  it("opens Who's playing on the last game's seats and keeps that game until Next", async () => {
    await open("direct");
    fireEvent.click(screen.getByRole("button", { name: "new game" }));
    expect(h.sheet).toMatchObject({ newGame: true, initial: [{ kind: "you" }] });
    act(() => h.sheet!.onClose());
    expect(screen.queryByTestId("who")).toBeNull();
    expect(window.localStorage.getItem(KEY)).not.toBeNull();
    expect(h.go).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "new game" }));
    await act(async () => {
      await h.sheet!.onDone([{ kind: "you", deck: null }, { kind: "guest", key: "guest-1", name: "Sam" }]);
    });
    expect(h.go).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(screen.queryByTestId("who")).toBeNull();
  });
});
