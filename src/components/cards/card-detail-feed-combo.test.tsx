// See the combo from What's new opens at the press (Hugh, 2026-12-24): on its shapes, or on the combo this session kept. One
// that can no longer be shown is the card's details, with no combo left standing under them.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BrowseCard } from "../../lib/collection/browse";
import type { CardCombo } from "../../lib/combos/near-combos";
import { noteReader } from "../../lib/session/session-reads";

const a = vi.hoisted(() => ({ getCardDetail: vi.fn(), getComboSheet: vi.fn() }));
vi.mock("../../app/card-detail-action", () => a);
vi.mock("../../app/collection/actions", () => ({ setCardArtPreference: vi.fn(async () => true), clearCardArtPreference: vi.fn(async () => {}) }));
vi.mock("../../app/decks/actions", () => ({ addCardToDeck: vi.fn() }));

const { CardDetailProvider, useCardDetail, warmCardModal } = await import("./card-detail-provider");
await warmCardModal();

const POLY = {
  oracleId: "o-poly", name: "Polyraptor", typeLine: "Creature", manaCost: "{2}", cmc: 2, oracleText: null, keywords: [], rarity: "rare",
  colorIdentity: [], imageUri: null, printedName: null, quantity: 0, printings: [], setCodes: [], primarySetCode: "", preferredPrinting: null,
} as unknown as BrowseCard;
const COMBO: CardCombo = {
  variantId: "v-1",
  others: [{ oracleId: "o-surge", name: "Warstorm Surge", state: "spare", mustBeCommander: false, decks: [], where: { kind: "spare" }, imageUri: null, isCommander: false }],
  produces: ["Infinite damage"], steps: null, manaNeeded: null, manaValueNeeded: 0, notablePrerequisites: null, usesCommander: false,
};
function Press() {
  const { open } = useCardDetail();
  return <button type="button" onClick={() => open("o-poly", undefined, undefined, { combo: true, comboVariantId: "v-1", comboOnly: {} })}>see</button>;
}
const mount = () => render(<CardDetailProvider fetchCard={vi.fn(async () => POLY)}><Press /></CardDetailProvider>);
const see = () => act(async () => { fireEvent.click(screen.getByText("see")); });
const combo = () => document.querySelector("[data-card-combo=v-1]");

beforeEach(() => { a.getComboSheet.mockReset(); noteReader("me"); });
afterEach(() => { cleanup(); noteReader(null); });

/** Reads the combo once, so the session keeps it, and leaves. */
const keep = async () => {
  a.getComboSheet.mockResolvedValueOnce(COMBO);
  mount();
  await see();
  expect(combo()).not.toBeNull();
  cleanup();
};

describe("a combo opened from the feed", () => {
  it("opens on its shapes at the press, then draws the combo", async () => {
    let land!: (v: CardCombo) => void;
    a.getComboSheet.mockReturnValue(new Promise((r) => { land = r; }));
    mount();
    await see();
    expect(screen.getByTestId("combo-loading")).toBeTruthy();
    await act(async () => { land(COMBO); });
    expect(screen.queryByTestId("combo-loading")).toBeNull();
    expect(combo()).not.toBeNull();
  });

  it("draws the one kept from earlier at the press, and keeps it when the read behind it fails", async () => {
    await keep();
    a.getComboSheet.mockRejectedValueOnce(new Error("offline"));
    mount();
    await see();
    expect(combo()).not.toBeNull();
    expect(document.getElementById("card-modal-title")).toBeNull();
  });

  it("gives way to the card's details when the combo can no longer be shown, kept or not", async () => {
    await keep();
    a.getComboSheet.mockResolvedValueOnce(null);
    mount();
    await see();
    await waitFor(() => expect(document.getElementById("card-modal-title")).toHaveTextContent("Polyraptor"));
    expect(combo()).toBeNull();
  });
});
