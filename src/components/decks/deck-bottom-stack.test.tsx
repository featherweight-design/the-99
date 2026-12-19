// The phone bottom stack on /decks/[id]: tab bar, then the quick-add bar, then
// the scrolling suggestion list. Both halves of the bug were invisible to a
// unit test until the layering was expressed as classes rather than as a
// measured gap — jsdom lays nothing out, so these assert the rule, and
// `scripts/probe-bottom.mjs` measures the result at runtime.
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { topOffCopy } from "../../lib/copy/top-off";
import type { TopOffCandidateWithFacts } from "../../lib/decks/last-slots";
import type { DeckDetail } from "../../lib/decks/read";
import { recommendedMix } from "../../lib/decks/mix";

/** The asserted baseline, through the real function rather than restated — a hand-built
 *  literal drifts from the type the moment a field is added, which is how 120 of these broke. */
const TEST_MIX = recommendedMix(null, false);

vi.mock("../../app/decks/actions", () => ({
  // The top-off list asks for both bulk plans when it opens, so every test that renders it
  // reaches this. Answered with two EMPTY plans rather than a refusal: a refusal is drawn and
  // SPOKEN, which would put a second message in the live region and break the announcement
  // counts these files are actually about.
  bulkFillOptions: vi.fn().mockResolvedValue({
    ok: true,
    collection: { oracleIds: [], shortfalls: [], measuredTypes: true },
    best: { oracleIds: [], shortfalls: [], measuredTypes: true },
  }),
  createDeck: vi.fn(),
  getDeckSuggestions: vi.fn(async () => ({ suggestions: [], degraded: false })),
  addCardToDeck: vi.fn(),
  removeCardFromDeck: vi.fn(),
  deleteDeck: vi.fn(),
  renameDeck: vi.fn(),
  commitTopOff: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/decks/deck-1",
}));

const { BuilderShell } = await import("./builder-shell");
const { TabBar } = await import("../shell/nav");

function makeDeck(): DeckDetail {
  const cards = Array.from({ length: 40 }, (_, i) => ({
    oracleId: `card-${i}`,
    name: `Card ${i}`,
    typeLine: "Artifact",
    cardTypeGroup: "Artifacts" as const,
    role: "other" as const,
    cmc: 2,
    owned: true,
    quantity: 1,
    auto: false,
    printedName: null,
    printedSetCode: null,
    printedCollectorNumber: null,
  }));
  return {
    id: "deck-1",
    name: "Korvold",
    createdAt: new Date("2026-01-01"),
    commander: {
      oracleId: "korvold",
      name: "Korvold, Fae-Cursed King",
      colorIdentity: ["B", "R", "G"],
      manaCost: "{2}{B}{R}{G}",
      typeLine: "Legendary Creature — Dragon Noble",
      oracleText: null,
      imageUri: null,
      artCropUri: null,
    },
    partner: null,
    cards,
    built: 40,
    ownedCount: 40,
    coveredCount: 40,
    toBuyCount: 0,
    total: 99,
    filled: false,
    unresolvedRows: [],
    declaredBracket: null,
    intent: null,
    intentSeeded: false,
    noteCounts: { gameChanger: 0, extraTurns: 0, tutor: 0 },
  } as DeckDetail;
}

async function shell(candidates: TopOffCandidateWithFacts[] = []) {
  await act(async () => {
    render(
      <BuilderShell mix={TEST_MIX}
        deck={makeDeck()}
        suggestions={[]}
        degraded={false}
        firstRun={false}
        commanderIdentity={["B", "R", "G"]}
        arrivedFromImport={false}
        candidates={candidates}
       newestAsOf={null}/>,
    );
  });
}

async function dock() {
  await shell();
  return screen.getByTestId("quick-add-dock");
}

describe("Quick-add bar — phone bottom stack", () => {
  it("offsets by the tab bar's own height rather than a guess at it", async () => {
    const bar = await dock();

    // `bottom-0` was the bug: a sticky element pins to the scrollport edge, and
    // the padding the shell's main column carries to reserve the fixed tab bar does not move it.
    expect(bar).toHaveClass("bottom-[var(--tabbar-h)]");
    expect(bar).toHaveClass("md:bottom-0");
    expect(bar.className).not.toMatch(/bottom-\[\d/);
  });

  it("outranks the availability dots that scroll underneath it", async () => {
    const bar = await dock();

    // The dots on the suggestion tiles are `absolute z-10` in the same stacking
    // context, so at `z-auto` this bar lost to them and they drew over the
    // search field.
    expect(bar).toHaveClass("z-20");
  });
});

// The top-off list opens in the shipped sheet (top-off refresh R2, C1–C3). Its commit bar is the sheet's own pinned
// foot, so the page reserves nothing for it and the quick-add dock is never hidden for it: the sheet's scrim covers the
// dock while it is open. Both of those used to be load-bearing page plumbing (a `fixed` bar, a measured spacer in the
// dock's slot, `max-md:hidden` on the dock), and a revert that brings either back fails here.
describe("Top-off sheet — the page foot", () => {
  function candidate(id: string): TopOffCandidateWithFacts {
    return {
      oracleId: id,
      name: id,
      typeLine: "Instant",
      facet: "spell",
      inclusionPct: 40,
      synergyPts: 20,
      imageUri: null,
      owned: true,
      committedTo: null,
      manaCost: null,
      price: null,
      availability: null,
      facts: null,
      comboPartner: null, role: null,
    };
  }

  async function openList() {
    await shell([candidate("a"), candidate("b")]);
    await act(async () => {
      screen.getByLabelText(topOffCopy.strip.openAria("59")).click();
    });
  }

  it("opens the list in a dialog over the page, its commit bar inside it", async () => {
    await openList();
    const sheet = screen.getByRole("dialog");
    expect(sheet).toHaveTextContent(topOffCopy.strip.open("59"));
    expect(sheet).toHaveTextContent(topOffCopy.commit.cancel);
  });

  it("reserves nothing at the page foot and leaves the dock alone while it is open", async () => {
    await openList();
    expect(screen.queryByTestId("top-off-bar-reserve")).toBeNull();
    expect(screen.getByTestId("quick-add-dock")).not.toHaveClass("max-md:hidden");
  });

  it("closes from its own close and leaves nothing behind", async () => {
    await openList();
    await act(async () => {
      screen.getByLabelText(topOffCopy.strip.close).click();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("quick-add-dock")).not.toHaveClass("max-md:hidden");
  });
});

describe("Tab bar", () => {
  it("is held to the height every other surface reserves for it", () => {
    render(<TabBar locked={false} />);
    const bar = screen.getByRole("navigation", { name: "Primary" });

    // Sized by its contents the bar measured about 61px against the 80px four
    // separate places reserved, and the overshoot showed as a band of scrolling
    // content above it. A fixed height makes the reservation exact.
    expect(bar).toHaveClass("h-[var(--tabbar-h)]");
  });
});
