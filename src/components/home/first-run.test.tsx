import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { importReviewCopy } from "../../lib/copy/import-review";
import { refreshCopy } from "../../lib/copy/refresh";
import { feedCopy } from "../../lib/copy/feed";
import { NEWS_SETTINGS_HREF } from "../../lib/feed/kinds";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { replaceCopy } from "../../lib/copy/replace";

// Step 1 reaches the upload flow through ReplaceFlow, which calls useRouter at
// render to send a confirmed upload on to /collection. Outside an app-router
// tree that throws, and none of these tests navigates.
const nav = vi.hoisted(() => ({ query: "", refresh: vi.fn() }));
const saveKinds = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => ({ ok: true, changed: true })));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: nav.refresh }), useSearchParams: () => new URLSearchParams(nav.query) }));
vi.mock("../../lib/url/mirror", () => ({ mirrorUrl: vi.fn() }));
vi.mock("../discovery/first-run-tour", () => ({ FirstRunTour: ({ precons, again = false, credits }: { precons: boolean; again?: boolean; credits: unknown[] | null }) => <div data-testid="tour" data-precons={String(precons)} data-again={String(again)} data-credits={credits ? String(credits.length) : "none"} /> }));

// The review is reached through the real paste path; only the server read is stubbed.
const previewPaste = vi.fn();
vi.mock("../../app/collection/actions", () => ({
  confirmUpload: vi.fn(),
  previewPaste: (...args: unknown[]) => previewPaste(...args),
  previewUpload: vi.fn(),
}));

const settle = vi.fn();
vi.mock("../../app/collection/edit-actions", () => ({ settleCollectionWrite: (...a: unknown[]) => settle(...a) }));
let sheet: { onSaved?: (n: number) => void; onClose: () => void; scan?: boolean; initialScan?: boolean } | null = null;
vi.mock("../collection/add-cards-sheet", () => ({
  AddCardsSheet: (p: { onSaved?: (n: number) => void; onClose: () => void; scan?: boolean; initialScan?: boolean }) => {
    sheet = p;
    return <div role="dialog" aria-label="Add cards sheet" />;
  },
}));

vi.mock("../../app/settings/store-actions", () => ({ savePreferredStore: vi.fn() }));
vi.mock("../../app/settings/feed-actions", () => ({ saveFeedKinds: saveKinds, closeFeedOfferAction: vi.fn() }));

const { FirstRunChecklist } = await import("./first-run");

// Add cards by hand is step 1's ways group's third row (no-collection entry S1), not a button beside Paste.
const addByHand = () =>
  within(screen.getByRole("group", { name: collectionEditCopy.ways.kicker })).getByRole("button", { name: /Add cards by hand/ });

