import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { posthog } = vi.hoisted(() => ({
  posthog: { init: vi.fn(), register: vi.fn(), identify: vi.fn(), reset: vi.fn(), get_property: vi.fn(), capture: vi.fn() },
}));
vi.mock("posthog-js", () => ({ default: posthog }));

type Module = typeof import("./posthog");
async function load(): Promise<Module> {
  vi.resetModules();
  return import("./posthog");
}
const SHA = "0123456789abcdef0123456789abcdef01234567";
const LIVE = { key: "phc_test", host: undefined, commitSha: SHA, hostname: "the-99.dev" };
/** The identify/reset calls chain on the started client: let its promise settle. */
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.restoreAllMocks());

describe("startAnalytics", () => {
  it("is a no-op without a key, an empty key included", async () => {
    for (const key of [undefined, "", "  "]) {
      const m = await load();
      expect(await m.startAnalytics({ ...LIVE, key })).toBeNull();
    }
    expect(posthog.init).not.toHaveBeenCalled();
  });

  it("is a no-op off the production hostname, even with a key", async () => {
    for (const hostname of ["staging.the-99.dev", "localhost", "the-99-git-main.vercel.app"]) {
      const m = await load();
      expect(await m.startAnalytics({ ...LIVE, hostname })).toBeNull();
    }
    expect(posthog.init).not.toHaveBeenCalled();
  });

  it("inits once on production with usage basics and no replay", async () => {
    const m = await load();
    await m.startAnalytics(LIVE);
    await m.startAnalytics({ ...LIVE, hostname: "www.the-99.dev" });
    expect(posthog.init).toHaveBeenCalledTimes(1);
    expect(posthog.init).toHaveBeenCalledWith("phc_test", {
      api_host: "https://us.i.posthog.com",
      autocapture: true,
      mask_all_text: false,
      mask_all_element_attributes: false,
      capture_pageview: "history_change",
      capture_pageleave: true,
      disable_session_recording: true,
      respect_dnt: true,
      person_profiles: "identified_only",
      before_send: m.redactCapture,
      advanced_disable_flags: true,
    });
  });

  it("captures clicks, pageviews and pageleaves", async () => {
    const { posthogOptions } = await load();
    const options = posthogOptions("https://us.i.posthog.com");
    expect(options.autocapture).toBe(true);
    expect(options.capture_pageview).toBe("history_change");
    expect(options.capture_pageleave).toBe(true);
  });

  it("can identify or reset before the SDK's first pageview, which waits on a timer", async () => {
    vi.useFakeTimers();
    try {
      posthog.get_property.mockReturnValue("identified");
      const m = await load();
      const started = m.startAnalytics(LIVE);
      m.resetReader();
      await started;
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
      // No timer has run, so posthog-js's deferred initial pageview would still be ahead of the reset.
      expect(posthog.init).toHaveBeenCalledTimes(1);
      expect(posthog.reset).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("honours NEXT_PUBLIC_POSTHOG_HOST", async () => {
    const m = await load();
    await m.startAnalytics({ ...LIVE, host: "https://eu.i.posthog.com" });
    expect(posthog.init).toHaveBeenCalledWith("phc_test", expect.objectContaining({ api_host: "https://eu.i.posthog.com" }));
  });

  it("registers the short commit SHA as `release`", async () => {
    const m = await load();
    await m.startAnalytics(LIVE);
    expect(posthog.register).toHaveBeenCalledWith({ release: "0123456" });
  });

  it("registers `standalone` beside `release`, and again after a reset clears both", async () => {
    const m = await load();
    void m.startAnalytics({ ...LIVE, standalone: true });
    await settle();
    expect(posthog.register).toHaveBeenCalledWith({ release: "0123456", standalone: true });
    posthog.register.mockClear();
    posthog.get_property.mockReturnValueOnce("identified");
    m.resetReader();
    await settle();
    expect(posthog.register).toHaveBeenCalledWith({ release: "0123456", standalone: true });
  });

  it("resolves to null rather than throwing when init fails", async () => {
    posthog.init.mockImplementationOnce(() => {
      throw new Error("blocked storage");
    });
    const m = await load();
    expect(await m.startAnalytics(LIVE)).toBeNull();
    m.identifyReader("user_1");
    await settle();
    expect(posthog.identify).not.toHaveBeenCalled();
  });
});

describe("identifyReader and resetReader", () => {
  it("do nothing while dormant", async () => {
    const m = await load();
    await m.startAnalytics({ ...LIVE, key: undefined });
    m.identifyReader("user_1");
    m.resetReader();
    await settle();
    expect(posthog.identify).not.toHaveBeenCalled();
    expect(posthog.reset).not.toHaveBeenCalled();
  });

  it("identify with the account id alone, no properties", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    m.identifyReader("user_1");
    await settle();
    expect(posthog.identify).toHaveBeenCalledTimes(1);
    expect(posthog.identify.mock.calls[0]).toEqual(["user_1"]);
  });

  it("reset an identified browser and leave an anonymous one alone", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    posthog.get_property.mockReturnValueOnce("anonymous");
    m.resetReader();
    await settle();
    expect(posthog.reset).not.toHaveBeenCalled();
    posthog.get_property.mockReturnValueOnce("identified");
    m.resetReader();
    await settle();
    expect(posthog.get_property).toHaveBeenCalledWith("$user_state");
    expect(posthog.reset).toHaveBeenCalledTimes(1);
  });

  it("re-register `release` after a reset clears it", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    await settle();
    posthog.register.mockClear();
    posthog.get_property.mockReturnValueOnce("identified");
    m.resetReader();
    await settle();
    expect(posthog.register).toHaveBeenCalledWith({ release: "0123456" });
    expect(posthog.reset.mock.invocationCallOrder[0]).toBeLessThan(posthog.register.mock.invocationCallOrder[0]);
  });

  it("never throw when the SDK does", async () => {
    posthog.identify.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    const m = await load();
    void m.startAnalytics(LIVE);
    expect(() => m.identifyReader("user_1")).not.toThrow();
    await settle();
  });
});

