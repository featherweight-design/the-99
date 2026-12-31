"use client";

// The play surface (F03 to F12): the seats' panels laid out for this screen, the centre strip, and the game's life from
// setup to the last player standing. Game state is this device's (`useGame`); the one server write is the result, saved
// once when the game ends (`saveTableResultAction`). A running game draws the table it kept at Start (`TableSnapshot`),
// never the live one, so a reseat, a deck change or a close does not touch it (addendum, Snapshot rule). Undo the last
// change takes a mistaken ending back (Undo addendum): it deletes the saved result, then reopens the game on this device.

import { captureClientError } from "../../lib/sentry/capture-client";
import { trackerSeatBucket, type TRACKER_START_FROM } from "../../lib/analytics/engagement-events";
import { captureEngagement } from "../../lib/analytics/posthog";
import { mayHaveEarned } from "../../lib/rewards/signal";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { saveTrackerGameAction, undoTrackerGameAction } from "../../app/play/game-actions";
import { gameLoggedAction, nextGameRosterAction, saveTableResultAction, undoTableResultAction } from "../../app/friends/table/result-actions";
import { trackerCopy } from "../../lib/copy/tracker";
import type { GameLogged } from "../../lib/social/rule-zero-result";
import { endingLine } from "../../lib/tracker/ending";
import { mirrorUrl } from "../../lib/url/mirror";
import { SocialToast, type SocialToastState } from "../social/social-toast";
import { PersonName, type ThirdPartyName } from "../../lib/person-name";
import { isOver, placements, replay, type Game, type GameConfig, type GameState } from "../../lib/tracker/engine";
import { landLife } from "../../lib/tracker/result";
import { syncStack, type StackSession } from "../../lib/rules/stack";
import { guideSeen, markGuideSeen } from "../../lib/tracker/storage";
import { drawnLayout, layoutById, layoutsFor, type Device, type Turn } from "../../lib/tracker/layouts";
import { rollFair, SIDES, type DieKind } from "./dice";
import { DiceResult, DiceRoll, type Roll } from "./dice-roll";
import { FirstRoll } from "./first-roll";
import type { FirstRoll as FirstRolls } from "../../lib/tracker/first-roll";
import { MonarchIcon, InitiativeIcon } from "./icons";
import { keptOrder, tablePlacements, type PlaySeat } from "../../lib/tracker/seat";
import { Panel, type SeatPick } from "./panel";
import { Result } from "./result";
import { Setup } from "./setup";
import { Sheet, type SheetView } from "./sheet";
import { StackGuide, type StackSearch } from "./stack-guide";
import { WhatsWhat } from "./whats-what";
import { Spine } from "./spine";
import { useGame } from "./use-game";
import { useWakeLock } from "./use-wake-lock";
import { sessionTokenRenewed } from "../../lib/session-token";

const copy = trackerCopy;

// The screen, as one string so the snapshot is stable: the device class from the short side (a tablet when it is 600px
// or more, so an upright iPad mini is a tablet and a phone on its side stays a phone), whether it is held landscape, and
// `screen.orientation.angle`, the way it was turned to get there (addendum #3115).
const subscribe = (cb: () => void) => {
  const q = window.matchMedia("(orientation: landscape)");
  q.addEventListener("change", cb);
  window.addEventListener("resize", cb);
  screen.orientation?.addEventListener("change", cb);
  return () => {
    q.removeEventListener("change", cb);
    window.removeEventListener("resize", cb);
    screen.orientation?.removeEventListener("change", cb);
  };
};
const readScreen = () =>
  `${Math.min(screen.width, screen.height) >= 600 ? "tablet" : "phone"}|${window.matchMedia("(orientation: landscape)").matches ? 1 : 0}|${screen.orientation?.angle ?? 0}`;
const mod4 = (n: number) => (((n % 4) + 4) % 4) as Turn;

/**
 * The device class, and the quarter turns the table is drawn at. A tablet is drawn landscape and a phone portrait; held
 * the other way the board turns a quarter (V2 to V6), and the way it turns follows the screen's angle, so when the
 * screen flips mid-game every panel stays on the edge of the glass it was on. The angle grows as the device is turned
 * counter-clockwise, which turns what is on the glass a quarter counter-clockwise on screen: one quarter fewer.
 * Turned or not is decided here, at draw time, and never stored.
 */