describe("FirstRunChecklist · Add cards by hand (collection edit B0c)", () => {
  it("opens the sheet from the ways group", () => {
    render(<FirstRunChecklist />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(addByHand());
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("settles the write (a fresh Home) only when the sheet closes after a save", () => {
    settle.mockReset();
    render(<FirstRunChecklist />);
    fireEvent.click(addByHand());
    act(() => sheet!.onClose());
    expect(settle).not.toHaveBeenCalled();
    fireEvent.click(addByHand());
    act(() => sheet!.onSaved!(2));
    expect(settle).not.toHaveBeenCalled();
    act(() => sheet!.onClose());
    expect(settle).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("FirstRunChecklist", () => {
  it("counts the steps in the kicker, not in a sentence", () => {
    render(<FirstRunChecklist />);
    expect(screen.getByText("Step 1 of 3")).toBeInTheDocument();
    expect(screen.queryByText(/Three steps/)).toBeNull();
  });

  it("greets without a name", () => {
    render(<FirstRunChecklist />);
    expect(screen.getByRole("heading", { name: refreshCopy.firstRun.heading })).toBeInTheDocument();
  });

  it("says what each locked step is waiting for", () => {
    render(<FirstRunChecklist />);
    expect(screen.getByText(refreshCopy.firstRun.step2Locked)).toBeInTheDocument();
    expect(screen.getByText(refreshCopy.firstRun.step3Locked)).toBeInTheDocument();
  });

  it("names each locked step in the accessibility tree, not just on a div", () => {
    render(<FirstRunChecklist />);
    // A role, because a name on a generic names nothing: without it a
    // screen-reader user hears the step's title and never that it is locked.
    // Each step's name carries its own reason.
    expect(
      screen.getByRole("group", { name: "Pick a commander or import a deck Unlocked once you have a collection" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Build the 99 Unlocked once you pick a commander" }),
    ).toBeInTheDocument();
  });

  it("offers both entries into step 1", () => {
    render(<FirstRunChecklist />);
    expect(screen.getByRole("button", { name: refreshCopy.firstRun.uploadCsv })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: refreshCopy.firstRun.pasteList })).toBeInTheDocument();
  });

  it("names both paths in the locked step 2, and has no import foot", () => {
    // First-run rulings 1 and 2 (2026-09-28): step 1 is the collection alone, and step 2
    // is now the only place a first-run player learns import exists.
    render(<FirstRunChecklist />);
    expect(screen.getByText(refreshCopy.firstRun.step2Title)).toBeInTheDocument();
    expect(screen.queryByText("Already have a deck elsewhere?")).toBeNull();
    expect(screen.queryByRole("link", { name: deckImportCopy.entry.decksLink })).toBeNull();
  });

  it("draws no Replace collection heading inside its own step-1 card", () => {
    // The replace route's desktop heading lives in `ReplaceFlow` so it can sit in the entry's
    // own column — see the note there. Unconditional, it gave this surface a second title and a
    // `‹ Collection` link back to a route the reader has not been to.
    render(<FirstRunChecklist />);
    expect(screen.queryByRole("heading", { name: replaceCopy.pageTitle(1) })).toBeNull();
    expect(screen.queryByText(replaceCopy.backCrumb)).toBeNull();
  });

  // Class-level only: jsdom lays nothing out, so these say the rule is in place and
  // `probe:onboarding` says it lands. Prod walk 2026-09-28, items 3, 9 and 10.
  it("pins the card fan to the top of step 1 from sm, not the card's middle", () => {
    render(<FirstRunChecklist />);
    const card = screen.getByRole("button", { name: refreshCopy.firstRun.uploadCsv }).closest(".rounded-\\[14px\\]");
    expect(card?.className).toContain("sm:items-start");
  });

  it("does not let the step card's centring reach the paste panel", () => {
    render(<FirstRunChecklist />);
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.firstRun.pasteList }));
    const textarea = screen.getByRole("textbox", { name: importReviewCopy.entry.pasteAria });
    // The nearest alignment rule above the textarea must be the flow's own left-aligned,
    // full-width wrapper, not the card's `text-center` / `items-center`.
    const wrapper = textarea.closest(".text-left, .text-center");
    expect(wrapper?.className).toContain("text-left");
    expect(wrapper?.className).toContain("w-full");
    expect(wrapper?.className).toContain("self-stretch");
  });

  it("hides the card fan from the accessibility tree", () => {
    const { container } = render(<FirstRunChecklist />);
    expect(container.querySelector("[aria-hidden='true']")).toBeInTheDocument();
    // The plan asserted `queryByText("99")` is null. It is not: only the role
    // queries consult the accessibility tree, and `getByText` walks the DOM, so
    // that assertion would fail against a correctly hidden fan. What it meant
    // to check is asserted directly — the numeral sits inside a hidden subtree.
    expect(screen.getByText("99").closest("[aria-hidden='true']")).not.toBeNull();
  });

  // D11, 5a: the embedded review has no header of its own, so the card says what is under
  // review; the phone's fan and body step aside; and Cancel is the way back to the two entries.
  it("names the file under review on the card, and Cancel returns step 1 to its entries", async () => {
    previewPaste.mockResolvedValueOnce({
      uploadId: "up_1",
      matchedCardCount: 3,
      unmatchedRows: [],
      skippedByDesignCount: 0,
      parseErrors: [],
      currentCollectionCount: 0,
      filename: "pasted list",
      rowCount: 1_313,
    });
    const { container } = render(<FirstRunChecklist />);
    fireEvent.click(screen.getAllByRole("button", { name: /^Paste a list/ })[0]);
    fireEvent.change(screen.getByRole("textbox", { name: importReviewCopy.entry.pasteAria }), {
      target: { value: "3 Sol Ring" },
    });
    // The reader is past the card's top when the review takes the entries' place: its own top comes back.
    const step1 = container.querySelector<HTMLElement>("[data-step1-card]")!;
    step1.getBoundingClientRect = () => ({ top: -200, bottom: 600 }) as DOMRect;
    const intoView = vi.fn();
    step1.scrollIntoView = intoView;
    fireEvent.click(screen.getByRole("button", { name: /^Preview/ }));

    expect(await screen.findByText("Reviewing · pasted list · 1,313 rows")).toBeInTheDocument();
    expect(intoView).toHaveBeenCalledWith({ block: "start" });
    // The desktop heading alone: embedded, the phone draws no header of its own.
    expect(screen.getAllByText(importReviewCopy.review.titleFirst)).toHaveLength(1);
    const card = container.querySelector("[data-reviewing]");
    expect(card?.className.split(/\s+/)).toContain("items-start");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(/^Reviewing ·/)).toBeNull();
    expect(container.querySelector("[data-reviewing]")).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Paste a list/ }).length).toBeGreaterThan(0);
  });

  // The lock's page line (first-run-locked-nav 2.x): under the H1, desktop only
  // (the rail shows from `md`; the phone's bracket carries the reason).
  it("draws the lock's page line under the heading, from md only", () => {
    const { container } = render(<FirstRunChecklist />);
    const line = container.querySelector<HTMLElement>("[data-lock-page-line]")!;
    expect(line).toHaveTextContent(refreshCopy.firstRun.lock.pageLineOpen);
    expect(line.className).toContain("hidden");
    expect(line.className).toContain("md:flex");
    const heading = screen.getByRole("heading", { name: refreshCopy.firstRun.heading });
    expect(heading.nextElementSibling).toBe(line);
    const lock = line.querySelector<SVGElement>("svg[data-lock-size]")!;
    expect(lock.dataset.lockSize).toBe("lg");
    expect(lock.style.color).toBe("var(--fg-locked)");
  });

  it("draws every lock on this page, the step cards' included, in --fg-locked (a divider ink read 1.2 to 1.5:1)", () => {
    const { container } = render(<FirstRunChecklist />);
    const locks = [...container.querySelectorAll<SVGElement>("svg[data-lock-size]")];
    expect(locks.length).toBeGreaterThanOrEqual(2);
    for (const lock of locks) expect(lock.style.color).toBe("var(--fg-locked)");
  });

  it("marks Upload a CSV as the target of the nav's Go to step 1", () => {
    render(<FirstRunChecklist />);
    expect(screen.getByRole("button", { name: refreshCopy.firstRun.uploadCsv })).toHaveAttribute("data-step1-upload");
  });
});

