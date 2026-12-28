// The form mounts where the platform lacks ResizeObserver (older WebViews): the dock is measured
// once and on resize instead, and the form renders rather than throwing on mount.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { creditsCopy } from "../../lib/copy/credits";
import { helpMeChooseCopy } from "../../lib/copy/help-me-choose";
import { TAG_A_CARD_WORDS } from "../../lib/copy/card-tags";
import { deckDescriptionCopy } from "../../lib/copy/deck-description";
import { deckNotesCopy } from "../../lib/copy/deck-notes";
import { filterCopy } from "../../lib/copy/lanes";

const push = vi.hoisted(() => vi.fn(async (query: string) => { void query; return { kind: "refused" as const }; }));
vi.mock("../../app/decks/new/choose/actions", () => ({ submitChoose: push, hideChooseIntro: vi.fn(async () => ({ ok: true })) }));
const searchTag = vi.hoisted(() => vi.fn(async (surface: string, query: string) => {
  void surface; void query;
  return [{ oracleId: "3f1c2b7e-0a4d-4c55-9a67-1b2c3d4e5f60", name: "Rhystic Study", typeLine: "Enchantment", imageUri: null, commanderLegal: true }];
}));
vi.mock("../../app/cards/tag-actions", () => ({ searchTagCards: searchTag }));
const formReachData = vi.hoisted(() => vi.fn(async () => ({
  cards: [{ id: "rift", name: "Cyclonic Rift", identity: ["U"], gameChanger: true, massLandDenial: false, extraTurn: false, free: true, combos: [], searches: false, reaches: [] }],
})));
vi.mock("../../app/decks/new/choose/form-reach-actions", () => ({ formReachData }));

const { IntakeForm } = await import("./intake-form");
const { emptyParams } = await import("../../lib/intake/params");

const saved = globalThis.ResizeObserver;
afterEach(() => {
  globalThis.ResizeObserver = saved;
});

describe("the intake form", () => {
  it("renders with no ResizeObserver, and listens for resizes instead", () => {
    // @ts-expect-error: the platform this guards has none.
    delete globalThis.ResizeObserver;
    const listen = vi.spyOn(window, "addEventListener");
    render(<IntakeForm themes={[]} initial={emptyParams()} />);
    expect(screen.getAllByRole("textbox").length).toBeGreaterThan(0);
    expect(listen.mock.calls.some(([type]) => type === "resize")).toBe(true);
    listen.mockRestore();
  });
});

describe("Describe the deck box, board fixes", () => {
  it("draws the key, the words and a 0 counter in the foot, hides none of it on lock, and takes the accent edge when read", () => {
    const standing = { used: 1, limit: 10, nextAt: "2026-10-12T02:01:00.000Z", reopensAt: null, ownerShare: false, now: "2026-10-11T12:00:00.000Z" };
    const { unmount } = render(<IntakeForm themes={[]} initial={emptyParams()} standing={standing} />);
    const box = screen.getByLabelText(/Describe the deck/);
    const frame = box.closest("[data-framed-box]")!;
    const foot = screen.getByText("0 / 800").parentElement!;
    // Locked, the whole foot stays drawn and the key draws disabled (Small items 6, e).
    expect(foot).not.toHaveAttribute("data-lock-hide");
    expect(foot.querySelector("button")).not.toHaveAttribute("data-lock-hide");
    expect(screen.getByText("0 / 800").closest("[data-lock-hide]")).toBeNull();
    expect(within(foot).getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria })).toBeTruthy();
    expect(within(foot).getByText(TAG_A_CARD_WORDS)).toBeTruthy();
    expect(frame).toHaveAttribute("data-lock-edge");
    expect(frame.className.split(/\s+/)).not.toContain("border-[color:var(--accent)]");
    unmount();
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={standing} />);
    expect(screen.getByLabelText(/Describe the deck/).closest("[data-framed-box]")!.className).toContain("border-[color:var(--accent)]");
  });

  it("re-measures the box on a resize of the textarea, and disconnects", () => {
    const observed: Element[] = [];
    const disconnect = vi.fn();
    globalThis.ResizeObserver = class { observe(el: Element) { observed.push(el); } unobserve() {} disconnect = disconnect; } as unknown as typeof ResizeObserver;
    const { unmount } = render(<IntakeForm themes={[]} initial={emptyParams()} />);
    expect(observed).toContain(screen.getByLabelText(/Describe the deck/));
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});

