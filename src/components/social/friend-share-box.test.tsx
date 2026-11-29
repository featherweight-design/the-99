// Share my spares with one friend (Social R3 addendum, T1 to T3): the box's line by state, the friend's open ask, and a
// press that saves then redraws the page, or puts the box back with a toast when the save fails.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import { FriendShareBox } from "./friend-share-box";

const m = vi.hoisted(() => ({ share: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: m.refresh, push: vi.fn(), replace: vi.fn() }) }));
vi.mock("../../app/friends/actions", () => ({ shareSparesWithFriendAction: m.share }));

const b = friendShareCopy.box;
const ana = named("Ana");
const pod = named("Thursday pod");
const NOW = Date.parse("2026-11-28T12:00:00Z");
const box = (extra: Partial<Parameters<typeof FriendShareBox>[0]["box"]> = {}) =>
  ({ shared: false, pods: [], theirAskAt: null, myAskAt: null, ...extra });
async function mount(state = box()) {
  await act(async () => { render(<FriendShareBox publicId="p-ana" name={ana} box={state} nowMs={NOW} />); });
}
const checkbox = () => screen.getByRole("checkbox") as HTMLInputElement;

beforeEach(() => { m.share.mockReset(); m.refresh.mockReset(); });
afterEach(cleanup);

describe("FriendShareBox", () => {
  it("names the friend on the checkbox and draws no line off with no pod", async () => {
    await mount();
    expect(checkbox().getAttribute("aria-label")).toBe(plain(b.aria(ana)));
    expect(checkbox().checked).toBe(false);
    expect(screen.queryByTestId("friend-share-line")).toBeNull();
  });

  it("draws the line for on, a pod covering, and on with a pod too", async () => {
    await mount(box({ shared: true }));
    expect(screen.getByTestId("friend-share-line").textContent).toBe(plain(b.on(ana)));
    cleanup();
    await mount(box({ pods: [pod] }));
    expect(screen.getByTestId("friend-share-line").textContent).toBe(plain(b.podCovers(ana, [pod])));
    cleanup();
    await mount(box({ shared: true, pods: [pod] }));
    expect(screen.getByTestId("friend-share-line").textContent).toBe(plain(b.podToo(ana, [pod])));
  });

  it("draws the friend's open ask, with its age, only while not shared", async () => {
    await mount(box({ theirAskAt: new Date("2026-11-25T12:00:00Z") }));
    expect(screen.getByTestId("friend-share-asked").textContent).toBe(plain(b.asked(ana, "3 days ago")));
    cleanup();
    await mount(box({ shared: true, theirAskAt: new Date("2026-11-25T12:00:00Z") }));
    expect(screen.queryByTestId("friend-share-asked")).toBeNull();
  });

  it("saves the press and redraws the page", async () => {
    m.share.mockResolvedValue({ ok: true, on: true });
    await mount();
    await act(async () => { fireEvent.click(checkbox()); });
    expect(m.share).toHaveBeenCalledWith("p-ana", true);
    expect(m.refresh).toHaveBeenCalled();
  });

  it("puts the box back and toasts when the save fails", async () => {
    m.share.mockResolvedValue({ ok: false, reason: "notFriend" });
    await mount();
    await act(async () => { fireEvent.click(checkbox()); });
    expect(checkbox().checked).toBe(false);
    expect(screen.getByText(b.failed)).toBeTruthy();
    expect(m.refresh).not.toHaveBeenCalled();
  });
});

// The ask's push and Home row land on `#share-spares` (PR C): the box scrolls in and washes, and only for that hash.
describe("FriendShareBox, landed on from an ask", () => {
  beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });
  afterEach(() => { window.history.replaceState(null, "", "/"); });

  it("washes on #share-spares, and not on a plain visit", async () => {
    window.history.replaceState(null, "", "/friends/p-ana#share-spares");
    await mount();
    const root = screen.getByTestId("friend-share-box");
    expect(root.id).toBe("share-spares");
    expect(root.hasAttribute("data-washed")).toBe(true);
    cleanup();
    window.history.replaceState(null, "", "/friends/p-ana");
    await mount();
    expect(screen.getByTestId("friend-share-box").hasAttribute("data-washed")).toBe(false);
  });
});
