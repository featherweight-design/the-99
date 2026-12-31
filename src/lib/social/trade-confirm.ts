/**
 * Trade confirm (plan `2026-12-04-trade-confirm`, handoff `design_handoff_the99_friend_trades/addendum-trade-confirm`):
 * each side of a `traded` trade writes its OWN collection once, at its own press, and can take it back from the toast.
 *
 * - The snapshot (`snapshotRoundQuery`) runs inside the Yes: every card on the answered round records the printing and
 *   finish of the GIVER's spare holding, so the receiver adds that printing and the giver removes that holding.
 * - Confirm adds what the friend gives (the snapshot's printing and finish; a trade answered before the snapshot existed
 *   adds the card's default printing, nonfoil) and removes what the reader gives: the snapshot's holding while the
 *   reader still owns it, else their highest-quantity, oldest holding of that card, and a card the reader no longer
 *   owns (or whose removal would short a deck) is skipped and named. ONE `applyCollectionChange` edit, ledger kind
 *   `trade`, source `trade:<id>`: one History entry (PR 2 titles it "Trade with <name>" at read time).
 * - The claim: the first statement stamps `<role>_confirm_history_id` (kept while unconfirmed), so a double press or a
 *   retry after a crash reuses one entry id and the ledger's own idempotency answers `alreadyApplied`.
 * - Undo is a revert of that entry (`revert`), then clears both columns, so the row returns to Update collection.
 *
 * Reads here are the reader's own collection and the trade's stored cards: no friend's data is read at confirm time, so
 * there is no cross-user read to join a grant on. The snapshot is the one cross-user read (the giver's holdings) and it
 * runs inside the Yes, where the live friendship is already locked and joined.
 */
import type { TradePrint } from "./trade-print";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { cards, collectionHistory, collectionItems, printings, sets, tradeCards, trades } from "../../db/schema";
import { applyCollectionChange, type EditRow } from "../collection/write";
import { isUuid } from "./rules";
import type { TradeRole } from "./trade-rules";
import { settleQuery } from "./trade-settle";
import { reportSurvived } from "../sentry/survived";
import { isFinish } from "../collection/key";
import { printingRefKey, resolvePrintings } from "../collection/catalog-read";
import { loadPrices } from "../decks/price-query";
import type { Store } from "../stores/rows";
import { loadHeldPrints, printCents, toTradePrint } from "./held-prints";
import { cleanSwaps, parsePrintKey, printKey, type PrintSwaps } from "./trade-rules";

export type ConfirmSkipped = { oracleId: string; name: string };
export type ConfirmOutcome =
  | { ok: true; added: number; removed: number; skipped: ConfirmSkipped[]; fallback: number }
  | { ok: false; reason: "gone" | "already" | "failed" };
export type UndoOutcome = { ok: true } | { ok: false; reason: "gone" | "failed" };

/**
 * The giver's spare holding of every card on one round that names none yet, written onto its `trade_cards` rows. An offer names
 * its printings as it is made (trade cards addendum), so this fills only a card from before that. The holding is the giver's
 * highest-quantity, oldest-added copy (spares are counted per card, so no one holding is "the" spare); a card the giver
 * holds nowhere keeps null columns. `tid` is the trade, joined to the giver's own user id by the card's side.
 */
export function snapshotRoundQuery(tradeId: string, round: number): SQL {
  return sql`update ${tradeCards} stc set set_code = sh.set_code, collector_number = sh.collector_number,
      finish = sh.finish, scryfall_id = sh.scryfall_id
    from (
      select distinct on (sc.side, sc.oracle_id) sc.side, sc.oracle_id, ci.set_code, ci.collector_number, ci.finish, ci.scryfall_id
      from ${tradeCards} sc
      join ${trades} str on str.id = sc.trade_id
      join collection_items ci on ci.oracle_id = sc.oracle_id
        and ci.user_id = case when sc.side = 'proposer' then str.proposer_user_id else str.recipient_user_id end
      where sc.trade_id = ${tradeId} and sc.round = ${round}
      order by sc.side, sc.oracle_id, ci.quantity desc, ci.added_at asc nulls last, ci.set_code, ci.collector_number, ci.finish
    ) sh
    where stc.trade_id = ${tradeId} and stc.round = ${round} and stc.side = sh.side and stc.oracle_id = sh.oracle_id
      and stc.set_code is null`;
}

