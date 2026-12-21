import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { named } from "../../lib/person-name/mint";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
const actions = vi.hoisted(() => ({ createInviteAction: vi.fn() }));
vi.mock("../discovery/home-tour", () => ({ HomeTour: () => null }));
vi.mock("../../app/friends/actions", () => actions);
vi.mock("../social/invite-sheet", () => ({
  InviteSheet: ({ screen }: { screen: string }) => <div role="dialog" aria-label="Invite chooser" data-screen={screen} />,
}));
vi.mock("../social/add-friend-dialog", async () => {
  const { socialCopy: copy } = await import("../../lib/copy/social");
  return {
    // Closing hands focus back through `returnFocusRef`, as the real dialog's `useDialogA11y` does.
    AddFriendDialog: ({ url, onClose, returnFocusRef }: { url: string; onClose: () => void; returnFocusRef?: { current: HTMLElement | null } }) => (
      <div role="dialog" aria-label={copy.page.invite} data-url={url}>
        <button type="button" onClick={() => { onClose(); returnFocusRef?.current?.focus(); }}>close</button>
      </div>
    ),
  };
});
const watch = vi.hoisted(() => ({ useInviteWatch: vi.fn() }));
vi.mock("../social/use-invite-watch", () => watch);
// Step 1's upload flow calls into these at render; nothing here uploads.
vi.mock("../../app/collection/actions", () => ({ confirmUpload: vi.fn(), previewPaste: vi.fn(), previewUpload: vi.fn() }));
vi.mock("../../app/collection/edit-actions", () => ({ settleCollectionWrite: vi.fn() }));

import { socialCopy } from "../../lib/copy/social";
import { refreshCopy } from "../../lib/copy/refresh";
import { FirstRunFriendsRow, friendsRowState, type FirstRunFriendsProps } from "./first-run-friends";
import { plain } from "../../lib/person-name/testing";

const { FirstRunChecklist } = await import("./first-run");

const NOW = "2026-10-16T12:00:00.000Z";
const inDays = (d: number) => new Date(Date.parse(NOW) + d * 86_400_000);
const friend = (name: string) => ({ publicId: `pub-${name}`, displayName: named(name), commander: null });
const link = (expiresAt: Date, token = "t1") => ({ token, createdAt: new Date(NOW), expiresAt });
// friendLinks={false}: the pre-links single-use flow these cases cover. FRIEND_LINKS_ENABLED retired 2026-12-21 and the
// component defaults to the links flow; this flow stays in the component until it is removed with these cases.
const props = (over: Partial<FirstRunFriendsProps> = {}): FirstRunFriendsProps => ({ friends: [], links: [], now: NOW, invites: null, friendLinks: false, ...over });
const c = socialCopy.checklist;
const row = (container: HTMLElement) => container.querySelector("[data-friends-row]")!;

describe("friendsRowState", () => {
  it("is done at one friend, a link open with none, and not done with neither", () => {
    expect(friendsRowState(0, 0)).toBe("todo");
    expect(friendsRowState(0, 1)).toBe("link");
    expect(friendsRowState(0, 3)).toBe("link");
    expect(friendsRowState(1, 0)).toBe("done");
    expect(friendsRowState(1, 2)).toBe("done");
  });
});