describe("FirstRunChecklist · the foot of the steps", () => {
  it("keeps 20px under the last step on a phone, clear of the tab bar's lock-note row, and the desktop's own 26px", () => {
    // jsdom computes no layout, so the pin is the class that draws it: the steps' column, found by its first child.
    const { container } = render(<FirstRunChecklist />);
    const holder = [...container.querySelectorAll("div")].find((d) => d.className.includes("gap-[11px]") && d.className.includes("p-[16px_16px_20px]"));
    expect(holder).toBeTruthy();
    expect(holder?.className).toContain("sm:p-[20px_28px_26px]");
  });

  // Landing PR 7b: Scan has its own row; the hand sheet no longer carries the Scan press, and the row's sheet opens scanning.
  it("moves Scan out of Add cards by hand into its own row, which opens the sheet with the scanner up", () => {
    render(<FirstRunChecklist />);
    fireEvent.click(addByHand());
    expect(sheet?.scan).toBe(false);
    act(() => sheet!.onClose());
    fireEvent.click(within(screen.getByRole("group", { name: collectionEditCopy.ways.kicker })).getByRole("button", { name: /Scan your cards/ }));
    expect(sheet).toMatchObject({ scan: true, initialScan: true });
  });

  it("mounts the first-run tour only when it is due, its precon line following the ways group", () => {
    const { unmount } = render(<FirstRunChecklist />);
    expect(screen.queryByTestId("tour")).toBeNull();
    unmount();
    render(<FirstRunChecklist tour />);
    expect(screen.getByTestId("tour")).toHaveAttribute("data-precons", "true");
  });

  it("hands the tour the Credits stop's rows, or none", () => {
    const { unmount } = render(<FirstRunChecklist tour />);
    expect(screen.getByTestId("tour")).toHaveAttribute("data-credits", "none");
    unmount();
    render(<FirstRunChecklist tour tourCredits={[{ id: "overview", name: "Overview", short: "each", cost: "Fixture cost" }]} />);
    expect(screen.getByTestId("tour")).toHaveAttribute("data-credits", "1");
  });

  it("runs the first-run tour again on ?tour=1, asked for so a spent tab's mark cannot hold it off (R3·2)", () => {
    nav.query = "tour=1";
    // The tour reads the live address (`useLiveQuery`), not only the router's params.
    window.history.replaceState(null, "", "/?tour=1");
    render(<FirstRunChecklist />);
    expect(screen.getByTestId("tour")).toHaveAttribute("data-precons", "true");
    // Asked for: `again`, which is what lets the replay past this tab's spent mark (first-run-tour.test.tsx proves that half).
    expect(screen.getByTestId("tour")).toHaveAttribute("data-again", "true");
    nav.query = "";
    window.history.replaceState(null, "", "/");
  });
});

