import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const capture = vi.hoisted(() => vi.fn());
vi.mock("../../lib/analytics/posthog", () => ({ captureEngagement: capture }));

import { ReleasePage } from "./release-page";
import { ReleasePreviewBar } from "./release-preview-bar";
import { releaseCopy as c } from "../../lib/copy/release";
import type { ReleaseView } from "../../lib/releases/page";
import type { Cell } from "../../lib/sets/completion";
import { named } from "../../lib/person-name/mint";
import { StoreProvider } from "../stores/store-provider";
import { storeCopy } from "../../lib/copy/store";
import { STORE_INFO } from "../../lib/stores/info";
import { releaseStory } from "../../lib/releases/story";
import { RELEASES } from "../../lib/releases/records";
import { NEWS_SETTINGS_HREF } from "../../lib/feed/kinds";
import { loreArcCopy } from "../../lib/copy/lore-arcs";

afterEach(() => {
  cleanup();
  capture.mockReset();
});

const cell = (id: string, over: Partial<Cell> = {}): Cell => ({
  scryfallId: id, oracleId: `o-${id}`, collectorNumber: id, name: `Card ${id}`, imageUriSmall: `${id}.jpg`, colorIdentity: ["U"],
  rarity: "rare", booster: true, isVariant: false, owned: false, byName: false, foilOnly: false, finishes: [], ...over,
});

const view = (over: Partial<ReleaseView> = {}): ReleaseView => ({
  code: "nau", name: "Nauctis: The Sunken Realm", decksName: "Nauctis", theme: "nauctis", iconSvgUri: null, fit: "colours", stage: c.stage.outToday,
  line: "271 new cards.", date: "Released Feb 5, 2027", edhrecOn: "Feb 19",
  hero: [
    { oracleId: "a", name: "A", image: "a.jpg", art: "a-art.jpg" },
    { oracleId: "h", name: "Abyssal Lotus", image: "h.jpg", art: "h-art.jpg" },
    { oracleId: "b", name: "B", image: "b.jpg", art: null },
  ],
  decks: [], commanders: [], precons: [],
  story: { url: "https://magic.wizards.com/en/story", plane: "Nauctis", arc: null, lead: null, next: null },
  yourSet: { owned: 14, of: 271 }, oracleIds: [], prices: [], newestAsOf: null,
  ...over,
});

