import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const actions = vi.hoisted(() => ({ releaseTakeoverAction: vi.fn(), markReleaseSeenAction: vi.fn() }));
vi.mock("../../app/release/actions", () => actions);
const nav = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path, useRouter: () => ({ push: vi.fn() }) }));

import { ReleaseTakeover, RELEASE_SETTLE_MS, RELEASE_SWEEP_MS, settleAt } from "./release-takeover";
import { ReleaseTakeoverHost, takeoverSkips } from "./release-takeover-host";
import { ReleasePreviewBar } from "./release-preview-bar";
import { releaseCopy } from "../../lib/copy/release";
import { releaseTheme } from "../../lib/releases/themes";
import type { ReleaseTakeoverView } from "../../lib/releases/takeover";

const c = releaseCopy.takeover;
const card = (s: string) => ({ oracleId: s, name: s, image: `${s}.jpg`, art: `${s}-art.jpg` });
const VIEW: ReleaseTakeoverView = { code: "nau", name: "Nauctis: The Sunken Realm", theme: "nauctis", line: "New cards, and the story.", cards: [card("a"), card("h"), card("b")], art: "h-art.jpg" };

let reduce = false;
beforeEach(() => {
  reduce = false;
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") && reduce, addEventListener() {}, removeEventListener() {} }));
  // jsdom has no Web Animations: a stand-in that finishes nothing.
  Element.prototype.animate = vi.fn(() => ({ onfinish: null, cancel() {} }) as unknown as Animation);
  actions.releaseTakeoverAction.mockReset();
  actions.markReleaseSeenAction.mockReset().mockResolvedValue(true);
  nav.path = "/";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the release-day takeover (Set release R13, T1–T6)", () => {
  it("opens already settled with reduced motion (T5): the set's look, the line, See the release focused", () => {
    reduce = true;
    render(<ReleaseTakeover view={VIEW} href="/release/nau" onClose={() => {}} />);
    const dialog = screen.getByRole("dialog", { name: VIEW.name });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.hasAttribute("data-settled")).toBe(true);
    expect(dialog.querySelector("[data-rfx-ring]")).not.toBeNull();
    const see = screen.getByRole("link", { name: c.see });
    expect(see).toHaveAttribute("href", "/release/nau");
    expect(document.activeElement).toBe(see);
    expect(dialog.querySelectorAll("[data-hero-card] img")).toHaveLength(3);
  });

  it("plays the moment, then settles in place and waits: it never leaves by itself (T2, T4)", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<ReleaseTakeover view={VIEW} href="/release/nau" onClose={onClose} />);
    const dialog = screen.getByRole("dialog");
    expect(dialog.hasAttribute("data-settled")).toBe(false);
    act(() => { vi.advanceTimersByTime(settleAt(releaseTheme("nauctis"))); });
    expect(dialog.hasAttribute("data-settled")).toBe(true);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on ✕ and on Esc, and See the release closes it as it opens the page (T3)", () => {
    reduce = true;
    const onClose = vi.fn();
    render(<ReleaseTakeover view={VIEW} href="/release/nau" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: c.close }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.click(screen.getByRole("link", { name: c.see }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("times the moment and the settle on the motion tokens", () => {
    expect(RELEASE_SWEEP_MS).toBe(1500);
    expect(RELEASE_SETTLE_MS).toBe(1100);
    expect(settleAt(releaseTheme("darkhold"))).toBeGreaterThan(settleAt(releaseTheme("nauctis")));
    expect(settleAt(releaseTheme("plain"))).toBe(0);
  });
});

describe("the takeover host (C28)", () => {
  it("asks only on a release's own day, opens it, and marks it seen as it opens", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 1, 5, 9, 0));
    actions.releaseTakeoverAction.mockResolvedValue(VIEW);
    render(<ReleaseTakeoverHost on />);
    expect(await screen.findByRole("dialog", { name: VIEW.name })).toBeTruthy();
    expect(actions.releaseTakeoverAction).toHaveBeenCalledWith("2027-02-05");
    expect(actions.markReleaseSeenAction).toHaveBeenCalledWith("nau");
    fireEvent.click(screen.getByRole("button", { name: c.close }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks nothing on another day, with the flag off, or over the admin preview", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 1, 4, 9, 0));
    render(<ReleaseTakeoverHost on />);
    cleanup();
    vi.setSystemTime(new Date(2027, 1, 5, 9, 0));
    render(<ReleaseTakeoverHost on={false} />);
    cleanup();
    nav.path = "/release/nau/preview";
    render(<ReleaseTakeoverHost on />);
    expect(actions.releaseTakeoverAction).not.toHaveBeenCalled();
    expect(takeoverSkips("/release/nau/preview")).toBe(true);
    expect(takeoverSkips("/release/nau")).toBe(false);
  });
});

describe("Play the takeover on the admin preview (R17)", () => {
  it("replays it over the page as often as asked, and its press only closes it", () => {
    reduce = true;
    render(<ReleasePreviewBar code="nau" stage="day0" asOf="Feb 5, 2027" takeover={VIEW} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: releaseCopy.preview.takeover }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: c.see }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: releaseCopy.preview.takeover }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(actions.markReleaseSeenAction).not.toHaveBeenCalled();
  });

  it("draws no button without a takeover to play", () => {
    render(<ReleasePreviewBar code="nau" stage="day0" asOf="Feb 5, 2027" />);
    expect(screen.queryByRole("button", { name: releaseCopy.preview.takeover })).toBeNull();
  });
});
