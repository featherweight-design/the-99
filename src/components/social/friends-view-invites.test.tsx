// /friends with invites (invites PR 4): off, Add a friend makes a link on the press as shipped; on, it opens the
// chooser, never held, with the count line under it, and card 1's link opens as the chooser's path 1.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const a = vi.hoisted(() => ({
  setDisplayNameAction: vi.fn(),
  setCommanderAction: vi.fn(),
  createInviteAction: vi.fn(),
  revokeInviteAction: vi.fn(),
  unfriendAction: vi.fn(),
}));
const inv = vi.hoisted(() => ({ sendEmailInviteAction: vi.fn(), showInviteQrAction: vi.fn() }));
vi.mock("../../app/friends/actions", () => a);
vi.mock("../../app/friends/invite-actions", () => inv);
const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));
const rz = vi.hoisted(() => ({ loadPodSetupAction: vi.fn(), setTableAction: vi.fn() }));
vi.mock("../../app/friends/table/setup-actions", () => rz);

import { FriendsView } from "./friends-view";
import { socialCopy } from "../../lib/copy/social";
import { useFriendInvite } from "./invite-context";
import { PodRuleZeroRow } from "../rule-zero/pod-row";
import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { inviteCopy } from "../../lib/copy/invites";
import { PRESS_WAIT_MS } from "./press-wait";

const NOW = new Date("2026-10-15T21:41:00Z");
const TOKEN = "t".repeat(22);
const link = (i: number) => ({ token: `tok${String(i).padStart(19, "0")}`, createdAt: NOW, expiresAt: new Date("2026-10-22T21:41:00Z") });

// friendLinks={false}: the pre-links single-use flow these cases cover. FRIEND_LINKS_ENABLED retired 2026-12-21 and the
// component defaults to the links flow; this flow stays in the component until it is removed with these cases.
function draw(over: Partial<Parameters<typeof FriendsView>[0]> = {}) {
  return render(
    <FriendsView
      profile={{ publicId: "p-me", displayName: "Hugh", commander: null }}
      friends={[]}
      links={[]}
      accepted={null}
      origin="https://the-99.dev"
      nowMs={NOW.getTime()}
      maxLinks={10}
      friendLinks={false}
      {...over}
    />,
  );
}
const press = () => screen.getByRole("button", { name: socialCopy.page.invite });

beforeEach(() => {
  vi.resetAllMocks();
  a.createInviteAction.mockResolvedValue({ ok: true, token: TOKEN, url: `https://the-99.dev/friend/${TOKEN}`, expiresAt: new Date("2026-10-22T21:41:00Z") });
});
afterEach(cleanup);

describe("Add a friend, invites off", () => {
  it("makes a link on the press and opens the shipped dialog, with no count and no chooser", async () => {
    draw();
    expect(document.querySelector("[data-invite-count]")).toBeNull();
    await act(async () => fireEvent.click(press()));
    expect(a.createInviteAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(inviteCopy.chooser.onTitle)).toBeNull();
    expect(screen.getByRole("dialog", { name: socialCopy.dialog.title })).toBeTruthy();
  });
});

