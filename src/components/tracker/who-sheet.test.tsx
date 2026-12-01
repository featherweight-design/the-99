// Fork B: with a friend seated, the decks step's Next holds until your seat has a deck, since a friends table's Log is
// a game row on your own deck (`logGameHref`). Guests-only tables, and a viewer with no decks to pick, are not held.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { named } from "../../lib/person-name/mint";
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
