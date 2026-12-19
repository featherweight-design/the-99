"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clearSwitchOverride, setSwitchOverride } from "../../app/admin/flags/actions";
import type { ConfirmPreview, WriteResult } from "../../lib/admin/flag-writes";
import { NOTE_MAX, type Op, type Scope, type WriteInput } from "../../lib/admin/flag-writes-rule";
import { adminCopy } from "../../lib/copy/admin";
import { KILLED, type OverrideValue, type RowValue } from "../../lib/flags/resolve";
import { ALL_FEATURES } from "../../lib/flags/registry";
import { KillConfirm } from "./kill-confirm";
import { ModelConfirm, type ConfirmContext } from "./model-confirm";
import { held, waiting } from "../ui/pending-mark";
import { onSegmentKeys } from "../ui/segment-keys";
import { SteadyLabel } from "../ui/steady-label";

// The switch page's writes (admin STATES F3, F5, F9 to F12; design table, Switch page): the App-wide
// segment, On and Off on each override row, and Clear. Each control runs its own write: the option
// pressed waits while it is in flight and the others are held, with no spinner (F10); a failure
// says so under the control with Try again (F11); a rise in model access opens the confirm (F3). A
// saved write refreshes the page, which reads the tables fresh, and the option stays pressed until
// that refresh has drawn: released any earlier, the control showed the value the page was drawn with
// for a beat, so On flipped back to Off and then to On again.

const copy = adminCopy.flag;

/** `expected`: the App-wide control's own, the app row's value as the page drew it (`flag-writes.ts`, the stale view). */
export type Target = { switchName: string; scope: Scope; groupId?: string; targetUserId?: string; expected?: RowValue | null };

type Pending = { op: Op; value: RowValue | null; note: string | null };

/** One control's write: its pending option, its failure, and its confirm. */
/** `onStale`: a write refused because the page drew a value the row no longer holds; the page refreshes to what is saved. */
export function useOverrideWrite(target: Target, context: Omit<ConfirmContext, "op">, onSaved?: (p: Pending) => void, onStale?: () => void) {
  const router = useRouter();
  const [inFlight, setInFlight] = useState<Pending | null>(null);
  // The saved write, held while the refresh that redraws the page with it is still pending.
  const [settling, setSettling] = useState<Pending | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const [failed, setFailed] = useState<{ again: Pending; refused: boolean; clerkDown?: boolean; stale?: boolean } | null>(null);
  const [confirm, setConfirm] = useState<{ preview: ConfirmPreview; pending: Pending } | null>(null);
  const confirmAfter = useRef<(() => void) | null>(null);

  /** `afterSave` runs once the write saves, before the refresh redraws the page. */
  async function run(p: Pending, confirmed?: number, afterSave?: () => void) {
    setFailed(null);
    setInFlight(p);
    const input: WriteInput = { ...target, ...(p.op === "set" ? { value: p.value } : {}), ...(p.note ? { note: p.note } : {}), ...(confirmed !== undefined ? { confirmed } : {}) };
    let result: WriteResult;
    try {
      result = p.op === "set" ? await setSwitchOverride(input) : await clearSwitchOverride(input);
    } catch (e) {
      captureClientError("admin.override", e);
      result = { ok: false, error: "failed" };
    }
    setInFlight(null);
    if (result.ok) {
      setConfirm(null);
      confirmAfter.current = null;
      afterSave?.();
      setSettling(p);
      // The caller's own updates (a pending row handing back to its picker) ride in the same transition,
      // so they commit with the redrawn page rather than ahead of it.
      startRefresh(() => {
        onSaved?.(p);
        router.refresh();
      });
    } else if (result.error === "confirm") {
      // A confirmed write saves later, from the dialog: keep what it should do then (and nothing
      // else's: a dialog for a set must never run a cancelled clear's callback).
      confirmAfter.current = afterSave ?? null;
      setConfirm({ preview: result.preview, pending: p });
    } else if (result.error === "stale") {
      // The row moved since the page drew it (or a write whose reply was lost landed, and Try again finds it): resending
      // the same `expected` can only be refused again, so the confirm closes and the page redraws with what is saved.
      setConfirm(null);
      confirmAfter.current = null;
      setSettling(null);
      setFailed({ again: p, refused: true, stale: true });
      onStale?.();
      startRefresh(() => router.refresh());
    } else {
      setConfirm(null);
      setFailed({ again: p, refused: result.error !== "failed", clerkDown: result.error === "accounts" });
    }
  }

  const dialog = confirm && (
    <ModelConfirm
      preview={confirm.preview}
      context={{ ...context, op: confirm.pending.op }}
      pending={inFlight !== null}
      onCancel={() => {
        confirmAfter.current = null;
        setConfirm(null);
      }}
      onConfirm={(note) => run({ ...confirm.pending, note: note.trim() || confirm.pending.note }, confirm.preview.count, confirmAfter.current ?? undefined)}
    />
  );
  const failure = failed && (
    <p role="alert" className="m-0 flex flex-wrap items-baseline gap-x-[10px] text-[12.5px] leading-[1.5] text-[color:var(--warning)]">
      <span>{failed.stale ? copy.staleRefusal : failed.clerkDown ? copy.clerkDownRefusal : failed.refused ? copy.refusal : copy.saveFailed}</span>
      {!failed.refused && (
        <button type="button" onClick={() => run(failed.again)} className="border-0 bg-transparent p-0 text-[12.5px] text-[color:var(--accent-text)]">
          {copy.tryAgain}
        </button>
      )}
    </p>
  );
  /** The write the open confirm is asking about (F3 rings its option). */
  const confirming = confirm?.pending ?? null;
  /** Drops a failure: a cancelled kill confirm's, so its line and Try again never sit under the segment. */
  const dismiss = () => setFailed(null);
  return { run, inFlight: inFlight ?? (refreshing ? settling : null), confirming, dialog, failure, dismiss };
}

