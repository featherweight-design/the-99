// `/commanders` draws the saved list (`lib/commanders/payload.ts`, which has its own test) and its empty states.
import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const seen = vi.hoisted(() => ({
  env: {} as Record<string, string>,
  candidateCount: 0,
  hiddenCount: 0,
}));
vi.mock("../../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../../../lib/flags/request", () => ({ requestFlags: async () => seen.env as NodeJS.ProcessEnv }));
vi.mock("../../../lib/home/summary", () => ({
  getCollectionStats: async () => ({ uniqueCards: 10 }),
  listRecentDecks: async () => [],
}));
vi.mock("../../../lib/commanders/avail-pref", () => ({ readCommandersAvail: async () => null }));
vi.mock("../../../lib/sets/lane-printed-in", () => ({
  loadCommanderPrintings: () => Promise.resolve(null),
  lanePrintedInFor: async () => null,
}));
vi.mock("../../../lib/themes/lane-themes", () => ({ laneThemesFor: async () => undefined }));
vi.mock("../../../lib/commanders/payload", () => ({
  loadRankingsPayload: async () => ({
    items: [], degraded: false, uniqueCardsRead: 10, candidateCount: seen.candidateCount,
    hiddenCount: seen.hiddenCount, freeRanking: null, availOk: true,
  }),
}));
vi.mock("../actions", () => ({ retryRecs: async () => {} }));

const { default: CommandersPage } = await import("./page");
const { CommandersView } = await import("../../../components/commanders/commanders-view");

// The page hands the view `firstRun` (no confirmed deck yet). Help me choose's door moved into the Commanders place head, so the page no longer passes the switch.
describe("/commanders' first-run flag", () => {
  it("passes firstRun and no Help me choose switch", async () => {
    seen.candidateCount = 3;
    const section = (await CommandersPage({ searchParams: Promise.resolve({}) })) as ReactElement<{ children: ReactElement }>;
    const el = section.props.children as ReactElement<{ helpMeChoose?: boolean; firstRun?: boolean }>;
    expect(el.type).toBe(CommandersView);
    expect(el.props.firstRun).toBe(true);
    expect(el.props.helpMeChoose).toBeUndefined();
    seen.candidateCount = 0;
  });
});

// Hide a commander, Edges state 11: a list the player emptied by hiding has candidates, all of them hidden,
// so it is the view's "Everything here is hidden" under its rack, not the page's no-candidates state.
describe("/commanders with every candidate hidden", () => {
  it("hands the view the hidden count instead of drawing no candidates", async () => {
    seen.candidateCount = 0;
    seen.hiddenCount = 3;
    const section = (await CommandersPage({ searchParams: Promise.resolve({}) })) as ReactElement<{ children: ReactElement }>;
    const el = section.props.children as ReactElement<{ hiddenCount?: number; candidateCount?: number }>;
    expect(el.type).toBe(CommandersView);
    expect(el.props.hiddenCount).toBe(3);
    expect(el.props.candidateCount).toBe(0);
    seen.hiddenCount = 0;
  });

  it("keeps the no-candidates state when nothing is hidden", async () => {
    seen.candidateCount = 0;
    const section = (await CommandersPage({ searchParams: Promise.resolve({}) })) as ReactElement<{ children: ReactElement }>;
    expect(section.props.children).not.toHaveProperty("type", CommandersView);
  });
});
