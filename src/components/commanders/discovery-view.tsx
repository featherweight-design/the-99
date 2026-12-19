"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import type { RoleBasis } from "../../lib/profile/build";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { filterByColors } from "../../lib/commanders/filter";
import {
  discoverSort,
  laneQuery,
  parseLaneParams,
  type LaneParams,
} from "../../lib/commanders/lane-params";
import { discoveryCopy, themeWords } from "../../lib/copy/commander-discovery";
import { filterCopy } from "../../lib/copy/lanes";
import { planeCopy } from "../../lib/copy/commanders-plane";
import { colorWords, guildLabel } from "../../lib/copy/color-labels";
import { inSets as inSetsOf, ordered, searchRows, settleOrder, upper, withThemes } from "../../lib/discovery/window";
// Not type-only: `decodeDiscovery` runs on the client. Safe to import as a
// value because `encode.ts` imports nothing but types from `list.ts`, which
// reaches `src/db/index.ts` (whose body throws when DATABASE_URL is unset), so
// the database module never comes with it. `window.ts` holds to the same rule.
import { decodeDiscovery, isDrawn, type DiscoveryRow, type EncodedDiscovery } from "../../lib/discovery/encode";
import { useDrawFields } from "./use-draw-fields";
import { FieldsFailed } from "../ui/fields-failed";
import { withheldFieldsCopy } from "../../lib/copy/withheld-fields";
import { filePrintedIn, type LanePrintedIn, type PrintedInSet } from "../../lib/sets/printed-in";
import { fileThemes, type LaneThemes, type ThemeInfo } from "../../lib/themes/commander-themes";
import { mergeSets, printedInOptions } from "../../lib/commanders/printed-in-lane";
import { printedInLabel, themeLabelFromSlug } from "./rack/chip-line";
import { FilterRack } from "./rack/filter-rack";
import type { ThemeOption } from "./rack/theme-control";
import { PageHeader } from "./page-header";
import { CommanderRow } from "./commander-row";
import { CommanderUndoRow } from "./commander-undo-row";
import { useStandingHides } from "./use-standing-hides";
import { commanderDetailHref } from "./list-nav";
import { useDiscoveryCache } from "./discovery-cache";
import { useWindowRestore } from "./use-window-restore";
import { laneHref, useRerankAnnouncement } from "./list-nav";
import { usePlace } from "./place-paths";
// Imported, never redeclared: it is 25, and the reveal band only lines up with
// the shipped control if both windows step by the same number.
import {
  EndOfRanking, REVEAL_STEP, RevealControl, revealAnnouncement,
} from "./reveal-control";
import { DiscoveryEmpty, FloorEmpty, NoDecksBanner, SearchPending } from "./discovery-empty";
import { ExclusionLine } from "./exclusion-line";
import { resolveExclusionLine } from "../../lib/commanders/exclusion-line";
import { ZERO_PRIMARY, ZERO_SECONDARY, ZeroState } from "../ui/zero-state";
import { GhostButton, PrimaryButton } from "../ui/button";
import { ExcludedMatchAside } from "./excluded-match";
import { AllHiddenEmpty } from "./all-hidden-empty";
import { HIDDEN_PATH } from "../../lib/commanders/place-paths";
import { FLOOR_PCT } from "../../lib/discovery/floor";
import { findExcludedMatches, hideCommanderAction } from "../../app/commanders/actions";
// Type-only for the same reason `DiscoveryList` is: the module it comes from is
// imported by the server action, which reaches the database.
import type { ExcludedMatch } from "../../lib/discovery/excluded-match";
import {
  resolveExcludedReport,
  type ColourExcludedMatch,
} from "../../lib/commanders/excluded-report";
import { mirrorUrl } from "../../lib/url/mirror";
import { ArrivalOrder } from "@/components/ui/arrival-queue";

// The empty-state strings, aliased once: four call sites below name them, and
// `discoveryCopy.empty.` on each would bury the key that actually differs.
const emptyCopy = discoveryCopy.empty;

// One frozen array, so "the server has said nothing about this query" is the
// same value every render and the report memo below does not re-run for it.
const EMPTY_MATCHES: ExcludedMatch[] = [];
/** One empty selection, so a memo reading it holds still across renders. */
const NO_SETS: string[] = [];
const NO_THEMES: string[] = [];


/**
 * Discovery's list is its own client component rather than an adaptation of
 * `CommandersView`: that one takes `CommanderListItem[]` and holds the owned
 * lane's two client-side rankings and its `ScoreDelta` state, none of which
 * discovery has. Fabricating a score or a synergy state to fit its props would
 * put invented numbers one prop away from a surface whose premise is that every
 * figure prints its denominator.
 *
 * There is no availability control here, and no way to ask for one. The lane
 * scores against the whole collection, always: the novelty floor read whichever
 * pool was selected, so the control silently removed rows from a list it only
 * claimed to reorder.
 */
