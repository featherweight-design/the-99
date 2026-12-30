// The stack guide's engine (stack guide R1): what a table says was played, in; whose turn it is to act and why, out. Pure
// and small on purpose, so every rule it follows can be read and tested here. It knows only what was entered: no card
// text is interpreted, and nothing is guessed. Rule numbers are the official rules of Nov 6, 2026.

export type Kind = "spell" | "ability" | "trigger";
export type StackItem = {
  id: number;
  /** What the table called it, or null: "Ben's spell" is enough to work out an order. */
  name: string | null;
  seat: number;
  kind: Kind;
  /** The card's art when it was picked from card search. */
  art?: string | null;
  /** While it's on the stack, only triggers can join it (702.61a). */
  splitSecond?: boolean;
  /** Its text says it counters something, or null when it was typed and nobody knows. Decides one question. */
  counters?: boolean | null;
  /** Set off by another ability triggering: goes on after the rest (603.3b). */
  chained?: boolean;
};
export type NewItem = Omit<StackItem, "id">;

export type Event =
  | { t: "turn"; seat: number }
  | { t: "play"; item: NewItem }
  | { t: "triggers"; items: readonly NewItem[] }
  | { t: "pass" }
  | { t: "everyone" }
  /** Something that never uses the stack but is still doing something: tapping for mana, turning a card face up (405.6). */
  | { t: "special" }
  | { t: "remove"; id: number }
  /** The question after a counterspell resolves, answered: what it stopped, or null for nothing. */
  | { t: "countered"; id: number | null }
  | { t: "split"; id: number; on: boolean }
  | { t: "out"; seat: number };

export type Why =
  | { k: "turn" }
  | { k: "played"; seat: number; item: StackItem }
  | { k: "triggers" }
  | { k: "passed"; seat: number }
  | { k: "resolved" }
  | { k: "special"; seat: number }
  | { k: "left"; seat: number }
  | { k: "stepEnds" };

export type StackState = {
  /** Players still in, in turn order. */
  order: readonly number[];
  /** Everyone who started, in turn order: where the turn goes when the player whose turn it is has left. Seat numbers aren't in order at every table. */
  table: readonly number[];
  active: number;
  /** Bottom first: the last one resolves next. */
  stack: readonly StackItem[];
  priority: number;
  /** Who has passed since anyone last did something. */
  passed: readonly number[];
  why: Why;
  /** The item that just resolved, until something else happens. */
  resolved: StackItem | null;
  /** Ask what it stopped: it resolved with something under it, and it counters or nobody knows. */
  askCountered: boolean;
  /** How many went on together in the last batch of triggers, for the line that explains their order. */
  batch: readonly number[];
  nextId: number;
};

export const RULE: Record<Why["k"], string> = {
  turn: "117.3a", played: "117.3c", triggers: "117.5", passed: "117.3d", resolved: "117.3b", special: "117.3c", left: "800.4a", stepEnds: "117.4",
};

export const newStack = (order: readonly number[], active: number): StackState => ({
  order, table: order, active, stack: [], priority: active, passed: [], why: { k: "turn" }, resolved: null, askCountered: false, batch: [], nextId: 1,
});

/** The players from one seat round the table, that seat first. A seat that is out starts from the next one still in (800.4j). */
export function from(s: Pick<StackState, "order" | "table">, seat: number): number[] {
  const at = s.table.indexOf(seat);
  return [...s.table.slice(at), ...s.table.slice(0, at)].filter((x) => s.order.includes(x));
}
type Round = Pick<StackState, "order" | "table" | "active">;
const first = (s: Round) => from(s, s.active)[0];
const after = (s: Round, seat: number) => from(s, seat)[1] ?? seat;

/**
 * Triggers in the order they go on (603.3b): the active player's first, then round the table, each player's own in the
 * order given. Those set off by another ability triggering go on after, in the same order.
 */
export function triggerOrder<T extends NewItem>(s: Round, items: readonly T[]): T[] {
  const round = from(s, s.active);
  const part = (list: readonly T[]) => round.flatMap((seat) => list.filter((i) => i.seat === seat));
  return [...part(items.filter((i) => !i.chained)), ...part(items.filter((i) => i.chained))];
}
/** The players who get to pick an order: anyone with two or more triggers going on in the same part. */
export const picksOrder = (items: readonly NewItem[]): number[] =>
  [...new Set(items.map((i) => i.seat))].filter((seat) => [false, true].some((c) => items.filter((i) => i.seat === seat && !!i.chained === c).length > 1));

export const splitSecond = (s: Pick<StackState, "stack">): StackItem | undefined => s.stack.find((i) => i.splitSecond);

function resolveTop(s: StackState): StackState {
  if (s.stack.length === 0) return { ...s, passed: [], priority: first(s), why: { k: "stepEnds" }, resolved: null, askCountered: false, batch: [] };
  const top = s.stack[s.stack.length - 1];
  const stack = s.stack.slice(0, -1);
  return { ...s, stack, passed: [], priority: first(s), why: { k: "resolved" }, resolved: top, askCountered: stack.length > 0 && top.counters !== false, batch: [] };
}

