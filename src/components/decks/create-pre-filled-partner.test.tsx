// The partner slot on the New deck screen a commander's page opens: the sheet lists the player's partners, a press picks one,
// and the pair reaches the create, the Guided offer and the empty row's count.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { availabilityCopy } from "../../lib/copy/availability";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { addPanelCopy, renameCopy } from "../../lib/copy/decks-builder";
import { partnerAddCopy } from "../../lib/copy/partner-add";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import type { PartnerOwned } from "../../lib/decks/partner-choices";
import type { GuidedOffer } from "../../lib/guided/offer";

const createDeck = vi.hoisted(() => vi.fn(async () => {}));
const guidedOfferAction = vi.hoisted(() => vi.fn());
vi.mock("../../app/decks/actions", () => ({ createDeck }));
vi.mock("../../app/decks/guided-actions", () => ({
  guidedOfferAction, hideGuidedIntroAction: vi.fn(), readWordsAction: vi.fn(), readCommanderReadAction: vi.fn(),
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const { CreatePreFilled } = await import("./create-pre-filled");
const { PARTNER_SEARCH_OVER } = await import("./partner-sheet");

const copy = deckImportCopy.commander;
const ADD = partnerAddCopy.section.title("generic");
const TYMNA = "0000aaaa-0000-4000-8000-00000000000c";
const base = { oracleId: TYMNA, name: "Tymna the Weaver", typeLine: "Legendary Creature", colorIdentity: ["B", "W"], imageUri: null };
const partner = (oracleId: string, name: string, colorIdentity = ["G", "U"]) =>
  ({ oracleId, name, colorIdentity, imageUri: null, oracleText: "Partner", typeLine: "Legendary Creature", poolCount: 12, held: null as PartnerOwned["held"] });
const THRASIOS = partner("thrasios", "Thrasios, Triton Hero");
const pairing = (partners = [THRASIOS, partner("kraum", "Kraum, Ludevic's Opus", ["R", "U"])]) =>
  ({ ability: { kind: "generic" as const }, yours: partners, toBuy: [], newestAsOf: null });
// The slot is drawn twice, for each width; both open the one sheet.
const add = () => fireEvent.click(screen.getAllByRole("button", { name: copy.addPartnerAria(ADD, base.name) })[0]);
const pick = (name: RegExp) => fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name }));

beforeEach(() => { createDeck.mockClear(); guidedOfferAction.mockReset(); });

