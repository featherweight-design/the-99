import { describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const open = vi.hoisted(() => vi.fn());
vi.mock("../cards/card-detail-provider", async () => (await import("../../test/card-detail-mock")).withSplitHooks({ useCardDetailIfAny: () => ({ open }) }));

const actions = vi.hoisted(() => ({ answerSpareAction: vi.fn(), answerOfferAction: vi.fn() }));
vi.mock("../../app/friends/spare-actions", () => actions);
const share = vi.hoisted(() => vi.fn());
vi.mock("../../app/friends/actions", () => ({ shareSparesWithFriendAction: share }));

import { FeedItemRow } from "./feed-item";
import type { FeedView } from "../../lib/feed/home";
import { named } from "../../lib/person-name/mint";
import { refreshCopy } from "../../lib/copy/refresh";
import { spareCopy } from "../../lib/copy/social";
import { feedCopy } from "../../lib/copy/feed";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { plain } from "../../lib/person-name/testing";

const NOW = "2026-10-22T12:00:00.000Z";
const view = (o: Partial<FeedView>): FeedView => ({
  key: "k", kind: "new-set", at: "2026-10-22T07:00:00Z", unseen: true, card: { oracleId: "c", name: "Sai, Master Thopterist", image: "sai.jpg", art: null, colorIdentity: ["U"] },
  friend: null, href: null, opens: null, outbound: null, name: null, setSize: null, owned: null, drop: null, combo: null, answer: null, askable: false, ...o,
});
const list = (node: React.ReactNode) => render(<ul>{node}</ul>);

describe("a release's row (Set release R9)", () => {
  it("names the set, counts the fitting and Commander decks, and opens the release page", () => {
    const release = { code: "nau", name: "Nauctis", decks: 4, cards: [], fitDecks: 3 };
    list(<FeedItemRow item={view({ kind: "release", key: "release:nau", name: "Nauctis", href: "/release/nau", release })} now={NOW} />);
    expect(screen.getByText("Nauctis is out")).toBeInTheDocument();
    expect(screen.getByText("New cards in the colors of three of your decks, four Commander decks, and the story.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: `${feedCopy.home.press.release} ›` })).toHaveAttribute("href", "/release/nau");
  });
});

describe("a precon's price alert", () => {
  const precon = { name: "Seal the Deal Premium Edition", alertCents: 9500, toCents: 9400, fromCents: 10700, quantity: 2, url: "https://manapool.com/sealed/x", file: null };
  const row = (over: Partial<typeof precon> | { fromCents: null; quantity: null } = {}, store?: "tcgplayer") => list(<FeedItemRow item={view({ kind: "price-drop", card: null, outbound: precon.url, precon: { ...precon, ...over }, ...(store ? { store } : {}) })} now={NOW} />);
  it("says the drop, the alert and how few are left, with no commander shown yet", () => {
    const { container } = row();
    expect(screen.getByText(feedCopy.home.title.priceDrop(precon.name))).toBeInTheDocument();
    expect(container.textContent).toContain("$107.00");
    expect(container.textContent).toContain("$94.00");
    expect(container.textContent).toContain(feedCopy.home.line.preconAlert("$95", 2));
    expect(container.querySelector("a[data-feed-picture]")).toHaveAttribute("href", precon.url);
  });
  it("draws no arrow without a dearer price before, nor a count the store does not give", () => {
    const { container } = row({ fromCents: null, quantity: null }, "tcgplayer");
    expect(container.querySelector("[data-feed-drop]")?.textContent).toBe("$94.00");
    expect(container.textContent).toContain(feedCopy.home.line.preconAlert("$95", null));
    expect(container.textContent).toContain("TCGplayer");
  });
});

describe("FeedItemRow", () => {
  it("draws the kicker, the age, the title and the line, with the accent diamond while unseen", () => {
    const { container } = list(<FeedItemRow item={view({ name: "Secrets of Strixhaven", setSize: 288, href: "/collection/sets/sos" })} now={NOW} />);
    expect(screen.getByText(feedCopy.home.kicker["new-set"])).toBeInTheDocument();
    // The age once, after the kind on the kicker line at both widths (small items R1b: `New set · 5h ago`).
    const age = screen.getByText("5h ago");
    expect(age.previousElementSibling?.textContent).toBe(feedCopy.home.kicker["new-set"]);
    expect(age.className).toContain("before:content-['·']");
    expect(age.className).not.toMatch(/(^|\s)(md:)?hidden(\s|$)/);
    expect(screen.getByText("Secrets of Strixhaven is out")).toBeInTheDocument();
    expect(screen.getByText("288 cards.")).toBeInTheDocument();
    expect(container.querySelector("[data-feed-unseen]")).not.toBeNull();
    expect(screen.getByRole("link", { name: "See the set ›" })).toHaveAttribute("href", "/collection/sets/sos");
    // The card at card shape, never the art crop.
    expect(container.querySelector('[data-commander-thumb="feed"]')).not.toBeNull();
  });

  it("ends the action line with the ✕, after the press: under the text on a phone, the third column from desktop", () => {
    const { container } = list(<FeedItemRow item={view({ href: "/x" })} now={NOW} onDismiss={() => {}} />);
    const line = container.querySelector("[data-feed-actions]")!;
    expect(line.className).toMatch(/(^|\s)col-start-2(\s|$)/);
    expect(line.className).toMatch(/md:col-start-3/);
    expect(line.className).toMatch(/flex-nowrap/);
    expect([...line.children].map((c) => c.textContent)).toEqual(["See the set ›", "✕"]);
    expect(line.lastElementChild!.className).toMatch(/(^|\s)ml-auto(\s|$)/);
  });

  it("keeps the action line for the ✕ alone on a row with no press, and draws none with neither", () => {
    const item = view({ kind: "spare-request", friend: { publicId: "p", displayName: named("Peter") } });
    const { container, unmount } = list(<FeedItemRow item={item} now={NOW} onDismiss={() => {}} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect([...container.querySelector("[data-feed-actions]")!.children].map((c) => c.textContent)).toEqual(["✕"]);
    unmount();
    const bare = list(<FeedItemRow item={item} now={NOW} />);
    expect(bare.container.querySelector("[data-feed-actions]")).toBeNull();
  });

  it("drops the diamond and steps the kicker down once seen", () => {
    const { container } = list(<FeedItemRow item={view({ unseen: false, href: "/x" })} now={NOW} />);
    expect(container.querySelector("[data-feed-unseen]")).toBeNull();
    expect(screen.getByText(feedCopy.home.kicker["new-set"]).className).toContain("--fg-locked");
  });

  it("draws a combo with the shipped two-card-combo mark, not a card, and opens the first piece's detail", () => {
    const { container } = list(
      <FeedItemRow item={view({ kind: "combo", opens: "a", combo: { pieces: ["Thassa’s Oracle", "Demonic Consultation"], added: "Demonic Consultation", variantId: "1-2" } })} now={NOW} />,
    );
    expect(container.querySelector("[data-feed-combo] [data-testid=combo-glyph]")).not.toBeNull();
    expect(container.querySelector("[data-commander-thumb]")).toBeNull();
    expect(screen.getByText("Thassa’s Oracle + Demonic Consultation")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See the combo ›" }));
    expect(open).toHaveBeenCalledWith("a", undefined, undefined, expect.objectContaining({ art: null, combo: true, comboVariantId: "1-2" }));
    // The shown card is not the one opened (the write added the second piece): no art hint for a card never opened.
  });

  it("gives a combo a second press to the combos view, a sibling of the stretched press and tagging its pair", () => {
    const { container } = list(
      <FeedItemRow item={view({ kind: "combo", opens: "a", combo: { pieces: ["Thassa’s Oracle", "Demonic Consultation"], added: "Demonic Consultation", variantId: "1-2" } })} now={NOW} />,
    );
    const link = screen.getByRole("link", { name: `${feedCopy.home.press.combosView} ›` });
    expect(link.getAttribute("href")).toBe("/collection?combos=both&new=1-2");
    expect(link.closest("button")).toBeNull();
    expect(container.querySelectorAll("[data-feed-combos-view]")).toHaveLength(1);
  });

  it("links a combo with no variant to the combos view untagged, and no other kind draws the link", () => {
    list(
      <FeedItemRow item={view({ kind: "combo", opens: "a", combo: { pieces: ["Thassa’s Oracle", "Demonic Consultation"], added: "Demonic Consultation", variantId: null } })} now={NOW} />,
    );
    expect(screen.getByRole("link", { name: `${feedCopy.home.press.combosView} ›` }).getAttribute("href")).toBe("/collection?combos=both");
    cleanup();
    const other = list(<FeedItemRow item={view({ href: "/x" })} now={NOW} />);
    expect(other.container.querySelector("[data-feed-combos-view]")).toBeNull();
  });

  it("on a new set some decks fit, leads with Cards for your decks to the filtered set, See the set beside it", () => {
    const fan = ["a", "b", "c"].map((id) => ({ oracleId: id, name: id, image: `${id}.jpg`, art: null, colorIdentity: ["W"] }));
    const { container } = list(
      <FeedItemRow item={view({ name: "Avatar", setSize: 286, href: "/collection/sets/tla", fits: { cards: fan, decks: ["Ashen Banner Parade", "Giada's Choir"] } })} now={NOW} />,
    );
    expect(screen.getByText(feedCopy.home.line.newSetFits(286, 3, ["Ashen Banner Parade", "Giada's Choir"]))).toBeInTheDocument();
    expect(screen.getByText("286 cards, 3 for 2 of your decks.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: `${feedCopy.home.press.newSetFits} ›` })).toHaveAttribute("href", "/collection/sets/tla?for=decks");
    expect(screen.getByRole("link", { name: `${feedCopy.home.press.newSet} ›` })).toHaveAttribute("href", "/collection/sets/tla");
    // The fan: the first card is the row's own picture, the next two fanned behind it.
    expect(container.querySelectorAll("[data-feed-rolled-card]")).toHaveLength(2);
    // The picture goes where the main press goes.
    expect(container.querySelector("[data-feed-picture]")).toHaveAttribute("href", "/collection/sets/tla?for=decks");
  });

  it("counts fits alone when the set's size is not known", () => {
    expect(feedCopy.home.line.newSetFits(null, 4, ["Ashen Banner Parade"])).toBe("4 cards for Ashen Banner Parade.");
  });

  it("names the one deck a new set's cards suit", () => {
    const one = [{ oracleId: "a", name: "a", image: null, art: null, colorIdentity: null }];
    list(<FeedItemRow item={view({ name: "Avatar", setSize: 286, href: "/collection/sets/tla", fits: { cards: one, decks: ["Ashen Banner Parade"] } })} now={NOW} />);
    expect(screen.getByText("286 cards, 1 for Ashen Banner Parade.")).toBeInTheDocument();
  });

  it("puts the friend's face on a trade match's card and links to their spares", () => {
    const { container } = list(
      <FeedItemRow
        item={view({ kind: "trade-match", card: { oracleId: "g", name: "Fixture Card", image: "g.jpg", art: null, colorIdentity: ["G"] }, friend: { publicId: "p1", displayName: named("Colin") }, href: "/friends/p1" })}
        now={NOW}
        face={{ artCropUri: "colin.jpg" }}
      />,
    );
    expect(screen.getByText("Colin has a spare Fixture Card")).toHaveClass("ph-no-capture");
    expect(container.querySelector("[data-feed-face] [data-face=art]")).not.toBeNull();
    const press = screen.getByRole("link", { name: "See Colin’s spares ›" });
    expect(press).toHaveAttribute("href", "/friends/p1");
    expect(press.querySelector(".ph-no-capture")?.textContent).toBe("See Colin’s spares ›");
  });

  it("draws a friend's rolled day of matches (Cart on your wishlist Q1): the count, two names and more, three cards fanned", () => {
    const card = (oracleId: string, name: string) => ({ oracleId, name, image: `${oracleId}.jpg`, art: null, colorIdentity: null });
    const cards = [card("c1", "Sai"), card("c2", "Ghalta"), card("c3", "Miku"), card("c4", "Zada")];
    const { container } = list(
      <FeedItemRow
        item={view({ kind: "trade-match", key: "m1", card: cards[0], friend: { publicId: "p1", displayName: named("Colin") }, href: "/friends/p1/spares", rollup: { keys: ["m1", "m2", "m3", "m4"], cards } })}
        now={NOW}
        face={{ artCropUri: "colin.jpg" }}
      />,
    );
    expect(screen.getByText("Colin has spares of 4 cards you want")).toHaveClass("ph-no-capture");
    expect(screen.getByText("Sai, Ghalta, and 2 more. On your wishlist.")).toBeInTheDocument();
    // Two behind the first, the nearer drawn last (on top); the fourth is in the count, not the picture.
    expect([...container.querySelectorAll("[data-feed-rolled-card]")].map((i) => i.getAttribute("src"))).toEqual(["c3.jpg", "c2.jpg"]);
    expect(container.querySelector("[data-feed-face] [data-face=art]")).not.toBeNull();
    const press = screen.getByRole("link", { name: "See Colin’s spares ›" });
    expect(press).toHaveAttribute("href", "/friends/p1/spares");
    expect(screen.queryByRole("link", { name: "Ask Colin ›" })).toBeNull();
  });

  it("names both cards of a rolled pair, and fans the one behind", () => {
    const card = (oracleId: string, name: string) => ({ oracleId, name, image: `${oracleId}.jpg`, art: null, colorIdentity: null });
    const cards = [card("c1", "Miku"), card("c2", "Captain America")];
    const { container } = list(
      <FeedItemRow item={view({ kind: "trade-match", card: cards[0], friend: { publicId: "p2", displayName: named("Peter") }, href: "/friends/p2/spares", rollup: { keys: ["a", "b"], cards } })} now={NOW} />,
    );
    expect(screen.getByText("Peter has spares of 2 cards you want")).toBeInTheDocument();
    expect(screen.getByText("Miku and Captain America. On your wishlist.")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-feed-rolled-card]")).toHaveLength(1);
  });

  it("passes over a fanned card with no image, drawing the next one that has one", () => {
    const card = (oracleId: string, name: string, image: string | null) => ({ oracleId, name, image, art: null, colorIdentity: null });
    const cards = [card("c1", "Sai", "c1.jpg"), card("c2", "Ghalta", null), card("c3", "Miku", "c3.jpg")];
    const { container } = list(
      <FeedItemRow item={view({ kind: "trade-match", card: cards[0], friend: { publicId: "p1", displayName: named("Colin") }, href: "/friends/p1/spares", rollup: { keys: ["a", "b", "c"], cards } })} now={NOW} />,
    );
    expect([...container.querySelectorAll("[data-feed-rolled-card]")].map((i) => i.getAttribute("src"))).toEqual(["c3.jpg"]);
  });

  it("names a trade match's press Ask {friend} when it opens the card's sheet with Ask", () => {
    list(<FeedItemRow item={view({ kind: "trade-match", friend: { publicId: "p1", displayName: named("Colin") }, href: "/friends/p1/spares?spare=g", askable: true })} now={NOW} />);
    const ask = screen.getByRole("link", { name: "Ask Colin ›" });
    expect(ask).toHaveAttribute("href", "/friends/p1/spares?spare=g");
    expect(ask.querySelector(".ph-no-capture")?.textContent).toBe("Ask Colin ›");
    expect(screen.queryByRole("link", { name: "See Colin’s spares ›" })).toBeNull();
  });

  it("writes a price drop as the struck old price and the new one", () => {
    const { container } = list(<FeedItemRow item={view({ kind: "price-drop", opens: "c", drop: { fromCents: 640, toCents: 310, printing: null } })} now={NOW} />);
    expect(container.querySelector("s")?.textContent).toBe("$6.40");
    expect(container.querySelector("[data-feed-drop]")?.textContent).toBe("↓ $3.10");
  });

  it("answers a waiting ask in its own row: Yes, No and the days left, the ✕ in the corner, a receipt in place after Yes (Q18 A)", async () => {
    actions.answerSpareAction.mockResolvedValue({ ok: true });
    const item = view({ kind: "spare-request", friend: { publicId: "p2", displayName: named("Peter") }, ask: { id: "req-9", spare: 1, copies: 1, deckName: null, daysLeft: 6 } });
    const { container } = list(<FeedItemRow item={item} now={NOW} onDismiss={() => {}} />);
    expect(screen.queryByText(feedCopy.home.line.spareRequest)).toBeNull();
    expect(screen.getByTestId("spare-days").textContent).toContain("6");
    expect(container.querySelector("[data-row-x]")?.className).toContain("top-[4px]");
    // The ✕ draws over the corner, so the text column reserves its width on a phone.
    expect(container.querySelector("[data-feed-text]")?.className).toContain("pr-[34px]");
    fireEvent.click(screen.getByTestId("spare-yes"));
    await screen.findByText(/You’re giving/);
    expect(actions.answerSpareAction).toHaveBeenCalledWith("req-9", "yes");
    expect(screen.queryByTestId("spare-yes")).toBeNull();
    // The receipt is the row's last word: its ✕ leaves with the Yes and No.
    expect(container.querySelector("[data-row-x]")).toBeNull();
    expect(container.querySelector("[data-feed-text]")?.className).not.toContain("pr-[34px]");
  });

  it("gives a spare request (the later round) its accent kicker and no press", () => {
    list(<FeedItemRow item={view({ kind: "spare-request", friend: { publicId: "p2", displayName: named("Peter") } })} now={NOW} />);
    expect(screen.getByText(feedCopy.home.kicker["spare-request"]).className).toContain("--accent-text");
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws an answer to the reader's own ask as Your request: who spares it, the buy line, a press to /friends off Home, no accent", () => {
    const colin = { publicId: "p3", displayName: named("Colin") };
    list(<FeedItemRow item={view({ kind: "spare-request", friend: colin, answer: "yes", href: "/friends", answerDetail: { others: [], standalone: false } })} now={NOW} />);
    expect(screen.getByText(feedCopy.home.answerKicker).className).not.toContain("--accent-text");
    expect(screen.getByText("Colin can spare Sai, Master Thopterist")).toHaveClass("ph-no-capture");
    expect(screen.getByText(spareCopy.request.mine.acceptedDetail)).toBeTruthy();
    // Outside What's new (no answer sheet to open) the press still goes to /friends, as it shipped.
    expect(screen.getByRole("link", { name: `${feedCopy.home.answerKicker} ›` }).getAttribute("href")).toBe("/friends");
  });

  it("a Yes to a standalone ask says nothing of Shopping's buy press", () => {
    const colin = { publicId: "p3", displayName: named("Colin") };
    list(<FeedItemRow item={view({ kind: "spare-request", friend: colin, answer: "yes", href: "/friends", answerDetail: { others: [], standalone: true } })} now={NOW} />);
    expect(screen.getByText(spareCopy.request.mine.acceptedDetailNoBuy)).toBeTruthy();
    expect(screen.queryByText(/press buy on it in Shopping/)).toBeNull();
  });

  it("a No names who else has a spare, or nobody", () => {
    const chris = { publicId: "p4", displayName: named("Chris") };
    const { unmount } = list(<FeedItemRow item={view({ kind: "spare-request", friend: chris, answer: "no", href: "/friends", answerDetail: { others: [named("Max"), named("Ann")], standalone: false } })} now={NOW} />);
    expect(screen.getByText("Chris is keeping Sai, Master Thopterist")).toHaveClass("ph-no-capture");
    expect(screen.getByText("Max and 1 more have a spare too.")).toBeTruthy();
    unmount();
    list(<FeedItemRow item={view({ kind: "spare-request", friend: chris, answer: "no", href: "/friends", answerDetail: { others: [], standalone: false } })} now={NOW} />);
    expect(screen.getByText(spareCopy.request.mine.nobodyElse)).toBeTruthy();
  });

  it("lifts the picture above the stretched press so it can be hovered", () => {
    const { container } = list(<FeedItemRow item={view({ kind: "price-drop", outbound: "https://manapool.com/cards?q=Sai", drop: { fromCents: 500, toCents: 300, printing: null } })} now={NOW} />);
    expect(container.querySelector<HTMLElement>("[data-feed-picture]")!.className).toContain("z-[1]");
  });

  // Hugh, 2026-10-27: a price drop opens the card on Mana Pool in a new tab, drawn as card details' link out is, under its own
  // label (Hugh's follow-up the same day: "Buy at Mana Pool").
  it("opens a price drop's card on Mana Pool in a new tab, never its detail", () => {
    open.mockClear();
    const url = "https://manapool.com/cards?q=Sai";
    const { container } = list(<FeedItemRow item={view({ kind: "price-drop", outbound: url, drop: { fromCents: 500, toCents: 300, printing: null } })} now={NOW} />);
    const press = screen.getByRole("link", { name: /^Buy at Mana Pool\s*\(opens in a new tab\)$/ });
    expect(press.getAttribute("href")).toBe(url);
    expect(press.getAttribute("target")).toBe("_blank");
    expect(press.getAttribute("rel")).toBe("noopener");
    expect(press.textContent).not.toContain("›");
    // The link-out icon, bound to the label's last word in one no-wrap run, never a flex item of its own.
    expect(press.textContent).toBe("Buy at Mana Pool (opens in a new tab)");
    const icon = press.querySelector("svg[data-link-out]")!;
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(icon.parentElement!.textContent).toBe("Pool");
    expect(icon.parentElement!.className).toContain("whitespace-nowrap");
    const picture = container.querySelector("[data-feed-picture]")!;
    expect(picture.getAttribute("href")).toBe(url);
    expect(picture.getAttribute("target")).toBe("_blank");
    fireEvent.click(press);
    expect(open).not.toHaveBeenCalled();
  });

  it("draws no press for a price drop whose card the catalog no longer holds", () => {
    const { container } = list(<FeedItemRow item={view({ kind: "price-drop", card: null, outbound: null, drop: { fromCents: 500, toCents: 300, printing: null } })} now={NOW} />);
    expect(document.querySelector("[data-feed-press]")).toBeNull();
    // No press and no ✕, so the action line is not drawn either (no empty, spaced wrapper under the line on a phone).
    expect(container.querySelector("[data-feed-actions]")).toBeNull();
  });

  it("makes a linked row's picture a real link to the same place, out of the tab order", () => {
    const { container } = list(<FeedItemRow item={view({ href: "/collection/sets/sos", name: "Secrets of Strixhaven", setSize: 288 })} now={NOW} />);
    const picture = container.querySelector("[data-feed-picture]")!;
    expect(picture.tagName).toBe("A");
    expect(picture.getAttribute("href")).toBe("/collection/sets/sos");
    expect(picture.getAttribute("tabindex")).toBe("-1");
    expect(picture.getAttribute("aria-hidden")).toBe("true");
  });

  it("draws a fixed press label on one line, as the announcements boards do", () => {
    list(<FeedItemRow item={view({ href: "/collection/sets/sos", name: "Secrets of Strixhaven", setSize: 288 })} now={NOW} />);
    const press = screen.getByRole("link", { name: /See the set/ });
    expect(press.className.split(/\s+/)).toContain("whitespace-nowrap");
    expect(press.className).not.toContain("[overflow-wrap:anywhere]");
  });

  it("lets a long friend name wrap inside the press instead of overflowing the row", () => {
    list(<FeedItemRow item={view({ kind: "trade-match", friend: { publicId: "p1", displayName: named("W".repeat(30)) }, href: "/friends/p1" })} now={NOW} />);
    const press = screen.getByRole("link", { name: /spares/ });
    expect(press.className).toContain("[overflow-wrap:anywhere]");
    expect(press.className).toContain("min-w-0");
    expect(press.className).not.toContain("whitespace-nowrap");
  });

  it("opens a combo item for its combo, and no other kind", () => {
    open.mockClear();
    list(<FeedItemRow item={view({ kind: "combo", opens: "a", combo: { pieces: ["Thassa’s Oracle", "Demonic Consultation"], added: "Demonic Consultation", variantId: "1-2" } })} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: /See the combo/ }));
    expect(open).toHaveBeenLastCalledWith("a", undefined, undefined, expect.objectContaining({ combo: true }));
    expect(open).toHaveBeenLastCalledWith("a", undefined, undefined, expect.objectContaining({ art: null }));
  });

  it("hands the sheet a combo row's open to run once it has gone, and a card row's press opens at once", () => {
    open.mockClear();
    const onComboOpen = vi.fn();
    list(<FeedItemRow item={view({ kind: "combo", opens: "a", combo: { pieces: ["Thassa’s Oracle", "Demonic Consultation"], added: "Demonic Consultation", variantId: "1-2" } })} now={NOW} onComboOpen={onComboOpen} />);
    fireEvent.click(screen.getByRole("button", { name: /See the combo/ }));
    expect(onComboOpen).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    onComboOpen.mock.calls[0][0]();
    expect(open).toHaveBeenCalledTimes(1);
    cleanup();
    const onOther = vi.fn();
    list(<FeedItemRow item={view({ opens: "a", name: "Secrets", setSize: 288 })} now={NOW} onComboOpen={onOther} />);
    fireEvent.click(screen.getAllByRole("button").find((b) => b.hasAttribute("data-feed-press"))!);
    expect(onOther).not.toHaveBeenCalled();
  });

  it("hands a combo row's open the callback that runs when the combo is closed, and a card row's open none", () => {
    open.mockClear();
    const onComboClosed = vi.fn();
    list(<FeedItemRow item={view({ kind: "combo", opens: "a", combo: { pieces: ["Thassa’s Oracle", "Demonic Consultation"], added: "Demonic Consultation", variantId: "1-2" } })} now={NOW} onComboClosed={onComboClosed} />);
    fireEvent.click(screen.getByRole("button", { name: /See the combo/ }));
    expect(open.mock.calls[0][3].onComboClosed).toBe(onComboClosed);
    cleanup();
    open.mockClear();
    list(<FeedItemRow item={view({ opens: "a", name: "Secrets", setSize: 288 })} now={NOW} onComboClosed={onComboClosed} />);
    fireEvent.click(screen.getAllByRole("button").find((b) => b.hasAttribute("data-feed-press"))!);
    expect(open.mock.calls[0][3].onComboClosed).toBeUndefined();
  });

  it("reads 'just now' for an item under an hour old", () => {
    list(<FeedItemRow item={view({ at: "2026-10-22T11:30:00Z", href: "/x" })} now={NOW} />);
    expect(screen.getAllByText(refreshCopy.home.elapsed.justNow)).toHaveLength(1);
    expect(screen.queryByText(/0h ago/)).toBeNull();
  });

  it("draws the card's identity gradient at card shape when it has no art, and the stripes only when its identity is unknown", () => {
    const { container, unmount } = list(<FeedItemRow item={view({ href: "/x", card: { oracleId: "c", name: "Sai", image: null, art: null, colorIdentity: ["R"] } })} now={NOW} />);
    const thumb = () => container.querySelector<HTMLElement>('[data-commander-thumb="feed"]')!;
    const identity = thumb().style.background;
    expect(identity).toContain("gradient");
    unmount();
    const { container: c2 } = list(<FeedItemRow item={view({ href: "/x", card: { oracleId: "c", name: "Sai", image: null, art: null, colorIdentity: null } })} now={NOW} />);
    expect(c2.querySelector<HTMLElement>('[data-commander-thumb="feed"]')!.style.background).not.toBe(identity);
  });
});

describe("a Wizards post's row (announcements boards Home-Rows and Row-States)", () => {
  const URL_OK = "https://magic.wizards.com/en/news/announcements/x";
  const post = (o: Partial<FeedView> = {}, p: Partial<NonNullable<FeedView["post"]>> = {}) =>
    view({
      kind: "secret-lair", card: null, outbound: URL_OK,
      post: { title: "Secret Lair x JAWS is live", summary: "Five full-art cards: the shark, the boat and the beach.", hero: "https://images.ctfassets.net/jaws.jpg", lists: null, ...p },
      ...o,
    });

  it("draws the kicker, the title, the summary clamped at two lines, and Read on Wizards out in a new tab", () => {
    const { container } = list(<FeedItemRow item={post()} now={NOW} />);
    expect(screen.getByText(feedCopy.home.kicker["secret-lair"])).toBeInTheDocument();
    const title = screen.getByText("Secret Lair x JAWS is live");
    // The title never clamps.
    expect(title.className).not.toContain("line-clamp");
    expect(screen.getByText("Five full-art cards: the shark, the boat and the beach.").className).toMatch(/(^|\s)line-clamp-2(\s|$)/);
    const press = container.querySelector("[data-feed-press]")!;
    expect(press).toHaveAttribute("href", URL_OK);
    expect(press).toHaveAttribute("target", "_blank");
    expect(press.textContent).toMatch(/^Read on Wizards/);
    expect(press.querySelector("svg[data-link-out]")).not.toBeNull();
    expect(press.querySelector(".sr-only")!.textContent).toMatch(/opens in a new tab/);
    // No card: not the card thumb, no card shadow.
    expect(container.querySelector('[data-commander-thumb="feed"]')).toBeNull();
  });

  it("clamps only a post's line, never another kind's", () => {
    list(<FeedItemRow item={view({ name: "Secrets", setSize: 288, href: "/x" })} now={NOW} />);
    expect(screen.getByText("288 cards.").className).not.toContain("line-clamp");
  });

  it("crops the hero into the 46x64 slot, radius 4, and swaps in the plate with the post glyph when it fails", () => {
    const { container } = list(<FeedItemRow item={post()} now={NOW} />);
    const picture = container.querySelector("[data-feed-picture]")!;
    expect(picture.className).toMatch(/h-\[64px\] w-\[46px\]/);
    expect(picture.className).toContain("rounded-[4px]");
    expect(picture.className).toContain("overflow-hidden");
    expect(picture).toHaveAttribute("href", URL_OK);
    const img = container.querySelector("[data-feed-hero]")!;
    expect(img.className).toContain("object-cover");
    expect(container.querySelector("[data-feed-post-plate]")).toBeNull();
    fireEvent.error(img);
    expect(container.querySelector("[data-feed-hero]")).toBeNull();
    const plate = container.querySelector("[data-feed-post-plate]")!;
    expect(plate.className).toContain("text-[color:var(--fact)]");
    expect(plate.querySelector("svg")).not.toBeNull();
  });

  it("draws the plate for a post with no hero, never a broken image", () => {
    const { container } = list(<FeedItemRow item={post({}, { hero: null })} now={NOW} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[data-feed-post-plate]")).not.toBeNull();
  });

  it("gives a decklists post its mono lists line, some then all, and Read the post", () => {
    const some = list(<FeedItemRow item={post({ kind: "commander-decklists" }, { lists: { n: 3, of: 5 } })} now={NOW} />);
    expect(some.container.querySelector("[data-feed-lists]")!.textContent).toBe("3 of 5 lists so far");
    expect(some.container.querySelector("[data-feed-lists]")!.className).toContain("font-mono");
    expect(some.container.querySelector("[data-feed-press]")!.textContent).toMatch(/^Read the post/);
    some.unmount();
    const all = list(<FeedItemRow item={post({ kind: "commander-decklists" }, { lists: { n: 5, of: 5 } })} now={NOW} />);
    expect(all.container.querySelector("[data-feed-lists]")!.textContent).toBe("All 5 lists");
    all.unmount();
    const one = list(<FeedItemRow item={post({ kind: "commander-decklists" }, { lists: { n: 1, of: 1 } })} now={NOW} />);
    expect(one.container.querySelector("[data-feed-lists]")!.textContent).toBe(feedCopy.home.line.listsAll(1));
    one.unmount();
    const none = list(<FeedItemRow item={post({ kind: "commander-decklists" }, { lists: { n: 0, of: 1 } })} now={NOW} />);
    expect(none.container.querySelector("[data-feed-lists]")!.textContent).toBe("0 of 1 list so far");
  });

  it("names Wizards news by its kicker and draws no lists line on it", () => {
    const { container } = list(<FeedItemRow item={post({ kind: "wizards-news" })} now={NOW} />);
    expect(screen.getByText(feedCopy.home.kicker["wizards-news"])).toBeInTheDocument();
    expect(container.querySelector("[data-feed-lists]")).toBeNull();
  });

  it("draws no press for a post whose address is not a magic.wizards.com page", () => {
    const { container } = list(<FeedItemRow item={post({ outbound: null })} now={NOW} />);
    expect(container.querySelector("[data-feed-press]")).toBeNull();
    expect(container.querySelector("a[data-feed-picture]")).toBeNull();
  });
});

describe("a decklists post's two presses (Announcements UI 6b, board Home-Rows `.fi .ac .two`)", () => {
  const item = (o: Partial<FeedView> = {}) => view({
    key: "post:d1", kind: "commander-decklists", card: null, href: "/decks/precons#announced-fdc", outbound: "/out/wizards/d1",
    post: { title: "Foundations Commander: the decklists", summary: "Every card.", hero: null, lists: { n: 3, of: 5 } }, ...o,
  });

  it("draws See the lists first, stretched over the row, then the quiet Read the post out to the post", () => {
    const { container } = list(<FeedItemRow item={item()} now={NOW} onDismiss={() => {}} />);
    const presses = container.querySelectorAll("[data-feed-press]");
    expect(presses).toHaveLength(2);
    const [lists, out] = [...presses];
    expect(lists.textContent).toBe("See the lists ›");
    expect(lists).toHaveAttribute("href", "/decks/precons#announced-fdc");
    expect(lists).not.toHaveAttribute("target");
    expect(lists.className).toContain("after:inset-0");
    expect(lists.className).toContain("text-[color:var(--accent-text)]");
    expect(lists.className).toContain("text-[13px]");
    expect(lists.className).toContain("min-h-[32px]");
    expect(lists.className).toContain("md:min-h-[28px]");
    expect(out.textContent).toMatch(/^Read the post/);
    expect(out).toHaveAttribute("href", "/out/wizards/d1");
    expect(out).toHaveAttribute("target", "_blank");
    expect(out.querySelector("svg[data-link-out]")).not.toBeNull();
    expect(out.className).toContain("text-[color:var(--fg-muted)]");
    expect(out.className).not.toContain("after:inset-0");
    // Above the stretched press, so a press on it goes out.
    expect(out.className).toContain("z-[1]");
    expect(out.className).toContain("md:min-h-[28px]");
    // The picture goes where the row goes: See the lists.
    expect(container.querySelector("[data-feed-picture]")).toHaveAttribute("href", "/decks/precons#announced-fdc");
    // The ✕ still ends the action line.
    expect(container.querySelector("[data-feed-actions]")!.lastElementChild).toBe(screen.getByRole("button", { name: /Hide/ }));
  });

  it("shares one line on a phone, 16px apart, and stacks right-aligned from md", () => {
    const { container } = list(<FeedItemRow item={item()} now={NOW} />);
    const two = container.querySelector("[data-feed-two]")!;
    expect(two.className).toContain("gap-x-[16px]");
    expect(two.className).toMatch(/md:flex-col .*md:items-end/);
  });

  it("draws See the lists alone, primary and stretched, when the post's address is off magic.wizards.com", () => {
    const { container } = list(<FeedItemRow item={item({ outbound: null })} now={NOW} />);
    expect(container.querySelector("[data-feed-two]")).toBeNull();
    const presses = container.querySelectorAll("[data-feed-press]");
    expect(presses).toHaveLength(1);
    expect(presses[0].textContent).toBe("See the lists ›");
    expect(presses[0]).toHaveAttribute("href", "/decks/precons#announced-fdc");
    expect(presses[0]).not.toHaveAttribute("target");
    expect(presses[0].className).toContain("after:inset-0");
    expect(presses[0].className).toContain("text-[color:var(--accent-text)]");
    expect(container.querySelector("[data-feed-picture]")).toHaveAttribute("href", "/decks/precons#announced-fdc");
    expect(container.textContent).not.toContain(feedCopy.home.press.readPost);
  });

  it("keeps the one Read the post on a decklists post with no list in, and on every other post", () => {
    const none = list(<FeedItemRow item={item({ href: null })} now={NOW} />);
    expect(none.container.querySelector("[data-feed-two]")).toBeNull();
    const press = none.container.querySelectorAll("[data-feed-press]");
    expect(press).toHaveLength(1);
    expect(press[0].textContent).toMatch(/^Read the post/);
    expect(press[0].className).toContain("after:inset-0");
    expect(press[0].className).toContain("text-[color:var(--accent-text)]");
    none.unmount();
    const lair = list(<FeedItemRow item={item({ kind: "secret-lair" })} now={NOW} />);
    expect(lair.container.querySelector("[data-feed-two]")).toBeNull();
    expect(lair.container.querySelectorAll("[data-feed-press]")).toHaveLength(1);
  });
});

describe("a Wizards post and its ✕", () => {
  it("draws its ✕ beside the press: feed_dismissals admits post: keys", () => {
    const item = view({ kind: "secret-lair", card: null, outbound: "https://magic.wizards.com/en/news/x", post: { title: "T", summary: null, hero: null, lists: null } });
    const { container } = list(<FeedItemRow item={item} now={NOW} onDismiss={() => {}} />);
    expect(screen.getByRole("button", { name: /Hide/ })).toBeInTheDocument();
    expect(container.querySelector("[data-feed-actions]")!.textContent).toMatch(/^Read on Wizards/);
  });
});

describe("FeedItemRow in the archive's form (small items 11, item 3)", () => {
  const post = view({ kind: "wizards-news", card: null, unseen: false, outbound: "/out/wizards/c1", post: { title: "T", summary: "S", hero: null, lists: null } });

  it("draws the date in the age's place, seen, with no diamond and no ✕", () => {
    const { container } = list(<FeedItemRow item={post} now={NOW} when="Oct 28" />);
    expect(container.querySelector("[data-feed-age]")!.textContent).toBe("Oct 28");
    expect(container.querySelector("[data-feed-unseen]")).toBeNull();
    expect(screen.queryByRole("button", { name: /Hide/ })).toBeNull();
    expect(container.querySelector("[data-feed-post-plate]")).not.toBeNull();
  });

  it("keeps the age without `when`", () => {
    const { container } = list(<FeedItemRow item={post} now={NOW} />);
    expect(container.querySelector("[data-feed-age]")!.textContent).toBe("5h ago");
  });

  describe("a Secret Lair drop whose sale is ahead", () => {
    const DROP_NOW = "2026-11-10T15:00:00.000Z";
    const sale = { date: "2026-11-16", at: "2026-11-16T17:00:00.000Z", preQueueAt: "2026-11-16T16:00:00.000Z", zone: "America/Los_Angeles" };
    const drop = (o: Partial<FeedView> = {}, s: typeof sale | null = sale) => view({
      kind: "secret-lair", card: null, name: null, setSize: null, at: "2026-11-09T12:00:00Z", outbound: "/out/wizards/c1",
      post: { title: "Secret Lair x Avatar", summary: "Four decks.", hero: null, lists: null, sale: s }, ...o,
    });
    it("says when, in the reader's zone, in place of the summary and the age", () => {
      const { container } = list(<FeedItemRow item={drop()} now={DROP_NOW} zone="America/New_York" />);
      expect(screen.getByText("in 6 days")).toBeInTheDocument();
      expect(screen.getByText("On sale Mon Nov 16, 12 p.m. your time")).toBeInTheDocument();
      expect(screen.getByText("Pre-queue opens at 11 a.m.")).toBeInTheDocument();
      expect(screen.getByText("9 a.m. PT on the US store")).toBeInTheDocument();
      expect(screen.queryByText("Four decks.")).toBeNull();
      expect(container.querySelector("[data-feed-line]")).toBeNull();
    });
    it("reads in the store's zone, labelled, with no known zone", () => {
      list(<FeedItemRow item={drop()} now={DROP_NOW} />);
      expect(screen.getByText("On sale Mon Nov 16, 9 a.m. PT")).toBeInTheDocument();
      expect(screen.getByText(feedCopy.home.drop.store)).toBeInTheDocument();
    });
    it("inks the kicker's age for the pre-queue and the sale", () => {
      const queue = list(<FeedItemRow item={drop()} now="2026-11-16T16:30:00.000Z" zone="America/New_York" />);
      expect(screen.getByText(feedCopy.home.drop.age.queueOpen).className).toContain("--accent-text");
      queue.unmount();
      list(<FeedItemRow item={drop()} now="2026-11-16T17:30:00.000Z" zone="America/New_York" />);
      expect(screen.getByText(feedCopy.home.drop.age.live).className).toContain("--success");
    });
    it("keeps the archive's date in the kicker and still says the sale", () => {
      list(<FeedItemRow item={drop()} now={DROP_NOW} zone="America/New_York" when="Nov 9" />);
      expect(screen.getByText("Nov 9")).toBeInTheDocument();
      expect(screen.getByText("On sale Mon Nov 16, 12 p.m. your time")).toBeInTheDocument();
    });
    it("goes back to the summary and the age once the sale has been under way an hour", () => {
      list(<FeedItemRow item={drop()} now="2026-11-16T18:01:00.000Z" zone="America/New_York" />);
      expect(screen.getByText("Four decks.")).toBeInTheDocument();
      expect(screen.queryByText(/On sale/)).toBeNull();
    });
    it("draws a post with no sale as it was", () => {
      list(<FeedItemRow item={drop({}, null)} now={DROP_NOW} />);
      expect(screen.getByText("Four decks.")).toBeInTheDocument();
    });
  });
});

// Share my spares with a friend (Social R3 addendum, PR C): the ask (N1), its receipt (N2) and the asker told (N6).
describe("FeedItemRow, a spares ask or share", () => {
  const fs = friendShareCopy.feed;
  const colin = { publicId: "p-colin", displayName: named("Colin") };
  const shareRow = (spareShare: NonNullable<FeedView["spareShare"]>, href = "/friends/p-colin#share-spares") =>
    view({ key: `spare-share:${spareShare.event}`, kind: "spare-share", card: null, friend: colin, href, spareShare });
  const onDismiss = vi.fn();

  it("draws the open ask with a card back, the Share my spares press and the corner ✕", () => {
    const r = list(<FeedItemRow item={shareRow({ event: "ask" })} now={NOW} onDismiss={onDismiss} />);
    expect(r.container.querySelector("[data-feed-card-back]")).not.toBeNull();
    expect(r.container.querySelector('[data-commander-thumb="feed"]')).toBeNull();
    expect(screen.getByText(plain(fs.title(colin.displayName)))).toBeInTheDocument();
    const press = screen.getByRole("button", { name: plain(fs.pressAria(colin.displayName)) });
    expect(press.textContent).toBe(fs.press);
    expect(r.container.querySelector("[data-row-x]")).not.toBeNull();
  });

  it("becomes the receipt in place once shared from the row, with no ✕ and a link to the friend's page", async () => {
    share.mockResolvedValueOnce({ ok: true });
    const r = list(<FeedItemRow item={shareRow({ event: "ask" })} now={NOW} onDismiss={onDismiss} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(fs.pressAria(colin.displayName)) })); });
    expect(share).toHaveBeenCalledWith("p-colin", true);
    expect(screen.getByText(plain(fs.receiptTitle(colin.displayName)))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: plain(fs.pressAria(colin.displayName)) })).toBeNull();
    expect(r.container.querySelector("[data-row-x]")).toBeNull();
    expect(r.container.querySelector("[data-feed-unseen]")).toBeNull();
    expect(r.container.querySelector("[data-feed-receipt-link]")?.getAttribute("href")).toBe("/friends/p-colin");
  });

  it("keeps the ask and toasts when the share fails", async () => {
    share.mockRejectedValueOnce(new Error("down"));
    list(<FeedItemRow item={shareRow({ event: "ask" })} now={NOW} onDismiss={onDismiss} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(fs.pressAria(colin.displayName)) })); });
    expect(screen.getByText(friendShareCopy.box.failed)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: plain(fs.pressAria(colin.displayName)) })).toBeInTheDocument();
  });

  it("draws the receipt when Home read the reader already shares (from the friend's page)", () => {
    const r = list(<FeedItemRow item={shareRow({ event: "ask", shared: true })} now={NOW} onDismiss={onDismiss} />);
    expect(screen.getByText(plain(fs.receiptTitle(colin.displayName)))).toBeInTheDocument();
    expect(r.container.querySelector("[data-row-x]")).toBeNull();
  });

  it("draws the asker told: the Spares kicker, the counts and the See spares press, with no ✕", () => {
    const r = list(<FeedItemRow item={shareRow({ event: "granted", counts: { spares: 4, wanted: 1 } }, "/friends/p-colin/spares")} now={NOW} onDismiss={onDismiss} />);
    expect(screen.getByText(fs.grantedKicker)).toBeInTheDocument();
    expect(screen.getByText(plain(fs.grantedLine(colin.displayName, 4, 1)))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: plain(fs.grantedPress(colin.displayName)) })).toHaveAttribute("href", "/friends/p-colin/spares");
    expect(r.container.querySelector("[data-row-x]")).toBeNull();
    expect(screen.queryByRole("button", { name: /dismiss|clear/i })).toBeNull();
  });
});
