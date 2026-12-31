"use client";
// Who's playing, for a game with no table (life tracker entry addendum, C1; boards `Seats`). Rule 0's setup sheet
// (`SetupSheet`) as shipped, sourced from the viewer's friends instead of a pod: the same 640px dialog from md and bottom
// sheet below it, the same member tiles and seat rows. Three screens: who's playing (you are seated; 2 to 6 in all, the
// tracker's limit), the decks step, and the deck list a seat's row opens.
//
// The invite row's dashed shape becomes "Playing with someone not on The 99?": one name field and Seat them. A guest is
// an initials tile tagged guest, with no account and no deck. A guest's name is what the viewer typed; it stays on this
// device and is never sent to the server or a model.
//
// Friends come from `friends` (the viewer's friends and the decks they share, `friendsSetup`). Done hands the picks to
// `onDone`, which seats a friends table when a friend is picked (entry B2); its refusal shows as SetupSheet's does.
// With a friend picked, Done holds until your seat has a deck (ruling B), unless you have no decks to pick.

import { useRef, useState } from "react";
import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { socialCopy } from "../../lib/copy/social";
import { trackerCopy } from "../../lib/copy/tracker";
import { NO_CAPTURE, PersonInitials, PersonName, PersonText, personAttrs, type ThirdPartyName } from "../../lib/person-name";
import { MAX_SEATS } from "../../lib/tracker/engine";
import type { PlayPod } from "../../lib/social/play-pods";
import { SocialModal } from "../social/social-modal";
import { SeatArt } from "../social/seat-art";
import { ART_CROP_TRIM } from "../ui/art-crop-trim";
import { FadingImg } from "../ui/hydrated-art";
import { ACCENT_BUTTON } from "../rule-zero/setup-sheet";
import { PlayersLoading, SeatRowsLoading } from "../rule-zero/setup-loading";
import { captureClientError } from "../../lib/sentry/capture-client";

const copy = ruleZeroCopy.setup;
const entry = trackerCopy.entry;
const pods = socialCopy.pods;
const MIN_SEATS = 2;
/** A guest's name, as long as a display name may be (`social/rules.ts`). */
const GUEST_NAME_MAX = 30;

/** A deck as the sheet lists it: the viewer's own, or one a friend shares with friends. */
export type SheetDeck = { deckId: string; name: string | ThirdPartyName; commanderName: string; artCropUri: string | null };

/** How Done went: the sheet closes on `done`, and shows SetupSheet's error on the other two. */
export type DoneOutcome = "done" | "occupied" | "failed";

/** A friend the viewer can seat (`friendsSetup`): their face, the decks they share with friends, and the one they start on. `held` is the deck they sit on at an open table, which stands until the viewer picks another. */
export type SheetFriend = { publicId: string; displayName: ThirdPartyName; art: string | null; decks: SheetDeck[]; start: string | null; held?: SheetDeck | null };

/** One seat as the sheet leaves it, in seating order. */
export type SeatPick =
  | { kind: "you"; deck: string | null }
  | { kind: "friend"; publicId: string; deck: string | null }
  | { kind: "guest"; key: string; name: string };

type Screen = { kind: "who" } | { kind: "decks" } | { kind: "deck"; seat: string };

