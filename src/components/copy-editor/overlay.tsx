"use client";
// The copy editor's overlay: the rows load once, the page is scanned for known text, each hit is outlined, and the
// mode's bar says what is going on. While the mode is on a click targets text instead of following links or pressing
// buttons; Done gives the page back. The editor opens from a targeted line; the tray holds the edits and submits them.
import { captureClientError } from "../../lib/sentry/capture-client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { copyEditorCopy } from "../../lib/copy/copy-editor";
import { keyLabel } from "../../lib/copy-editor/key-label";
import { indexRows, type RowIndex } from "../../lib/copy-editor/match";
import type { EditorRow } from "../../lib/copy-editor/rows";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { AllLines } from "./all-lines";
import { headerBottom } from "./chrome";
import { Editor } from "./editor";
import { Tray } from "./tray";
import type { EditSession } from "./use-edit-session";
import type { Edit } from "../../lib/copy-editor/edits";
import { holdPage, inChrome } from "./page-guard";
import { mostlyOnTop, entryAt, onTop, OVERLAY_ATTR, place, scanPage, type Entry, type Placed } from "./scan";
import { inertExemptProps } from "../../lib/a11y/inert-page";

type Load = { state: "loading" } | { state: "ready"; index: RowIndex; rows: EditorRow[] } | { state: "error"; notBuilt: boolean };

/** The rows are the same for every page of a session; a reload fetches them again. */
let loaded: { index: RowIndex; rows: EditorRow[] } | null = null;

async function loadRows(): Promise<Load> {
  if (loaded) return { state: "ready", ...loaded };
  try {
    const res = await fetch("/api/copy-edit/rows", { cache: "no-store" });
    if (!res.ok) return { state: "error", notBuilt: res.status === 503 };
    const body = (await res.json()) as { rows?: EditorRow[] };
    if (!Array.isArray(body.rows)) return { state: "error", notBuilt: false };
    loaded = { index: indexRows(body.rows), rows: body.rows };
    return { state: "ready", ...loaded };
  } catch (e) {
    captureClientError("copy-editor.rows", e);
    return { state: "error", notBuilt: false };
  }
}

