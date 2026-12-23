// The public deck page (public deck link L6–L9): the deck's heading and list, never the owner, and "as a commander →"
// only where that page exists and the public pages answer.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import type { PublicDeck, PublicDeckCard } from "../../lib/social/public-deck";
import { PublicDeckPage } from "./deck-page";

const card = (name: string, typeLine: string, group: PublicDeckCard["cardTypeGroup"], extra: Partial<PublicDeckCard> = {}): PublicDeckCard => ({
  oracleId: `${name}-id`, name, typeLine, cardTypeGroup: group, role: "other", cmc: 1, quantity: 1, manaCost: "{1}", imageUri: null,
  layout: "normal", slug: `${name.toLowerCase().replace(/\W+/g, "-")}-000000000000`, printing: null, printedName: null, ...extra,
});

const deck: PublicDeck = {
  name: "Prime Time",
  commanders: [card("Zimone, Infinite Analyst", "Legendary Creature — Human Wizard", "Creatures", { commander: true })],
  cards: [card("Sol Ring", "Artifact", "Artifacts")],
  colorIdentity: ["G", "U"],
  artCropUri: null,
  built: 2,
  bodySize: 99,
  commanderPage: true,
};

const asCommander = () => screen.queryByRole("link", { name: /as a commander/ });

describe("the public deck page", () => {
  it("leads to sign-up once anyone can make an account", () => {
    render(<PublicDeckPage deck={deck} links open={{ welcome: 15 }} />);
    expect(screen.getByRole("link", { name: openSignUpCopy.panel.press }).getAttribute("href")).toBe("/sign-up");
  });

  it("draws the deck's name, kept out of analytics capture", () => {
    render(<PublicDeckPage deck={deck} links />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toBe("Prime Time");
    expect(h1.className).toContain("ph-no-capture");
  });

  it("links the commander's page only when it has one and the public pages answer", () => {
    const { unmount } = render(<PublicDeckPage deck={deck} links />);
    expect(asCommander()?.getAttribute("href")).toMatch(/^\/commander\//);
    unmount();
    const none = render(<PublicDeckPage deck={{ ...deck, commanderPage: false }} links />);
    expect(asCommander()).toBeNull();
    none.unmount();
    render(<PublicDeckPage deck={deck} links={false} />);
    expect(asCommander()).toBeNull();
  });

  it("names the commander's printing under its card", () => {
    const shown = { ...deck, commanders: [{ ...deck.commanders[0], imageUri: "https://cards.scryfall.io/soc-8.jpg", printing: "SOC · 8" }] };
    render(<PublicDeckPage deck={shown} links />);
    expect(screen.getByTestId("public-card-printing").textContent).toBe("SOC · 8");
  });
});
