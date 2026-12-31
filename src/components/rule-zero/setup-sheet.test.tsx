// Rule 0's setup (plan PR 5; boards U1 to U4, V1 to V3): who's playing, 2 to 8, a deck for each seat, a friend's
// decks, and what `Set the table` and `Seats` send. The server re-checks every ask (`setTable`, `reseatTable`); these
// pin what the sheet asks for and what it never offers.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { trackerCopy } from "../../lib/copy/tracker";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import type { SetupMember } from "../../lib/social/rule-zero";
import { SetupSheet, type SetupData } from "./setup-sheet";
import { ART_CROP_TRIM } from "../ui/art-crop-trim";
import { socialCopy } from "../../lib/copy/social";

/** An art_crop img trimmed by `ART_CROP_TRIM`: its box is the size container and the img is lifted by the shared lift. */
const expectTrimmed = (img: HTMLImageElement) => {
  expect(img.parentElement).toHaveClass(ART_CROP_TRIM.box);
  expect(img.style.marginTop.replace(/\s/g, "")).toBe(String(ART_CROP_TRIM.img.marginTop).replace(/\s/g, ""));
  expect(img.style.alignSelf).toBe("flex-start");
};
const imgOf = (src: string) => document.querySelector<HTMLImageElement>(`img[src="${src}"]`)!;

const c = ruleZeroCopy.setup;
afterEach(cleanup);

const deck = (deckId: string, name: string, own = false) => ({ deckId, name: own ? name : named(name), commanderName: `${name} commander`, artCropUri: null });
const member = (publicId: string, displayName: string, kind: SetupMember["kind"], decks = [] as ReturnType<typeof deck>[], over: Partial<SetupMember> = {}): SetupMember => ({
  publicId, displayName: kind === "you" ? displayName : named(displayName), commander: null, kind, isOwner: false, decks, start: decks[0]?.deckId ?? null, ...over,
});

const YOU = member("p-you", "Hugh", "you", [deck("d-y1", "Ghalta Stompy", true), deck("d-y2", "Other", true)]);
const COLIN = member("p-colin", "Colin", "hasDecks", [deck("d-c1", "Zimone Combo")], { isOwner: true });
const PETER = member("p-peter", "Peter", "hasDecks", [deck("d-p1", "Giada Angels"), deck("d-p2", "Miku Tokens")], { start: null });
const MAX = member("p-max", "Max", "picksOwn");
const CHRIS = member("p-chris", "Chris", "noDecks");
const SETUP: SetupData = { podId: "pod", podName: named("Thursday night"), owner: named("Colin"), members: [YOU, COLIN, PETER, MAX, CHRIS] };

function open(over: Partial<Parameters<typeof SetupSheet>[0]> = {}) {
  const onSave = vi.fn(async () => ({ ok: true as const, tableId: "t" }));
  const onDone = vi.fn();
  render(<SetupSheet setup={SETUP} onClose={() => {}} onSave={onSave} onDone={onDone} {...over} />);
  return { onSave, onDone };
}
const tile = (name: string | RegExp) => screen.getByRole("checkbox", { name });