describe("the Theme field's join", () => {
  const themes = [
    { slug: "orcs", label: "Orcs", commanders: 20 },
    { slug: "elves", label: "Elves", commanders: 98 },
  ];
  const group = () => screen.getByRole("radiogroup", { name: helpMeChooseCopy.intake.themeJoin.aria });

  it("is greyed below two themes and keeps its value there", () => {
    render(<IntakeForm themes={themes} initial={{ ...emptyParams(), themes: ["orcs"], themeJoin: "any" }} />);
    expect(group().getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(within(group()).getByRole("radio", { name: "All" }));
    expect(within(group()).getByRole("radio", { name: "Any" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(helpMeChooseCopy.intake.themeCaption)).toBeTruthy();
  });

  it("from two themes, says its rule and sends it with the submit", () => {
    push.mockClear();
    render(<IntakeForm themes={themes} initial={{ ...emptyParams(), themes: ["orcs", "elves"] }} />);
    expect(group().getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByText(helpMeChooseCopy.intake.themeJoin.captionAll)).toBeTruthy();
    fireEvent.click(within(group()).getByRole("radio", { name: "Any" }));
    expect(screen.getByText(helpMeChooseCopy.intake.themeJoin.captionAny)).toBeTruthy();
    fireEvent.submit(group().closest("form")!);
    expect(String(push.mock.calls[0][0])).toContain("tj=any");
  });
});

describe("the own-only pool and the budget caption", () => {
  it("sends own-only with the submit, and says the budget caps the commander and a card it would buy", () => {
    push.mockClear();
    render(<IntakeForm themes={[]} initial={emptyParams()} />);
    const group = screen.getByRole("radiogroup", { name: helpMeChooseCopy.intake.pool });
    fireEvent.click(within(group).getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
    expect(screen.getByText(helpMeChooseCopy.intake.budgetCaptionOwn)).toBeTruthy();
    fireEvent.submit(group.closest("form")!);
    expect(String(push.mock.calls[0][0])).toContain("pool=own");
  });
});

describe("Describe the deck (the read addendum, 7a to 7c and 7n)", () => {
  const now = "2026-10-11T12:00:00.000Z";
  const credit = { used: 1, limit: 10, nextAt: "2026-10-12T02:01:00.000Z", reopensAt: null, ownerShare: false, now };
  const box = () => screen.getByLabelText(/Describe the deck/);
  const presses = () => screen.getAllByRole("button", { name: /Find commanders|1 credit/ });

  it("is the form's last field, marked optional", () => {
    render(<IntakeForm themes={[]} initial={emptyParams()} standing={credit} />);
    // The box is a combobox (the card-tag picker), so it is not among the textboxes; it follows every one.
    expect(box().tagName).toBe("TEXTAREA");
    for (const field of [...screen.getAllByRole("textbox"), ...screen.getAllByRole("combobox")].filter((f) => f !== box())) {
      expect(field.compareDocumentPosition(box()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.getByText("optional")).toBeTruthy();
  });

  it("7a: empty, the press is plain and says nothing of credits", () => {
    render(<IntakeForm themes={[]} initial={emptyParams()} standing={credit} />);
    expect(screen.queryByText(helpMeChooseCopy.read.cost)).toBeNull();
    expect(screen.queryByText(/Uses a credit/)).toBeNull();
  });

  it("7b: with text and a credit free, the press carries the pill and the first-use line", () => {
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary horrors" }} standing={credit} />);
    expect(screen.getAllByText(helpMeChooseCopy.read.cost).length).toBeGreaterThan(0);
    expect(presses()[0].getAttribute("aria-label")).toBe(helpMeChooseCopy.read.pressAria);
    expect(screen.getAllByText(/Uses a credit\. 9 of 10 left/).length).toBeGreaterThan(0);
    expect(screen.getByText("13 / 800")).toBeTruthy();
    // 32 on the phone's 48 button, 30 on the desktop's 44 (the read's design table).
    expect(screen.getAllByText(helpMeChooseCopy.read.cost)[0].className).toContain("h-[32px] md:h-[30px]");
  });

  it("7c: with text and no credit, no pill, and the line says the words won't be read", () => {
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={{ ...credit, used: 10 }} />);
    expect(screen.queryByText(helpMeChooseCopy.read.cost)).toBeNull();
    expect(screen.getAllByText(/^Won’t be read: 0 of 10 left/).length).toBeGreaterThan(0);
    expect(screen.getByText(helpMeChooseCopy.intake.extra.captionSpent)).toBeTruthy();
  });

  it("paused: no pill, no spent caption, and the pause said once per viewport, by the press's line", () => {
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={{ ...credit, paused: true }} />);
    expect(screen.queryByText(helpMeChooseCopy.read.cost)).toBeNull();
    expect(screen.queryByText(helpMeChooseCopy.intake.extra.captionSpent)).toBeNull();
    // The desktop press and the phone press each draw the line once (one is hidden per viewport); the box draws no caption.
    const said = screen.getAllByText(creditsCopy.paused);
    const lines = presses().map((b) => b.getAttribute("aria-describedby"));
    expect(said.map((el) => el.closest("p")?.id).sort()).toEqual([...lines].sort());
    expect(said).toHaveLength(2);
  });

  it("R3 item 10: on the phone, `Get more credits` sits under the box's caption, not in the dock; the desktop line keeps it", () => {
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={{ ...credit, used: 10, payments: true }} />);
    const dock = screen.getByTestId("choose-dock");
    expect(within(dock).getByText(/^Won’t be read/)).toBeTruthy();
    expect(within(dock).queryByRole("link", { name: /Get more credits/ })).toBeNull();
    const links = screen.getAllByRole("link", { name: /Get more credits/ });
    expect(links).toHaveLength(2);
    const phone = links.find((l) => l.className.includes("md:hidden"))!;
    expect(phone.previousElementSibling?.textContent).toContain(helpMeChooseCopy.intake.extra.captionSpent);
    expect(links.find((l) => l !== phone)!.closest("div")!.className).toContain("md:flex");
  });

  it("leaves the line out of the server's HTML, which cannot know the reader's time zone", () => {
    const html = renderToString(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={{ ...credit, used: 10 }} />);
    expect(html).not.toContain("Won’t be read");
  });

  it("describes each press by its own line, so the words going unread is announced with the button", () => {
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={{ ...credit, used: 10 }} />);
    const presses = screen.getAllByRole("button", { name: helpMeChooseCopy.intake.submit });
    expect(presses).toHaveLength(2);
    for (const b of presses) {
      expect(b.getAttribute("aria-describedby")).toBeTruthy();
      expect(document.getElementById(b.getAttribute("aria-describedby")!)!.textContent).toMatch(/^Won’t be read/);
    }
  });

  it("draws the plain press when the standing could not be read", () => {
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={null} />);
    expect(screen.queryByText(helpMeChooseCopy.read.cost)).toBeNull();
    expect(screen.queryByText(/Uses a credit|Won’t be read|left/)).toBeNull();
  });

  it("begins one read for a double click in one tick", () => {
    push.mockClear();
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "x" }} standing={credit} />);
    // One act, so React commits nothing between the two presses: the same tick a double click lands in.
    const press = presses()[0];
    act(() => { press.click(); press.click(); });
    expect(push).toHaveBeenCalledTimes(1);
  });

  describe("the press answers at once, before the server round trip", () => {
    // A submit that has not come back: the page is still the form, as it is for seconds on a slow
    // connection while the Server Action loads the pool.
    const slow = () => {
      let release!: () => void;
      push.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve({ kind: "refused" as const }); }));
      return () => act(async () => { release(); });
    };

    it("keeps a paid press's look and pill, swaps to Reading… and draws the busy edge, on both the desktop and phone buttons", async () => {
      push.mockClear();
      const settle = slow();
      render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={credit} />);
      await act(async () => { fireEvent.click(presses()[0]); });
      for (const press of presses()) {
        // aria-disabled, not disabled: a disabled button would drop the focus it was pressed with.
        expect(press.getAttribute("aria-disabled")).toBe("true");
        expect(press.hasAttribute("disabled")).toBe(false);
        expect(press.getAttribute("aria-busy")).toBe("true");
        expect(press.textContent).toBe("1 creditReading…");
        expect(press.getAttribute("aria-label")).toBe("1 credit. Reading…");
        // K1: the press keeps its own fill while it waits, never the old grey hairline.
        expect(press.className).not.toContain("text-[color:var(--fg-muted)]");
      }
      await settle();
      // A refusal returns the form to what it was.
      for (const press of presses()) {
        expect(press.hasAttribute("aria-disabled")).toBe(false);
        expect(press.textContent).toContain(helpMeChooseCopy.intake.submit);
      }
    });

    it("ignores a second press while it works", async () => {
      push.mockClear();
      slow();
      render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={credit} />);
      const press = presses()[0];
      await act(async () => { fireEvent.click(press); });
      await act(async () => { fireEvent.click(press); });
      expect(push).toHaveBeenCalledTimes(1);
    });

    it("keeps an unpaid press's words while it waits, so its box cannot grow", async () => {
      push.mockClear();
      slow();
      render(<IntakeForm themes={[]} initial={emptyParams()} standing={credit} />);
      await act(async () => { fireEvent.click(presses()[0]); });
      const pending = screen.getAllByRole("button", { name: helpMeChooseCopy.intake.submit });
      expect(pending).toHaveLength(2);
      for (const press of pending) {
        expect(press.getAttribute("aria-disabled")).toBe("true");
        expect(press.getAttribute("aria-busy")).toBe("true");
        expect(press.textContent).toBe(helpMeChooseCopy.intake.submit);
      }
    });

    it("keeps a paid press paid while its request is in flight, whatever the box now holds", async () => {
      push.mockClear();
      slow();
      render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "scary" }} standing={credit} />);
      await act(async () => { fireEvent.click(presses()[0]); });
      // The box stays editable; clearing it must not turn the in-flight press into a free one.
      fireEvent.change(box(), { target: { value: "" } });
      for (const press of presses()) expect(press.textContent).toBe("1 creditReading…");
    });
  });

  it("submits the words whole with the answers, and never a card", () => {
    push.mockClear();
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), card: "11111111-1111-4111-8111-111111111111", words: "x" }} standing={credit} />);
    fireEvent.change(box(), { target: { value: "a Landfall deck unlike mine" } });
    fireEvent.click(presses()[0]);
    const sent = new URLSearchParams(String(push.mock.calls[0][0]).slice(1));
    expect(sent.get("w")).toBe("a Landfall deck unlike mine");
    expect(sent.get("a")).toBeNull();
  });

  describe("a tagged card in the box", () => {
    const type = (text: string) => fireEvent.change(screen.getByLabelText(/Describe the deck/), { target: { value: text } });

    it("opens the picker on [[, looks the card up as the intake surface, and submits the stored tag", async () => {
      push.mockClear();
      searchTag.mockClear();
      render(<IntakeForm themes={[]} initial={emptyParams()} />);
      type("a deck with [[Rhy");
      const option = await screen.findByRole("option", { name: /Rhystic Study/ });
      expect(searchTag).toHaveBeenCalledWith("intake", "Rhy");
      fireEvent.mouseDown(option);
      expect((screen.getByLabelText(/Describe the deck/) as HTMLTextAreaElement).value).toContain("Rhystic Study");
      fireEvent.click(screen.getAllByRole("button", { name: /Find commanders|1 credit/ })[0]);
      const sent = new URLSearchParams(String(push.mock.calls[0][0]).slice(1));
      expect(sent.get("w")).toBe("a deck with [[3f1c2b7e-0a4d-4c55-9a67-1b2c3d4e5f60|Rhystic Study]]");
    });

    it("says so when the lookup finds no card, instead of drawing an empty list", async () => {
      searchTag.mockResolvedValueOnce([]);
      render(<IntakeForm themes={[]} initial={emptyParams()} />);
      type("a deck with [[Zzqx");
      expect(await screen.findByText(deckNotesCopy.picker.noCard)).toBeTruthy();
    });

    it("lets Tab leave the box at the three-tag limit instead of holding it for a pick that does nothing", async () => {
      render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: [1, 2, 3].map((n) => `[[c0ffee00-0000-4000-8000-00000000000${n}|Card ${n}]]`).join(" ") }} />);
      type(`${(screen.getByLabelText(/Describe the deck/) as HTMLTextAreaElement).value} [[Rhy`);
      await screen.findByRole("option", { name: /Rhystic Study/ });
      const notPrevented = fireEvent.keyDown(screen.getByLabelText(/Describe the deck/), { key: "Tab" });
      expect(notPrevented).toBe(true);
      expect(screen.queryByRole("option")).toBeNull();
    });

    it("refuses a paste that would put a fourth tag in the box, since a copied tag keeps its mark", () => {
      const three = [1, 2, 3].map((n) => `[[c0ffee00-0000-4000-8000-00000000000${n}|Card ${n}]]`).join(" ");
      render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: three }} />);
      const box = screen.getByLabelText(/Describe the deck/) as HTMLTextAreaElement;
      const before = box.value;
      // The paste carries the marked form of a tag the box already holds.
      type(`${before} [[\u2060Card 1]]`);
      expect(box.value).toBe(before);
      // Editing down is still allowed.
      type(before.replace("[[\u2060Card 3]]", "").trim());
      expect(box.value).not.toContain("Card 3");
    });

    it("keeps a name typed without picking it as plain text", () => {
      push.mockClear();
      render(<IntakeForm themes={[]} initial={emptyParams()} />);
      type("a deck with [[Rhystic Study]]");
      fireEvent.click(screen.getAllByRole("button", { name: /Find commanders|1 credit/ })[0]);
      expect(new URLSearchParams(String(push.mock.calls[0][0]).slice(1)).get("w")).toBe("a deck with [[Rhystic Study]]");
    });

    it("shows a stored tag as its name when the form is filled from the address", () => {
      render(<IntakeForm themes={[]} initial={{ ...emptyParams(), words: "a deck with [[3f1c2b7e-0a4d-4c55-9a67-1b2c3d4e5f60|Rhystic Study]]" }} />);
      expect((screen.getByLabelText(/Describe the deck/) as HTMLTextAreaElement).value).toContain("Rhystic Study");
      expect((screen.getByLabelText(/Describe the deck/) as HTMLTextAreaElement).value).not.toContain("3f1c2b7e-0a4d-4c55-9a67-1b2c3d4e5f60");
    });
  });
});

