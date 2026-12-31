import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { PublicCard, PublicPrinting } from "../../lib/public/card";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { publicPagesCopy } from "../../lib/copy/public-pages";
import { PublicCardPage } from "./card-page";
import { PHONE_PRINTINGS } from "./printings";
import { NEW_TAB_SUFFIX } from "../ui/external-link";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { cardMarkCopy } from "../../lib/copy/card-mark";
import { spokenFullManaCost as costAria } from "../../lib/copy/card-surfaces";

const NO_BRACKET_FLAGS = { massLandDenial: false, massLandDenialSources: [], extraTurn: false, extraTurnSources: [], tutor: false };

const printing = (setCode: string, collectorNumber: string): PublicPrinting => ({ scryfallId: `${setCode}-${collectorNumber}`, setCode, collectorNumber, imageUriSmall: null });

const rootha: PublicCard = {
  oracleId: "0b3f2c9e-6a41-4d8e-9c53-1f0a7e2d4b68", name: "Rootha, Mastering the Moment", slug: "rootha-mastering-the-moment-0b3f2c9e6a41",
  manaCost: "{2}{U}{R}", cmc: 4, colorIdentity: ["U", "R"], typeLine: "Legendary Creature — Orc Sorcerer",
  oracleText: "At the beginning of combat on your turn, create a token.", keywords: [], commanderLegal: true, outOn: null, rarity: "mythic",
  gameChanger: false, imageUri: "https://cards.example/rootha.jpg", scryfallId: "soc-8", artCropUri: null, backImageUri: null, layout: "normal",
  flavorText: null, artist: null,
  faces: [{ name: "Rootha, Mastering the Moment", typeLine: "Legendary Creature — Orc Sorcerer" }],
  bracket: NO_BRACKET_FLAGS, printings: [printing("soc", "8")], printingsCapped: false, commanderSlug: "rootha-mastering-the-moment-0b3f2c9e6a41",
};

const valki: PublicCard = {
  ...rootha, name: "Valki, God of Lies // Tibalt, Cosmic Impostor", slug: "valki-god-of-lies-tibalt-cosmic-impostor-1b3f2c9e6a41",
  manaCost: "{1}{B} // {5}{B}{R}", colorIdentity: ["B", "R"], typeLine: "Legendary Creature — God // Legendary Planeswalker — Tibalt",
  oracleText: "When Valki enters, each opponent reveals their hand.\n//\n+2: Exile the top card of each player's library.",
  backImageUri: "https://cards.example/tibalt.jpg", layout: "modal_dfc", scryfallId: "khm-114",
  faces: [{ name: "Valki, God of Lies", typeLine: "Legendary Creature — God" }, { name: "Tibalt, Cosmic Impostor", typeLine: "Legendary Planeswalker — Tibalt" }],
  printings: [printing("khm", "114"), printing("khm", "286")], commanderSlug: null,
};

const many = (n: number) => Array.from({ length: n }, (_, i) => (i === 0 ? printing("soc", "8") : printing(`s${i}`, String(i + 1))));

const draw = (card: PublicCard, printingsCapped = false) => render(<PublicCardPage card={{ ...card, printingsCapped }} commanderLinks />);