type Held = { oracleId: string; setCode: string; collectorNumber: string; finish: "nonfoil" | "foil" | "etched"; quantity: number; addedAt: Date | null };
type Snap = { side: TradeRole; oracleId: string; setCode: string | null; collectorNumber: string | null; finish: Held["finish"] | null; scryfallId: string | null };

const keyOf = (h: Pick<Held, "oracleId" | "setCode" | "collectorNumber" | "finish">) => `${h.oracleId}|${h.setCode}|${h.collectorNumber}|${h.finish}`;

/** The fallback holding: highest quantity, then oldest added (unknown last), then key order. */
export function pickHolding(rows: Held[]): Held | undefined {
  return [...rows].sort((a, b) =>
    b.quantity - a.quantity
    || (a.addedAt?.getTime() ?? Infinity) - (b.addedAt?.getTime() ?? Infinity)
    || (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0))[0];
}

/** One card the confirm adds or removes, at the exact printing and finish it would touch. */
export type PlanLine = { sign: "add" | "remove"; oracleId: string; setCode: string; collectorNumber: string; finish: Held["finish"] };
type EditPlan = { rows: EditRow[]; lines: PlanLine[]; added: number; removed: number; fallback: number; skipped: ConfirmSkipped[] };

/**
 * The edit rows one side's confirm writes, from the stored cards and the reader's holdings now. Pure: `held` is the
 * reader's holdings of every card named, `defaults` the default printing of each card they would add without a
 * snapshot, `refused` the cards a previous attempt's deck check refused to remove.
 */
export function planConfirm(
  role: TradeRole, snaps: Snap[], held: Held[], defaults: Map<string, { setCode: string; collectorNumber: string; scryfallId: string }>,
  names: Map<string, string>, refused: ReadonlySet<string>,
): EditPlan {
  const next = new Map<string, EditRow>();
  const have = new Map(held.map((h) => [keyOf(h), h]));
  const count = (k: string) => next.get(k)?.quantity ?? have.get(k)?.quantity ?? 0;
  const skipped: ConfirmSkipped[] = [];
  const lines: PlanLine[] = [];
  let added = 0, removed = 0, fallback = 0;
  for (const s of snaps) {
    if (s.side !== role) {
      const def = defaults.get(s.oracleId);
      const at = s.setCode !== null && s.finish !== null
        ? { setCode: s.setCode, collectorNumber: s.collectorNumber ?? "", finish: s.finish, scryfallId: s.scryfallId ?? (def && def.setCode === s.setCode && def.collectorNumber === s.collectorNumber ? def.scryfallId : null) }
        : def ? { setCode: def.setCode, collectorNumber: def.collectorNumber, finish: "nonfoil" as const, scryfallId: def.scryfallId } : null;
      if (!at) { skipped.push({ oracleId: s.oracleId, name: names.get(s.oracleId) ?? "" }); continue; }
      const id = { oracleId: s.oracleId, setCode: at.setCode, collectorNumber: at.collectorNumber, finish: at.finish };
      const k = keyOf(id), cur = have.get(k)?.quantity ?? 0;
      next.set(k, { ...id, quantity: count(k) + 1, expected: cur, ...(cur === 0 ? { scryfallId: at.scryfallId } : {}) });
      added++;
      lines.push({ sign: "add", ...id });
      continue;
    }
    const mine = held.filter((h) => h.oracleId === s.oracleId);
    const exact = s.setCode !== null && s.finish !== null
      ? mine.find((h) => h.setCode === s.setCode && h.collectorNumber === (s.collectorNumber ?? "") && h.finish === s.finish && count(keyOf(h)) > 0)
      : undefined;
    const target = refused.has(s.oracleId) ? undefined
      : exact ?? pickHolding(mine.filter((h) => count(keyOf(h)) > 0));
    if (!target) { skipped.push({ oracleId: s.oracleId, name: names.get(s.oracleId) ?? "" }); continue; }
    if (!exact && s.setCode !== null) fallback++;
    const k = keyOf(target);
    next.set(k, { oracleId: target.oracleId, setCode: target.setCode, collectorNumber: target.collectorNumber, finish: target.finish, quantity: count(k) - 1, expected: have.get(k)!.quantity });
    removed++;
    lines.push({ sign: "remove", oracleId: target.oracleId, setCode: target.setCode, collectorNumber: target.collectorNumber, finish: target.finish });
  }
  return { rows: [...next.values()], lines, added, removed, fallback, skipped };
}

