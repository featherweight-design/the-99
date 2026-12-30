// Rules in the life tracker (the stack guide), on the real play surface: behind its switch, its own Undo, and a stack that is
// still there when it opens again.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stackGuideCopy as copy } from "../../lib/copy/stack-guide";
import { trackerCopy } from "../../lib/copy/tracker";
import { named } from "../../lib/person-name/mint";
import type { Game } from "../../lib/tracker/engine";
import type { PlaySeat } from "../../lib/tracker/seat";
import type { StackCard } from "../../lib/rules/stack-card";
import { PlaySurface } from "./play-surface";
import { StackExampleBox } from "./stack-guide";

vi.mock("../../app/friends/table/result-actions", () => ({
  saveTableResultAction: vi.fn(async () => ({ ok: true })),
  undoTableResultAction: vi.fn(async () => ({ result: "undone" })),
  gameLoggedAction: vi.fn(async () => null),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const seat = (n: number, name: PlaySeat["name"], you = false): PlaySeat => ({ seat: n, you, name, art: null, partnerArt: null, commander: "", partner: null, deck: null });
const seats = [seat(0, "Sam", true), seat(1, named("Ana"))];
const game: Game = {
  config: { tableId: "t1", startingLife: 40, seats: [{ seat: 0, commanders: 1 }, { seat: 1, commanders: 1 }], first: 0, layout: "phone-2", startedAt: 0, snapshot: { players: seats, roster: "r" } },
  log: [],
};
const grip: StackCard = { name: "Krosan Grip", art: null, counters: false, permanent: false, splitSecond: true };
const search = vi.fn(async (): Promise<StackCard[]> => [grip]);
const tap = (id: string) => fireEvent.click(screen.getByTestId(id));

async function play(on = true) {
  render(<PlaySurface tableId="t1" roster="r" expiresAt={Date.now() + 3_600_000} seats={seats} backHref="/" logHref={null} podName="" stackSearch={on ? search : undefined} />);
  await act(async () => {});
}
const open = () => { tap("strip-menu"); tap("strip-menu-rules"); };

beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  window.localStorage.setItem("the99.tracker.t1", JSON.stringify({ v: 1, game, expiresAt: Date.now() + 3_600_000 }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.useRealTimers();
});

describe("the stack guide in the tracker", () => {
  it("has no row in the Menu while its switch is off", async () => {
    await play(false);
    tap("strip-menu");
    expect(screen.queryByTestId("strip-menu-rules")).toBeNull();
  });

  it("follows a spell, a pass and everyone passing, and says who acts", async () => {
    await play();
    open();
    tap("stack-begin");
    tap("stack-put");
    const holder = () => screen.getByTestId("stack-holder");
    expect(holder().textContent).toBe("You have priority");
    tap("stack-pass");
    expect(holder().textContent).toBe("Ana has priority");
    expect(holder().querySelector(".ph-no-capture")?.textContent).toContain("Ana");
    tap("stack-everyone");
    expect(screen.getByTestId("stack-resolved").textContent).toContain("Your spell resolves");
  });

  it("keeps the stack when it closes, and its Undo never touches a life total", async () => {
    await play();
    open();
    tap("stack-begin");
    tap("stack-put");
    fireEvent.click(screen.getByRole("button", { name: copy.close }));
    expect(screen.queryByTestId("stack-guide")).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId("strip-menu"));
    open();
    expect(screen.getByTestId("stack-pile").children).toHaveLength(1);
    tap("stack-undo");
    expect(screen.queryByTestId("stack-pile")).toBeNull();
    expect((screen.getByTestId("stack-undo") as HTMLButtonElement).disabled).toBe(true);
    expect(JSON.parse(window.localStorage.getItem("the99.tracker.t1")!).game.log).toEqual([]);
  });

  it("takes split second from a found card, and only lets triggers join it", async () => {
    await play();
    open();
    tap("stack-begin");
    fireEvent.change(screen.getByTestId("stack-name"), { target: { value: "krosan" } });
    expect(search).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(200); });
    fireEvent.click(screen.getByRole("button", { name: grip.name }));
    tap("stack-put");
    expect(screen.getByText("Krosan Grip has split second. Until it resolves, players can only add triggers and tap for mana.")).toBeTruthy();
    tap("stack-respond");
    expect((screen.getByRole("radio", { name: copy.add.kinds.spell }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("radio", { name: copy.add.kinds.trigger }).getAttribute("aria-checked")).toBe("true");
  });

  it("takes a typed name with no signal", async () => {
    search.mockRejectedValueOnce(new TypeError("offline"));
    await play();
    open();
    tap("stack-begin");
    fireEvent.change(screen.getByTestId("stack-name"), { target: { value: "Goblin token" } });
    await act(async () => { vi.advanceTimersByTime(200); });
    fireEvent.click(screen.getByText(copy.add.use("Goblin token")));
    tap("stack-put");
    expect(within(screen.getByTestId("stack-pile")).getByText("Goblin token")).toBeTruthy();
  });

  it("asks a player with two triggers for their order, top first", async () => {
    await play();
    open();
    tap("stack-begin");
    const add = (name: string) => {
      fireEvent.click(screen.getByRole("radio", { name: copy.add.kinds.trigger }));
      fireEvent.change(screen.getByTestId("stack-name"), { target: { value: name } });
    };
    add("One");
    tap("stack-more");
    add("Two");
    tap("stack-put");
    fireEvent.click(screen.getByRole("button", { name: "Move One up" }));
    tap("stack-ordered");
    expect([...screen.getByTestId("stack-pile").children].map((x) => x.textContent)).toEqual([expect.stringContaining("One"), expect.stringContaining("Two")]);
  });

  it("closes on Escape and names itself in What’s what", async () => {
    await play();
    open();
    fireEvent.keyDown(screen.getByTestId("stack-guide"), { key: "Escape" });
    expect(screen.queryByTestId("stack-guide")).toBeNull();
    expect(trackerCopy.whatsWhat.menuRules[0]).toBe(trackerCopy.whatsWhat.menu[0]);
  });
});

describe("the example", () => {
  it("plays each pass in turn, then rests on what happened", () => {
    render(<StackExampleBox />);
    tap("example-next");
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      seen.push(screen.getByTestId("stack-holder").textContent!);
      act(() => { vi.advanceTimersByTime(1100); });
    }
    expect(seen).toEqual(["Ana has priority", "Ben has priority", "Cal has priority", "You have priority", "You have priority", "You have priority"]);
    expect(screen.getByTestId("stack-pile").children).toHaveLength(2);
  });
});