describe("Add a friend, invites on", () => {
  const invites = { left: 2, waiting: 1, liveQr: false, qrUntil: null, out: false };

  it("returns focus to the control in the dialog that opened Invite someone new (Rule 0 setup's dashed row)", async () => {
    function Opener() {
      const ctx = useFriendInvite();
      return <button type="button" onClick={(e) => ctx?.inviteNew?.(e.currentTarget)}>open invite</button>;
    }
    draw({ invites, pods: <Opener /> });
    const opener = screen.getByRole("button", { name: "open invite" });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: inviteCopy.path.title });
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: socialCopy.dialog.close })));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("draws Invite someone new above Rule 0's setup when opened from its dashed row", async () => {
    rz.loadPodSetupAction.mockResolvedValue({
      setup: { podId: "p1", podName: "Thursday night", owner: null, members: [{ publicId: "a", displayName: "Hugh", commander: null, kind: "you", isOwner: true, decks: [], start: null }] },
      invites: true,
    });
    draw({ invites, pods: <PodRuleZeroRow podId="p1" table={null} now={NOW} /> });
    await act(async () => fireEvent.click(screen.getByTestId("pod-rule-zero")));
    const row = screen.getByText(ruleZeroCopy.setup.inviteTitle).closest("button")!;
    row.focus();
    fireEvent.click(row);
    const frames = [...document.querySelectorAll("[data-social-modal-frame]")];
    const setupFrame = frames.find((f) => f.querySelector('[role="dialog"]')?.getAttribute("aria-labelledby") && f.textContent?.includes(ruleZeroCopy.setup.whoTitle))!;
    const inviteFrame = frames.find((f) => f.textContent?.includes(inviteCopy.path.title))!;
    expect(inviteFrame.className).toContain("z-[60]");
    expect(setupFrame.className).toContain("z-50");
    // Closing it lands back on the setup control that opened it.
    await act(async () => fireEvent.click(within(inviteFrame as HTMLElement).getByRole("button", { name: socialCopy.dialog.close })));
    expect(document.activeElement).toBe(row);
  });

  it("opens on Invite someone new when it arrived as ?invite=new (Rule 0 setup's dashed row)", () => {
    window.history.replaceState(null, "", "/friends?invite=new");
    draw({ invites, openInviteNew: true });
    expect(screen.getByRole("dialog", { name: inviteCopy.path.title })).toBeTruthy();
  });

  it("draws the count under the press and opens the chooser, making nothing", () => {
    draw({ invites });
    expect(document.querySelector("[data-invite-count]")?.textContent).toBe("2 invites left · 1 waiting");
    fireEvent.click(press());
    expect(a.createInviteAction).not.toHaveBeenCalled();
    expect(screen.getByText(inviteCopy.chooser.onTitle)).toBeTruthy();
    expect(screen.getByText(inviteCopy.chooser.newTitle)).toBeTruthy();
  });

  it("opens card 1's link as path 1, with ‹ back to the chooser", async () => {
    draw({ invites });
    fireEvent.click(press());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) })));
    expect(a.createInviteAction).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("img", { name: socialCopy.dialog.qrAria })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: inviteCopy.chooser.back }));
    expect(screen.getByText(inviteCopy.chooser.onTitle)).toBeTruthy();
  });

  it("never holds the press at ten links: the hold sentence stays under it, and card 1 is held", () => {
    draw({ invites, links: Array.from({ length: 10 }, (_, i) => link(i)) });
    expect(press().getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByText(socialCopy.page.held)).toBeTruthy();
    fireEvent.click(press());
    expect(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) }).getAttribute("aria-disabled")).toBe("true");
  });

  it("toasts a link that could not be made from card 1, with Try again", async () => {
    a.createInviteAction.mockResolvedValue({ ok: false, reason: "failed" });
    draw({ invites });
    fireEvent.click(press());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) })));
    expect(screen.getByRole("alert").textContent).toContain(socialCopy.invites.createFailed);
  });
});

