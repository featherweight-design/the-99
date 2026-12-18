// The ⋯ menu's Share a link step (public deck link L1-L5): Instant, writes one after another, and the newest press holds
// the checkbox until every write has answered and the deck reads it, so a quick deselect-select never flickers.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import { stubViewport } from "../../test-utils/stub-viewport";

const { setDeckPublicLinkAction } = vi.hoisted(() => ({ setDeckPublicLinkAction: vi.fn() }));
vi.mock("../../app/decks/public-link-actions", () => ({ setDeckPublicLinkAction }));
vi.mock("../../app/decks/actions", () => ({ deleteDeck: vi.fn(), renameDeck: vi.fn() }));
vi.mock("../../app/decks/export-actions", () => ({ readDeckExport: vi.fn() }));

const { DeckCardOverflow } = await import("./deck-card-overflow");

const c = publicDeckCopy;
const X = "Ab3_-Zz09xYq";
const box = () => screen.getByRole("checkbox", { name: new RegExp(c.step.toggle) });

function deferred() {
  let resolve!: (v: { ok: true }) => void;
  const promise = new Promise<{ ok: true }>((r) => { resolve = r; });
  return { promise, resolve };
}

function draw(token: string | null) {
  return <DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" share={{ token }} />;
}

beforeEach(() => {
  stubViewport(1300);
  setDeckPublicLinkAction.mockReset();
});

describe("DeckCardOverflow — Share a link", () => {
  it("holds the newest press through an earlier write's redraw", async () => {
    const first = deferred();
    const second = deferred();
    setDeckPublicLinkAction.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { rerender } = render(draw(X));
    fireEvent.click(screen.getByRole("button", { name: "Actions for Atraxa" }));
    fireEvent.click(screen.getByRole("button", { name: c.menu.rowAriaOn("Atraxa") }));
    expect(box().getAttribute("aria-checked")).toBe("true");

    fireEvent.click(box()); // deselect
    fireEvent.click(box()); // select again, before the deselect lands
    expect(box().getAttribute("aria-checked")).toBe("true");

    // The deselect lands and the deck redraws without a token: the newest press still holds.
    await act(async () => { first.resolve({ ok: true }); });
    rerender(draw(null));
    expect(box().getAttribute("aria-checked")).toBe("true");

    // The select lands with its new token.
    const minted = setDeckPublicLinkAction.mock.calls[1][1] as string;
    expect(minted).not.toBe(X);
    await act(async () => { second.resolve({ ok: true }); });
    rerender(draw(minted));
    expect(box().getAttribute("aria-checked")).toBe("true");
    expect(setDeckPublicLinkAction.mock.calls.map((call) => call[1])).toEqual([null, minted]);
  });
});
