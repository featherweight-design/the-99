import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const m = vi.hoisted(() => ({
  env: vi.fn(),
  hit: vi.fn(async (_h: unknown) => {}),
  stats: vi.fn(),
  commanders: vi.fn(),
  join: vi.fn(),
  survived: vi.fn(),
}));
vi.mock("../lib/flyer/join-read", () => ({ readFlyerJoin: m.join }));
vi.mock("../lib/sentry/survived", () => ({ reportSurvived: m.survived }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.9" }) }));
vi.mock("../lib/flags/snapshot", () => ({ resolveFlags: m.env }));
vi.mock("../lib/rate/anon", () => ({ observeAnonymousHit: m.hit }));
vi.mock("../lib/public/landing-stats", () => ({ readLandingStats: m.stats }));
vi.mock("../lib/public/landing-commanders", () => ({ readLandingCommanders: m.commanders }));
vi.mock("./landing-actions", () => ({ saveLandingLaunchEmailAction: vi.fn() }));

import { landingCopy } from "../lib/copy/landing";
import { Landing } from "../components/landing/landing";
import { saveLandingLaunchEmailAction } from "./landing-actions";
import { SignedOutLanding, landingMetadata } from "./landing-entry";

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset());
  m.stats.mockResolvedValue({ commanders: 3 });
  m.commanders.mockResolvedValue([]);
});

describe("SignedOutLanding", () => {
  it("is null while PUBLIC_LANDING_ENABLED is off, and counts and reads nothing", async () => {
    m.env.mockResolvedValue({});
    expect(await SignedOutLanding()).toBeNull();
    expect(m.hit).not.toHaveBeenCalled();
    expect(m.stats).not.toHaveBeenCalled();
  });

  it("decides the switch with no account", async () => {
    m.env.mockResolvedValue({});
    await SignedOutLanding();
    expect(m.env).toHaveBeenCalledWith(null);
  });

  it("draws the landing with the catalog's data and the launch action as a prop, and counts the read with the request's headers", async () => {
    m.env.mockResolvedValue({ PUBLIC_LANDING_ENABLED: "true" });
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "the99.example");
    const [data, page] = ((await SignedOutLanding()) as ReactElement<{ children: ReactElement<Record<string, unknown>>[] }>).props.children;
    vi.unstubAllEnvs();
    // The name a search engine prints over the result.
    expect(JSON.parse((data.props.dangerouslySetInnerHTML as { __html: string }).__html)).toMatchObject({ "@type": "WebSite", name: landingCopy.topBar.wordmarkPhone, url: "https://the99.example/" });
    expect(page.type).toBe(Landing);
    expect(page.props.stats).toEqual({ commanders: 3 });
    expect(page.props.launchAction).toBe(saveLandingLaunchEmailAction);
    expect(page.props.open).toBeNull();
    expect((m.hit.mock.calls[0]![0] as Headers).get("x-real-ip")).toBe("203.0.113.9");
  });
});

describe("SignedOutLanding once anyone can make an account", () => {
  it("hands the panels the sign-up offer", async () => {
    m.env.mockResolvedValue({ PUBLIC_LANDING_ENABLED: "true", OPEN_SIGN_UP_ENABLED: "true" });
    const [, page] = ((await SignedOutLanding()) as ReactElement<{ children: ReactElement<Record<string, unknown>>[] }>).props.children;
    expect(page.props.open).toMatchObject({ welcome: null });
  });
});

describe("SignedOutLanding for a visitor who came from an invite page", () => {
  const openFor = async (invite?: string | string[]) => {
    const [, page] = ((await SignedOutLanding(invite)) as ReactElement<{ children: ReactElement<Record<string, unknown>>[] }>).props.children;
    return page.props.open;
  };
  beforeEach(() => m.env.mockResolvedValue({ PUBLIC_LANDING_ENABLED: "true", WELCOME_CREDITS_ENABLED: "true", PAYMENTS_ENABLED: "true" }));

  it("opens the panels while the code takes people, and leads back to its page", async () => {
    m.join.mockResolvedValue({ kind: "email" });
    expect(await openFor("max4qk")).toEqual({ welcome: 15, to: "/join/MAX4QK" });
    expect(m.join).toHaveBeenCalledWith("MAX4QK", null);
  });

  it("draws the ordinary landing for a full, ended or retired code", async () => {
    for (const view of [{ kind: "closed", closed: "full" }, { kind: "closed", closed: "revoked" }, { kind: "launched" }]) {
      m.join.mockResolvedValue(view);
      expect(await openFor("MAX4QK")).toBeNull();
    }
  });

  it("reads nothing for a value that is not a code", async () => {
    for (const raw of [undefined, "", "//evil.example", "a".repeat(43), ["MAX4QK", "MAX4QK"]]) expect(await openFor(raw)).toBeNull();
    expect(m.join).not.toHaveBeenCalled();
  });

  it("still draws the page when the code cannot be read", async () => {
    m.join.mockRejectedValue(new Error("down"));
    expect(await openFor("MAX4QK")).toBeNull();
    expect(m.survived).toHaveBeenCalled();
  });
});

describe("landingMetadata", () => {
  it("is null while PUBLIC_LANDING_ENABLED is off, decided with no account", async () => {
    m.env.mockResolvedValue({});
    expect(await landingMetadata()).toBeNull();
    expect(m.env).toHaveBeenCalledWith(null);
  });

  it("carries title, description, canonical, an Open Graph card with the picture and no robots override while on", async () => {
    m.env.mockResolvedValue({ PUBLIC_LANDING_ENABLED: "true" });
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "the99.example");
    const meta = (await landingMetadata())!;
    vi.unstubAllEnvs();
    expect(String(meta.metadataBase)).toBe("https://the99.example/");
    expect(new URL(meta.alternates!.canonical as string, meta.metadataBase as URL).href).toBe("https://the99.example/");
    expect(new URL(meta.openGraph!.url as string, meta.metadataBase as URL).href).toBe("https://the99.example/");
    expect(meta.title).toBe(landingCopy.meta.title);
    expect(meta.description).toBe(landingCopy.meta.description);
    expect(meta.alternates).toEqual({ canonical: "/" });
    expect(meta.openGraph).toEqual({
      title: landingCopy.meta.title,
      description: landingCopy.meta.description,
      url: "/",
      type: "website",
      siteName: landingCopy.topBar.wordmarkPhone,
      images: [expect.objectContaining({ url: "/link-preview/home.jpg", width: 1200, height: 630 })],
    });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
    expect(meta).not.toHaveProperty("robots");
  });
});
