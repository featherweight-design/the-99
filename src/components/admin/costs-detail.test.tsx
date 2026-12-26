// Money › Breakdown's blocks (admin redesign C3, D3–D5), drawn from real summaries and details, including STATES C3
// (a month with no runs draws no table, the keys still drawn). Label runs and eval ledgers were cut from the page.
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { costDetail, type CallRow, type DetailRows, type LabelRunRow } from "../../lib/admin/costs-detail-rule";
import { costSummary, type CostRows } from "../../lib/admin/costs-rule";
import { usdToMicro } from "../../lib/model/spend-rule";
import { adminCopy } from "../../lib/copy/admin";

vi.mock("../../app/admin/actions", () => ({ setOrgCap: vi.fn(), setAccountCap: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/money" }));

const { CostsView } = await import("./costs-view");
const { segWidths } = await import("./costs-detail");

const OCT = { year: 2026, month: 9 };
const NOW = new Date("2026-10-11T15:00:00Z");
let n = 0;
const call = (over: Partial<CallRow>): CallRow => ({
  id: `c${++n}`, userId: "user_hugh", feature: "tuning", origin: "player", status: "spent", model: "claude-sonnet-5", micro: 40_000, createdAt: new Date("2026-10-06T10:00:00Z"), ...over,
});
const labelRun: LabelRunRow = {
  runId: "backfill-2026-10-03", model: "claude-sonnet-4-5", batches: 2677, collected: 2677, open: 0, expired: 0, inTokens: 13_862_095, outTokens: 5_157_552, cacheWriteTokens: 0, cacheReadTokens: 0, firstAt: new Date("2026-10-03T07:20:15Z"),
};
const settledLedger = { file: "ledger.jsonl", entries: [{ at: "2026-09-24T06:03:01Z", usd: 0.229259, requests: 12 }] };

function draw(detailRows: Partial<DetailRows>, opts: { env?: "staging" | "production"; month?: typeof OCT; viewerId?: string } = {}) {
  const month = opts.month ?? OCT;
  const d = costDetail({ calls: [], parts: [], labelRuns: [], ledgers: [settledLedger], ...detailRows }, month);
  // The core's day rows from the same calls, as `loadCosts` reads them.
  const days = (detailRows.calls ?? []).map((c) => ({ day: c.createdAt.getUTCDate(), origin: c.origin, runs: 1, micro: c.micro ?? 0 }));
  const rows: CostRows = {
    days, playerAccounts: 1, ownerMicro: 0, ownerShareMicro: usdToMicro(5), previous: { runs: 0, micro: 0 }, settings: {}, anthropic: { ok: false, kind: "no_key" },
    outside: { batchMicro: d.series.labels - d.labelCallsMicro, evalsMicro: d.series.evals, labelCallsMicro: d.labelCallsMicro, labelsIncomplete: d.labelsIncomplete, evalsUnreadable: d.ledgersUnreadable.length > 0 },
  };
  return render(<CostsView s={costSummary(rows, month, NOW)} detail={d} names={{ user_hugh: "Hugh H." }} viewerId={opts.viewerId} env={opts.env} month={month} current={OCT} part="breakdown" />);
}

const headings = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

describe("CostsDetail, a month with runs", () => {
  const calls = [
    call({ micro: 39_000 }),
    call({ status: "refunded", micro: 50_000 }),
    call({ feature: "intake", model: "claude-haiku-5-5+claude-sonnet-5-5", micro: 22_000 }),
    call({ feature: "synopsis", origin: "system", model: "claude-sonnet-5-5", micro: 60_000, userId: "system" }),
  ];

  it("draws every block in the canvas's order, with no label runs or eval ledgers", () => {
    draw({ calls, labelRuns: [labelRun] });
    expect(headings()).toEqual([
      adminCopy.costs.byModel, adminCopy.costs.keys.title, adminCopy.costs.byFeature, adminCopy.costs.split,
      adminCopy.costs.perAccount, adminCopy.costs.refunds, adminCopy.costs.reserved,
    ]);
  });

  it("names a composite model as one, with its parts written out", () => {
    const { container } = draw({ calls });
    const composite = container.querySelector('[data-model="claude-haiku-5-5+claude-sonnet-5-5"]') as HTMLElement;
    expect(composite).toHaveTextContent(adminCopy.costs.modelSub.composite);
    expect(composite).toHaveTextContent("Haiku 5.5 + Sonnet 5.5");
  });

  it("ranks By feature biggest first, each with its model chip and labelled runs, average and p90", () => {
    const { container } = draw({ calls });
    const table = screen.getByRole("table", { name: adminCopy.costs.byFeature });
    const rows = [...table.querySelectorAll<HTMLElement>("[data-feature]")];
    // The desktop Month cell is the row's last child; its figure is the feature's spend.
    const figs = rows.map((r) => Number((r.lastElementChild!.textContent ?? "").replace(/^\$/, "")));
    expect(figs.length).toBeGreaterThan(1);
    expect(figs.every((f) => Number.isFinite(f))).toBe(true);
    expect(figs).toEqual([...figs].sort((a, b) => b - a));
    const intake = container.querySelector<HTMLElement>('[data-feature="intake"]')!;
    expect(within(intake).getAllByText("Haiku 5.5 + Sonnet 5.5").length).toBeGreaterThan(0);
    const h = adminCopy.costs.featureHead;
    for (const label of [h.runs, h.perRun, h.p90]) expect(within(intake).getByText(label)).toBeInTheDocument();
    expect(within(table).getByText(adminCopy.costs.callsRow)).toBeInTheDocument();
  });

  it("draws the split with its three series", () => {
    const { container } = draw({ calls, labelRuns: [labelRun] });
    expect([...container.querySelectorAll("[data-series]")].map((el) => el.getAttribute("data-series"))).toEqual(["player", "labels", "rewrites"]);
    expect(container.querySelector('[data-series="labels"]')).toHaveTextContent("$59.48");
  });

  it("lists refunds as a row per feature, with the rule below", () => {
    draw({ calls });
    const refunds = screen.getByRole("table", { name: adminCopy.costs.refunds });
    expect(within(refunds).getAllByRole("row")).toHaveLength(1);
    expect(within(refunds).getByText("$0.050")).toBeInTheDocument();
    expect(screen.getByText(adminCopy.costs.refundsRule)).toBeInTheDocument();
  });

  it("says no runs were refunded when none were", () => {
    draw({ calls: [call({ micro: 39_000 })] });
    expect(screen.getByText(adminCopy.costs.noRefunds)).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: adminCopy.costs.refunds })).toBeNull();
  });

  it("holds each feature's mean against its reservation", () => {
    const { container } = draw({ calls });
    expect(container.querySelector('[data-feature="tuning"]:not([role=row])')).toHaveTextContent(/\$0\.045 of \$0\.\d{3}/);
    expect(container.querySelector('[data-feature="proposed_cuts"]:not([role=row])')).toHaveTextContent(adminCopy.costs.noPress);
  });

  it("says a run with no cost yet is a run, not none", () => {
    const { container } = draw({ calls: [...calls, call({ feature: "proposed_cuts", status: "reserved", micro: null })] });
    expect(container.querySelector('[data-feature="proposed_cuts"]:not([role=row])')).toHaveTextContent("1 run, none priced yet");
  });

  it("marks label figures so far while chunks are still collecting, and draws no share of a floor", () => {
    const { container } = draw({ calls, labelRuns: [{ ...labelRun, batches: 2678, open: 1 }] });
    expect(container.querySelector('[data-series="labels"]')).toHaveTextContent("$59.48 so far");
    expect(container.querySelector('[data-model="claude-sonnet-4-5"]')).toHaveTextContent(adminCopy.costs.labelsPartial);
    expect(container.querySelector('[data-model="claude-sonnet-4-5"]')?.textContent).toContain("—");
    expect(container.querySelector('[data-series="player"]')?.textContent).not.toMatch(/\d%/);
    expect(screen.getByText(/^System is at least [\d.]+% of October, with some of its spend not in yet\.$/)).toBeInTheDocument();
  });

  it("lists accounts by masked name, never the Clerk id (Admin R3, C5)", () => {
    draw({ calls, labelRuns: [labelRun] });
    const accounts = screen.getByRole("table", { name: adminCopy.costs.perAccount });
    expect(within(accounts).getByText("Hugh H.")).toBeInTheDocument();
    expect(within(accounts).queryByText("user_hugh")).toBeNull();
    expect(within(accounts).queryByText("system")).toBeNull();
  });

  it("reads an unpriceable model's spend as not priced in By model, never $0", () => {
    const { container } = draw({ calls, labelRuns: [{ ...labelRun, model: "claude-haiku-5-5" }] });
    const row = container.querySelector('[data-model="claude-haiku-5-5"]') as HTMLElement;
    expect(row).toHaveTextContent(adminCopy.costs.unpriced);
    expect(row).not.toHaveTextContent("$0.00");
  });

  it("names the viewer's own row You", () => {
    draw({ calls, labelRuns: [labelRun] }, { viewerId: "user_hugh" });
    expect(within(screen.getByRole("table", { name: adminCopy.costs.perAccount })).getByText("You")).toBeInTheDocument();
  });

  it("counts credits in the singular and the plural", () => {
    const { container } = draw({ calls: [call({ userId: "user_one" }), call({ userId: "user_two" }), call({ userId: "user_two" })] });
    const metas = [...container.querySelectorAll(".md\\:hidden span.font-mono")].map((el) => el.textContent);
    expect(metas).toContain("1 run · 1 credit used");
    expect(metas).toContain("2 runs · 2 credits used");
  });

  it("says how many of an account's runs gave their credits back, and what they cost", () => {
    const { container } = draw({ calls: [call({ userId: "user_one", status: "refunded", micro: 110_000 }), call({ userId: "user_one" })] });
    const metas = [...container.querySelectorAll(".md\\:hidden span.font-mono")].map((el) => el.textContent);
    expect(metas).toContain(adminCopy.costs.accountMeta(2, 1, 1, "$0.110"));
    const table = screen.getByRole("table", { name: adminCopy.costs.perAccount });
    expect(within(table).getByRole("columnheader", { name: adminCopy.costs.accountHead.returned })).toBeInTheDocument();
  });

  it("spaces the split legend 28px between its columns", () => {
    const { container } = draw({ calls });
    expect(container.querySelector('[data-series="player"]')?.parentElement?.className).toContain("gap-x-[28px]");
  });
});