describe("FirstRunChecklist · Choose your news (menu and Home PR 6)", () => {
  it("draws the row last, to Settings, only with the Home feed on", () => {
    const { unmount } = render(<FirstRunChecklist />);
    expect(document.querySelector("[data-first-run-news]")).toBeNull();
    unmount();
    render(<FirstRunChecklist news />);
    const row = screen.getByRole("link", { name: /Choose your notifications/ });
    expect(row).toHaveAttribute("href", NEWS_SETTINGS_HREF);
    expect(row.parentElement?.lastElementChild).toBe(row);
  });

  it("picks in place while the reader has never chosen: Pick opens the offer's boxes, and Show these saves them", async () => {
    saveKinds.mockClear();
    nav.refresh.mockClear();
    render(<FirstRunChecklist news newsOffer={["new-set", "price-drop"]} />);
    expect(screen.queryByRole("link", { name: /Choose your notifications/ })).toBeNull();
    const row = document.querySelector("[data-first-run-news]")!;
    expect(row.getAttribute("data-news-pick")).toBe("closed");
    expect(row.parentElement?.lastElementChild).toBe(row);
    fireEvent.click(within(row as HTMLElement).getByRole("button", { name: feedCopy.home.offer.pick }));
    expect(row.getAttribute("data-news-pick")).toBe("open");
    expect(within(row as HTMLElement).queryByRole("button", { name: feedCopy.home.offer.pick })).toBeNull();
    const boxes = within(row as HTMLElement).getAllByRole("checkbox");
    expect(boxes).toHaveLength(2);
    expect(document.activeElement).toBe(boxes[0]);
    fireEvent.click(within(row as HTMLElement).getByText(feedCopy.news.kinds["price-drop"].name));
    await act(async () => {
      fireEvent.click(within(row as HTMLElement).getByRole("button", { name: feedCopy.home.offer.save }));
    });
    expect(saveKinds).toHaveBeenCalledWith(["price-drop"], ["new-set", "price-drop"]);
    expect(nav.refresh).toHaveBeenCalled();
  });

  it("stays the link to Settings once the reader has chosen (no offer)", () => {
    render(<FirstRunChecklist news newsOffer={null} />);
    expect(screen.getByRole("link", { name: /Choose your notifications/ })).toHaveAttribute("href", NEWS_SETTINGS_HREF);
    expect(screen.queryByRole("button", { name: feedCopy.home.offer.pick })).toBeNull();
  });

  it("names only the slots the bar locks once the Commanders place takes Discover out of it", () => {
    const line = (props: Parameters<typeof FirstRunChecklist>[0]) => {
      const { container, unmount } = render(<FirstRunChecklist {...props} />);
      const text = container.querySelector("[data-lock-page-line]")!.textContent;
      unmount();
      return text;
    };
    expect(line({})).toBe(refreshCopy.firstRun.lock.pageLineOpen);
    expect(line({ commandersPlace: true })).toBe(refreshCopy.firstRun.lock.pageLineOpenPlace);
  });
});

