// Fork B: with a friend seated, the decks step's Next holds until your seat has a deck, since a friends table's Log is
// a game row on your own deck (`logGameHref`). Guests-only tables, and a viewer with no decks to pick, are not held.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { named } from "../../lib/person-name/mint";
import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { trackerCopy } from "../../lib/copy/tracker";
import { WhoSheet, type SeatPick, type SheetDeck, type SheetFriend } from "./who-sheet";

afterEach(cleanup);

const MINE: SheetDeck = { deckId: "d-mine", name: named("Thopter Factory"), commanderName: "Sai, Master Thopterist", artCropUri: null };
const FRIEND: SheetFriend = { publicId: "f-1", displayName: named("Colin"), art: null, decks: [], start: null };

function open(initial: SeatPick[], decks: SheetDeck[] = [MINE]) {
  const onDone = vi.fn(async () => "done" as const);
  render(<WhoSheet decks={decks} start={null} friends={[FRIEND]} initial={initial} onClose={() => {}} onDone={onDone} />);
  fireEvent.click(screen.getByTestId("who-next"));
  return onDone;
}

describe("WhoSheet · your seat needs a deck when a friend is seated", () => {
  it("holds Next and says why while your seat has no deck", async () => {
    const onDone = open([{ kind: "you", deck: null }, { kind: "friend", publicId: "f-1", deck: null }]);
    const done = screen.getByTestId("who-done");
    expect(done.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByTestId("who-needs-deck").textContent).toBe(trackerCopy.entry.needsDeck);
    await act(async () => fireEvent.click(done));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("lets Next through once your seat has a deck", async () => {
    const onDone = open([{ kind: "you", deck: "d-mine" }, { kind: "friend", publicId: "f-1", deck: null }]);
    const done = screen.getByTestId("who-done");
    expect(done.getAttribute("aria-disabled")).toBeNull();
    expect(screen.queryByTestId("who-needs-deck")).toBeNull();
    await act(async () => fireEvent.click(done));
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("does not hold a guests-only table", async () => {
    const onDone = open([{ kind: "you", deck: null }, { kind: "guest", key: "guest-1", name: "Sam" }]);
    expect(screen.getByTestId("who-done").getAttribute("aria-disabled")).toBeNull();
    await act(async () => fireEvent.click(screen.getByTestId("who-done")));
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("does not hold a viewer with no decks to pick", async () => {
    const onDone = open([{ kind: "you", deck: null }, { kind: "friend", publicId: "f-1", deck: null }], []);
    expect(screen.getByTestId("who-done").getAttribute("aria-disabled")).toBeNull();
    await act(async () => fireEvent.click(screen.getByTestId("who-done")));
    expect(onDone).toHaveBeenCalledOnce();
  });
});

describe("WhoSheet · Play as a pod", () => {
  const MEMBER = (n: number, you = false) => ({ publicId: you ? "you-id" : `m-${n}`, displayName: named(`Member ${n}`), isYou: you, art: null });
  const pod = (id: string, size: number) => ({ id, name: named(`Pod ${id}`), members: Array.from({ length: size }, (_, i) => MEMBER(i, i === 0)) });
  const friends: SheetFriend[] = [1, 2].map((n) => ({ publicId: `m-${n}`, displayName: named(`Member ${n}`), art: null, decks: [], start: null }));

  function render_(pods: ReturnType<typeof pod>[], onPod = vi.fn(async () => "done" as const)) {
    render(<WhoSheet decks={[]} start={null} friends={friends} pods={pods} onClose={() => {}} onDone={async () => "done"} onPod={onPod} />);
    return onPod;
  }

  it("draws no row without pods", () => {
    render_([]);
    expect(screen.queryByTestId("who-pods")).toBeNull();
  });

  it("a pressed chip seats the pod's friends, names the pod in the note and sends Next to the table", async () => {
    const onPod = render_([pod("a", 3)]);
    const chip = screen.getByTestId("who-pod");
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(chip);
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("who-pod-note").textContent).toContain("Pod a");
    expect(screen.getByTestId("who-pod-next").textContent).toBe(trackerCopy.entry.podNext);
    expect(screen.queryByTestId("who-next")).toBeNull();
    await act(async () => fireEvent.click(screen.getByTestId("who-pod-next")));
    expect(onPod).toHaveBeenCalledWith("a");
  });

  it("a pod of seven stays tappable and goes straight to its table", async () => {
    const onPod = render_([pod("big", 7)]);
    fireEvent.click(screen.getByTestId("who-pod"));
    await act(async () => fireEvent.click(screen.getByTestId("who-pod-next")));
    expect(onPod).toHaveBeenCalledWith("big");
  });

  it("pressing the chip again leaves the pod", () => {
    render_([pod("a", 3)]);
    const chip = screen.getByTestId("who-pod");
    fireEvent.click(chip);
    fireEvent.click(chip);
    expect(screen.queryByTestId("who-pod-note")).toBeNull();
    expect(screen.getByTestId("who-next")).toBeTruthy();
  });

  it("toggling a friend's tile leaves the pod, so the table is set for the edited seats", () => {
    render_([pod("a", 3)]);
    const chip = screen.getByTestId("who-pod");
    fireEvent.click(chip);
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("checkbox", { name: /Member 1/ }));
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByTestId("who-pod-note")).toBeNull();
    expect(screen.queryByTestId("who-pod-next")).toBeNull();
    expect(screen.getByTestId("who-next")).toBeTruthy();
  });

  it("shows a refused table as the sheet's own failure", async () => {
    render_([pod("a", 3)], vi.fn(async () => "occupied" as never));
    fireEvent.click(screen.getByTestId("who-pod"));
    await act(async () => fireEvent.click(screen.getByTestId("who-pod-next")));
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});

// S1: one steady size on every screen. The phone is the picker's tall height, the desktop a fixed min(640px, 80dvh).
describe("WhoSheet · one steady size", () => {
  const STEADY = "md:h-[min(640px,80dvh)]";
  const dialog = () => screen.getByRole("dialog").className;

  it("draws the players, decks and deck-list screens at the steady height", () => {
    const onDone = vi.fn(async () => "done" as const);
    render(<WhoSheet decks={[MINE]} start={null} friends={[FRIEND]} initial={[{ kind: "you", deck: null }, { kind: "friend", publicId: "f-1", deck: null }]} onClose={() => {}} onDone={onDone} />);
    expect(dialog()).toContain(STEADY);
    expect(dialog()).toContain("max-md:h-[calc(var(--vv-h,100dvh)*0.86)]");
    fireEvent.click(screen.getByTestId("who-next"));
    expect(screen.getByTestId("who-decks")).toBeTruthy();
    expect(dialog()).toContain(STEADY);
    // A seat's own deck list is the third screen: one tap on the first seat's row opens it.
    fireEvent.click(screen.getByTestId("who-decks").querySelector("button")!);
    expect(screen.getByRole("heading", { name: ruleZeroCopy.setup.yourDecksTitle })).toBeTruthy();
    expect(dialog()).toContain(STEADY);
    expect(dialog()).toContain("max-md:h-[calc(var(--vv-h,100dvh)*0.86)]");
  });
});

describe("WhoSheet · Start a new game", () => {
  const HELD = { deckId: "", name: named("Slivers"), commanderName: "Sliver Overlord", artCropUri: null };
  const LISTED: SheetFriend = { ...FRIEND, decks: [{ deckId: "d-f", name: named("Elves"), commanderName: "Ezuri", artCropUri: null }], held: HELD };
  const picks: SeatPick[] = [{ kind: "you", deck: "d-mine" }, { kind: "friend", publicId: "f-1", deck: null }];
  const sheet = (over: object = {}, onDone = vi.fn(async () => "done" as const)) => (
    <WhoSheet newGame decks={[MINE]} start={null} friends={[LISTED]} initial={picks} onClose={() => {}} onDone={onDone} {...over} />
  );

  it("opens on the decks, with the deck a friend sits on, and never offers to take it away", async () => {
    const onDone = vi.fn(async () => "done" as const);
    render(sheet({}, onDone));
    expect(screen.getByTestId("who-decks").textContent).toContain("Slivers");
    fireEvent.click(screen.getByText("Slivers"));
    expect(screen.queryByText(trackerCopy.entry.noDeck)).toBeNull();
    fireEvent.click(screen.getByText("Elves"));
    await act(async () => fireEvent.click(screen.getByTestId("who-done")));
    expect(onDone).toHaveBeenCalledWith([picks[0], { kind: "friend", publicId: "f-1", deck: "d-f" }]);
  });

  it("holds Next on the seats' shapes until the table is read, then starts from it", () => {
    const { rerender } = render(sheet({ loading: true, rows: 4, friends: [], initial: undefined }));
    expect(screen.getByTestId("who-done").getAttribute("aria-disabled")).toBe("true");
    expect(screen.queryByTestId("who-decks")).toBeNull();
    rerender(sheet());
    expect(screen.getByTestId("who-done").getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByTestId("who-decks").textContent).toContain("Slivers");
  });

  it("offers no way to the players when someone else set the table", () => {
    const { rerender } = render(sheet());
    expect(screen.getByRole("button", { name: ruleZeroCopy.setup.back })).toBeTruthy();
    rerender(sheet({ locked: true }));
    expect(screen.queryByRole("button", { name: ruleZeroCopy.setup.back })).toBeNull();
  });
});