/** The line under a point that the page shows there, not one an open menu covers. */
const lineAt = (placed: Placed[], x: number, y: number) => entryAt(placed.filter((p) => onTop(p.entry, x, y)), x, y);
/** Attributes that open or close a menu, a fold or a hold on the page without adding a node. */
const WATCHED = ["class", "hidden", "inert", "open", "aria-expanded", "aria-hidden", "aria-modal", "data-state", "placeholder"];
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Overlay({ on, stop, session, modalUp }: { on: boolean; stop: () => void; session: EditSession; modalUp: boolean }) {
  const { edits, replaceEdits, saveEdits: saveToSession, sub, submit, dismiss, trayOpen, setTrayOpen } = session;
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [targetId, setTargetId] = useState<number | null>(null);
  const [touch, setTouch] = useState(() => window.matchMedia?.("(hover: none)").matches ?? false);
  const [barTop, setBarTop] = useState(0);
  // The bar covers a strip of a full-height sheet that no scroll can uncover (its title, its foot), so it can change edge there.
  const [barMoved, setBarMoved] = useState(false);
  const moved = barMoved && modalUp;
  // The line as it was pressed: a later scan of the page must not move or close the editor open on it.
  const [opened, setOpened] = useState<(Placed & { text: string }) | null>(null);
  // An edit reopened from the tray: its line may be on another page, so the editor opens without a target box.
  const [editRow, setEditRow] = useState<EditorRow | null>(null);
  const [listOpen, setListOpen] = useState(false);
  if (!on && listOpen) setListOpen(false);
  const closeList = useCallback(() => setListOpen(false), []);
  // The tray or the list is up, and takes its own Escape.
  const panelRef = useRef(false);
  useEffect(() => {
    panelRef.current = trayOpen || listOpen;
  }, [trayOpen, listOpen]);
  const editorUp = opened !== null || editRow !== null;
  const editingRef = useRef(false);
  useEffect(() => {
    editingRef.current = editorUp;
  }, [editorUp]);
  const saveEdits = useCallback(
    (upsert: Edit[], drop: string[]) => {
      saveToSession(upsert, drop);
      setOpened(null);
      setEditRow(null);
    },
    [saveToSession],
  );
  const entries = useRef<Entry[]>([]);
  const placedRef = useRef<Placed[]>([]);
  const frame = useRef(0);
  const targetRef = useRef<number | null>(null);
  useEffect(() => {
    targetRef.current = targetId;
  }, [targetId]);
  const index = load.state === "ready" ? load.index : null;
  const rows = load.state === "ready" ? load.rows : null;

  // The tray can be open with the mode off (from the Done notice), and it needs the rows to name each edit's line.
  const wantRows = on || trayOpen;
  useEffect(() => {
    if (!wantRows) return;
    let live = true;
    void loadRows().then((next) => live && setLoad(next));
    return () => {
      live = false;
    };
  }, [wantRows, attempt]);

  const measure = useCallback(() => {
    frame.current = 0;
    const next: Placed[] = [];
    for (const entry of entries.current) {
      const p = place(entry);
      if (p && p.box.y < window.innerHeight && p.box.y + p.box.h > 0 && p.box.x < window.innerWidth && p.box.x + p.box.w > 0 && mostlyOnTop(p)) next.push(p);
    }
    placedRef.current = next;
    setPlaced(next);
    setBarTop(headerBottom());
  }, []);
  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(measure);
  }, [measure]);

  // Scan when the rows arrive and again when the page changes under us (a navigation, a sheet, a list that filled in).
  useEffect(() => {
    if (!on || !index) return;
    let timer = 0;
    const rescan = () => {
      entries.current = scanPage(index);
      measure();
    };
    rescan();
    const watch = new MutationObserver((records) => {
      if (timer || records.every((r) => inChrome(r.target))) return;
      // Not pushed back by the next change: a page that never stops changing (a running timer) is still scanned.
      timer = window.setTimeout(() => {
        timer = 0;
        rescan();
      }, 200);
    });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: WATCHED });
    // A sheet or menu that slides in has moved since the scan that found it.
    window.addEventListener("animationend", schedule, true);
    window.addEventListener("transitionend", schedule, true);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    return () => {
      watch.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener("animationend", schedule, true);
      window.removeEventListener("transitionend", schedule, true);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      entries.current = [];
      placedRef.current = [];
      setPlaced([]);
      setTargetId(null);
      setOpened(null);
    };
  }, [on, index, measure, schedule]);

  // The mode's grip on the page: a click targets text, a mouse hover targets it, the keyboard walks the lines.
  useEffect(() => {
    if (!on) return;
    const press = (x: number, y: number, isTouch: boolean) => {
      setTouch(isTouch);
      if (editingRef.current) return;
      const hit = lineAt(placedRef.current, x, y);
      // Desktop: the line is already targeted by hover, so a click opens it. Phone: the first tap targets, the second opens.
      if (hit && hit.entry.id === targetRef.current) {
        setOpened({ ...hit, text: hit.entry.visible ?? hit.entry.range.toString() });
        return;
      }
      setTargetId(hit ? hit.entry.id : null);
    };
    const key = (e: KeyboardEvent): boolean => {
      // The line editor, the tray and the list take their own Escape, each on its own capture listener.
      if (editingRef.current || panelRef.current) return false;
      if (e.key === "Escape") {
        // The first Esc lets go of the targeted line; the next one ends the mode. Neither reaches the sheet or menu underneath.
        if (targetRef.current === null) stop();
        else setTargetId(null);
        return true;
      }
      if (!e.altKey || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return false;
      const list = [...placedRef.current].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
      if (list.length === 0) return true;
      setTouch(false);
      setTargetId((cur) => {
        const at = list.findIndex((p) => p.entry.id === cur);
        const next = list[(at + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length];
        return next.entry.id;
      });
      return true;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || editingRef.current) return;
      setTouch(false);
      if (inChrome(e.target)) return;
      const hit = lineAt(placedRef.current, e.clientX, e.clientY);
      setTargetId(hit ? hit.entry.id : null);
    };
    const release = holdPage({ press, key });
    document.addEventListener("pointermove", onMove, true);
    return () => {
      release();
      document.removeEventListener("pointermove", onMove, true);
    };
  }, [on, stop]);

  const target = useMemo(() => placed.find((p) => p.entry.id === targetId) ?? null, [placed, targetId]);
  const editedKeys = useMemo(() => new Set(edits.map((e) => e.key)), [edits]);

  const hint = touch ? copyEditorCopy.bar.hintPhone : copyEditorCopy.bar.hintDesktop;
  const status =
    load.state === "loading" ? copyEditorCopy.bar.loading : load.state === "error" ? (load.notBuilt ? copyEditorCopy.bar.notBuilt : copyEditorCopy.bar.loadFailed) : hint;

  return (
    <div {...{ [OVERLAY_ATTR]: "" }} {...inertExemptProps}>
      {on && (
        <>
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[100]">
        {placed.map((p) => {
          const hit = target?.entry.id === p.entry.id;
          const ro = p.entry.readOnly !== "";
          const edited = !ro && p.entry.matches.some((m) => editedKeys.has(m.row.key));
          const ring = edited ? "1px solid var(--accent)" : hit ? "2px solid var(--accent)" : ro ? "1px dotted var(--fg-faint)" : "1px dashed color-mix(in srgb, var(--accent) 60%, transparent)";
          return (
            <div
              key={p.entry.id}
              data-copy-outline={ro ? "read-only" : "editable"}
              data-copy-target={hit ? "" : undefined}
              style={{
                position: "absolute",
                left: p.box.x,
                top: p.box.y,
                width: p.box.w,
                height: p.box.h,
                borderRadius: 3,
                outline: p.clipped ? undefined : ring,
                outlineOffset: p.clipped ? undefined : hit ? 3 : 2,
                boxShadow: p.clipped ? `inset 0 0 0 ${hit ? 2 : 1}px ${hit ? "var(--accent)" : ro ? "var(--fg-faint)" : "color-mix(in srgb, var(--accent) 60%, transparent)"}` : undefined,
                background: edited ? "color-mix(in srgb, var(--accent) 12%, transparent)" : hit && !ro ? "color-mix(in srgb, var(--accent) 14%, transparent)" : undefined,
              }}
            />
          );
        })}
        {target && <Tag placed={target} touch={touch} />}
      </div>
      <div
        role="region"
        aria-label={copyEditorCopy.bar.region}
        aria-keyshortcuts={copyEditorCopy.bar.shortcuts}
        style={{ "--bar-top": `${barTop}px` } as CSSProperties}
        className={`fixed inset-x-0 z-[101] flex h-[46px] items-center gap-2 border border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] px-4 text-[13px] text-[color:var(--fg)] md:inset-x-auto md:right-6 md:h-10 md:gap-3 md:rounded-full md:shadow-[var(--modal-shadow)] ${
          moved ? "bottom-0 md:bottom-auto md:top-6" : "top-[var(--bar-top)] md:bottom-6 md:top-auto"
        }`}
      >
        <span aria-hidden className="inline-block h-2 w-2 flex-none rounded-full bg-[color:var(--warning)]" />
        <span className="font-medium">{copyEditorCopy.bar.title}</span>
        {/* A phone has no room for these words beside ⇅ and the count; the amber dot still says staging. */}
        <span className={`font-[family-name:var(--font-mono)] text-[11px] text-[color:var(--fg-muted)] ${modalUp ? "max-md:hidden" : ""}`}>{copyEditorCopy.bar.env}</span>
        {load.state === "ready" && (edits.length > 0 || sub.phase === "sent") ? (
          <button type="button" aria-haspopup="dialog" aria-expanded={trayOpen} onClick={() => setTrayOpen(true)} className="min-w-0 flex-1 truncate text-left text-[color:var(--accent-text)] md:flex-none">
            {edits.length > 0 ? copyEditorCopy.barTray.edits(edits.length) : sub.phase === "sent" && sub.pr ? copyEditorCopy.barTray.open(sub.pr.number) : copyEditorCopy.barTray.sent}
          </button>
        ) : (
          <span role="status" className="min-w-0 flex-1 truncate text-[color:var(--fg-muted)] md:flex-none">
            {touch && modalUp && status === hint ? null : status}
          </span>
        )}
        {load.state === "error" && (
          <button type="button" onClick={() => {
              setLoad({ state: "loading" });
              setAttempt((n) => n + 1);
            }} className="text-[color:var(--accent-text)] underline">
            {copyEditorCopy.bar.retry}
          </button>
        )}
        {rows && (
          <button type="button" aria-haspopup="dialog" aria-expanded={listOpen} onClick={() => setListOpen(true)} className={`${TOUCH_HIT_INLINE} flex-none text-[color:var(--accent-text)]`}>
            {copyEditorCopy.list.open}
          </button>
        )}
        {modalUp && (
          <button
            type="button"
            aria-label={copyEditorCopy.bar.move}
            title={copyEditorCopy.bar.move}
            onClick={() => setBarMoved((m) => !m)}
            className="-my-1 ml-auto flex h-10 w-10 flex-none items-center justify-center rounded-full text-[15px] text-[color:var(--fg-muted)] md:ml-0"
          >
            <span aria-hidden>⇅</span>
          </button>
        )}
        <button
          type="button"
          onClick={stop}
          className="ml-auto flex-none rounded-full bg-[color:var(--accent)] px-3 py-1 text-[12px] font-medium text-[color:var(--bg)] md:ml-2"
        >
          {copyEditorCopy.bar.done}
        </button>
      </div>
        </>
      )}
      {opened && rows && <Editor rows={rows} matches={opened.entry.matches} visible={opened.text} box={opened.box} edits={edits} onSave={saveEdits} onClose={() => setOpened(null)} />}
      {editRow && rows && (
        <Editor rows={rows} matches={[{ row: editRow, how: "exact" }]} box={besideList(listOpen)} edits={edits} onSave={saveEdits} onClose={() => setEditRow(null)} />
      )}
      {listOpen && !trayOpen && rows && <AllLines rows={rows} edits={edits} covered={editRow !== null} onEdit={setEditRow} onClose={closeList} />}
      {trayOpen && (
        <Tray
          edits={edits}
          rows={rows}
          sub={sub}
          modeOn={on}
          covered={editRow !== null}
          onEdit={(key) => setEditRow(rows?.find((r) => r.key === key) ?? null)}
          onRemove={(key) => replaceEdits(edits.filter((e) => e.key !== key))}
          onClear={() => {
            replaceEdits([]);
            dismiss();
          }}
          onSubmit={submit}
          onClose={() => setTrayOpen(false)}
        />
      )}
    </div>
  );
}

