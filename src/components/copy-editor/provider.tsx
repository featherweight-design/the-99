"use client";
// The copy editor's door and its mode switch. Mounted by the shell for an admin on staging only (`copyEditorOpen`);
// everyone else gets none of it, not even this file. The overlay itself (rows, outlines, bar) is a lazy chunk loaded
// the first time the mode turns on.
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { copyEditorCopy } from "../../lib/copy/copy-editor";
import { focusDoor } from "./chrome";
import { chromeEvents, doorEvents, installPageGuard } from "./page-guard";
import { OVERLAY_ATTR } from "./scan";
import { inertExemptProps } from "../../lib/a11y/inert-page";
import { useEditSession } from "./use-edit-session";
import { WaitingNotice } from "./waiting-notice";

const Overlay = dynamic(() => import("./overlay"), { ssr: false });

type Mode = { on: boolean; start: () => void; stop: () => void; waiting: number };
const ModeContext = createContext<Mode | null>(null);

/** The mode, or null where the shell did not mount the editor (a player, production). */
export const useCopyEditor = () => useContext(ModeContext);

const Pencil = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20z" />
    <path d="M13.5 7.5l3 3" />
  </svg>
);

const StagingDot = () => <span aria-hidden className="inline-block h-2 w-2 flex-none rounded-full bg-[color:var(--warning)]" />;

/**
 * True while a modal is up that may cover the phone's header (the landing demo's dialog, a tour's scrim): the pencil
 * there cannot be pressed, so the pill shows at every width.
 */
function useModalUp() {
  return useSyncExternalStore(subscribeModals, () => document.querySelector('[aria-modal="true"]') !== null, () => false);
}

function subscribeModals(notify: () => void) {
  const watch = new MutationObserver(notify);
  watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-modal"] });
  return () => watch.disconnect();
}

const subscribeNever = () => () => {};

export function CopyEditorProvider({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const session = useEditSession();
  const modalUp = useModalUp();
  useEffect(() => installPageGuard(), []);
  // The door, bar and tray live in one root under <body>, marked live: a modal holds every other sibling of its host inert, and the
  // tree the shell draws is one of them. Above every layer a reader can press (the release takeover, z-90, is the highest).
  const chromeHost = useSyncExternalStore(subscribeNever, () => document.body, () => null);
  const { edits, sub, submit, setTrayOpen } = session;
  const waiting = edits.length;
  const start = useCallback(() => {
    setLoaded(true);
    setNoticeOpen(false);
    setOn(true);
  }, []);
  // Done leaves a notice when edits are still unsent, unless a send is already under way (its tray says so).
  const unsent = waiting > 0 && sub.phase !== "submitting";
  const stop = useCallback(() => {
    setOn(false);
    setNoticeOpen(unsent);
    // Done gives the focus back to the door; the notice takes none.
    focusDoor();
  }, [unsent]);
  // The notice belongs to the page Done was pressed on.
  const pathname = usePathname();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- closing on navigation is the point
    setNoticeOpen(false);
  }, [pathname]);
  const mode = useMemo(() => ({ on, start, stop, waiting }), [on, start, stop, waiting]);
  return (
    <ModeContext.Provider value={mode}>
      {children}
      {chromeHost && createPortal(<div {...inertExemptProps} {...chromeEvents}>
      {/* Desktop door: a pill, bottom right. On, the bar takes its place. On a phone it draws only over a sheet (the header's
          pencil is behind it), as a tab on the right edge: at the foot it covered the sheet's own Save or Start press. */}
      {!on && (
        <button
          type="button"
          {...{ [OVERLAY_ATTR]: "", "data-copy-door": "" }}
          {...inertExemptProps}
          {...doorEvents}
          onClick={start}
          className={`fixed bottom-6 right-6 z-[101] ${modalUp ? "flex" : "hidden"} h-10 items-center gap-2 rounded-full border border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] px-4 text-[13px] text-[color:var(--fg)] shadow-[var(--modal-shadow)] md:flex max-md:bottom-auto max-md:right-0 max-md:top-[45%] max-md:gap-[6px] max-md:rounded-r-none max-md:border-r-0 max-md:px-[12px]`}
        >
          <Pencil size={16} />
          <span className="max-md:sr-only">{copyEditorCopy.door}</span>
          <StagingDot />
          {waiting > 0 && (
            <span className="flex h-6 items-center rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-[10px] text-[12px] font-medium text-[color:var(--accent-text)]">
              {copyEditorCopy.doorWaiting(waiting)}
            </span>
          )}
        </button>
      )}
      {loaded && <Overlay on={on} stop={stop} session={session} modalUp={modalUp} />}
      {noticeOpen && !on && waiting > 0 && (
        <WaitingNotice
          count={waiting}
          onClose={() => setNoticeOpen(false)}
          onReview={() => {
            setNoticeOpen(false);
            setTrayOpen(true);
          }}
          onSend={() => {
            setNoticeOpen(false);
            setTrayOpen(true);
            submit();
          }}
        />
      )}
      </div>, chromeHost)}
    </ModeContext.Provider>
  );
}

/** The phone's door: a pencil in the mobile header, left of search. Nothing without the provider. */
export function CopyEditorDoor() {
  const mode = useCopyEditor();
  if (!mode) return null;
  return (
    <button
      type="button"
      aria-label={copyEditorCopy.doorLabel(mode.waiting)}
      aria-pressed={mode.on}
      data-copy-door=""
      {...doorEvents}
      onClick={() => (mode.on ? mode.stop() : mode.start())}
      className={`relative mr-[2px] flex h-10 w-10 flex-none items-center justify-center rounded-[12px] ${
        mode.on ? "bg-[color:var(--elevated)] text-[color:var(--fg)]" : "text-[color:var(--fg-muted)]"
      }`}
    >
      <Pencil size={20} />
      {mode.waiting > 0 && (
        <span aria-hidden className="absolute -right-[4px] -top-[4px] flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[color:var(--accent)] px-1 text-[11px] font-semibold text-[color:var(--bg)] ring-2 ring-[color:var(--bg)]">
          {mode.waiting}
        </span>
      )}
      <span className={`absolute right-[7px] ${mode.waiting > 0 ? "bottom-[7px] rounded-full ring-2 ring-[color:var(--bg)]" : "top-[7px]"}`}>
        <StagingDot />
      </span>
    </button>
  );
}
