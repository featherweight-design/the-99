"use client";
// Per-deck card tags on the deck page (handoff `design_handoff_the99_card_tags`): the deck's tags, read on the server
// and handed to the rows, the Tags step and the By tag groups through one context (the way `DeckMaybeProvider` hands
// the Maybeboard). A page that is not the reader's own deck passes nothing: no Tags row, no By tag.
//
// Every write is Instant (`press-registry.md`): the drawn tags change in the frame of the press, the action runs
// behind it, and a refusal puts them back and says so where `error-placement.md` puts it. The drawn state is the
// server's read with the presses not yet seen in it laid on top (`Op`); each op is idempotent, so laying one on a read
// that already holds it changes nothing, and an answered op is dropped once a fresh read arrives (the actions
// revalidate the deck), as `useCardLocks` drops its overrides.
//
// Presses on one card run in order (a quick second tick cannot overtake the first), and a tag's Rename, Delete and
// Undo run in order; other cards and tags never wait.
//
// While a card's Tags step is open the By tag groups are HELD (READINESS clarification 1): the step's own rows move at
// the press, but the list under the panel keeps its groups, so the card's row (and the ⋮ the panel hangs from) does
// not leave its group or vanish under the reader. The groups catch up when the step closes.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { deckCardTagsCopy as c } from "../../lib/copy/deck-card-tags";
import { canonicalTag, normalizeTag, tagKey } from "../../lib/decks/card-tag-rules";
import type { DeckCardTags } from "../../lib/decks/card-tags";
import { captureClientError } from "../../lib/sentry/capture-client";
import { deleteDeckTag, renameDeckTag, restoreDeckTag, setCardTag, type TagActionResult } from "../../app/decks/card-tag-actions";
import { DeckRefusalToast } from "./token-refusal-toast";
import { TagDeletedToast } from "./tag-deleted-toast";

/** Card -> its tags, in the order the player put them on (the Tags row's hint names the first, T1). */
type TagMap = ReadonlyMap<string, readonly string[]>;
type Op = { id: number; apply: (m: Map<string, string[]>) => void; answered: boolean };

/** A refused tick or Add, drawn under its row (W1) or under New tag… (W2) while the card's step is open. */
export type TagRefusal = { tag: string; where: "row" | "new"; message: string; words: string };

export type DeckCardTagsHandle = {
  /** The card's tags as drawn now: the Tags row's hint and the step's ticks. */
  tagsOf: (oracleId: string) => readonly string[];
  /** The card's tags as the By tag groups draw them: held while a step is open. */
  groupTagsOf: (oracleId: string) => readonly string[];
  /** Every tag in the deck, A to Z, with how many cards carry it (drawn now). */
  all: readonly { tag: string; n: number }[];
  /** As `all`, held with the groups. */
  groupAll: readonly { tag: string; n: number }[];
  /** The reader's tags from their other decks this deck does not use yet (X1), most decks first. */
  elsewhere: readonly { tag: string; decks: number }[];
  /** A tick: the tag on or off this card. */
  toggle: (oracleId: string, tag: string, on: boolean) => void;
  /** New tag…'s Add, or a tick under From your other decks: an existing spelling is reused case-blind (T4, X2). */
  create: (oracleId: string, raw: string, where: TagRefusal["where"]) => void;
  /** A tag group's ⋮ Rename tag: Save. Merges into an existing tag case-blind. */
  rename: (from: string, to: string) => void;
  /** A tag group's ⋮ Delete tag: off every card, with the receipt's Undo. */
  remove: (tag: string) => void;
  refusalOf: (oracleId: string) => TagRefusal | null;
  /** The card's Tags step is open now: its refusals draw in the step, else under the card's row. */
  stepOpen: (oracleId: string) => boolean;
  /** A card's Tags step opened or closed: the groups hold while any step is open. */
  hold: (oracleId: string) => void;
  release: (oracleId: string) => void;
};

const Ctx = createContext<DeckCardTagsHandle | null>(null);
export const useDeckCardTags = () => useContext(Ctx);

const sorted = (tags: Iterable<string>) => [...tags].sort((a, b) => a.localeCompare(b));

function toMap(read: DeckCardTags): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const { oracleId, tag } of read.tags) m.set(oracleId, [...(m.get(oracleId) ?? []), tag]);
  return m;
}

