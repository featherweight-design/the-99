// The lean, through a REAL profile and the REAL verdict. Since the Dec 14, 2026 rules a two-card combo puts a
// deck at High-Power whatever its tutors reach (bracket verdicts V2), so the verdict never leans and the line
// is never drawn. Its copy stays for readings stored before them.
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import type { BrowseCard } from "../../lib/collection/browse";
import { slotDeck } from "../../lib/bracket/slot";
import type { ComboRef } from "../../lib/profile/types";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { COMMANDER, deckProfile, profileCard } from "./__fixtures__/deck-profile";

vi.mock("../../app/collection/actions", () => ({
  setCardArtPreference: vi.fn(async () => true),
  clearCardArtPreference: vi.fn(async () => {}),
}));
vi.mock("../../app/decks/actions", () => ({ setCardProxied: vi.fn(async () => ({ ok: true })) }));

const { CardDetailProvider } = await import("../cards/card-detail-provider");
// The modal is loaded on demand; loaded here, after the mocks, a press draws it in the same tick.
await (await import("../cards/card-detail-provider")).warmCardModal();
const { AnalysisPanel } = await import("./analysis-panel");

const copy = deckAnalysisCopy;

const combo = (pieces: [string, string]): ComboRef => ({
  variantId: "1295-2853",
  cards: pieces.map((p) => ({ oracleId: p, name: p })),
  produces: ["Win the game"],
  bracketTag: "ruthless",
  usesCommander: false,
  manaValueNeeded: 0,
  manaNeeded: null,
  steps: null,
  notablePrerequisites: null,
});

/** A combo in the list, and tutors that each find ONE half, so together they cover the pair. */
const REACHABLE = () =>
  deckProfile({
    cards: [COMMANDER, ...["oracle", "lash", "t-oracle", "t-lash"].map((id) => profileCard(id))],
    twoCardCombos: [combo(["oracle", "lash"])],
    tutorIds: new Set(["t-oracle", "t-lash"]),
    tutorReaches: (tutor, piece) => tutor === `t-${piece.oracleId}`,
  });

/** The same combo with nothing in the deck that searches for either half. */
const DRAW_ONLY = () =>
  deckProfile({
    cards: [COMMANDER, profileCard("oracle"), profileCard("lash")],
    twoCardCombos: [combo(["oracle", "lash"])],
  });

/** One half IS the commander, and one tutor finds the other. */
const COMMANDER_HALF = () =>
  deckProfile({
    cards: [COMMANDER, profileCard("lash"), profileCard("t-lash")],
    twoCardCombos: [{ ...combo([COMMANDER.oracleId, "lash"]), usesCommander: true }],
    tutorIds: new Set(["t-lash"]),
    tutorReaches: (tutor, piece) => tutor === `t-${piece.oracleId}`,
  });

const card = (oracleId: string) =>
  ({
    oracleId, name: oracleId, typeLine: "Instant", manaCost: "{U}", cmc: 1, oracleText: null,
    keywords: [], rarity: "rare", colorIdentity: [], imageUri: null, printings: [], owned: [],
    proxiedBy: [],
  }) as unknown as BrowseCard;

const draw = (profile: ReturnType<typeof deckProfile>) =>
  render(
    <CardDetailProvider fetchCard={async (id) => card(id)}>
      <AnalysisPanel state={{ kind: "ready", profile, analyzedAt: new Date().toISOString(), fresh: true, versionNumber: null }} onRequest={() => {}} />
    </CardDetailProvider>,
  );

describe("the lean, retired by the Dec 14, 2026 rules", () => {
  it("is not drawn on a deck whose tutors reach both halves: the combo alone reads High-Power", () => {
    const profile = REACHABLE();
    expect(slotDeck(profile).permits).toEqual([4, 5]);
    expect(slotDeck(profile).lean).toBeNull();
    draw(profile);
    expect(screen.queryByTestId("lean-line")).toBeNull();
  });

  it("is not drawn on a draw-only deck either, which reads the same", () => {
    const profile = DRAW_ONLY();
    expect(slotDeck(profile).permits).toEqual([4, 5]);
    draw(profile);
    expect(screen.queryByTestId("lean-line")).toBeNull();
  });

  it("is not drawn when a half is the commander", () => {
    const profile = COMMANDER_HALF();
    expect(slotDeck(profile).permits).toEqual([4, 5]);
    draw(profile);
    expect(screen.queryByTestId("lean-line")).toBeNull();
  });

  it("joins every reading's parts into its sentence", () => {
    for (const k of ["reachable", "reachableCommander", "reachableZone", "oneHalf", "drawOnly"] as const) {
      expect(copy.lean[`${k}Parts`]("a", "b").join("")).toBe(copy.lean[k]("a", "b"));
    }
  });
});