describe("Add a friend, invites on, answers that land after the reader moved on", () => {
  const invites = { left: 2, waiting: 1, liveQr: false, qrUntil: null, out: false };
  const close = () => fireEvent.click(screen.getByRole("button", { name: socialCopy.dialog.close }));

  it("draws nothing for card 1's link when the reader went to path 2 first: closing opens no friend-link dialog", async () => {
    let answer: (v: unknown) => void = () => {};
    a.createInviteAction.mockReturnValue(new Promise((r) => { answer = r; }));
    draw({ invites });
    fireEvent.click(press());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.newTitle) }));
    await act(async () => answer({ ok: true, token: TOKEN, url: `https://the-99.dev/friend/${TOKEN}`, expiresAt: new Date("2026-10-22T21:41:00Z") }));
    expect(screen.getByRole("button", { name: inviteCopy.path.showQr })).toBeTruthy();
    close();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("draws a failure's Try again inside the open sheet, where Tab can reach it", async () => {
    a.createInviteAction.mockResolvedValue({ ok: false, reason: "failed" });
    draw({ invites });
    fireEvent.click(press());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) })));
    const retry = screen.getByRole("button", { name: socialCopy.invites.retry });
    expect(screen.getByRole("dialog").contains(retry)).toBe(true);
    expect(screen.getByRole("dialog").contains(screen.getByRole("alert"))).toBe(true);
    retry.focus();
    expect(document.activeElement).toBe(retry);
  });

  it("keeps the sheet closed when Close is pressed before Show an invite QR answers", async () => {
    let answer: (v: unknown) => void = () => {};
    inv.showInviteQrAction.mockReturnValue(new Promise((r) => { answer = r; }));
    draw({ invites });
    fireEvent.click(press());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.newTitle) }));
    fireEvent.click(screen.getByRole("button", { name: inviteCopy.path.showQr }));
    close();
    await act(async () => answer({ ok: true, token: TOKEN, url: `https://the-99.dev/join/${TOKEN}`, expiresAt: new Date(Date.now() + 900_000) }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("puts a failed QR's Try again away when the sheet closes, so nothing can run the closed screen's action", async () => {
    inv.showInviteQrAction.mockResolvedValue({ ok: false, reason: "unconfigured" });
    draw({ invites });
    fireEvent.click(press());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.newTitle) }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: inviteCopy.path.showQr })));
    expect(screen.getByRole("alert").textContent).toContain(inviteCopy.qr.createFailed);
    close();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: inviteCopy.path.retry })).toBeNull();
    expect(inv.showInviteQrAction).toHaveBeenCalledTimes(1);
  });

  // One invite action at a time (the round-6 scope ruling): an answer still on its way holds every press that would
  // start another, so no answer can land on a screen the reader reached after it.
  it("holds Add a friend while a link is still being made, so the chooser cannot open over its answer", async () => {
    let answer: (v: unknown) => void = () => {};
    a.createInviteAction.mockReturnValue(new Promise((r) => { answer = r; }));
    draw({ invites });
    fireEvent.click(press());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) }));
    close();
    const pending = screen.getByRole("button", { name: socialCopy.page.invitePending });
    expect(pending.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(pending);
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => answer({ ok: false, reason: "failed" }));
    expect(press().getAttribute("aria-disabled")).toBeNull();
  });

  it("sends no email while an invite QR is still being made", async () => {
    let answer: (v: unknown) => void = () => {};
    inv.showInviteQrAction.mockReturnValue(new Promise((r) => { answer = r; }));
    draw({ invites });
    fireEvent.click(press());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.newTitle) }));
    fireEvent.click(screen.getByRole("button", { name: inviteCopy.path.showQr }));
    const field = screen.getByLabelText(inviteCopy.path.emailLabel) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "jo@example.com" } });
    fireEvent.submit(field.closest("form")!);
    expect(inv.sendEmailInviteAction).not.toHaveBeenCalled();
    await act(async () => answer({ ok: false, reason: "unconfigured" }));
  });

  it("puts card 1's failed Try again away when the reader goes on to path 2", async () => {
    a.createInviteAction.mockResolvedValue({ ok: false, reason: "failed" });
    draw({ invites });
    fireEvent.click(press());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) })));
    expect(screen.getByRole("button", { name: socialCopy.invites.retry })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.newTitle) }));
    expect(screen.queryByRole("button", { name: socialCopy.invites.retry })).toBeNull();
    expect(a.createInviteAction).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ ok: false, reason: "limited", waitMs: 20 * 60_000 }, inviteCopy.path.limited("20 minutes")],
    [{ ok: false, reason: "capped" }, inviteCopy.path.capped],
    [{ ok: false, reason: "paced", waitMs: 41 * 60_000 }, inviteCopy.path.paced("41 minutes")],
  ])("says which of our mail limits refused an email invite, with no Try again (%j)", async (answer, line) => {
    inv.sendEmailInviteAction.mockResolvedValue(answer);
    draw({ invites });
    fireEvent.click(press());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.newTitle) }));
    const field = screen.getByLabelText(inviteCopy.path.emailLabel) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "jo@example.com" } });
    await act(async () => fireEvent.submit(field.closest("form")!));
    expect(screen.getByText(line)).toBeTruthy();
    expect(screen.queryByText(inviteCopy.path.sendFailed)).toBeNull();
    expect(screen.queryByRole("button", { name: inviteCopy.path.retry })).toBeNull();
  });

  it("puts an email failure's Try again away on ‹ back, so it cannot send from a form no longer drawn", async () => {
    inv.sendEmailInviteAction.mockResolvedValue({ ok: false, reason: "failed" });
    draw({ invites });
    fireEvent.click(press());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.newTitle) }));
    const field = screen.getByLabelText(inviteCopy.path.emailLabel) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "jo@example.com" } });
    await act(async () => fireEvent.submit(field.closest("form")!));
    expect(screen.getByRole("button", { name: inviteCopy.path.retry })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: inviteCopy.chooser.back }));
    expect(screen.queryByRole("button", { name: inviteCopy.path.retry })).toBeNull();
    expect(inv.sendEmailInviteAction).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["‹ back", () => fireEvent.click(screen.getByRole("button", { name: inviteCopy.chooser.back }))],
    ["Close", () => fireEvent.click(screen.getByRole("button", { name: socialCopy.dialog.close }))],
  ])("raises no toast for an email send that fails after %s took path 2 away", async (_, leave) => {
    let answer: (v: unknown) => void = () => {};
    inv.sendEmailInviteAction.mockReturnValue(new Promise((r) => { answer = r; }));
    draw({ invites });
    fireEvent.click(press());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.newTitle) }));
    const field = screen.getByLabelText(inviteCopy.path.emailLabel) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "jo@example.com" } });
    fireEvent.submit(field.closest("form")!);
    expect(inv.sendEmailInviteAction).toHaveBeenCalledTimes(1);
    leave();
    await act(async () => answer({ ok: false, reason: "failed" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: inviteCopy.path.retry })).toBeNull();
  });
});