describe("FirstRunChecklist · the install row (install onboarding R1c)", () => {
  it("draws the row under step 3 (the setup rows sit above step 1), once the header slot offers its ask", async () => {
    const { offerInstallAsk } = await import("../pwa/install-ask");
    render(<FirstRunChecklist news signature={<div data-testid="signature-row" />} />);
    let withdraw = () => {};
    act(() => {
      withdraw = offerInstallAsk({ kind: "safari", press: () => {}, button: () => null, dismiss: () => {}, closeButton: () => null });
    });
    const row = document.querySelector("[data-install-row]")!;
    expect(row).not.toBeNull();
    const signature = screen.getByTestId("signature-row");
    expect(document.querySelector("#first-run-step-3-title")!.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row.compareDocumentPosition(signature) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    act(() => withdraw());
  });
});

// The setup group (discovery r5): signature card, store, then news, in one box under `Make it yours · optional`, above
// step 1, so a reader sees them before the first import unmounts the checklist.
describe("FirstRunChecklist · the setup group above step 1", () => {
  const group = () => screen.getByRole("region", { name: refreshCopy.firstRun.setupKicker });

  it("draws signature, store and news in that order, in the kicker's group, ahead of the step-1 card", () => {
    const { container } = render(<FirstRunChecklist news store="tcgplayer" signature={<div data-signature-row="" />} />);
    const at = (sel: string) => container.querySelector(sel)!;
    const follows = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const [signature, store, news, step1] = ["[data-signature-row]", "[data-first-run-store]", "[data-first-run-news]", "[data-step1-card]"].map(at);
    for (const row of [signature, store, news]) expect(group().contains(row)).toBe(true);
    expect(group().contains(step1)).toBe(false);
    expect(follows(signature, store)).toBe(true);
    expect(follows(store, news)).toBe(true);
    expect(follows(group(), step1)).toBe(true);
  });

  it("takes three columns from xl with all three rows, and drops the empty one with the store row gone (r5 gap b)", () => {
    const box = () => group().querySelector("[data-first-run-news]")!.parentElement!;
    const { unmount } = render(<FirstRunChecklist news store="tcgplayer" signature={<div data-signature-row="" />} />);
    expect(box().className).toContain("xl:grid-cols-[var(--setup-cols)]");
    expect(box().style.getPropertyValue("--setup-cols")).toBe("1fr 1.25fr 1fr");
    expect(box().children).toHaveLength(3);
    unmount();
    render(<FirstRunChecklist news store={null} signature={<div data-signature-row="" />} />);
    expect(box().style.getPropertyValue("--setup-cols")).toBe("1fr 1fr");
    expect(box().children).toHaveLength(2);
  });

  it("keeps the store and news rows with no signature row (one skipped before r5, gap d)", () => {
    render(<FirstRunChecklist news store="tcgplayer" />);
    const box = group().querySelector("[data-first-run-news]")!.parentElement!;
    expect(box.style.getPropertyValue("--setup-cols")).toBe("1.25fr 1fr");
    expect(box.children).toHaveLength(2);
  });

  it("drops the news column too when it does not draw", () => {
    render(<FirstRunChecklist store="tcgplayer" signature={<div data-signature-row="" />} />);
    const box = group().querySelector("[data-first-run-store]")!.parentElement!;
    expect(box.style.getPropertyValue("--setup-cols")).toBe("1fr 1.25fr");
    expect(box.children).toHaveLength(2);
  });

  it("draws no group with nothing to set", () => {
    render(<FirstRunChecklist store={null} />);
    expect(screen.queryByRole("region", { name: refreshCopy.firstRun.setupKicker })).toBeNull();
  });
});

// Store choice (#3200, Q1): an unnumbered row after the signature row in the setup group, never a step.
describe("FirstRunChecklist · the store row", () => {
  it("draws the reader's store after the signature row, and the kicker still counts three steps", () => {
    const { container } = render(<FirstRunChecklist store="tcgplayer" signature={<div data-signature-row="" />} />);
    const row = container.querySelector("[data-first-run-store]")!;
    expect(row).not.toBeNull();
    expect(container.querySelector("[data-signature-row]")!.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(row as HTMLElement).getByRole("radio", { name: "TCGplayer" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Step 1 of 3")).toBeInTheDocument();
  });

  it("draws no row without a store (the switch off, or a failed read)", () => {
    const { container } = render(<FirstRunChecklist store={null} />);
    expect(container.querySelector("[data-first-run-store]")).toBeNull();
  });
});