function useTable(): { device: Device; turn: Turn } {
  const [cls, land, deg] = useSyncExternalStore(subscribe, readScreen, () => "phone|0|0").split("|");
  const device: Device = cls === "tablet" ? "tablet" : "phone";
  const want = (device === "tablet") === (land === "1") ? 0 : 1;
  const a = mod4(Math.round(Number(deg) / 90));
  const [anchor, setAnchor] = useState<number | null>(null);
  const held = anchor === null ? null : mod4(anchor - a);
  // A screen that changes shape with no angle (a desktop window resized, or no orientation API) starts again from the
  // turn its shape needs.
  const turn: Turn = held !== null && (held & 1) === want ? held : (want as Turn);
  if (held !== turn) setAnchor(turn + a);
  return { device, turn };
}

export function PlaySurface({
  tableId,
  roster,
  expiresAt,
  seats,
  backHref,
  logHref,
  podName,
  closed = null,
  undoNow = false,
  again = false,
  stackSearch,
  onNewGame,
  quick,
}: {
  tableId: string;
  /** The server's sealed Start roster (seats, accounts, decks, issue time). A game keeps the one from its Start and hands that back with the result. */
  roster: string;
  expiresAt: number;
  /** The live seats in turn order, starting with the viewer's own; null on a closed table, where no game starts. */
  seats: readonly PlaySeat[] | null;
  backHref: string;
  /** The viewer's deck's Games tab for this table (`logGameHref`). */
  logHref: string | null;
  podName: string | ThirdPartyName | null;
  /** Opened from the table page's Start under its Last game (S6): a finished game this device holds opens setup on its layout and life. */
  again?: boolean;
  /** The table's host closed it (S4): who ("you", a name, or null when unknown) and when. */
  closed?: { by: string | ThirdPartyName | null; at: number } | null;
  /** Opened from the Last game card's Undo (U5): the finished game this device holds is undone on arrival. */
  undoNow?: boolean;
  /** Card search for the stack guide, which puts Rules in the Menu. Absent while `STACK_GUIDE_ENABLED` is off for the reader. */
  stackSearch?: StackSearch;
  /**
   * Start a new game, pressed on the result: the caller asks for tonight's decks over it, then calls `go`, which sets the
   * ended game aside and opens setup on `seats`. Until then the result stands, so closing the ask loses nothing. Absent on
   * a table that takes no new seats, where the press opens setup at once on the last game's players.
   */
  onNewGame?: (go: () => void) => void;
  /**
   * A game with no Rule 0 table (entry addendum, /play): seated from Who's playing, so setup draws the Players row and
   * its Change reopens the sheet. With only guests, nothing is saved to the server: the result is this device's alone,
   * Undo takes it back here. With a friend seated, `table` is the friends table Who's playing set (entry B2, C6): the
   * game keeps it in its Start snapshot and saves its result there, less the guests, as a Rule 0 table does.
   * `logHref` is Log this game for the finished game and the table it saved to (null with only guests), or null with No deck.
   */
  quick?: { from: (typeof TRACKER_START_FROM)[number]; onPlayers: () => void; table?: string; logHref: (state: GameState, players: readonly PlaySeat[], table: string | null) => string | null };
}) {
  const { device, turn } = useTable();
  const router = useRouter();
  const { ready, game, start, commit, undo, discard, finish, markLogged, reseal } = useGame(tableId, expiresAt);
  /** Every panel's pending life change, so a change that ends the game lands the others with it (S5). */
  const pendingFrom = useRef(new Map<number, () => number>());
  /** Another game (a rematch) opens setup on the finished game's table and life, and keeps its players for a table that has closed. */
  const [rematch, setRematch] = useState<{ layout: string; life: number; players: readonly PlaySeat[] } | null>(null);
  const [menu, setMenu] = useState(false);
  // Rules (the stack guide): its stack, kept for the game while the guide is closed, and which side it faces.
  const [rules, setRules] = useState(false);
  const [stack, setStack] = useState<StackSession | null>(null);
  const [rulesRot, setRulesRot] = useState<0 | 90 | 180 | -90>(0);
  const [sheet, setSheet] = useState<SheetView | null>(null);
  const [saved, setSaved] = useState<"saving" | "saved" | "failed" | null>(null);
  const [pick, setPick] = useState<"monarch" | "initiative" | null>(null);
  // One popover at a time: opening the Menu ends a monarch or initiative pick and closes any sheet (M1).
  const toggleMenu = useCallback(() => {
    setMenu((m) => !m);
    setPick(null);
    setSheet(null);
  }, []);
  // What's what: due once per device after Start (and the first-player roll), then from the Menu. `from` is where focus goes on close.
  const [guide, setGuide] = useState<"start" | "menu" | null>(null);
  const [guideDue, setGuideDue] = useState(false);
  const [fly, setFly] = useState<{ kind: "monarch" | "initiative"; k: number; from: [number, number]; to: [number, number] } | null>(null);
  const [roll, setRoll] = useState<Roll | null>(null);
  // Random's d20 rounds, on screen over the game that already started on their winner.
  const [firstRoll, setFirstRoll] = useState<FirstRolls | null>(null);
  // The winner's seat is marked as the active one only once the Random d20s have stopped (#3568): until then the board
  // shows no turn, so the dice do not give the result away.
  const [rollSettled, setRollSettled] = useState(false);
  const savedFor = useRef<string | null>(null);
  const saveSeq = useRef(0);
  /** Saves and Undos run one at a time, in order, so an Undo's delete never lands before the save it takes back (clarification 3). */
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  /** The newest roster issued for the page's seats: the page's own, then each rematch's, so every game is later than the one before it. */
  const newest = useRef({ page: roster, roster });
  /** A rematch's own roster, while it is being fetched: Start asks, and a save of that game that finds it still due waits on the same call. */
  const resealing = useRef<{ startedAt: number; call: Promise<string | null> } | null>(null);
  const resealFor = (table: string, from: string, startedAt: number) => {
    if (resealing.current?.startedAt === startedAt) return resealing.current.call;
    const page = roster;
    const call = nextGameRosterAction(table, from).then((next) => {
      if (next) {
        newest.current = { page, roster: next };
        reseal(startedAt, next);
      }
      return next;
    });
    resealing.current = { startedAt, call };
    const clear = () => {
      if (resealing.current?.call === call) resealing.current = null;
    };
    call.then(clear, clear);
    return call;
  };
  const [undoing, setUndoing] = useState(false);
  const undoingRef = useRef(false);
  /** A refused or failed Undo, drawn as a line under the Undo row inside the result (error-placement W1: pressed in a modal, answered in it). The next press clears it. */
  const [undoError, setUndoError] = useState<string | null>(null);
  const [logged, setLogged] = useState<GameLogged | null>(null);
  const [toast, setToast] = useState<SocialToastState | null>(null);
  /** The seat whose panel takes focus once an Undo has reopened the game (clarification 10). */
  const refocus = useRef<number | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const guideFrom = useRef<"start" | "menu">("start");
  // A screen that turns mid-game redraws the table turned the matching way, with a 0.2s fade and none under reduced
  // motion (addendum #3115). The first draw does not fade.
  const lastTurn = useRef(turn);
  useEffect(() => {
    if (lastTurn.current === turn) return;
    lastTurn.current = turn;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) board.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
  }, [turn]);

  const state = useMemo(() => (game ? replay(game) : null), [game]);
  const over = state ? isOver(state) : false;
  // The first open: 600 ms after play appears (Start, and the first-player roll once it has landed), and only while no
  // sheet, die, pick or Menu is open. The flag is spent when the guide shows; storage that cannot be read shows it each visit.
  useEffect(() => {
    if (!guideDue || !game || over || firstRoll || guide || rules || sheet || roll || pick || menu) return;
    let t: ReturnType<typeof setTimeout>;
    // The Dice pop keeps its state inside the Spine, so an open one is read from the page and waited out.
    const fire = () => {
      if (document.querySelector('[data-testid="dice-menu"]')) {
        t = setTimeout(fire, 600);
        return;
      }
      setGuideDue(false);
      try {
        markGuideSeen(window.localStorage);
      } catch {
        // silent-catch: expected: refusal: storage unavailable.
        /* storage unavailable */
      }
      guideFrom.current = "start";
      setGuide("start");
    };
    t = setTimeout(fire, 600);
    return () => clearTimeout(t);
  }, [guideDue, game, over, firstRoll, guide, rules, sheet, roll, pick, menu]);
  // Focus goes back where it came from once the guide has gone and the board is live again.
  const hadGuide = useRef(false);
  useEffect(() => {
    if (guide) hadGuide.current = true;
    else if (hadGuide.current) {
      hadGuide.current = false;
      if (guideFrom.current === "menu") document.querySelector<HTMLElement>('[data-testid="strip-menu"]')?.focus();
      else board.current?.focus();
    }
  }, [guide]);
  const hadRules = useRef(false);
  useEffect(() => {
    if (hadRules.current && !rules) document.querySelector<HTMLElement>('[data-testid="strip-menu"]')?.focus();
    hadRules.current = rules;
  }, [rules]);
  const saved_layout = game ? layoutById(game.config.layout) : undefined;
  // The game's own table, from its Start. A saved game without one, or one that does not fit its layout, is not resumed.
  const snapshot = game?.config.snapshot;
  const players = snapshot?.players ?? [];
  // Where the result saves: a Rule 0 table's own id, or the friends table a /play game kept at Start; none with only guests.
  const serverTable = quick ? (snapshot?.table ?? null) : tableId;
  const fits = !!snapshot && !!saved_layout && saved_layout.cells.length === players.length && game!.config.seats.length === players.length && game!.config.seats.every((c, i) => c.seat === players[i].seat);
  useEffect(() => (game && !fits ? discard() : undefined), [game, fits, discard]);
  // Start under the Last game (S6) is a rematch on the live seats; the flag leaves the address bar at once, so a reload
  // of the game it starts, or of that game's result, is never discarded by it.
  const [againPending, setAgainPending] = useState(again);
  useEffect(() => {
    if (!ready || !againPending) return;
    mirrorUrl(window.location.pathname);
    if (game && game.endedAt !== undefined && seats) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved game exists only in the browser, so the rematch is decided after it is read
      setRematch({ layout: game.config.layout, life: game.config.startingLife, players: game.config.snapshot?.players ?? seats });
      discard();
    }
    setAgainPending(false);
  }, [ready, againPending, game, seats, discard]);
  // Setup draws the live seats; on a closed table only a rematch has seats to start from, and with none it goes back.
  const setupSeats = seats ?? rematch?.players ?? null;
  const nowhere = ready && !game && setupSeats === null;
  useEffect(() => (nowhere ? router.replace(backHref) : undefined), [nowhere, router, backHref]);
  // The change that ended the game, named for the Undo row and its toast (three replays, so once per game, not per render).
  const ending = useMemo(() => (game && over && snapshot ? endingLine(game, snapshot.players) : null), [game, over, snapshot]);
  useWakeLock(!!state && !over);
  // A game that ends under an open sheet closes it, so an Undo that reopens the game does not bring the sheet back.
  if (over && sheet) setSheet(null);
  if (over && pick) setPick(null);
  if (over && menu) setMenu(false);
  if (over && guide) setGuide(null);
  if (over && rules) setRules(false);
  if (over && stack) setStack(null);

  // PostHog's tracker_finish: once per game finished in this mount. A held game that is already over when it loads
  // was counted when it ended, so only a game seen live here counts; an undo that reopens it counts its next finish.
  const seenLive = useRef(false);
  useEffect(() => {
    if (state && !over) seenLive.current = true;
    if (!over) return;
    finish(Date.now());
    if (!seenLive.current) return;
    seenLive.current = false;
    captureEngagement("tracker_finish", { logged: players.some((p) => p.deck) ? "yes" : "no" });
  }, [over, finish, state, quick]);

  // The result is saved once per finished game, keyed on its length so an undo that reopens the game and a new finish saves again.
  useEffect(() => {
    if (!over) savedFor.current = null;
    if (serverTable === null || !state || !over) return;
    const key = `${serverTable}:${state.entries}`;
    if (savedFor.current === key) return;
    savedFor.current = key;
    // A save that resolves after a Rematch or a later finish is not this game's, so it sets nothing.
    const mine = ++saveSeq.current;
    // A rematch that never got its own roster (offline at Start) gets it now: saved under the first game's, it would
    // replace that game's result.
    const due = snapshot?.rosterDue ? game?.config.startedAt : undefined;
    let sealed = due === undefined ? (snapshot?.roster ?? roster) : null;
    const settle = (v: "saved" | "failed") => {
      if (saveSeq.current !== mine) return;
      setSaved(v);
      if (sealed !== null) readLogged(mine, sealed);
    };
    setSaved("saving");
    const rows = tablePlacements(placements(state), players);
    const save = chain.current.then(async () => {
      if (due !== undefined) sealed = await resealFor(serverTable, snapshot?.roster ?? roster, due);
      if (sealed === null) return { ok: false };
      return saveTableResultAction(serverTable, sealed, rows);
    });
    chain.current = save.catch((e) => {
      captureClientError("tracker.result-save", e);
    });
    save.then(
      (r) => {
        settle(r.ok ? "saved" : "failed");
        if (r.ok) mayHaveEarned();
      },
      () => settle("failed"),
    );
  }, [state, over, serverTable, roster, snapshot]); // eslint-disable-line react-hooks/exhaustive-deps -- readLogged reads refs only

  // A game with no friends table keeps a record of its own (game start, 4.6 PR 1), saved quietly when it ends: it draws
  // nothing here, and a failed save only reports. Keyed on the game's length so an undo that reopens it saves again.
  const soloSavedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!over) soloSavedFor.current = null;
    if (serverTable !== null || !state || !over || !game) return;
    const key = `${game.config.startedAt}:${state.entries}`;
    if (soloSavedFor.current === key) return;
    const me = players.find((p) => p.you);
    const mine = placements(state).find((r) => r.seat === me?.seat);
    if (!me || !mine) return;
    soloSavedFor.current = key;
    const forget = () => {
      if (soloSavedFor.current === key) soloSavedFor.current = null;
    };
    const save = chain.current.then(() => saveTrackerGameAction({ startedMs: game.config.startedAt, deckId: me.deckId ?? null, seatCount: players.length, place: mine.place }));
    chain.current = save.then(
      (r) => {
        if (r.ok) mayHaveEarned();
        else captureClientError("tracker.solo-save", new Error("refused"));
      },
      (e) => {
        // A failed call is tried again on the next render; a refusal is the server's decision and is not.
        forget();
        captureClientError("tracker.solo-save", e);
      },
    );
  }, [state, over, serverTable, game, players]);

  // Who logged the game (U3) is the server's, read once the save settles and again whenever the screen comes back into view.
  // Null for a rematch still without its own roster: the one it holds names the game before it, which is not this game's to read or undo.
  const sealedRoster = snapshot?.rosterDue ? null : (snapshot?.roster ?? roster);
  function readLogged(seq: number, sealed = sealedRoster) {
    if (serverTable === null || sealed === null) return;
    // A device waking shows the page while its session cookie is stale, so the read waits for the renewal.
    sessionTokenRenewed().then(() => gameLoggedAction(serverTable, sealed)).then(
      (l) => (saveSeq.current === seq ? setLogged(l) : undefined),
      () => undefined,
    );
  }
  useEffect(() => {
    if (!over || serverTable === null) return;
    const seq = saveSeq.current;
    const onShow = () => (document.visibilityState === "visible" ? readLogged(seq) : undefined);
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [over, serverTable, sealedRoster]); // eslint-disable-line react-hooks/exhaustive-deps -- readLogged reads refs only

  // Undo the last change: the server's result goes first, and only once it has does the game reopen here. A game someone
  // seated has logged stays over and shows who (U3); a failure leaves it over with a line under the Undo row; pressing it again retries (clarification 4).
  const runUndo = () => {
    if (!game || undoingRef.current) return;
    const line = ending;
    if (!line) return;
    const before = state ? new Set(state.seats.filter((x) => x.out).map((x) => x.seat)) : new Set<number>();
    const seq = saveSeq.current;
    if (serverTable === null) {
      // A tableless game's record is the player's own: Undo takes it back, and a game a log drew stays over.
      const startedMs = game.config.startedAt;
      // Queued behind the save, so an Undo tapped while the save is in flight cannot reach the server first.
      chain.current = chain.current.then(() => undoTrackerGameAction(startedMs)).then(
        () => undefined,
        (e) => captureClientError("tracker.solo-undo", e),
      );
      const back = replay({ config: game.config, log: game.log.slice(0, -1) });
      refocus.current = back.seats.find((x) => before.has(x.seat) && !x.out)?.seat ?? players.find((p) => p.you)?.seat ?? null;
      undo();
      setToast({ id: Date.now(), text: copy.undo.backOn, detail: copy.undo.undid(line) });
      return;
    }
    undoingRef.current = true;
    setUndoing(true);
    setUndoError(null);
    const done = () => {
      undoingRef.current = false;
      setUndoing(false);
    };
    // A refusal or a failure leaves the game over and says so under the row; pressing the row again is the retry.
    const fail = () => setUndoError(copy.undo.failed);
    const call = chain.current.then(() => (sealedRoster === null ? { result: "undone" as const } : undoTableResultAction(serverTable, sealedRoster)));
    chain.current = call.catch((e) => {
      captureClientError("tracker.result-undo", e);
    });
    call.then(
      ({ result }) => {
        done();
        if (saveSeq.current !== seq) return;
        if (result === "logged") return readLogged(seq);
        if (result !== "undone") return fail();
        const back = replay({ config: game.config, log: game.log.slice(0, -1) });
        const flipped = back.seats.find((x) => before.has(x.seat) && !x.out);
        refocus.current = flipped?.seat ?? players.find((p) => p.you)?.seat ?? null;
        saveSeq.current++;
        setSaved(null);
        setLogged(null);
        undo();
        setToast({ id: Date.now(), text: copy.undo.backOn, detail: copy.undo.undid(line) });
      },
      () => {
        done();
        fail();
      },
    );
  };

  // Once the board is back, focus goes to the panel that came back in, which the toast announces.
  useEffect(() => {
    if (over || refocus.current === null) return;
    const i = players.findIndex((p) => p.seat === refocus.current);
    const name = board.current?.querySelectorAll<HTMLElement>('[data-testid="panel-sheet"]')[i];
    if (!name) return;
    refocus.current = null;
    name.focus();
  });

  // The Last game card's Undo (U5) lands here with `?undo=1`: the flag leaves the address bar at once, so a reload never
  // undoes again, and the game this device holds is undone once it is read.
  const [undoPending, setUndoPending] = useState(undoNow);
  useEffect(() => {
    if (!ready || !undoPending) return;
    mirrorUrl(window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved game exists only in the browser, so the Undo is decided after it is read
    setUndoPending(false);
    if (over && Date.now() < expiresAt) runUndo();
  }, [ready, undoPending, over]); // eslint-disable-line react-hooks/exhaustive-deps -- runs once, on arrival

  if (!ready || againPending) return <div className="flex-1" aria-busy="true" />;

  if (game && !fits) return null;
  if (!game || !state) {
    if (setupSeats === null) return null;
    return (
      <Setup
        seats={setupSeats}
        layouts={layoutsFor(device, setupSeats.length)}
        turn={turn}
        initial={rematch ? { ...rematch, order: keptOrder(rematch.players, setupSeats) } : undefined}
        backHref={backHref}
        onPlayers={quick?.onPlayers}
        onStart={({ layout, life, first, order, rolls, turns }) => {
          setRematch(null);
          setFirstRoll(rolls ? { rounds: rolls, first } : null);
          setRollSettled(false);
          try {
            setGuideDue(!guideSeen(window.localStorage));
          } catch {
            // silent-catch: expected: refusal: storage unavailable, so the guide is due.
            setGuideDue(true);
          }
          // The seat map's order is the turn order and the cells' order, so the config and the snapshot both follow it.
          const bySeatNo = new Map(setupSeats.map((s) => [s.seat, s]));
          const seated = order.map((n) => bySeatNo.get(n)!);
          const startedAt = Date.now();
          const table = quick ? quick.table : tableId;
          const from = newest.current.page === roster ? newest.current.roster : roster;
          // A rematch may start on the roster an earlier game was saved under, so it asks for its own.
          const rosterDue = rematch !== null && table !== undefined;
          const config: GameConfig = {
            tableId,
            startingLife: life,
            seats: seated.map((s) => ({ seat: s.seat, commanders: s.partnerArt ? 2 : 1 })),
            first,
            layout,
            turns,
            startedAt,
            snapshot: { players: seated, roster: from, ...(quick?.table ? { table: quick.table } : {}), ...(rosterDue ? { rosterDue } : {}) },
          };
          start({ config, log: [] } satisfies Game);
          if (rosterDue) resealFor(table, from, startedAt).catch((e) => captureClientError("tracker.rematch-roster", e));
          // Friends are seated players who are neither the viewer nor a typed guest; only buckets leave the device.
          const guests = seated.filter((s) => s.guest).length;
          const friends = seated.filter((s) => !s.you && !s.guest).length;
          captureEngagement("tracker_start", { from: quick ? quick.from : "table", friends: trackerSeatBucket(friends), guests: trackerSeatBucket(guests) });
        }}
      />
    );
  }

  const layout = drawnLayout(saved_layout!, device, turn);
  const seatsInPlay = players;
  // Another game at this table: the ended one is set aside (its result was saved when it ended) and setup opens on its
  // layout, its life and, for the same players, where they sat.
  const nextGame = () => {
    setRematch({ layout: game.config.layout, life: game.config.startingLife, players: seatsInPlay });
    setSaved(null);
    setLogged(null);
    setUndoError(null);
    saveSeq.current++;
    discard();
  };
  const bySeat = new Map(seatsInPlay.map((s) => [s.seat, s]));
  const activeName = bySeat.get(state.active);
  const turnShown = !firstRoll || rollSettled;
  const pct = (x: number, y: number): [number, number] => [(x / layout.canvas.w) * 100, (y / layout.canvas.h) * 100];
  const spine = layout.spine;
  const holder = (kind: "monarch" | "initiative") => {
    const held = state[kind] === null ? undefined : bySeat.get(state[kind]!);
    const name = held ? held.name : null;
    return {
      held: !!held,
      art: held?.art ?? null,
      label: kind === "monarch" ? copy.strip.monarchAria(name) : copy.strip.initiativeAria(name),
    };
  };
  const seatPick = (seat: PlaySeat, cellIndex: number, out: boolean): SeatPick | null => {
    if (!pick || out) return null;
    const now = state[pick] === seat.seat;
    const label = pick === "monarch"
      ? now ? copy.pick.monarchNow : seat.you ? copy.pick.takeCrown : copy.pick.crown(seat.name)
      : now ? copy.pick.initiativeNow : seat.you ? copy.pick.takeInitiative : copy.pick.giveInitiative(seat.name);
    return {
      kind: pick,
      now,
      label,
      onPick: () => {
        setPick(null);
        if (now) return;
        commit({ t: pick, seat: seat.seat });
        const c = layout.cells[cellIndex];
        setFly({ kind: pick, k: (fly?.k ?? 0) + 1, from: pct(spine.x + spine.w / 2, spine.y + spine.h / 2), to: pct(c.x + c.w / 2, c.y + c.h / 2) });
      },
    };
  };
  const rollDie = (kind: DieKind) => setRoll({ kind, values: [rollFair(SIDES[kind])], k: (roll?.k ?? 0) + 1 });

  return (
    // overflow-clip, not overflow-hidden: both cut at the same edge, but a hidden box can still be scrolled (by focus or
    // scrollIntoView inside a sheet), which slid the whole table sideways under a turned seat's sheet. A clipped box cannot.
    <div ref={board} tabIndex={-1} className="relative flex outline-none w-full flex-1 items-center justify-center overflow-clip" data-testid="tracker-play" data-game-on="">
      <div
        ref={canvas}
        inert={guide !== null || rules}
        className="relative"
        style={{ aspectRatio: `${layout.canvas.w} / ${layout.canvas.h}`, width: `min(100%, calc(100dvh * ${layout.canvas.w} / ${layout.canvas.h}))` }}
      >
        {layout.cells.map((cell, i) => {
          const seat = seatsInPlay[i];
          const s = state.seats.find((x) => x.seat === seat.seat)!;
          return (
            <Panel
              key={seat.seat}
              cell={cell}
              canvas={layout.canvas}
              seat={seat}
              state={s}
              active={state.turns && turnShown && state.active === seat.seat}
              round={state.turns ? state.round : null}
              seats={bySeat}
              monarch={state.monarch === seat.seat}
              initiative={state.initiative === seat.seat}
              onSheet={(tab, focus) => setSheet({ seat: seat.seat, tab: tab ?? "damage", focus })}
              onCounter={(key, delta) => commit({ t: "counter", seat: seat.seat, key, delta })}
              disabled={over}
              pick={seatPick(seat, i, s.out !== null)}
              onLife={(delta) =>
                commit(landLife(state, seat.seat, delta, () => [...pendingFrom.current].filter(([n]) => n !== seat.seat).map(([n, take]) => ({ seat: n, delta: take() }))))
              }
              pendingFrom={pendingFrom}
              tablet={device === "tablet"}
              foot={layout.foot === true}
              onEndTurn={() => commit({ t: "endTurn" })}
              onUndo={undo}
            />
          );
        })}

        <div
          aria-hidden
          className={"pointer-events-none absolute inset-0 z-10 bg-[rgba(14,20,40,.22)] motion-safe:transition-opacity motion-safe:duration-[.6s] " + (state.day === "night" ? "opacity-100" : "opacity-0")}
          data-testid="night-tint"
        />

        <Spine
          rect={spine}
          canvas={layout.canvas}
          round={state.round}
          turns={state.turns}
          onTurns={() => commit({ t: "turns", on: !state.turns })}
          roundLabel={activeName?.you ? copy.strip.roundAriaYou(state.round) : copy.strip.roundAria(state.round, activeName?.name ?? "")}
          monarch={holder("monarch")}
          initiative={holder("initiative")}
          day={state.day}
          pick={pick}
          canUndo={state.entries > 0}
          menu={menu}
          back={{
            href: backHref,
            line: copy.strip.backLine(device),
            // Leaving lands any life still counting on a panel; the game stays in this device's storage for Back to the game.
            onLeave: () => {
              const pending = [...pendingFrom.current].map(([seat, take]) => ({ t: "life" as const, seat, delta: take() })).filter((c) => c.delta !== 0);
              if (pending.length) commit(pending.length === 1 ? pending[0] : { t: "batch", actions: pending });
            },
          }}
          onPick={(kind) => setPick((p) => (p === kind ? null : kind))}
          onDay={() => commit({ t: "day", value: state.day === "day" ? "night" : "day" })}
          onDice={rollDie}
          onUndo={undo}
          onMenu={toggleMenu}
          onGuide={() => {
            setMenu(false);
            guideFrom.current = "menu";
            setGuide("menu");
          }}
          onRules={stackSearch ? () => {
            setMenu(false);
            setStack(syncStack(stack, state.seats.map((x) => x.seat), state.seats.flatMap((x) => (x.out === null ? [] : [x.seat])), state.active));
            setRules(true);
          } : undefined}
        />

        {firstRoll ? <FirstRoll rolls={firstRoll} layout={layout} seats={seatsInPlay} onSettled={() => setRollSettled(true)} onDone={() => setFirstRoll(null)} /> : null}

        {fly ? (
          <span
            key={fly.k}
            aria-hidden
            onAnimationEnd={() => setFly(null)}
            className="pointer-events-none absolute z-40 grid size-9 place-items-center rounded-full bg-[color:var(--accent)] text-[color:var(--bg)] opacity-0 motion-reduce:hidden motion-safe:animate-[holder-fly_.55s_cubic-bezier(.5,0,.3,1)_both]"
            style={{ "--fx": `${fly.from[0]}%`, "--fy": `${fly.from[1]}%`, "--tx": `${fly.to[0]}%`, "--ty": `${fly.to[1]}%` } as React.CSSProperties}
            data-testid="holder-fly"
          >
            {fly.kind === "monarch" ? <MonarchIcon size={18} /> : <InitiativeIcon size={18} />}
          </span>
        ) : null}
      </div>

      {guide && !over ? <WhatsWhat canvas={canvas} device={device} rules={!!stackSearch} onClose={() => setGuide(null)} /> : null}

      {rules && stack && stackSearch && !over ? (
        <StackGuide
          seats={seatsInPlay}
          session={stack}
          onEvents={(events) => setStack({ ...stack, events })}
          tracked={state.turns}
          rot={rulesRot}
          tablet={device === "tablet"}
          onTurn={() => setRulesRot((r) => (r === 0 ? 90 : r === 90 ? 180 : r === 180 ? -90 : 0))}
          onClose={() => setRules(false)}
          search={stackSearch}
        />
      ) : null}

      {sheet && !over ? (
        <Sheet
          view={sheet}
          seats={seatsInPlay}
          state={state}
          game={game}
          rot={layout.cells[seatsInPlay.findIndex((s) => s.seat === sheet.seat)].rot}
          tablet={device === "tablet"}
          onView={setSheet}
          onClose={() => setSheet(null)}
          onCommit={commit}
          onUndo={undo}
        />
      ) : null}

      <p className="sr-only" aria-live="polite" role="status">
        {state.turns && activeName && turnShown ? (activeName.you ? copy.panel.yourTurn : <PersonName n={activeName.name} />) : null}
      </p>

      {roll ? (
        <DiceRoll
          roll={roll}
          label={
            roll.kind === "coin"
              ? copy.dice.flipAgain(roll.values[0] === 1 ? copy.dice.heads : copy.dice.tails)
              : copy.dice.rollAgain(copy.dice.rolled(roll.values[0]))
          }
          onAgain={() => rollDie(roll.kind)}
          onClose={() => setRoll(null)}
          tablet={device === "tablet"}
        >
          <DiceResult value={roll.kind === "coin" ? (roll.values[0] === 1 ? copy.dice.heads : copy.dice.tails) : String(roll.values[0])} />
          <button
            type="button"
            onClick={() => rollDie(roll.kind)}
            className="min-h-[48px] rounded-full bg-[color:var(--elevated)] px-5 text-[15px] font-semibold text-[color:var(--fg)]"
            data-testid="dice-again"
          >
            {roll.kind === "coin"
              ? copy.dice.flipAgain(roll.values[0] === 1 ? copy.dice.heads : copy.dice.tails)
              : copy.dice.rollAgain(copy.dice.rolled(roll.values[0]))}
          </button>
        </DiceRoll>
      ) : null}

      {over ? (
        <Result
          state={state}
          seats={seatsInPlay}
          podName={quick ? null : podName}
          startedAt={game.config.startedAt}
          endedAt={game.endedAt}
          saved={saved}
          logHref={quick ? quick.logHref(state, seatsInPlay, serverTable) : logHref}
          backHref={backHref}
          tablet={device === "tablet"}
          closed={closed}
          closesAt={quick ? null : expiresAt}
          backLabel={quick ? copy.entry.backHome : undefined}
          logSub={quick ? copy.entry.logSub : undefined}
          undo={ending ? { line: ending, busy: undoing || saved === "saving", onUndo: runUndo, error: undoError } : null}
          logged={logged}
          onLog={quick ? markLogged : undefined}
          onNewGame={() => (onNewGame ? onNewGame(nextGame) : nextGame())}
        />
      ) : null}
      <SocialToast toast={toast} onDone={() => setToast(null)} role="status" />
    </div>
  );
}
