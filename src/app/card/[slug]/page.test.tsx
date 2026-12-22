import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
const env = vi.hoisted(() => ({ value: { PUBLIC_PAGES_ENABLED: "true" } as Record<string, string> }));
const hit = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("../../../lib/public/cached-card", () => ({ readPublicCard: read }));
const story = vi.hoisted(() => vi.fn(async () => null));
vi.mock("../../../lib/public/card-story", () => ({ readCardStory: story }));
vi.mock("../../../lib/flags/snapshot", () => ({ resolveFlags: vi.fn(async () => env.value as unknown as NodeJS.ProcessEnv) }));
vi.mock("../../../lib/rate/anon", () => ({ observeAnonymousHit: hit }));
const captured = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/sentry/capture", () => ({ captureServerError: captured }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.9" }) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
  permanentRedirect: (to: string) => { throw new Error(`308 ${to}`); },
}));
vi.mock("../../../components/public/card-page", () => ({ PublicCardPage: () => null }));
const saveLaunchEmail = vi.hoisted(() => vi.fn());
vi.mock("../../landing-actions", () => ({ saveLandingLaunchEmailAction: saveLaunchEmail }));

import PublicCardRoute, { generateMetadata } from "./page";
import { publicPagesCopy } from "../../../lib/copy/public-pages";

const route = (slug: string) => PublicCardRoute({ params: Promise.resolve({ slug }) });
const card = { name: "Sol Ring", printings: [] };

beforeEach(() => {
  read.mockReset();
  hit.mockClear();
  env.value = { PUBLIC_PAGES_ENABLED: "true" };
});

describe("the public card route", () => {
  it("answers 404, never a sign-in redirect, while the switch is off, and reads nothing", async () => {
    env.value = {};
    await expect(route("sol-ring-0b3f2c9e6a41")).rejects.toThrow("NOT_FOUND");
    expect(read).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown or ambiguous address", async () => {
    for (const kind of ["not-found", "ambiguous"]) {
      read.mockResolvedValue({ kind });
      await expect(route("x-0b3f2c9e6a41")).rejects.toThrow("NOT_FOUND");
    }
    expect(hit).not.toHaveBeenCalled();
  });

  it("308s a wrong name part to the canonical address", async () => {
    read.mockResolvedValue({ kind: "ok", card, canonicalSlug: "sol-ring-0b3f2c9e6a41" });
    await expect(route("sol-rnig-0b3f2c9e6a41")).rejects.toThrow("308 /card/sol-ring-0b3f2c9e6a41");
  });

  it("draws the canonical address and counts the anonymous read", async () => {
    read.mockResolvedValue({ kind: "ok", card, canonicalSlug: "sol-ring-0b3f2c9e6a41" });
    expect(await route("sol-ring-0b3f2c9e6a41")).toBeTruthy();
    expect(hit).toHaveBeenCalledTimes(1);
  });

  it("hands the signed-out block the launch list's action only while the public landing is on", async () => {
    read.mockResolvedValue({ kind: "ok", card, canonicalSlug: "sol-ring-0b3f2c9e6a41" });
    const handed = async () => ((await route("sol-ring-0b3f2c9e6a41")) as ReactElement<{ launchAction: unknown }>).props.launchAction;
    expect(await handed()).toBeNull();
    env.value = { PUBLIC_PAGES_ENABLED: "true", PUBLIC_LANDING_ENABLED: "true" };
    expect(await handed()).toBe(saveLaunchEmail);
  });

  it("hands the signed-out block the sign-up offer only while anyone can make an account", async () => {
    read.mockResolvedValue({ kind: "ok", card, canonicalSlug: "sol-ring-0b3f2c9e6a41" });
    const offered = async () => ((await route("sol-ring-0b3f2c9e6a41")) as ReactElement<{ open: unknown }>).props.open;
    expect(await offered()).toBeNull();
    env.value = { PUBLIC_PAGES_ENABLED: "true", OPEN_SIGN_UP_ENABLED: "true" };
    expect(await offered()).toEqual({ welcome: null });
  });

  it("reads the story box for the pictured printing's set, with the piece row only under LORE_ENABLED", async () => {
    const pictured = { ...card, oracleId: "o-1", scryfallId: "s-2", printings: [{ scryfallId: "s-2", setCode: "soc" }, { scryfallId: "s-1", setCode: "lea" }] };
    read.mockResolvedValue({ kind: "ok", card: pictured, canonicalSlug: "sol-ring-0b3f2c9e6a41" });
    await route("sol-ring-0b3f2c9e6a41");
    expect(story).toHaveBeenLastCalledWith({ oracleId: "o-1", setCode: "soc", loreOn: false, now: expect.any(Date) });
    env.value = { PUBLIC_PAGES_ENABLED: "true", LORE_ENABLED: "true" };
    await route("sol-ring-0b3f2c9e6a41");
    expect(story).toHaveBeenLastCalledWith(expect.objectContaining({ loreOn: true }));
  });

  it("draws the card without the story box when the story read fails", async () => {
    read.mockResolvedValue({ kind: "ok", card, canonicalSlug: "sol-ring-0b3f2c9e6a41" });
    story.mockRejectedValueOnce(new Error("pool"));
    expect(await route("sol-ring-0b3f2c9e6a41")).toBeTruthy();
    expect(captured).toHaveBeenCalledWith("card-story", expect.any(Error));
  });

  describe("its metadata (C2)", () => {
    const meta = (slug: string) => generateMetadata({ params: Promise.resolve({ slug }) });
    const sol = {
      name: "Sol Ring", typeLine: "Artifact", faces: [{ name: "Sol Ring", typeLine: "Artifact" }], oracleText: "{T}: Add {C}{C}.", printings: [],
    };

    it("is the card's title, description, canonical address and large-image card, from the same read", async () => {
      read.mockResolvedValue({ kind: "ok", card: sol, canonicalSlug: "sol-ring-6ad8011d3471" });
      const m = await meta("sol-rnig-6ad8011d3471");
      expect(m.title).toBe("Sol Ring · The 99");
      expect(m.description).toBe("Artifact. {T}: Add {C}{C}.");
      expect(m.alternates?.canonical).toBe("/card/sol-ring-6ad8011d3471");
      expect(m.openGraph).toMatchObject({ title: "Sol Ring · The 99", url: "/card/sol-ring-6ad8011d3471", type: "website", siteName: publicPagesCopy.shell.wordmarkPhone });
      expect(m.twitter).toMatchObject({ card: "summary_large_image", title: "Sol Ring · The 99" });
      expect(read).toHaveBeenCalledWith("sol-rnig-6ad8011d3471");
      // The metadata counts nothing: the page does, once.
      expect(hit).not.toHaveBeenCalled();
    });

    it("says nothing about a card while the switch is off, or for an address that does not resolve", async () => {
      env.value = {};
      expect(await meta("sol-ring-6ad8011d3471")).toEqual({});
      expect(read).not.toHaveBeenCalled();
      env.value = { PUBLIC_PAGES_ENABLED: "true" };
      for (const kind of ["not-found", "ambiguous"]) {
        read.mockResolvedValue({ kind });
        expect(await meta("x-0b3f2c9e6a41")).toEqual({});
      }
    });
  });
});