describe("captureSurveyShown", () => {
  it("does nothing while dormant", async () => {
    const m = await load();
    await m.startAnalytics({ ...LIVE, key: undefined });
    m.captureSurveyShown();
    await settle();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it("sends one event with no properties: no answers, no name, no email", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    m.captureSurveyShown();
    await settle();
    expect(posthog.capture).toHaveBeenCalledTimes(1);
    expect(posthog.capture.mock.calls[0]).toEqual(["check_in_shown"]);
  });

  it("never throws when the SDK does", async () => {
    posthog.capture.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    const m = await load();
    void m.startAnalytics(LIVE);
    expect(() => m.captureSurveyShown()).not.toThrow();
    await settle();
  });
});

describe("captureScanFallback", () => {
  it("sends scan_fallback with the kind, the two paths and the reason, and nothing else", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    m.captureScanFallback({ kind: "webgpu", from: "webgpu", to: "wasm", reason: "run" });
    await settle();
    expect(posthog.capture.mock.calls.at(-1)).toEqual(["scan_fallback", { kind: "webgpu", from: "webgpu", to: "wasm", reason: "run" }]);
  });
});

describe("captureToolEvent", () => {
  it("sends the event by name with its closed-set props, and nothing else", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    m.captureToolEvent("find_a_deck_opened", { from: "tile_button" });
    await settle();
    expect(posthog.capture.mock.calls.at(-1)).toEqual(["find_a_deck_opened", { from: "tile_button" }]);
  });
});

describe("posthogCspHosts", () => {
  it("names nothing without a key", async () => {
    const { posthogCspHosts } = await load();
    expect(posthogCspHosts(undefined, undefined)).toEqual([]);
    expect(posthogCspHosts("", "https://us.i.posthog.com")).toEqual([]);
  });
  it("names the ingest host and its assets twin on PostHog's cloud", async () => {
    const { posthogCspHosts } = await load();
    expect(posthogCspHosts("phc_x", undefined)).toEqual(["https://us.i.posthog.com", "https://us-assets.i.posthog.com"]);
    expect(posthogCspHosts("phc_x", "https://eu.i.posthog.com")).toEqual(["https://eu.i.posthog.com", "https://eu-assets.i.posthog.com"]);
  });
  it("names a custom https host alone and refuses anything else", async () => {
    const { posthogCspHosts } = await load();
    expect(posthogCspHosts("phc_x", "https://e.the-99.dev")).toEqual(["https://e.the-99.dev"]);
    expect(posthogCspHosts("phc_x", "http://e.the-99.dev")).toEqual([]);
    expect(posthogCspHosts("phc_x", "not a url")).toEqual([]);
  });
});

