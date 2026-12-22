"use client";
// All lines: every line of copy in one searchable list, by the part of the app it belongs to, for the words no page shows
// on demand (an email, a push, an error, an empty page). A line opens the same editor a click on the page does. The panel
// is the tray's: over the bar's corner on desktop, a bottom sheet on a phone.
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { copyEditorCopy } from "../../lib/copy/copy-editor";
import type { Edit } from "../../lib/copy-editor/edits";
import { keyLabel } from "../../lib/copy-editor/key-label";
import { linesByArea, searchLines, shownWording, type AreaId, type AreaLines, type Line } from "../../lib/copy-editor/lines";
import type { EditorRow } from "../../lib/copy-editor/rows";
import { HELD_NARROW, HELD_PHONE } from "../ui/held-height";
import { useSheetDrag } from "../ui/sheet-drag";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { SearchField } from "../ui/text-field";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { useVisualViewportFrame, VV_BOTTOM } from "../ui/visual-viewport";
import { focusDoor } from "./chrome";
import { OVERLAY_ATTR } from "./scan";

const t = copyEditorCopy.list;
/** Lines drawn before Show more: a search for "deck" finds thousands. */
const STEP = 60;
const figure = (n: number) => n.toLocaleString("en-US");
const MONO = "font-[family-name:var(--font-mono)]";

export type AllLinesProps = {
  rows: readonly EditorRow[];
  edits: readonly Edit[];
  /** A line editor is open over the list: Escape is its, not the list's. */
  covered: boolean;
  onEdit: (row: EditorRow) => void;
  onClose: () => void;
};