describe("who's playing (U1, U2, V1)", () => {
  it("draws every member as a checkbox tile, You already in and held, Chris dimmed with no decks", () => {
    open();
    expect(screen.getByRole("dialog", { name: c.whoTitle })).toBeTruthy();
    expect(screen.getByText(plain(c.whoSub(named("Thursday night"))))).toBeTruthy();
    // Another reader's names are drawn marked, on the element holding each; the viewer's own is not.
    expect(screen.getByText(plain(c.whoSub(named("Thursday night")))).className).toContain("ph-no-capture");
    expect(Array.from(tile(/^Colin/).querySelectorAll(".ph-no-capture")).map((e) => e.textContent)).toContain("Colin");
    expect(tile(/^You/).querySelector(".ph-no-capture")).toBeNull();
    const you = tile(/^You/);
    expect(you.getAttribute("aria-checked")).toBe("true");
    expect(you.getAttribute("aria-disabled")).toBe("true");
    expect(tile(/^Colin/).textContent).toContain("owner");
    expect(tile(/^Max/).textContent).toContain(socialCopy.pods.notFriendTag);
    expect(tile(/^Max/).textContent).toContain(c.picksOwn);
    const chris = tile(/^Chris/);
    expect(chris.getAttribute("aria-disabled")).toBe("true");
    expect(chris.textContent).toContain(c.noDecks);
    fireEvent.click(chris);
    expect(chris.getAttribute("aria-checked")).toBe("false");
    expect(tile(/^You/).textContent).toContain(c.decks(2));
  });

  it("holds Next under two seats, and says why", () => {
    open();
    expect(screen.getByText(c.count(1))).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(c.tooFew);
    const next = screen.getByRole("button", { name: c.next });
    expect(next.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(next);
    expect(screen.queryByText(c.decksTitle)).toBeNull();
    fireEvent.click(tile(/^Colin/));
    expect(screen.getByText(c.count(2))).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(next.getAttribute("aria-disabled")).toBeNull();
  });

  it("holds the unseated tiles at eight", () => {
    const many = Array.from({ length: 8 }, (_, i) => member(`p-${i}`, `Friend ${i}`, "hasDecks", [deck(`d-${i}`, `Deck ${i}`)]));
    render(<SetupSheet setup={{ ...SETUP, members: [YOU, ...many] }} onClose={() => {}} onSave={vi.fn()} onDone={vi.fn()} />);
    for (let i = 0; i < 7; i++) fireEvent.click(tile(new RegExp(`^Friend ${i}`)));
    expect(screen.getByText(c.count(8))).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(c.tooMany);
    const last = tile(/^Friend 7/);
    expect(last.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(last);
    expect(last.getAttribute("aria-checked")).toBe("false");
  });

  it("draws the invite row only when it can open Invite someone new, naming the owner", () => {
    open();
    expect(screen.queryByText(c.inviteTitle)).toBeNull();
    cleanup();
    const onInvite = vi.fn();
    open({ onInvite });
    fireEvent.click(screen.getByText(c.inviteTitle));
    expect(onInvite).toHaveBeenCalled();
    expect(screen.getByText(plain(c.inviteBody(named("Colin"))))).toBeTruthy();
    expect(screen.getByText(plain(c.inviteBody(named("Colin")))).className).toContain("ph-no-capture");
  });
});

describe("a deck for each seat (U3, U4, V2, V3)", () => {
  function toDecks() {
    const out = open();
    for (const n of [/^Colin/, /^Peter/, /^Max/]) fireEvent.click(tile(n));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    return out;
  }

  it("rows each seat in order, a non-friend with no control and no decks listed", () => {
    toDecks();
    expect(screen.getByRole("dialog", { name: c.decksTitle })).toBeTruthy();
    const max = screen.getByText(plain(c.notFriendRow(named("Max")))).closest("button")!;
    expect(max.getAttribute("aria-disabled")).toBe("true");
    expect(within(max).getByText(c.notFriendSub)).toBeTruthy();
    expect(within(max).getByText(plain(c.notFriendRow(named("Max")))).className).toContain("ph-no-capture");
    const peter = screen.getByText(c.pick).closest("button")!;
    expect(within(peter).getByText(plain(c.leaveIt(named("Peter"))))).toBeTruthy();
    expect(screen.getByText("Ghalta Stompy")).toBeTruthy();
    expect(screen.getByText("Zimone Combo")).toBeTruthy();
  });

  it("opens a friend's decks by name and commander, and a pick returns to the seats", () => {
    toDecks();
    fireEvent.click(screen.getByText(c.pick).closest("button")!);
    const list = screen.getByRole("list", { name: plain(c.friendDecksList(named("Peter"))) });
    expect(list.className).toContain("ph-no-capture");
    expect(within(list).getAllByRole("button").map((o) => o.textContent)).toEqual([
      "Giada AngelsGiada Angels commander",
      "Miku TokensMiku Tokens commander",
      `?${plain(c.leaveItRow(named("Peter")))}${c.leaveItSub}`,
    ]);
    expect(screen.getByText(c.friendDecksFoot)).toBeTruthy();
    fireEvent.click(within(list).getByText("Miku Tokens"));
    expect(screen.getByRole("dialog", { name: c.decksTitle })).toBeTruthy();
    expect(screen.getByText("Miku Tokens")).toBeTruthy();
  });

  it("sends the seats in order, a non-friend's and a left seat with no deck", async () => {
    const { onSave, onDone } = toDecks();
    fireEvent.click(screen.getByRole("button", { name: c.set }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith("t"));
    expect(onSave).toHaveBeenCalledWith([
      { member: "p-you", deck: "d-y1" },
      { member: "p-colin", deck: "d-c1" },
      { member: "p-peter", deck: null },
      { member: "p-max", deck: null },
    ]);
  });

  it("keeps the sheet and the seats when the server refuses", async () => {
    const onSave = vi.fn(async () => ({ ok: false as const, reason: "refused" as const }));
    const onDone = vi.fn();
    render(<SetupSheet setup={SETUP} onClose={() => {}} onSave={onSave} onDone={onDone} />);
    fireEvent.click(tile(/^Colin/));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    fireEvent.click(screen.getByRole("button", { name: c.set }));
    expect((await screen.findByRole("alert")).textContent).toBe(c.failed);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(c.back) }));
    expect(tile(/^Colin/).getAttribute("aria-checked")).toBe("true");
  });
});

