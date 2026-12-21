// Suggested changes v2's group heads (`n in the deck`) read the deck's own figures: a READ the shell hands the panel.
// (While the v2 switch lived this also pinned the same figures with it off, #2497; the switch retired 2026-12-21 and the
// shell defaults to v2, so the case is the shell as every deck page draws it.)
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import type { DeckDetail } from "../../lib/decks/read";
import { recommendedMix } from "../../lib/decks/mix";
import { groupLines } from "../../lib/tuning/v2/results";
import { v2Line } from "../../lib/tuning/v2/results-fixture";
import type { RunFigures } from "./suggested-changes-run";

vi.mock("../../app/decks/actions", () => ({
  createDeck: vi.fn(),
  getDeckSuggestions: vi.fn(async () => ({ suggestions: [], degraded: false })),
  addCardToDeck: vi.fn(),
  removeCardFromDeck: vi.fn(),
  deleteDeck: vi.fn(),
  renameDeck: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../../lib/notices/actions", () => ({ peekNotices: vi.fn(async () => null), openNotices: vi.fn(async () => null) }));

const seen = vi.hoisted(() => ({ hub: null as null | Record<string, unknown> }));
vi.mock("./tuning-hub", () => ({
  TuningHub: (p: Record<string, unknown>) => { seen.hub = p; return null; },
}));
// A reading held, so the Tuning tab hands Suggested changes its permits and the hub its panel (tool discovery B2).
vi.mock("./use-deck-profile", async (importActual) => {
  const actual = await importActual<typeof import("./use-deck-profile")>();
  const { deckProfile } = await import("./__fixtures__/deck-profile");
  const state = { kind: "ready" as const, profile: deckProfile(), analyzedAt: "2026-01-02T00:00:00.000Z", fresh: true, versionNumber: null };
  return { ...actual, useDeckProfile: () => ({ state, request: vi.fn(), peek: vi.fn(), peekSettled: true }) };
});
vi.mock("./synopsis-state", () => ({
  useDeckSynopsis: () => ({ view: { kind: "ready", state: {}, busy: false, current: true }, write: vi.fn(), retry: vi.fn() }),
}));

const { BuilderShell } = await import("./builder-shell");

const card = (id: string, quantity: number, cardTypeGroup: string) => ({
  oracleId: id, name: id, quantity, typeLine: cardTypeGroup, cardTypeGroup, role: "other" as const, owned: true,
});
const DECK = {
  id: "deck-1",
  name: "Korvold",
  createdAt: new Date("2026-01-01"),
  commander: {
    oracleId: "korvold", name: "Korvold, Fae-Cursed King", colorIdentity: ["B", "R", "G"],
    manaCost: "{2}{B}{R}{G}", typeLine: "Legendary Creature — Dragon Noble", oracleText: null, imageUri: null,
  },
  partner: null,
  cards: [card("a", 7, "Instants"), card("b", 5, "Instants"), card("c", 1, "Artifacts")],
  built: 13,
  ownedCount: 13,
  toBuyCount: 0,
  total: 13,
  unresolvedRows: [],
} as unknown as DeckDetail;

/** The props the shell hands Suggested changes' panel, with nothing set (v2 is the default). */
function panelProps(): { runFigures?: RunFigures; v2: unknown } {
  seen.hub = null;
  render(
    <BuilderShell mix={recommendedMix(null, false)} deck={DECK} suggestions={[]} degraded={false} firstRun={false}
      commanderIdentity={["B", "R", "G"]} arrivedFromImport={false} newestAsOf={null}
      initialView="tuning" />,
  );
  // Suggested changes mounts inside the Tuning hub's tile (its own switch is retired): the first tool the hub is handed.
  type Panel = ReactElement<{ runFigures?: RunFigures; v2: unknown }>;
  const hub = seen.hub as unknown as { tools: { tool: string; panel?: Panel | null }[] };
  const suggested = hub.tools.find((t) => t.tool === "suggested")!;
  return suggested.panel!.props;
}

/** The By type head's count a stored run's Instants group draws, as the run view reads it. */
const instantsHead = (figures: RunFigures | undefined) =>
  groupLines([v2Line("a0", "add")], "type", figures ?? { typeCounts: {}, roles: [] }, () => false)[0]!.have;

describe("BuilderShell: a stored v2 run's group heads", () => {
  it("hands the panel v2 and the deck's own figures", () => {
    const props = panelProps();
    expect(props.v2).not.toBeNull();
    expect(instantsHead(props.runFigures)).toBe(12);
  });
});
