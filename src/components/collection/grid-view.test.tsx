// The chip on a collection tile (#43, Addendum 2 §2). Same count-only vantage
// as the row: the chip carries a number and never a deck name. The fixtures are
// deliberately a copy of rows-view.test.tsx's — the two files are read side by
// side, and a shared module for six lines would cost more than it saves.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Availability } from "../../lib/decks/availability";
import type { BrowseListCard } from "../../lib/collection/browse";
import { comboAwarenessCopy } from "../../lib/copy/combo-awareness";
import { availabilityCopy } from "../../lib/copy/availability";
import { collectionPriceCopy } from "../../lib/copy/collection-price";
import { GRID_EAGER_TILES, GridView } from "./grid-view";

const card: BrowseListCard = {
  oracleId: "o1",
  name: "Smothering Tithe",
  typeLine: "Enchantment",
  manaCost: "{3}{W}",
  rarity: "rare",
  colorIdentity: ["W"],
  imageUri: null,
  printedName: null,
  quantity: 1,
  setCounts: [],
  primarySetCode: "RVR",
};

// `/collection` reads from off every decklist, so `free` really is `owned − hard`
// here. Fixtures for a deck's own list must set `free` explicitly instead.
const avail = (
  owned: number,
  hard: number,
  soft = 0,
  hardDeckNames: string[] = [],
): Availability => ({
  owned,
  hard,
  soft,
  free: owned - hard,
  claims: hardDeckNames.map((n, i) => ({ id: `d${i + 1}`, name: n, quantity: 1, mature: true, pending: false, commander: false, senior: true })),
});

function renderTiles(c: BrowseListCard) {
  return render(
    <GridView cards={[c]} totalCards={1} onShowMore={() => {}} onOpen={() => {}} />,
  );
}

// The card the tile opens is fetched on click, so the tile itself is the only
// thing on screen that can say the click landed.
describe("GridView pending tile", () => {
  it("marks the tile whose card is being fetched, and only that tile", () => {
    const other = { ...card, oracleId: "o2", name: "Sol Ring" };
    render(
      <GridView
        cards={[card, other]}
        totalCards={2}
        onShowMore={() => {}}
        onOpen={() => {}}
        pendingOracleId="o1"
      />,
    );
    const [first, second] = screen.getAllByRole("button").slice(0, 2);
    // Waiting: aria-busy + aria-disabled at full opacity (pending pattern K1, K7); the other row stays live.
    expect(first).toHaveAttribute("aria-busy", "true");
    expect(first).toHaveAttribute("aria-disabled", "true");
    expect(first.style.opacity).toBe("");
    expect(second).not.toHaveAttribute("aria-busy");
    expect(second).not.toHaveAttribute("aria-disabled");
  });
});