describe("CreatePreFilled's partner slot", () => {
  it("draws none for a commander that cannot pair", () => {
    render(<CreatePreFilled {...base} />);
    expect(screen.queryByText(ADD)).toBeNull();
  });

  it("picks a partner from the sheet, closes it, and creates the deck with the pair and the picks", async () => {
    render(<CreatePreFilled {...base} pairing={pairing()} selectedOracleIds={["card-1"]} />);
    add();
    expect(screen.getByRole("dialog", { name: copy.pairingSheet(base.name, "partner") })).toBeTruthy();
    pick(/Thrasios/);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getAllByRole("group", { name: THRASIOS.name })).toHaveLength(2);
    // The button that opened the sheet is gone, so focus lands on the slot's Change.
    expect(document.activeElement?.textContent).toBe(copy.change);
    expect(screen.getByText(guidedBuildCopy.choice.empty.pair(base.name, "Thrasios"))).toBeTruthy();
    fireEvent.change(screen.getByLabelText(renameCopy.fieldAria), { target: { value: "Blue Farm" } });
    await act(async () => fireEvent.submit(screen.getByLabelText(renameCopy.fieldAria).closest("form")!));
    expect(createDeck).toHaveBeenCalledWith(TYMNA, "Blue Farm", ["card-1"], "thrasios", null, "free");
  });

  it("Remove goes back to one commander", async () => {
    render(<CreatePreFilled {...base} pairing={pairing()} />);
    add();
    pick(/Thrasios/);
    fireEvent.click(screen.getAllByRole("button", { name: copy.remove })[0]);
    expect(screen.getAllByText(ADD)).toHaveLength(2);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(copy.addPartnerAria(ADD, base.name));
    fireEvent.change(screen.getByLabelText(renameCopy.fieldAria), { target: { value: "Solo" } });
    await act(async () => fireEvent.submit(screen.getByLabelText(renameCopy.fieldAria).closest("form")!));
    expect(createDeck).toHaveBeenCalledWith(TYMNA, "Solo", undefined, null, null, "free");
  });

  it("stops counting a carried pick once it is the partner", () => {
    const carried = [THRASIOS, partner("card-1", "Sol Ring")].map((c) => ({ oracleId: c.oracleId, name: c.name, imageUri: null, owned: true, availability: null }));
    render(<CreatePreFilled {...base} pairing={pairing()} selectedOracleIds={carried.map((c) => c.oracleId)} picks={carried} />);
    expect(screen.getByText(guidedBuildCopy.choice.picks.label(2))).toBeTruthy();
    add();
    pick(/Thrasios/);
    expect(screen.getByText(guidedBuildCopy.choice.picks.label(1))).toBeTruthy();
    expect(screen.getByText(guidedBuildCopy.choice.withPicks.emptyPairOne(base.name, "Thrasios", 97))).toBeTruthy();
  });

  it("holds the slot while the deck is being created", async () => {
    createDeck.mockReturnValueOnce(new Promise(() => {}));
    render(<CreatePreFilled {...base} pairing={pairing()} />);
    fireEvent.change(screen.getByLabelText(renameCopy.fieldAria), { target: { value: "Solo" } });
    await act(async () => fireEvent.submit(screen.getByLabelText(renameCopy.fieldAria).closest("form")!));
    expect(screen.getAllByRole("button", { name: copy.addPartnerAria(ADD, base.name) })[0].getAttribute("aria-disabled")).toBe("true");
    add();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("reads the Guided offer again for the pair, waiting on the row meanwhile", async () => {
    const offer = { strategies: [], allowance: { used: 0, limit: 3, reopensAt: null, nextAt: null, payments: false } } as unknown as GuidedOffer;
    let answer: (o: GuidedOffer | null) => void = () => {};
    guidedOfferAction.mockReturnValue(new Promise((r) => { answer = r; }));
    render(<CreatePreFilled {...base} pairing={pairing()} guided={offer} />);
    add();
    pick(/Thrasios/);
    await vi.waitFor(() => expect(guidedOfferAction).toHaveBeenCalledWith(TYMNA, "thrasios"));
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
    await act(async () => answer(null));
    expect(screen.queryByRole("radio", { name: /Guided build/ })).toBeNull();
  });

  it("lists the partners to buy under the player's own, and the picked one keeps its buy tag", async () => {
    const tana = { ...partner("tana", "Tana, the Bloodsower", ["R", "G"]), price: null };
    render(<CreatePreFilled {...base} pairing={{ ...pairing([THRASIOS]), toBuy: [tana] }} />);
    expect(screen.getAllByText(copy.partnerYoursAndBuy("Partner", 1, 1, "partner"))).toHaveLength(2);
    add();
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([copy.partnerGroupYours(1), copy.partnerGroupBuy(1)]);
    expect(sheet.getByRole("button", { name: /Thrasios/ }).textContent).not.toContain(addPanelCopy.unowned.tag);
    expect(sheet.getByRole("button", { name: /Tana/ }).textContent).toContain(addPanelCopy.unowned.tag);
    pick(/Tana/);
    expect(screen.getAllByRole("group", { name: tana.name })[0].textContent).toContain(addPanelCopy.unowned.tag);
    fireEvent.change(screen.getByLabelText(renameCopy.fieldAria), { target: { value: "Pair" } });
    await act(async () => fireEvent.submit(screen.getByLabelText(renameCopy.fieldAria).closest("form")!));
    expect(createDeck).toHaveBeenCalledWith(TYMNA, "Pair", undefined, "tana", null, "free");
  });

  it("marks an owned partner with no free copy, in the row and in the slot, and names no deck", () => {
    const held = { owned: 1, hard: 1, soft: 0, free: 0, claims: [{ id: "d1", name: "Elves", quantity: 1, mature: true, pending: false, commander: false, senior: true }] };
    render(<CreatePreFilled {...base} pairing={pairing([{ ...THRASIOS, held }])} />);
    add();
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: /Thrasios/ }).textContent).toContain(availabilityCopy.marker.hard);
    expect(screen.queryByText(/Elves/)).toBeNull();
    pick(/Thrasios/);
    expect(screen.getAllByRole("group", { name: THRASIOS.name })[0].textContent).toContain(availabilityCopy.marker.hard);
    expect(screen.queryByText(/Elves/)).toBeNull();
  });

  it("searches only a long list, across both groups", () => {
    const many = Array.from({ length: PARTNER_SEARCH_OVER }, (_, i) => ({ ...partner(`p${i}`, `Partner ${i}`), price: null }));
    const long = render(<CreatePreFilled {...base} pairing={{ ...pairing([THRASIOS]), toBuy: many }} />);
    add();
    fireEvent.change(screen.getByLabelText(addPanelCopy.createPicker.searchAria), { target: { value: "thra" } });
    expect(within(screen.getByRole("dialog")).queryByRole("button", { name: /Partner 1/ })).toBeNull();
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: /Thrasios/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(addPanelCopy.createPicker.searchAria), { target: { value: "partner 1" } });
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: /Partner 1/ })).toBeTruthy();
    expect(within(screen.getByRole("dialog")).queryByText(copy.partnerGroupYours(1))).toBeNull();
    long.unmount();
    // None owned: the slot counts only the ones to buy.
    render(<CreatePreFilled {...base} pairing={{ ...pairing([]), toBuy: many.slice(0, 2) }} />);
    expect(screen.getAllByText(copy.partnerBuyOnly("Partner", 2, "partner"))).toHaveLength(2);
    add();
    expect(screen.queryByLabelText(addPanelCopy.createPicker.searchAria)).toBeNull();
  });

  it("words itself for a Background, as Change commander does", () => {
    const cultist = { ...partner("cultist", "Cultist of the Absolute", ["B"]), typeLine: "Legendary Enchantment — Background", oracleText: null, price: null };
    render(<CreatePreFilled {...base} pairing={{ ability: { kind: "chooseBackground" }, yours: [], toBuy: [cultist], newestAsOf: null }} />);
    expect(screen.getAllByText(copy.partnerLabel("background"))).toHaveLength(2);
    expect(screen.getAllByText(copy.partnerBuyOnly("Choose a Background", 1, "background"))).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: copy.addPartnerAria(partnerAddCopy.section.title("chooseBackground"), base.name) })[0]);
    expect(screen.getByRole("dialog", { name: copy.pairingSheet(base.name, "background") })).toBeTruthy();
  });
});
