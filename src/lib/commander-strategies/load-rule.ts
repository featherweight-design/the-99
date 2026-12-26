import { STRATEGY_KINDS, STRATEGY_ROLES, type StrategyCard, type StrategyKind, type StrategyRole } from "./types";

/**
 * What a file of written strategies stores, decided from the file and the catalog alone. Pure, so every refusal is a unit test.
 *
 * Each strategy was written once and then checked against its cards' own text. The check's corrections win over the first
 * writing, field by field, and one the check called unsound is never stored. A card the catalog doesn't hold, that isn't legal, or
 * that is outside the commander's colors is refused here whatever the writing says: the builders KEEP these cards.
 */

type Draft = {
  name: string; pitch: string; why: string; turns: string; early: string; wins: string; catch: string;
  kind: string; role: string; cards: { name: string; job: string }[];
};
type Check = { n: number; verdict: string; sound: boolean; hinge: string | null } & { [K in keyof Draft]?: Draft[K] | null };
export type WrittenCommander = { name: string; ideas: Draft[]; check: Check[] };

export type CatalogCard = { oracleId: string; name: string; colorIdentity: readonly string[]; commanderLegal: boolean };

export type StrategyRow = {
  id: string; commanderOracleId: string; partnerOracleId: string | null; position: number;
  kind: StrategyKind; role: StrategyRole;
  name: string; pitch: string; why: string; turns: string; early: string; wins: string; catch: string;
  hingeOracleId: string | null; cards: StrategyCard[];
};

export type LoadPlan = {
  /** Every commander the files name, one with nothing left to store included: its stored rows are replaced by these. */
  commanders: Pick<StrategyRow, "commanderOracleId" | "partnerOracleId">[];
  rows: StrategyRow[];
  refused: string[];
};

/** A commander shows at most this many. */
export const MAX_STRATEGIES = 3;
/** Under these many cards left, the strategy no longer says enough to build with. */
export const MIN_CARDS: Readonly<Record<StrategyKind, number>> = { build: 8, add: 4 };
/** The most a Suggested changes run can swap in at once (`deck_suggestion_runs_requested_count_check`). */
export const MAX_CARDS = 20;

const TEXTS = ["name", "pitch", "why", "turns", "early", "wins", "catch"] as const;

const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/**
 * A card by its full name or its front face's, the two ways a writer names one. The catalog holds a few names twice: the legal
 * card answers, and a name two legal cards share finds neither, rather than whichever was read last.
 */
export function catalogByName(cards: readonly CatalogCard[]): (name: string) => CatalogCard | null {
  const full = new Map<string, CatalogCard[]>();
  const front = new Map<string, CatalogCard[]>();
  const add = (to: Map<string, CatalogCard[]>, name: string, c: CatalogCard) => to.set(name, [...(to.get(name) ?? []), c]);
  for (const c of cards) {
    const name = c.name.toLowerCase();
    add(full, name, c);
    if (name.includes(" // ")) add(front, name.split(" // ")[0]!, c);
  }
  return (name) => {
    const all = full.get(name.toLowerCase()) ?? front.get(name.toLowerCase()) ?? [];
    const pick = all.length > 1 ? all.filter((c) => c.commanderLegal) : all;
    return pick.length === 1 ? pick[0]! : null;
  };
}

/** The writing with the check's corrections over it: a field the check left null or empty stands as written. */
function corrected(draft: Draft, check: Check): Draft {
  const out: Record<string, unknown> = { ...draft };
  for (const key of [...TEXTS, "kind", "role", "cards"] as const) {
    const fix = check[key];
    if (fix !== null && fix !== undefined && fix.length > 0) out[key] = fix;
  }
  return out as Draft;
}