describe("GridView availability chip", () => {
  it("renders nothing at all for a free card", () => {
    renderTiles({ ...card, quantity: 2, availability: avail(2, 0) });
    expect(screen.queryByText(/free|in a draft|in a brew|short/)).toBeNull();
  });

  it("renders nothing when the availability read failed", () => {
    renderTiles({ ...card, quantity: 2, availability: null });
    expect(screen.queryByText(/free|in a draft|in a brew|short/)).toBeNull();
  });

  // Collection surfaces, Call 3, below `md` only: the phone tile's chip drops its word; the
  // desktop tile (`hidden md:inline-flex`, from `md`) keeps the exact pre-round chip. Both
  // mount together — the breakpoint is CSS, which jsdom does not evaluate — so the probe
  // reads each by its OWN class rather than by a single query across the whole caption.
  it("carries two chips: glyph-only below md, the worded chip from md, never neither", () => {
    renderTiles({ ...card, availability: avail(1, 1, 0, ["Atraxa"]) });
    const tile = screen.getByRole("button");
    const phoneChip = tile.querySelector(".md\\:hidden")!;
    const desktopChip = tile.querySelector(".md\\:inline-flex")!;
    // Its only text is the sr-only sentence — no visible word of its own.
    expect(phoneChip.textContent).toBe(availabilityCopy.marker.hardAriaCountOnly);
    expect(phoneChip.querySelector(".sr-only")?.textContent).toBe(availabilityCopy.marker.hardAriaCountOnly);
    expect(desktopChip.textContent).toBe("none freeno free copies");
    expect(desktopChip.textContent).not.toContain("Atraxa");
    // Found by Copilot's round-4 review: the desktop chip kept its word but dropped `spoken`,
    // so its accessible name regressed from the full sentence to the bare visible word.
    expect(desktopChip.querySelector(".sr-only")?.textContent).toBe(availabilityCopy.marker.hardAriaCountOnly);
  });

  it("leaves the set · rarity caption untouched", () => {
    renderTiles({ ...card, availability: avail(1, 1, 0, ["Atraxa"]) });
    expect(screen.getByText("RVR · rare")).toBeInTheDocument();
  });

  // Unconditional (Hugh, 2026-10-03): ONE key, carrying the availability entries at every
  // width, rather than a phone instance that has them and a separate desktop one that does not.
  it("gives the one key the availability entries, at every width", () => {
    renderTiles({ ...card, availability: avail(1, 1, 0, ["Atraxa"]) });
    expect(screen.getAllByRole("group")).toHaveLength(1);
    const key = screen.getByRole("group");
    expect(key.textContent).toContain(availabilityCopy.collection.filterSoft);
  });
});

// The printed name (#467 follow-on). `/collection` lists only what the player
// owns, so the unowned fallback cannot occur on this surface by construction.
describe("GridView printed name", () => {
  it("captions a tile with the name printed on the copy the player owns", () => {
    renderTiles({ ...card, name: "World at War", printedName: "Battle of Olympus" });
    // Twice over: the visible caption and the sr-only string the button is
    // named from. The oracle name appears in neither.
    expect(screen.getAllByText("Battle of Olympus")).toHaveLength(2);
    expect(screen.queryByText("World at War")).not.toBeInTheDocument();
  });

  it("leaves an ordinary card on its oracle name, byte for byte", () => {
    renderTiles({ ...card, name: "Fire // Ice", printedName: null });
    expect(screen.getAllByText("Fire // Ice")).toHaveLength(2);
  });

  // The tile's accessible name is its text content, so the clipped caption alone
  // would announce a renamed two-faced card as its front face and lose the back.
  it("speaks both faces of a renamed two-faced card, while the caption shows one", () => {
    renderTiles({
      ...card,
      name: "Delver of Secrets // Insectile Aberration",
      printedName: "Battle of Olympus // Aftermath",
      layout: "transform",
    });
    expect(screen.getByText("Battle of Olympus")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Battle of Olympus \/\/ Aftermath/ }),
    ).toBeInTheDocument();
  });

  it("announces an ordinary card by exactly the name on its caption", () => {
    renderTiles({ ...card, name: "Sol Ring", printedName: null });
    expect(screen.getByRole("button", { name: /Sol Ring/ })).toBeInTheDocument();
  });
});