/**
 * The reader's own corrections laid over the stored cards (P5): what came in, and what went out. A card that is not on that side is
 * ignored. A printing coming in must be one the catalog has, in a finish it is made in; one going out is matched against the
 * reader's holdings by `planConfirm`. Null when a printing coming in does not exist.
 */
export function swapSnaps(role: TradeRole, snaps: Snap[], swaps: PrintSwaps, catalog: ReadonlyMap<string, { scryfallId: string; finishes: string[] }>): Snap[] | null {
  const out: Snap[] = [];
  for (const s of snaps) {
    const incoming = s.side !== role;
    const to = parsePrintKey((incoming ? swaps.add : swaps.remove)[s.oracleId] ?? "");
    if (!to) { out.push(s); continue; }
    const known = catalog.get(printingRefKey({ oracleId: s.oracleId, setCode: to.setCode, collectorNumber: to.number }));
    if (incoming && !known?.finishes.includes(to.finish)) return null;
    out.push({ ...s, setCode: to.setCode, collectorNumber: to.number, finish: to.finish, scryfallId: known?.scryfallId ?? null });
  }
  return out;
}

type TradeFacts = { status: string; role: TradeRole; round: number; markedAt: Date | null; confirmedAt: Date | null; claim: string | null };

/**
 * A side confirms once its OWN mark is set, on an accepted trade (the friend may not have marked yet) or a traded one
 * (one-sided confirm). A rescinded trade keeps a confirm that was already made, so only Undo reads it.
 */
const confirmable = (f: TradeFacts) => (f.status === "accepted" || f.status === "traded") && f.markedAt !== null;

async function readFacts(viewerId: string, tradeId: string): Promise<TradeFacts | null> {
  const [t] = await db.select().from(trades).where(eq(trades.id, tradeId));
  if (!t || (t.proposerUserId !== viewerId && t.recipientUserId !== viewerId)) return null;
  const role: TradeRole = t.proposerUserId === viewerId ? "proposer" : "recipient";
  return {
    status: t.status, role, round: t.round,
    markedAt: role === "proposer" ? t.proposerMarkedAt : t.recipientMarkedAt,
    confirmedAt: role === "proposer" ? t.proposerConfirmedAt : t.recipientConfirmedAt,
    claim: role === "proposer" ? t.proposerConfirmHistoryId : t.recipientConfirmHistoryId,
  };
}

/** Stamp the claim: keep an earlier unconfirmed id, else this attempt's. Null when the trade is not the reader's to confirm. */
export function claimQuery(viewerId: string, tradeId: string, id: string): SQL {
  return sql`update ${trades} ctr set
      proposer_confirm_history_id = case when ctr.proposer_user_id = ${viewerId} then coalesce(ctr.proposer_confirm_history_id, ${id}::uuid) else ctr.proposer_confirm_history_id end,
      recipient_confirm_history_id = case when ctr.recipient_user_id = ${viewerId} then coalesce(ctr.recipient_confirm_history_id, ${id}::uuid) else ctr.recipient_confirm_history_id end
    where ctr.id = ${tradeId} and ctr.status in ('accepted', 'traded')
      and ((ctr.proposer_user_id = ${viewerId} and ctr.proposer_marked_at is not null and ctr.proposer_confirmed_at is null)
        or (ctr.recipient_user_id = ${viewerId} and ctr.recipient_marked_at is not null and ctr.recipient_confirmed_at is null))
    returning case when ctr.proposer_user_id = ${viewerId} then ctr.proposer_confirm_history_id else ctr.recipient_confirm_history_id end as id`;
}

