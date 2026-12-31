import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { OpenPrecon, OpenPreconCard } from "../../../lib/precons/open-read";

const providerProps = vi.hoisted(() => ({ picks: null as unknown, views: null as unknown }));
vi.mock("../../cards/card-detail-provider", async () => (await import("../../../test/card-detail-mock")).withSplitHooks({
  CardDetailProvider: ({ children, deckPrintingPicks, viewPrintings }: { children: React.ReactNode; deckPrintingPicks?: unknown; viewPrintings?: unknown }) => {
    providerProps.picks = deckPrintingPicks;
    providerProps.views = viewPrintings;
    return children;
  },
  // `registerSheet` for the Overview modal (`ModalChrome`), which registers itself with the provider.
  useCardDetail: () => ({ open: vi.fn(), registerSheet: () => () => {}, openOracleId: null, revealing: false }),
  useCardDetailIfAny: () => ({ open: vi.fn(), registerSheet: () => () => {}, openOracleId: null, revealing: false }),
  cardDetailCopy: { triggerAria: (name: string) => `View details for ${name}` },
  useCardTrigger: () => ({ intent: {}, hover: {}, pending: false, openFrom: vi.fn() }),
  CardDetailTrigger: ({ children, name, siblings }: { children: React.ReactNode; name: string; siblings?: readonly { oracleId: string }[] }) => (
    <button type="button" aria-label={name} data-siblings={(siblings ?? []).map((s) => s.oracleId).join(",")}>{children}</button>
  ),
}));
vi.mock("../../cards/card-detail-context", async () => (await import("../../../test/card-detail-mock")).withSplitHooks({
  CardSet: ({ children }: { children: React.ReactNode }) => children, useCardSet: () => () => null,
  CardDetailProvider: ({ children, deckPrintingPicks, viewPrintings }: { children: React.ReactNode; deckPrintingPicks?: unknown; viewPrintings?: unknown }) => {
    providerProps.picks = deckPrintingPicks;
    providerProps.views = viewPrintings;
    return children;
  },
  // `registerSheet` for the Overview modal (`ModalChrome`), which registers itself with the provider.
  useCardDetail: () => ({ open: vi.fn(), registerSheet: () => () => {}, openOracleId: null, revealing: false }),
  useCardDetailIfAny: () => ({ open: vi.fn(), registerSheet: () => () => {}, openOracleId: null, revealing: false }),
  cardDetailCopy: { triggerAria: (name: string) => `View details for ${name}` },
  useCardTrigger: () => ({ intent: {}, hover: {}, pending: false, openFrom: vi.fn() }),
  CardDetailTrigger: ({ children, name, siblings }: { children: React.ReactNode; name: string; siblings?: readonly { oracleId: string }[] }) => (
    <button type="button" aria-label={name} data-siblings={(siblings ?? []).map((s) => s.oracleId).join(",")}>{children}</button>
  ),
}));
const startProps = vi.hoisted(() => ({ illegal: [] as string[], row: null as null | { built: unknown }, dock: undefined as string | undefined, addedOn: undefined as string | null | undefined, addFileName: undefined as string | undefined }));
vi.mock("./start-precon", () => ({
  StartPrecon: (p: { illegal: string[]; row: { built: unknown }; dockSummary?: string; addedOn?: string | null; addFileName?: string }) => {
    startProps.illegal = p.illegal; startProps.row = p.row; startProps.dock = p.dockSummary;
    startProps.addedOn = p.addedOn; startProps.addFileName = p.addFileName; return null;
  },
}));
const linkActions = vi.hoisted(() => ({ linkPrecon: vi.fn(), unlinkPrecon: vi.fn() }));
const mirrored = vi.hoisted(() => ({ urls: [] as string[] }));
vi.mock("../../ui/commander-thumb", () => ({
  CommanderThumb: ({ imageUri, size, colorIdentity }: { imageUri: string | null; size: string; colorIdentity?: string[] | null }) => (
    <span data-testid={`thumb-${size}`} data-src={imageUri ?? ""} data-identity={colorIdentity === null ? "unknown" : (colorIdentity ?? []).join("")} />
  ),
}));
vi.mock("../../../lib/url/mirror", () => ({ mirrorUrl: (u: string) => { mirrored.urls.push(u); } }));
const priceAction = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), useRouter: () => ({ refresh }) }));
vi.mock("../../../app/decks/precons/price-actions", () => ({ savePreconAlertAction: priceAction }));
vi.mock("../../../app/decks/precon-link-actions", () => linkActions);
vi.mock("../decklist-group", () => ({
  DecklistGroup: (p: { label: string; note?: string; readOnly?: boolean; view?: string; cards: { name: string; layout?: string | null }[]; footer?: React.ReactNode; footerCount?: number; cardTail?: React.ReactNode }) => (
    <section data-testid="group" data-readonly={String(p.readOnly)} data-view={p.view ?? "list"} data-footer-count={p.footerCount ?? 0}>
      <h2>{p.label}</h2><span>{p.note}</span>{p.cards.map((c) => <span key={c.name} data-layout={c.layout ?? ""}>{c.name}</span>)}{p.footer}
      {p.cardTail && <ul data-testid="card-tail">{p.cardTail}</ul>}
    </section>
  ),
}));
import { OpenPreconView } from "./open-precon-view";
import { preconsCopy } from "../../../lib/copy/precons";
import { preconPriceCopy } from "../../../lib/copy/precon-price";
import type { SealedPrice } from "../../../lib/precons/price-view";
import { cardMarkCopy } from "../../../lib/copy/card-mark";
import { socialCopy } from "../../../lib/copy/social";
import { foilMarkCopy } from "../../../lib/copy/foil-mark";
import { viewToggleCopy } from "../../../lib/copy/card-surfaces";

