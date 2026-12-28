import { sql } from "drizzle-orm";

import { db } from "../../src/db";
import { keyOf } from "../../src/lib/labels/match";
import { readLabels } from "../../src/lib/labels/read";
import type { Job } from "../../src/lib/labels/types";
import { likeness, rulesTerms } from "../../src/lib/swaps/likeness";
import type { ReadCard } from "../../src/lib/swaps/read-prompt";

/**
 * What an expensive card's possible replacements are, in every color, before a model reads them: no deck and no account is
 * read. A card is on the list for its wording (`likeness`) or for its label jobs, whichever finds it, so Smuggler's Share is
 * found for Smothering Tithe though the two share few words. Half the price or less, as the sheet's own picks are.
 */
type ListedCard = ReadCard & { layout: string; cents: number };
type Row = { oracle_id: string; name: string; mana_cost: string | null; type_line: string; oracle_text: string | null; layout: string; rank: number | null; cents: number };

/** The most cards each way of finding them puts on the list. */
const BY_WORDS = 40;
const BY_JOBS = 50;

const toCard = (r: Row): ListedCard => ({
  oracleId: r.oracle_id, name: r.name, manaCost: r.mana_cost, typeLine: r.type_line, oracleText: r.oracle_text,
  layout: r.layout, cents: Number(r.cents),
});

export async function loadCatalog() {
  const { rows } = await db.execute<Row>(sql`
    with p as (
      select pr.oracle_id, min(coalesce(pp.price_cents, pp.price_cents_foil)) as cents
      from printing_prices pp join printings pr using (scryfall_id)
      where pp.as_of = (select max(as_of) from printing_prices) group by 1
    )
    select c.oracle_id, c.name, c.mana_cost, c.type_line, c.oracle_text, c.layout, c.edhrec_rank as rank, p.cents
    from cards c join p on p.oracle_id = c.oracle_id
    where c.commander_legal and p.cents is not null and c.type_line !~* '^[^/]*\\mland\\M'
      and btrim(c.type_line) not in ('Card', 'Card // Card', 'Stickers') and c.type_line !~* '\\mattraction\\M'
  `);
  const labels = new Map<string, Job[]>();
  for (let i = 0; i < rows.length; i += 4000) for (const [id, jobs] of await readLabels(rows.slice(i, i + 4000).map((r) => r.oracle_id))) labels.set(id, jobs);
  const cards = rows.map((r) => ({ row: r, terms: rulesTerms({ name: r.name, oracleText: r.oracle_text }), jobs: labels.get(r.oracle_id) ?? [] }));
  // A job few cards do says more about a card than one thousands do.
  const holders = new Map<string, number>();
  for (const c of cards) for (const k of new Set(c.jobs.map(keyOf))) if (k) holders.set(k, (holders.get(k) ?? 0) + 1);
  const weight = (k: string) => Math.log(cards.length / (holders.get(k) ?? 1));

  /** How much of `a`'s work `b` does, 0 to 1: each job by its weight, less when it happens at another time or only once. */
  function sharedJobs(a: readonly Job[], b: readonly Job[]): number {
    let all = 0;
    let kept = 0;
    for (const k of new Set(a.map(keyOf))) {
      if (!k) continue;
      const [mine, theirs] = [a.filter((j) => keyOf(j) === k), b.filter((j) => keyOf(j) === k)];
      all += weight(k);
      kept += weight(k) * Math.max(0, ...mine.flatMap((o) => theirs.map((c) =>
        0.5 + 0.2 * Number(o.trigger === c.trigger) + 0.2 * Number(o.recurrence === c.recurrence) + 0.1 * Number(o.affects === c.affects && o.to === c.to))));
    }
    return all === 0 ? 0 : kept / all;
  }

  return {
    /** Every card at `cents` or more, the most expensive first. */
    from: (cents: number): ListedCard[] => cards.map((c) => toCard(c.row)).filter((c) => c.cents >= cents).sort((a, b) => b.cents - a.cents || (a.oracleId < b.oracleId ? -1 : 1)),
    shortlist(oracleId: string): ListedCard[] | null {
      const original = cards.find((c) => c.row.oracle_id === oracleId);
      if (!original) return null;
      const pool = cards.filter((c) => c !== original && Number(c.row.cents) * 2 <= Number(original.row.cents)).map((c) => ({
        c, words: likeness(original.terms, c.terms), jobs: sharedJobs(original.jobs, c.jobs), rank: c.row.rank ?? 40_000,
      }));
      const byWords = [...pool].sort((a, b) => b.words - a.words || a.rank - b.rank).slice(0, BY_WORDS);
      // Many cards tie on their jobs, so the wording and how often a card is played settle them.
      const worth = (x: (typeof pool)[number]) => x.jobs + 0.6 * x.words - 0.05 * Math.log10(1 + x.rank);
      const taken = new Set(byWords);
      const byJobs = pool.filter((x) => x.jobs > 0 && !taken.has(x)).sort((a, b) => worth(b) - worth(a)).slice(0, BY_JOBS);
      return [...byWords, ...byJobs].map((x) => toCard(x.c.row));
    },
  };
}