function releaseQuery(viewerId: string, tradeId: string): SQL {
  return sql`update ${trades} rtr set
      proposer_confirm_history_id = case when rtr.proposer_user_id = ${viewerId} and rtr.proposer_confirmed_at is null then null else rtr.proposer_confirm_history_id end,
      recipient_confirm_history_id = case when rtr.recipient_user_id = ${viewerId} and rtr.recipient_confirmed_at is null then null else rtr.recipient_confirm_history_id end
    where rtr.id = ${tradeId}`;
}

const landed = (r: { rowCount?: number | null; rows: unknown[] }) => (r.rowCount ?? r.rows.length) > 0;
const CONFIRM_ATTEMPTS = 3;

/** The reader confirms their side once they have marked it traded, the friend's mark or not: their collection is written once, at once. */
export async function confirmTrade(viewerId: string, tradeId: unknown, rawSwaps: unknown = null, now = new Date()): Promise<ConfirmOutcome> {
  const swaps = cleanSwaps(rawSwaps);
  if (!isUuid(tradeId) || !swaps) return { ok: false, reason: "gone" };
  const facts = await readFacts(viewerId, tradeId);
  if (!facts || !confirmable(facts)) return { ok: false, reason: "gone" };
  if (facts.confirmedAt) return { ok: false, reason: "already" };
  const [claimed] = (await db.execute<{ id: string }>(claimQuery(viewerId, tradeId, randomUUID()))).rows;
  if (!claimed) return { ok: false, reason: "gone" };
  try {
    const { snaps: stored, oracleIds, names, defaults } = await loadPlanInputs(tradeId, facts);
    const refs = Object.entries(swaps.add).flatMap(([oracleId, key]) => {
      const p = parsePrintKey(key);
      return p ? [{ oracleId, setCode: p.setCode, collectorNumber: p.number }] : [];
    });
    const snaps = swapSnaps(facts.role, stored, swaps, await resolvePrintings(refs));
    if (!snaps) {
      await db.execute(releaseQuery(viewerId, tradeId));
      return { ok: false, reason: "failed" };
    }
    const refused = new Set<string>();
    // A wouldShort refusal narrows the plan and does not spend a stale-retry attempt; each refuses at least one card, so it ends.
    let stale = 0;
    for (let guard = 0; guard <= oracleIds.length + CONFIRM_ATTEMPTS && stale < CONFIRM_ATTEMPTS; guard++) {
      const held = await db.select().from(collectionItems)
        .where(and(eq(collectionItems.userId, viewerId), inArray(collectionItems.oracleId, oracleIds)));
      const plan = planConfirm(facts.role, snaps, held, defaults, names, refused);
      if (plan.rows.length === 0) {
        // A retry after the entry committed but before the settle replans against holdings that already moved: the ledger
        // entry, not the empty plan, says whether the claim stays so Undo can find it.
        const [entry] = (await db.execute<{ id: string }>(sql`select ch.id from ${collectionHistory} ch where ch.id = ${claimed.id} and ch.user_id = ${viewerId}`)).rows;
        await db.execute(settleQuery(viewerId, tradeId, now, Boolean(entry), claimed.id));
        return { ok: true, added: 0, removed: 0, skipped: plan.skipped, fallback: 0 };
      }
      const out = await applyCollectionChange(viewerId, { kind: "edit", rows: plan.rows }, { id: claimed.id, source: `trade:${tradeId}`, trade: true });
      if (out.status === "applied" || out.status === "alreadyApplied") {
        await db.execute(settleQuery(viewerId, tradeId, now, true, claimed.id));
        return { ok: true, added: plan.added, removed: plan.removed, skipped: plan.skipped, fallback: plan.fallback };
      }
      if (out.status === "wouldShort") {
        // A deck needs that copy: the card is not the reader's to give. Skip it and plan again.
        for (const d of out.decks) refused.add(d.oracleId);
        continue;
      }
      if (out.status !== "stale") break;
      stale++;
    }
    await db.execute(releaseQuery(viewerId, tradeId));
    return { ok: false, reason: "failed" };
  } catch (e) {
    await db.execute(releaseQuery(viewerId, tradeId)).catch((error) => {
      reportSurvived("trades.confirm-release", error);
    });
    throw e;
  }
}

