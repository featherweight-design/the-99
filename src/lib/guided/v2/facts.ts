import type { ReachFacts } from "./reach";
import { GAME_CHANGER_LIMIT } from "../../bracket/rules";
import type { WordsChip } from "../../words/rules";
import type { StrategyOut } from "../../commander-strategies/kept";
import type { DraftCard } from "../draft";
import type { GuidedFacts, ReadyTheme } from "../ready-v2";
import type { CommanderRead } from "./commander-read";
import type { DraftPoolCard } from "./pool";
import { isWinCon, type DraftChecked } from "./validate";

/**
 * What code checked on a finished draft (Ready's "What we weighed", addendum-ready-trust R2), from the run's own figures: the
 * checked picks, the body as written, the pool's tags and the read. Pure. Nothing here is a model's say-so: a count, a name
 * off a tag, or the read's notes, which Ready labels as the read.
 */
export function draftFacts(i: {
  checked: DraftChecked;
  /** The body the run writes: the picks, then the mana base's rows (basics stacked). */
  draft: readonly DraftCard[];
  pool: readonly DraftPoolCard[];
  /** The catalog's basic land ids, for the basics count. */
  basicIds: ReadonlySet<string>;
  read: CommanderRead | null;
  bracket: number;
  chips: readonly WordsChip[];
  criticSwaps: number;
  /** Whether the deck holds a two-card combo: only ever looked for at bracket 4, where one may stay. */
  combos: boolean;
  /** Whether the deck reached the picked bracket (Clash and High-Power only), and what held it back. */
  reach?: ReachFacts | null;
  /** The decks the player selected to take cards from. */
  pullDecks?: readonly string[];
  /** Why each of the picked strategies' missing cards is out, by oracle id. */
  strategyOut?: Readonly<Record<string, StrategyOut>>;
}): GuidedFacts {
  const byId = new Map(i.pool.map((p) => [p.oracleId, p]));
  // The body as written (the picks, then code's own adds such as the free top-up), so the rows describe the deck the apply lands.
  const spells = i.draft.filter((d) => !d.land);
  const nameOf = (id: string) => byId.get(id)?.name ?? i.checked.picks.find((p) => p.oracleId === id)?.name ?? null;
  const cmcs = spells.map((d) => byId.get(d.oracleId)?.cmc ?? 0);
  const lands = i.draft.filter((d) => d.land).reduce((n, d) => n + d.quantity, 0);
  const basics = i.draft.filter((d) => d.land && i.basicIds.has(d.oracleId)).reduce((n, d) => n + d.quantity, 0);
  const gameChangers = i.draft.filter((d) => byId.get(d.oracleId)?.gameChanger).flatMap((d) => nameOf(d.oracleId) ?? []);
  // Bracket 5 has no ceiling: the row then reads the deck's own count as its ceiling.
  // So does a strategy that takes a High-Power build past it with more of them.
  const limit = i.bracket >= 1 && i.bracket <= 4 ? GAME_CHANGER_LIMIT[i.bracket as 1 | 2 | 3 | 4] : 0;
  const gcMax = i.bracket >= 5 || i.reach?.target === 5 ? Math.max(limit, gameChangers.length) : limit;
  return {
    lands: { count: lands, avg: cmcs.length === 0 ? 0 : Math.round((cmcs.reduce((a, b) => a + b, 0) / cmcs.length) * 10) / 10, reveals: i.checked.reveals, basics },
    gameChangers,
    gcMax,
    combos: i.bracket >= 4 && i.combos,
    spares: i.draft.filter((d) => byId.get(d.oracleId)?.source === "spare").length,
    // A protected pick is a win condition or a card the player kept; only the first are the deck's wins.
    winCons: i.checked.picks.filter((p) => isWinCon(p, byId.get(p.oracleId))).map((p) => p.name),
    wordsHeld: i.chips.filter((c) => c.hard).map((c) => c.label),
    criticSwaps: i.criticSwaps,
    notes: i.read?.notes ?? [],
    notesShort: i.read ? i.read.notes.map((_, n) => i.read!.notesShort?.[n] ?? null) : [],
    ...(i.reach ? { reach: i.reach } : {}),
    ...(i.pullDecks && i.pullDecks.length > 0 ? { pullDecks: [...i.pullDecks] } : {}),
    ...(i.strategyOut && Object.keys(i.strategyOut).length > 0 ? { strategyOut: i.strategyOut } : {}),
  };
}

/** At most this many themes ride a run (the sheet's Add caps it the same, S3). */
export const RUN_THEMES_MAX = 3;

/**
 * The themes a run builds toward, lead first. The player's kept themes when they sent any, held to the read's own themes and the
 * offered ones (the strategies, and the commander's own themes the player asked for; a label from neither is dropped, never trusted); else the read's; else the strategy pick alone.
 */
export function runThemes(sent: unknown, read: CommanderRead | null, offered: readonly { key: string; label: string }[], pick: { key: string; label: string }): ReadyTheme[] {
  const fromRead = (read?.themes ?? []).map((t) => ({ label: t.label, key: t.key }));
  const allowed = [...fromRead, ...offered.map((o) => ({ label: o.label, key: o.key as string | null }))];
  // One theme by key or by name: the read has no key for a theme no strategy was offered for.
  const same = (a: ReadyTheme, b: ReadyTheme) => (a.key !== null && a.key === b.key) || a.label.trim().toLowerCase() === b.label.trim().toLowerCase();
  const kept: ReadyTheme[] = [];
  if (Array.isArray(sent)) {
    for (const s of sent.slice(0, RUN_THEMES_MAX * 2)) {
      if (typeof s !== "object" || s === null) continue;
      const { label, key } = s as { label?: unknown; key?: unknown };
      const match = allowed.find((a) => (typeof key === "string" && a.key === key) || (key == null && a.key === null && a.label === label));
      if (match && !kept.some((k) => same(k, match))) kept.push(match);
    }
  }
  if (kept.length > 0) return kept.slice(0, RUN_THEMES_MAX);
  if (fromRead.length > 0) return fromRead.slice(0, RUN_THEMES_MAX);
  return [{ label: pick.label, key: pick.key }];
}