describe("the public card page", () => {
  it("leads to sign-up once anyone can make an account", () => {
    render(<PublicCardPage card={rootha} commanderLinks open={{ welcome: 15 }} />);
    expect(screen.getByRole("link", { name: openSignUpCopy.panel.press }).getAttribute("href")).toBe("/sign-up");
  });

  it("draws a two-cost card's costs one per face: the front's beside the name, the back's beside the back face", () => {
    draw(valki);
    const head = screen.getByRole("heading", { level: 1 }).parentElement!;
    expect(head.textContent).toContain(costAria("{1}{B}"));
    const back = screen.getByTestId("public-back-cost");
    expect(back.textContent).toContain(costAria("{5}{B}{R}"));
    expect(back.parentElement!.contains(screen.getByTestId("public-card-back-name"))).toBe(true);
    expect(head.textContent).not.toContain(costAria("{5}{B}{R}"));
  });

  it("draws nothing on the row of a face with no cost: a land back, or a costless front", () => {
    const { unmount } = draw({ ...valki, name: "Shatterskull Smashing // Shatterskull, the Hammer Pass", manaCost: "{X}{R}{R}",
      faces: [{ name: "Shatterskull Smashing", typeLine: "Sorcery" }, { name: "Shatterskull, the Hammer Pass", typeLine: "Land" }] });
    expect(screen.getByRole("heading", { level: 1 }).parentElement!.textContent).toContain(costAria("{X}{R}{R}"));
    expect(screen.queryByTestId("public-back-cost")).toBeNull();
    unmount();
    draw({ ...valki, manaCost: " // {5}{B}{R}" });
    expect(screen.getByRole("heading", { level: 1 }).parentElement!.textContent).toBe("Valki, God of Lies");
    expect(screen.getByTestId("public-back-cost").textContent).toContain(costAria("{5}{B}{R}"));
  });

  it("keeps a face cost too wide to sit beside a name on its own line under the name", () => {
    // Six symbols on one face: no printed two-face card has one today, but the head must not squeeze the name for it.
    draw({ ...valki, name: "Wide Front // Plain Land", manaCost: "{W}{W}{U}{U}{B}{B}",
      faces: [{ name: "Wide Front", typeLine: "Sorcery" }, { name: "Plain Land", typeLine: "Land" }] });
    expect(screen.getByRole("heading", { level: 1 }).parentElement!.textContent).toBe("Wide Front");
    expect(screen.queryByTestId("public-back-cost")).toBeNull();
  });

  it("keeps a one-cost card's cost beside the name, with no back-face cost", () => {
    draw(rootha);
    expect(screen.queryByTestId("public-back-cost")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).parentElement!.textContent).toContain(costAria("{2}{U}{R}"));
  });

  it("draws a single-faced card: name, type, text, facts, its one printing and the way out", () => {
    draw(rootha);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Rootha, Mastering the Moment");
    expect(screen.getByText("Legendary Creature — Orc Sorcerer")).toBeTruthy();
    expect(screen.getByTestId("public-card-printing").textContent).toBe("SOC · 8");
    expect(screen.getByText(publicPagesCopy.card.kicker)).toBeTruthy();
    expect(screen.getByTestId("public-card-identity").textContent).toBe("Izzet");
    const facts = within(screen.getByTestId("public-facts"));
    expect(screen.getByText(publicPagesCopy.card.factsHead)).toBeTruthy();
    expect(facts.getByText("Mythic")).toBeTruthy();
    expect(facts.getByText("Legal")).toBeTruthy();
    const chip = screen.getByRole("link", { name: "SOC 8, the printing shown, on Scryfall" });
    expect(chip.getAttribute("href")).toBe("https://scryfall.com/card/soc/8");
    expect(screen.getByText(publicPagesCopy.card.printingsNote)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Rulings, prices, and every printing on Scryfall/ }).getAttribute("href")).toBe("https://scryfall.com/card/soc/8");
    expect(screen.queryByTestId("public-bracket-facts")).toBeNull();
    expect(screen.queryByTestId("public-rules-face-rule")).toBeNull();
    expect(screen.queryByRole("button", { name: /Turn over/ })).toBeNull();
  });

  it("draws the pictured printing's flavor text and art credit under the rules, and nothing when it has neither", () => {
    const { unmount } = draw({ ...rootha, flavorText: "The great thrill of perfection is that we’ll always be chasing it.", artist: "Lie Setiawan" });
    const lore = within(screen.getByTestId("public-printing-lore"));
    expect(lore.getByText("The great thrill of perfection is that we’ll always be chasing it.")).toBeTruthy();
    expect(screen.getByTestId("public-printing-lore").textContent).toContain(`${publicPagesCopy.card.artBy} Lie Setiawan`);
    // The name opens that artist's work on Scryfall, in a new tab (Hugh, 2026-12-18).
    const artist = lore.getByRole("link", { name: /Lie Setiawan/ });
    expect(artist.getAttribute("href")).toBe("https://scryfall.com/search?unique=art&q=a%3A%22Lie%20Setiawan%22");
    expect(artist.getAttribute("target")).toBe("_blank");
    unmount();
    draw({ ...rootha, flavorText: null, artist: "Lie Setiawan" });
    // No flavor text: the credit alone, nothing else in the block.
    expect(screen.getByTestId("public-printing-lore").textContent).toBe(`${publicPagesCopy.card.artBy} Lie Setiawan${NEW_TAB_SUFFIX}`);
  });

  it("draws a two-faced printing's flavor text under each face's name, and skips a face with none", () => {
    const { unmount } = draw({ ...valki, flavorText: "Lies first.\n//\nThen the truth.", artist: "Yongjae Choi // Another Artist" });
    const lore = screen.getByTestId("public-printing-lore");
    expect(lore.textContent).toContain("Lies first.");
    expect(lore.textContent).toContain("// Tibalt, Cosmic ImpostorThen the truth.");
    expect(lore.textContent).toContain(`${publicPagesCopy.card.artBy} Yongjae Choi`);
    // Each artist of a two-faced printing is their own link.
    const links = within(screen.getByTestId("public-art-by")).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "https://scryfall.com/search?unique=art&q=a%3A%22Yongjae%20Choi%22",
      "https://scryfall.com/search?unique=art&q=a%3A%22Another%20Artist%22",
    ]);
    unmount();
    draw({ ...valki, flavorText: "\n//\nThen the truth.", artist: null });
    expect(screen.getByTestId("public-printing-lore").textContent).toBe("// Tibalt, Cosmic ImpostorThen the truth.");
  });

  it("keeps one artist's credit that holds \" & \" whole, as one link", () => {
    draw({ ...rootha, artist: "Greg & Tim Hildebrandt" });
    const links = within(screen.getByTestId("public-art-by")).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["https://scryfall.com/search?unique=art&q=a%3A%22Greg%20%26%20Tim%20Hildebrandt%22"]);
  });

  it("draws no lore block for a printing with no flavor text or artist", () => {
    draw(rootha);
    expect(screen.queryByTestId("public-printing-lore")).toBeNull();
  });

  it("draws The story box: the Card of the week piece, then the set's story on Wizards in a new tab", () => {
    const story = { lore: { title: "Rootha is still chasing the moment", href: "/lore/rootha", when: "Mar 29" }, wizards: { title: "The Legends of Secrets of Strixhaven", href: "https://magic.wizards.com/en/news/magic-story/x" } };
    render(<PublicCardPage card={{ ...rootha, printingsCapped: false }} commanderLinks story={story} />);
    const box = within(screen.getByTestId("public-card-story"));
    expect(box.getByRole("heading", { name: publicPagesCopy.card.storyHead })).toBeInTheDocument();
    expect(box.getByText(publicPagesCopy.card.storyLore("Mar 29"))).toBeInTheDocument();
    const [lore, wizards] = box.getAllByRole("link");
    expect(lore).toHaveAttribute("href", "/lore/rootha");
    expect(lore).not.toHaveAttribute("target");
    expect(wizards).toHaveAttribute("href", story.wizards.href);
    expect(wizards).toHaveAttribute("target", "_blank");
    expect(wizards.textContent).toContain(publicPagesCopy.card.storyRead);
  });

  it("draws the box with only the row it has, and no box without a story", () => {
    const { unmount } = render(<PublicCardPage card={{ ...rootha, printingsCapped: false }} commanderLinks story={{ lore: null, wizards: { title: "Episode 1", href: "https://magic.wizards.com/x" } }} />);
    expect(within(screen.getByTestId("public-card-story")).getAllByRole("link")).toHaveLength(1);
    unmount();
    draw(rootha);
    expect(screen.queryByTestId("public-card-story")).toBeNull();
  });

  it("links the card to its commander page only when it has one", () => {
    const { unmount } = draw(rootha);
    const link = screen.getByTestId("public-commander-link");
    expect(link.getAttribute("href")).toBe("/commander/rootha-mastering-the-moment-0b3f2c9e6a41");
    expect(link.textContent).toContain("Rootha as a commander");
    unmount();
    draw({ ...rootha, commanderSlug: null });
    expect(screen.queryByTestId("public-commander-link")).toBeNull();
  });

  it("draws a two-faced card: both names, the text split by the back's rule, and the shipped turn", () => {
    draw(valki);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Valki, God of Lies");
    expect(screen.getByTestId("public-card-back-name").textContent).toBe("//Tibalt, Cosmic Impostor");
    expect(screen.getByText("Legendary Creature — God // Legendary Planeswalker — Tibalt")).toBeTruthy();
    expect(screen.getByTestId("public-rules-face-rule").textContent).toBe("// Tibalt, Cosmic Impostor");
    expect(screen.getByText(/each opponent reveals their hand/)).toBeTruthy();
    expect(screen.getByText(/Exile the top card/)).toBeTruthy();
    expect(screen.getByTestId("public-card-side").textContent).toBe("Front · KHM · 114");
    fireEvent.click(screen.getByRole("button", { name: "Turn over to Tibalt, Cosmic Impostor" }));
    expect(screen.getByTestId("public-card-turn").getAttribute("data-face")).toBe("back");
    expect(screen.getByTestId("public-card-side").textContent).toMatch(/^Back/);
    expect(screen.getByRole("button", { name: "Turn over to Valki, God of Lies" })).toBeTruthy();
  });

  it("shows every printing from md, and folds the phone to 8 behind a 44px Show all N", () => {
    draw({ ...rootha, printings: many(21) });
    const chips = screen.getAllByTestId("public-printing");
    expect(chips).toHaveLength(21);
    expect(chips.slice(0, PHONE_PRINTINGS).every((c) => !c.className.includes("max-md:hidden"))).toBe(true);
    expect(chips.slice(PHONE_PRINTINGS).every((c) => c.className.includes("max-md:hidden"))).toBe(true);
    const more = screen.getByRole("button", { name: "Show all 21" });
    expect(more.className).toContain("md:hidden");
    expect(more.className).toContain("min-h-[44px]");
    fireEvent.click(more);
    expect(screen.getAllByTestId("public-printing").some((c) => c.className.includes("max-md:hidden"))).toBe(false);
    expect(screen.queryByRole("button", { name: "Show all 21" })).toBeNull();
  });

  it("at the read's cap, says first 40 and ends in More on Scryfall", () => {
    draw({ ...rootha, printings: many(40) }, true);
    const section = within(screen.getByTestId("public-printings"));
    expect(section.getByText(publicPagesCopy.card.printingsCapped)).toBeTruthy();
    expect(section.getByRole("button", { name: publicPagesCopy.card.showAllCapped })).toBeTruthy();
    const more = screen.getByTestId("public-printings-more");
    expect(more.getAttribute("href")).toBe(`https://scryfall.com/search?unique=prints&q=${encodeURIComponent('!"Rootha, Mastering the Moment"')}`);
    expect(more.className).toContain("max-md:hidden");
  });

  it("with no image, fills the box with the identity gradient, captions nothing, and names the main printing", () => {
    draw({ ...rootha, name: "Sol Ring", faces: [{ name: "Sol Ring", typeLine: "Artifact" }], colorIdentity: [], imageUri: null, commanderSlug: null });
    expect(screen.getByRole("img", { name: publicPagesCopy.card.noImage })).toBeTruthy();
    expect(screen.queryByTestId("public-card-printing")).toBeNull();
    expect(screen.getByTestId("public-card-identity").textContent).toBe("Colorless");
    expect(screen.getByText(publicPagesCopy.card.printingsNoteNoImage)).toBeTruthy();
  });

  it("marks a printing as the one pictured only when it is the card's own, never a representative that is not", () => {
    draw({ ...rootha, scryfallId: "fdn-222", printings: [printing("blc", "220"), printing("fdn", "100")] });
    expect(screen.queryByTestId("public-card-printing")).toBeNull();
    expect(screen.queryByRole("link", { name: /the printing shown/ })).toBeNull();
    // Neither chip is the card's own, so no chip carries ◇ and no note claims one.
    expect(screen.getByTestId("public-printings").textContent).not.toContain("◇");
  });

  it("draws Bracket facts only for a card with any, and says Not legal with no reason", () => {
    draw({ ...rootha, gameChanger: true, commanderLegal: false });
    const facts = screen.getByTestId("public-bracket-facts");
    expect(within(facts).getByText(publicPagesCopy.card.bracketFacts)).toBeTruthy();
    expect(within(facts).getByText(cardMarkCopy.gameChanger)).toBeTruthy();
    expect(within(screen.getByTestId("public-facts")).getByText(publicPagesCopy.card.notLegal)).toBeTruthy();
  });

  it("reads Out {date} for a card not out yet in place of Not legal (unreleased-out-date handoff, O3)", () => {
    draw({ ...rootha, commanderLegal: false, outOn: "2027-04-09" });
    const facts = within(screen.getByTestId("public-facts"));
    expect(facts.getByText("Out Apr 9, 2027")).toBeTruthy();
    expect(facts.queryByText(publicPagesCopy.card.notLegal)).toBeNull();
  });

  it("carries the signed-out block, its Sign in to /sign-in, and no price", () => {
    const { container } = draw(rootha);
    const block = within(screen.getByRole("region", { name: publicPagesCopy.signedOut.regionLabel }));
    expect(block.getByText(publicPagesCopy.signedOut.title)).toBeTruthy();
    expect(block.getByRole("link", { name: publicPagesCopy.signedOut.signIn }).getAttribute("href")).toBe("/sign-in");
    expect(container.textContent).not.toMatch(/\$\d|Sign up/);
    expect(screen.getAllByRole("link", { name: /Scryfall/ }).some((a) => a.getAttribute("href") === "https://scryfall.com/search")).toBe(true);
  });

  it("holds the commander cross-link back while the commander page is not served", () => {
    render(<PublicCardPage card={{ ...rootha, printingsCapped: false }} commanderLinks={false} />);
    expect(screen.queryByTestId("public-commander-link")).toBeNull();
  });

  it("makes each Scryfall search link itself the 44px target, not a wrapper around it", () => {
    draw(rootha);
    const search = screen.getAllByRole("link", { name: /Scryfall/ }).filter((l) => l.getAttribute("href") === "https://scryfall.com/search");
    expect(search).toHaveLength(2);
    for (const a of search) {
      expect(a.className).toContain("min-h-[44px]");
    }
  });
});