/**
 * A segmented control (design table: seg), a `radiogroup`. While a write is in flight its option
 * waits and every other option is held (F10). One tab stop, and the app's segment keys (arrows,
 * Home, End) move the FOCUS over the options that are not unavailable or held; Enter or Space picks. Unlike the app's
 * segmented switch the choice does not follow focus here, because a pick saves an override at once and an
 * arrow must not write one. Its markup stays its own (segmented-switch plan, PR 2).
 */
export function Seg<K extends string>({
  label,
  options,
  selected,
  pressed,
  disabled,
  fill,
  locked = [],
  ringed = null,
  holding = false,
  onPick,
}: {
  label: string;
  /** `tone: "danger"`: App-wide's Killed, in `--danger` text, filling `--danger` once chosen (small items 9, item 4). */
  options: readonly { key: K; text: string; tone?: "danger" }[];
  selected: K | null;
  pressed: K | null;
  disabled: boolean;
  /** Options disabled on their own: under a kill, App-wide's On and Off, while Not set clears (F5). */
  locked?: readonly K[];
  /** The option an open confirm is asking about, ringed in dashed accent (F3). */
  ringed?: K | null;
  /** Full width, options equal (the phone's App-wide segment). */
  fill?: boolean;
  /** Every option held while a write that presses none of them is out (a Clear). */
  holding?: boolean;
  onPick: (key: K) => void;
}) {
  const shown = pressed ?? selected;
  const base = useId();
  const idOf = (k: K) => `${base}-${k}`;
  const keys = options.map((o) => o.key);
  // Unavailable options keep native `disabled`; a write in flight only holds the others (aria-disabled, rest look).
  const isUnavailable = (k: K) => disabled || locked.includes(k);
  const isHeld = (k: K) => holding || (pressed !== null && k !== shown);
  const isOff = (k: K) => isUnavailable(k) || isHeld(k);
  // The option the keys last moved focus to: the tab stop follows it, so Tab and Shift+Tab leave the group from
  // where the reader is, while the saved choice stays put until Enter or Space.
  const [focused, setFocused] = useState<K | null>(null);
  // The tab stop: the focused option, else the shown one, while it can take focus; else the first that can.
  const stop = [focused, shown].find((k): k is K => k !== null && keys.includes(k) && !isOff(k)) ?? keys.find((k) => !isOff(k)) ?? null;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => onSegmentKeys(e, keys, idOf, () => {}, isOff)}
      className={`gap-[3px] rounded-[9px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] p-[3px] ${fill ? "flex md:inline-flex md:self-start" : "inline-flex flex-none self-start md:self-center"}`}
    >
      {options.map((o) => {
        const on = o.key === shown;
        const off = isUnavailable(o.key);
        const heldOpt = isHeld(o.key);
        const ringed_ = o.key === ringed;
        const danger = o.tone === "danger";
        const frame = on
          ? danger
            ? "border-[color:var(--danger)] bg-[color:var(--danger)] font-semibold"
            : "border-[color:var(--border-dashed)] bg-[color:var(--elevated)] font-medium"
          : ringed_
            ? `border-dashed bg-transparent ${danger ? "border-[color:var(--danger)]" : "border-[color:var(--accent)]"}`
            : "border-[color:transparent] bg-transparent";
        const ink = off
          ? "text-[color:var(--fg-disabled)]"
          : danger
            ? on
              ? "text-[#fff]"
              : "text-[color:var(--danger)]"
            : on || ringed_
              ? "text-[color:var(--fg)]"
              : "text-[color:var(--fg-muted)]";
        return (
          <button
            key={o.key}
            type="button"
            id={idOf(o.key)}
            tabIndex={o.key === stop ? 0 : -1}
            onFocus={() => setFocused(o.key)}
            role="radio"
            aria-checked={on}
            disabled={off && pressed !== o.key}
            {...(pressed === o.key ? waiting(true) : held(heldOpt))}
            onClick={() => !on && !heldOpt && onPick(o.key)}
            className={`inline-flex items-center justify-center rounded-[6px] border border-solid text-[13px] ${fill ? "h-[40px] flex-1 px-[14px] md:h-[32px] md:flex-none" : "h-[36px] px-[12px] md:h-[28px]"} ${frame} ${ink}`}
          >
            {o.text}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A cleared row leaves the page, and the button that cleared it with it, so focus goes to its
 * section's Add button rather than falling to the document.
 */
function focusAdd(scope: Scope) {
  document.querySelector<HTMLButtonElement>(`[data-add-override="${scope}"]`)?.focus();
}

// Killed is drawn last, in the kill ink (small items 9, item 4): app-wide only, so the row controls keep On and Off.
const APP_OPTIONS = [
  { key: "notSet", text: copy.appOpts.notSet },
  { key: "on", text: copy.appOpts.on },
  { key: "off", text: copy.appOpts.off },
  { key: KILLED, text: copy.appOpts.killed, tone: "danger" },
] as const;
type AppKey = (typeof APP_OPTIONS)[number]["key"];

/**
 * The App-wide segment (F9; small items 9, item 4). `Not set` clears. Killed opens the kill confirm every time; On, Off
 * or Not set lifts a kill at once, with no frame (a model flag that rises still opens the model confirm). Every write
 * carries the value the page drew (`expected`), so one made over a kill it never saw is refused. Under the env stop
 * (`stopped`) no value lifts it: On, Off and Killed hold, and Not set still clears a row that is there (F5).
 */
export function AppWideControl({ name, label, value, stopped, who }: { name: string; label: string; value: RowValue | null; stopped: boolean; who: string }) {
  const [killing, setKilling] = useState(false);
  // The kill confirm closes once its write has saved and the page has drawn it, Try again's included.
  const w = useOverrideWrite(
    { switchName: name, scope: "app", expected: value },
    { switchLabel: label, scope: "app", groupName: null },
    (p) => {
      if (p.value === KILLED) setKilling(false);
    },
    // A stale kill closes its confirm: its line then sits under the segment, over the redrawn page.
    () => setKilling(false),
  );
  const keyOf = (p: { op: string; value: RowValue | null } | null): AppKey | null => (p ? (p.op === "clear" ? "notSet" : p.value!) : null);
  const pressed = keyOf(w.inFlight);
  return (
    <div className="flex flex-col gap-[8px]">
      <Seg
        label={copy.appHead}
        options={APP_OPTIONS}
        selected={value ?? "notSet"}
        pressed={pressed}
        // Under the env stop a set must not be made, but a row already there can still be cleared.
        disabled={stopped && value === null}
        locked={stopped ? ["on", "off", KILLED] : []}
        ringed={killing ? KILLED : keyOf(w.confirming)}
        fill
        // Opening the kill confirm drops an earlier failure, so its line and Try again (the old write) never sit in the dialog.
        onPick={(k) => {
          if (k !== KILLED) return w.run(k === "notSet" ? { op: "clear", value: null, note: null } : { op: "set", value: k, note: null });
          w.dismiss();
          setKilling(true);
        }}
      />
      {/* A failed kill stays in its confirm (K6); every other failure sits under the segment. */}
      {!killing && w.failure}
      {w.dialog}
      {killing && (
        <KillConfirm
          label={label}
          who={who}
          pending={w.inFlight !== null}
          failure={w.failure}
          onCancel={() => {
            w.dismiss();
            setKilling(false);
          }}
          onConfirm={(note) => w.run({ op: "set", value: KILLED, note: note.trim() || null })}
        />
      )}
    </div>
  );
}

const ALL_OPTIONS = [
  { key: "notSet", text: copy.appOpts.notSet },
  { key: "on", text: copy.appOpts.on },
] as const;
type AllKey = (typeof ALL_OPTIONS)[number]["key"];

/**
 * An account's All features (`ALL_FEATURES`): the App-wide segment's own anatomy at account scope, with
 * no Off, since an Off row would mean nothing the absence does not. On sets the row, `Not set` clears it;
 * the write, its confirm on a rise in model access and its `admin_events` row are the override write's.
 */
export function AllFeaturesControl({ userId, label, value }: { userId: string; label: string; value: boolean }) {
  const w = useOverrideWrite({ switchName: ALL_FEATURES, scope: "user", targetUserId: userId }, { switchLabel: label, scope: "user", groupName: null });
  const keyOf = (p: { op: string } | null): AllKey | null => (p ? (p.op === "clear" ? "notSet" : "on") : null);
  return (
    <div className="flex flex-col gap-[8px]">
      <Seg
        label={label}
        options={ALL_OPTIONS}
        selected={value ? "on" : "notSet"}
        pressed={keyOf(w.inFlight)}
        disabled={false}
        ringed={keyOf(w.confirming)}
        onPick={(k) => w.run(k === "notSet" ? { op: "clear", value: null, note: null } : { op: "set", value: "on", note: null })}
      />
      {w.failure}
      {w.dialog}
    </div>
  );
}

/**
 * On and Off on an override row, with Clear (F9, F10, F11). Under a kill the segment is disabled and
 * Clear stays live (F5).
 */
export function RowControls({
  target,
  title,
  value,
  note,
  killed,
  context,
  onCleared,
  initialNote,
  onSaved,
}: {
  target: Target;
  title: string;
  /** Null for a pending row not yet written (F7, F8). */
  value: OverrideValue | null;
  note?: React.ReactNode;
  killed: boolean;
  context: Omit<ConfirmContext, "op">;
  /** A pending row's Cancel, in place of Clear. */
  onCleared?: () => void;
  initialNote?: string;
  /** Called once a write saves: a pending row hands back to its picker (F7, F8). */
  onSaved?: (value: OverrideValue | null) => void;
}) {
  // A row's value is never `killed` (`flag_overrides_killed_scope_check`).
  const w = useOverrideWrite(target, context, (p) => onSaved?.(p.value as OverrideValue | null));
  const [draft, setDraft] = useState(initialNote ?? "");
  const pending = value === null;
  const pressed = w.inFlight?.op === "set" ? (w.inFlight.value as OverrideValue) : null;
  const pick = (v: OverrideValue) => {
    w.run({ op: "set", value: v, note: pending ? draft.trim() || null : null });
  };
  return (
    <>
      <Seg
        label={copy.rowLabel(title)}
        options={[
          { key: "on", text: copy.appOpts.on },
          { key: "off", text: copy.appOpts.off },
        ]}
        selected={value}
        pressed={pressed}
        ringed={w.confirming?.op === "set" ? (w.confirming.value as OverrideValue) : null}
        disabled={killed}
        holding={w.inFlight?.op === "clear"}
        onPick={pick}
      />
      <div className="flex min-w-0 flex-col gap-[4px] md:flex-[1.3]">
        {pending ? (
          <>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={NOTE_MAX}
              autoComplete="off"
              aria-label={copy.noteField}
              placeholder={copy.noteField}
              className="h-[44px] w-full rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] px-[12px] text-[16px] text-[color:var(--fg)] md:h-[32px] [@media(pointer:fine)]:md:text-[13px]"
            />
            <span className="text-[12px] text-[color:var(--fg-faint)]">{copy.pendingHint}</span>
          </>
        ) : (
          note
        )}
        {w.failure}
      </div>
      <button
        type="button"
        {...(w.inFlight?.op === "clear" ? waiting(true) : held(w.inFlight !== null))}
        onClick={() => (w.inFlight !== null ? undefined : pending ? onCleared?.() : w.run({ op: "clear", value: null, note: null }, undefined, () => focusAdd(target.scope)))}
        className="absolute right-[14px] top-[12px] min-h-[24px] border-0 bg-transparent p-0 text-[13px] text-[color:var(--accent-text)] md:static md:flex-none"
      >
        <SteadyLabel hold={[copy.cancelAdd, copy.clear]}>{pending ? copy.cancelAdd : copy.clear}</SteadyLabel>
      </button>
      {w.dialog}
    </>
  );
}