describe("CostsDetail, the split headline", () => {
  it("never rounds a sliver of player spend away into 100% system", () => {
    draw({ calls: [call({ micro: 2_000 }), call({ feature: "synopsis", origin: "system", userId: "system", micro: 998_000 })], ledgers: [] });
    expect(screen.getByText("System is 99.8% of October.")).toBeInTheDocument();
  });

  it("keeps even a hundredth of a percent off the endpoint, so the segment drawn is not contradicted", () => {
    draw({ calls: [call({ micro: 100 }), call({ feature: "synopsis", origin: "system", userId: "system", micro: 999_900 })], ledgers: [] });
    expect(screen.getByText("System is 99.9% of October.")).toBeInTheDocument();
  });

  it("rounds a floor down, never up past what is known", () => {
    // 95.06% known, with a label run still collecting: at least 95.0%, never the rounded-up 95.1%.
    draw({ calls: [call({ micro: 49_400 }), call({ feature: "synopsis", origin: "system", userId: "system", micro: 950_600 })], ledgers: [], labelRuns: [{ ...labelRun, batches: 1, collected: 0, open: 1, inTokens: 0, outTokens: 0 }] });
    expect(screen.getByText("System is at least 95.0% of October, with some of its spend not in yet.")).toBeInTheDocument();
  });
});

describe("CostsDetail, a month with no runs (C3)", () => {
  it("says so and draws only the keys", () => {
    draw({ calls: [] });
    expect(headings()).toEqual([adminCopy.costs.keys.title]);
    expect(screen.getByText(adminCopy.costs.empty("October 2026"))).toBeInTheDocument();
  });
});

describe("segWidths", () => {
  it("keeps every sliver and never draws a full stack wider than 100%", () => {
    // 0.2% + 98.8% + 0.5% + 0.5%, with a 0.8% minimum.
    const w = segWidths([2, 988, 5, 5], 1000, 0.8);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
    expect(w[0]).toBe(0.8);
    expect(w[2]).toBe(0.8);
    expect(w[3]).toBe(0.8);
  });

  it("leaves shares alone when the slivers fit", () => {
    expect(segWidths([500, 300], 1000, 0.8)).toEqual([50, 30]);
  });
});