describe("your own seat with no deck", () => {
  it("says where you pick it, never 'You picks their own', and has no control", () => {
    const noDecks = { ...YOU, decks: [], start: null };
    render(<SetupSheet setup={{ ...SETUP, members: [noDecks, COLIN] }} onClose={() => {}} onSave={vi.fn()} onDone={vi.fn()} />);
    fireEvent.click(tile(/^Colin/));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    const row = screen.getByText(c.yourSeatWaits).closest("button")!;
    expect(row.getAttribute("aria-disabled")).toBe("true");
    expect(screen.queryByText(/You picks|leave it to You/)).toBeNull();
  });
});

describe("setup's art", () => {
  // A member's tile (SeatArt), a kept seat's deck and a deck in the picker all draw art_crops, which take ArtWash's top
  // trim (#2890).
  it("trims the top of a member's tile, a seat's deck and a picker deck", () => {
    const colin = member("p-colin", "Colin", "hasDecks", [], {
      isOwner: true, commander: { oracleId: "o", name: "Zimone", artCropUri: "https://x/colin-face.jpg" },
      decks: [{ ...deck("d-c1", "Zimone Combo"), artCropUri: "https://x/zimone-crop.jpg" }], start: "d-c1",
    });
    const max = member("p-max", "Max", "picksOwn");
    render(<SetupSheet setup={{ ...SETUP, tableId: "t", members: [YOU, colin, max, CHRIS],
      seated: [{ publicId: "p-max", deck: { name: named("Gisa Zombies"), commanderName: "Gisa", artCropUri: "https://x/gisa-crop.jpg" } }] }}
      onClose={() => {}} onSave={vi.fn(async () => ({ ok: true as const, tableId: "t" }))} onDone={vi.fn()} />);
    expectTrimmed(imgOf("https://x/colin-face.jpg"));
    fireEvent.click(tile(/^Colin/));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    expectTrimmed(imgOf("https://x/gisa-crop.jpg"));
    expectTrimmed(imgOf("https://x/zimone-crop.jpg"));
    fireEvent.click(screen.getByText("Zimone Combo").closest("button")!);
    for (const i of document.querySelectorAll<HTMLImageElement>('img[src="https://x/zimone-crop.jpg"]')) expectTrimmed(i);
  });
});