describe("ReleasePage", () => {
  it("draws the hero and leaves out every block with nothing for this reader", () => {
    const { container } = render(<ReleasePage view={view()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Nauctis: The Sunken Realm" })).toBeInTheDocument();
    expect(container.querySelectorAll("[data-hero-card]")).toHaveLength(3);
    // The hero wears the release's look (R12): its ambient layer and its border light.
    const hero = container.querySelector("[data-release-hero]")!;
    expect(hero.getAttribute("data-rfx")).toBe("nauctis");
    expect(hero.querySelector("[data-rfx-ring]")).not.toBeNull();
    const blocks = [...container.querySelectorAll("[data-release-block]")].map((b) => b.getAttribute("data-release-block"));
    expect(blocks).toEqual(["release-story", "release-set"]);
    expect(screen.getByText("You own 14 of 271")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: c.yourSet.checklist })).toHaveAttribute("href", "/collection/sets/nau");
    expect(screen.getByRole("link", { name: new RegExp(c.story.wizards) })).toHaveAttribute("target", "_blank");
  });

  it("buys the set's decks at the reader's store when it has precons, and draws no buy line without them", () => {
    const deck = { fileName: "MerfolkRegiment_NAC", name: "Merfolk Regiment", setCode: "NAC", releaseDate: "2027-02-05", twinName: null, commanders: [], identity: [], owned: 0, of: 100, unmapped: 0, built: [] };
    const { unmount } = render(<StoreProvider store="manapool"><ReleasePage view={view({ precons: [deck] })} /></StoreProvider>);
    expect(screen.getByRole("link", { name: new RegExp(storeCopy.buyDecks("Nauctis", STORE_INFO.manapool)) })).toHaveAttribute("href", "https://manapool.com/sealed?q=Nauctis%20Commander%20Deck");
    unmount();
    const none = render(<StoreProvider store="manapool"><ReleasePage view={view()} /></StoreProvider>);
    expect(none.container.querySelector("[data-buy-precon]")).toBeNull();
  });

  it("draws no fan when a hero printing is missing", () => {
    const { container } = render(<ReleasePage view={view({ hero: null })} />);
    expect(container.querySelector("[data-release-fan]")).toBeNull();
  });

  it("on release day: each deck's colour fits at full art, three on a phone, the rest on the set page filtered to the deck", () => {
    const cells = ["1", "2", "3", "4"].map((id) => cell(id));
    const { container } = render(<ReleasePage view={view({ decks: [{ id: "d1", name: "Merfolk", commander: "Tishana", cells, more: 5, morePhone: 1 }] })} />);
    const box = container.querySelector("[data-release-block='release-decks']") as HTMLElement;
    expect(within(box).getByText(c.decks.colours)).toBeInTheDocument();
    expect(within(box).getByText(c.decks.coloursWait("Feb 19"))).toBeInTheDocument();
    expect(within(box).getByRole("link", { name: "Open in Consider ›" })).toHaveAttribute("href", "/decks/d1?tab=consider");
    expect(within(box).getByRole("link", { name: c.decks.more(5) })).toHaveAttribute("href", "/collection/sets/nau?deck=d1");
    // On a phone the box draws three, so its own count of the rest.
    const phone = within(box).getByRole("link", { name: c.decks.more(1) });
    expect(phone.className).toMatch(/(^|\s)md:hidden(\s|$)/);
    expect(within(box).getByRole("link", { name: c.decks.more(5) }).className).toMatch(/(^|\s)max-md:hidden(\s|$)/);
    const drawn = [...box.querySelectorAll("[data-release-cell]")];
    expect(drawn.map((d) => d.className.includes("max-md:hidden"))).toEqual([false, false, false, true]);
    // R16: a missing card's art at full strength on this page.
    expect((box.querySelector("img") as HTMLImageElement).style.opacity).toBe("1");
  });

  it("from day 14: EDHREC's picks for the commander, and Build around on each new commander with its cost", () => {
    render(<ReleasePage view={view({ fit: "edhrec", decks: [{ id: "d1", name: "Merfolk", commander: "Tishana", cells: [cell("1")], more: 0, morePhone: 0 }], commanders: [cell("9")] })} />);
    expect(screen.getByText(c.decks.edhrec("Tishana"))).toBeInTheDocument();
    expect(screen.queryByText(c.commanders.wait("Feb 19"))).toBeNull();
    expect(screen.getByRole("link", { name: c.commanders.build })).toHaveAttribute("href", "/decks/new?commander=o-9");
    expect(screen.getByText(c.commanders.cost)).toBeInTheDocument();
  });

  it("before day 14 the new commanders wait for their EDHREC pages, with no Build around", () => {
    render(<ReleasePage view={view({ commanders: [cell("9")] })} />);
    expect(screen.getByText(c.commanders.wait("Feb 19"))).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: c.commanders.build })).toBeNull();
  });

  it("lists friends with spares, each with Trade into their Spares tab", () => {
    render(<ReleasePage view={view()} friends={[{ publicId: "p1", name: named("Colin"), art: null, spares: 3 }]} />);
    expect(screen.getByText(c.friends.spares(3))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: c.friends.trade })).toHaveAttribute("href", "/friends/p1/spares");
  });

  describe("the story (Lore boost B1–B6)", () => {
    const NAU = RELEASES[0];
    const soon = releaseStory(NAU, new Map(), null, "citadel.jpg", new Date("2027-02-05T12:00:00Z"));
    const piece = releaseStory(NAU, new Map([[1, { card: null, art: null, slug: "the-ocean-mother" }]]), {
      slug: "the-ocean-mother", arcId: "into-nauctis", week: 1, title: "The Ocean Mother", hook: "Salinae keeps the tide.", writer: "Colin Griffith",
      body: "One two three.", artNote: "", sources: [], publishAt: new Date("2027-02-15T14:00:00Z"), card: null,
    }, null, new Date("2027-02-16T12:00:00Z"));

    it("sits second, under the hero, led by the arc before its first Monday, out to Wizards, with the push line (B1, B2, B5)", () => {
      const { container } = render(<ReleasePage view={view({ story: soon, commanders: [cell("9")] })} push />);
      const blocks = [...container.querySelectorAll("[data-release-block]")].map((b) => b.getAttribute("data-release-block"));
      expect(blocks.indexOf("release-story")).toBe(0);
      expect(blocks.indexOf("release-story")).toBeLessThan(blocks.indexOf("release-commanders"));
      expect(screen.getByRole("heading", { name: c.story.soonTitle("Nauctis") })).toBeInTheDocument();
      expect(screen.getByText(c.story.soonKicker("Monday, Feb 15"))).toBeInTheDocument();
      expect(screen.getByRole("link", { name: c.story.wizardsPress })).toHaveAttribute("target", "_blank");
      expect(screen.getByText(c.story.pushOn("Monday, Feb 15"))).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: c.story.pushOffDoor })).toBeNull();
      expect(screen.queryByRole("link", { name: new RegExp(c.story.wizards) })).toBeNull();
    });

    it("offers the push in Settings when it is off, and no door where push cannot work (B5)", () => {
      render(<ReleasePage view={view({ story: soon })} push={false} />);
      expect(screen.getByRole("link", { name: c.story.pushOffDoor })).toHaveAttribute("href", NEWS_SETTINGS_HREF);
      cleanup();
      render(<ReleasePage view={view({ story: soon })} push={null} />);
      expect(screen.getByText(c.story.pushOffLead("Monday, Feb 15"))).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: c.story.pushOffDoor })).toBeNull();
    });

    it("leads with the newest piece once out, with its byline and the Wizards link beside (B3)", () => {
      render(<ReleasePage view={view({ story: piece })} push />);
      expect(screen.getByRole("heading", { name: "The Ocean Mother" })).toBeInTheDocument();
      expect(screen.getByText(c.story.pieceKicker(true, loreArcCopy["into-nauctis"].name, 1, 5))).toBeInTheDocument();
      expect(screen.getByRole("link", { name: c.story.readPiece })).toHaveAttribute("href", "/lore/the-ocean-mother");
      expect(screen.getByRole("link", { name: c.story.wizardsShort })).toHaveAttribute("target", "_blank");
      expect(screen.getByText(/Colin Griffith/)).toBeInTheDocument();
    });
  });
});

