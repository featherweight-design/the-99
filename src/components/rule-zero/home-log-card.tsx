"use client";
// Home's `Game to log` card (log reminder 2b, boards H1 to H3; game start, boards L0 to L3 and W0 to W2): one card for every
// game the viewer finished and has not logged, until its week ends or they hide it. A game is one played at a
// friends table, open or closed (`tableKept`), or one the tracker saved with no table (`tracker_games`); both draw here, newest first.
// One game is the Last game card's tiles over `Log this game` (a tracker game has no seats to tile: its player count
// stands in); two or more are one row per game, up to four and `Show N more` for the rest, behind one button that
// collapses the card to a line (the choice is kept on this device). The card is an outline on the flat surface (Card
// Option C): no art wash, so a long list stays quiet. Read per request (`loadHomeLogGames`), never from Home's cached
// payload.
//
// The ✕ hides that game's reminder for the viewer only. It is optimistic and never revalidates Home (the card is read
// per request, so a refresh already leaves it out); the shared toast carries Undo for as long as it stays.

import { captureClientError } from "../../lib/sentry/capture-client";
import Link from "next/link";
import { PendingReporter } from "../shell/pending-reporter";
import { useRef, useState } from "react";
import { hideLogReminderAction, unhideLogReminderAction } from "../../app/friends/table/actions";
import { hideTrackerGameAction, unhideTrackerGameAction } from "../../app/play/game-actions";
import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { trackerCopy } from "../../lib/copy/tracker";
import { quickLogHref } from "../../lib/games/landing";
import { joinNames, PersonText, personAttrs, type PersonParts } from "../../lib/person-name";
import { logGameHref } from "../../lib/rule-zero/table-view";
import type { HomeLogEntry, HomeLogGame, TrackedLogGame } from "../../lib/social/rule-zero-log-home";
import { clockTime, gameDay, monthDay } from "../../lib/social/when";
import { ordinal } from "../../lib/tracker/result";
import type { PlaySeat } from "../../lib/tracker/seat";
import { useHydrated } from "../ui/hydrated-art";
import { useStoredView } from "../ui/use-stored-view";
import { SocialToast, type SocialToastState } from "../social/social-toast";
import { grid, Tile } from "./table-game";
import { ACCENT_BUTTON } from "./setup-sheet";

const copy = ruleZeroCopy.homeLog;
const last = trackerCopy.table;
const DAY_MS = 86_400_000;
/** Up to four rows draw; a fifth game is behind `Show N more` (board H2: four in a week is the realistic top). */
const ROWS = 4;

/** A tracker game carries a seat count; a friends table's game carries its seats. (Not imported from the reader: it pulls the database into the client.) */
const isTracked = (g: HomeLogEntry): g is TrackedLogGame => "seatCount" in g;

const keyOf = (g: HomeLogEntry) => (isTracked(g) ? `t:${g.gameMs}` : `${g.tableId}:${g.gameMs}`);

/** The card's open or collapsed choice, kept on this device (a reading preference, so storage may fail and the card still works). */
const COLLAPSE_KEY = "the99:home-log-card";
const isMode = (v: string): v is "open" | "closed" => v === "open" || v === "closed";

/** A tracker game's own Log link: its deck's Games tab with the count, the result and the game's id filled in. Null with no deck. A shared first is not told apart from a win here: only the place is kept. */
const trackedHref = (g: TrackedLogGame) =>
  g.deckId === null ? null : quickLogHref(g.deckId, { podSize: g.seatCount, result: g.place === 1 ? "win" : "loss", tracked: g.gameMs });
const hrefOf = (g: HomeLogEntry) => (isTracked(g) ? trackedHref(g) : logGameHref({ tableId: g.tableId, viewerDeckId: g.deckId }, g.gameMs));
const podOf = (g: HomeLogEntry) => (isTracked(g) ? null : g.podName);

/** The result line: a table's, or a tracker game's own place ("You won", "You placed 2nd"). */
function resultOf(g: HomeLogEntry): string | PersonParts {
  if (isTracked(g)) return g.place === 1 ? last.wonYou : copy.placedYou(ordinal(g.place));
  const r = g.result;
  if (r.kind === "unknown") return "";
  return r.kind === "draw" ? last.draw : r.kind === "you" ? last.wonYou : last.won(r.name);
}

/** Pod, day and start time, as the rows and the one-game card draw them. */
const metaOf = (g: HomeLogEntry, tz: string | undefined, day = monthDay) => copy.meta(podOf(g), day(new Date(g.startedAt), tz), clockTime(new Date(g.startedAt), tz));
const seatOf = (s: HomeLogGame["seats"][number], i: number): PlaySeat => ({ seat: i, you: s.you, name: s.name, art: s.artCropUri, partnerArt: null, commander: "", partner: null, deck: null });