describe("Seats: the setter reopens setup with the seats kept", () => {
  const KEPT: SetupData = {
    ...SETUP,
    tableId: "t",
    seated: [
      { publicId: "p-max", deck: { name: named("Gisa Zombies"), commanderName: "Gisa", artCropUri: null } },
      { publicId: "p-you", deck: { name: "Ghalta Stompy", commanderName: "Ghalta", artCropUri: null } },
    ],
  };

  it("starts with the table's seats, keeps their order and their decks, and adds a new seat's pick", async () => {
    const onSave = vi.fn(async () => ({ ok: true as const, tableId: "t" }));
    render(<SetupSheet setup={KEPT} onClose={() => {}} onSave={onSave} onDone={vi.fn()} />);
    expect(screen.getByText(c.count(2))).toBeTruthy();
    fireEvent.click(tile(/^Colin/));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    // A kept seat shows the deck it sits with. A non-friend's has no control; the setter's own opens its picker.
    const gisa = screen.getByText("Gisa Zombies").closest("button")!;
    expect(gisa.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Ghalta Stompy").closest("button")!.getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByText("Zimone Combo").closest("button")!.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: c.set }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith([
      { member: "p-max", deck: null },
      { member: "p-you", deck: null },
      { member: "p-colin", deck: "d-c1" },
    ]);
  });

  // Hugh's report (2026-11-20): after a player was removed, pressing a staying seat's deck did nothing.
  it("re-picks a staying seat's deck after a player is removed, and sends only the re-pick", async () => {
    const onSave = vi.fn(async () => ({ ok: true as const, tableId: "t" }));
    const colinSat: SetupData = { ...KEPT, seated: [...KEPT.seated!, { publicId: "p-colin", deck: { name: named("Zimone Combo"), commanderName: "Zimone", artCropUri: null } }] };
    render(<SetupSheet setup={colinSat} onClose={() => {}} onSave={onSave} onDone={vi.fn()} />);
    fireEvent.click(tile(/^Max/));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    fireEvent.click(screen.getByText("Ghalta Stompy").closest("button")!);
    fireEvent.click(screen.getByText("Other").closest("button")!);
    fireEvent.click(screen.getByText("Zimone Combo").closest("button")!);
    // A staying seat's list has no "Leave it to": the seat already holds what leaving it means.
    expect(screen.queryByText(/^Leave it to/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(c.backToSeats) }));
    expect(screen.getByText("Other")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: c.set }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith([
      { member: "p-you", deck: "d-y2" },
      { member: "p-colin", deck: null },
    ]);
  });

  it("drops a re-pick when its player is taken off and put back", async () => {
    const onSave = vi.fn(async (_asks: unknown) => ({ ok: true as const, tableId: "t" }));
    const colinSat: SetupData = { ...KEPT, seated: [...KEPT.seated!, { publicId: "p-colin", deck: { name: named("Zimone Combo"), commanderName: "Zimone", artCropUri: null } }] };
    render(<SetupSheet setup={colinSat} onClose={() => {}} onSave={onSave} onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    fireEvent.click(screen.getByText("Zimone Combo").closest("button")!);
    fireEvent.click(screen.getByText("Zimone Combo").closest("button")!);
    fireEvent.click(screen.getByRole("button", { name: c.back }));
    fireEvent.click(tile(/^Colin/));
    fireEvent.click(tile(/^Colin/));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    fireEvent.click(screen.getByRole("button", { name: c.set }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toContainEqual({ member: "p-colin", deck: null });
  });
});

describe("a fresh setup over the one kept from earlier", () => {
  it("keeps what the reader chose, seats a new member's deck and lets go of what is gone", async () => {
    const onSave = vi.fn(async (_asks: unknown) => ({ ok: true as const, tableId: "t" }));
    const sheet = (setup: SetupData) => <SetupSheet setup={setup} onClose={() => {}} onSave={onSave} onDone={vi.fn()} />;
    const { rerender } = render(sheet(SETUP));
    fireEvent.click(tile(/^Colin/));
    fireEvent.click(tile(/^Max/));
    const ana = member("p-ana", "Ana", "hasDecks", [deck("d-a1", "Atraxa Counters")]);
    const colin = member("p-colin", "Colin", "hasDecks", [deck("d-c2", "Kinnan Ramp")]);
    rerender(sheet({ ...SETUP, members: [YOU, colin, ana] }));
    expect(tile(/^Colin/).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(tile(/^Ana/));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    fireEvent.click(screen.getByRole("button", { name: c.set }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toEqual([
      { member: "p-you", deck: "d-y1" },
      { member: "p-colin", deck: "d-c2" },
      { member: "p-ana", deck: "d-a1" },
    ]);
  });
});

describe("a fresh setup with too few players left", () => {
  it("goes back from the decks to who's playing, which says so", () => {
    const sheet = (setup: SetupData) => <SetupSheet setup={setup} onClose={() => {}} onSave={vi.fn()} onDone={vi.fn()} />;
    const { rerender } = render(sheet(SETUP));
    fireEvent.click(tile(/^Colin/));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    expect(screen.queryByRole("button", { name: c.next })).toBeNull();
    rerender(sheet({ ...SETUP, members: [YOU, PETER] }));
    expect(screen.getByRole("button", { name: c.next }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe(c.tooFew);
  });
});

describe("SetupSheet · one steady size", () => {
  const STEADY = "md:h-[min(640px,80dvh)]";
  const PHONE = "max-md:h-[calc(var(--vv-h,100dvh)*0.86)]";
  it("draws the players, decks and a member's deck-list screens at the steady height", () => {
    const colin = member("p-colin", "Colin", "hasDecks", [], { decks: [deck("d-c1", "Zimone Combo")], start: "d-c1" });
    render(<SetupSheet setup={{ ...SETUP, members: [YOU, colin] }} onClose={() => {}} onSave={vi.fn()} onDone={vi.fn()} />);
    const dialog = () => screen.getByRole("dialog").className;
    expect(dialog()).toContain(STEADY);
    expect(dialog()).toContain(PHONE);
    fireEvent.click(tile(/^Colin/));
    fireEvent.click(screen.getByRole("button", { name: c.next }));
    expect(dialog()).toContain(STEADY);
    expect(dialog()).toContain(PHONE);
    fireEvent.click(screen.getByText("Zimone Combo").closest("button")!);
    expect(dialog()).toContain(STEADY);
    expect(dialog()).toContain(PHONE);
  });
});

describe("Start a new game at a pod's table", () => {
  it("opens on the decks as shapes, holds Next until the table is read, and says where Next goes", async () => {
    const onSave = vi.fn(async () => ({ ok: true as const, tableId: "t" }));
    const sheet = (setup: SetupData | null) => <SetupSheet newGame rows={2} setup={setup} onClose={() => {}} onSave={onSave} onDone={() => {}} />;
    const { rerender } = render(sheet(null));
    const next = () => screen.getByRole("button", { name: trackerCopy.entry.set });
    expect(next()).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(next());
    expect(onSave).not.toHaveBeenCalled();
    rerender(sheet({ ...SETUP, tableId: "t" }));
    expect(next()).not.toHaveAttribute("aria-disabled");
    fireEvent.click(next());
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  });
});