describe("ReleasePreviewBar (R17)", () => {
  it("says it is admins only and the day, and navigates to the stage picked", () => {
    render(<ReleasePreviewBar code="nau" stage="day0" asOf="Feb 5, 2027" />);
    expect(screen.getByText(c.preview.kicker)).toBeInTheDocument();
    expect(screen.getByText(c.preview.asOf("Feb 5, 2027"))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: c.preview.stages.day14 }));
    expect(push).toHaveBeenCalledWith("/release/nau/preview?stage=day14");
    expect(screen.queryByRole("button", { name: c.preview.takeover })).toBeNull();
    // Addendum R2 (A4): Announced comes first in the switch.
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual([c.preview.stages.announced, c.preview.stages.day0, c.preview.stages.day14]);
    fireEvent.click(screen.getByRole("radio", { name: c.preview.stages.announced }));
    expect(push).toHaveBeenCalledWith("/release/nau/preview?stage=announced");
  });
});

// C29: what a reader does on the page, in closed sets. The admin preview is an admin checking a stage: it sends nothing.
describe("ReleasePage analytics", () => {
  const deck = { id: "d1", name: "Merfolk", commander: "Tishana", cells: [cell("1")], more: 2, morePhone: 1 };

  it("counts a view with its day, and a deck opened with the rule that filled its box", () => {
    render(<ReleasePage view={view({ decks: [deck] })} />);
    expect(capture).toHaveBeenCalledWith("release_viewed", { code: "nau", stage: "day0" });
    fireEvent.click(screen.getByRole("link", { name: "Open in Consider ›" }));
    fireEvent.click(screen.getByRole("link", { name: c.decks.more(2) }));
    fireEvent.click(screen.getByRole("link", { name: c.decks.more(1) }));
    expect(capture.mock.calls.filter(([n]) => n === "release_deck_open")).toEqual([
      ["release_deck_open", { fit: "colours" }], ["release_deck_open", { fit: "colours" }], ["release_deck_open", { fit: "colours" }],
    ]);
  });

  it("from day 14 counts the view as day14 and Build around as its own event", () => {
    render(<ReleasePage view={view({ fit: "edhrec", commanders: [cell("9")] })} />);
    expect(capture).toHaveBeenCalledWith("release_viewed", { code: "nau", stage: "day14" });
    fireEvent.click(screen.getByRole("link", { name: c.commanders.build }));
    expect(capture).toHaveBeenCalledWith("release_build_around", {});
  });

  it("sends nothing on the admin preview, its Buy line included, nor a view for a code outside the release set", () => {
    const precon = { fileName: "MerfolkRegiment_NAC", name: "Merfolk Regiment", setCode: "NAC", releaseDate: "2027-02-05", twinName: null, commanders: [], identity: [], owned: 0, of: 100, unmapped: 0, built: [] };
    render(<StoreProvider store="manapool"><ReleasePage view={view({ fit: "edhrec", decks: [deck], commanders: [cell("9")], precons: [precon] })} preview={<div />} /></StoreProvider>);
    fireEvent.click(screen.getByRole("link", { name: "Open in Consider ›" }));
    fireEvent.click(screen.getByRole("link", { name: c.decks.more(1) }));
    fireEvent.click(screen.getByRole("link", { name: c.commanders.build }));
    fireEvent.click(screen.getByRole("link", { name: new RegExp(storeCopy.buyDecks("Nauctis", STORE_INFO.manapool)) }));
    cleanup();
    render(<ReleasePage view={view({ code: "zzz" })} />);
    expect(capture).not.toHaveBeenCalled();
  });
});