/** Where a line opened from a panel edits: left of the list when both fit, else at the foot of the window. */
function besideList(listOpen: boolean) {
  const fits = listOpen && window.innerWidth >= 900;
  return { x: fits ? window.innerWidth - 876 : 8, y: window.innerHeight - (fits ? 70 : 0), w: 0, h: 0 };
}

/** The line above a targeted text: `file · key` in mono, then what a press does (or why it can't). */
function Tag({ placed, touch }: { placed: Placed; touch: boolean }) {
  const { entry, box } = placed;
  const first = entry.matches[0].row;
  const { file, path } = keyLabel(first.key);
  const more = entry.matches.length - 1;
  const readOnly = entry.readOnly !== "";
  // Below the line by default, so it never covers the text above; above only when the bottom edge has no room.
  const above = box.y + box.h + 36 > window.innerHeight && box.y > 56;
  const left = Math.max(8, Math.min(box.x, window.innerWidth - 8 - 280));
  return (
    <div
      data-copy-tag=""
      style={{ position: "absolute", left, top: above ? box.y - 30 : box.y + box.h + 8, maxWidth: window.innerWidth - 16 }}
      className="pointer-events-none flex max-w-full items-center gap-2 rounded-[6px] border border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] px-2 py-[3px] text-[11px] shadow-[var(--modal-shadow)]"
    >
      <span className="truncate font-[family-name:var(--font-mono)] text-[10.5px] text-[color:var(--fg-muted)]">
        {file} · {path}
        {more > 0 && ` ${copyEditorCopy.tag.more(more)}`}
      </span>
      <span className={`flex-none ${readOnly ? "text-[color:var(--fg-faint)]" : "text-[color:var(--accent-text)]"}`}>
        {readOnly ? sentence(entry.readOnly) : touch ? copyEditorCopy.tag.phone : copyEditorCopy.tag.desktop}
      </span>
    </div>
  );
}
