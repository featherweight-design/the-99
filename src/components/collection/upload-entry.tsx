"use client";
// Replace Flow — Step 1 (Upload) per property table §Replace Flow — Step 1.
// The interim inline preview UI from earlier is gone; the parent ReplaceFlow
// component now owns steps 2 (review) and 3 (the replace confirm).

import { captureClientError } from "../../lib/sentry/capture-client";
import { collectionChassisCopy } from "../../lib/copy/collection";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { previewUpload, previewPaste, type UploadPreview } from "../../app/collection/actions";
import { refreshCopy } from "../../lib/copy/refresh";
import { parsePasteList } from "../../lib/manabox/paste";
import { detectSource, missingRequiredColumn, type SourceId } from "../../lib/manabox/parse";
import { allGuideApps } from "../../lib/copy/collection-sources";
import { ExportGuides } from "./export-guides";
import { COLLECTION_FILE_MAX_BYTES, COLLECTION_FILE_MAX_LABEL, PASTE_MAX_BYTES } from "../../lib/upload-limits";
import { importReviewCopy } from "../../lib/copy/import-review";
import { GhostButton, PrimaryButton } from "../ui/button";
import { TOUCH_HIT, TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { useTarget } from "../discovery/targets-provider";
import { replaceCopy } from "../../lib/copy/replace";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { holdSkewReload } from "../../lib/skew/hold";
import { SteadyLabel } from "../ui/steady-label";

type Mode = "dropzone" | "paste";

/** How much of a file is read to check its header before it is sent: far past any header row. */
const HEADER_PEEK_BYTES = 64 * 1024;

/**
 * How the un-started state is offered. `dropzone` is the page at
 * `/collection/replace`, where the screen is about files and a drop target is
 * the right control. `buttons` is first run's step-1 card, which has room for
 * a pair of 32px buttons and nothing like the room for a drop target — same
 * file input, same `setMode("paste")`, so this is a second rendering of one
 * state machine rather than a second state machine.
 */
type Entry = "dropzone" | "buttons";

export function UploadEntry({
  currentCardCount,
  onPreview,
  entry = "dropzone",
  ways,
  choice = false,
}: {
  /** Collection editing is on: the file may be added instead, so the note stops saying it replaces. */
  choice?: boolean;
  currentCardCount: number;
  onPreview: (preview: UploadPreview) => void;
  entry?: Entry;
  /**
   * Buttons entry only: what sits under the button row while it shows (the no-collection entry's ways group, S1),
   * handed whether a file is being read. Gone with the row while the paste panel is open.
   */
  ways?: (pending: boolean) => React.ReactNode;
}) {
  const [mode, setMode] = useState<Mode>("dropzone");
  const [dragOver, setDragOver] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [error, setError] = useState<string | null>(null);
  // The file's first row names no Name or no Quantity column (landing PR 7b): its own error, with the guides one press away.
  const [noColumn, setNoColumn] = useState<"Name" | "Quantity" | null>(null);
  // The app a failed file's header names, so its guide is one press away (`detectSource`).
  const [source, setSource] = useState<SourceId | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // The page's drop zone is Collection Sync's target (G14): Try it lands on `/collection/replace` and haloes it. Only
  // the drop zone carries it, so the buttons entry (first run's step-1 card) registers nothing.
  const syncTarget = useTarget("collection-sync");

  // The picker hides a phone's page, and coming back would let the skew guard reload a stale tab and drop the pick. Held
  // from the press that opens the picker until the preview settles (or the hold's cap, for a cancelled picker).
  const releaseHold = useRef<(() => void) | null>(null);
  function hold() {
    releaseHold.current?.();
    releaseHold.current = holdSkewReload();
  }
  function release() {
    releaseHold.current?.();
    releaseHold.current = null;
  }
  useEffect(() => release, []);
  function openPicker() {
    hold();
    fileInputRef.current?.click();
  }

  function handleFile(file: File) {
    if (pending) return;
    setError(null);
    setNoColumn(null);
    setSource(null);
    // Checked here as well as on the server: an oversized body never reaches the
    // action's own check, and the reader would see a minified React error instead.
    if (file.size > COLLECTION_FILE_MAX_BYTES) {
      setError(importReviewCopy.errors.fileTooLarge(COLLECTION_FILE_MAX_LABEL));
      release();
      return;
    }
    const fd = new FormData();
    fd.set("file", file);
    startTransition(async () => {
      let named: SourceId | null = null;
      try {
        // The header is read here, by the parser's own rule, so a file with no Name or Quantity column gets its own error
        // and no preview row is written. A header the peek cut short is left to the server.
        const peeked = await file.slice(0, HEADER_PEEK_BYTES).text();
        // A peek that cut the file short drops its last, possibly partial, line, so a header cut in half is never judged.
        const cut = file.size > HEADER_PEEK_BYTES;
        const head = cut ? peeked.slice(0, Math.max(peeked.lastIndexOf("\n"), 0)) : peeked;
        // UTF-16 (a BOM, or a NUL between every letter once read as UTF-8) has a header the parser cannot read, and
        // exporting again will not add a column: say what the file is, not that it lacks one.
        if (/\u0000|^\uFFFD\uFFFD/.test(peeked.slice(0, 256))) {
          setError(importReviewCopy.errors.notUtf8);
          return;
        }
        named = detectSource(head);
        const missing = missingRequiredColumn(head);
        if (missing) {
          setSource(named);
          setNoColumn(missing);
          return;
        }
        const p = await previewUpload(fd);
        onPreview(p);
      } catch (e) {
        captureClientError("import.upload-preview", e);
        setSource(named);
        setError(e instanceof Error ? e.message : importReviewCopy.errors.uploadFailed);
      } finally {
        release();
      }
    });
  }

  function handlePasteSubmit() {
    if (pending) return;
    setError(null);
    setSource(null);
    setNoColumn(null);
    startTransition(async () => {
      try {
        const p = await previewPaste(pasteText);
        onPreview(p);
      } catch (e) {
        captureClientError("import.paste-preview", e);
        setError(e instanceof Error ? e.message : importReviewCopy.errors.pasteUnreadable);
      }
    });
  }

  const pasteCount = useMemo(
    () => (pasteText.trim() ? parsePasteList(pasteText).rows.reduce((n, r) => n + r.quantity, 0) : 0),
    [pasteText],
  );

  // Both entries reach the same paste half, so it is written once here rather
  // than duplicated into each branch.
  const pastePanel = (
    <div className="mt-[16px]">
      <label
        htmlFor="paste-list"
        className="block text-[13px] font-semibold mb-[8px]"
        style={{ color: "var(--fg)" }}
      >
        {importReviewCopy.entry.pasteLabel}
      </label>
      <textarea
        id="paste-list"
        value={pasteText}
        onChange={(e) => setPasteText(e.target.value)}
        aria-label={importReviewCopy.entry.pasteAria}
        maxLength={PASTE_MAX_BYTES}
        placeholder={importReviewCopy.entry.pastePlaceholder}
        className="h-[300px] w-full rounded-lg p-[14px_16px] font-mono text-[16px] [@media(pointer:fine)]:text-[13px] resize-none"
        style={{
          background: "var(--surface-sunken)",
          border: "1px solid var(--border-strong)",
          color: "var(--fg-body)",
          caretColor: "var(--fg-locked)",
        }}
      />
      <div className="mt-[10px] flex items-center justify-between">
        <span className="font-mono text-[11px]" style={{ color: "var(--fg-faint)" }}>
          {pasteCount > 0 ? importReviewCopy.entry.recognized(pasteCount) : ""}
        </span>
        <div className="flex gap-[8px]">
          <GhostButton
            type="button"
            onClick={() => setMode("dropzone")}
            className="text-[13px] px-[16px] py-[10px]"
          >
            {importReviewCopy.entry.back}
          </GhostButton>
          <PrimaryButton
            type="button"
            onClick={handlePasteSubmit}
            disabled={pending || !pasteText.trim()}
            className="text-[13px] px-[16px] py-[10px] disabled:opacity-50"
          >
            {pending
              ? importReviewCopy.entry.previewing
              : pasteCount === 0
                ? importReviewCopy.entry.previewEmpty
                : pasteCount === 1
                  ? importReviewCopy.entry.previewOne
                  : importReviewCopy.entry.previewMany(pasteCount)}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );

  // Rendered into whichever entry is drawn rather than hoisted to one shared
  // position: inside the dropzone's <label> it is what makes the whole drop
  // target clickable, and moving it out would leave that label controlling
  // nothing.
  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept=".csv,text/csv"
      className="hidden"
      aria-label={importReviewCopy.entry.uploadAria}
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) handleFile(f);
      }}
    />
  );

  const linkClass = `${TOUCH_HIT_INLINE} inline cursor-pointer border-0 bg-transparent p-0 font-sans text-[13px] font-medium text-[color:var(--accent-text)] underline underline-offset-[3px]`;
  const sourceName = source ? allGuideApps.find((a) => a.id === source)?.name : undefined;
  const fromApp = source && sourceName && (
    <p data-from-app={source} className="m-0 w-full text-left text-[13px] leading-[1.55] text-[color:var(--fg-body)]">
      {importReviewCopy.errors.fromApp.lead(sourceName)}{" "}
      <ExportGuides openApp={source} className={linkClass}>
        {importReviewCopy.errors.fromApp.link(sourceName)}
      </ExportGuides>
    </p>
  );

  const errorBlock = (
    <>
      {error && (
        <div role="alert" className="flex w-full flex-col gap-[6px] text-left">
          <p className="m-0 text-[13px]" style={{ color: "var(--danger)" }}>
            {error}
          </p>
          {fromApp}
        </div>
      )}
      {noColumn && (
        <div
          role="alert"
          data-no-column={noColumn}
          className="flex w-full flex-col gap-[6px] rounded-[10px] border border-solid border-[color:color-mix(in_oklab,var(--danger)_60%,transparent)] bg-[color:color-mix(in_oklab,var(--danger)_8%,transparent)] px-[14px] py-[12px] text-left"
        >
          <b className="font-sans text-[14px] font-semibold text-[color:var(--fg)]">{importReviewCopy.errors.noColumn.title(noColumn)}</b>
          {fromApp}
          <p className="m-0 text-[13px] leading-[1.55] text-[color:var(--fg-body)]">
            {importReviewCopy.errors.noColumn.before}
            <ExportGuides className={`${TOUCH_HIT_INLINE} inline cursor-pointer border-0 bg-transparent p-0 font-sans text-[13px] font-medium text-[color:var(--accent-text)] underline underline-offset-[3px]`}>
              {importReviewCopy.errors.noColumn.link}
            </ExportGuides>
            {importReviewCopy.errors.noColumn.after}
          </p>
        </div>
      )}
    </>
  );

  if (entry === "buttons") {
    return (
      // No page padding and no replace warning: this renders inside first run's
      // step-1 card, which supplies its own padding, and the warning's
      // zero-collection sentence would restate the body copy directly above it.
      // The paste panel is the shared one, reached by the same setMode.
      <>
        {mode === "dropzone" ? (
          // §Step 1 — button group
          <div aria-busy={pending} className="mt-[2px] flex w-full flex-col gap-[8px] sm:mt-[4px] sm:w-auto sm:flex-row">
            {fileInput}
            <PrimaryButton
              // What the locked nav's "Go to step 1" finds, scrolls to and focuses.
              data-step1-upload
              disabled={pending}
              onClick={openPicker}
              className="flex h-[44px] items-center justify-center rounded-[10px] text-[14px] disabled:opacity-60 disabled:cursor-wait sm:h-[32px] sm:justify-start sm:rounded-[8px] sm:px-[14px] sm:text-[12.5px]"
            >
              <SteadyLabel hold={[importReviewCopy.entry.uploading, refreshCopy.firstRun.uploadCsv]}>{pending ? importReviewCopy.entry.uploading : refreshCopy.firstRun.uploadCsv}</SteadyLabel>
            </PrimaryButton>
            <GhostButton
              disabled={pending}
              onClick={() => setMode("paste")}
              className="flex h-[44px] items-center justify-center rounded-[10px] text-[14px] font-normal disabled:opacity-60 sm:h-[32px] sm:justify-start sm:rounded-[8px] sm:px-[13px] sm:text-[12.5px]"
            >
              {refreshCopy.firstRun.pasteList}
            </GhostButton>
          </div>
        ) : (
          pastePanel
        )}
        {errorBlock}
        {mode === "dropzone" && !noColumn ? (
          // Landing PR 7b: under the buttons and any error, the line that opens the export guides. The no-column error
          // carries its own link, so the line gives way to it.
          <p className="m-0 w-full text-left text-[13px] leading-[1.5] text-[color:var(--fg-muted)]">
            {refreshCopy.firstRun.howToLead}{" "}
            <ExportGuides className={`${TOUCH_HIT_INLINE} inline cursor-pointer whitespace-nowrap border-0 bg-transparent p-0 font-sans text-[13px] font-medium text-[color:var(--accent-text)]`}>
              {refreshCopy.firstRun.howTo}
              <span aria-hidden="true"> ›</span>
            </ExportGuides>
          </p>
        ) : null}
        {mode === "dropzone" && ways ? ways(pending) : null}
      </>
    );
  }

  return (
    // Desktop content area — §Desktop Content Area: padding 44px 48px, max-width 760px.
    // CENTRED: the cap is the handoff's, the alignment was never stated, and left-pinned it left
    // two thirds of a desktop body empty beside it.
    // With the replace note the column starts at the page's heading, so the note sits the
    // canvas's 20px under it; the 44px top belongs to a column that opens on the dropzone.
    <div className={`md:mx-auto md:w-full md:max-w-[760px] ${currentCardCount > 0 ? "md:p-[0_48px_44px]" : "md:p-[44px_48px]"}`}>
      {/* The replace note (first-run redesign D10; design table first-run-calm-replace.md §2).
          A plain note, not a warning: --surface-sunken, a 1px --border all round, no ⚠, no amber
          rule. Drawn only over a collection that exists, since with none there is nothing to
          replace and nothing for the note to say. The phone takes the same treatment (audit
          correction 5); only its spacing above stays the page's own. */}
      {currentCardCount > 0 && (
        <p className="m-0 md:mt-[20px] rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[14px_18px] text-[14px] leading-[1.6] text-pretty text-[color:var(--fg-body)]">
          {choice ? collectionEditCopy.upload.entryNote.before : replaceCopy.note.before}
          <span className="font-semibold text-[color:var(--fg)]">{replaceCopy.note.count(currentCardCount)}</span>
          {choice ? collectionEditCopy.upload.entryNote.after : replaceCopy.note.after}
        </p>
      )}

      {mode === "dropzone" ? (
        // Upload Drop Zone — §Upload Drop Zone: border 1.5px dashed --border-dashed, radius 12px, bg --surface-sunken, padding 30px 18px mobile / 40px desktop, mobile centered / desktop flex row (icon left)
        <label
          ref={syncTarget}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files[0];
            if (f) handleFile(f);
          }}
          className={[
            "block cursor-pointer text-center rounded-[12px] mt-[16px] md:mt-[18px]",
            "p-[30px_18px] md:p-[40px]",
            "md:flex md:items-center md:gap-[28px] md:text-left",
            dragOver
              ? "bg-[color:var(--surface-inset)] [border:1.5px_dashed_var(--accent)]"
              : "bg-[color:var(--surface-sunken)] [border:1.5px_dashed_var(--border-dashed)] hover:bg-[color:var(--surface-inset)] hover:[border:1.5px_dashed_var(--accent)] transition-colors",
          ].join(" ")}
        >
          {fileInput}

          {/* Icon circle — §Upload Icon Circle: 48×48 mobile / 58×58 desktop, radius 999px, border 1px --accent, color --accent-text, font 20/26px, margin auto mobile */}
          <div
            className="mx-auto mb-[14px] md:mx-0 md:mb-0 md:flex-none rounded-full flex items-center justify-center text-[20px] md:text-[26px] w-[48px] h-[48px] md:w-[58px] md:h-[58px]"
            style={{ border: "1px solid var(--accent)", color: "var(--accent-text)" }}
            aria-hidden
          >
            ↑
          </div>

          <div>
            {/* Upload title — §Upload Title: 15/17px 600 --fg */}
            <div className="text-[15px] md:text-[17px] font-semibold" style={{ color: "var(--fg)" }}>
              <span className="md:hidden">{collectionChassisCopy.upload.dropCompact}</span>
              <span className="hidden md:inline">{collectionChassisCopy.upload.dropWide}</span>
            </div>
            {/* Formats — §Upload Subtitle: mono 10/11px --fg-faint, letter-spacing 0.06em, margin-top 6px */}
            <div
              className="mt-[6px] font-mono text-[10px] md:text-[11px] tracking-[0.06em]"
              style={{ color: "var(--fg-faint)" }}
            >
              <span className="md:hidden">{importReviewCopy.entry.formatsPhone}</span>
              <span className="hidden md:inline">{importReviewCopy.entry.formatsWide}</span>
            </div>
            {/* Browse files button — §"Browse files" Button.
                Deviation vs handoff (#30): (a) desktop mt/mb 14px added — the flat design put the button flush against format meta above and helper text below; needs breathing room. (b) Background moved from an inline style to a Tailwind utility so the hover-state class actually applies (inline styles outrank hover utilities and were shadowing the color swap). (c) Disabled + label swap while the upload transition is pending so the user gets feedback instead of a silent submit. */}
            <PrimaryButton
              onClick={(e) => { e.preventDefault(); openPicker(); }}
              disabled={pending}
              className={`${TOUCH_HIT} text-[13px] md:text-[14px] mt-[16px] md:mt-[14px] md:mb-[14px] px-[20px] md:px-[22px] py-[11px] md:whitespace-nowrap disabled:opacity-60 disabled:cursor-wait`}
            >
              <SteadyLabel hold={[importReviewCopy.entry.uploading, collectionChassisCopy.upload.browse]}>{pending ? importReviewCopy.entry.uploading : collectionChassisCopy.upload.browse}</SteadyLabel>
            </PrimaryButton>
            {/* Helper — §Helper Text: 12/13px --fg-faint, margin-top 14px mobile */}
            <p
              className="mt-[14px] md:mt-0 text-[12px] md:text-[13px] leading-[1.55] md:leading-[1.5]"
              style={{ color: "var(--fg-faint)" }}
            >
              <span className="md:hidden">
                {importReviewCopy.entry.helperPhone}{" "}
                <button type="button" onClick={(e) => { e.preventDefault(); setMode("paste"); }} className={`${TOUCH_HIT_INLINE} text-[color:var(--accent-text)]`}>
                  {collectionChassisCopy.upload.paste}
                </button>
              </span>
              <span className="hidden md:inline">
                {importReviewCopy.entry.helperWide}
              </span>
            </p>
          </div>
        </label>
      ) : (
        pastePanel
      )}

      {/* Desktop-only "Paste a list instead" link — mobile has it inline in helper text */}
      {mode === "dropzone" && (
        <button
          type="button"
          onClick={() => setMode("paste")}
          className="hidden md:inline-block mt-[14px] text-[13px] whitespace-nowrap text-[color:var(--accent-text)]"
        >
          {collectionChassisCopy.upload.paste} →
        </button>
      )}

      {error || noColumn ? <div className="mt-[12px] flex flex-col gap-[8px]">{errorBlock}</div> : null}
    </div>
  );
}
