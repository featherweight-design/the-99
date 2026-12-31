// Rule 0's way in (plan PR 6; boards E1 to E3, F1 to F3): the pod card's last row and Home's table card.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), loadPodSetupAction: vi.fn(), setTableAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: m.push, refresh: m.refresh }) }));
vi.mock("../../app/friends/table/setup-actions", () => ({ loadPodSetupAction: m.loadPodSetupAction, setTableAction: m.setTableAction }));

import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import { noteReader } from "../../lib/session/session-reads";
import type { OpenTable } from "../../lib/social/rule-zero";
import { closesWhen } from "../../lib/social/when";
import { FriendInviteContext } from "../social/invite-context";
import { HomeTableCard } from "./home-table-card";
import { PodRuleZeroRow } from "./pod-row";

const e = ruleZeroCopy.entry;
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const NOW = new Date("2026-10-16T21:40:00Z");
const face = (displayName: string, you = false, art: string | null = null) => ({ displayName: you ? displayName : named(displayName), you, commander: art ? { oracleId: "o", name: "c", artCropUri: art } : null });
const TABLE: OpenTable = {
  tableId: "t1",
  podId: "p1",
  podName: named("Thursday night"),
  closesAt: new Date("2026-10-17T21:40:00Z"),
  setByYou: false,
  setterName: named("Colin"),
  yourDeck: "Ghalta Stompy",
  seats: [face("Hugh", true, "a.jpg"), face("Colin", false, "b.jpg"), face("Peter"), face("Max"), face("Chris"), face("Dee")],
};
// After hydration the close is in the reader's own zone, as the table page draws it.
const CLOSES = closesWhen(TABLE.closesAt, NOW);

