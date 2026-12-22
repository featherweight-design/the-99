import { isValidElement, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const load = vi.hoisted(() => vi.fn());
const env = vi.hoisted(() => ({ value: { PUBLIC_PAGES_ENABLED: "true" } as Record<string, string> }));
const hit = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("../../../lib/social/public-deck", () => ({ loadPublicDeck: load }));
vi.mock("../../../lib/flags/snapshot", () => ({ resolveFlags: vi.fn(async () => env.value as unknown as NodeJS.ProcessEnv) }));
vi.mock("../../../lib/rate/anon", () => ({ observeAnonymousHit: hit }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.9" }) }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("../../../components/public/deck-page", () => ({ PublicDeckPage: () => null }));
const saveLaunchEmail = vi.hoisted(() => vi.fn());
vi.mock("../../landing-actions", () => ({ saveLandingLaunchEmailAction: saveLaunchEmail }));

import PublicDeckRoute, { dynamic, generateMetadata } from "./page";

const TOKEN = "Ab3_-Zz09xYq";
const params = { params: Promise.resolve({ token: TOKEN }) };
const deck = {
  name: "Prime Time", commanders: [{ name: "Zimone, Infinite Analyst" }], cards: [], colorIdentity: ["G", "U"],
  artCropUri: null, built: 2, bodySize: 99, commanderPage: true,
};

beforeEach(() => {
  load.mockReset();
  hit.mockClear();
  env.value = { PUBLIC_PAGES_ENABLED: "true" };
});

describe("the public deck route", () => {
  it("is read on every request", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("answers 404 for a token no live deck holds, and counts nothing", async () => {
    load.mockResolvedValue(null);
    await expect(PublicDeckRoute(params)).rejects.toThrow("NOT_FOUND");
    expect(load).toHaveBeenCalledWith(TOKEN);
    expect(hit).not.toHaveBeenCalled();
  });

  it("draws the deck, with card links only while the public pages answer", async () => {
    load.mockResolvedValue(deck);
    const on = await PublicDeckRoute(params);
    expect(isValidElement(on) && (on.props as { links: boolean }).links).toBe(true);
    expect(hit).toHaveBeenCalledOnce();
    env.value = {};
    const off = await PublicDeckRoute(params);
    expect(isValidElement(off) && (off.props as { links: boolean }).links).toBe(false);
  });

  it("hands the signed-out block the launch list's action only while the public landing is on", async () => {
    load.mockResolvedValue(deck);
    const handed = async () => ((await PublicDeckRoute(params)) as ReactElement<{ launchAction: unknown }>).props.launchAction;
    expect(await handed()).toBeNull();
    env.value = { PUBLIC_PAGES_ENABLED: "true", PUBLIC_LANDING_ENABLED: "true" };
    expect(await handed()).toBe(saveLaunchEmail);
  });

  it("hands the signed-out block the sign-up offer only while anyone can make an account", async () => {
    load.mockResolvedValue(deck);
    const offered = async () => ((await PublicDeckRoute(params)) as ReactElement<{ open: unknown }>).props.open;
    expect(await offered()).toBeNull();
    env.value = { PUBLIC_PAGES_ENABLED: "true", OPEN_SIGN_UP_ENABLED: "true" };
    expect(await offered()).toEqual({ welcome: null });
  });
});

describe("the public deck page's tags", () => {
  it("are never indexed and send no referrer", async () => {
    load.mockResolvedValue(deck);
    const meta = await generateMetadata(params);
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.referrer).toBe("no-referrer");
    expect(String(meta.title)).toContain("Prime Time");
    expect(JSON.stringify(meta.openGraph)).toContain(`/d/${TOKEN}`);
  });

  it("say nothing of a deck behind a dead link", async () => {
    load.mockResolvedValue(null);
    const meta = await generateMetadata(params);
    expect(meta).toEqual({ robots: { index: false, follow: false } });
  });
});
