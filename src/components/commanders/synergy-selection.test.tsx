import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  CommanderBuildDock,
  SynergySelection,
  SynergySelectionProvider,
  useSynergySelection,
} from "./synergy-selection";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import { synergyCopy } from "../../lib/copy/synergy-discovery";
import { MAX_SELECTION } from "../../lib/decks/selection-param";
import type { SynergyCard } from "../../lib/commanders/synergy-cards";

const owned = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ oracleId: `o${i}`, owned: true }));
const unowned = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ oracleId: `u${i}`, owned: false }));

const synergyCard = (id: string): SynergyCard => ({
  oracleId: id,
  name: id,
  typeLine: "Creature — Human",
  facet: "creature",
  inclusionPct: null,
  synergyPts: null,
  imageUri: null,
  owned: true,
  committedTo: null, availability: null, price: null,
  manaCost: null,
});
const synergyCards = (n: number): SynergyCard[] =>
  Array.from({ length: n }, (_, i) => synergyCard(`o${i}`));

// The provider's own bound, exercised through a probe rather than through the
// panel: 100 rows of UI to prove an arithmetic rule is a slower test that
// asserts less. `sanitizeSelection` drops everything past MAX_SELECTION, so a
// picker that let the set grow past it would show a count and promise the build
// silently cannot keep.
describe("SynergySelectionProvider — the picker honours the build's bound", () => {
  function Probe() {
    const { selected, toggle } = useSynergySelection();
    return (
      <>
        <span data-testid="count">{selected.size}</span>
        <button type="button" onClick={() => toggle(`o${selected.size}`)}>add</button>
        <button type="button" onClick={() => toggle("o0")}>remove first</button>
      </>
    );
  }

  const mountProbe = () =>
    render(
      <SynergySelectionProvider>
        <Probe />
      </SynergySelectionProvider>,
    );

  it("refuses a pick past MAX_SELECTION and keeps removal working", () => {
    mountProbe();
    const add = screen.getByText("add");
    for (let i = 0; i < MAX_SELECTION + 5; i += 1) fireEvent.click(add);
    expect(screen.getByTestId("count")).toHaveTextContent(String(MAX_SELECTION));

    fireEvent.click(screen.getByText("remove first"));
    expect(screen.getByTestId("count")).toHaveTextContent(String(MAX_SELECTION - 1));
  });
});

describe("SynergySelection", () => {
  it("renders nothing at zero selection so the locked promise stands alone", () => {
    const { container } = render(
      <SynergySelection selectedCards={[]} onClear={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("says where the picks go, and promises nothing about how the rest is built", () => {
    render(<SynergySelection selectedCards={owned(7)} onClear={() => {}} />);
    expect(screen.getByText(guidedBuildCopy.commander.picks(7))).toBeInTheDocument();
    expect(screen.queryByText(/We.ll fill/)).not.toBeInTheDocument();
  });

  it("names the unowned cards in the selection", () => {
    render(
      <SynergySelection
        selectedCards={[...owned(5), ...unowned(2)]}
        onClear={() => {}}
       
      />,
    );
    expect(screen.getByText(synergyCopy.select.promiseUnowned("2"))).toBeInTheDocument();
  });

  it("clears the selection", () => {
    const onClear = vi.fn();
    render(<SynergySelection selectedCards={owned(3)} onClear={onClear} />);
    fireEvent.click(screen.getByRole("button", { name: synergyCopy.select.clearAria("3") }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});

// The phone's docked Start a deck (pinned Start a deck R1, S1–S5): its summary line in each state, the press carrying
// the picks, and the height it reserves.
describe("CommanderBuildDock", () => {
  const SUMMARY = "Thranduil, the Elvenking · Sultai";
  const cards = [...synergyCards(3), { ...synergyCard("u0"), owned: false }, { ...synergyCard("u1"), owned: false }];

  function Picker({ ids }: { ids: string[] }) {
    const { toggle } = useSynergySelection();
    return <button type="button" onClick={() => ids.forEach(toggle)}>pick</button>;
  }
  const renderDock = (ids: string[] = []) =>
    render(
      <SynergySelectionProvider>
        <Picker ids={ids} />
        <CommanderBuildDock oracleId="cmd" cards={cards} summary={SUMMARY} />
      </SynergySelectionProvider>,
    );
  const press = () => screen.getByRole("link", { name: /Start a deck/ });

  it("names the commander before any pick, with no Clear and no unowned line", () => {
    renderDock();
    expect(screen.getByText(SUMMARY)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Clear all/ })).toBeNull();
    expect(press().getAttribute("href")).toBe("/decks?commander=cmd");
  });

  it("swaps to where the picks go, with Clear on the same line, and carries them in the href", () => {
    renderDock(["o0", "o1"]);
    fireEvent.click(screen.getByRole("button", { name: "pick" }));
    expect(screen.queryByText(SUMMARY)).toBeNull();
    expect(screen.getByText(guidedBuildCopy.commander.picks(2))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: synergyCopy.select.clearAria("2") })).toBeInTheDocument();
    expect(screen.queryByText(synergyCopy.select.promiseUnowned("1"))).toBeNull();
    const href = new URL(press().getAttribute("href")!, "http://x");
    expect(href.searchParams.get("select")?.split(",").sort()).toEqual(["o0", "o1"]);
  });

  it("adds the unowned line only when a pick is not owned", () => {
    renderDock(["o0", "u0", "u1"]);
    fireEvent.click(screen.getByRole("button", { name: "pick" }));
    expect(screen.getByText(synergyCopy.select.promiseUnowned("2"))).toBeInTheDocument();
  });

  it("Clear from the keyboard empties the picks and rings the press", () => {
    renderDock(["o0"]);
    fireEvent.click(screen.getByRole("button", { name: "pick" }));
    // A keyboard activation is a click with detail 0.
    fireEvent.click(screen.getByRole("button", { name: synergyCopy.select.clearAria("1") }), { detail: 0 });
    expect(screen.getByText(SUMMARY)).toBeInTheDocument();
    expect(document.activeElement).toBe(press());
    expect(press().dataset.ring).toBe("");
  });

  it("Clear by tap hands focus to the press without the ring", () => {
    renderDock(["o0"]);
    fireEvent.click(screen.getByRole("button", { name: "pick" }));
    fireEvent.click(screen.getByRole("button", { name: synergyCopy.select.clearAria("1") }), { detail: 1 });
    expect(document.activeElement).toBe(press());
    expect(press().dataset.ring).toBeUndefined();
  });

  it("reserves nothing and publishes no clearance while it is not fixed, whatever its height", () => {
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ height: 78 } as DOMRect);
    try {
      renderDock();
      expect(screen.getByTestId("commander-dock-reserve").style.height).toBe("0px");
      expect(document.documentElement.style.getPropertyValue("--dock-h")).toBe("0px");
    } finally {
      rect.mockRestore();
    }
  });

  it("reserves its own height in flow, and publishes it as --dock-h, while fixed", () => {
    const real = window.getComputedStyle;
    const spy = vi.spyOn(window, "getComputedStyle").mockImplementation((el, p) => {
      const cs = real(el, p);
      if ((el as HTMLElement).dataset?.testid === "commander-build-dock") return { ...cs, position: "fixed" } as CSSStyleDeclaration;
      return cs;
    });
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ height: 78 } as DOMRect);
    try {
      renderDock();
      expect(screen.getByTestId("commander-dock-reserve").style.height).toBe("78px");
      expect(document.documentElement.style.getPropertyValue("--dock-h")).toBe("78px");
    } finally {
      spy.mockRestore();
      rect.mockRestore();
    }
  });
});

