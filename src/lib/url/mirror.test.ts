import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mirrorState, mirrorUrl, pushUrl, readEntryState, setRoutePath } from "./mirror";

let replace: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  window.history.replaceState(null, "", "/collection?sort=name");
  replace = vi.spyOn(window.history, "replaceState");
});
afterEach(() => {
  setRoutePath(null);
  replace.mockRestore();
});

describe("mirrorUrl", () => {
  it("writes a URL that differs from the live one", () => {
    mirrorUrl("/collection?sort=quantity");
    expect(replace).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe("?sort=quantity");
  });

  // Rule 1: the write Next's router adopted over a pending push was the page's own current URL.
  it("makes no write when the URL it would write is the live one", () => {
    mirrorUrl("/collection?sort=name");
    mirrorUrl(new URL("/collection?sort=name", window.location.href));
    expect(replace).not.toHaveBeenCalled();
  });

  it("resolves a relative query against the live path", () => {
    mirrorUrl("?sort=name");
    expect(replace).not.toHaveBeenCalled();
    mirrorUrl("?sort=set");
    expect(window.location.pathname + window.location.search).toBe("/collection?sort=set");
  });

  // Next skips adopting a write whose state carries its marks, so the router kept the old query.
  it("drops Next's router marks from the state, keeping the rest", () => {
    mirrorUrl("/collection?sort=set", { __NA: true, _N: true, __PRIVATE_NEXTJS_INTERNALS_TREE: 1, kept: true });
    expect(replace).toHaveBeenCalledWith({ __PRIVATE_NEXTJS_INTERNALS_TREE: 1, kept: true }, "", "/collection?sort=set");
  });

  it("passes the history state it is given through", () => {
    const state = { kept: true };
    mirrorUrl("/collection?sort=set", state);
    expect(replace).toHaveBeenCalledWith(state, "", "/collection?sort=set");
  });

  // Rule 2: a mirror never moves the page. After a Back or Forward the address is already the
  // destination, so a late write from the page being left must not put its own path back.
  it("makes no write naming a path other than the live one", () => {
    window.history.pushState(null, "", "/decks");
    mirrorUrl("/collection?sort=set");
    expect(replace).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/decks");
  });

  // Round 3: a mirror that builds its href from the LIVE path passes the check above by
  // construction. The router's committed path is what still names the page being left.
  it("makes no write while the address is not the router's committed page", () => {
    setRoutePath("/discover");
    window.history.pushState(null, "", "/decks");
    mirrorUrl(`${window.location.pathname}?o=new`);
    expect(replace).not.toHaveBeenCalled();
    expect(window.location.href).toMatch(/\/decks$/);
  });

  it("writes once the router has committed the page the address names", () => {
    setRoutePath("/collection");
    mirrorUrl("/collection?sort=set");
    expect(window.location.search).toBe("?sort=set");
  });
});

describe("pushUrl", () => {
  it("writes a differing URL as a new entry, never a replace", () => {
    const push = vi.spyOn(window.history, "pushState");
    pushUrl("/collection?sort=quantity");
    expect(push).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?sort=quantity");
    push.mockRestore();
  });

  it("drops Next's router marks from a pushed state, keeping the rest", () => {
    const push = vi.spyOn(window.history, "pushState");
    pushUrl("/collection?sort=quantity", { keep: 1, __NA: true, _N: true });
    expect(push).toHaveBeenCalledWith({ keep: 1 }, "", "/collection?sort=quantity");
    push.mockRestore();
  });

  it("makes no entry for the live URL, another path, or an address the router has not committed", () => {
    const push = vi.spyOn(window.history, "pushState");
    pushUrl("/collection?sort=name");
    pushUrl("/decks?sort=name");
    setRoutePath("/decks");
    pushUrl("/collection?sort=quantity");
    expect(push).not.toHaveBeenCalled();
    push.mockRestore();
  });
});

describe("mirrorState", () => {
  it("merges into the entry's state and leaves the address alone", () => {
    window.history.replaceState({ a: 1, __NA: true }, "", "/collection?sort=name");
    replace.mockClear();
    mirrorState({ b: 2 });
    expect(window.location.search).toBe("?sort=name");
    expect(readEntryState()).toEqual({ a: 1, b: 2 });
  });

  it("makes no write from a page the router has left", () => {
    setRoutePath("/decks");
    mirrorState({ b: 2 });
    expect(replace).not.toHaveBeenCalled();
  });
});