type PlanInputs = { snaps: Snap[]; oracleIds: string[]; names: Map<string, string>; defaults: Map<string, { setCode: string; collectorNumber: string; scryfallId: string }> };

/** The stored cards of the answered round and what the plan needs to name and default them: shared by the preview and the write. */
async function loadPlanInputs(tradeId: string, facts: TradeFacts): Promise<PlanInputs> {
  const rows = await db.select({
    side: tradeCards.side, oracleId: tradeCards.oracleId, setCode: tradeCards.setCode, collectorNumber: tradeCards.collectorNumber,
    finish: tradeCards.finish, scryfallId: tradeCards.scryfallId,
  }).from(tradeCards).where(and(eq(tradeCards.tradeId, tradeId), eq(tradeCards.round, facts.round)));
  const snaps: Snap[] = rows.map((r) => ({ ...r, side: r.side as TradeRole }));
  const oracleIds = [...new Set(snaps.map((s) => s.oracleId))];
  const [names, defaults] = await Promise.all([loadNames(oracleIds), loadDefaults(snaps.filter((s) => s.side !== facts.role && (s.setCode === null || s.scryfallId === null)).map((s) => s.oracleId))]);
  return { snaps, oracleIds, names, defaults };
}

export type PreviewLine = PlanLine & { name: string; setName: string; image: string | null; prints?: readonly TradePrint[] };
export type ConfirmPreview =
  | { ok: true; add: PreviewLine[]; remove: PreviewLine[]; skipped: ConfirmSkipped[] }
  | { ok: false; reason: "gone" | "already" };

/**
 * What a confirm would write, for the sheet (C2): the same plan the write builds, against the reader's holdings now,
 * with each card's name, set name and whole-card image. Reads the reader's own collection and the trade's stored cards only.
 */
export async function previewConfirm(viewerId: string, tradeId: unknown, store: Store = "manapool"): Promise<ConfirmPreview> {
  if (!isUuid(tradeId)) return { ok: false, reason: "gone" };
  const facts = await readFacts(viewerId, tradeId);
  if (!facts || !confirmable(facts)) return { ok: false, reason: "gone" };
  if (facts.confirmedAt) return { ok: false, reason: "already" };
  const { snaps, oracleIds, names, defaults } = await loadPlanInputs(tradeId, facts);
  const held = oracleIds.length === 0 ? [] : await db.select().from(collectionItems)
    .where(and(eq(collectionItems.userId, viewerId), inArray(collectionItems.oracleId, oracleIds)));
  const plan = planConfirm(facts.role, snaps, held, defaults, names, new Set());
  const [faces, choices] = await Promise.all([loadFaces(plan.lines), loadChoices(viewerId, tradeId, plan.lines, store)]);
  const draw = (l: PlanLine): PreviewLine => {
    const f = faces.get(faceKey(l));
    const prints = choices[l.sign].get(l.oracleId);
    return { ...l, name: names.get(l.oracleId) ?? "", setName: f?.setName ?? l.setCode.toUpperCase(), image: f?.image ?? null, ...(prints && prints.length > 0 ? { prints } : {}) };
  };
  return { ok: true, add: plan.lines.filter((l) => l.sign === "add").map(draw), remove: plan.lines.filter((l) => l.sign === "remove").map(draw), skipped: plan.skipped };
}