export function planStrategies(written: readonly WrittenCommander[], find: (name: string) => CatalogCard | null): LoadPlan {
  const commanders: LoadPlan["commanders"] = [];
  const rows: StrategyRow[] = [];
  const refused: string[] = [];
  const seen = new Set<string>();
  for (const w of written) {
    const pair = w.name.split(" + ");
    const found = pair.map(find);
    if (found.some((c) => c === null) || found.length > 2) {
      refused.push(`${w.name}: not a commander the catalog holds`);
      continue;
    }
    const banned = found.filter((c) => !c!.commanderLegal);
    if (banned.length > 0) {
      refused.push(`${w.name}: ${banned.map((c) => c!.name).join(" and ")} isn't legal`);
      continue;
    }
    // Stored smaller id first, the pair tables' own order, so (A, B) and (B, A) are one commander.
    const [commander, partner = null] = (found as CatalogCard[]).toSorted((a, b) => (a.oracleId < b.oracleId ? -1 : 1));
    const key = `${commander!.oracleId} ${partner?.oracleId ?? ""}`;
    if (seen.has(key)) {
      refused.push(`${w.name}: written twice in this file`);
      continue;
    }
    seen.add(key);
    commanders.push({ commanderOracleId: commander!.oracleId, partnerOracleId: partner?.oracleId ?? null });
    const colors = new Set([...commander!.colorIdentity, ...(partner?.colorIdentity ?? [])]);

    const own: Omit<StrategyRow, "position">[] = [];
    w.ideas.forEach((idea, i) => {
      if (!w.check.some((c) => c.n === i + 1)) refused.push(`${w.name}, ${idea.name}: never checked`);
    });
    for (const check of w.check) {
      // Two answers for one strategy may disagree, and would store one id twice: neither is taken.
      if (w.check.filter((c) => c.n === check.n).length > 1) {
        refused.push(`${w.name}, ${w.ideas[check.n - 1]?.name ?? check.n}: checked more than once`);
        continue;
      }
      const draft = w.ideas[check.n - 1];
      const label = `${w.name}, ${check.name || draft?.name || check.n}`;
      if (!draft) { refused.push(`${label}: checked but never written`); continue; }
      if (!check.sound || check.verdict === "drop") { refused.push(`${label}: the check found it doesn't work`); continue; }
      const s = corrected(draft, check);
      const kind = STRATEGY_KINDS.find((k) => k === s.kind);
      const role = STRATEGY_ROLES.find((r) => r === s.role);
      if (!kind || !role) { refused.push(`${label}: unknown kind or role (${s.kind}, ${s.role})`); continue; }
      const empty = TEXTS.filter((t) => !s[t]?.trim());
      if (empty.length > 0) { refused.push(`${label}: nothing written for ${empty.join(", ")}`); continue; }

      const cards: StrategyCard[] = [];
      for (const c of s.cards) {
        const card = find(c.name);
        const why = !card ? "not in the catalog"
          : !card.commanderLegal ? "not legal"
          : card.colorIdentity.some((x) => !colors.has(x)) ? "outside its colors"
          : found.some((f) => f!.oracleId === card.oracleId) ? "it is the commander"
          : cards.some((x) => x.oracleId === card.oracleId) ? "named twice"
          : null;
        if (why) { refused.push(`${label}: left out ${c.name}, ${why}`); continue; }
        cards.push({ oracleId: card!.oracleId, job: c.job.trim() });
      }
      if (cards.length < MIN_CARDS[kind]) { refused.push(`${label}: only ${cards.length} cards left`); continue; }
      if (cards.length > MAX_CARDS) { refused.push(`${label}: ${cards.length} cards, over ${MAX_CARDS}`); continue; }

      // The page says a strategy leans on its hinge, so it is one of the cards stored, or the strategy is not.
      const hinge = check.hinge ? find(check.hinge) : null;
      if (check.hinge && !cards.some((c) => c.oracleId === hinge?.oracleId)) {
        refused.push(`${label}: leans on ${check.hinge}, which isn't one of its cards`);
        continue;
      }

      const text = Object.fromEntries(TEXTS.map((t) => [t, s[t].trim()])) as Pick<StrategyRow, (typeof TEXTS)[number]>;
      own.push({
        id: `${pair.map((p) => slug(p.split(" // ")[0]!)).join("-")}-${check.n}`,
        commanderOracleId: commander!.oracleId, partnerOracleId: partner?.oracleId ?? null,
        kind, role, ...text, hingeOracleId: hinge?.oracleId ?? null, cards,
      });
    }
    // Whole decks lead, then the order written. The rest are named, never dropped in silence.
    const ordered = own.toSorted((a, b) => Number(b.kind === "build") - Number(a.kind === "build"));
    for (const over of ordered.slice(MAX_STRATEGIES)) refused.push(`${w.name}, ${over.name}: over ${MAX_STRATEGIES} for one commander`);
    rows.push(...ordered.slice(0, MAX_STRATEGIES).map((r, i) => ({ ...r, position: i + 1 })));
  }
  return { commanders, rows, refused };
}

/** The copy's own re-check: why a stored strategy may not go to a database holding these cards, or null. */
export function strategyMisfit(row: Pick<StrategyRow, "commanderOracleId" | "partnerOracleId" | "cards">, at: ReadonlyMap<string, CatalogCard>): string | null {
  const own = [row.commanderOracleId, row.partnerOracleId].filter((x) => x !== null).map((id) => at.get(id));
  if (own.some((c) => !c)) return "its commander is missing there";
  if (own.some((c) => !c!.commanderLegal)) return "its commander isn't legal there";
  const colors = new Set(own.flatMap((c) => c!.colorIdentity));
  const off = row.cards.filter(({ oracleId }) => {
    const c = at.get(oracleId);
    return !c || !c.commanderLegal || c.colorIdentity.some((x) => !colors.has(x));
  });
  return off.length > 0 ? `${off.length} of its cards are missing, not legal or outside its colors there` : null;
}