const card = (name: string, over: Partial<OpenPreconCard> = {}): OpenPreconCard => ({
  oracleId: name, name, typeLine: "Creature — Eldrazi", manaCost: null, layout: "normal", imageUri: null, artCropUri: null, quantity: 1, foil: 0,
  isCommander: false, basic: false, owned: true, legal: true, unreleased: false, printing: { scryfallId: `p-${name}`, setCode: "cmm", collectorNumber: "1", label: "CMM 1", imageUri: null, backImageUri: null }, ...over,
});

function precon(over: Partial<Extract<OpenPrecon, { kind: "precon" }>["row"]> = {}, cards = [
  card("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi" }),
  card("Sol Ring", { typeLine: "Artifact", owned: false }),
  card("Ruins", { typeLine: "Land" }),
  card("Wastes", { typeLine: "Basic Land", basic: true, quantity: 15 }),
]): Extract<OpenPrecon, { kind: "precon" }> {
  return {
    kind: "precon", setName: "Commander Masters", hasCollection: true, cards, decks: [], addedOn: null, collector: null,
    row: {
      fileName: "EldraziUnbound_CMM", name: "Eldrazi Unbound", setCode: "CMM", releaseDate: "2023-08-04",
      twinName: null, commanders: [], identity: [], owned: 1, of: 2, unmapped: 0, built: [], ...over,
    },
  };
}

