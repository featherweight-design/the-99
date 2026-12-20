import type { ModelErrorClass, ModelOutcome } from "../../model/client";
import { upgradeChargeFor, type UpgradeCharge } from "./charge";
import { MAX_SWAPS, MIN_SWAPS, REPAIR_MAX_TOKENS, UPGRADE_CALL_DEADLINE_MS, UPGRADE_MAX_TOKENS } from "./constants";
import { buildRepairPrompt, buildUpgradePrompt, planOf, type UpgradeInput, type UpgradeReply } from "./prompt";
import { buyTotalCents, validateUpgrade, type DeckEntry, type PoolEntry, type UpgradeDrop, type UpgradePair } from "./validate";

/**
 * One upgrade run: ONE model call, checked in code, and ONE repair call only when the checked answer falls short of
 * `MIN_SWAPS`. Model-agnostic, as `runV2` is: the caller injects `callModel`, so this holds the order of the calls and what
 * each answer must pass, and nothing about transport, the ledger or the database. The bracket after is the caller's to
 * compute from the post-swap list (the model's own claim was unchecked in 19 of 19 measured runs).
 */

export type UpgradeCallRequest = {
  stage: "first" | "repair";
  system: string;
  user: string;
  maxTokens: number;
  deadlineMs: number;
};
export type UpgradeCallModel = (req: UpgradeCallRequest) => Promise<ModelOutcome<UpgradeReply>>;

export type UpgradeRunReport = {
  pairs: UpgradePair[];
  drops: UpgradeDrop[];
  buyTotalCents: number;
  /** Calls made: 1, or 2 with the repair. */
  calls: 1 | 2;
  /** The error class of a call that failed: the first (no repair is made, no pairs) or the repair (the first answer's pairs are kept). Read `charge` and `pairs`, not this, to decide what to show. */
  failed: ModelErrorClass | null;
  charge: UpgradeCharge;
  /** Guided build: the first answer's game plan (`planOf`), null when it had none or the input did not ask. */
  plan: string[] | null;
};

export async function runUpgrade(args: {
  input: UpgradeInput;
  deck: readonly DeckEntry[];
  pool: readonly PoolEntry[];
  callModel: UpgradeCallModel;
  /** Drops the pairs that break the chosen bracket (`holdBracket`); absent, nothing is held. Runs after each validation, so a drop is repaired like any other. */
  hold?: (pairs: UpgradePair[]) => Promise<{ kept: UpgradePair[]; drops: UpgradeDrop[] }>;
  /** What the pairs still lack of the player's bracket (`shortfall`): null when the deck plays at it. Absent, no bracket is required. */
  reach?: (pairs: UpgradePair[]) => Promise<{ note: string } | null>;
  /** Guided build: cards no swap may cut, and the most the adds may cost in all. Both absent for an Upgrade run. */
  kept?: ReadonlySet<string>;
  budgetCents?: number | null;
}): Promise<UpgradeRunReport> {
  const { input, deck, pool, callModel, hold, reach, kept, budgetCents } = args;
  const check = async (swaps: Parameters<typeof validateUpgrade>[0], already: readonly UpgradePair[]) => {
    const v = validateUpgrade(swaps, { deck, pool, already, kept, budgetCents });
    if (!hold) return v;
    const held = await hold([...already, ...v.kept]);
    // The accepted pairs were held when they were accepted; only this answer's own can fall, and only theirs are reported.
    const fallen = new Set(v.kept.filter((p) => !held.kept.some((k) => k.addId === p.addId)).map((p) => p.addId));
    const reported = held.drops.filter((d) => v.kept.some((p) => fallen.has(p.addId) && p.position === d.position));
    return { ...v, kept: v.kept.filter((p) => !fallen.has(p.addId)), drops: [...v.drops, ...reported] };
  };
  let plan: string[] | null = null;
  const done = (pairs: UpgradePair[], drops: UpgradeDrop[], calls: 1 | 2, failed: ModelErrorClass | null, missed = false): UpgradeRunReport => ({
    pairs, drops, buyTotalCents: buyTotalCents(pairs), calls, failed, plan,
    charge: upgradeChargeFor({ failed: failed !== null && pairs.length === 0, kept: pairs.length, missed }),
  });

  const first = await callModel({ stage: "first", ...buildUpgradePrompt(input), maxTokens: UPGRADE_MAX_TOKENS, deadlineMs: UPGRADE_CALL_DEADLINE_MS });
  if (!first.ok) return done([], [], 1, first.errorClass);
  if (input.plan) plan = planOf(first.value);
  const one = await check(first.value.swaps, []);
  const lacks = reach && one.kept.length > 0 ? await reach(one.kept) : null;
  if (one.kept.length >= MIN_SWAPS && !lacks) return done(one.kept, one.drops, 1, null);
  // No room left to add the missing cards: the answer cannot land the bracket, and a repair could only ask for nothing.
  if (one.kept.length >= MAX_SWAPS) return done(one.kept, one.drops, 1, null, lacks !== null);

  const repair = await callModel({ stage: "repair", ...buildRepairPrompt(input, one.kept, one.drops, lacks?.note), maxTokens: REPAIR_MAX_TOKENS, deadlineMs: UPGRADE_CALL_DEADLINE_MS });
  // A failed repair keeps the first answer's kept pairs; the charge rule then judges them (short is refunded).
  if (!repair.ok) return done(one.kept, one.drops, 2, repair.errorClass, lacks !== null);
  const two = await check(repair.value.swaps, one.kept);
  const all = [...one.kept, ...two.kept];
  const stillLacks = reach && all.length > 0 ? await reach(all) : null;
  return done(all, [...one.drops, ...two.drops], 2, null, stillLacks !== null);
}