describe("a live QR's expiry with the sheet closed (state C4)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("redraws the page just after the QR expires, so the count line returns to N invites left", () => {
    vi.useFakeTimers();
    const qrUntil = new Date(NOW.getTime() + 60_000);
    draw({ invites: { left: 2, waiting: 0, liveQr: true, qrUntil, out: false } });
    nav.refresh.mockClear();
    act(() => vi.advanceTimersByTime(60_000));
    expect(nav.refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(600));
    expect(nav.refresh).toHaveBeenCalledTimes(1);
  });

  it("schedules nothing with no live QR", () => {
    vi.useFakeTimers();
    draw({ invites: { left: 2, waiting: 0, liveQr: false, qrUntil: null, out: false } });
    nav.refresh.mockClear();
    act(() => vi.advanceTimersByTime(20 * 60_000));
    expect(nav.refresh).not.toHaveBeenCalled();
  });
});

// A link request that never answers (a suspended home-screen app) is given up (`press-wait.ts`), so the press comes back.
describe("Add a friend's link, given up when it never answers", () => {
  const invites = { left: 2, waiting: 1, liveQr: false, qrUntil: null, out: false };
  const LINK = { ok: true, token: TOKEN, url: `https://the-99.dev/friend/${TOKEN}`, expiresAt: new Date("2026-10-22T21:41:00Z") };
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("invites off: frees the press after the wait and says so with Try again, which asks again", async () => {
    a.createInviteAction.mockReturnValueOnce(new Promise(() => {}));
    draw();
    await act(async () => fireEvent.click(press()));
    expect(screen.getByRole("button", { name: socialCopy.page.invitePending })).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(PRESS_WAIT_MS); });
    expect(press().getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain(socialCopy.invites.createFailed);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: socialCopy.invites.retry })));
    expect(a.createInviteAction).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("dialog", { name: socialCopy.dialog.title })).toBeTruthy();
  });

  it("invites off: gives up on coming back to the app after longer than the wait", async () => {
    a.createInviteAction.mockReturnValueOnce(new Promise(() => {}));
    draw();
    await act(async () => fireEvent.click(press()));
    vi.setSystemTime(Date.now() + PRESS_WAIT_MS + 1000);
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(press().getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain(socialCopy.invites.createFailed);
  });

  it("invites off: a link that answers after the give-up is never drawn; the page reads again to list it", async () => {
    let answer: (v: unknown) => void = () => {};
    a.createInviteAction.mockReturnValueOnce(new Promise((r) => { answer = r; }));
    draw();
    await act(async () => fireEvent.click(press()));
    await act(async () => { vi.advanceTimersByTime(PRESS_WAIT_MS); });
    nav.refresh.mockClear();
    await act(async () => answer(LINK));
    expect(nav.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("invites on: card 1 comes back after the wait, its Try again inside the sheet", async () => {
    a.createInviteAction.mockReturnValueOnce(new Promise(() => {}));
    draw({ invites });
    fireEvent.click(press());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) })));
    await act(async () => { vi.advanceTimersByTime(PRESS_WAIT_MS); });
    const card1 = screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) });
    expect(card1.getAttribute("aria-disabled")).toBeNull();
    const retry = screen.getByRole("button", { name: socialCopy.invites.retry });
    expect(screen.getByRole("dialog").contains(retry)).toBe(true);
  });

  it("invites on: says nothing when the reader moved on to path 2 before the give-up", async () => {
    a.createInviteAction.mockReturnValueOnce(new Promise(() => {}));
    draw({ invites });
    fireEvent.click(press());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.onTitle) })));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(inviteCopy.chooser.newTitle) }));
    await act(async () => { vi.advanceTimersByTime(PRESS_WAIT_MS); });
    expect(screen.queryByRole("button", { name: socialCopy.invites.retry })).toBeNull();
  });
});