/** The combo tooltip is pointer-fine only. */
function stubPointer(fine: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("pointer: fine") ? fine : false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

describe("GridView combo mark", () => {
  // The glyph is `ComboMark`, which the meta line hands `comboOtherPartners` straight through:
  // a card with more than one partner must read the same way here as on `rows-view.tsx`.
  it("counts the partners the tooltip is not naming, not just the one it is", async () => {
    stubPointer(true);
    renderTiles({
      ...card,
      comboPartner: { name: "Thrasios, Triton Hero" },
      comboOtherPartners: 2,
    });
    // Scoped to the tile's own button: `CollectionMarkKey` above it carries its own
    // `combo-glyph` sample (same `data-testid`), which an unscoped query would also find.
    fireEvent.pointerEnter(within(screen.getByRole("button")).getByTestId("combo-glyph"));
    await waitFor(() =>
      expect(
        screen.getByText(
          comboAwarenessCopy.markerTooltip.ownBothMore("Thrasios, Triton Hero", 2),
        ),
      ).toBeTruthy(),
    );
  });
});

// Collection surfaces, Call 3: past three glyphs (facts plus the combo lemniscate), the meta
// line draws the first two and then `+N` rather than a fourth.
describe("GridView mark overflow", () => {
  const comboPartner = { name: "Thrasios, Triton Hero" };

  it("draws every mark up to the budget of three, with no +N", () => {
    renderTiles({
      ...card,
      facts: ["gameChanger", "massLandDenial"],
      comboPartner,
    });
    expect(screen.queryByText(/^\+\d/)).toBeNull();
  });

  it("collapses a fourth mark to +N, keeping the first two", () => {
    renderTiles({
      ...card,
      facts: ["gameChanger", "massLandDenial", "extraTurns"],
      comboPartner,
    });
    // 3 facts + 1 combo = 4 marks: the first two facts draw, the rest collapse to +2.
    const more = screen.getByText("+2");
    expect(more).toBeInTheDocument();
    // STATES-collection-head.md: `--fg-faint`, never `--fact` — the count is subordinate to
    // the marks it stands in for, not a fourth fact in its own right.
    expect(more.style.color).toBe("var(--fg-faint)");
  });
});

describe("GridView count", () => {
  it("says nothing on a single copy", () => {
    renderTiles({ ...card, quantity: 1 });

    // `×1` was the tile's only figure when the badge sat alone on the art, so
    // stating it at least said the count was known. On the meta line it sits
    // beside a chip and a set code and is the one figure there that tells the
    // reader nothing — said loudest on the most ordinary card they own.
    expect(screen.queryByText("×1")).toBeNull();
  });

  it("states a count the reader could not have assumed", () => {
    renderTiles({ ...card, quantity: 3 });

    expect(screen.getByText("×3")).toBeInTheDocument();
  });
});

// The server HTML asks for the first screen's art and no more (PR 4's measurement on
// `?view=grid`: ~2.4MB of `normal` images landing before hydration held the page at ~20s).
// Read as SERVER markup on purpose: jsdom has no IntersectionObserver, so a client render
// grants every tile its art once hydrated and could not tell an eager tile from a waiting one.
describe("GridView art in the server HTML", () => {
  it("names art for the first GRID_EAGER_TILES tiles and withholds the rest", async () => {
    const { renderToString } = await import("react-dom/server");
    const { GRID_EAGER_TILES } = await import("./grid-view");
    const cards = Array.from({ length: GRID_EAGER_TILES + 3 }, (_, i) => ({
      ...card,
      oracleId: `o${i}`,
      name: `Card ${i}`,
      imageUri: `https://cards.scryfall.io/normal/front/a/b/art-${i}.jpg`,
    }));
    const html = renderToString(
      <GridView cards={cards} totalCards={cards.length} onShowMore={() => {}} onOpen={() => {}} />,
    );
    const asked = [...html.matchAll(/src="[^"]*art-(\d+)\.jpg"/g)].map((m) => Number(m[1]));
    expect(asked).toEqual(Array.from({ length: GRID_EAGER_TILES }, (_, i) => i));
    // Every tile still draws its art box, so nothing moves when the art arrives.
    expect(html.match(/<img/g)?.length).toBe(cards.length);
  });
});

// /collection's first visit draws both views and lets CSS pick one. The grid copy may be hidden,
// and a browser fetches a plain <img> under display:none but never a lazy one, so the eager tiles
// of THAT copy carry `loading="lazy"` and no other copy does. Read against the export, not a
// literal: the eager count is tuned in a browser slot.
describe("GridView when it may be hidden", () => {
  const many = Array.from({ length: GRID_EAGER_TILES + 4 }, (_, i) =>
    ({ ...card, oracleId: `o${i}`, name: `Card ${i}`, imageUri: `https://cards.scryfall.io/normal/front/${i}.jpg` }),
  );
  const loadings = (container: HTMLElement) =>
    [...container.querySelectorAll("img")].map((img) => img.getAttribute("loading"));

  it("marks exactly the eager tiles lazy", () => {
    const { container } = render(
      <GridView cards={many} totalCards={many.length} onShowMore={() => {}} onOpen={() => {}} mayBeHidden />,
    );
    const got = loadings(container);
    expect(got.slice(0, GRID_EAGER_TILES).every((l) => l === "lazy")).toBe(true);
    expect(got.slice(GRID_EAGER_TILES).every((l) => l === null)).toBe(true);
  });

  it("leaves every tile as it was without the prop", () => {
    const { container } = render(
      <GridView cards={many} totalCards={many.length} onShowMore={() => {}} onOpen={() => {}} />,
    );
    expect(loadings(container).every((l) => l === null)).toBe(true);
  });
});

// The price clause is the LAST thing the tile's name says while sorted by price: the name is the
// button's text in order, and the set and rarity sub-line comes after the name line.
describe("GridView price clause", () => {
  it("speaks the price after the set and rarity, and only while sorted by price", () => {
    const priced = { ...card, price: 2000 * 8 };
    const { rerender } = render(
      <GridView cards={[priced]} totalCards={1} onShowMore={() => {}} onOpen={() => {}} showPrice />,
    );
    const name = screen.getByRole("button", { name: /Smothering Tithe/ }).textContent ?? "";
    expect(name.endsWith("$20.00 at Mana Pool")).toBe(true);
    expect(name.indexOf("RVR")).toBeLessThan(name.indexOf("$20.00 at Mana Pool"));
    rerender(<GridView cards={[priced]} totalCards={1} onShowMore={() => {}} onOpen={() => {}} />);
    expect(screen.getByRole("button", { name: /Smothering Tithe/ }).textContent).not.toContain("Mana Pool");
  });
});

// Date added shares the price slot: a figure leads the sub-line, the clause is spoken last, and a card
// with no date draws nothing (days are read in UTC, so the draw is the same on any machine).
describe("GridView Date added figure", () => {
  const open = () => {};
  // The year is shown only for a date outside the current UTC year, so the clock is pinned.
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(Date.UTC(2026, 9, 15)); });
  afterEach(() => { vi.useRealTimers(); });
  it("draws an exact day and since for an inexact one, spoken after the set and rarity", () => {
    const exact = { ...card, added: Date.UTC(2026, 9, 12, 15) / 60_000 };
    const since = { ...card, oracleId: "since", name: "Since Card", printedName: "Since Card", since: Date.UTC(2026, 8, 2) / 86_400_000 };
    render(<GridView cards={[exact, since]} totalCards={2} onShowMore={() => {}} onOpen={open} showAdded />);
    const exactName = screen.getByRole("button", { name: /Smothering Tithe/ }).textContent ?? "";
    expect(exactName.endsWith("added Oct 12")).toBe(true);
    expect(exactName.indexOf("RVR")).toBeLessThan(exactName.indexOf("added Oct 12"));
    expect(screen.getByRole("button", { name: /Since Card/ }).textContent).toMatch(/in your collection since Sep 2$/);
    // The drawn figures are their own aria-hidden spans, so the test fails if `DateFigure` is not rendered.
    const drawn = [...document.querySelectorAll("span[aria-hidden]")].map((e) => e.textContent);
    expect(drawn).toContain("Oct 12");
    expect(drawn).toContain("since Sep 2");
  });
  it("is silent for a card with no date and off the sort", () => {
    const { rerender } = render(<GridView cards={[card]} totalCards={1} onShowMore={() => {}} onOpen={open} showAdded />);
    expect(screen.getByRole("button", { name: /Smothering Tithe/ }).textContent).not.toMatch(/added|since/);
    rerender(<GridView cards={[{ ...card, added: 1 }]} totalCards={1} onShowMore={() => {}} onOpen={open} />);
    expect(screen.getByRole("button", { name: /Smothering Tithe/ }).textContent).not.toMatch(/added/);
  });
});

