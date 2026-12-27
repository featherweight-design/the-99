import { chooseRefusal, shortReason, type V2RunReport, type ValidationReport } from "../validate";
import type { V2List, V2Report } from "./engine";

/**
 * What a v2 run stores about itself (spec §8), pure. `v2StartReport` is written with the pending row, so the
 * same-request check (G4) and the wait's per-list progress have a home from the first moment; `v2Outcome` turns the
 * engine's report into the run's final row and how its unit settles (`charge.ts`, plan P4).
 */

export function v2StartReport(args: {
  requestHash: string; restrictions: V2RunReport["restrictions"]; hadRequest: boolean; focus?: string; hadDescription?: boolean; maybeIds?: readonly string[];
  toward?: V2RunReport["toward"];
}): ValidationReport {
  return {
    askedCount: 0, survivedCount: 0, keptCount: 0, hadNotes: args.hadRequest,
    ...(args.hadDescription !== undefined ? { hadDescription: args.hadDescription } : {}),
    ...(args.focus ? { focus: args.focus } : {}),
    v2: {
      requestHash: args.requestHash,
      restrictions: { ...args.restrictions, sets: [...args.restrictions.sets] },
      ...(args.toward ? { toward: args.toward } : {}),
      in: { add: false, cut: false },
      refilling: { add: false, cut: false },
      ...(args.maybeIds ? { maybeIds: [...args.maybeIds] } : {}),
    },
  };
}

/** The report of a run that could not read its Maybeboard's cards: it claims nothing about them. */
export function withoutMaybe(start: ValidationReport): ValidationReport {
  if (!start.v2?.maybeIds) return start;
  const { maybeIds: _unread, ...v2 } = start.v2;
  return { ...start, v2 };
}

/** The restriction that bound a short list; an exhausted owned shortlist is the owned limit, whatever the drops say. */
const short = (list: V2List) => (list.kept.length < list.target ? (list.poolExhausted ? "notOwned" : shortReason(list.drops)) : null);

export function v2Outcome(report: V2Report, start: ValidationReport, capCents: number | null): {
  outcome: { status: "ok" } | { status: "failed"; errorClass: "ungrounded" };
  validationReport: ValidationReport;
  settleAs: "spent" | "refunded";
  /** Why it was given back: found nothing (`misses.ts` counts these), or failed. Null when it was not. */
  refundReason: "nothing_valid" | "failed" | null;
  /** The credits to charge, when fewer than the run reserved. */
  chargeUnits?: number;
} {
  const { additions, cuts, charge } = report;
  const drops = [...additions.drops, ...cuts.drops];
  const kept = additions.kept.length + cuts.kept.length;
  const empty = additions.kept.length === 0;
  const refunded = charge.outcome === "refunded";
  const cutCall = report.calls.find((c) => c.stage === "cuts");
  const v2: V2RunReport = {
    ...start.v2!,
    ...(cutCall ? { cutAsk: cutCall.ask } : {}),
    in: { add: true, cut: true },
    refilling: { add: false, cut: false },
    callCount: report.callCount,
    refilled: { add: additions.refilled, cut: cuts.refilled },
    underProduced: { add: additions.underProduced, cut: cuts.underProduced },
    target: { add: additions.target, cut: cuts.target },
    shortReason: { add: short(additions), cut: short(cuts) },
    ...(additions.poolExhausted ? { poolExhausted: true as const } : {}),
    cutsFailed: report.cutsFailed,
    budgetReached: report.budgetReached,
    ...(report.reworded > 0 ? { reworded: report.reworded } : {}),
    ...(report.mended.length > 0 ? { mended: report.mended } : {}),
    charge,
    // Why these cards: the engine checked it against both final lists (`checkWhy` in `v2/why.ts`); a run with none stores none.
    ...(report.why ? { why: report.why } : {}),
  };
  return {
    outcome: empty ? { status: "failed", errorClass: "ungrounded" } : { status: "ok" },
    validationReport: {
      ...start,
      askedCount: report.calls.reduce((n, c) => n + c.ask, 0),
      survivedCount: kept,
      keptCount: kept,
      drops,
      ...(report.strippedCites > 0 ? { strippedCites: report.strippedCites } : {}),
      ...(refunded && !empty ? { refunded: true as const } : {}),
      ...(empty ? { refusal: chooseRefusal(drops, capCents) } : {}),
      v2,
    },
    settleAs: refunded ? "refunded" : "spent",
    refundReason: charge.outcome === "refunded" ? (charge.why === "cutsFailed" ? "failed" : "nothing_valid") : null,
    ...(charge.outcome === "spent" && charge.units !== undefined ? { chargeUnits: charge.units } : {}),
  };
}