export function WhoSheet({
  decks,
  start,
  ownArt = null,
  friends,
  initial,
  pods: podList = [],
  loading = false,
  newGame = false,
  locked = false,
  rows = MIN_SEATS,
  onRetry,
  onClose,
  onDone,
  onPod,
}: {
  /** The viewer's own decks, newest first. */
  decks: readonly SheetDeck[];
  /** The deck the viewer's seat starts on: the one chosen for this game, else none (#3564). */
  start: string | null;
  /** The viewer's signature card art, drawn on their tile; null draws initials. */
  ownArt?: string | null;
  friends: readonly SheetFriend[];
  /** The viewer's pods, one "Play as a pod" chip each (`playPods`). Absent or empty draws no row. */
  pods?: readonly PlayPod[];
  /** The seats the sheet last left, when the setup's Change reopens it. */
  initial?: readonly SeatPick[];
  /** The friends and decks are still being read: the sheet stands open on the players' shapes, then starts from them. */
  loading?: boolean;
  /** Start a new game, over the last one's result: opens on the decks, since the players are usually the same ones. */
  newGame?: boolean;
  /** Someone else set the table, so its players stand and only the viewer's own deck is theirs to change. */
  locked?: boolean;
  /** How many seats the decks step draws as shapes while `loading`. */
  rows?: number;
  /** The read failed: said in the sheet, with this to try again. */
  onRetry?: () => void;
  onClose: () => void;
  onDone: (seats: SeatPick[]) => Promise<DoneOutcome>;
  /** Next: the table, with a pod picked: sets that pod's Rule 0 table and leaves for it. Its refusal shows as Done's does. */
  onPod?: (podId: string) => Promise<DoneOutcome>;
}) {
  // Seats by key: "you", a friend's public id, or a guest's own key. The viewer is always seated, first.
  const startSeats = () => (initial ? initial.map(keyOf) : ["you"]);
  const startGuests = () => (initial ?? []).flatMap((s) => (s.kind === "guest" ? [{ key: s.key, name: s.name }] : []));
  const startPicks = (): Record<string, string | null> => ({
    you: start,
    ...Object.fromEntries(friends.map((f) => [f.publicId, f.start])),
    ...Object.fromEntries((initial ?? []).flatMap((s) => (s.kind === "you" ? [["you", s.deck]] : s.kind === "friend" ? [[s.publicId, s.deck]] : []))),
  });
  const [seated, setSeated] = useState<string[]>(startSeats);
  const [guests, setGuests] = useState<{ key: string; name: string }[]>(startGuests);
  const [picks, setPicks] = useState<Record<string, string | null>>(startPicks);
  // What was read starts the seats once it lands: nothing could be picked before it.
  const [landed, setLanded] = useState(!loading);
  if (!loading && !landed) {
    setLanded(true);
    setSeated(startSeats());
    setGuests(startGuests());
    setPicks(startPicks());
  }
  const [screen, setScreen] = useState<Screen>({ kind: newGame ? "decks" : "who" });
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState<"failed" | "occupied" | null>(null);
  const [busy, setBusy] = useState(false);
  // The pod picked, if any: its members are the seats, and Next goes to its table instead of the decks step.
  const [podId, setPodId] = useState<string | null>(null);
  const pod = podList.find((p) => p.id === podId) ?? null;
  const busyRef = useRef(false);
  const [name, setName] = useState("");
  const field = useRef<HTMLInputElement>(null);
  // Past the highest key the sheet reopened with, so a guest seated after another was dropped never reuses a key.
  const nextKey = useRef(0);

  const byFriend = new Map(friends.map((f) => [f.publicId, f]));
  const byGuest = new Map(guests.map((g) => [g.key, g]));
  const tooFew = seated.length < MIN_SEATS;
  // A friends table's Log is a game row on your own deck (`logGameHref`), so with a friend seated your seat needs one
  // (fork B). A viewer with no decks cannot pick one, so the table still starts and offers no Log.
  const needsDeck = !picks.you && decks.length > 0 && seated.some((k) => byFriend.has(k));
  const full = seated.length >= MAX_SEATS;
  const typed = name.trim();

  // A pod's chip seats you and the members who are your friends (the tiles that exist), when they fit the tracker's six. A
  // pod of seven or eight cannot be drawn as tiles: its chip still goes straight to its table, which seats up to eight.
  function pickPod(p: PlayPod) {
    setFailed(null);
    setAdding(false);
    setGuests([]);
    if (podId === p.id) {
      setPodId(null);
      setSeated(["you"]);
      return;
    }
    setPodId(p.id);
    setSeated(p.members.length > MAX_SEATS ? ["you"] : ["you", ...p.members.filter((m) => !m.isYou && byFriend.has(m.publicId)).map((m) => m.publicId)]);
  }

  async function podGo() {
    if (busyRef.current || !pod || !onPod) return;
    busyRef.current = true;
    setBusy(true);
    setFailed(null);
    try {
      const out = await onPod(pod.id);
      if (out !== "done") setFailed(out);
    } catch (e) {
      setFailed("failed");
      captureClientError("tracker.who-pod", e);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function toggleFriend(publicId: string) {
    setPodId(null);
    setSeated((s) => (s.includes(publicId) ? s.filter((k) => k !== publicId) : s.length >= MAX_SEATS ? s : [...s, publicId]));
  }

  // Unseating a guest forgets them: a guest exists only as a seat.
  function dropGuest(key: string) {
    setPodId(null);
    setSeated((s) => s.filter((k) => k !== key));
    setGuests((g) => g.filter((x) => x.key !== key));
  }

  function seatGuest() {
    if (!typed || full) return;
    setPodId(null);
    nextKey.current = Math.max(nextKey.current, ...startGuests().map((g) => Number(g.key.slice("guest-".length)) || 0)) + 1;
    const key = `guest-${nextKey.current}`;
    setGuests((g) => [...g, { key, name: typed.slice(0, GUEST_NAME_MAX) }]);
    setSeated((s) => [...s, key]);
    setName("");
    field.current?.focus();
  }

  // As SetupSheet's save: one Done at a time, and a refusal stays on the decks step with its alert.
  async function done() {
    if (busyRef.current || needsDeck || loading) return;
    busyRef.current = true;
    setBusy(true);
    setFailed(null);
    try {
      const out = await onDone(
        seated.flatMap((k): SeatPick[] => {
          if (k === "you") return [{ kind: "you", deck: picks.you ?? null }];
          const g = byGuest.get(k);
          if (g) return [{ kind: "guest", key: g.key, name: g.name }];
          return byFriend.has(k) ? [{ kind: "friend", publicId: k, deck: picks[k] ?? null }] : [];
        }),
      );
      if (out !== "done") setFailed(out);
    } catch (e) {
      setFailed("failed");
      captureClientError("tracker.who-done", e);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  if (screen.kind === "deck") {
    const k = screen.seat;
    const f = byFriend.get(k);
    const list = k === "you" ? decks : f?.decks ?? [];
    const title = k === "you" ? copy.yourDecksTitle : f ? copy.friendDecksTitle(f.displayName) : copy.yourDecksTitle;
    const choose = (deck: string | null) => {
      setPicks((p) => ({ ...p, [k]: deck }));
      setFailed(null);
      setScreen({ kind: "decks" });
    };
    return (
      <SocialModal steady raised={newGame} title={title} closeLabel={copy.close} onClose={onClose} onBack={() => setScreen({ kind: "decks" })} backLabel={copy.backToSeats} screen={`deck-${k}`} width={640}>
        <ul {...personAttrs({ "aria-label": k === "you" || !f ? copy.yourDecksTitle : copy.friendDecksList(f.displayName) }, "m-0 flex list-none flex-col gap-[2px] p-0 pt-[12px] md:pt-[16px]")}>
          {list.map((d) => (
            <li key={d.deckId}>
              <button type="button" aria-pressed={picks[k] === d.deckId} onClick={() => choose(d.deckId)} className={PICK_ROW}>
                <DeckArt art={d.artCropUri} />
                <DeckText name={d.name} sub={d.commanderName} />
              </button>
            </li>
          ))}
          {f && !f.held ? (
            <li>
              <button type="button" aria-pressed={picks[k] === null} onClick={() => choose(null)} className={PICK_ROW}>
                <span aria-hidden className="flex h-[42px] w-[58px] flex-none items-center justify-center rounded-[7px] [border:1px_dashed_var(--border-dashed)] text-[16px] text-[color:var(--fg-muted)]">
                  ?
                </span>
                <DeckText name={entry.noDeck} sub={entry.friendRowSub} />
              </button>
            </li>
          ) : null}
        </ul>
      </SocialModal>
    );
  }

  if (screen.kind === "decks") {
    return (
      <SocialModal
        steady
        raised={newGame}
        title={copy.decksTitle}
        sub={entry.decksSub}
        closeLabel={copy.close}
        onClose={onClose}
        screen="decks"
        width={640}
        footer={
          <>
            {locked ? <span /> : <button
              type="button"
              onClick={() => {
                setFailed(null);
                setScreen({ kind: "who" });
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-[6px] border-0 bg-transparent p-0 font-sans text-[13px] font-medium text-[color:var(--accent-text)] underline decoration-[color:color-mix(in_oklab,var(--accent)_50%,transparent)] underline-offset-[4px]"
            >
              <span aria-hidden>‹</span>
              {copy.back}
            </button>}
            <button type="button" className={`${ACCENT_BUTTON} ${(needsDeck || loading) && !busy ? "opacity-50" : ""}`} aria-disabled={busy || needsDeck || loading || undefined} aria-busy={busy || undefined} onClick={() => void done()} data-testid="who-done">
              {entry.set}
            </button>
          </>
        }
      >
        {loading ? <SeatRowsLoading rows={rows} /> : <div className="flex flex-col gap-[8px]" data-testid="who-decks">
          {seated.map((k) => {
            if (k === "you") {
              const d = decks.find((x) => x.deckId === picks.you) ?? null;
              return <SeatRow key={k} who={pods.you} face={null} deck={d} empty={{ name: copy.pick, sub: "" }} onOpen={decks.length ? () => setScreen({ kind: "deck", seat: k }) : undefined} />;
            }
            const g = byGuest.get(k);
            if (g) return <SeatRow key={k} who={g.name} guest face={g.name} deck={null} empty={{ name: entry.noDeck, sub: entry.guestDeckSub }} />;
            const f = byFriend.get(k);
            if (!f) return null;
            const d = f.decks.find((x) => x.deckId === picks[k]) ?? f.held ?? null;
            return (
              <SeatRow
                key={k}
                who={f.displayName}
                face={f.displayName}
                deck={d}
                empty={f.decks.length ? { name: copy.pick, sub: entry.friendRowSub, accent: true } : { name: entry.noDeck, sub: "" }}
                onOpen={f.decks.length ? () => setScreen({ kind: "deck", seat: k }) : undefined}
              />
            );
          })}
          {needsDeck ? (
            <p role="status" className="m-0 text-[13px] leading-[1.55] text-[color:var(--warning)]" data-testid="who-needs-deck">
              {entry.needsDeck}
            </p>
          ) : null}
          {failed ? (
            <p role="alert" className="m-0 text-[13px] leading-[1.55] text-[color:var(--warning)]" data-testid="who-failed">
              {failed === "occupied" ? copy.occupied : copy.failed}
            </p>
          ) : null}
        </div>}
      </SocialModal>
    );
  }

  // The viewer's tile draws their signature card, deck or not, as a friend's tile does (the handoff's Seats board draws
  // member tiles on signature art; #3566). The deck their seat is on shows on the decks screen, not here.
  return (
    <SocialModal
      steady
      raised={newGame}
      title={copy.whoTitle}
      sub={entry.whoSub}
      closeLabel={copy.close}
      onClose={onClose}
      screen="who"
      width={640}
      footer={
        <>
          <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{loading ? null : copy.count(pod ? pod.members.length : seated.length)}</span>
          {pod ? (
            <button type="button" className={ACCENT_BUTTON} aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void podGo()} data-testid="who-pod-next">
              {entry.podNext}
            </button>
          ) : (
            <button type="button" className={`${ACCENT_BUTTON} ${tooFew || loading ? "opacity-50" : ""}`} aria-disabled={tooFew || loading || undefined} onClick={() => (tooFew || loading ? undefined : setScreen({ kind: "decks" }))} data-testid="who-next">
              {copy.next}
            </button>
          )}
        </>
      }
    >
      {loading ? <PlayersLoading onRetry={onRetry} /> : <div className="flex flex-col gap-[12px]">
        {podList.length > 0 ? (
          <div className="flex flex-col gap-[8px]" data-testid="who-pods">
            <span className="font-mono text-[10px] uppercase tracking-[.12em] text-[color:var(--fg-faint)]">{entry.podLabel}</span>
            <div role="group" aria-label={entry.podLabel} className="flex flex-wrap gap-[8px]">
              {podList.map((p) => (
                <PodChip key={p.id} pod={p} on={p.id === podId} onPress={() => pickPod(p)} />
              ))}
            </div>
            {pod ? (
              <p className="m-0 text-[13px] leading-[1.55] text-[color:var(--fg-muted)]" data-testid="who-pod-note">
                <PersonText text={entry.podNote(pod.name)} />
              </p>
            ) : null}
          </div>
        ) : null}
        <div role="group" aria-label={copy.whoGroup} className="grid grid-cols-3 gap-x-[10px] gap-y-[12px] md:grid-cols-5" data-testid="who-tiles">
          <Tile name={pods.you} art={ownArt} on locked sub={copy.decks(decks.length)} />
          {friends.map((f) => {
            const on = seated.includes(f.publicId);
            return (
              <Tile
                key={f.publicId}
                name={f.displayName}
                art={f.art}
                on={on}
                off={!on && full}
                sub={f.decks.length ? copy.decks(f.decks.length) : copy.noDecks}
                onToggle={() => toggleFriend(f.publicId)}
              />
            );
          })}
          {guests.map((g) => (
            <Tile key={g.key} name={g.name} art={null} on tag={entry.guestTag} sub={entry.guestTileSub} onToggle={() => dropGuest(g.key)} />
          ))}
        </div>
        {adding && !full ? (
          <form
            className="flex min-h-[56px] w-full items-center gap-[10px] rounded-[10px] px-[12px] py-[8px] [border:1.5px_dashed_var(--accent)]"
            data-testid="who-guest"
            onSubmit={(e) => {
              e.preventDefault();
              seatGuest();
            }}
          >
            <label className="flex min-w-0 flex-1 flex-col gap-[4px]">
              <span className="font-mono text-[10px] uppercase tracking-[.12em] text-[color:var(--fg-faint)]">{entry.guestField}</span>
              <input
                ref={field}
                // ph-no-capture: a guest's name is a person's name, kept off the session recording like every other.
                className="ph-no-capture h-[40px] min-w-0 rounded-[8px] border-0 bg-[color:var(--elevated)] px-[12px] font-sans text-[16px] [@media(pointer:fine)]:text-[15px] text-[color:var(--fg)] shadow-[inset_0_0_0_1px_var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-[color:var(--accent)]"
                maxLength={GUEST_NAME_MAX}
                autoComplete="off"
                value={name}
                onChange={(e) => setName(e.target.value)}
                data-testid="who-guest-name"
              />
            </label>
            <button type="submit" className={`${ACCENT_BUTTON} self-end ${!typed || full ? "opacity-50" : ""}`} aria-disabled={!typed || full || undefined} data-testid="who-guest-seat">
              {entry.guestSeat}
            </button>
          </form>
        ) : (
          <button
            type="button"
            // Six seated is the tracker's limit (STATES): the guest row stands down with the other tiles.
            aria-disabled={full || undefined}
            onClick={() => {
              if (full) return;
              setAdding(true);
              requestAnimationFrame(() => field.current?.focus());
            }}
            className="flex min-h-[56px] w-full cursor-pointer items-center gap-[12px] rounded-[10px] bg-transparent px-[12px] py-[8px] text-left aria-disabled:cursor-default aria-disabled:opacity-50 text-[13.5px] leading-[1.45] text-[color:var(--fg-body)] [border:1.5px_dashed_var(--border-dashed)]"
            data-testid="who-guest-open"
          >
            <span aria-hidden className="flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[9px] text-[16px] text-[color:var(--accent-text)] [border:1px_solid_var(--border-strong)]">
              +
            </span>
            <span>
              <b className="font-semibold text-[color:var(--fg)]">{copy.inviteTitle}</b>
              <br />
              {entry.guestPromptSub}
            </span>
          </button>
        )}
        {tooFew && !pod ? (
          <p role="status" className="m-0 text-[13px] leading-[1.55] text-[color:var(--warning)]">
            {copy.tooFew}
          </p>
        ) : null}
        {failed && pod ? (
          <p role="alert" className="m-0 text-[13px] leading-[1.55] text-[color:var(--warning)]" data-testid="who-failed">
            {failed === "occupied" ? copy.occupied : copy.failed}
          </p>
        ) : null}
      </div>}
    </SocialModal>
  );
}

/** One pod as a chip: up to three member faces, then the pod's name. Pressed, it is the pod the game plays as. */
function PodChip({ pod, on, onPress }: { pod: PlayPod; on: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPress}
      className="inline-flex min-h-[44px] max-w-full cursor-pointer items-center gap-[8px] rounded-full border-0 bg-[color:var(--elevated)] py-[6px] pl-[8px] pr-[14px] font-sans text-[13px] font-medium text-[color:var(--fg)] shadow-[inset_0_0_0_1px_var(--border)] aria-pressed:text-[color:var(--accent-text)] aria-pressed:shadow-[inset_0_0_0_1.5px_var(--accent)]"
      data-testid="who-pod"
    >
      <span aria-hidden className="flex flex-none">
        {pod.members.slice(0, 3).map((m, i) => (
          <span
            key={m.publicId}
            className={`flex h-[24px] w-[24px] items-center justify-center overflow-hidden rounded-full font-display text-[9px] font-bold text-[color:var(--fg-muted)] shadow-[0_0_0_2px_var(--elevated)] ${INITIALS} ${i > 0 ? "-ml-[8px]" : ""}`}
          >
            {m.art ? <FadingImg src={m.art} alt="" className="block h-full w-full object-cover" /> : <PersonInitials n={m.displayName} />}
          </span>
        ))}
      </span>
      <span className="min-w-0 truncate"><PersonName n={pod.name} /></span>
    </button>
  );
}

const keyOf = (s: SeatPick) => (s.kind === "you" ? "you" : s.kind === "friend" ? s.publicId : s.key);

const PICK_ROW =
  "flex min-h-[60px] w-full cursor-pointer items-center gap-[12px] rounded-[9px] border-0 bg-transparent px-[8px] py-[6px] text-left text-[color:var(--fg)] aria-pressed:bg-[color:var(--elevated)]";
const ROW_ART = "relative flex h-[46px] w-[64px] flex-none items-center justify-center overflow-hidden rounded-[7px]";
const INITIALS =
  "bg-[radial-gradient(120px_80px_at_50%_40%,color-mix(in_oklab,var(--elevated)_50%,var(--border-dashed)),var(--surface))] font-display font-bold text-[color:var(--fg-muted)]";

/** Rule 0's member tile (`MemberTile`): the art seat with its check, the name and its tag, and one sub line. */
function Tile({
  name,
  art,
  on,
  off = false,
  locked = false,
  tag,
  sub,
  onToggle,
}: {
  name: string | ThirdPartyName;
  art: string | null;
  on: boolean;
  off?: boolean;
  locked?: boolean;
  tag?: string;
  sub: string;
  onToggle?: () => void;
}) {
  return (
    <div className="min-w-0 justify-self-stretch">
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        aria-disabled={off || locked || undefined}
        onClick={off || locked ? undefined : onToggle}
        // A guest's name is a plain string, which PersonName leaves unmarked: the tile marks it for PostHog itself.
        className={`relative block w-full min-w-0 cursor-pointer border-0 bg-transparent p-0 text-left text-[color:var(--fg)] aria-disabled:cursor-default ${off ? "opacity-50" : ""} ${tag ? NO_CAPTURE : ""}`}
        data-testid={tag ? "who-guest-tile" : undefined}
      >
        <SeatArt art={art} name={name} ring={on}>
          <span
            className={`absolute right-[5px] top-[5px] flex h-[24px] w-[24px] items-center justify-center rounded-[7px] ${
              on
                ? "bg-[color:var(--accent)] text-[color:var(--bg)] [border:1.5px_solid_var(--accent)]"
                : "bg-[color-mix(in_oklab,var(--bg)_55%,transparent)] [border:1.5px_solid_color-mix(in_oklab,var(--fg)_70%,transparent)]"
            }`}
          >
            {on ? (
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7.4 5.8 10 11 4" />
              </svg>
            ) : null}
          </span>
        </SeatArt>
        <span className="mt-[6px] flex w-full min-w-0 items-baseline gap-[5px] font-sans text-[13px] font-medium">
          <span className="min-w-0 truncate"><PersonName n={name} /></span>
          {tag ? <small className="flex-none whitespace-nowrap font-mono text-[10px] font-normal text-[color:var(--fg-muted)]">{tag}</small> : null}
        </span>
        <span className="mt-[6px] block w-full truncate whitespace-nowrap font-mono text-[10px] text-[color:var(--fg-faint)]">{sub}</span>
      </button>
    </div>
  );
}

/** Rule 0's seat row: the deck's art (or the player's initials), the player, and their deck or what stands in for one. */
function SeatRow({
  who,
  face,
  guest = false,
  deck,
  empty,
  onOpen,
}: {
  who: string | ThirdPartyName;
  /** Whose initials stand in for a deck's art; null for the viewer. */
  face: string | ThirdPartyName | null;
  guest?: boolean;
  deck: SheetDeck | null;
  empty: { name: string; sub: string; accent?: boolean };
  onOpen?: () => void;
}) {
  return (
    <button
      type="button"
      aria-disabled={!onOpen || undefined}
      onClick={onOpen}
      className={`flex min-h-[64px] w-full cursor-pointer items-center gap-[12px] rounded-[10px] bg-[color:var(--surface-rail)] py-[8px] pl-[8px] pr-[6px] text-left text-[color:var(--fg)] [border:1px_solid_var(--border)] aria-disabled:cursor-default ${guest ? NO_CAPTURE : ""}`}
    >
      {deck?.artCropUri ? (
        <span aria-hidden className={`${ROW_ART} ${ART_CROP_TRIM.box}`}>
          <FadingImg src={deck.artCropUri} alt="" className="block h-full w-full object-cover" style={ART_CROP_TRIM.img} />
        </span>
      ) : (
        <span aria-hidden className={`${ROW_ART} ${INITIALS} text-[18px]`}>
          {face !== null ? <PersonInitials n={face} /> : null}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="flex items-baseline font-sans text-[12px] font-medium text-[color:var(--fg-muted)]">
          {/* One line: a long name ends in an ellipsis and the tag stays beside it. */}
          <span className="min-w-0 truncate"><PersonName n={who} /></span>
          {guest ? <small className="ml-[6px] flex-none font-mono text-[10px] font-normal">{entry.guestTag}</small> : null}
        </span>
        <b
          className={`truncate whitespace-nowrap font-sans ${
            !deck && empty.accent ? "text-[13px] font-medium text-[color:var(--accent-text)]" : deck ? "text-[14px] font-semibold" : "text-[14px] font-medium text-[color:var(--fg-body)]"
          }`}
        >
          {deck ? <PersonText text={deck.name} /> : empty.name}
        </b>
        {deck || empty.sub ? (
          <span className="truncate whitespace-nowrap font-mono text-[10.5px] text-[color:var(--fg-faint)]">{deck ? deck.commanderName : empty.sub}</span>
        ) : null}
      </span>
      <span aria-hidden className="flex w-[32px] flex-none items-center justify-center text-[color:var(--fg-faint)]">
        {onOpen ? (
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 2.5 9.5 7 5 11.5" />
          </svg>
        ) : null}
      </span>
    </button>
  );
}

function DeckArt({ art }: { art: string | null }) {
  return (
    <span aria-hidden className={`relative flex h-[42px] w-[58px] flex-none overflow-hidden rounded-[7px] ${art ? ART_CROP_TRIM.box : ""}`}>
      {art ? <FadingImg src={art} alt="" className="block h-full w-full object-cover" style={ART_CROP_TRIM.img} /> : <span className={`h-full w-full ${INITIALS}`} />}
    </span>
  );
}

function DeckText({ name, sub }: { name: string | ThirdPartyName; sub: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-[4px]">
      <b className="truncate whitespace-nowrap font-sans text-[14px] font-semibold"><PersonText text={name} /></b>
      <span className="truncate whitespace-nowrap font-mono text-[10.5px] text-[color:var(--fg-faint)]">{sub}</span>
    </span>
  );
}
