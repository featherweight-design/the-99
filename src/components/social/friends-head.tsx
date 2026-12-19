"use client";
// The head of /friends (Social R1 R2 Friends F1, F5, F6; R1 F8): your face, the title, the name friends see
// with its `Change`, and `Add a friend`. It is the ONE place a player sets their name and their commander
// (R2 decision 20). The face opens the picker, and so does `Choose your commander` while none is set; the
// write and the toast are the page's, so the head draws and reports.
//
// The name field is `NameField`, shared with Settings' Account (one name, two doors).
// At desktop the field sits in the title column under the h1; at phone it runs the page's width under the row.

import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { TargetBox, useTarget } from "../discovery/targets-provider";
import { useMergedRef } from "../ui/use-merged-ref";
import { socialCopy } from "../../lib/copy/social";
import type { ProfileCommander } from "../../lib/social/commander";
import { NameField } from "./name-field";
import { Face } from "./face";
import Link from "next/link";
import { PendingReporter } from "../shell/pending-reporter";
import type { FriendDeckPrefs } from "../../lib/social/deck-visibility-rule";
import { SteadyLabel } from "../ui/steady-label";

const p = socialCopy.page;

export const ACCENT_BUTTON =
  "inline-flex h-[44px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-[color:var(--accent)] px-[20px] font-sans text-[14px] font-semibold text-[color:var(--bg)]";