export function AllLines({ rows, edits, covered, onEdit, onClose }: AllLinesProps) {
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const drag = useSheetDrag(!covered, onClose);
  const visible = useVisualViewportFrame();
  const [area, setArea] = useState<AreaId | null>(null);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(STEP);
  const asked = useDeferredValue(query);
  const areas = useMemo(() => linesByArea(rows), [rows]);
  const edited = useMemo(() => new Map(edits.map((e) => [e.key, e.to])), [edits]);
  const found = useMemo(() => searchLines(area ? areas.filter((a) => a.id === area) : areas, asked, edited), [areas, area, asked, edited]);
  const listing = area !== null || asked.trim() !== "";

  // Focus goes in on open and back to what had it on close.
  useEffect(() => {
    const opener = document.activeElement;
    panel.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) opener.focus();
      else focusDoor();
    };
  }, []);

  // Another area or another search starts at its top.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [area, asked]);

  // The press that opens or leaves an area goes with the view it was on: focus stays in the dialog, on its box.
  const openArea = (id: AreaId | null) => {
    setArea(id);
    setQuery("");
    setShown(STEP);
    panel.current?.focus();
  };
  // Show more goes once the last lines are in: a keyboard moves on to the first new line.
  const firstNew = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (firstNew.current === null) return;
    body.current?.querySelectorAll<HTMLElement>("li > button")[firstNew.current]?.focus({ preventScroll: true });
    firstNew.current = null;
  }, [shown]);
  // The line editor hands focus back to what had it: the line for a keyboard, the box after a tap, never the search
  // field, which would raise the phone's keyboard.
  const edit = (row: EditorRow, from: HTMLElement) => {
    if (document.activeElement !== from) panel.current?.focus();
    onEdit(row);
  };

  // Escape goes back one step (a search, an area, the list) wherever the focus is, and reaches no menu or sheet under it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (covered || e.key !== "Escape" || e.isComposing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (query) setQuery("");
      else if (area) {
        setArea(null);
        setShown(STEP);
        panel.current?.focus();
      }
      else onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [covered, query, area, onClose]);

  const total = areas.reduce((n, a) => n + a.lines.length, 0);
  const hits = found.reduce((n, a) => n + a.lines.length, 0);
  const editsIn = (a: AreaLines) => a.lines.filter((l) => l.wordings.some((w) => edited.has(w.key))).length;
  const count = (n: number) => t.lines(figure(n), n === 1);

  const drawn = found.reduce<{ left: number; areas: AreaLines[] }>(
    (acc, a) => (acc.left <= 0 ? acc : { left: acc.left - a.lines.length, areas: [...acc.areas, { id: a.id, lines: a.lines.slice(0, acc.left) }] }),
    { left: shown, areas: [] },
  ).areas;

  return (
    <div {...{ [OVERLAY_ATTR]: "" }}>
      <div aria-hidden onClick={onClose} className="fixed inset-0 z-[103] bg-[rgba(8,6,4,0.55)] md:bg-transparent" />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-label={t.title}
        className={`fixed inset-x-0 bottom-0 ${VV_BOTTOM} z-[104] flex ${HELD_PHONE} ${HELD_NARROW} flex-col rounded-t-[20px] border border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] shadow-[var(--modal-shadow)] outline-none md:inset-x-auto md:bottom-[84px] md:right-6 md:w-[420px] md:rounded-[14px]`}
        style={{ ...drag.style, ...visible }}
      >
        <div className="flex-none px-4 pt-4">
          <SheetGrabber handlers={drag.handle} className={GRAB_AREA} barClassName="mb-[10px]" />
          <div className="mb-3 flex items-start gap-3">
            <div className="min-w-0 flex-1">
              {area ? (
                <>
                  <button type="button" onClick={() => openArea(null)} className={`${TOUCH_HIT_INLINE} mb-[2px] flex items-center text-[13px] text-[color:var(--accent-text)]`}>
                    <span aria-hidden className="mr-[6px]">‹</span>
                    {t.back}
                  </button>
                  <div className="text-[15px] font-medium text-[color:var(--fg)]">{t.areas[area]}</div>
                </>
              ) : (
                <>
                  <div className="text-[15px] font-medium text-[color:var(--fg)]">{t.title}</div>
                  <p className="m-0 text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">{t.sub}</p>
                </>
              )}
            </div>
            <button type="button" aria-label={t.close} onClick={onClose} className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-[color:var(--fg-muted)]">
              ✕
            </button>
          </div>
          <SearchField
            value={query}
            onChange={(e) => { setQuery(e.target.value); setShown(STEP); }}
            onClear={() => { setQuery(""); setShown(STEP); }}
            placeholder={area ? t.searchIn(t.areas[area]) : t.search}
            aria-label={area ? t.searchIn(t.areas[area]) : t.search}
            containerClassName="h-[44px] w-full md:h-[38px]"
            className="text-[16px] [@media(pointer:fine)]:md:text-[14px]"
          />
          <p role="status" className={`m-0 border-b border-b-[color:var(--border)] pb-2 pt-3 ${MONO} text-[11px] text-[color:var(--fg-muted)]`}>
            {listing ? count(hits) : count(total)}
          </p>
        </div>
        <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
          {!listing ? (
            <ul className="m-0 list-none p-0">
              {areas.map((a) => (
                <li key={a.id} className="border-b border-b-[color:var(--border)] last:border-b-0">
                  <button type="button" onClick={() => openArea(a.id)} className="flex min-h-[44px] w-full items-center gap-3 py-2 text-left">
                    <span className="min-w-0 flex-1 text-[14px] text-[color:var(--fg)]">{t.areas[a.id]}</span>
                    {editsIn(a) > 0 && <span className="flex-none text-[12px] text-[color:var(--accent-text)]">{t.edited(editsIn(a))}</span>}
                    <span className={`flex-none ${MONO} text-[11px] text-[color:var(--fg-muted)]`}>{figure(a.lines.length)}</span>
                    <span aria-hidden className="flex-none text-[color:var(--fg-faint)]">›</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : hits === 0 ? (
            <p className="py-6 text-center text-[13px] text-[color:var(--fg-muted)]">{t.none(asked.trim())}</p>
          ) : (
            <>
              {drawn.map((a) => (
                <section key={a.id} aria-label={t.areas[a.id]}>
                  {!area && <h3 className="m-0 pb-1 pt-4 text-[12px] font-medium text-[color:var(--fg-muted)]">{t.areas[a.id]}</h3>}
                  <ul className="m-0 list-none p-0">
                    {a.lines.map((l) => (
                      <LineRow key={l.row.key} line={l} edited={edited} query={asked} onEdit={edit} />
                    ))}
                  </ul>
                </section>
              ))}
              {hits > shown && (
                <button type="button" onClick={(e) => {
                    if (document.activeElement === e.currentTarget) firstNew.current = shown;
                    setShown(shown + STEP);
                  }} className="mt-3 flex h-10 w-full items-center justify-center rounded-full border border-[color:var(--border-strong)] text-[13px] text-[color:var(--fg)]">
                  {t.more(figure(Math.min(STEP, hits - shown)))}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** One line: its words (today's struck through once edited), then where it lives and how many variations it has. */
function LineRow({ line, edited, query, onEdit }: { line: Line; edited: ReadonlyMap<string, string>; query: string; onEdit: (row: EditorRow, from: HTMLElement) => void }) {
  const row = shownWording(line, query, edited);
  const { file, path } = keyLabel(line.row.key);
  return (
    <li className="border-b border-b-[color:var(--border)] last:border-b-0">
      <button type="button" onClick={(e) => onEdit(row, e.currentTarget)} className="flex w-full flex-col items-stretch py-[10px] text-left">
        {edited.has(row.key) ? (
          <>
            <span className="line-clamp-2 text-[13px] text-[color:var(--fg-faint)] line-through">{row.text}</span>
            <span className="line-clamp-3 text-[14px] text-[color:var(--fg)]">{edited.get(row.key)}</span>
          </>
        ) : (
          <span className="line-clamp-3 text-[14px] leading-[1.45] text-[color:var(--fg)]">{row.text}</span>
        )}
        <span className={`mt-[3px] flex gap-2 ${MONO} text-[10.5px] text-[color:var(--fg-muted)]`}>
          <span className="min-w-0 truncate">
            {file} · {path.replace(/#t\d+$/, "")}
          </span>
          {line.wordings.length > 1 && <span className="flex-none text-[color:var(--accent-text)]">{t.variations(line.wordings.length)}</span>}
        </span>
      </button>
    </li>
  );
}