function counts(map: TagMap) {
  const n = new Map<string, number>();
  for (const tags of map.values()) for (const t of tags) n.set(t, (n.get(t) ?? 0) + 1);
  return sorted(n.keys()).map((tag) => ({ tag, n: n.get(tag)! }));
}

// The ops: each is idempotent, and matches tags case-blind as the server does.
const setOn = (oracleId: string, tag: string, on: boolean) => (m: Map<string, string[]>) => {
  const cur = m.get(oracleId) ?? [];
  const has = cur.some((t) => tagKey(t) === tagKey(tag));
  if (on && !has) m.set(oracleId, [...cur, tag]);
  if (!on && has) m.set(oracleId, cur.filter((t) => tagKey(t) !== tagKey(tag)));
};
const renameOp = (from: string, to: string) => (m: Map<string, string[]>) => {
  for (const [id, tags] of m) {
    if (!tags.some((t) => tagKey(t) === tagKey(from))) continue;
    // In the renamed tag's place; a rename onto a tag the card already carries merges the two (clarification 4).
    const merged = tags.some((t) => tagKey(t) === tagKey(to) && tagKey(t) !== tagKey(from));
    m.set(id, tags.flatMap((t) => (tagKey(t) === tagKey(from) ? (merged ? [] : [to]) : tagKey(t) === tagKey(to) ? [to] : [t])));
  }
};
const deleteOp = (tag: string) => (m: Map<string, string[]>) => {
  for (const [id, tags] of m) m.set(id, tags.filter((t) => tagKey(t) !== tagKey(tag)));
};
const restoreOp = (tag: string, ids: readonly string[]) => (m: Map<string, string[]>) => {
  for (const id of ids) setOn(id, tag, true)(m);
};

/** The one lane every tag-wide write (Rename, Delete, Undo) runs in. */
const TAG_LANE = "tags";

/** A failed or absent read (`read` null) draws the page bare: no Tags row, no By tag. */
export function DeckCardTagsProvider({ deckId, read, children }: { deckId: string; read: DeckCardTags | null; children: ReactNode }) {
  if (!read) return <>{children}</>;
  return <TagsScope deckId={deckId} read={read}>{children}</TagsScope>;
}

type Deleted = { key: number; tag: string; oracleIds: string[] };