describe("releaseProperties", () => {
  it("leaves `release` off when there is no SHA", async () => {
    const { releaseProperties } = await load();
    expect(releaseProperties(undefined)).toEqual({});
    expect(releaseProperties("")).toEqual({});
  });
});

describe("redactCapture", () => {
  const TOKEN = "f7Kq2LmZ9xYw";
  const base = { uuid: "u1", event: "$pageview", properties: {} };

  it("passes null through", async () => {
    const { redactCapture } = await load();
    expect(redactCapture(null)).toBeNull();
  });

  it("drops the page title on a public deck page, where it is the deck's name, and keeps it elsewhere", async () => {
    const { redactCapture } = await load();
    const deck = redactCapture({
      ...base,
      properties: { $current_url: `https://the-99.dev/d/${TOKEN}`, $pathname: `/d/${TOKEN}`, title: "Grixis Ninjas" },
    });
    expect(JSON.stringify(deck)).not.toContain("Grixis Ninjas");
    const other = redactCapture({ ...base, properties: { $pathname: "/decks", title: "Decks" } });
    expect(other?.properties.title).toBe("Decks");
  });

  it("takes the join, friend and public deck link tokens out of every URL property", async () => {
    const { redactCapture } = await load();
    for (const route of ["join", "friend", "d"]) {
      const url = `https://the-99.dev/${route}/${TOKEN}?ref=x#top`;
      const out = redactCapture({
        ...base,
        properties: { $current_url: url, $pathname: `/${route}/${TOKEN}`, $referrer: url },
        $set: { $current_url: url },
        $set_once: { $initial_current_url: url },
      });
      expect(JSON.stringify(out)).not.toContain(TOKEN);
      expect(out?.properties.$current_url).toBe(`https://the-99.dev/${route}/[redacted]`);
      expect(out?.properties.$pathname).toBe(`/${route}/[redacted]`);
    }
  });

  it("takes the token out of an autocaptured link and keeps its text", async () => {
    const { redactCapture } = await load();
    const out = redactCapture({
      ...base,
      event: "$autocapture",
      properties: {
        $elements_chain: `a:attr__href="/friend/${TOKEN}"text="Open"`,
        $elements: [{ tag_name: "a", attr__href: `/friend/${TOKEN}`, $el_text: "Open" }],
      },
    });
    expect(JSON.stringify(out)).not.toContain(TOKEN);
    expect(out?.properties.$elements_chain).toBe(`a:attr__href="/friend/[redacted]"text="Open"`);
    expect(out?.properties.$elements[0].$el_text).toBe("Open");
  });

  it("cuts a URL at its first ? or #, an apostrophe included, and keeps plain text", async () => {
    const { redactAnalyticsString, redactElementsChain, redactCapture } = await load();
    expect(redactAnalyticsString("https://the-99.dev/discover?q=atraxa")).toBe("https://the-99.dev/discover");
    expect(redactAnalyticsString("https://the-99.dev/discover#q=O'Brien-private")).toBe("https://the-99.dev/discover");
    expect(redactAnalyticsString("/collection?q=sol+ring#top")).toBe("/collection");
    // The landing opened from an invite page carries the code.
    expect(redactAnalyticsString("https://the-99.dev/?invite=MAX4QK")).toBe("https://the-99.dev/");
    expect(redactAnalyticsString("Ready? and/or later?")).toBe("Ready? and/or later?");
    expect(
      redactElementsChain(`a:attr__href="/join/${TOKEN}"href="/discover?q=O'Brien-private"nth-child="1"text="O'Brien";div:nth-child="2"`),
    ).toBe(`a:attr__href="/join/[redacted]"href="/discover"nth-child="1"text="O'Brien";div:nth-child="2"`);
    expect(redactElementsChain('button:text="Say \\"hi\\""')).toBe('button:text="Say \\"hi\\""');
    expect(redactCapture({ ...base, properties: { n: 3, ok: true, none: null } })?.properties).toEqual({ n: 3, ok: true, none: null });
  });
});