export function FriendsHead({
  name,
  commander,
  onRename,
  onOpenPicker,
  faceRef,
  picking = false,
  invitePending,
  held,
  onInvite,
  inviteRef,
  inviteCount,
  decksSeen = null,
}: {
  name: string;
  commander: ProfileCommander | null;
  /** A cleaned, changed name. The page saves it and draws it, or toasts and puts the old one back. */
  onRename: (next: string) => void;
  onOpenPicker: () => void;
  /** The face press, which is always drawn: where focus goes back to when the picker closes (its opener may be gone). */
  faceRef?: RefObject<HTMLButtonElement | null>;
  /** The picker is open: the face carries the focus ring behind it (R2 F3). */
  picking?: boolean;
  invitePending: boolean;
  /** Ten links open: the button is held, with the reason under it. */
  held: boolean;
  onInvite: () => void;
  /** The Add a friend press, where focus returns when a link it made is closed. */
  inviteRef?: RefObject<HTMLButtonElement | null>;
  /**
   * Invites on (PR 4): the count line, drawn under the press. The press then opens Add a friend's chooser and is
   * never held (R13): at ten links the hold sentence stays under it, and chooser card 1 is what is held.
   */
  inviteCount?: ReactNode;
  /**
   * The reader's own friend deck rules with `SOCIAL_FRIENDS_ENABLED` on for them: the privacy line then says what their
   * rules let a friend open, and links to Settings. Null (off): the shipped line.
   */
  decksSeen?: FriendDeckPrefs | null;
}) {
  const c = socialCopy.signature;
  const [editing, setEditing] = useState(false);
  const change = useRef<HTMLButtonElement>(null);
  const id = useId();
  // Add a friend is Friends and pods' target: Try it lands on `/friends` and haloes it.
  const friendsTarget = useTarget("friends");
  // The Friends tour's Add stop lights the press itself (walkthroughs plan, PR E).
  const addTourTarget = useTarget("tour:friends-add");
  const inviteTargetRef = useMergedRef(inviteRef, friendsTarget, addTourTarget);

  function open() {
    setEditing(true);
  }
  function done(next: string | null) {
    setEditing(false);
    if (next !== null) onRename(next);
    // The field leaves; focus goes back to the Change that opened it, a frame on (once it is drawn again), but only
    // when its leaving dropped focus to the page. A blur that moved focus somewhere (the face, which opens the picker,
    // or anything else pressed while editing) keeps it there.
    requestAnimationFrame(() => {
      const at = document.activeElement;
      if (at === null || at === document.body) change.current?.focus();
    });
  }

  const faceButton = (
    <button
      ref={faceRef}
      type="button"
      onClick={onOpenPicker}
      aria-label={commander ? c.changeAria(commander.name) : c.choose}
      data-picking={picking ? "" : undefined}
      data-face-button=""
      className={`relative row-start-1 flex h-[56px] w-[56px] flex-none cursor-pointer items-center justify-center self-center rounded-[13px] border-0 bg-transparent p-0 md:row-span-2 md:self-start md:h-[64px] md:w-[64px] md:rounded-[14px] ${picking ? "outline-2 outline-offset-[3px] outline-[color:var(--accent)] [outline-style:solid]" : ""}`}
    >
      {commander ? (
        <>
          <Face name={name} commander={commander} size={64} />
          <span aria-hidden className="absolute -bottom-[6px] -right-[6px] flex h-[24px] w-[24px] items-center justify-center rounded-full bg-[color:var(--elevated)] text-[11px] text-[color:var(--fg)] [border:1px_solid_var(--border-dashed)]">
            {"✎"}
          </span>
        </>
      ) : (
        <span aria-hidden className="flex h-[56px] w-[56px] items-center justify-center rounded-[13px] text-[20px] font-light text-[color:var(--fg-muted)] [border:1.5px_dashed_var(--border-dashed)] md:h-[64px] md:w-[64px] md:rounded-[14px] md:text-[22px]">
          +
        </span>
      )}
    </button>
  );

  const choose = (
    <button type="button" onClick={onOpenPicker} className="min-h-[44px] cursor-pointer border-0 bg-transparent px-[4px] md:min-h-[32px] font-sans text-[13.5px] font-medium text-[color:var(--accent-text)]">
      {c.choose}
    </button>
  );

  const line = p.nameLine(name);
  const pressHeld = held && inviteCount === undefined;
  // One invite action at a time: a link still being made (from the chooser or a pod) holds the press, so the chooser
  // never opens over an answer still on its way.
  const pressPending = invitePending;
  const heldLine = held ? (
    <p id={`${id}-held`} className="m-0 max-w-[340px] font-mono text-[11px] leading-[1.5] text-[color:var(--fg-muted)] md:text-right">{p.held}</p>
  ) : null;
  return (
    <header className="flex flex-col gap-[16px] md:flex-row md:items-start md:justify-between md:gap-[24px]">
      {/* `relative`: the Friends tour's first stop lights this block, the face, the name line and the lines under it. */}
      <div className="relative flex min-w-0 flex-col">
        <TargetBox id="tour:friends-head" />
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-[14px] md:gap-x-[16px]">
          {faceButton}
          <div className="col-start-2 row-start-1 flex min-w-0 flex-col">
            {/* Focusable by script: where focus lands when the pods section leaves under it (`pods-pane.tsx`). */}
            <h1 id="friends-title" tabIndex={-1} className="m-0 outline-none font-display text-[22px] font-bold leading-[1.15] text-[color:var(--fg)] md:text-[28px]">{p.title}</h1>
            {editing ? null : (
              <p className="m-0 mt-[2px] flex flex-wrap items-center gap-x-[6px] text-[13.5px] text-[color:var(--fg-muted)] md:text-[14px]">
                <span>
                  {line.before}
                  <b className="font-semibold text-[color:var(--fg)] [overflow-wrap:anywhere]">{line.name}</b>
                </span>
                <span aria-hidden>·</span>
                <button
                  ref={change}
                  type="button"
                  onClick={open}
                  className="min-h-[44px] cursor-pointer border-0 bg-transparent px-[4px] font-sans text-[13.5px] font-medium text-[color:var(--accent-text)] md:min-h-[32px]"
                >
                  {line.action}
                </button>
                {commander ? null : (
                  <span className="hidden items-center gap-x-[6px] md:inline-flex">
                    <span aria-hidden>·</span>
                    {choose}
                  </span>
                )}
              </p>
            )}
            {editing ? null : (
              <p data-decks-seen className="m-0 mt-[6px] font-mono text-[11px] leading-[1.5] text-[color:var(--fg-faint)]">
                {decksSeen ? <DecksSeenLine prefs={decksSeen} /> : p.decksSeen}
              </p>
            )}
          </div>
          {editing ? (
            <NameField
              name={name}
              onClose={done}
              className="col-span-2 row-start-2 mt-[10px] w-full md:col-span-1 md:col-start-2 md:mt-[8px] md:w-[420px] md:max-w-full"
            />
          ) : null}
        </div>
        {commander || editing ? null : <div className="mt-[4px] md:hidden">{choose}</div>}
      </div>

      {/* `data-about-invite`: Add a friend with the lines under it, as one box, the halo of About's `invites` entry. */}
      <div
        data-about-invite=""
        className={`flex flex-col items-stretch md:items-end ${inviteCount !== undefined && heldLine ? "gap-[6px]" : "gap-[8px]"}`}
      >
        <button
          // Pending K1/K2: the busy edge (the global aria-busy strip) beside the waiting word, at a held width.
          aria-busy={pressPending || undefined}
          type="button"
          onClick={() => {
            if (!pressPending && !pressHeld) onInvite();
          }}
          ref={inviteTargetRef}
          aria-disabled={pressPending || pressHeld || undefined}
          aria-describedby={pressHeld ? `${id}-held` : undefined}
          className={`${ACCENT_BUTTON} min-w-[132px] md:h-[44px] ${pressHeld ? "!bg-[color:var(--elevated)] !text-[color:var(--fg-locked)]" : ""} max-md:h-[48px] max-md:text-[15px]`}
        >
          <SteadyLabel hold={[p.invitePending, p.invite]}>{pressPending ? p.invitePending : p.invite}</SteadyLabel>
        </button>
        {inviteCount === undefined ? heldLine : (
          <div className="flex flex-col gap-[8px] md:items-end">
            {heldLine}
            {inviteCount}
          </div>
        )}
      </div>
    </header>
  );
}

/** The privacy line under friend decks (friend decks handoff, `Privacy.dc.html`): one of three, by the reader's own rules. */
function DecksSeenLine({ prefs }: { prefs: FriendDeckPrefs }) {
  const w = p.decksSeenBy;
  const said = !prefs.seeDecks ? w.none : prefs.seeUnfinished ? w.all : w.finished;
  return (
    <>
      {said} {w.change}{" "}
      {/* The board's bare `<u>` in the line's own faint ink (Privacy.dc.html), not the name line's accent `Change`. */}
      <Link href="/settings" className="underline">
        <PendingReporter href="/settings" />
        {w.settings}
      </Link>
      .
    </>
  );
}
