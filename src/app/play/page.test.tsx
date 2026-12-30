// /play's wiring (#3564, #3565): the seat starts on a deck only when `?deck=` names one of the viewer's, Close goes to that
// deck's Games tab, and the signature card reaches the seat.
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const DECK = vi.hoisted(() => "11111111-1111-4111-8111-111111111111");
const ownHeaderFace = vi.hoisted(() => vi.fn(async () => ({ name: "Hugh", art: "sig-art", commander: null })));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "u1" }));
const flags = vi.hoisted(() => ({ on: {} as Record<string, string> }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => flags.on }));
vi.mock("./stack-actions", () => ({ searchStackCards: async () => [] }));
vi.mock("../../lib/social/friends", () => ({ ownHeaderFace }));
vi.mock("../../lib/social/play-pods", () => ({ playPods: async () => [] }));
vi.mock("../../lib/social/rule-zero", () => ({ friendsSetup: async () => [] }));
vi.mock("../../lib/tracker/play-setup", async (orig) => {
  const real = await orig<typeof import("../../lib/tracker/play-setup")>();
  const deck = { deckId: DECK, name: "Sai", commander: { name: "Sai", artCropUri: null }, partner: null };
  return { ...real, loadPlaySetup: async () => ({ decks: [deck] }) };
});
vi.mock("../../components/tracker/quick-play", () => ({ QuickPlay: () => null }));

import QuickPlayPage from "./page";

const props = async (query: Record<string, string>) => {
  const root = (await QuickPlayPage({ searchParams: Promise.resolve(query) })) as ReactElement<{ children: ReactElement<Record<string, unknown>> }>;
  return root.props.children.props;
};

beforeEach(() => {
  ownHeaderFace.mockClear();
});

describe("/play", () => {
  it("starts on the deck ?deck= names and closes to its Games tab", async () => {
    const p = await props({ deck: DECK, from: "deck" });
    expect(p.start).toBe(DECK);
    expect(p.closeHref).toBe(`/decks/${DECK}?tab=games`);
    expect(p.from).toBe("deck");
  });

  it("hands the tracker the stack guide's search only while its switch is on", async () => {
    expect((await props({})).stackSearch).toBeUndefined();
    flags.on = { STACK_GUIDE_ENABLED: "true" };
    expect((await props({})).stackSearch).toBeTypeOf("function");
    flags.on = {};
  });

  it("starts on no deck from Home and closes to Home", async () => {
    const p = await props({ from: "home" });
    expect(p.start).toBeNull();
    expect(p.closeHref).toBe("/");
  });

  it("draws the signature card", async () => {
    expect((await props({})).ownArt).toBe("sig-art");
    expect(ownHeaderFace).toHaveBeenCalledWith("u1");
  });
});
