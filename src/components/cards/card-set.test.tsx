import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { BrowseCard } from "../../lib/collection/browse";
import type { NoteDrawn } from "../../lib/decks/notes-types";
import type { ReadyRole } from "../../lib/guided/ready-v2";
import type { LineItem } from "../../lib/tuning/state";
import { cardCarouselCopy } from "../../lib/copy/card-carousel";
import { bareIds } from "../../test/bare-ids";
vi.mock("../../app/collection/actions", () => ({
  setCardArtPreference: vi.fn(async () => true),
  clearCardArtPreference: vi.fn(async () => {}),
}));

const { CardDetailProvider, CardDetailTrigger, CardSet, warmCardModal } = await import("./card-detail-provider");
const { KeyCards, WinConditions } = await import("../decks/guided/guided-ready-v2");
const { NoteTags } = await import("../decks/notes/note-tags");
const { Thumb } = await import("../decks/suggestion-line");
// The modal is loaded on demand; loaded here, after the mocks, a press draws it in the same tick.
await warmCardModal();

const of = (id: string) => ({ oracleId: id, name: `Card ${id}`, imageUri: null });
const read = async (id: string): Promise<BrowseCard> => ({
  ...of(id), typeLine: "Artifact", manaCost: null, cmc: 0, oracleText: null, keywords: [], rarity: "rare", colorIdentity: [],
  imageUri: null, printedName: null, quantity: 1, printings: [], setCodes: [], primarySetCode: "", preferredPrinting: null,
});

const draw = (children: ReactNode) => render(<CardDetailProvider fetchCard={read} prefetchCard={read}>{children}</CardDetailProvider>);
const trigger = (id: string, siblings?: string[]) => <CardDetailTrigger oracleId={id} name={`Card ${id}`} siblings={siblings && bareIds(...siblings)}>{`open ${id}`}</CardDetailTrigger>;
const press = (el: Element) => act(async () => { fireEvent.click(el); });
const shows = (id: string, at: number, total: number) => waitFor(() => {
  expect(screen.getByRole("dialog")).toHaveAccessibleName(`Card ${id}`);
  expect(screen.getAllByText(cardCarouselCopy.position(at, total)).length).toBeGreaterThan(0);
});
const next = () => press(screen.getAllByRole("button", { name: /^Next card/ })[0]);

afterEach(cleanup);

describe("CardSet", () => {
  it("opens a trigger on the set around it, a card drawn twice listed once, and pages it", async () => {
    draw(<CardSet cards={[of("a"), of("b"), of("a"), of("c")]}>{trigger("b")}</CardSet>);
    await press(screen.getByText("open b"));
    await shows("b", 2, 3);
    await next();
    await shows("c", 3, 3);
  });

  it("pages the nearest set that holds the card beside another, and the one around it otherwise", async () => {
    draw(
      <CardSet cards={[of("a"), of("b"), of("c")]}>
        <CardSet cards={[of("b"), of("d")]}>{trigger("b")}{trigger("c")}</CardSet>
        <CardSet cards={[of("a")]}>{trigger("a")}</CardSet>
      </CardSet>,
    );
    await press(screen.getByText("open b"));
    await shows("b", 1, 2);
    cleanup();
    draw(<CardSet cards={[of("a"), of("b"), of("c")]}><CardSet cards={[of("a")]}>{trigger("a")}{trigger("c")}</CardSet></CardSet>);
    await press(screen.getByText("open a"));
    await shows("a", 1, 3);
  });

  it("opens a card no set holds alone, and a trigger's own list wins over the set", async () => {
    draw(<CardSet cards={[of("a"), of("b"), of("c")]}>{trigger("z")}</CardSet>);
    await press(screen.getByText("open z"));
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveAccessibleName("Card z"));
    expect(screen.queryByText(/^\d+ of \d+$/)).toBeNull();
    cleanup();
    draw(<CardSet cards={[of("a"), of("b"), of("c")]}>{trigger("a", ["a", "z"])}</CardSet>);
    await press(screen.getByText("open a"));
    await shows("a", 1, 2);
  });

  it("reads the list the set holds at the press", async () => {
    const tree = (ids: string[]) => <CardDetailProvider fetchCard={read} prefetchCard={read}><CardSet cards={ids.map(of)}>{trigger("a")}</CardSet></CardDetailProvider>;
    const { rerender } = render(tree(["a", "b"]));
    rerender(tree(["c", "a", "b"]));
    await press(screen.getByText("open a"));
    await shows("a", 2, 3);
  });
});

describe("the surfaces that opened one card at a time", () => {
  const key = (id: string) => ({ ...of(id), imageUri: `${id}.jpg`, reason: `Why ${id}.`, kept: false, buy: false, price: null });
  const roles: ReadyRole[] = [{ role: "payoff", cards: [key("a"), key("b")] }, { role: "engine", cards: [key("c")] }];

  it("Key cards: the picture and the name both page every key card", async () => {
    const mount = () => draw(<KeyCards roles={roles} shown={new Set()} />);
    mount();
    await press(screen.getAllByTestId("synopsis-card-image")[0].querySelector("button")!);
    await waitFor(() => expect(screen.getAllByText(/^1 of 3$/).length).toBeGreaterThan(0));
    cleanup();
    mount();
    await press(screen.getByText("Card a"));
    await waitFor(() => expect(screen.getAllByText(/of 3$/).length).toBeGreaterThan(0));
  });

  it("Win conditions: a press pages the drawn ones", async () => {
    draw(<WinConditions cards={["a", "b", "c"].map(key)} />);
    await press(screen.getByText("Card b"));
    await shows("b", 2, 3);
  });

  it("a note: the cards it tags page each other", async () => {
    const tag = (id: string): NoteDrawn => ({ kind: "tag", ...of(id), held: true, resolved: true, imageUri: null });
    draw(<NoteTags drawn={[tag("a"), { kind: "text", text: " or " }, tag("b")]} />);
    await press(screen.getByText("Card b"));
    await shows("b", 2, 2);
  });

  it("a suggested change: the thumbnail pages the same list as the name", async () => {
    const line = (id: string): LineItem => ({
      side: "add", id: `l-${id}`, cardOracleId: id, cardName: `Card ${id}`, cardTypeLine: "Sorcery", cardImageUri: null, rationale: "", rationaleShort: "",
      evidence: [], position: 0, verdict: "pending", owned: true, ownedQuantity: 1, availability: null, price: null, bracketAfter: null,
      applies: true, inDeck: false, locked: false,
    });
    draw(<Thumb item={line("a")} siblings={[line("a"), line("b")]} />);
    await press(screen.getByTitle("Card a"));
    await shows("a", 1, 2);
  });
});