export function step(s: StackState, e: Event): StackState {
  const quiet = { resolved: null, askCountered: false, batch: [] as number[] };
  switch (e.t) {
    case "turn":
      return { ...s, ...quiet, active: e.seat, priority: from(s, e.seat)[0], passed: [], why: { k: "turn" } };
    case "play": {
      const item = { ...e.item, id: s.nextId };
      return { ...s, ...quiet, stack: [...s.stack, item], priority: item.seat, passed: [], why: { k: "played", seat: item.seat, item }, nextId: s.nextId + 1 };
    }
    case "triggers": {
      // Triggers go on before whoever was about to act does (117.5), so who that is doesn't change.
      const on = triggerOrder(s, e.items).map((i, n) => ({ ...i, id: s.nextId + n }));
      return { ...s, ...quiet, stack: [...s.stack, ...on], passed: [], why: { k: "triggers" }, batch: on.map((i) => i.id), nextId: s.nextId + on.length };
    }
    case "pass": {
      const passed = [...s.passed, s.priority];
      if (s.order.every((x) => passed.includes(x))) return resolveTop(s);
      return { ...s, ...quiet, passed, priority: after(s, s.priority), why: { k: "passed", seat: s.priority } };
    }
    case "everyone":
      return resolveTop(s);
    case "special":
      return { ...s, ...quiet, passed: [], why: { k: "special", seat: s.priority } };
    case "remove":
      return { ...s, stack: s.stack.filter((i) => i.id !== e.id) };
    case "countered":
      return { ...s, stack: s.stack.filter((i) => i.id !== e.id), askCountered: false };
    case "split":
      return { ...s, stack: s.stack.map((i) => (i.id === e.id ? { ...i, splitSecond: e.on } : i)) };
    case "out": {
      // What they control leaves with them (800.4a). If they were about to act, the next player is.
      const order = s.order.filter((x) => x !== e.seat);
      const priority = s.priority === e.seat ? after(s, e.seat) : s.priority;
      return { ...s, ...quiet, order, stack: s.stack.filter((i) => i.seat !== e.seat), priority, passed: s.passed.filter((x) => x !== e.seat), why: { k: "left", seat: e.seat } };
    }
  }
}

/**
 * Every moment in a list of steps, for playing them back: "everyone" becomes one pass after another round the table, then
 * the moment when all of them have passed, then what it leads to.
 */
export function frames(start: StackState, events: readonly Event[]): { state: StackState; allPassed?: boolean }[] {
  const out: { state: StackState; allPassed?: boolean }[] = [];
  let s = start;
  for (const e of events) {
    if (e.t === "everyone") {
      while (s.order.some((x) => x !== s.priority && !s.passed.includes(x))) out.push({ state: (s = step(s, { t: "pass" })) });
      out.push({ state: { ...s, passed: s.order }, allPassed: true });
    }
    out.push({ state: (s = step(s, e)) });
  }
  return out;
}

/** The guide keeps its own list of steps, so its Undo never touches the tracker's life totals. */
export const replay = (start: StackState, events: readonly Event[]): StackState => events.reduce(step, start);

/** What the tracker holds for one game's guide: where the stack started, and what the table has added since. */
export type StackSession = { start: StackState; events: readonly Event[] };
/** Somebody has added something, so there is a stack to keep. Picking whose turn it is, or a player going out, isn't enough. */
export const begun = (events: readonly Event[]): boolean => events.some((e) => e.t !== "turn" && e.t !== "out");

/**
 * The stack against the game as it is now. It outlives the guide being closed, so the game can move on under it: a player
 * who went out takes what they had with them, one who came back by the tracker's Undo gets it back, and a new turn starts
 * over (nothing stays on the stack from one turn to the next). `all` is the whole table in turn order, `out` who has left.
 */
export function syncStack(was: StackSession | null, all: readonly number[], out: readonly number[], active: number): StackSession {
  const kept = was && was.start.active === active && was.start.order.join() === all.join() ? was.events : [];
  const gone = new Set(kept.flatMap((e) => (e.t === "out" ? [e.seat] : [])));
  const events = [
    ...kept.filter((e) => (e.t === "out" ? out.includes(e.seat) : e.t !== "turn" || begun(kept) || !out.includes(e.seat))),
    ...out.filter((seat) => !gone.has(seat)).map((seat): Event => ({ t: "out", seat })),
  ];
  return { start: newStack(all, active), events };
}

/** The guide's own Undo: the last thing the table added. A player going out is the tracker's to take back. */
export function undoStack(events: readonly Event[]): readonly Event[] {
  const at = events.findLastIndex((e) => e.t !== "out");
  return at < 0 ? events : events.filter((_, i) => i !== at);
}