/**
 * What each card's printing can be changed to before Confirm (P5), newest set first: every printing of a card coming in, with the
 * finishes it is made in, and the reader's own holdings of a card going out. A failed read lists the cards without choices.
 */
async function loadChoices(viewerId: string, tradeId: string, lines: readonly PlanLine[], store: Store): Promise<Record<PlanLine["sign"], Map<string, TradePrint[]>>> {
  const out = { add: new Map<string, TradePrint[]>(), remove: new Map<string, TradePrint[]>() };
  const ids = (sign: PlanLine["sign"]) => [...new Set(lines.filter((l) => l.sign === sign).map((l) => l.oracleId))];
  const [adding, removing] = [ids("add"), ids("remove")];
  try {
    const [catalog, held] = await Promise.all([
      adding.length === 0 ? [] : db.select({
        oracleId: printings.oracleId, scryfallId: printings.scryfallId, setCode: printings.setCode, number: printings.collectorNumber,
        setName: sets.name, imageUri: printings.imageUri, finishes: printings.finishes,
      }).from(printings).leftJoin(sets, eq(sets.code, printings.setCode)).where(inArray(printings.oracleId, adding))
        .orderBy(sql`${sets.releasedAt} desc nulls last`, printings.setCode, printings.collectorNumber),
      loadHeldPrints(viewerId, viewerId, removing, tradeId),
    ]);
    const named = [...catalog.map((p) => p.scryfallId), ...[...held.values()].flat().flatMap((p) => p.scryfallId ?? [])];
    const read = named.length === 0 ? null : await loadPrices([], [], named, store).catch((error) => {
      reportSurvived("trades.confirm-prices", error);
      return null;
    });
    for (const { scryfallId, finishes, ...p } of catalog) {
      const made = finishes.filter(isFinish);
      if (made.length === 0) continue;
      const print: TradePrint = {
        key: printKey(p.setCode, p.number, made[0]), setCode: p.setCode, setName: p.setName ?? p.setCode.toUpperCase(), number: p.number,
        finish: made[0], finishes: made, imageUri: p.imageUri, cents: printCents(read, scryfallId, made[0]),
        finishCents: Object.fromEntries(made.map((f) => [f, printCents(read, scryfallId, f)])),
      };
      out.add.set(p.oracleId, [...(out.add.get(p.oracleId) ?? []), print]);
    }
    for (const [id, list] of held) out.remove.set(id, list.map((p) => toTradePrint(p, read)));
  } catch (error) {
    reportSurvived("trades.confirm-choices", error);
  }
  return out;
}

const faceKey = (l: Pick<PlanLine, "oracleId" | "setCode" | "collectorNumber">) => `${l.oracleId}|${l.setCode}|${l.collectorNumber}`;

/** The set's name and the printing's card image for each line; the card's own image when the printing has none. */
export async function loadFaces(lines: PlanLine[]): Promise<Map<string, { setName: string; image: string | null }>> {
  if (lines.length === 0) return new Map();
  const rows = await db.select({
    oracleId: printings.oracleId, setCode: printings.setCode, collectorNumber: printings.collectorNumber,
    setName: sets.name, image: printings.imageUri, cardImage: cards.imageUri,
  }).from(printings)
    .innerJoin(cards, eq(cards.oracleId, printings.oracleId))
    .leftJoin(sets, eq(sets.code, printings.setCode))
    .where(or(...lines.map((l) => and(eq(printings.oracleId, l.oracleId), eq(printings.setCode, l.setCode), eq(printings.collectorNumber, l.collectorNumber)))));
  const wanted = new Set(lines.map(faceKey));
  const out = new Map<string, { setName: string; image: string | null }>();
  for (const r of rows) {
    const k = faceKey(r);
    if (wanted.has(k)) out.set(k, { setName: r.setName ?? r.setCode.toUpperCase(), image: r.image ?? r.cardImage });
  }
  // A holding from a name-only import has no set or number, so no printing matches: it still draws the card's own image.
  const unmatched = [...new Set(lines.filter((l) => !out.has(faceKey(l))).map((l) => l.oracleId))];
  if (unmatched.length > 0) {
    const own = await db.select({ id: cards.oracleId, image: cards.imageUri }).from(cards).where(inArray(cards.oracleId, unmatched));
    const imageOf = new Map(own.map((r) => [r.id, r.image]));
    for (const l of lines) if (!out.has(faceKey(l))) out.set(faceKey(l), { setName: l.setCode.toUpperCase(), image: imageOf.get(l.oracleId) ?? null });
  }
  return out;
}