describe("the Bracket field's heads-up (bracket reach R1b, board A)", () => {
  it("makes one read when the form opens, and reruns in the browser as the answers change", async () => {
    formReachData.mockClear();
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), bracket: 3, colors: ["u"], match: "exactly" }} />);
    expect(await screen.findByText("3 · Clash. Your cards in these colors would reach it.")).toBeTruthy();
    // Bracket 4 in blue: one free Game Changer, short of four, so the commander decides the rest.
    fireEvent.click(screen.getByRole("radio", { name: "4" }));
    expect(screen.getByText("4 · High-Power. From your cards in these colors, a deck would be bracket 3.")).toBeTruthy();
    expect(formReachData).toHaveBeenCalledTimes(1);
  });

  it("reruns when the color match changes: under Any a blue-black commander can play the blue card", async () => {
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), bracket: 3, colors: ["b"], match: "exactly" }} />);
    expect(await screen.findByText("3 · Clash. From your cards in these colors, a deck would be bracket 1-2.")).toBeTruthy();
    const group = screen.getByRole("radiogroup", { name: filterCopy.match.legend });
    fireEvent.click(within(group).getAllByRole("radio")[0]);
    expect(screen.getByText("3 · Clash. Your cards would reach it.")).toBeTruthy();
  });

  it("keeps the plain caption when the read has nothing for it", async () => {
    formReachData.mockResolvedValueOnce(null as never);
    render(<IntakeForm themes={[]} initial={{ ...emptyParams(), bracket: 3 }} />);
    await act(async () => {});
    expect(screen.getByText("3 · Clash")).toBeTruthy();
  });
});
