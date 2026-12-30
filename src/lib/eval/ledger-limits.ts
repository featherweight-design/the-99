/**
 * Each committed eval ledger's limits, keyed by its file under `docs/superpowers/eval/`. ONE
 * source: every eval script and probe that guards a ledger imports its numbers from here, so a
 * reader of this table (the admin's Costs page is the planned one) can never print a limit the
 * scripts stopped enforcing.
 *
 * `hardCapUsd` is the line a send is refused at. `askAtUsd` is where a script stops and asks
 * before spending more; null when that ledger's script has no ask line, only the hard cap.
 * Client-safe: plain data, no imports.
 */
export type LedgerLimits = { readonly hardCapUsd: number; readonly askAtUsd: number | null };

export const LEDGER_LIMITS = {
  /** The original campaign (`scripts/eval/lib/ledger.mts`, the lane brief). */
  "ledger.jsonl": { hardCapUsd: 25, askAtUsd: 15 },
  /** The Overview accuracy line (plan 2026-10-10, Hugh's $15 cap; `corpus.mts`). */
  "ledger-overview-accuracy.jsonl": { hardCapUsd: 15, askAtUsd: 11 },
  /** Tuning lists (Hugh 2026-10-10; `tuning-lists.mts`). */
  "ledger-tuning-lists.jsonl": { hardCapUsd: 3, askAtUsd: 2.5 },
  /** Strategy focus PR 4a: Suggested changes with and without the focus line, $3 (d9, 2026-10-22). */
  "ledger-strategy-focus.jsonl": { hardCapUsd: 3, askAtUsd: 2.5 },
  /** Cuts (`cuts-model.mts`, `cuts-blind.mts`). `cuts-plan.mts` keeps a per-task `--cap` of its own. */
  "ledger-cuts.jsonl": { hardCapUsd: 15, askAtUsd: 10 },
  /** Model tiering (2026-10-12): Suggested changes on three models, $2 for the arm set (`tuning-model-arms.mts`). */
  "ledger-model-tiering-tuning.jsonl": { hardCapUsd: 2, askAtUsd: 1.6 },
  /** Model tiering: Proposed cuts on three models, $2 (`cuts-model.mts --ledger ledger-model-tiering-cuts`). */
  "ledger-model-tiering-cuts.jsonl": { hardCapUsd: 2, askAtUsd: 1.6 },
  /** Model switch follow-up (2026-10-12, Hugh's $1.50): the extra Proposed cuts trials, a second Suggested changes sample and the blind judge. */
  "ledger-model-switch.jsonl": { hardCapUsd: 1.5, askAtUsd: 1.3 },
  /** Help me choose (`intake-read.mts`): a hard cap, no ask line. */
  "ledger-help-me-choose.jsonl": { hardCapUsd: 5, askAtUsd: null },
  /** Find a deck (`fits-read.mts`): a hard cap, no ask line. */
  "ledger-find-a-deck.jsonl": { hardCapUsd: 2, askAtUsd: null },
  /** Suggested changes' count mechanism (`count-mechanism.mts`, Hugh's $15, 2026-10-27): a hard cap, no ask line. */
  "ledger-count-mechanism.jsonl": { hardCapUsd: 15, askAtUsd: null },
  /** Suggested changes v2's engine, M1 (`tuning-v2.mts`; Hugh's HARD $4, plan 2026-10-27): a hard cap, no ask line. */
  "ledger-tuning-v2.jsonl": { hardCapUsd: 4, askAtUsd: null },
  /** Suggested changes v2 refund and margin re-measure (`tuning-v2-refund.mts`, orchestrator 2026-11-02, spend pre-approved by Hugh): a HARD $5, no ask line. */
  "ledger-tuning-v2-refund.jsonl": { hardCapUsd: 5, askAtUsd: null },
  /** The Overview stage-shape test (`overview-stages.mts`, lane a6, 2026-10-29): $2 hard, raised to $2.75 by Hugh (2026-10-29) for the five precons he knows, then to $5 (2026-10-29) for the explained-once proof; ask at $1.50. */
  "ledger-overview-stages.jsonl": { hardCapUsd: 5, askAtUsd: 1.5 },
  /** The landing demo's stored outputs (`demo-generate.mjs`, plan 2026-11-08, Hugh's HARD cap, $5 then raised to $10 on 2026-11-08 for the second pass): each model tool pressed once through the app on the fictional fixture, no ask line. */
  "ledger-landing-demo.jsonl": { hardCapUsd: 10, askAtUsd: null },
  /**
   * Guided build v2's eval (`scripts/eval/guided/run.mts`, plan 2026-12-20): every arm and the baseline on one file. Hugh
   * pre-approved $60 and asked to be checked with before spend passes $40 (2026-12-20); he said to go on to the $60 for the
   * commander-read re-run (2026-12-20, 7:45 PM CT), and raised it to $65 to finish the final run's last five builds
   * (2026-12-21, decision card), then to $71 for the cost-trim arm (2026-12-21, decision card: up to $6); no ask line.
   */
  "ledger-guided-v2.jsonl": { hardCapUsd: 71, askAtUsd: null },
  /** Past requests rerun on two arms before a tuning change goes live (`tuning-compare.mts`, 2026-12-24): a hard cap, raised from $5 to $6, then to $6.86 for the plan's card text (2026-12-25), then by up to $3 over the $6.65 spent for clashing changes (2026-12-26), then by up to 50 cents over $9.45 for weak cuts (2026-12-27), then by up to $1.50 over $9.82 for a stronger first step (2026-12-27), then by up to $1 over $11.30 for runs of 1 to 4 swaps (2026-12-27), then by up to $1 over $11.82 for Find a deck's cuts (2026-12-28), then by up to $1 over $12.31 for two lighter versions of them (2026-12-28), then by up to $1 over $13.12 for its reasons and shorter notes (2026-12-28), then by up to $1 over $14.10 for stricter fits and checked comparisons (2026-12-30), each by Hugh on a decision card, no ask line. */
  "ledger-tuning-compare.jsonl": { hardCapUsd: 15.1, askAtUsd: null },
  /** Lowering model cost without losing quality (`ai-cost-*.mts`, 2026-12-25): the Overview's first drafts, Help me choose's lists and the second look share one hard $8, plus $1.50 over the $7.31 spent for whole Overviews (Hugh, 2026-12-26, decision card) and $0.60 over $8.68 for the brief correction (the same day, another card), no ask line. */
  "ledger-ai-cost.jsonl": { hardCapUsd: 9.28, askAtUsd: null },
} as const satisfies Record<string, LedgerLimits>;

export type LedgerFileName = keyof typeof LEDGER_LIMITS;

/** A ledger file's limits, or null for a file no script guards by name. */
export function ledgerLimits(file: string): LedgerLimits | null {
  return Object.hasOwn(LEDGER_LIMITS, file) ? LEDGER_LIMITS[file as LedgerFileName] : null;
}