/** Undo the reader's confirm in place: the whole entry is reverted and the trade is unconfirmed again. */
export async function undoTradeConfirm(viewerId: string, tradeId: unknown): Promise<UndoOutcome> {
  if (!isUuid(tradeId)) return { ok: false, reason: "gone" };
  const facts = await readFacts(viewerId, tradeId);
  // A rescinded trade keeps a confirmed change unless Undone (one-sided confirm ruling 1), so Undo reads it too.
  if (!facts || !["accepted", "traded", "rescinded"].includes(facts.status) || !facts.confirmedAt) return { ok: false, reason: "gone" };
  if (facts.claim) {
    // The revert takes the confirm back with it (`followTradeRevert`); the update below is for a confirm with no entry, or
    // one reverted before the ledger did that.
    const out = await applyCollectionChange(viewerId, { kind: "revert", entryId: facts.claim }, { id: randomUUID() });
    if (out.status !== "applied" && out.status !== "alreadyReverted") return { ok: false, reason: "failed" };
  }
  const gone = await db.execute(sql`update ${trades} utr set
      proposer_confirmed_at = case when utr.proposer_user_id = ${viewerId} then null else utr.proposer_confirmed_at end,
      recipient_confirmed_at = case when utr.recipient_user_id = ${viewerId} then null else utr.recipient_confirmed_at end,
      proposer_confirm_history_id = case when utr.proposer_user_id = ${viewerId} then null else utr.proposer_confirm_history_id end,
      recipient_confirm_history_id = case when utr.recipient_user_id = ${viewerId} then null else utr.recipient_confirm_history_id end
    where utr.id = ${tradeId} and utr.status in ('accepted', 'traded', 'rescinded')
      and ((utr.proposer_user_id = ${viewerId} and utr.proposer_confirmed_at is not null)
        or (utr.recipient_user_id = ${viewerId} and utr.recipient_confirmed_at is not null))
    returning utr.id`);
  return facts.claim || landed(gone) ? { ok: true } : { ok: false, reason: "gone" };
}

async function loadNames(oracleIds: string[]): Promise<Map<string, string>> {
  if (oracleIds.length === 0) return new Map();
  const rows = await db.select({ id: cards.oracleId, name: cards.name }).from(cards).where(inArray(cards.oracleId, oracleIds));
  return new Map(rows.map((r) => [r.id, r.name]));
}

/** A card's default printing, for a trade answered before the snapshot existed. */
async function loadDefaults(oracleIds: string[]): Promise<Map<string, { setCode: string; collectorNumber: string; scryfallId: string }>> {
  if (oracleIds.length === 0) return new Map();
  const rows = await db.select({ id: cards.oracleId, setCode: printings.setCode, collectorNumber: printings.collectorNumber, scryfallId: cards.scryfallId })
    .from(cards).innerJoin(printings, eq(printings.scryfallId, cards.scryfallId)).where(inArray(cards.oracleId, oracleIds));
  return new Map(rows.map((r) => [r.id, { setCode: r.setCode, collectorNumber: r.collectorNumber, scryfallId: r.scryfallId }]));
}