// The live-region test must assert against CommanderDetail itself, not the
// announcer in isolation: only a real render of detail.tsx can prove the
// announcer is placed correctly in the page tree. A test that mounts the
// announcer directly is a tautology — it always finds exactly one because it
// always mounts exactly one, regardless of what detail.tsx does.
// CoverageSection refreshes the route after a recovered retry, so the whole
// detail tree needs a router even where no test clicks Retry.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// The page's Hide control calls these server actions; mocked so no render here reaches a database.
vi.mock("../../app/commanders/actions", () => ({
  hideCommanderAction: vi.fn(async () => true),
  unhideCommanderAction: vi.fn(async () => true),
}));

import { CommanderDetail } from "./detail";
import type { CommanderDetailScore } from "../../lib/recs/recommend";

function detailCommander(): CommanderDetailScore {
  return {
    oracleId: "oracle-1",
    roleBasis: "classifier",
    roleTargets: { of: "flat", targets: { ramp: 10, draw: 10, removal: 8, wipes: 3 } },
    name: "Krenko, Mob Boss",
    colorIdentity: ["R"],
    imageUri: null,
    artCropUri: null,
    typeLine: "Legendary Creature — Goblin Warrior",
    oracleText: "Tap: Create X 1/1 red Goblin creature tokens.",
    manaCost: "{2}{R}{R}",
    colorPoolSize: 120,
    edhrecOwnedCount: 40,
    edhrecTotal: 100,
    roleCounts: { ramp: 4, draw: 3, removal: 5, wipes: 1 },
    roleGaps: [],
    roleCards: { ramp: [], draw: [], removal: [], wipes: [] },
    overlapOwned: [], overlapOwnedIds: [],
    fitPool: 12,
    fitRoles: 8,
    fitSynergy: 24,
    score: 44,
    measurableTotal: 100,
    rankScore: 44,
    slug: "krenko-mob-boss",
    synergyState: "ok",
    committedSupport: { count: 0, topDeck: null },
  };
}

describe("SelectableLiveAnnouncer — placement in CommanderDetail", () => {
  it("renders exactly one ARIA live region in the full CommanderDetail tree", () => {
    // Assert against the page component, not the announcer in isolation.
    // Deleting the announcer from detail.tsx, or moving it inside a breakpoint
    // container and duplicating it, will fail this assertion — the isolated test
    // above cannot see either of those regressions.
    const { container } = render(
      <CommanderDetail hidden={false}
        commander={detailCommander()}
        rank={1}
        isBestFit
        synergyCards={synergyCards(3)}
        newestAsOf={null}
       avail="all"/>,
    );
    // The SelectableLiveAnnouncer renders a <span>; other providers in the tree
    // (e.g. CardDetailProvider) render <div> live regions. Querying for the span
    // form isolates the announcer from siblings.
    const regions = container.querySelectorAll('span[aria-live="polite"]');
    expect(regions).toHaveLength(1);
    expect(regions[0]).toHaveClass("sr-only");
  });
});