describe("the pod row (E1, E2, F1, F2)", () => {
  it("is Rule 0 check with no open table, and opens setup for this pod", async () => {
    m.loadPodSetupAction.mockResolvedValue({ setup: { podId: "p1", podName: named("Thursday night"), owner: null, members: [] }, invites: false });
    render(<PodRuleZeroRow podId="p1" table={null} now={NOW} />);
    const row = screen.getByTestId("pod-rule-zero");
    expect(row.tagName).toBe("BUTTON");
    expect(row.textContent).toContain(e.row);
    expect(row.textContent).toContain(e.rowSub);
    fireEvent.click(row);
    await waitFor(() => expect(screen.getByRole("dialog", { name: ruleZeroCopy.setup.whoTitle })).toBeTruthy());
    expect(m.loadPodSetupAction).toHaveBeenCalledWith("p1");
  });

  it("opens Invite someone new in place on /friends (the invite context), and sets the table then goes to it", async () => {
    m.loadPodSetupAction.mockResolvedValue({
      setup: { podId: "p1", podName: named("Thursday night"), owner: null, members: [
        { publicId: "a", displayName: "Hugh", commander: null, kind: "you", isOwner: true, decks: [], start: null },
        { publicId: "b", displayName: named("Colin"), commander: null, kind: "picksOwn", isOwner: false, decks: [], start: null },
      ] },
      invites: true,
    });
    m.setTableAction.mockResolvedValue({ ok: true, tableId: "t9" });
    const inviteNew = vi.fn();
    render(
      <FriendInviteContext.Provider value={{ invite: () => {}, pending: false, held: false, inviteNew }}>
        <PodRuleZeroRow podId="p1" table={null} now={NOW} />
      </FriendInviteContext.Provider>,
    );
    fireEvent.click(screen.getByTestId("pod-rule-zero"));
    const row = (await screen.findByText(ruleZeroCopy.setup.inviteTitle)).closest("button")!;
    row.focus();
    fireEvent.click(row);
    // Add a friend hands focus back to the control inside setup that opened it.
    expect(inviteNew).toHaveBeenCalledWith(row);
    expect(m.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: /^Colin/ }));
    fireEvent.click(screen.getByRole("button", { name: ruleZeroCopy.setup.next }));
    fireEvent.click(screen.getByRole("button", { name: ruleZeroCopy.setup.set }));
    await waitFor(() => expect(m.push).toHaveBeenCalledWith("/friends/table/t9"));
    expect(m.setTableAction).toHaveBeenCalledWith("p1", [{ member: "a", deck: null }, { member: "b", deck: null }], Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it("opens at the press, says in the sheet when the players cannot be read, and a late answer opens nothing once closed", async () => {
    let fail!: (e: Error) => void;
    m.loadPodSetupAction.mockReturnValueOnce(new Promise((_, no) => { fail = no; }));
    render(<PodRuleZeroRow podId="p1" table={null} now={NOW} />);
    fireEvent.click(screen.getByTestId("pod-rule-zero"));
    expect(screen.getByRole("dialog", { name: ruleZeroCopy.setup.whoTitle })).toBeTruthy();
    let land!: (v: unknown) => void;
    m.loadPodSetupAction.mockReturnValueOnce(new Promise((yes) => { land = yes; }));
    await act(async () => { fail(new Error("offline")); });
    fireEvent.click(screen.getByRole("button", { name: ruleZeroCopy.setup.retry }));
    expect(m.loadPodSetupAction).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: ruleZeroCopy.setup.close }));
    await act(async () => { land({ setup: { podId: "p1", podName: named("Thursday night"), owner: null, members: [] }, invites: false }); });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("draws the setup kept from earlier in the session at the press", async () => {
    noteReader("me");
    try {
      const you = { publicId: "a", displayName: "Hugh", commander: null, kind: "you", isOwner: true, decks: [], start: null };
      m.loadPodSetupAction.mockResolvedValueOnce({ setup: { podId: "p1", podName: named("Thursday night"), owner: null, members: [you] }, invites: false });
      render(<PodRuleZeroRow podId="p1" table={null} now={NOW} />);
      await act(async () => { fireEvent.click(screen.getByTestId("pod-rule-zero")); });
      fireEvent.click(screen.getByRole("button", { name: ruleZeroCopy.setup.close }));
      m.loadPodSetupAction.mockReturnValueOnce(new Promise(() => {}));
      fireEvent.click(screen.getByTestId("pod-rule-zero"));
      expect(screen.getByRole("checkbox", { name: /^You/ })).toBeTruthy();
    } finally {
      noteReader(null);
    }
  });

  it("refreshes rather than opening anything when setup cannot be read", async () => {
    m.loadPodSetupAction.mockResolvedValue(null);
    render(<PodRuleZeroRow podId="p1" table={null} now={NOW} />);
    fireEvent.click(screen.getByTestId("pod-rule-zero"));
    await waitFor(() => expect(m.refresh).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is Tonight's table with an open one: a link to it, its count and close, at most four faces", () => {
    render(<PodRuleZeroRow podId="p1" table={TABLE} now={NOW} />);
    const row = screen.getByTestId("pod-rule-zero");
    expect(row.getAttribute("href")).toBe("/friends/table/t1");
    expect(row.textContent).toContain(e.open);
    expect(row.textContent).toContain(e.openSub(6, CLOSES));
    expect(row.querySelectorAll("[data-face]")).toHaveLength(4);
  });
});

describe("Home's table card (E3, F3)", () => {
  it("names the setter, your deck in bold, and opens the table", () => {
    render(<HomeTableCard table={TABLE} now={NOW} />);
    const card = screen.getByRole("region", { name: e.homeKicker });
    expect(within(card).getByRole("heading", { name: "Thursday night" })).toBeTruthy();
    expect(card.querySelector("p")?.textContent).toBe(plain(e.homeBody(named("Colin"), "Ghalta Stompy", 6, CLOSES)));
    // The setter and the pod are drawn marked, on the elements holding the names.
    expect(within(card).getByRole("heading", { name: "Thursday night" }).querySelector(".ph-no-capture")?.textContent).toBe("Thursday night");
    expect(card.querySelector("p .ph-no-capture")?.textContent).toBe("Colin");
    expect(within(card).getByText("Ghalta Stompy").tagName).toBe("B");
    expect(card.querySelectorAll("[data-face]")).toHaveLength(6);
    expect(within(card).getByRole("link", { name: e.homeOpen }).getAttribute("href")).toBe("/friends/table/t1");
  });

  it("is one row from xl: the kicker, pod and faces in one block, then the sentence, then the button", () => {
    render(<HomeTableCard table={TABLE} now={NOW} />);
    const card = screen.getByRole("region", { name: e.homeKicker });
    expect(card.className).toContain("xl:flex-row");
    const [block, sentence, open] = [...card.children].filter((c) => !c.hasAttribute("aria-hidden"));
    expect(block.className).toContain("xl:w-[230px]");
    expect(block.querySelector("h3")).not.toBeNull();
    expect(block.querySelectorAll("[data-face]")).toHaveLength(6);
    expect(sentence.tagName).toBe("P");
    expect(open.getAttribute("href")).toBe("/friends/table/t1");
  });

  it("heads a friends table (no pod) with the other players' names, and its page's back row goes Home", () => {
    const friends: OpenTable = { ...TABLE, podId: null, podName: null, seats: [face("Hugh", true, "a.jpg"), face("Colin", false, "b.jpg"), face("Peter")] };
    render(<HomeTableCard table={friends} now={NOW} />);
    const heading = screen.getByRole("heading", { name: "Colin and Peter" });
    expect(heading.querySelector(".ph-no-capture")).not.toBeNull();
    expect(screen.getByRole("link", { name: e.homeOpen }).getAttribute("href")).toBe("/friends/table/t1?from=home");
    cleanup();
    // The others' profiles are gone, so no seat but yours is read: no empty heading.
    render(<HomeTableCard table={{ ...friends, seats: [friends.seats[0]] }} now={NOW} />);
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("says you're seated when you set it, and where to pick when your seat waits", () => {
    render(<HomeTableCard table={{ ...TABLE, setByYou: true }} now={NOW} />);
    expect(screen.getByRole("region").querySelector("p")?.textContent).toBe(plain(e.homeBodyOwn("Ghalta Stompy", 6, CLOSES)));
    cleanup();
    render(<HomeTableCard table={{ ...TABLE, yourDeck: null }} now={NOW} />);
    expect(screen.getByRole("region").querySelector("p")?.textContent).toBe(plain(e.homeBodyWaiting(named("Colin"), 6, CLOSES)));
    cleanup();
    // A setter whose profile is gone names nobody, never the pod as if it were a person.
    render(<HomeTableCard table={{ ...TABLE, setterName: null }} now={NOW} />);
    expect(screen.getByRole("region").querySelector("p")?.textContent).toBe(plain(e.homeBodyOwn("Ghalta Stompy", 6, CLOSES)));
    cleanup();
    render(<HomeTableCard table={{ ...TABLE, setterName: null, yourDeck: null }} now={NOW} />);
    expect(screen.getByRole("region").querySelector("p")?.textContent).toBe(plain(e.homeBodyWaiting(null, 6, CLOSES)));
    expect(screen.getByRole("region").querySelector("p")?.textContent).not.toContain("You set");
    cleanup();
    render(<HomeTableCard table={{ ...TABLE, setByYou: true, yourDeck: null }} now={NOW} />);
    expect(screen.getByRole("region").querySelector("p")?.textContent).toBe(e.homeBodyWaitingOwn(6, CLOSES));
  });

  it("bolds the deck even when the setter's name contains it", () => {
    render(<HomeTableCard table={{ ...TABLE, setterName: named("Maxine"), yourDeck: "Max" }} now={NOW} />);
    const p = screen.getByRole("region").querySelector("p")!;
    expect(p.textContent).toBe(plain(e.homeBody(named("Maxine"), "Max", 6, CLOSES)));
    expect(p.querySelector("b")?.textContent).toBe("Max");
    expect(p.firstElementChild?.className).toContain("ph-no-capture");
    expect(p.firstElementChild?.textContent).toBe("Maxine");
    expect(p.childNodes[1].textContent).toBe(" seated you with ");
    cleanup();
    // A deck named like a word in the sentence's tail bolds the slot, never the tail.
    render(<HomeTableCard table={{ ...TABLE, yourDeck: "open" }} now={NOW} />);
    const q = screen.getByRole("region").querySelector("p")!;
    expect(q.textContent).toBe(plain(e.homeBody(named("Colin"), "open", 6, CLOSES)));
    expect(q.childNodes[1].textContent).toBe(" seated you with ");
    expect((q.firstElementChild as HTMLElement).classList.contains("ph-no-capture")).toBe(true);
  });
});