describe("captureEngagement", () => {
  it("sends nothing from an admin's preview page, whose sample data is nobody's doing", async () => {
    const m = await load();
    const sink: unknown[] = [];
    const at = (pathname: string) => vi.stubGlobal("window", { __engagementProbe: sink, location: { hostname: "localhost", pathname } });
    try {
      at("/preview/screens/credits");
      m.captureEngagement("deck_created", { source: "scratch" });
      expect(sink).toEqual([]);
      at("/decks");
      m.captureEngagement("deck_created", { source: "scratch" });
      expect(sink).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sends the event with its closed-set props and nothing else", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    m.captureEngagement("deck_created", { source: "scratch" });
    await settle();
    expect(posthog.capture.mock.calls.at(-1)).toEqual(["deck_created", { source: "scratch" }]);
  });

  it("sends each event at most its ceiling per session", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    for (let i = 0; i < 10; i++) m.captureEngagement("deck_created", { source: "scratch" });
    for (let i = 0; i < 10; i++) m.captureEngagement("deck_card_added", { via: "search" });
    await settle();
    const names = posthog.capture.mock.calls.map((c) => c[0]);
    expect(names.filter((n) => n === "deck_created")).toHaveLength(1);
    expect(names.filter((n) => n === "deck_card_added")).toHaveLength(3);
  });

  it("sends each feature once per session, one never using up another's", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    for (let i = 0; i < 3; i++) {
      m.captureEngagement("feature_used", { feature: "trade" });
      m.captureEngagement("feature_used", { feature: "pod" });
    }
    await settle();
    const sent = posthog.capture.mock.calls.filter((c) => c[0] === "feature_used").map((c) => c[1].feature);
    expect(sent).toEqual(["trade", "pod"]);
  });

  it("sends each theme picked once per session, so trying several counts each", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    for (const theme of ["ixalan", "kaldheim", "ixalan"] as const) m.captureEngagement("theme_picked", { theme, via: "menu" });
    await settle();
    expect(posthog.capture.mock.calls.filter((c) => c[0] === "theme_picked").map((c) => c[1].theme)).toEqual(["ixalan", "kaldheim"]);
  });

  it("a send that never reached PostHog does not use up the ceiling", async () => {
    const m = await load();
    m.captureEngagement("deck_created", { source: "scratch" }); // dormant: no client yet
    void m.startAnalytics(LIVE);
    m.captureEngagement("deck_created", { source: "scratch" });
    await settle();
    expect(posthog.capture.mock.calls.filter((c) => c[0] === "deck_created")).toHaveLength(1);
  });

  it("a reader who signs out starts the ceiling over", async () => {
    const m = await load();
    void m.startAnalytics(LIVE);
    m.captureEngagement("deck_created", { source: "scratch" });
    await settle();
    m.resetReader();
    m.captureEngagement("deck_created", { source: "scratch" });
    await settle();
    expect(posthog.capture.mock.calls.filter((c) => c[0] === "deck_created")).toHaveLength(2);
  });

  it("hands a probe's page its sends, under the same ceiling, and sends nothing to PostHog", async () => {
    const m = await load();
    const sink: { name: string; props: object }[] = [];
    vi.stubGlobal("window", { __engagementProbe: sink, location: { hostname: "localhost" } });
    try {
      void m.startAnalytics(LIVE);
      for (let i = 0; i < 5; i++) m.captureEngagement("shopping_linkout", { store: "manapool", via: "cart" });
      m.captureEngagement("pwa_install_shown", { how: "native" });
      m.captureEngagement("pwa_install_shown", { how: "native" });
      await settle();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(sink.map((e) => e.name)).toEqual(["shopping_linkout", "shopping_linkout", "shopping_linkout", "pwa_install_shown"]);
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it("is silent while dormant", async () => {
    const m = await load();
    expect(await m.startAnalytics({ ...LIVE, key: undefined })).toBeNull();
    m.captureEngagement("deck_game_logged", {});
    await settle();
    expect(posthog.capture).not.toHaveBeenCalled();
  });
});
