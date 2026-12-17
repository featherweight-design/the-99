// The public deck list (public deck link L7, L8): groups by type, commanders first, basics on one line; a card links to
// its public page only while the public pages answer; nothing about a reader is drawn.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PublicDeckCard } from "../../lib/social/public-deck";
import { PublicDeckList } from "./deck-list";

const card = (name: string, typeLine: string, group: PublicDeckCard["cardTypeGroup"], extra: Partial<PublicDeckCard> = {}): PublicDeckCard => ({
  oracleId: `${name}-id`, name, typeLine, cardTypeGroup: group, role: "other", cmc: 1, quantity: 1, manaCost: "{1}", imageUri: null,
  layout: "normal", slug: `${name.toLowerCase().replace(/\W+/g, "-")}-000000000000`, ...extra,
});

const commanders = [card("Zimone, Infinite Analyst", "Legendary Creature", "Creatures", { commander: true })];
const cards = [
  card("Sol Ring", "Artifact", "Artifacts"),
  card("Forest", "Basic Land — Forest", "Lands", { quantity: 12 }),
  card("Breeding Pool", "Land — Forest Island", "Lands"),
];

describe("PublicDeckList", () => {
  it("links each card to its public page while the public pages answer", () => {
    render(<PublicDeckList commanders={commanders} cards={cards} links />);
    expect(screen.getByRole("link", { name: "Sol Ring" }).getAttribute("href")).toBe("/card/sol-ring-000000000000");
    expect(screen.getByRole("link", { name: "Zimone, Infinite Analyst" })).toBeTruthy();
  });

  it("draws plain names, no links, with the public pages off", () => {
    render(<PublicDeckList commanders={commanders} cards={cards} links={false} />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(screen.getByText("Sol Ring")).toBeTruthy();
  });

  it("lists the basics on one line under Lands, with no not-counted tag and no ownership dot", () => {
    const { container } = render(<PublicDeckList commanders={commanders} cards={cards} links />);
    expect(container.textContent).toContain("Forest ×12");
    expect(container.textContent).not.toMatch(/not counted/i);
    expect(container.querySelector("[data-ownership-dot], [aria-label*='own']")).toBeNull();
  });
});