describe("FirstRunFriendsRow", () => {
  it("C1: Add your friends, with the line, and the whole row makes a link and opens the dialog on it", async () => {
    actions.createInviteAction.mockResolvedValue({ ok: true, token: "t9", url: "https://x/friend/t9", expiresAt: inDays(7) });
    const { container } = render(<FirstRunFriendsRow {...props()} />);
    expect(row(container).getAttribute("data-friends-row")).toBe("todo");
    const press = screen.getByRole("button", { name: new RegExp(`^${c.title}`) });
    expect(press.textContent).toContain(c.body);
    fireEvent.click(press);
    // Pending K1/K2: the row is aria-busy (the busy edge) and its line says `Making a link…`, as the /friends head's press.
    expect(press.getAttribute("aria-busy")).toBe("true");
    expect(press.textContent).toContain(socialCopy.page.invitePending);
    const dialog = await screen.findByRole("dialog", { name: socialCopy.page.invite });
    expect(dialog.getAttribute("data-url")).toBe("https://x/friend/t9");
    expect(actions.createInviteAction).toHaveBeenCalledTimes(1);
  });

  it("C1 with invites on: the row opens /friends' chooser and makes nothing yet (addendum G4)", () => {
    actions.createInviteAction.mockClear();
    const invites = { left: 3, waiting: 0, liveQr: false, qrUntil: null, out: false };
    render(<FirstRunFriendsRow {...props({ invites })} />);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${c.title}`) }));
    expect(screen.getByRole("dialog", { name: "Invite chooser" }).getAttribute("data-screen")).toBe("choose");
    expect(actions.createInviteAction).not.toHaveBeenCalled();
  });

  it("C1 at the ten-link hold: says so in the toast and opens nothing", async () => {
    actions.createInviteAction.mockResolvedValue({ ok: false, reason: "tooMany" });
    render(<FirstRunFriendsRow {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${c.title}`) }));
    expect(await screen.findByText(socialCopy.invites.tooMany)).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: socialCopy.page.invite })).toBeNull();
  });

  it("C2: a link open reads its time left, and the row's press is Show on that link", () => {
    actions.createInviteAction.mockClear();
    const { container } = render(<FirstRunFriendsRow {...props({ links: [link(inDays(6))] })} />);
    expect(row(container).getAttribute("data-friends-row")).toBe("link");
    expect(screen.getByText(`${socialCopy.home.links(1)} · 6 days left`).className).toContain("--fg-muted");
    const press = screen.getByRole("button", { name: c.rowAria("6 days left") });
    expect(press.getAttribute("aria-label")).toBe("Add your friends. Friend link open, 6 days left. Show the link");
    expect(press.textContent).toContain(socialCopy.invites.show);
    expect(row(container).querySelector(".rotate-45")).toBeTruthy(); // the diamond
    fireEvent.click(press);
    expect(screen.getByRole("dialog", { name: socialCopy.page.invite }).getAttribute("data-url")).toMatch(/\/t1$/);
    expect(actions.createInviteAction).not.toHaveBeenCalled();
  });

  it("C2 under a day: the warning ink, and the aria reads it mid-sentence", () => {
    render(<FirstRunFriendsRow {...props({ links: [link(new Date(Date.parse(NOW) + 3_600_000))] })} />);
    expect(screen.getByText(`${socialCopy.home.links(1)} · Under a day left`).className).toContain("--warning");
    expect(screen.getByRole("button", { name: "Add your friends. Friend link open, under a day left. Show the link" })).toBeTruthy();
  });

  it("a spent link does not count: an expired one reads C1", () => {
    const { container } = render(<FirstRunFriendsRow {...props({ links: [link(inDays(-1))] })} />);
    expect(row(container).getAttribute("data-friends-row")).toBe("todo");
    expect(screen.queryByText(new RegExp(socialCopy.home.links(1)))).toBeNull();
  });

  it("C3: done at one friend, the accepted line and their face, and the row opens /friends", () => {
    const { container } = render(<FirstRunFriendsRow {...props({ friends: [friend("Colin")], links: [link(inDays(6))] })} />);
    expect(row(container).getAttribute("data-friends-row")).toBe("done");
    const press = screen.getByRole("link", { name: plain(c.doneAria(socialCopy.page.accepted("Colin"))) });
    expect(press.getAttribute("aria-label")).toBe("Friends. You and Colin are friends. Open Friends");
    expect(press.getAttribute("href")).toBe("/friends");
    expect(press.textContent).toContain(c.doneTitle);
    expect(press.querySelector("[data-face]")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("C3 with more than one friend counts them", () => {
    render(<FirstRunFriendsRow {...props({ friends: [friend("Colin"), friend("Dana"), friend("Eli")] })} />);
    expect(screen.getByRole("link", { name: plain(c.doneAria("You have 3 friends.")) })).toBeTruthy();
  });

  it("watches the reader's links, and a link accepted with its dialog open closes it and says so", () => {
    const { rerender } = render(<FirstRunFriendsRow {...props({ links: [link(inDays(6))] })} />);
    expect(watch.useInviteWatch.mock.calls.at(-1)![0]).toEqual(["t1"]);
    fireEvent.click(screen.getByRole("button", { name: c.rowAria("6 days left") }));
    const onEnded = watch.useInviteWatch.mock.calls.at(-1)![1] as (e: unknown[]) => void;
    act(() => { onEnded([{ token: "t1", friend: { publicId: "pub-Colin", displayName: named("Colin") } }]); });
    expect(screen.queryByRole("dialog", { name: socialCopy.page.invite })).toBeNull();
    // The redraw lands the friend: the row is done, and the toast survives the change of state.
    rerender(<FirstRunFriendsRow {...props({ friends: [friend("Colin")] })} />);
    expect(screen.getByRole("link", { name: plain(c.doneAria(socialCopy.page.accepted("Colin"))) })).toBeTruthy();
    expect(screen.getAllByText(plain(socialCopy.page.accepted("Colin"))).length).toBeGreaterThanOrEqual(2);
    // The toast draws the friend by name: its span carries the autocapture marker.
    expect(screen.getAllByText(plain(socialCopy.page.accepted("Colin"))).some((el) => el.closest(".ph-no-capture"))).toBe(true);
  });

  it("a dialog closed after the row changed state returns focus to the row as it now stands", async () => {
    actions.createInviteAction.mockResolvedValue({ ok: true, token: "t9", url: "https://x/friend/t9", expiresAt: inDays(7) });
    const { rerender } = render(<FirstRunFriendsRow {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${c.title}`) }));
    await screen.findByRole("dialog", { name: socialCopy.page.invite });
    // The made link lands while its dialog is open: the C1 press is gone, the row is C2's Show.
    rerender(<FirstRunFriendsRow {...props({ links: [link(inDays(7), "t9")] })} />);
    const show = screen.getByRole("button", { name: c.rowAria("7 days left") });
    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(document.activeElement).toBe(show);
  });

  it("keeps focus on the row when it changes element under it: accepted, the dialog closed onto Show, then the friend lands", () => {
    const { rerender } = render(<FirstRunFriendsRow {...props({ links: [link(inDays(6))] })} />);
    const show = screen.getByRole("button", { name: c.rowAria("6 days left") });
    fireEvent.click(show);
    const onEnded = watch.useInviteWatch.mock.calls.at(-1)![1] as (e: unknown[]) => void;
    act(() => { onEnded([{ token: "t1", friend: { publicId: "pub-Colin", displayName: named("Colin") } }]); });
    // The dialog's cleanup hands focus back to Show, which is still C2's press.
    show.focus();
    expect(document.activeElement).toBe(show);
    // The refresh lands the friend: C2's button becomes C3's link, and focus moves with the row.
    rerender(<FirstRunFriendsRow {...props({ friends: [friend("Colin")] })} />);
    expect(document.activeElement).toBe(screen.getByRole("link", { name: plain(c.doneAria(socialCopy.page.accepted("Colin"))) }));
  });
});

describe("FirstRunChecklist · the Friends row", () => {
  it("draws no row without a friends read, and the kicker says Step 1 of 3", () => {
    const { container } = render(<FirstRunChecklist />);
    expect(container.querySelector("[data-friends-row]")).toBeNull();
    expect(screen.getByText(refreshCopy.firstRun.step(1, 3))).toBeTruthy();
  });

  it("draws the row last, after step 3, unnumbered, and the kicker still says Step 1 of 3", () => {
    const { container } = render(<FirstRunChecklist friends={props()} />);
    const friendsRow = row(container);
    expect(friendsRow).toBeTruthy();
    expect(screen.getByText(refreshCopy.firstRun.step(1, 3))).toBeTruthy();
    const step3 = screen.getByText(refreshCopy.firstRun.step3Title).closest("[role=group]")!;
    expect(step3.nextElementSibling).toBe(friendsRow);
    expect(friendsRow.nextElementSibling).toBeNull();
    expect(friendsRow.textContent).not.toMatch(/\d/);
  });
});