export function DiscoveryView({
  encoded,
  printedIn,
  themes,
  chooseLink = false,
  basis,
}: {
  encoded: EncodedDiscovery;
  /** The role basis `encoded` was counted by: always labels (LABEL_ROLE_COUNTS retired, Hugh
      2026-10-31), unless the label read fell back to the classifier. The fields fetch names it, so a
      later batch never mixes in the other's figures. */
  basis: RoleBasis;
  /** `Printed in ▾`'s index for `encoded`'s rows, aligned by position. Absent when the read
      failed, and then the control is not drawn and a `?p=` is not applied. */
  printedIn?: LanePrintedIn;
  /** `Themes`'s index for `encoded`'s rows, aligned by position. Absent when the read failed, and
      then a `?t=` is not applied. */
  themes?: LaneThemes;
  /** Help me choose's link on the result line; the route passes the feature's flag. */
  chooseLink?: boolean;
}) {
  // Decoded once per payload, and memoised on it: the cache below files rankings
  // by identity, so a fresh object every render would refile the same ranking on
  // every one of them.
  const served = useMemo(() => decodeDiscovery(encoded), [encoded]);
  // Shadowing the prop, so everything below reads the ranking that is on screen
  // without caring whether it arrived from the server this navigation or came
  // back out of the cache. A ranking already seen this visit is served with no
  // request at all, which is also what makes the design table's "motion: none"
  // true for it — there is nothing to wait for.
  const { view: discovery, viewBasis, serve, forget } = useDiscoveryCache(served, basis);
  // Each row's sets, keyed by slug (only a drawn row carries its oracle id). Filed from every payload
  // this visit has seen rather than replaced: a card's printings do not depend on which ranking
  // shipped it, and a cached ranking has no index of its own when it comes back. Adjusted during
  // render, like the ranking cache, so no frame shows rows without their sets.
  const [filedFrom, setFiledFrom] = useState<LanePrintedIn | undefined>(undefined);
  const [codesBySlug, setCodesBySlug] = useState<Map<string, string[]> | null>(null);
  const [knownSets, setKnownSets] = useState<PrintedInSet[]>([]);
  // Each row's themes, filed the same way and for the same reason.
  const [themesFrom, setThemesFrom] = useState<LaneThemes | undefined>(undefined);
  const [themesBySlug, setThemesBySlug] = useState<Map<string, string[]> | null>(null);
  // Every theme any payload this visit has seen named, by slug: a label for a chip or a pick whose
  // row a later ranking no longer carries.
  const [knownThemes, setKnownThemes] = useState<Map<string, ThemeInfo>>(new Map());
  if (themes !== themesFrom) {
    setThemesFrom(themes);
    if (themes) {
      setThemesBySlug((m) => fileThemes(new Map(m ?? []), served.items.map((r) => r.slug), themes));
      setKnownThemes((known) => {
        const next = new Map(known);
        for (const t of themes.themes) next.set(t.slug, t);
        return next;
      });
    } else {
      // A failed read is the control's absence, as for `Printed in`: keeping the old map would go
      // on filtering rows this payload never indexed.
      setThemesBySlug(null);
      setKnownThemes(new Map());
    }
  }
  if (printedIn !== filedFrom) {
    setFiledFrom(printedIn);
    if (printedIn) {
      setCodesBySlug((m) => filePrintedIn(new Map(m ?? []), served.items.map((r) => r.slug), printedIn));
      setKnownSets((known) => mergeSets(printedIn.sets, known));
    } else {
      // A server payload that arrives with no index is a failed read, and the contract for that is
      // the control's absence. Keeping the earlier map would go on filtering, and would drop any
      // row this payload carries that the map never covered.
      setCodesBySlug(null);
      setKnownSets([]);
    }
  }
  // The rows hidden from this list in this visit, each an Undo row in its place until the reader leaves the tab
  // (hide a commander, README §2). The hide drops the reader's list cache, so the next payload of this sort (often
  // the action's own response) no longer carries the row: it is put back where it stood, and the ranks renumbered
  // over the list it stands in, so rows below keep their numbers while it does. Another sort's ranking held in the
  // client cache still carries it if it was served before the hide, and there it draws as the Undo row too: a sort
  // flip never brings a hidden row back.
  //
  // A ranking read AFTER a hide lacks the row and has no place for it, so it draws no Undo row: the row is hidden
  // there, as asked. Once the hide is undone, every such ranking filed in the client cache is dropped (`onUndone`),
  // so flipping to it reads it fresh, with the row back where it ranks.
  const hides = useStandingHides<DiscoveryRow>();
  const { restore, standing } = hides;
  const items = useMemo(() => {
    const restored = restore(discovery.items, discovery.sort);
    if (restored === discovery.items) return restored;
    // The server ranks every row it ships 1..n in list order (`assembleDiscoveryWithIds`), so the list with its
    // Undo rows back in is renumbered the same way, from the first row the restore moved: every row above it is
    // the payload's own, numbered as served. A withheld row has no rank yet and is numbered too: its fields come
    // from the payload that no longer carries the hidden row, whose rank for it is one short per row put back above
    // it, and a rank the row holds wins over the one its fields bring (`useWithheldFields`).
    let first = 0;
    while (first < restored.length && restored[first] === discovery.items[first]) first++;
    const out = restored.slice();
    for (let i = first; i < out.length; i++) {
      if (out[i].rank !== i + 1) out[i] = { ...out[i], rank: i + 1 };
    }
    return out;
  }, [restore, discovery.items, discovery.sort]);
  // The lists a press places its row in, read when it is pressed and again by Try again: kept current here rather
  // than closed over by the render that drew the row.
  const pressLists = useRef<readonly (readonly [string, readonly DiscoveryRow[]])[]>([]);
  useEffect(() => {
    pressLists.current = [[discovery.sort, items]];
  }, [discovery.sort, items]);
  const readPressLists = useCallback(() => pressLists.current, []);
  // An undone hide: every ranking filed in the cache that the row was not placed in and does not carry was read
  // after the hide, so it is dropped and read fresh when it is asked for again.
  const forgetReadAfter = useCallback(
    (slug: string, placed: ReadonlySet<string>) =>
      forget((sort, list) => !placed.has(sort) && !list.items.some((r) => r.slug === slug)),
    [forget],
  );

  const place = usePlace();
  const search = useSearchParams();
  const router = useRouter();
  // #338's contract: a control whose flip is a server round-trip says so for the
  // duration. Order is the only control left that can reach the server, and only
  // for the two of its values that name a ranking — and even then it usually does
  // not: a cache hit answers in memory and this never turns true.
  const [navPending, startNav] = useTransition();

  // One parameter object for the whole rack, seeded off the URL — the lane flip
  // carries `?c=` and `?q=` across, so a reader who filtered to Golgari arrives
  // here with those pips lit rather than with params the list ignores.
  //
  // `order` is the exception: two of its five values are what the server ranks
  // on, and `loadDiscovery` downgrades `new` to the fit ranking when there is no
  // deck to measure novelty from. The ranking that actually came back wins over
  // the one the URL asked for — but only ever by replacing `new`, since the other
  // four all ask for the fit ranking and get it.
  const [params, setParams] = useState<LaneParams>(() =>
    settleOrder(parseLaneParams(search, "discover"), served.sort),
  );
  const colors = useMemo(() => upper(params.colors), [params.colors]);

  // The query the reader has stopped typing. The list narrows on every keystroke
  // — that feedback is the point, and the rows are already in memory — but the
  // URL, the window reset and the server lookup all wait for the typing to stop:
  // a request per keystroke would ask the index seven questions for one word,
  // and a history entry per keystroke would bury the page the player arrived on.
  const [settledQuery, setSettledQuery] = useState(params.q);
  useEffect(() => {
    const timer = setTimeout(() => setSettledQuery(params.q), 350);
    return () => clearTimeout(timer);
  }, [params.q]);
  // The parameters as the URL and the server see them, as opposed to the ones
  // the rack and the list are under. They differ only in `q`, and only for the
  // 350ms the debounce lasts.
  const settled = useMemo(
    () => ({ ...params, q: settledQuery }),
    [params, settledQuery],
  );

  // Mirror the rack to the URL through the History API rather than
  // `router.replace`: a replace is a navigation, and everything here except a
  // ranking flip narrows a list the client already holds. `laneQuery` writes defaults
  // as absences and copies every parameter this lane does not own off the live
  // URL, so nothing another surface left behind is dropped.
  //
  // Never while a ranking flip is in flight. Next intercepts
  // `history.replaceState` and adopts the URL into router state, keeping the tree
  // it already has; doing that to the URL the pending navigation is *heading for*
  // makes that navigation look like one that has already happened, and its
  // payload is dropped on arrival. The flip fetched the novelty ranking and then
  // rendered the fit list — the whole of the defect. The router writes the URL
  // itself when the payload lands, and this effect re-runs on the way out of
  // pending to pick up anything typed meanwhile.
  useEffect(() => {
    if (navPending) return;
    const { pathname, search: live } = window.location;
    const next = laneQuery(new URLSearchParams(live), settled, "discover");
    mirrorUrl(`${pathname}${next}`);
  }, [settled, navPending]);

  // The ranking the server actually produced, reconciled during render rather
  // than in an effect: an effect would paint the control on the order that was
  // asked for once before correcting it to the one that came back.
  const [prevList, setPrevList] = useState(discovery);
  if (discovery !== prevList) {
    setPrevList(discovery);
    setParams((p) => settleOrder(p, discovery.sort));
  }

  const [shown, setShown] = useState(REVEAL_STEP);

  // Every control on the rack lands here. Only a change of RANKING reaches the
  // server, which is narrower than a change of order: three of the five orders
  // arrange the fit ranking, so flipping between them asks the server nothing.
  // Even a ranking flip goes to the cache first — `serve` reports a miss rather
  // than throwing, so the navigation is the fallback and the URL ends up the same
  // either way.
  const update = useCallback(
    (next: LaneParams) => {
      setParams(next);
      const sort = discoverSort(next.order);
      if (sort === discoverSort(params.order)) return;
      const asked = { ...next, q: settledQuery };
      if (serve(sort, asked)) return;
      const { pathname, search: live } = window.location;
      const href = `${pathname}${laneQuery(new URLSearchParams(live), asked, "discover")}`;
      startNav(() => router.replace(href, { scroll: false }));
    },
    [params.order, settledQuery, serve, router],
  );

  // Search narrows before colour, so the colour figures below describe the list
  // the reader is actually looking at. The steps live in `lib/discovery/window`,
  // which the server reads too, to know the URL's first window.
  const searched = useMemo(() => searchRows(items, params.q), [items, params.q]);

  // `Printed in` (decision 9). With no index the selection is not applied: there is nothing to
  // apply it against, and the control is not drawn either.
  const setCodes = codesBySlug ? params.printedIn : NO_SETS;
  // With no index the selection filters nothing, so the rack must not draw its chip or count it on
  // the badge either: a chip over an unfiltered list says the list was narrowed when it was not.
  // `Themes` likewise: with no index the pick filters nothing, so it is neither chipped nor counted.
  const themeCodes = themesBySlug ? params.themes : NO_THEMES;
  const rackParams = useMemo(
    () => ({
      ...params,
      printedIn: codesBySlug ? params.printedIn : NO_SETS,
      themes: themesBySlug ? params.themes : NO_THEMES,
    }),
    [codesBySlug, themesBySlug, params],
  );
  const inSets = useCallback(
    <T extends { slug: string }>(rows: T[]): T[] => inSetsOf(rows, codesBySlug, setCodes),
    [codesBySlug, setCodes],
  );
  // Search, then sets, then colour, so each figure below answers for the control it names.
  const inThemes = useCallback(
    <T extends { slug: string }>(rows: T[]): T[] => withThemes(rows, themesBySlug, themeCodes, params.themeMatch),
    [themesBySlug, themeCodes, params.themeMatch],
  );
  const narrowed = useMemo(() => inThemes(inSets(searched)), [inThemes, inSets, searched]);

  const filtered = useMemo(
    () => ordered(filterByColors(narrowed, colors, params.match), params.order),
    [narrowed, colors, params.match, params.order],
  );

  // The panel's rows: the sets this ranking's rows were printed in, each counting the rows the
  // OTHER controls leave. Search is not one of them, as on /collection's Set.
  const setOptions = useMemo(
    () =>
      codesBySlug
        ? printedInOptions(
            knownSets,
            codesBySlug,
            items.map((r) => r.slug),
            filterByColors(items, colors, params.match).map((r) => r.slug),
            setCodes,
          )
        : undefined,
    [codesBySlug, knownSets, items, colors, params.match, setCodes],
  );

  // `Themes`'s rows: every theme this visit knows, each counting the rows the OTHER controls leave
  // (search, colors and sets; not the themes themselves, so a pick never zeroes its siblings under
  // Any). Most commanders first, ties alphabetical. A theme the other controls leave at 0 stays in
  // place and cannot be picked, unless it is picked already: that one must stay removable.
  const themeOptions = useMemo((): ThemeOption[] | undefined => {
    if (!themesBySlug || knownThemes.size === 0) return undefined;
    const counts = new Map<string, number>();
    for (const r of filterByColors(inSets(searched), colors, params.match)) {
      for (const slug of themesBySlug.get(r.slug) ?? []) counts.set(slug, (counts.get(slug) ?? 0) + 1);
    }
    return [...knownThemes.values()]
      .map((t) => {
        const count = counts.get(t.slug) ?? 0;
        return {
          code: t.slug,
          label: t.label,
          hint: t.typal ? filterCopy.themes.typal : undefined,
          count,
          disabled: count === 0 && !params.themes.includes(t.slug),
        };
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [themesBySlug, knownThemes, inSets, searched, colors, params.match, params.themes]);

  // What `Exactly` costs against `Any`, counted over the SAME searched list on
  // both sides so the figure answers for one control alone. The defect this
  // replaced composed colour and search in a single memo, so the aside printed a
  // figure with the name search folded into it. Null when the mode is off, when
  // no pip is lit, or when the two modes agree — a "0 excluded" aside is noise.
  const excludedByExactly = useMemo(() => {
    if (params.match !== "exactly" || colors.length === 0) return null;
    const loose = filterByColors(narrowed, colors, "contains").length;
    const diff = loose - filterByColors(narrowed, colors, "exactly").length;
    return diff > 0 ? diff : null;
  }, [narrowed, colors, params.match]);

  const [announcement, setAnnouncement] = useState("");
  // The re-rank happens on the server, so the message names the count that came
  // back with the new ordering rather than one predicted at click time — and the
  // server's count, not the filtered one: a colour filter is a client-side
  // narrowing the re-rank never touched.
  // `items.length`, not `candidateCount`: the latter counts every candidate found
  // before the novelty sort's exclusions, and the message names what is on the
  // list — it literally says "clear the floor".
  //
  // Nothing else announces here. The rack's result line is a live region of its
  // own and already speaks every client-side narrowing; a second region saying
  // the same thing would read a chorus after each keystroke.
  const rankedCount = discovery.items.length;
  const sortMessage = useCallback(
    (s: "fit" | "new") => discoveryCopy.sort.announce(s, rankedCount),
    [rankedCount],
  );
  useRerankAnnouncement(discovery.sort, sortMessage, setAnnouncement);

  // The window goes back to the top whenever the list underneath it changes — a
  // ranking flip, which is a server round-trip returning a differently ordered
  // list under this same mounted component, and every client-side narrowing and
  // reorder. Keeping the old depth would open the list part-way down a ranking
  // the player has not seen the top of: rank 800 under one filter is a different
  // commander under the next.
  //
  // Adjusted during render rather than in an effect, which is what React
  // prescribes for state derived from a prop change — an effect would render the
  // deep window once before correcting it.
  const listKey = [
    discovery.sort,
    colors.join(""),
    params.match,
    params.order,
    settledQuery.trim(),
  ].join(":");
  const [prevListKey, setPrevListKey] = useState(listKey);
  if (listKey !== prevListKey) {
    setPrevListKey(listKey);
    setShown(REVEAL_STEP);
  }

  // The reveal's announcement and focus move, derived from the *committed*
  // window rather than written in the click handler: the row to focus does not
  // exist yet when the handler runs, and reading `shown` there would let two
  // fast clicks announce a range that was never revealed. Same shape as the
  // owned lane's, which is why both send `revealAnnouncement`.
  //
  // A layout effect, and the re-rank announcement above is a plain effect, so a
  // flip's message always lands after this one clears the region.
  // THE ROWS ON SCREEN, which are not always `filtered.slice(0, shown)`. The page ships draw
  // fields for its own first window only (list payload plan, PR 3), and the rest arrive in the
  // background. A reveal or a filter that reaches rows whose fields have not landed yet keeps the
  // rows already drawn on screen, the list `aria-busy`, until they do: about one round trip, and
  // no drawn waiting state, which would be a Design question this does not answer.
  const wanted = useMemo(() => filtered.slice(0, shown), [filtered, shown]);
  // An Undo row draws a name and nothing else, so its fields are never asked for: the route reads a payload that
  // no longer carries a hidden row, and a wanted row it leaves out reads the whole page again.
  const fetchWanted = useMemo(() => wanted.filter((r) => standing(r.slug) === null), [wanted, standing]);
  const refreshStale = useCallback(() => router.refresh(), [router]);
  // The DRAWN ranking's basis, not the prop's: a ranking served from the cache was counted by the
  // basis of the payload that filed it, which an app-wide flip since may have moved off. Over the
  // payload as served, never the restored list: fields belong to the payload they complete, and the
  // restored list is a new array at every hide and undo.
  const { resolve, failed: fieldsFailed, retry: retryFields } = useDrawFields({ sort: discovery.sort, basis: viewBasis }, discovery.items, fetchWanted, refreshStale);
  const resolvedWanted: (DiscoveryRow | null)[] = wanted.map((r) => (standing(r.slug) === null ? resolve(r) : r));
  const complete = resolvedWanted.every((r) => r !== null);
  // The last rows drawn WHOLE, kept as drawn: a change of order resolves against another
  // ranking's fields, which the rows on screen may not have. Every row here is drawn, or an Undo row.
  const [held, setHeld] = useState<{ from: DiscoveryRow[]; rows: DiscoveryRow[] }>(() => ({
    from: wanted,
    rows: resolvedWanted.filter((r): r is DiscoveryRow => r !== null),
  }));
  if (complete && held.from !== wanted) {
    setHeld({ from: wanted, rows: resolvedWanted as DiscoveryRow[] });
  }
  const rows = complete ? (resolvedWanted as DiscoveryRow[]) : held.rows;
  // The window the reader can see, for the reveal's focus and announcement: a row whose fields
  // are still arriving is not revealed yet, so neither is it announced or focused.
  const settledShown = complete ? shown : held.rows.length;
  // Back from a commander lands here again: the window and scroll the reader left come back with
  // the history entry, and a fresh visit has none.
  useWindowRestore(`discover:${listKey}`, shown, setShown, filtered.length, settledShown);

  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const prevShown = useRef(settledShown);
  useLayoutEffect(() => {
    const shown = settledShown;
    const before = prevShown.current;
    prevShown.current = shown;
    // Only a reveal widens the window; a filter or flip narrows it back to the
    // first step. Clearing rather than returning drops screen-reader text that
    // no longer describes the list, and stops React bailing out later if a
    // reveal produces the string already sitting in the region.
    if (shown <= before) {
      setAnnouncement("");
      return;
    }
    setAnnouncement(revealAnnouncement(shown, filtered.length, before));
    // preventScroll: revealing must not move the reader's place. The accent ring
    // is the cue that keyboard position advanced, not a jump down the page.
    itemRefs.current[before]?.focus({ preventScroll: true });
  }, [settledShown, filtered.length]);

  // Counted from the rows on screen: a reveal still waiting for its rows has not happened yet.
  const remaining = Math.max(0, filtered.length - settledShown);
  // A list too short to have ever been windowed ends on a plain spacer.
  const wasWindowed = filtered.length > REVEAL_STEP;

  // The floor state names a percentage and the nearest miss, so it renders only
  // when the floor actually excluded someone AND a nearest miss exists. An empty
  // list with `floorExcluded === 0` is a different fact — nothing had a distance
  // to measure — and this copy would name a floor that took nobody.
  //
  // The server's list, not the filtered one: the floor is a server-side
  // exclusion the colour filter played no part in, so reading `filtered.length`
  // here would blame the floor for an emptiness the pips caused.
  const showFloorEmpty =
    discovery.items.length === 0 && discovery.floorExcluded > 0 && discovery.bestPct != null;
  // The live query, not the settled one: a heading naming the previous query for
  // 350ms would quote a word the reader has already finished changing.
  const trimmedQuery = params.q.trim();
  // Named nothing, rather than filtered to nothing. Read against the server's
  // list rather than `filtered`, because a name that IS in the list and was
  // removed by a pip is a colour exclusion wearing a search miss — this state
  // would tell the reader to check a spelling that is already correct.
  const nameMatchesAny = useMemo(() => {
    if (trimmedQuery === "") return false;
    const q = trimmedQuery.toLowerCase();
    return items.some((r) => r.name.toLowerCase().includes(q));
  }, [items, trimmedQuery]);
  // The matches the SERVER removed, for the settled query only: one round trip
  // per query the reader has stopped typing, and none at all until the field
  // holds something the index can answer (the action's own floor is 2 too).
  // The answer is stamped with the question it answers, and read back only while
  // the two still agree: an answer is discarded by being out of date rather than
  // by a second setState clearing it, so no render ever pairs one query's rows
  // with another query's report.
  const [answer, setAnswer] = useState<{
    key: string;
    matches: ExcludedMatch[];
    /** False when the round trip failed. `matches: []` then means "we did not
        find out", not "there is nothing" — and the two lead to opposite
        sentences, so they cannot share a shape. */
    ok: boolean;
  } | null>(null);
  const settledTrimmed = settledQuery.trim();
  const lookupKey = `${discovery.sort}:${settledTrimmed}`;
  useEffect(() => {
    if (settledTrimmed.length < 2) return;
    let live = true;
    findExcludedMatches(settledTrimmed, { sort: discovery.sort })
      // A null answer is the action declining to classify a query that matches
      // more names than it will count. It lands in the same shape a failure
      // does, because it leaves the same thing unknown.
      .then((matches) => {
        if (live)
          setAnswer({
            key: `${discovery.sort}:${settledTrimmed}`,
            matches: matches ?? [],
            ok: matches !== null,
          });
      })
      // A lookup that fails leaves the list saying only what it can see. Filed
      // under its key all the same, so a failure settles the question rather
      // than hanging it: the states below wait for an answer, and one that never
      // arrives would hold them off the screen forever. `ok: false` is what
      // stops the settling being read as an answer.
      .catch((e) => {
        if (!live) return;
        captureClientError("commanders.discovery-search", e);
        setAnswer({ key: `${discovery.sort}:${settledTrimmed}`, matches: [], ok: false });
      });
    return () => {
      live = false;
    };
  }, [settledTrimmed, discovery.sort]);
  const serverExcluded = useMemo(
    () => (answer?.key === lookupKey ? answer.matches : EMPTY_MATCHES),
    [answer, lookupKey],
  );

  // The matches the CLIENT removed. They are in the payload, so the colour
  // answer needs no round trip. `joinOnly` is the row the pips would have kept:
  // it survives `contains` and not `exactly`, which is what makes the mode the
  // cause rather than the selection.
  const colourExcluded = useMemo<ColourExcludedMatch[]>(() => {
    if (trimmedQuery === "" || colors.length === 0) return [];
    const kept = new Set(filterByColors(narrowed, colors, params.match).map((r) => r.slug));
    return narrowed
      .filter((r) => !kept.has(r.slug))
      .map((r) => ({
        name: r.name,
        colorIdentity: r.colorIdentity,
        joinOnly:
          params.match === "exactly" &&
          filterByColors([r], colors, "contains").length === 1,
      }));
  }, [narrowed, trimmedQuery, colors, params.match]);

  const report = useMemo(
    () =>
      resolveExcludedReport({
        server: serverExcluded,
        colour: colourExcluded,
        colors,
        listHasRows: filtered.length > 0,
      }),
    [serverExcluded, colourExcluded, colors, filtered.length],
  );

  // Every match is excluded, and the report knows which control did it. It
  // outranks both empties below: they say what is missing, and this one says
  // why and offers the single control that would undo it.
  const showHeldEmpty = !showFloorEmpty && filtered.length === 0 && report !== null;
  // Which of the two things the surface may say about a miss depends on one
  // question: has the index been looked at for the query ON SCREEN?
  const settledForQuery = trimmedQuery === "" || settledTrimmed === trimmedQuery;
  const current = answer?.key === lookupKey ? answer : null;
  // Asked, and answered. The only footing "no commander is named that" has.
  const indexChecked = settledForQuery && current !== null && current.ok;
  // Asked and unanswerable, or never asked at all: the action declines a query
  // under two characters, and a query it never saw is one it never checked.
  // A failed round trip lands here too.
  const indexUnchecked =
    settledForQuery && (settledTrimmed.length < 2 || (current !== null && !current.ok));
  // Neither yet. The typing has not settled, or the round trip is in flight, and
  // every conclusion below is one more render away.
  const pending = trimmedQuery !== "" && !indexChecked && !indexUnchecked;
  // Every candidate this lane would show is hidden (Edges state 11). Read off the server's figures,
  // never `filtered`: a pip that empties a list with candidates in it is the filtered state's, not
  // this one's. A search naming one of them is the held state's, which says which; one still being
  // checked waits for the answer rather than flashing this first.
  const showAllHidden =
    !showFloorEmpty &&
    !showHeldEmpty &&
    !pending &&
    discovery.candidateCount === 0 &&
    discovery.hiddenCount > 0;
  const showSearchEmpty =
    !showFloorEmpty &&
    !showHeldEmpty &&
    !showAllHidden &&
    indexChecked &&
    trimmedQuery !== "" &&
    filtered.length === 0 &&
    !nameMatchesAny;
  // Only when the filter is what emptied it. Without that guard this would also
  // swallow the unfiltered no-results case, whose reason is not the colours. It
  // waits on the same lookup: with a query in the field, blaming the colours is
  // one more conclusion the server has not confirmed yet. It outranks the
  // unchecked-index state below, because the colours are a cause this reader can
  // act on and the unchecked index is not — but only where they ARE the cause.
  const showFilteredEmpty =
    !showFloorEmpty &&
    !showHeldEmpty &&
    !showAllHidden &&
    !showSearchEmpty &&
    !pending &&
    (trimmedQuery === "" || nameMatchesAny) &&
    (colors.length > 0 || setCodes.length > 0 || themeCodes.length > 0) &&
    filtered.length === 0;

  // What the filtered-zero state says, and which control its primary clears. With one kind of
  // filter lit, that filter emptied the list. With several lit it is the COMBINATION, so the body
  // names them all, and the primary clears whichever one gives back the most rows on its own (a
  // tie keeps the earlier of colors, sets, themes, as before there was a second control). Where
  // none gives any back on its own, clearing one would only land on a second empty state, so the
  // primary clears them all. Themes alone, with All on, is its own case: nothing is wrong with the
  // picks, only with how they combine, so the primary loosens that and keeps every pick.
  const themeLabel = useCallback(
    (slug: string) => knownThemes.get(slug)?.label ?? themeLabelFromSlug(slug),
    [knownThemes],
  );
  // The picked themes a row carries, in the order they were picked, as the labels its sentence leads with.
  const pickedThemesOf = (slug: string): string[] | undefined => {
    if (themeCodes.length === 0) return undefined;
    const mine = themesBySlug?.get(slug);
    const hit = themeCodes.filter((t) => mine?.includes(t));
    return hit.length > 0 ? hit.map(themeLabel) : undefined;
  };
  const pickedWords = themeWords(themeCodes.map(themeLabel));
  const litCount = (colors.length > 0 ? 1 : 0) + (setCodes.length > 0 ? 1 : 0) + (themeCodes.length > 0 ? 1 : 0);
  const filteredFix = useMemo((): "colors" | "sets" | "themes" | "match" | "all" => {
    if (litCount === 1) {
      if (themeCodes.length > 0) return themeCodes.length > 1 && params.themeMatch === "all" ? "match" : "themes";
      return setCodes.length > 0 ? "sets" : "colors";
    }
    const without = {
      colors: colors.length > 0 ? inThemes(inSets(searched)).length : -1,
      sets: setCodes.length > 0 ? inThemes(filterByColors(searched, colors, params.match)).length : -1,
      themes: themeCodes.length > 0 ? inSets(filterByColors(searched, colors, params.match)).length : -1,
    };
    const best = (["colors", "sets", "themes"] as const).reduce((a, k) => (without[k] > without[a] ? k : a));
    return without[best] > 0 ? best : "all";
  }, [litCount, colors, setCodes.length, themeCodes.length, params.themeMatch, params.match, searched, inSets, inThemes]);
  const bothLit = litCount > 1;
  // The list is empty, the reader is owed a sentence, and the index cannot
  // supply one. It gets written about the list alone.
  const showUnknownEmpty =
    !showFloorEmpty &&
    !showHeldEmpty &&
    !showAllHidden &&
    !showSearchEmpty &&
    !showFilteredEmpty &&
    indexUnchecked &&
    trimmedQuery !== "" &&
    filtered.length === 0;

  // The list's own receipt. Counted against the ranked list rather than the
  // query's narrowing: the line is about the filters, and the rack's result line
  // has already counted the search. Under `bestfit` the sort excludes nothing,
  // and the resolver drops both of its clauses rather than printing a zero.
  const line = useMemo(
    () =>
      resolveExclusionLine({
        // Over the rows the set filter left, so the clause answers for the colors alone.
        colorExcluded:
          inThemes(inSets(items)).length -
          filterByColors(inThemes(inSets(items)), colors, params.match).length,
        colors,
        join: params.match,
        floorExcluded: discovery.floorExcluded,
        unmeasured: discovery.unmeasured,
        bestPct: discovery.bestPct,
        sort: discovery.sort,
      }),
    [discovery, items, inSets, inThemes, colors, params.match],
  );

  // Where the owned lane's copy of this search lives. The `scope` cause is the
  // one exclusion this lane cannot undo from here — the commander is missing
  // because a deck is already built around it, and the list that shows those is
  // the other route — so its correction is a link rather than a control, and
  // `correct` below has no case for it.
  const ownedHref = laneHref("owned", trimmedQuery, place);
  // The hidden cause's correction is the commander's own page, which opens while it is hidden. A
  // route, so a link. Absent when no list holds a slug for it: the state then offers no page. The
  // default scope, as every row link here carries: this lane has no availability control.
  const hiddenHref =
    report?.cause === "hidden" && report.slug ? commanderDetailHref(report.slug, "all") : undefined;

  // The one control that would bring the named row back, per cause. One each,
  // because the report names one cause: a correction that flipped two controls
  // would undo a filter the reader still wants.
  const correct = useCallback(() => {
    switch (report?.cause) {
      case "colors":
        return update({ ...params, colors: [], match: "contains" });
      case "join":
        return update({ ...params, match: "contains" });
      case "floor":
      case "unmeasured":
        return update({ ...params, order: "bestfit" });
      default:
        return;
    }
  }, [report?.cause, update, params]);

  // The one reason this state has under discovery that it does not have under
  // the owned lane: the commanders are missing because they are already built.
  // The predicate is the list's own, mode included: the clause claims these decks
  // would have been in THIS filtered list had they been unbuilt, so it has to be
  // answered by the same test the list was narrowed with.
  const builtClause = useMemo(() => {
    // Colors only: a built deck has no printing, so "these are where those went" cannot be said
    // of a set.
    // Colors alone: a built deck has no printing, so the clause cannot account for a set.
    if (!showFilteredEmpty || setCodes.length > 0 || themeCodes.length > 0) return null;
    const matching = filterByColors(
      discovery.deckIdentities.map((colorIdentity) => ({ colorIdentity })),
      colors,
      params.match,
    ).length;
    if (matching === 0) return null;
    return emptyCopy.filteredBuiltClause(
      matching,
      discovery.deckIdentities.length,
      guildLabel(colors),
    );
  }, [showFilteredEmpty, setCodes.length, themeCodes.length, discovery.deckIdentities, colors, params.match]);

  // Ranks come from the server, over every item this list carries, so filtering
  // never renumbers — the same invariant CommandersView holds, reached differently.
  return (
    <>
      <PageHeader lane="discover" />

      {/* The rack, shared with the owned lane; `lane` is the whole of the
          difference. Discover mounts five orders and no availability control —
          not a greyed stand-in for one. */}
      <FilterRack
        params={rackParams}
        lane="discover"
        onChange={update}
        shown={filtered.length}
        total={items.length}
        orderPending={navPending}
        excludedByExactly={excludedByExactly}
        chooseLink={chooseLink}
        printedInOptions={setOptions}
        themeOptions={themeOptions}
      />

      {/* The inset the owned lane draws its list in, and for the same reason:
          the rows run to the page edge without it, which clipped the right of
          every desktop row. `flex-1` so a zero state can centre in what the
          rack left. */}
      <div className="flex flex-1 flex-col p-[12px_16px] sm:px-[34px] sm:pb-[34px] sm:pt-[14px]">
        {/* State 1 sits ABOVE a full list, not in place of one: with no decks
            built the fit ranking is complete and only `Something new` is off. */}
        {!discovery.hasDecks ? <NoDecksBanner /> : null}

        {showFloorEmpty ? (
          <FloorEmpty
            floorPct={FLOOR_PCT}
            candidateCount={discovery.candidateCount}
            cardsRead={discovery.cardsRead}
            bestPct={discovery.bestPct as number}
            onRankByFit={() => update({ ...params, order: "bestfit" })}
          />
        ) : showHeldEmpty && report ? (
          // The held state (§2b). The shared zero-state shell, with every part it
          // would fill from the colour filter's vocabulary replaced: the heading
          // names the commander, the body names the one control holding it, and
          // the button undoes that control rather than clearing the pips. The
          // aside keeps its figures beside the button, inert.
          <ZeroState
            heading={report.heading ?? planeCopy.search.noneHeading(trimmedQuery)}
            body={report.body}
            primary={
              report.cause === "built" ? (
                <PrimaryButton href={ownedHref} className={ZERO_PRIMARY}>
                  {report.cta}
                </PrimaryButton>
              ) : report.cause === "hidden" ? (
                hiddenHref ? (
                  <PrimaryButton href={hiddenHref} className={ZERO_PRIMARY}>
                    {report.cta}
                  </PrimaryButton>
                ) : undefined
              ) : (
                <PrimaryButton onClick={correct} className={ZERO_PRIMARY}>
                  {report.cta}
                </PrimaryButton>
              )
            }
            secondary={
              report.aside ? (
                <span className="self-center font-mono text-[11.5px] text-[color:var(--fg-faint)]">
                  {report.aside}
                </span>
              ) : undefined
            }
          />
        ) : showAllHidden ? (
          <AllHiddenEmpty lane="discover" hidden={discovery.hiddenCount} hiddenHref={HIDDEN_PATH} />
        ) : showSearchEmpty ? (
          // D5. The candidate count, not the ranked one: this state fires only
          // once the server has looked past the rows on screen and found nothing
          // either, so the figure names the whole unbuilt pool.
          <DiscoveryEmpty
            query={trimmedQuery}
            total={discovery.candidateCount}
            onClearSearch={() => update({ ...params, q: "" })}
          />
        ) : showUnknownEmpty ? (
          // The same shell saying less: no population figure, because the count of
          // what was searched is exactly what this state does not know. That also
          // costs it the other lane's link, which only means anything alongside a
          // claim about what this lane holds.
          <ZeroState
            heading={planeCopy.search.unknownHeading(trimmedQuery)}
            body={planeCopy.search.unknownBody}
            primary={
              <PrimaryButton
                onClick={() => update({ ...params, q: "" })}
                className={ZERO_PRIMARY}
              >
                {planeCopy.search.unknownCta}
              </PrimaryButton>
            }
          />
        ) : showFilteredEmpty ? (
          <ZeroState
            heading={
              litCount === 3
                ? emptyCopy.filteredAllHeading
                : bothLit
                  ? emptyCopy.filteredTogetherHeading
                  : themeCodes.length > 0
                    ? filteredFix === "match"
                      ? emptyCopy.filteredThemesAllHeading
                      : emptyCopy.filteredThemesHeading
                    : setCodes.length > 0
                      ? emptyCopy.filteredSetsHeading
                      : emptyCopy.filteredHeading
            }
            // The ranked count: "the N you have not built" names the list the
            // filter just emptied, and under `sort="new"` the candidate count is
            // the larger pre-exclusion figure the reader never saw a row of.
            // The built clause is the one genuinely new reason this state has under
            // discovery, so the whole clause is marked rather than a phrase inside it.
            body={
              <>
                {themeCodes.length > 0 && bothLit
                  ? emptyCopy.filteredThemesTogetherBody(
                      colors.length > 0 ? colorWords(colors) : null,
                      setCodes.length > 0 ? printedInLabel(setCodes) : null,
                      pickedWords,
                      items.length,
                    )
                  : bothLit
                    ? emptyCopy.filteredTogetherBody(colorWords(colors), printedInLabel(setCodes), items.length)
                    : themeCodes.length > 0
                      ? filteredFix === "match"
                        ? emptyCopy.filteredThemesAllBody(pickedWords, items.length)
                        : emptyCopy.filteredThemesBody(pickedWords, items.length)
                      : setCodes.length > 0
                        ? emptyCopy.filteredSetsBody(printedInLabel(setCodes), items.length)
                        : emptyCopy.filteredBody(colorWords(colors), items.length)}
                {builtClause ? (
                  <>
                    {" "}
                    <strong className="font-semibold text-[color:var(--fg)]">
                      {builtClause}
                    </strong>
                  </>
                ) : null}
              </>
            }
            primary={
              <PrimaryButton
                onClick={() =>
                  update(
                    filteredFix === "sets"
                      ? { ...params, printedIn: [] }
                      : filteredFix === "colors"
                        ? { ...params, colors: [], match: "contains" }
                        : filteredFix === "themes"
                          ? { ...params, themes: [], themeMatch: "any" }
                          : filteredFix === "match"
                            ? { ...params, themeMatch: "any" }
                            : {
                                ...params,
                                colors: [],
                                match: "contains",
                                printedIn: [],
                                themes: [],
                                themeMatch: "any",
                              },
                  )
                }
                className={ZERO_PRIMARY}
              >
                {filteredFix === "sets"
                  ? emptyCopy.filteredSetsCta
                  : filteredFix === "colors"
                    ? emptyCopy.filteredCta
                    : filteredFix === "themes"
                      ? emptyCopy.filteredThemesCta
                      : filteredFix === "match"
                        ? emptyCopy.filteredThemesAllCta
                        : litCount === 3
                          ? emptyCopy.filteredAllCta
                          : emptyCopy.filteredBothCta}
              </PrimaryButton>
            }
            // The other lane, reached the way D5 reaches it: a route, so a link.
            secondary={
              <GhostButton href={ownedHref} className={ZERO_SECONDARY}>
                {emptyCopy.filteredScopeLink}
              </GhostButton>
            }
          />
        ) : pending && filtered.length === 0 ? (
          // Every state above needs the lookup that has not landed, and the one
          // below is a list with no rows in it.
          <SearchPending />
        ) : (
          <>
            {/* §2c: a match exists that this list cannot show. Above the rows,
                because it is about the list underneath it. */}
            {report ? (
              <div className="mb-[10px] sm:mb-[12px]">
                <ExcludedMatchAside
                  report={report}
                  onCorrect={correct}
                  href={report.cause === "built" ? ownedHref : report.cause === "hidden" ? hiddenHref : undefined}
                />
              </div>
            ) : null}

            {/* The receipt for the list itself. At 375px the aside outranks it —
                one thing below the rack explains the list, and the aside is about
                a row the reader just typed. Desktop renders both: it has the
                width. One element with a responsive class rather than two
                subtrees, so the sentence exists once in the DOM. */}
            {line ? (
              <ExclusionLine
                text={line.text}
                figures={line.figures}
                className={`mb-[10px] sm:mb-[12px] ${report ? "hidden sm:flex" : "flex"}`}
              />
            ) : null}

            <ArrivalOrder>
            <ul
              className="flex flex-col gap-[10px] sm:gap-[12px] list-none p-0 m-0"
              aria-busy={!complete || undefined}
            >
              {rows.map((item, i) => (
                // Focusable only while the list is windowed, matching the owned
                // lane: a row that never receives the reveal's focus move has no
                // reason to be a tab stop between every card.
                <li
                  key={item.slug}
                  tabIndex={wasWindowed ? -1 : undefined}
                  ref={
                    wasWindowed
                      ? (el) => {
                          itemRefs.current[i] = el;
                        }
                      : undefined
                  }
                  className={
                    wasWindowed
                      ? "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]"
                      : undefined
                  }
                >
                  {/* `item.rank`, not the map index: the server ranked every item
                      this list carries, so a colour filter narrows what is shown
                      without renumbering what it leaves behind. */}
                  {/* `item.rank`, not the map index — see above. `priceOk` is a
                      LIST-level fact: one read serves every row, so a failed one
                      omits the figure on all of them rather than on some. */}
                  {standing(item.slug) ? (
                    <CommanderUndoRow
                      name={item.name}
                      refused={standing(item.slug) === "refused"}
                      onUndo={() => hides.undo(item.slug)}
                      undoRef={hides.register("undo", item.slug)}
                      frameRef={hides.register("line", item.slug)}
                    />
                  ) : isDrawn(item) ? (
                  <CommanderRow
                    position={i}
                    pickedThemes={pickedThemesOf(item.slug)}
                    onHide={() => {
                      // The drawn row's oracle id, which arrived with its draw fields from the payload it draws.
                      const oracleId = item.oracleId;
                      hides.hide({
                        slug: item.slug,
                        name: item.name,
                        lists: readPressLists,
                        // The row as drawn: the list may hold it without its withheld fields.
                        snapshot: item,
                        act: () =>
                          oracleId
                            ? hideCommanderAction(oracleId).then((ok) => (ok ? oracleId : null))
                            : Promise.resolve(null),
                        onUndone: (placed) => forgetReadAfter(item.slug, placed),
                      });
                    }}
                    hideRef={hides.register("hide", item.slug)}
                    item={{
                      slug: item.slug,
                      name: item.name,
                      colorIdentity: item.colorIdentity,
                      artCropUri: item.artCropUri,
                      rank: item.rank,
                      prose: item.prose,
                      gapSlot: item.gapSlot,
                      score: item.score,
                      measurableTotal: item.measurableTotal,
                      // Fit's three parts, for the segmented bar. The owned lane
                      // already carried them on its score rows; the discover
                      // lane ships them from v6 of its payload.
                      fitPool: item.fitPool,
                      fitRoles: item.fitRoles,
                      fitSynergy: item.fitSynergy,
                      deckCount: item.deckCount,
                      price: item.price,
                      priceOk: discovery.priceOk,
                      // This lane has no availability control, so the detail
                      // link carries the default scope rather than a mode this
                      // surface cannot be in.
                      href: commanderDetailHref(item.slug, "all"),
                    }}
                  />
                  ) : null}
                  {hides.refusedLine(item.slug)}
                </li>
              ))}

              {/* Inside the list, as the owned lane has it: the gap between the
                  control and the last card is the list's own row gap, and outside
                  the `<ul>` there is nothing to supply it. */}
              {remaining > 0 ? (
                <li>
                  <RevealControl
                    remaining={remaining}
                    // Clamped at the source, the way the owned list clamps it: a final
                    // step that overshoots would otherwise have the live region announce
                    // a negative "more below" and a range past the end of the list.
                    onReveal={() => setShown((n) => Math.min(n + REVEAL_STEP, filtered.length))}
                    busy={!complete}
                    // The band names ranks in the list the reader is looking at, so it
                    // counts against the filtered length rather than the server's.
                    band={discoveryCopy.window.revealBand(
                      settledShown + 1,
                      Math.min(settledShown + REVEAL_STEP, filtered.length),
                      filtered.length,
                    )}
                  />
                </li>
              ) : null}
            </ul>
            </ArrivalOrder>
            {!complete && fieldsFailed ? (
              <FieldsFailed
                message={withheldFieldsCopy.discover.failed}
                retryLabel={withheldFieldsCopy.retry}
                onRetry={retryFields}
                className="pt-[10px]"
              />
            ) : null}

            {/* Mobile: clear the bottom tab bar so the control isn't half-covered. */}
            {remaining > 0 ? (
              <div className="h-[24px] sm:hidden" />
            ) : filtered.length > REVEAL_STEP ? (
              <EndOfRanking total={filtered.length} />
            ) : null}
          </>
        )}
      </div>

      {/* This list's own live region, for the two events the rack's result line
          cannot describe: a re-rank, and a reveal step. */}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
      {hides.toast}
    </>
  );
}