describe("OpenPreconView", () => {
  it("says how many it owns, basics aside, and draws every group read-only", () => {
    render(<OpenPreconView precon={precon()} fromNew={false} />);
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    // R3: the own box no longer repeats the basics rule (the list's sub line says it once).
    expect(screen.queryByText(/basic lands not counted/)).toBeNull();
    expect(screen.getAllByTestId("group").every((g) => g.dataset.readonly === "true")).toBe(true);
    expect(screen.getByText("Wastes ×15")).toBeInTheDocument();
    expect(screen.getByText(preconsCopy.group.own0of1)).toBeInTheDocument();
  });

  it("counts a card listed under two printings once in its group's note", () => {
    render(<OpenPreconView precon={precon({}, [
      card("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi" }),
      card("Sol Ring", { typeLine: "Artifact", owned: true }),
      { ...card("Sol Ring", { typeLine: "Artifact", owned: true }), printing: null },
      card("Mind Stone", { typeLine: "Artifact", owned: false }),
    ])} fromNew={false} />);
    expect(screen.getByText("you own 1 of 2")).toBeInTheDocument();
  });

  it("draws a card the feed lists under two printings once, with its copies summed", () => {
    render(<OpenPreconView precon={precon({}, [
      card("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi" }),
      card("Ruins", { typeLine: "Land" }),
      card("Plains", { typeLine: "Basic Land — Plains", basic: true, quantity: 5 }),
      { ...card("Plains", { typeLine: "Basic Land — Plains", basic: true, quantity: 4 }), printing: null },
    ])} fromNew={false} />);
    expect(screen.getByText("Plains ×9")).toBeInTheDocument();
    expect(screen.queryByText("Plains ×5")).toBeNull();
  });

  it("hands each row its layout, so a two-faced card keeps its mark", () => {
    render(<OpenPreconView precon={precon({}, [
      card("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi" }),
      card("Delver of Secrets", { layout: "transform" }),
    ])} fromNew={false} />);
    expect(screen.getByText("Delver of Secrets").dataset.layout).toBe("transform");
  });

  it("names a banned card once to the start dialog, however many printings list it", () => {
    render(<OpenPreconView precon={precon({}, [
      card("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi" }),
      card("Dockside Extortionist", { legal: false }),
      { ...card("Dockside Extortionist", { legal: false }), printing: null },
    ])} fromNew={false} />);
    expect(startProps.illegal).toEqual(["Dockside Extortionist"]);
  });

  it("draws no built line without a collection, but still hands the decks to the start dialog", () => {
    const built = [{ deckId: "a", deckName: "HD - Eldrazi", shared: 73, sameCommanders: true, linked: false }];
    render(<OpenPreconView precon={{ ...precon({ built }), hasCollection: false }} fromNew={false} />);
    expect(screen.queryByText(/Your deck HD - Eldrazi/)).toBeNull();
    expect(startProps.row?.built).toEqual(built);
  });

  it("never tells the start dialog a banned commander stays in", () => {
    render(<OpenPreconView precon={precon({}, [
      card("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi", legal: false }),
      card("Dockside Extortionist", { legal: false }),
    ])} fromNew={false} />);
    expect(startProps.illegal).toEqual(["Dockside Extortionist"]);
  });

  it("lists the basics under Lands and counts them in its figure (O2)", () => {
    render(<OpenPreconView precon={precon()} fromNew={false} />);
    const lands = screen.getAllByTestId("group").find((g) => g.querySelector("h2")?.textContent === "Lands")!;
    expect(lands.dataset.footerCount).toBe("15");
    expect(lands.textContent).toContain("Wastes ×15");
  });

  it("opens card details on the precon's own printing (O6)", () => {
    render(<OpenPreconView precon={precon()} fromNew={false} />);
    expect(providerProps.picks).toMatchObject({ "Sol Ring": { setCode: "cmm", collectorNumber: "1" } });
  });

  it("views a two-faced card's precon printing on both faces", () => {
    render(<OpenPreconView precon={precon({}, [
      card("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi" }),
      { ...card("Delver of Secrets", { layout: "transform" }), printing: { scryfallId: "s", setCode: "isd", collectorNumber: "51", label: "ISD 51", imageUri: "front.jpg", backImageUri: "back.jpg" } },
    ])} fromNew={false} />);
    expect(providerProps.views).toMatchObject({ "Delver of Secrets": { imageUri: "front.jpg", backImageUri: "back.jpg" } });
  });

  it("draws the empty-collection band above the own box only without a collection (O5)", () => {
    const { rerender } = render(<OpenPreconView precon={precon()} fromNew={false} />);
    expect(screen.queryByText(preconsCopy.empty.action)).toBeNull();
    rerender(<OpenPreconView precon={{ ...precon(), hasCollection: false }} fromNew={false} />);
    expect(screen.getByRole("link", { name: preconsCopy.empty.action }).getAttribute("href")).toBe("/collection/replace");
  });

  it("names New deck on the back link when the list was opened from it", () => {
    render(<OpenPreconView precon={precon()} fromNew />);
    expect(screen.getByRole("link", { name: preconsCopy.list.backNew }).getAttribute("href")).toBe("/decks/precons?from=new");
  });

  it("names every deck that shares the list, not the first two", () => {
    render(<OpenPreconView precon={precon({ built: ["A", "B", "C"].map((d, i) => ({ deckId: d, deckName: d, shared: 70 - i, sameCommanders: false, linked: false })) })} fromNew={false} />);
    expect(screen.getByText("Your deck C shares 68 of its cards.")).toBeInTheDocument();
  });

  it("words a shared deck by whether it kept the commander", () => {
    render(<OpenPreconView precon={precon({ built: [
      { deckId: "a", deckName: "HD - Eldrazi", shared: 73, sameCommanders: true, linked: false },
      { deckId: "b", deckName: "Kilo", shared: 64, sameCommanders: false, linked: false },
    ] })} fromNew={false} />);
    expect(screen.getByText("Your deck HD - Eldrazi has the same commander and 73 of its cards.")).toBeInTheDocument();
    expect(screen.getByText("Your deck Kilo shares 64 of its cards.")).toBeInTheDocument();
  });

  it("says commanders when the precon has two", () => {
    render(<OpenPreconView precon={precon({
      commanders: [
        { oracleId: "a", name: "Frodo", imageUri: null, colorIdentity: ["G"] },
        { oracleId: "b", name: "Sam", imageUri: null, colorIdentity: ["W"] },
      ],
      built: [{ deckId: "a", deckName: "Shire", shared: 80, sameCommanders: true, linked: false }],
    }, [
      card("Frodo", { isCommander: true, typeLine: "Legendary Creature — Halfling" }),
      card("Sam", { isCommander: true, typeLine: "Legendary Creature — Halfling" }),
      card("Sol Ring", { typeLine: "Artifact" }),
      card("Wastes", { typeLine: "Basic Land", basic: true, quantity: 15 }),
    ])} fromNew={false} />);
    expect(screen.getByText("Your deck Shire has the same commanders and 80 of its cards.")).toBeInTheDocument();
    expect(screen.getByText("2 commanders and 16 cards · 18 in all")).toBeInTheDocument();
  });

  it("names the twin and an unmapped card, with the count the ingest kept", () => {
    render(<OpenPreconView precon={precon({ twinName: "Eldrazi Unbound Collector’s Edition", unmapped: 1 })} fromNew={false} />);
    expect(screen.getByText(/Also sold as Eldrazi Unbound Collector’s Edition/)).toBeInTheDocument();
    expect(screen.getByText("1 card in this precon isn’t in our catalog yet, so 18 are listed.")).toBeInTheDocument();
  });

  it("says a linked deck was built from it, with Unlink, before the decks that only share (K8, K16)", () => {
    render(<OpenPreconView precon={precon({ of: 85, built: [
      { deckId: "a", deckName: "HD - Eldrazi", shared: 73, sameCommanders: true, linked: true },
      { deckId: "b", deckName: "Kilo", shared: 64, sameCommanders: false, linked: false },
    ] })} fromNew={false} />);
    const sentence = screen.getByText("Your deck HD - Eldrazi was built from this. 73 of its 85 cards are still in it.");
    const lines = screen.getAllByText(/^Your deck /).map((e) => e.textContent);
    expect(lines.indexOf(sentence.textContent)).toBeLessThan(lines.indexOf("Your deck Kilo shares 64 of its cards."));
    expect(screen.queryByText(/HD - Eldrazi has the same commander/)).toBeNull();
    expect(within(sentence.parentElement!).getByRole("button", { name: "Unlink" })).toBeInTheDocument();
  });

  it("keeps the linked line, and its Unlink, without a collection", () => {
    render(<OpenPreconView precon={{ ...precon({ built: [{ deckId: "a", deckName: "HD - Eldrazi", shared: 1, sameCommanders: true, linked: true }] }), hasCollection: false }} fromNew={false} />);
    expect(screen.getByText(/Your deck HD - Eldrazi was built from this/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unlink" })).toBeInTheDocument();
  });

  it("unlinks from the confirm, naming what leaves, and says so when it fails (K13)", async () => {
    linkActions.unlinkPrecon.mockRejectedValueOnce(new Error("boom"));
    render(<OpenPreconView precon={precon({ built: [{ deckId: "a", deckName: "HD - Eldrazi", shared: 1, sameCommanders: true, linked: true }] })} fromNew={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Unlink" }));
    const dialog = screen.getByRole("dialog", { name: "Unlink HD - Eldrazi from Eldrazi Unbound?" });
    expect(within(dialog).getByText(preconsCopy.link.unlink.facts.history)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Unlink" }));
    await waitFor(() => expect(within(dialog).getByRole("alert")).toHaveTextContent("We couldn’t confirm that unlinked."));
    expect(linkActions.unlinkPrecon).toHaveBeenCalledWith("a", "EldraziUnbound_CMM");
  });

  it("links a deck from the picker, most shared first, naming one linked elsewhere (K7)", async () => {
    linkActions.linkPrecon.mockResolvedValueOnce(undefined);
    render(<OpenPreconView precon={{ ...precon({ of: 85 }), decks: [
      { deckId: "e", deckName: "HD - Eldrazi", commanders: ["Ulalek"], shared: 73, sameCommanders: true, linkedElsewhere: null },
      { deckId: "k", deckName: "Kilo", commanders: ["Kilo"], shared: 6, sameCommanders: false, linkedElsewhere: "Counter Intelligence" },
    ] }} fromNew={false} />);
    fireEvent.click(screen.getAllByRole("button", { name: preconsCopy.link.pickDeck.entry })[0]);
    const dialog = screen.getByRole("dialog", { name: "Link a deck to Eldrazi Unbound" });
    const radios = within(dialog).getAllByRole("radio");
    expect(radios.map((r) => r.getAttribute("aria-label"))).toEqual(["Select HD - Eldrazi", "Select Kilo"]);
    expect(within(dialog).getByText("built from Counter Intelligence · linking moves it here")).toBeInTheDocument();
    expect(within(dialog).getByText("73 of 85")).toBeInTheDocument();
    fireEvent.click(radios[1]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Link Kilo" }));
    await waitFor(() => expect(linkActions.linkPrecon).toHaveBeenCalledWith("k", "EldraziUnbound_CMM"));
  });

  it("names the linked deck in the phone dock", () => {
    render(<OpenPreconView precon={precon({ built: [{ deckId: "a", deckName: "HD - Eldrazi", shared: 1, sameCommanders: true, linked: true }] })} fromNew={false} />);
    expect(startProps.dock).toBe("Eldrazi Unbound · your deck HD - Eldrazi was built from this");
  });

  describe("Card view (R4 §6)", () => {
    beforeEach(() => window.localStorage.clear());

    it("opens on List, the deck page's well at the list-note line", () => {
      render(<OpenPreconView precon={precon()} fromNew={false} />);
      expect(screen.getByRole("button", { name: viewToggleCopy.deck.list })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getAllByTestId("group").every((g) => g.dataset.view === "list")).toBe(true);
      expect(screen.getByText("Wastes ×15")).toBeInTheDocument();
      expect(screen.queryByTestId("card-tail")).toBeNull();
    });

    it("draws every group as cards, stores the choice apart from the deck page's, and tiles the basics", () => {
      window.localStorage.setItem("the99:deck-view", "list");
      render(<OpenPreconView precon={precon()} fromNew={false} />);
      fireEvent.click(screen.getByRole("button", { name: viewToggleCopy.deck.card }));
      expect(screen.getAllByTestId("group").every((g) => g.dataset.view === "card")).toBe(true);
      expect(window.localStorage.getItem("the99:precons:openView")).toBe("card");
      expect(window.localStorage.getItem("the99:deck-view")).toBe("list");
      // The basics leave the dashed line for one tile per name, still in Lands' count.
      expect(screen.queryByText("Wastes ×15")).toBeNull();
      const tail = screen.getByTestId("card-tail");
      expect(within(tail).getByText("×15")).toBeInTheDocument();
      expect(within(tail).getByText(preconsCopy.group.basicTag)).toBeInTheDocument();
      expect(screen.getByText(/each card shows the precon’s printing/)).toBeInTheDocument();
    });

    it("counts a basic's arts from the printings it merges (G-R4-2)", () => {
      window.localStorage.setItem("the99:precons:openView", "card");
      const wastes = (n: string) => card("Wastes", { typeLine: "Basic Land", basic: true, quantity: 5,
        printing: { scryfallId: `w${n}`, setCode: "cmm", collectorNumber: n, label: `CMM ${n}`, imageUri: null, backImageUri: null } });
      render(<OpenPreconView precon={precon({}, [
        card("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi" }),
        card("Ruins", { typeLine: "Land" }), wastes("287"), wastes("288"), wastes("289"),
      ])} fromNew={false} />);
      const tail = screen.getByTestId("card-tail");
      expect(within(tail).getByText("CMM · first of 3 arts")).toBeInTheDocument();
      expect(within(tail).getByText("×15")).toBeInTheDocument();
      // The basic joins card details' run after Lands' cards, so its Prev/Next work like any tile's.
      expect(within(tail).getByRole("button", { name: "Wastes" }).dataset.siblings).toBe("Zhulodok,Ruins,Wastes");
    });
  });
});

describe("OpenPreconView edition switch", () => {
  const ce = (name: string, over: Partial<OpenPreconCard> = {}) => card(name, {
    foil: 1, printing: { scryfallId: `ce-${name}`, setCode: "cmc", collectorNumber: "9", label: "CMC 9", imageUri: null, backImageUri: null }, ...over,
  });
  const withCollector = () => ({
    ...precon(),
    addedOn: "2026-10-01T00:00:00.000Z",
    collector: { fileName: "EldraziUnboundCE_CMM", addedOn: null, cards: [
      ce("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi" }),
      ce("Sol Ring", { typeLine: "Artifact", owned: false }),
      ce("Ruins", { typeLine: "Land" }),
      ce("Wastes", { typeLine: "Basic Land", basic: true, quantity: 15, foil: 15 }),
    ] },
  });
  const viewed = (oracleId: string) => (providerProps.views as Record<string, { setCode: string }>)[oracleId]?.setCode;

  beforeEach(() => { mirrored.urls = []; window.history.replaceState(null, "", "/decks/precons/EldraziUnbound_CMM?from=new"); });

  it("drops the twin line where the switch names the twin, and keeps it where no switch is drawn", () => {
    const twinRow = { ...withCollector(), row: { ...withCollector().row, twinName: "Eldrazi Unbound Collector's Edition" } };
    const { unmount } = render(<OpenPreconView precon={twinRow} fromNew={false} />);
    expect(screen.queryByText(/Eldrazi Unbound Collector's Edition/)).toBeNull();
    unmount();
    render(<OpenPreconView precon={{ ...twinRow, collector: null }} fromNew={false} />);
    expect(screen.getByText(/Eldrazi Unbound Collector's Edition/)).toBeInTheDocument();
  });

  it("is not drawn for a precon with no Collector's Edition", () => {
    render(<OpenPreconView precon={precon()} fromNew={false} />);
    expect(screen.queryByRole("radiogroup", { name: "Edition" })).toBeNull();
  });

  it("starts on the edition the URL named, and draws that edition's printings", () => {
    render(<OpenPreconView precon={withCollector()} fromNew={false} edition="collector" />);
    expect(screen.getByRole("radio", { name: preconsCopy.open.edition.collector })).toHaveAttribute("aria-checked", "true");
    expect(viewed("Sol Ring")).toBe("cmc");
    expect(screen.getByText(preconsCopy.open.edition.collectorNote)).toBeInTheDocument();
  });

  it("draws the head's commander in the chosen edition's art", () => {
    const base = withCollector();
    const p = {
      ...base,
      row: { ...base.row, commanders: [{ oracleId: "Zhulodok", name: "Zhulodok", imageUri: "plain-art", colorIdentity: ["C"] }] },
      cards: base.cards.map((c) => (c.isCommander ? { ...c, imageUri: "plain-art" } : c)),
      collector: { ...base.collector, cards: base.collector.cards.map((c) => (c.isCommander ? { ...c, imageUri: "ce-art" } : c)) },
    };
    render(<OpenPreconView precon={p} fromNew={false} />);
    expect(screen.getByTestId("thumb-early").dataset.src).toBe("plain-art");
    fireEvent.click(screen.getByRole("radio", { name: preconsCopy.open.edition.collector }));
    expect(screen.getByTestId("thumb-early").dataset.src).toBe("ce-art");
  });

  it("hands Start the chosen edition's own box and its own added date", () => {
    render(<OpenPreconView precon={withCollector()} fromNew={false} />);
    expect(startProps).toMatchObject({ addFileName: "EldraziUnbound_CMM", addedOn: "2026-10-01T00:00:00.000Z" });
    fireEvent.click(screen.getByRole("radio", { name: preconsCopy.open.edition.collector }));
    expect(startProps).toMatchObject({ addFileName: "EldraziUnboundCE_CMM", addedOn: null });
  });

  it("follows the address when it moves to the other edition while mounted", () => {
    render(<OpenPreconView precon={withCollector()} fromNew={false} />);
    expect(viewed("Sol Ring")).toBe("cmm");
    act(() => { window.history.pushState(null, "", "/decks/precons/EldraziUnbound_CMM?from=new&edition=collector"); });
    expect(screen.getByRole("radio", { name: preconsCopy.open.edition.collector })).toHaveAttribute("aria-checked", "true");
    expect(viewed("Sol Ring")).toBe("cmc");
    act(() => { window.history.pushState(null, "", "/decks/precons/EldraziUnbound_CMM?from=new"); });
    expect(viewed("Sol Ring")).toBe("cmm");
  });

  it("reads a repeated edition as the server does: Regular, whichever value comes first", () => {
    render(<OpenPreconView precon={withCollector()} fromNew={false} />);
    act(() => { window.history.pushState(null, "", "/decks/precons/EldraziUnbound_CMM?from=new&edition=collector&edition=regular"); });
    expect(viewed("Sol Ring")).toBe("cmm");
    expect(screen.getByRole("radio", { name: "Regular" })).toHaveAttribute("aria-checked", "true");
  });

  it("swaps the printings on a press, keeps the counts, and writes only its own parameter", () => {
    render(<OpenPreconView precon={withCollector()} fromNew={false} />);
    expect(viewed("Sol Ring")).toBe("cmm");
    fireEvent.click(screen.getByRole("radio", { name: preconsCopy.open.edition.collector }));
    expect(viewed("Sol Ring")).toBe("cmc");
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    expect(mirrored.urls.at(-1)).toBe("/decks/precons/EldraziUnbound_CMM?from=new&edition=collector");
    fireEvent.click(screen.getByRole("radio", { name: "Regular" }));
    expect(viewed("Sol Ring")).toBe("cmm");
    expect(mirrored.urls.at(-1)).toBe("/decks/precons/EldraziUnbound_CMM?from=new");
  });
});

// The key (foil mark addendum M1, keys addendum remaining surfaces A1): the owned dot's two entries always draw, in the house key
// box, and `foil` joins them while a card in view is all foil: in Card view over art, and in List view where its rows draw the glint.
describe("OpenPreconView key", () => {
  const withFoil = () => precon({}, [
    card("Zhulodok", { isCommander: true, typeLine: "Legendary Creature — Eldrazi" }),
    card("Sol Ring", { typeLine: "Artifact", imageUri: "https://cards.example/sol.jpg", quantity: 1, foil: 1 }),
  ]);
  const key = () => screen.getByRole("group", { name: cardMarkCopy.keyRegionAria });
  const foilWord = () => within(key()).queryByText(foilMarkCopy.key);

  it("always names the owned dot's two states, in two columns on a phone", () => {
    window.localStorage.setItem("the99:precons:openView", "list");
    render(<OpenPreconView precon={precon()} fromNew={false} />);
    expect(within(key()).getByText(socialCopy.friendDeck.keyOwned)).toBeInTheDocument();
    expect(within(key()).getByText(socialCopy.friendDeck.keyNotOwned)).toBeInTheDocument();
    expect(key().className).toMatch(/grid-cols-2/);
    expect(key().parentElement!.className).toMatch(/border/);
    expect(foilWord()).toBeNull();
  });

  it("adds `foil` in Card view when a card in view is all foil over art, and in List view where its rows draw the glint", () => {
    window.localStorage.setItem("the99:precons:openView", "card");
    const { unmount } = render(<OpenPreconView precon={withFoil()} fromNew={false} />);
    expect(foilWord()).toBeInTheDocument();
    unmount();
    window.localStorage.setItem("the99:precons:openView", "list");
    render(<OpenPreconView precon={withFoil()} fromNew={false} />);
    expect(foilWord()).toBeInTheDocument();
  });

  it("adds `foil` in List view without art (the row replaced a printed `· foil` that needed none), but not in Card view", () => {
    const noArt = () => precon({}, [card("Sol Ring", { typeLine: "Artifact", imageUri: null, quantity: 1, foil: 1 })]);
    window.localStorage.setItem("the99:precons:openView", "list");
    const { unmount } = render(<OpenPreconView precon={noArt()} fromNew={false} />);
    expect(foilWord()).toBeInTheDocument();
    unmount();
    window.localStorage.setItem("the99:precons:openView", "card");
    render(<OpenPreconView precon={noArt()} fromNew={false} />);
    expect(foilWord()).toBeNull();
  });

  it("leaves a foil basic out of List view's key, since its basics are a line of text", () => {
    window.localStorage.setItem("the99:precons:openView", "list");
    render(<OpenPreconView precon={precon({}, [card("Wastes", { typeLine: "Basic Land", basic: true, quantity: 15, foil: 15, imageUri: "https://cards.example/w.jpg" })])} fromNew={false} />);
    expect(foilWord()).toBeNull();
  });

  it("counts a foil basic over art, since Card view draws its tile with the glint", () => {
    window.localStorage.setItem("the99:precons:openView", "card");
    render(<OpenPreconView precon={precon({}, [card("Wastes", { typeLine: "Basic Land", basic: true, quantity: 15, foil: 15, imageUri: "https://cards.example/w.jpg" })])} fromNew={false} />);
    expect(foilWord()).toBeInTheDocument();
  });

  it("leaves `foil` out when no card is all foil, and in Card view when the foil copies have no art", () => {
    window.localStorage.setItem("the99:precons:openView", "card");
    const { unmount } = render(<OpenPreconView precon={precon()} fromNew={false} />);
    expect(foilWord()).toBeNull();
    unmount();
    render(<OpenPreconView precon={precon({}, [card("Sol Ring", { typeLine: "Artifact", imageUri: null, foil: 1 })])} fromNew={false} />);
    expect(foilWord()).toBeNull();
  });
});

// Small items 5 (`Precon-Overview` §1): the precon's pre-written Overview under "You own", above the
// list-note line, with its aside and `View full overview →` opening the shipped modal read only. No
// credit and no write press; no Overview, no block.
describe("the precon's Overview", () => {
  const content = {
    verdicts: (["overview", "primer", "keyCards", "weaknesses"] as const).map((section) => ({ section, status: "ok" as const, failed: 0 as const, total: 1 })),
    overview: "Ramp with [[Sol Ring]] and swing wide.",
    primer: { strategy: ["Go wide."], mulligan: { keep: ["Two lands."], sendBack: ["No lands."] }, tips: [] },
    keyCards: [{ card: "Sol Ring", claims: ["ramp" as const], job: "Fast mana." }],
    weaknesses: ["Soft to a board wipe."],
    cards: { "sol ring": { oracleId: "Sol Ring", name: "Sol Ring" } },
  };
  const overview = { content, art: {}, evidenceNames: {}, contractVersion: 9, listFingerprint: "list" };

  it("sits under You own and above the list note, with its label, aside, paragraph and entry", () => {
    render(<OpenPreconView precon={precon()} fromNew={false} overview={overview} />);
    const block = screen.getByTestId("precon-overview");
    expect(within(block).getByText("Overview")).toBeInTheDocument();
    expect(within(block).getByText(preconsCopy.open.overview.aside)).toBeInTheDocument();
    expect(block.textContent).toContain("Ramp with Sol Ring and swing wide.");
    expect(within(block).getByRole("button", { name: /View full overview/ })).toBeInTheDocument();
    // Order in the header: the own box, then the block, then the list note.
    const own = screen.getByText("1 of 2").closest("section")!;
    const note = screen.getAllByText(/By type/)[0];
    expect(own.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(block.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // No credit and no write press.
    expect(within(block).queryByText(/credit/i)).toBeNull();
    expect(within(block).queryByRole("button", { name: /Write/ })).toBeNull();
  });

  it("opens the shipped Overview modal, read only, named for the precon", () => {
    render(<OpenPreconView precon={precon()} fromNew={false} overview={overview} />);
    fireEvent.click(screen.getByRole("button", { name: /View full overview/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getAllByText("Eldrazi Unbound · written for the precon list").length).toBeGreaterThan(0);
    expect(within(dialog).getByText("Soft to a board wipe.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Write|Re-analyze|Try again/ })).toBeNull();
  });

  it("draws no block, and no placeholder, for a precon with no Overview", () => {
    render(<OpenPreconView precon={precon()} fromNew={false} overview={null} />);
    expect(screen.queryByTestId("precon-overview")).toBeNull();
    expect(screen.queryByText(preconsCopy.open.overview.aside)).toBeNull();
  });
});

describe("OpenPreconView, an early list", () => {
  const early = (over: Record<string, unknown> = {}) => ({
    lead: "Early list.", tail: "Then a deck.", postUrl: null,
    unmatched: [{ name: "Tana, the Bloodsower", count: 1 }, { name: "Seraph of the Dawnfire", count: 2 }],
    unknownCommanders: ["unmatched:Tana, the Bloodsower"],
    ...over,
  });
  const pair = () => precon(
    {
      commanders: [
        { oracleId: "unmatched:Tana, the Bloodsower", name: "Tana, the Bloodsower", imageUri: null, colorIdentity: [] },
        { oracleId: "Tymna", name: "Tymna", imageUri: "tymna.jpg", colorIdentity: ["W", "B"] },
      ],
      identity: ["W", "B"],
      unmapped: 3,
    },
    [
      { ...card("Tymna", { isCommander: true, typeLine: "Legendary Creature — Human" }), printing: null },
      { ...card("Sol Ring", { typeLine: "Artifact" }), printing: null },
      { ...card("Plains", { typeLine: "Basic Land — Plains", basic: true, quantity: 5 }), printing: null },
    ],
  );

  it("counts the unmatched copies it lists in the pair line's body and total, a commander among them as a commander", () => {
    render(<OpenPreconView precon={pair()} fromNew={false} early={early()} />);
    // Body: Sol Ring 1 + Plains 5 + Seraph 2 (Tana is a commander). Total: Tymna 1 + 6 matched + 3 unmatched.
    expect(screen.getByText(preconsCopy.open.pair(8, 10))).toBeInTheDocument();
  });

  it("names a commander the catalog cannot match yet, with no art and no identity claimed, never colorless", () => {
    render(<OpenPreconView precon={pair()} fromNew={false} early={early()} />);
    expect(screen.getByText("Tana, the Bloodsower + Tymna")).toBeInTheDocument();
    const thumbs = screen.getAllByTestId("thumb-early");
    expect(thumbs.map((t) => [t.dataset.src, t.dataset.identity])).toEqual([["", "unknown"], ["tymna.jpg", "WB"]]);
    // The meta line claims no identity: no "WB", and never "C".
    expect(screen.queryByText(/^WB · /)).toBeNull();
    expect(screen.queryByText(/^C · /)).toBeNull();
    expect(screen.getByText("CMM · Commander Masters · Aug 4, 2023")).toBeInTheDocument();
  });

  it("draws no Commander group when no commander matched", () => {
    const solo = precon(
      { commanders: [{ oracleId: "unmatched:Tana, the Bloodsower", name: "Tana, the Bloodsower", imageUri: null, colorIdentity: [] }], identity: [] },
      [{ ...card("Sol Ring", { typeLine: "Artifact" }), printing: null }],
    );
    render(<OpenPreconView precon={solo} fromNew={false} early={early({ unmatched: [{ name: "Tana, the Bloodsower", count: 1 }] })} />);
    expect(screen.queryByRole("heading", { name: preconsCopy.group.commander })).toBeNull();
    // Named in the head and listed in the last group.
    expect(screen.getAllByText("Tana, the Bloodsower")).toHaveLength(2);
  });

  it("draws no buy line on an early list, even with buy on", () => {
    const { container } = render(<OpenPreconView precon={pair()} fromNew={false} early={early()} buy />);
    expect(container.querySelector("[data-buy-precon]")).toBeNull();
  });
});

// Set release R14: the store's "Buy the deck" line ships with RELEASE_ENABLED (the page passes `buy`), never on an early list.
describe("the precon page's buy line", () => {
  it("draws the store's sealed search for this deck only when buy is on", () => {
    const { container, unmount } = render(<OpenPreconView precon={precon()} fromNew={false} buy />);
    expect(container.querySelector("[data-buy-precon] a")?.getAttribute("href")).toContain(encodeURIComponent("Eldrazi Unbound"));
    unmount();
    const off = render(<OpenPreconView precon={precon()} fromNew={false} />);
    expect(off.container.querySelector("[data-buy-precon]")).toBeNull();
  });
});

describe("the sealed price and its alert", () => {
  const price = (over: Partial<SealedPrice> = {}): SealedPrice => ({ lowCents: 7938, quantity: 6, insideCents: 9023, url: "https://manapool.com/sealed/x", checked: "5h ago", last: null, alertCents: null, ...over });
  const open = (over: Partial<SealedPrice> = {}) => render(<OpenPreconView precon={precon()} fromNew={false} buy prices={{ regular: price(over) }} />);
  beforeEach(() => { priceAction.mockReset(); refresh.mockReset(); });

  it("takes the store search line's place, and leaves the page as it was where the store lists no box", () => {
    const { container, unmount } = open();
    expect(container.querySelector("[data-buy-precon]")).toBeNull();
    const box = screen.getByTestId("precon-price");
    expect(box.textContent).toContain("$79.38");
    expect(box.textContent).toContain(preconPriceCopy.forSale(6));
    expect(box.textContent).toContain(preconPriceCopy.inside("$90.23"));
    expect(within(box).getByRole("link", { name: /Eldrazi Unbound/ })).toHaveAttribute("href", "https://manapool.com/sealed/x");
    unmount();
    const plain = render(<OpenPreconView precon={precon()} fromNew={false} buy prices={null} />);
    expect(plain.container.querySelector("[data-buy-precon]")).not.toBeNull();
    expect(screen.queryByTestId("precon-price")).toBeNull();
  });

  it("offers no buy press while none is for sale, and says the last price", () => {
    open({ lowCents: null, quantity: 0, last: { cents: 7938, day: "Dec 30" } });
    const box = screen.getByTestId("precon-price");
    expect(box.textContent).toContain(preconPriceCopy.last("$79.38", "Dec 30"));
    expect(within(box).queryByRole("link", { name: /Eldrazi Unbound/ })).toBeNull();
  });

  it("saves the figure typed, refusing one the deck already costs before it is sent", async () => {
    priceAction.mockResolvedValue({ ok: true });
    open();
    fireEvent.click(screen.getByRole("button", { name: preconPriceCopy.set }));
    const field = screen.getByLabelText(preconPriceCopy.sheet.field);
    expect(field).toHaveValue("71");
    fireEvent.change(field, { target: { value: "80" } });
    fireEvent.click(screen.getByRole("button", { name: preconPriceCopy.sheet.save }));
    expect(screen.getByRole("alert").textContent).toBe(preconPriceCopy.sheet.already("$79.38"));
    expect(priceAction).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: "69.50" } });
    fireEvent.click(screen.getByRole("button", { name: preconPriceCopy.sheet.save }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(priceAction).toHaveBeenCalledWith({ key: "CMM:eldraziunbound", edition: "regular", deck: "Eldrazi Unbound", cents: 6950 });
    await waitFor(() => expect(screen.queryByLabelText(preconPriceCopy.sheet.field)).toBeNull());
  });

  it("keeps the sheet and what was typed when the save is refused", async () => {
    priceAction.mockResolvedValue({ ok: false, reason: "already", lowCents: 6500 });
    open({ alertCents: 7000 });
    fireEvent.click(screen.getByRole("button", { name: preconPriceCopy.changeAria("$70") }));
    fireEvent.click(screen.getByRole("button", { name: preconPriceCopy.sheet.save }));
    expect((await screen.findByRole("alert")).textContent).toBe(preconPriceCopy.sheet.already("$65.00"));
    expect(screen.getByLabelText(preconPriceCopy.sheet.field)).toHaveValue("70");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("removes a standing alert", async () => {
    priceAction.mockResolvedValue({ ok: true });
    open({ alertCents: 7000 });
    fireEvent.click(screen.getByRole("button", { name: preconPriceCopy.changeAria("$70") }));
    fireEvent.click(screen.getByRole("button", { name: preconPriceCopy.sheet.remove }));
    await waitFor(() => expect(priceAction).toHaveBeenCalledWith(expect.objectContaining({ cents: null })));
  });
});