// The same facts on every sort (collection same-info handoff): given `setIcons`, neither sort prop changes a tile.
describe("GridView with set symbols", () => {
  const icons = { RVR: "https://icons.example/rvr.svg" };
  const tile = (c: BrowseListCard, sort: { showPrice?: boolean; showAdded?: boolean } = {}) =>
    render(<GridView cards={[c]} totalCards={1} onOpen={() => {}} setIcons={icons} {...sort} />);
  const drawn = () => screen.getByRole("button", { name: /Smothering Tithe/ });

  it("draws the same tile whatever the sort: the code, the rarity spoken once, and the price last", () => {
    const c = { ...card, price: 2000 * 8, added: 1 };
    const looks = [{}, { showPrice: true }, { showAdded: true }].map((sort) => {
      const { unmount } = tile(c, sort);
      const html = drawn().outerHTML;
      unmount();
      return html;
    });
    expect(new Set(looks).size).toBe(1);
    tile(c);
    const name = drawn().textContent ?? "";
    expect(name.endsWith(collectionPriceCopy.aria.priced("$20.00", "Mana Pool"))).toBe(true);
    expect(name.match(/rare/g)).toHaveLength(1);
    expect(screen.getByTestId("set-symbol").querySelector("[role=img]")).toBeTruthy();
  });

  it("keeps the symbol's space when its set has none on file, and draws a token's with no price or rarity", () => {
    const { unmount } = tile({ ...card, primarySetCode: "XYZ" });
    expect(screen.getByTestId("set-symbol")).toBeEmptyDOMElement();
    unmount();
    tile({ ...card, kind: "token", price: 2000 * 8 });
    expect(drawn().textContent).not.toMatch(/\$|rare/);
    expect(screen.getByTestId("set-symbol").querySelector("[role=img]")).toBeNull();
  });

  it("colors and speaks the drawn printing's rarity over the card's", () => {
    tile({ ...card, printedRarity: "special" });
    expect(drawn().textContent).toMatch(/special/);
    expect(drawn().textContent).not.toMatch(/rare/);
    expect(screen.getByTestId("set-symbol").querySelector("[role=img]")?.getAttribute("aria-label")).toBe("special");
  });

  it("folds the marks one sooner beside an availability chip, and as before without one", () => {
    const facts: BrowseListCard["facts"] = ["gameChanger", "extraTurns", "massLandDenial"];
    const { unmount } = tile({ ...card, facts, availability: avail(1, 0) });
    expect(screen.queryByText("+2")).toBeNull();
    unmount();
    tile({ ...card, facts, availability: avail(1, 1, 0, ["Atraxa"]) });
    expect(screen.getByText("+2")).toBeTruthy();
  });

  it("leaves the marks off the phone only where the glint, the ban mark and the chip already fill the line", () => {
    const c: BrowseListCard = { ...card, facts: ["gameChanger"], imageUri: "https://cards.example/t.jpg", foilCopies: 1, availability: avail(1, 1, 0, ["Atraxa"]) };
    const { unmount } = tile({ ...c, notLegal: true });
    expect(screen.getByTestId("tile-marks").className).toContain("max-md:hidden");
    unmount();
    tile(c);
    expect(screen.getByTestId("tile-marks").className).not.toContain("max-md:hidden");
  });
});