/** The ✕: bare, a 44px hit box (32px from xl, where it sits in the card's corner as it does on a phone). The ring is a shadow over a transparent outline so forced-colors still shows focus. */
function Hide({ g, onHide, className }: { g: HomeLogEntry; onHide: (g: HomeLogEntry) => void; className: string }) {
  return (
    <button
      type="button"
      data-testid="home-log-hide"
      {...personAttrs(
        { "aria-label": copy.dismiss(podOf(g)) },
        `z-[2] flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-[10px] border-0 bg-transparent p-0 text-[color:var(--fg-muted)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[color:var(--accent)] ${className}`,
      )}
      onClick={() => onHide(g)}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

function Heading({ g }: { g: HomeLogEntry }) {
  const r = resultOf(g);
  return typeof r === "string" ? <>{r}</> : <PersonText text={r} />;
}

/** Who played: a table's other seats by name, a tracker game's count (guest names never leave the device). */
function Who({ g }: { g: HomeLogEntry }) {
  if (isTracked(g)) return <>{copy.players(g.seatCount)}</>;
  const others = g.seats.filter((s) => !s.you).map((s) => s.name);
  return others.length === 0 ? <>{copy.players(g.seats.length)}</> : <PersonText text={copy.withNames(joinNames(others))} />;
}

/** The deck and the place, or the count and "No deck" for a tracker game that kept none. */
const deckLine = (g: HomeLogEntry) => {
  if (isTracked(g)) return g.deckName === null ? copy.noDeck : copy.placed(g.deckName, ordinal(g.place));
  const mine = g.seats.find((s) => s.you);
  return copy.placed(g.deckName, ordinal(mine?.place ?? g.seats.length));
};

const SHELL = "relative flex flex-col gap-[10px] overflow-hidden rounded-[14px] bg-[color:var(--surface)] p-[14px] [border:1px_solid_var(--accent)]";

function One({ g, until, tz, onHide }: { g: HomeLogEntry; until: string; tz: string | undefined; onHide: (g: HomeLogEntry) => void }) {
  const href = hrefOf(g);
  const body = copy.body(until);
  return (
    <section
      aria-label={copy.kicker}
      data-testid="home-log-card"
      className={`${SHELL} xl:flex-row xl:items-center xl:gap-[22px] xl:p-[16px_18px]`}
    >
      <Hide g={g} onHide={onHide} className="absolute right-[4px] top-[4px] xl:right-[6px] xl:top-[6px] xl:h-[32px] xl:w-[32px]" />
      <div className="relative flex flex-wrap items-baseline gap-x-[10px] gap-y-[10px] pr-[34px] xl:w-[230px] xl:flex-none xl:flex-col xl:items-start xl:gap-[8px] xl:pr-0">
        <span className="font-mono text-[10.5px] leading-[14px] font-medium uppercase tracking-[.14em] text-[color:var(--accent-text)] xl:order-1">{copy.kicker}</span>
        <span className="font-mono text-[11px] text-[color:var(--fg-faint)] xl:order-3">
          <PersonText text={metaOf(g, tz, gameDay)} />
        </span>
        <h3 className="m-0 w-full font-display text-[18px] leading-[25px] font-bold text-[color:var(--fg)] xl:order-2"><Heading g={g} /></h3>
      </div>
      <div className="relative flex flex-col gap-[10px] xl:min-w-0 xl:flex-1">
        {isTracked(g) ? (
          <p className="m-0 text-[13px] text-[color:var(--fg-muted)]"><Who g={g} /></p>
        ) : (
          <div className={`grid gap-[8px] ${grid(g.seats.length)}`}>
            {g.seats.map((s, i) => {
              const first = s.place === 1;
              return (
                <Tile key={i} p={seatOf(s, i)} h={56} className={first ? "shadow-[inset_0_0_0_2px_var(--accent)] [&_img]:opacity-60" : "[&_img]:opacity-40 [&_img]:[filter:grayscale(.6)]"}>
                  <em className={`absolute right-[7px] top-[4px] font-display text-[13px] font-bold not-italic [text-shadow:0_1px_4px_rgba(0,0,0,.8)] ${first ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-body)]"}`}>
                    {ordinal(s.place)}
                  </em>
                </Tile>
              );
            })}
          </div>
        )}
        {g.deckName === null ? null : (
          <p className="m-0 text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">
            {body.before}
            <b className="font-semibold text-[color:var(--fg)]">{g.deckName}</b>
            {body.after}
          </p>
        )}
      </div>
      {href ? (
        <Link href={href} data-testid="home-log-open" className={`${ACCENT_BUTTON} relative w-full no-underline xl:h-[40px] xl:min-h-0 xl:w-auto xl:px-[20px] xl:text-[13.5px]`}>
          {ruleZeroCopy.page.log}
          <PendingReporter href={href} />
        </Link>
      ) : null}
    </section>
  );
}

function Row({ g, tz, lastDay, onHide }: { g: HomeLogEntry; tz: string | undefined; lastDay: boolean; onHide: (g: HomeLogEntry) => void }) {
  const href = hrefOf(g);
  const winner = isTracked(g) ? null : (g.seats.find((s) => s.place === 1) ?? g.seats[0]);
  const inner = (
    <>
      <span className="relative flex h-[40px] w-[40px] flex-none items-center justify-center overflow-hidden rounded-[10px] bg-[color:var(--surface-sunken)] font-display text-[14px] font-bold text-[color:var(--fg-muted)] shadow-[0_0_0_2px_var(--accent)]">
        {winner?.artCropUri ? (
          // eslint-disable-next-line @next/next/no-img-element -- the winner's own art, already requested by the tiles
          <img src={winner.artCropUri} alt="" className="block h-full w-full object-cover" />
        ) : isTracked(g) ? (
          ordinal(g.place)
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[2px] xl:grid xl:grid-cols-[150px_250px_190px_minmax(0,1fr)] xl:items-baseline xl:gap-[14px]">
        <b className="truncate text-[15px] font-semibold">
          <Heading g={g} />
          {lastDay ? <i className="ml-[8px] font-mono text-[10px] font-medium uppercase tracking-[.1em] text-[color:var(--warning)] not-italic">{copy.lastDay}</i> : null}
        </b>
        <small className="font-mono text-[11px] leading-[1.45] text-[color:var(--fg-faint)]">
          <PersonText text={metaOf(g, tz)} />
        </small>
        <span className="truncate text-[13px] text-[color:var(--fg-muted)]"><Who g={g} /></span>
        <span className="truncate text-[13px] text-[color:var(--fg-body)]">{deckLine(g)}</span>
      </span>
    </>
  );
  return (
    <div data-testid="home-log-row" className="flex items-center [border-top:1px_solid_var(--border)]">
      {href ? (
        <Link
          href={href}
          {...personAttrs({ "aria-label": copy.rowLabel(podOf(g)) })}
          className="flex min-h-[68px] min-w-0 flex-1 items-center gap-[12px] py-[10px] pl-[14px] pr-[4px] text-[color:var(--fg)] no-underline"
        >
          {inner}
          <span className="flex h-[36px] flex-none items-center rounded-[9px] px-[12px] text-[13.5px] font-semibold text-[color:var(--fg)] shadow-[inset_0_0_0_1px_var(--accent)]">{copy.log}</span>
          <PendingReporter href={href} />
        </Link>
      ) : (
        <div className="flex min-h-[68px] min-w-0 flex-1 items-center gap-[12px] py-[10px] pl-[14px] pr-[4px] text-[color:var(--fg)]">{inner}</div>
      )}
      <Hide g={g} onHide={onHide} className="mr-[4px]" />
    </div>
  );
}

const CHEVRON = (up: boolean) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="flex-none">
    <path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
  </svg>
);

export function HomeLogCard({ games, now }: { games: HomeLogEntry[]; now: Date }) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [more, setMore] = useState(false);
  const [toast, setToast] = useState<SocialToastState | null>(null);
  const toastId = useRef(0);
  const [mode, setMode] = useStoredView(COLLAPSE_KEY, isMode);
  const utc = !useHydrated();
  const tz = utc ? "UTC" : undefined;
  const shown = games.filter((g) => !hidden.has(keyOf(g)));

  const flip = (g: HomeLogEntry, on: boolean) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (on) next.add(keyOf(g));
      else next.delete(keyOf(g));
      return next;
    });
  // The hide each game last sent: Undo waits on it, so its delete can never overtake the insert it undoes.
  const sent = useRef(new Map<string, Promise<boolean>>());
  const send = (g: HomeLogEntry, on: boolean) => {
    const act = () => (isTracked(g) ? (on ? hideTrackerGameAction(g.gameMs) : unhideTrackerGameAction(g.gameMs)) : (on ? hideLogReminderAction : unhideLogReminderAction)(g.tableId, g.gameMs));
    const p = (sent.current.get(keyOf(g)) ?? Promise.resolve(true)).then(act).catch((e) => {
      captureClientError("rule-zero.home-log-hide", e);
      return false;
    });
    sent.current.set(keyOf(g), p);
    return p;
  };
  const offerUndo = (g: HomeLogEntry) =>
    setToast({
      id: ++toastId.current,
      text: isTracked(g) ? copy.hiddenTracked : copy.hidden(gameDay(new Date(g.until), tz)),
      retry: {
        label: copy.undo,
        run: () => {
          flip(g, false);
          setToast(null);
          void send(g, false).then((ok) => {
            if (ok) return;
            flip(g, true);
            offerUndo(g);
          });
        },
      },
    });
  const hide = (g: HomeLogEntry) => {
    flip(g, true);
    offerUndo(g);
    void send(g, true).then((ok) => {
      if (ok) return;
      flip(g, false);
      setToast({ id: ++toastId.current, text: copy.hideFailed, retry: { label: ruleZeroCopy.close.retry, run: () => hide(g) } });
    });
  };

  const toastEl = <SocialToast toast={toast} role="status" onDone={() => setToast(null)} />;
  if (shown.length === 0) return toastEl;
  if (shown.length === 1) {
    const g = shown[0];
    return (
      <>
        <One g={g} until={gameDay(new Date(g.until), tz)} tz={tz} onHide={hide} />
        {toastEl}
      </>
    );
  }
  // Two or more start collapsed; a stored choice wins, and a new game never opens the card on its own.
  const open = mode === "open";
  const newest = shown[0];
  if (!open) {
    return (
      <>
        <section aria-label={copy.kickerMany(shown.length)} data-testid="home-log-card" className={SHELL}>
          <button
            type="button"
            data-testid="home-log-expand"
            aria-expanded={false}
            aria-label={copy.expand(shown.length)}
            onClick={() => setMode("open")}
            className="relative m-[-14px] flex min-h-[68px] w-[calc(100%+28px)] cursor-pointer items-center gap-[12px] border-0 bg-transparent px-[14px] py-[10px] text-left text-[color:var(--fg)] xl:m-[-16px_-18px] xl:w-[calc(100%+36px)] xl:px-[18px]"
          >
            <span className="flex h-[36px] w-[36px] flex-none items-center justify-center rounded-[10px] bg-[color:var(--surface-sunken)] font-display text-[14px] font-bold text-[color:var(--accent-text)] shadow-[0_0_0_2px_var(--accent)]">{shown.length}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <span className="font-mono text-[10.5px] leading-[14px] font-medium uppercase tracking-[.14em] text-[color:var(--accent-text)]">{copy.kickerMany(shown.length)}</span>
              <span className="truncate text-[13px] text-[color:var(--fg-body)]">
                <PersonText text={copy.newest(resultOf(newest), monthDay(new Date(newest.startedAt), tz), clockTime(new Date(newest.startedAt), tz))} />
              </span>
            </span>
            <span className="text-[color:var(--fg-muted)]">{CHEVRON(false)}</span>
          </button>
        </section>
        {toastEl}
      </>
    );
  }
  const drawn = more ? shown : shown.slice(0, ROWS);
  return (
    <>
      <section aria-label={copy.kickerMany(shown.length)} data-testid="home-log-card" className={SHELL}>
        <button
          type="button"
          data-testid="home-log-collapse"
          aria-expanded
          aria-label={copy.collapse(shown.length)}
          onClick={() => setMode("closed")}
          className="relative flex min-h-[44px] cursor-pointer items-center justify-between border-0 bg-transparent p-0 text-left"
        >
          <span className="font-mono text-[10.5px] leading-[14px] font-medium uppercase tracking-[.14em] text-[color:var(--accent-text)]">{copy.kickerMany(shown.length)}</span>
          <span className="text-[color:var(--fg-muted)]">{CHEVRON(true)}</span>
        </button>
        <div className="relative m-[0_-14px_-14px] flex flex-col xl:m-[0_-18px_-16px]">
          {drawn.map((g) => (
            <Row key={keyOf(g)} g={g} tz={tz} lastDay={new Date(g.until).getTime() - now.getTime() <= DAY_MS} onHide={hide} />
          ))}
          {shown.length > drawn.length ? (
            <button type="button" data-testid="home-log-more" onClick={() => setMore(true)} className="min-h-[44px] cursor-pointer border-0 [border-top:1px_solid_var(--border)] bg-transparent px-[14px] text-left font-sans text-[13px] font-medium text-[color:var(--fg-muted)]">
              {copy.more(shown.length - drawn.length)}
            </button>
          ) : null}
        </div>
      </section>
      {toastEl}
    </>
  );
}