function TagsScope({ deckId, read, children }: { deckId: string; read: DeckCardTags; children: ReactNode }) {
  const [ops, setOps] = useState<readonly Op[]>([]);
  const nextId = useRef(0);
  const lanes = useRef(new Map<string, Promise<unknown>>());
  const [refusals, setRefusals] = useState<ReadonlyMap<string, TagRefusal>>(() => new Map());
  const [toast, setToast] = useState<{ key: number; title: string; detail?: string } | null>(null);
  const [deleted, setDeleted] = useState<Deleted | null>(null);
  // Steps open now, by card; the groups hold while there is one.
  const [holding, setHolding] = useState<ReadonlySet<string>>(() => new Set());
  const [held, setHeld] = useState<TagMap | null>(null);

  // A fresh read holds every answered op: drop them, during render (React's adjust-on-prop-change), so no frame draws
  // the new read with a stale op on it. One still in flight stays laid on top.
  const [seenRead, setSeenRead] = useState(read);
  if (seenRead !== read) {
    setSeenRead(read);
    if (ops.some((o) => o.answered)) setOps(ops.filter((o) => !o.answered));
  }

  const map = useMemo<TagMap>(() => {
    const m = toMap(read);
    for (const op of ops) op.apply(m);
    for (const [k, v] of m) if (v.length === 0) m.delete(k);
    return m;
  }, [read, ops]);
  const all = useMemo(() => counts(map), [map]);
  const groupMap = held ?? map;
  const groupAll = useMemo(() => (held ? counts(held) : all), [held, all]);
  const elsewhere = useMemo(
    () => read.elsewhere.filter((e) => !all.some((t) => tagKey(t.tag) === tagKey(e.tag))),
    [read.elsewhere, all],
  );

  // The map a held step froze: read in `hold` without making `hold` change with every press.
  const mapRef = useRef(map);
  useEffect(() => {
    mapRef.current = map;
  }, [map]);

  const hold = useCallback((oracleId: string) => {
    setHolding((s) => new Set(s).add(oracleId));
    setHeld((h) => h ?? mapRef.current);
  }, []);
  const release = useCallback((oracleId: string) => {
    setHolding((s) => {
      const n = new Set(s);
      n.delete(oracleId);
      if (n.size === 0) setHeld(null);
      return n;
    });
  }, []);

  const clearRefusal = useCallback((oracleId: string) => {
    setRefusals((m) => {
      if (!m.has(oracleId)) return m;
      const n = new Map(m);
      n.delete(oracleId);
      return n;
    });
  }, []);

  // One press: its op is drawn now, the action runs in its lane behind it, and the op goes on a refusal.
  // Two kinds of lane. A card's ticks run in the card's own lane, and wait for any tag-wide write already out (a tick
  // on a tag mid-rename must reach the server after the rename). Rename, Delete and Undo run in ONE deck-wide lane and
  // wait for every card's ticks already out: a rename changes the name the next press uses, so presses on a tag are
  // ordered by name only if every tag-wide write shares a lane (code review, card tags UI).
  const press = useCallback(<R extends { ok: boolean }>(
    lane: `card:${string}` | typeof TAG_LANE,
    apply: Op["apply"],
    action: () => Promise<R>,
    where: string,
    onRefused: (message: string | null) => void,
    onDone?: (r: R) => void,
  ) => {
    const id = ++nextId.current;
    setOps((list) => [...list, { id, apply, answered: false }]);
    const drop = () => setOps((list) => list.filter((o) => o.id !== id));
    const waits = lane === TAG_LANE ? [...lanes.current.values()] : [lanes.current.get(lane), lanes.current.get(TAG_LANE)];
    const prior = Promise.all(waits.map((p) => p?.catch(() => undefined)));
    const next: Promise<unknown> = prior.then(async () => {
      try {
        const r = await action();
        if (!r.ok) {
          drop();
          onRefused((r as unknown as { message: string }).message);
          return;
        }
        // Answered: kept until the next read of the deck, which holds it (the revalidate runs in `after()`, so the page
        // reads afresh on its next visit or refresh, as the lock overrides do).
        setOps((list) => list.map((o) => (o.id === id ? { ...o, answered: true } : o)));
        onDone?.(r);
      } catch (e) {
        captureClientError(where, e);
        drop();
        onRefused(null);
      }
    }).finally(() => {
      if (lanes.current.get(lane) === next) lanes.current.delete(lane);
    });
    lanes.current.set(lane, next);
  }, []);

  // A tick's or an Add's refusal, kept by card until its next press: under the tag's row or New tag…'s field while the
  // card's step is open (W1, W2), else under the card's own row in the list, back in place (W3).
  const refuseTick = useCallback((oracleId: string, tag: string, where: TagRefusal["where"], words = tag) => (message: string | null) => {
    setRefusals((m) => new Map(m).set(oracleId, { tag, where, message: message ?? c.refused, words }));
  }, []);

  const toggle = useCallback((oracleId: string, tag: string, on: boolean) => {
    clearRefusal(oracleId);
    press(`card:${oracleId}`, setOn(oracleId, tag, on), () => setCardTag(deckId, oracleId, tag, on), "tags.set", refuseTick(oracleId, tag, "row"));
  }, [deckId, press, clearRefusal, refuseTick]);

  const create = useCallback((oracleId: string, raw: string, where: TagRefusal["where"]) => {
    clearRefusal(oracleId);
    const typed = normalizeTag(raw);
    if (!typed) {
      setRefusals((m) => new Map(m).set(oracleId, { tag: raw, where, message: c.emptyField, words: raw }));
      return;
    }
    // The spelling the server will store, so the row drawn now is the row the read brings.
    const tag = canonicalTag(typed, all.map((t) => t.tag), read.elsewhere.map((t) => t.tag));
    press(`card:${oracleId}`, setOn(oracleId, tag, true), () => setCardTag(deckId, oracleId, tag, true), "tags.create", refuseTick(oracleId, tag, where, raw));
  }, [deckId, press, clearRefusal, refuseTick, all, read.elsewhere]);

  const rename = useCallback((from: string, raw: string) => {
    const typed = normalizeTag(raw);
    if (!typed || typed === from) return;
    const to = canonicalTag(typed, all.filter((t) => tagKey(t.tag) !== tagKey(from)).map((t) => t.tag), read.elsewhere.map((t) => t.tag));
    press(TAG_LANE, renameOp(from, to), () => renameDeckTag(deckId, from, to), "tags.rename",
      // The step has closed and the group is back under its old name: nothing holds a line, so the toast names it.
      (message) => setToast({ key: Date.now(), title: message ?? c.renameRefused, detail: from }));
  }, [deckId, press, all, read.elsewhere]);

  // Each receipt's cards as the Delete answered them, for an Undo already queued behind it.
  const latestDeleted = useRef(new Map<number, { oracleIds: string[]; dormant: string[] }>());
  // Deletes the server refused: an Undo already queued behind one has nothing to put back, so it sends nothing.
  const refusedDeletes = useRef(new Set<number>());

  const remove = useCallback((tag: string) => {
    const oracleIds = [...map].filter(([, tags]) => tags.some((t) => tagKey(t) === tagKey(tag))).map(([id]) => id);
    // The receipt is drawn at the press, with the cards the tag is drawn on now; the server's answer names the cards
    // it actually came off, and Undo puts it back on those.
    const key = Date.now();
    setDeleted({ key, tag, oracleIds });
    press(TAG_LANE, deleteOp(tag), (): Promise<{ ok: boolean; message?: string; oracleIds?: string[]; dormant?: string[] }> => deleteDeckTag(deckId, tag), "tags.delete",
      (message) => {
        refusedDeletes.current.add(key);
        setDeleted((d) => (d?.key === key ? null : d));
        setToast({ key: Date.now(), title: message ?? c.deleteRefused(tag) });
      },
      (r) => {
        if (r.oracleIds) latestDeleted.current.set(key, { oracleIds: r.oracleIds, dormant: r.dormant ?? [] });
        if (r.oracleIds) setDeleted((d) => (d?.key === key ? { ...d, oracleIds: r.oracleIds! } : d));
      });
  }, [deckId, press, map]);


  const undoDelete = useCallback((d: Deleted) => {
    setDeleted(null);
    // In the tag-wide lane, so an Undo pressed before Delete answered runs after it.
    press(TAG_LANE, restoreOp(d.tag, d.oracleIds),
      (): Promise<TagActionResult> => {
        // The Delete's answer names the cards (and the dormant ones): read it when the lane reaches this press.
        if (refusedDeletes.current.has(d.key)) return Promise.resolve({ ok: true, tag: d.tag } as const);
        const answered = latestDeleted.current.get(d.key);
        return restoreDeckTag(deckId, d.tag, answered?.oracleIds ?? d.oracleIds, answered?.dormant ?? []);
      },
      "tags.undo", (message) => setToast({ key: Date.now(), title: message ?? c.undoRefused(d.tag) }));
  }, [deckId, press]);

  const tagsOf = useCallback((id: string) => map.get(id) ?? [], [map]);
  const groupTagsOf = useCallback((id: string) => groupMap.get(id) ?? [], [groupMap]);
  const refusalOf = useCallback((id: string) => refusals.get(id) ?? null, [refusals]);
  const stepOpen = useCallback((id: string) => holding.has(id), [holding]);

  const value = useMemo<DeckCardTagsHandle>(
    () => ({ tagsOf, groupTagsOf, all, groupAll, elsewhere, toggle, create, rename, remove, refusalOf, stepOpen, hold, release }),
    [tagsOf, groupTagsOf, all, groupAll, elsewhere, toggle, create, rename, remove, refusalOf, stepOpen, hold, release],
  );
  return (
    <Ctx.Provider value={value}>
      {children}
      {deleted ? (
        <TagDeletedToast
          key={deleted.key}
          tag={deleted.tag}
          count={deleted.oracleIds.length}
          onUndo={() => undoDelete(deleted)}
          onDone={() => setDeleted((d) => (d?.key === deleted.key ? null : d))}
        />
      ) : null}
      {toast ? <DeckRefusalToast key={toast.key} kind="tags-refused" title={toast.title} detail={toast.detail} onDone={() => setToast(null)} /> : null}
    </Ctx.Provider>
  );
}