// The foil film (foil handoff R1) rides the ring span over the art, read off the drawn printing.
describe("GridView foil film", () => {
  const film = () => document.querySelector("[data-foil]");
  it("marks the ring span with the drawn printing's finish, over its art", () => {
    renderTiles({ ...card, imageUri: "https://cards.example/t.jpg", foil: "etched" });
    expect(film()?.getAttribute("data-foil")).toBe("etched");
    expect(film()?.getAttribute("aria-hidden")).toBe("true");
  });
  it("draws no film for a plain card, nor over the plate of a card with no art", () => {
    const { unmount } = renderTiles({ ...card, imageUri: "https://cards.example/t.jpg" });
    expect(film()).toBeNull();
    unmount();
    renderTiles({ ...card, imageUri: null, foil: "foil" });
    expect(film()).toBeNull();
  });
});

// The foil glint (foil mark addendum M1): first on the meta line, by the film's own rule, spoken after the name.
describe("GridView foil glint", () => {
  beforeEach(cleanup);
  afterEach(cleanup);
  // The key above the grid draws a sample glint too: a tile's own are inside its button.
  const glints = () => document.querySelectorAll("button [data-testid='foil-mark']");
  it("draws one glint for foil and for etched alike, over art, and says the finish after the name", () => {
    const { unmount } = renderTiles({ ...card, imageUri: "https://cards.example/t.jpg", foil: "etched" });
    expect(glints()).toHaveLength(1);
    expect(screen.getAllByRole("button")[0].textContent).toContain(`${card.name}, etched foil`);
    unmount();
    renderTiles({ ...card, imageUri: "https://cards.example/t.jpg", foil: "foil" });
    expect(glints()).toHaveLength(1);
    expect(screen.getAllByRole("button")[0].textContent).toContain(`${card.name}, foil`);
  });
  it("is the first thing on the meta line, before the in-use chip", () => {
    renderTiles({ ...card, imageUri: "https://cards.example/t.jpg", foil: "foil", availability: avail(2, 0, 1) });
    const meta = glints()[0].parentElement!.parentElement!;
    expect(meta.firstElementChild!.contains(glints()[0])).toBe(true);
  });
  const comboPartner = { name: "Thrasios, Triton Hero" };
  it("gives up one mark's room: three marks beside a glint collapse to one and +2", () => {
    renderTiles({
      ...card,
      imageUri: "https://cards.example/t.jpg",
      foil: "foil",
      facts: ["gameChanger", "massLandDenial"],
      comboPartner,
    });
    expect(screen.getByText("+2")).toBeInTheDocument();
    // The same three marks on a plain tile still draw whole (the cap is three).
    cleanup();
    renderTiles({ ...card, imageUri: "https://cards.example/t.jpg", facts: ["gameChanger", "massLandDenial"], comboPartner });
    expect(screen.queryByText(/^\+\d/)).toBeNull();
  });
  it("marks a part-foil card with the count, first on the meta line, and says the part after the name", () => {
    renderTiles({ ...card, quantity: 3, imageUri: "https://cards.example/t.jpg", foilCopies: 2, foilEtched: 2 });
    expect(glints()).toHaveLength(1);
    expect(document.querySelector("button [data-testid='foil-tally']")!.textContent).toBe("2");
    expect(screen.getAllByRole("button")[0].textContent).toContain(`${card.name}, 2 of 3 etched foil`);
  });
  it("draws nothing for a plain card or a card with no art", () => {
    const { unmount } = renderTiles({ ...card, imageUri: "https://cards.example/t.jpg" });
    expect(glints()).toHaveLength(0);
    unmount();
    renderTiles({ ...card, imageUri: null, foil: "foil" });
    expect(glints()).toHaveLength(0);
  });
});

// The modal hands focus back to the control the card was opened from. A tile that reports only the card leaves it nothing
// to hand back to once the modal's own Close button, which the dialog captured, is gone: focus fell to <body> on Escape.
describe("GridView open", () => {
  it("reports the tile that was pressed along with the card", () => {
    const onOpen = vi.fn();
    render(<GridView cards={[card]} totalCards={1} onShowMore={() => {}} onOpen={onOpen} />);
    const tile = screen.getAllByRole("button")[0];
    fireEvent.click(tile);
    expect(onOpen).toHaveBeenCalledWith("o1", tile);
  });
});

describe("GridView Show more", () => {
  it("offers the rest only where a handler is given: a fixed window (the landing demo) draws no Show more", () => {
    const { rerender } = render(<GridView cards={[card]} totalCards={5} onShowMore={() => {}} onOpen={() => {}} />);
    expect(screen.getByRole("button", { name: /Show more/ })).toBeInTheDocument();
    rerender(<GridView cards={[card]} totalCards={5} onOpen={() => {}} />);
    expect(screen.queryByRole("button", { name: /Show more/ })).toBeNull();
  });
});
