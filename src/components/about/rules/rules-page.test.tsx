import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RULES_CHANGES_LOG, SCALE_NOW, rulesPageCopy } from "../../../lib/copy/rules-history";
import { cardDetailCopy } from "../../cards/card-detail-context";
import { CardDetailProvider } from "../../cards/card-detail-provider";
import { RulesChanges, RulesRow } from "./rules-page";

describe("RulesChanges", () => {
  it("draws the brackets today, one tile per bracket, by the new names", () => {
    const { container } = render(<RulesChanges />);
    const scale = container.querySelector("[data-rules-scale]")!;
    for (const s of SCALE_NOW) expect(within(scale as HTMLElement).getByText(s.name)).toBeTruthy();
    expect(SCALE_NOW.map((s) => s.name)).toEqual(["Exhibition", "Battlecruiser", "Clash", "High-Power", "Unlimited"]);
  });

  it("draws every change, newest first, each anchored on its date", () => {
    const { container } = render(<RulesChanges />);
    const drawn = [...container.querySelectorAll("[data-rules-change]")].map((e) => e.getAttribute("data-rules-change"));
    expect(drawn).toEqual(RULES_CHANGES_LOG.map((c) => c.date));
    expect(drawn).toEqual([...drawn].sort().reverse());
  });

  it("draws your decks' moves on the newest change", () => {
    render(<RulesChanges moves={[{ id: "d1", name: "Yuriko Ninjas", art: null, from: [3], to: [4, 5] }]} />);
    expect(screen.getByText(rulesPageCopy.yourDecks(1))).toBeTruthy();
    expect(screen.getByText("Yuriko Ninjas")).toBeTruthy();
  });

  it("says so when none of your decks moved, and draws no box when there is no reading", () => {
    const { unmount } = render(<RulesChanges moves={[]} />);
    expect(screen.getByText(rulesPageCopy.yourDecksNone)).toBeTruthy();
    unmount();
    render(<RulesChanges />);
    expect(screen.queryByText(rulesPageCopy.yourDecksNone)).toBeNull();
  });

  it("anchors two posts of one day apart", () => {
    const { container } = render(<RulesChanges />);
    const ids = [...container.querySelectorAll("[data-rules-change]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("2026-12-14");
  });
});

describe("the cards that moved", () => {
  const cards = Object.fromEntries(
    RULES_CHANGES_LOG.flatMap((c) => c.moved?.cards ?? []).flatMap((g) => g.names)
      .map((name) => [name, { oracleId: `id-${name}`, name, imageUri: null }]),
  );
  const press = (name: string) => screen.getAllByRole("button", { name: cardDetailCopy.triggerAria(name) });

  it("opens every card's details, wherever it is named", async () => {
    const fetchCard = vi.fn(async () => null);
    render(<CardDetailProvider fetchCard={fetchCard}><RulesChanges cards={cards} /></CardDetailProvider>);
    const drawn = RULES_CHANGES_LOG.flatMap((c) => c.moved?.cards ?? []).flatMap((g) => g.names);
    expect(screen.getAllByRole("button")).toHaveLength(drawn.length);
    expect(press("Griselbrand")).toHaveLength(2);
    await act(async () => { fireEvent.click(press("Jeweled Lotus")[0]); });
    expect(fetchCard.mock.calls[0]).toContain("id-Jeweled Lotus");
  });

  it("leaves a card the catalog does not hold as text", () => {
    const { Entomb: _gone, ...rest } = cards;
    render(<CardDetailProvider fetchCard={async () => null}><RulesChanges cards={rest} /></CardDetailProvider>);
    expect(screen.queryByRole("button", { name: cardDetailCopy.triggerAria("Entomb") })).toBeNull();
    expect(screen.getByText("Entomb")).toBeTruthy();
  });
});

describe("RulesRow", () => {
  it("links About's index to the rules page", () => {
    render(<RulesRow />);
    expect(screen.getByRole("link", { name: rulesPageCopy.row.press }).getAttribute("href")).toBe("/rules");
  });
});
