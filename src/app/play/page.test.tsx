// /play's wiring (#3564, #3565): the seat starts on a deck only when `?deck=` names one of the viewer's, Close goes to that
// deck's Games tab, and the signature card reaches the seat only with the friend links switch on.
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const DECK = vi.hoisted(() => "11111111-1111-4111-8111-111111111111");
const flags = vi.hoisted(() => ({ on: false }));
const ownHeaderFace = vi.hoisted(() => vi.fn(async () => ({ name: "Hugh", art: "sig-art", commander: null })));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "u1" }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => ({ FRIEND_LINKS_ENABLED: flags.on ? "true" : undefined }) }));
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
  flags.on = false;
  ownHeaderFace.mockClear();
});

describe("/play", () => {
  it("starts on the deck ?deck= names and closes to its Games tab", async () => {
    const p = await props({ deck: DECK, from: "deck" });
    expect(p.start).toBe(DECK);
    expect(p.closeHref).toBe(`/decks/${DECK}?tab=games`);
    expect(p.from).toBe("deck");
  });

  it("starts on no deck from Home and closes to Home", async () => {
    const p = await props({ from: "home" });
    expect(p.start).toBeNull();
    expect(p.closeHref).toBe("/");
  });

  it("draws the signature card only with the friend links switch on", async () => {
    expect((await props({})).ownArt).toBeNull();
    expect(ownHeaderFace).not.toHaveBeenCalled();
    flags.on = true;
    expect((await props({})).ownArt).toBe("sig-art");
  });
});