// Add a card from anywhere, D (READINESS O3): card details adds to the collection only inside the signed-in shell. A
// tree outside it that DOES open card details (a public page's, signed out) draws the card, and no link to edit it.
vi.mock("../../app/collection/actions", () => ({
  setCardArtPreference: vi.fn(async () => true),
  clearCardArtPreference: vi.fn(async () => {}),
}));

describe("card details outside the signed-in shell", () => {
  it("opens the card with no Add to collection or Edit copies link", async () => {
    const { CardDetailProvider, CardDetailTrigger, warmCardModal } = await import("../cards/card-detail-provider");
    await warmCardModal();
    const sol = {
      oracleId: "o-sol", name: "Sol Ring", typeLine: "Artifact", manaCost: "{1}", cmc: 1, oracleText: null, keywords: [],
      rarity: "uncommon", colorIdentity: [], imageUri: null, printedName: null, quantity: 0, printings: [], setCodes: [],
      primarySetCode: "", preferredPrinting: null,
      availability: { owned: 0, hard: 0, soft: 0, free: 0, claims: [] },
    };
    render(
      <CardDetailProvider fetchCard={vi.fn(async () => sol as never)}>
        <PublicCardPage card={rootha} commanderLinks />
        <CardDetailTrigger oracleId="o-sol" name="Sol Ring">open</CardDetailTrigger>
      </CardDetailProvider>,
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /View details for Sol Ring/ })));
    await screen.findByRole("dialog", { name: /Sol Ring/ });
    // The card details are up; inside the shell this card would draw its receipt with Add to collection.
    expect(screen.queryByTestId("edit-copies-link")).toBeNull();
    expect(screen.queryByText(collectionEditCopy.copies.addToCollection)).toBeNull();
    expect(screen.queryByText(collectionEditCopy.copies.edit)).toBeNull();
  });
});
