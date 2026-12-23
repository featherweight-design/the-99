"use client";

// Update-from-a-list surface (#277). Owns all five steps of the flow: the list,
// the diff, and the three terminal screens between them.
//
// It reuses the import entry's paste/file machinery — same modes, same dropzone,
// same byte caps, same failure banners — and drops the two fields that flow has
// and this one must not: the deck's name and the commander picker. Both are
// facts about the deck this list is being compared against, and the whole
// premise is that neither of them changes.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useSkewHold } from "../../lib/skew/use-skew-hold";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deckImportCopy as copy } from "../../lib/copy/deck-import";
import { deckPasteCardCount } from "../../lib/decks/paste-count";
import { UPDATED_PARAM } from "../../lib/decks/arrival";
import {
  previewDeckUpdate,
  updateDeckFromList,
  type DeckUpdatePreview,
} from "../../app/decks/update-actions";
import {
  DECK_IMPORT_FILE_MAX_BYTES,
  PASTE_MAX_BYTES,
  isDeckImportTooLargeMessage,
  type DeckImportSource,
} from "../../lib/upload-limits";
import { useWindowTop } from "../ui/scroll-reset";
import { GhostButton, PrimaryButton } from "../ui/button";
import { Crown } from "../ui/crown";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { UpdateDiff } from "./update-diff";
import { usePendingPush } from "../shell/pending-push";
import { captureEngagement } from "../../lib/analytics/posthog";

type UpdateMode = Extract<DeckImportSource, "paste" | "file">;

const MODES: { id: UpdateMode; label: string; shortLabel: string }[] = [
  { id: "paste", label: copy.entry.modePaste, shortLabel: copy.entry.modePasteShort },
  { id: "file", label: copy.entry.modeFile, shortLabel: copy.entry.modeFileShort },
];

const ACCEPTED_EXTENSIONS = [".csv", ".txt"];

type FailureKind = "fileRejected" | "noneMatched" | "empty" | "badCsv" | "unexpected";

type Failure =
  | { kind: "fileRejected"; ext: string; size: string }
  | { kind: "noneMatched"; lineCount: number }
  | { kind: "empty" }
  | { kind: "badCsv"; detail: string }
  | { kind: "unexpected"; detail: string | null };

/** What the flow is showing. The list step is the absence of all of these. */
type Step =
  | { kind: "diff"; preview: DeckUpdatePreview }
  | { kind: "noChange"; built: number }
  | { kind: "conflict"; listCommander: string; deckCommander: string };

function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot === -1 || dot === name.length - 1) return "";
  return name.slice(dot).toLowerCase();
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(Math.ceil((bytes / (1024 * 1024)) * 10) / 10).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${bytes} byte${bytes === 1 ? "" : "s"}`;
}

export function UpdateEntry({ deckId, deckName, bodySize }: { deckId: string; deckName: string; bodySize: number }) {
  const router = useRouter();
  // The two routes out of here that are not kept report their press (`/decks/[id]` is kept: its
  // own screen commits at press).
  const nav = usePendingPush();
  const [mode, setMode] = useState<UpdateMode>("paste");
  const modeIds = useId();
  const [pasteText, setPasteText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  /** State 18. Separate from `failure`: it is a refused *write*, and its copy
   *  promises the deck is untouched — a claim the list step cannot make. */
  const [refused, setRefused] = useState(false);
  const [comparing, startComparing] = useTransition();
  const [applying, startApplying] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { hold, release } = useSkewHold();
  useEffect(() => {
    if (!comparing && !applying) release();
  }, [comparing, applying, release]);
  function openPicker() {
    hold();
    fileInputRef.current?.click();
  }

  const pasteCount = useMemo(
    // Read as the import reads it: no section header or sideboard line counts as a card.
    () => deckPasteCardCount(pasteText),
    [pasteText],
  );

  function acceptFile(candidate: File) {
    const ext = fileExtension(candidate.name);
    if (!ACCEPTED_EXTENSIONS.includes(ext) || candidate.size > DECK_IMPORT_FILE_MAX_BYTES) {
      setFile(null);
      release();
      setFailure({
        kind: "fileRejected",
        ext: ext || copy.failures.fileRejected.noExtension,
        size: formatBytes(candidate.size),
      });
      return;
    }
    setFailure(null);
    setFile(candidate);
  }

  /** The text of whichever mode is active, read once per submission. Both the
   *  compare and the apply need it, and the apply must send byte-for-byte what
   *  the compare did or the server re-derives a different diff. */
  async function listText(): Promise<string> {
    return mode === "paste" ? pasteText : ((await file?.text()) ?? "");
  }

  function compare() {
    // Held until the action settles (the effect above releases once neither step is pending).
    hold();
    setFailure(null);
    startComparing(async () => {
      try {
        const result = await previewDeckUpdate({ deckId, text: await listText(), source: mode });
        if (!result.ok) {
          if (result.reason === "noRows") setFailure({ kind: "empty" });
          else if (result.reason === "noneMatched")
            setFailure({ kind: "noneMatched", lineCount: result.lineCount });
          else if (result.reason === "csvInvalid")
            setFailure({ kind: "badCsv", detail: result.detail });
          else
            setStep({
              kind: "conflict",
              listCommander: result.listCommander,
              deckCommander: result.deckCommander,
            });
          return;
        }
        setStep(
          result.noChange ? { kind: "noChange", built: result.built } : { kind: "diff", preview: result },
        );
      } catch (e) {
        // A throw inside a transition reaches the error boundary and takes the
        // player's list with it. The size cap's message is theirs to act on and
        // is surfaced; every other throw is an internal invariant and falls back
        // to the generic body.
        const message = e instanceof Error ? e.message : "";
        if (!isDeckImportTooLargeMessage(message)) captureClientError("deck.update", e);
        setFailure({
          kind: "unexpected",
          detail: isDeckImportTooLargeMessage(message) ? message : null,
        });
      }
    });
  }

  function apply(keep: string[], lockedSeen: string[]) {
    hold();
    setRefused(false);
    startApplying(async () => {
      try {
        const result = await updateDeckFromList({
          deckId,
          text: await listText(),
          source: mode,
          keep,
          lockedSeen,
        });
        captureEngagement("feature_used", { feature: "deck_update" });
        // Provenance for one navigation, not deck state — the same reason the
        // import's `?imported=1` lives in the URL rather than in a column.
        router.push(
          result.versioned
            ? `/decks/${deckId}`
            : `/decks/${deckId}?${UPDATED_PARAM}=${result.in}-${result.out}-${result.kept}`,
        );
      } catch (e) {
        captureClientError("deck.update-apply", e);
        setRefused(true);
      }
    });
  }

  useWindowTop(applying ? "applying" : comparing ? "comparing" : refused ? "refused" : step?.kind ?? "list");

  if (applying) return <ApplyingBlock />;
  if (comparing) return <ParsingBlock />;

  if (refused) {
    return (
      <Terminal heading={copy.update.refused.heading} body={copy.update.refused.body}>
        <PrimaryButton
          onClick={() => setRefused(false)}
          className="w-full md:w-auto text-[15px] md:text-[14px] py-[13px] md:py-0 md:px-[24px] md:h-[44px] min-h-[44px]"
        >
          {copy.update.refused.action}
        </PrimaryButton>
      </Terminal>
    );
  }

  if (step?.kind === "noChange") {
    return (
      <Terminal
        heading={copy.update.noChange.heading}
        body={copy.update.noChange.body(String(step.built))}
        crown
      >
        <PrimaryButton
          onClick={() => router.push(`/decks/${deckId}`)}
          className="w-full md:w-auto text-[15px] md:text-[14px] py-[13px] md:py-0 md:px-[24px] md:h-[44px] min-h-[44px]"
        >
          {copy.update.noChange.back}
        </PrimaryButton>
        <GhostButton
          onClick={() => setStep(null)}
          className="w-full md:w-auto text-[14px] md:text-[13px] py-[12px] md:py-[10px] md:px-[20px] min-h-[44px]"
        >
          {copy.update.noChange.retry}
        </GhostButton>
      </Terminal>
    );
  }

  if (step?.kind === "conflict") {
    return (
      <Terminal
        heading={copy.update.conflict.heading(step.listCommander)}
        body={copy.update.conflict.body(step.deckCommander)}
      >
        <PrimaryButton
          onClick={() => nav.go("/decks/import")}
          className="w-full md:w-auto text-[15px] md:text-[14px] py-[13px] md:py-0 md:px-[24px] md:h-[44px] min-h-[44px]"
        >
          {copy.update.conflict.primary}
        </PrimaryButton>
        <GhostButton
          onClick={() => router.push(`/decks/${deckId}`)}
          className="w-full md:w-auto text-[14px] md:text-[13px] py-[12px] md:py-[10px] md:px-[20px] min-h-[44px]"
        >
          {copy.update.conflict.cancel}
        </GhostButton>
      </Terminal>
    );
  }

  if (step?.kind === "diff") {
    return (
      <UpdateDiff
        preview={step.preview}
        bodySize={bodySize}
        applying={applying}
        onApply={(keep) => apply(keep, step.preview.lockedOut ?? [])}
        onCancel={() => router.push(`/decks/${deckId}`)}
        onImportAsNew={() => nav.go("/decks/import")}
      />
    );
  }

  const canSubmit = mode === "paste" ? pasteText.trim().length > 0 : file !== null;

  return (
    <div className="p-[16px_18px_24px] md:mx-auto md:w-full md:max-w-[760px] md:p-[44px_48px]">
      <h2 className="font-display font-bold text-[20px] md:text-[28px] m-0 text-[color:var(--fg)]">
        {copy.update.list.heading(deckName)}
      </h2>
      <p className="mt-[3px] md:mt-[4px] font-mono text-[10px] text-[color:var(--fg-faint)] md:font-sans md:text-[14px] md:text-[color:var(--fg-muted)]">
        <span className="md:hidden">{copy.update.list.subMobile}</span>
        <span className="hidden md:inline">{copy.update.list.sub}</span>
      </p>

      <div className="mt-[16px] mb-[16px] md:mb-[22px]">
        <SegmentedSwitch
          kind="tabs"
          tone="neutral"
          // The well spans the phone's width, its segments in equal shares (Hugh, 2026-11-24).
          fill
          ariaLabel={copy.update.list.heading(deckName)}
          ids={{ tab: (v) => `${modeIds}-tab-${v}`, panel: (v) => `${modeIds}-panel-${v}` }}
          segments={MODES.map((m) => ({
            value: m.id,
            // The visible label swaps to the short form below md; the name stays the long one.
            ariaLabel: m.label,
            label: (
              <>
                <span className="md:hidden">{m.shortLabel}</span>
                <span className="hidden md:inline">{m.label}</span>
              </>
            ),
          }))}
          value={mode}
          onChange={(next) => {
            setMode(next);
            setFailure(null);
          }}
        />
      </div>

      {mode === "paste" ? (
        <div role="tabpanel" id={`${modeIds}-panel-paste`} aria-labelledby={`${modeIds}-tab-paste`}>
          <label
            htmlFor="update-paste"
            className="block text-[13px] font-semibold mb-[8px] text-[color:var(--fg)]"
          >
            {copy.entry.pasteLabel}
          </label>
          <textarea
            id="update-paste"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            maxLength={PASTE_MAX_BYTES}
            placeholder={copy.entry.pastePlaceholder}
            aria-describedby={failure ? "update-failure" : undefined}
            className="h-[300px] w-full rounded-lg p-[14px_16px] font-mono text-[16px] [@media(pointer:fine)]:md:text-[13px] resize-none bg-[color:var(--surface-sunken)] border border-solid border-[color:var(--border-strong)] text-[color:var(--fg-body)] caret-[color:var(--accent)] placeholder:text-[color:var(--fg-placeholder)]"
          />
        </div>
      ) : (
        <div role="tabpanel" id={`${modeIds}-panel-file`} aria-labelledby={`${modeIds}-tab-file`}>
          <label
            htmlFor="update-file"
            className="block text-[13px] font-semibold mb-[8px] text-[color:var(--fg)]"
          >
            {copy.entry.fileLabel}
          </label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const dropped = e.dataTransfer.files[0];
              if (dropped) acceptFile(dropped);
            }}
            className={[
              "text-center rounded-[12px] p-[30px_18px] md:p-[40px] bg-[color:var(--surface-sunken)]",
              dragOver
                ? "[border:1.5px_dashed_var(--accent)]"
                : "[border:1.5px_dashed_var(--border-dashed)] md:hover:[border:1.5px_dashed_var(--accent)] transition-colors",
            ].join(" ")}
          >
            <input
              id="update-file"
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="sr-only"
              aria-describedby={failure ? "update-failure" : undefined}
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                e.target.value = "";
                // The pick stays held until it is used (or refused): on a phone the page can come back before this event.
                if (chosen) acceptFile(chosen);
                else release();
              }}
            />
            <PrimaryButton
              onClick={openPicker}
              className="text-[15px] md:text-[14px] px-[22px] py-[13px] min-h-[44px]"
            >
              {copy.entry.submitFile}
            </PrimaryButton>
            <p className="mt-[14px] font-mono text-[10px] md:text-[11px] tracking-[0.04em] text-[color:var(--fg-faint)]">
              {file ? file.name : copy.entry.fileHint}
            </p>
          </div>
        </div>
      )}

      {failure && (
        <FailureBanner
          failure={failure}
          onAction={() => {
            const kind = failure.kind;
            setFailure(null);
            if (kind === "fileRejected") openPicker();
            if (kind === "noneMatched" || kind === "empty" || kind === "badCsv") {
              setPasteText("");
              setFile(null);
            }
          }}
        />
      )}

      <PrimaryButton
        onClick={compare}
        disabled={!canSubmit}
        className="w-full md:w-auto mt-[16px] text-[15px] md:text-[14px] py-[13px] md:py-0 md:px-[24px] md:h-[44px] min-h-[44px] md:whitespace-nowrap disabled:opacity-50"
      >
        {copy.update.list.submit}
      </PrimaryButton>
      <p className="mt-[10px] mb-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-faint)]">
        {/* The count is the paste's, so it only means anything in paste mode. */}
        <span className="md:hidden">{copy.update.list.reassureMobile}</span>
        <span className="hidden md:inline">
          {mode === "paste" && pasteCount > 0
            ? copy.update.list.reassureCounted(pasteCount)
            : copy.update.list.reassure}
        </span>
      </p>

      <div className="hidden md:grid md:grid-cols-2 md:gap-[24px] md:mt-[26px] md:pt-[20px] md:border-t md:border-[color:var(--border)]">
        <div>
          <p className="font-mono text-[10px] tracking-[0.16em] uppercase mb-[7px] text-[color:var(--fg-faint)]">
            {copy.update.list.aboutHeading}
          </p>
          <p className="text-[13px] leading-[1.6] text-[color:var(--fg-body)]">
            {copy.update.list.about}
          </p>
        </div>
        <div>
          <p className="font-mono text-[10px] tracking-[0.16em] uppercase mb-[7px] text-[color:var(--fg-faint)]">
            {copy.update.list.aboutKeepsHeading}
          </p>
          <p className="text-[13px] leading-[1.6] text-[color:var(--fg-body)]">
            {copy.update.list.aboutKeeps}
          </p>
        </div>
      </div>
    </div>
  );
}

/** The three terminal screens share one construct: a heading, a sentence, and
 *  the ways out. None of them is an error, so none of them is `--danger`. */
function Terminal({
  heading,
  body,
  crown,
  children,
}: {
  heading: string;
  body: string;
  crown?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center p-[16px_18px_24px] md:p-[44px_48px]">
      {crown && <Crown tone="quiet" className="mb-[14px]" />}
      <h2 className="font-display font-bold text-[20px] md:text-[26px] m-0 text-[color:var(--fg)]">
        {heading}
      </h2>
      <p className="mt-[8px] md:max-w-[520px] text-[13.5px] md:text-[15px] leading-[1.6] text-[color:var(--fg-body)]">
        {body}
      </p>
      {/* `self-stretch` on the phone: under the column's `items-center` this row would shrink to
          its widest label, and the buttons' `w-full` would then be that label's width, with no
          side padding to spare (their phone padding is `px-0`, drawn as full-width rows). */}
      <div className="mt-[20px] flex flex-col md:flex-row justify-center gap-[10px] md:gap-[12px] self-stretch md:self-auto">
        {children}
      </div>
    </div>
  );
}

function ParsingBlock() {
  return <Dots heading={copy.parsing.heading} live={copy.parsing.live} />;
}

/** State 17. Its own sentence rather than the parser's: what is happening is a
 *  write, and the transaction is the promise that sentence makes. */
function ApplyingBlock() {
  return (
    <Dots
      heading={copy.update.applying.heading}
      body={copy.update.applying.body}
      live={copy.update.applying.live}
    />
  );
}

function Dots({ heading, body, live }: { heading: string; body?: string; live: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center p-[16px_18px_24px] md:p-[34px_48px]">
      <Crown tone="page" pulse className="mb-[18px] md:mb-[12px]" />
      <h2 className="font-display font-bold text-[17px] md:text-[19px] m-0 text-[color:var(--fg)]">
        {heading}
      </h2>
      {body && (
        <p className="mt-[6px] mb-0 text-[13px] md:text-[14px] leading-[1.6] text-[color:var(--fg-muted)]">
          {body}
        </p>
      )}
      <div role="status" aria-live="polite" className="sr-only">
        {live}
      </div>
    </div>
  );
}

const FAILURE_ACTION: Record<FailureKind, string> = {
  fileRejected: copy.failures.fileRejected.action,
  noneMatched: copy.failures.noneMatched.action,
  empty: copy.failures.empty.action,
  badCsv: copy.failures.badCsv.action,
  unexpected: copy.failures.unexpectedCompare.action,
};

function failureText(failure: Failure): { heading: string; bodyMobile: string; body: string } {
  switch (failure.kind) {
    case "fileRejected":
      return {
        heading: copy.failures.fileRejected.heading,
        bodyMobile: copy.failures.fileRejected.bodyMobile(failure.ext, failure.size),
        body: copy.failures.fileRejected.body(failure.ext, failure.size),
      };
    case "noneMatched":
      return {
        heading: copy.failures.noneMatched.heading,
        bodyMobile: copy.failures.noneMatched.bodyMobile(failure.lineCount),
        body: copy.failures.noneMatched.body(failure.lineCount),
      };
    case "empty":
      return {
        heading: copy.failures.empty.heading,
        bodyMobile: copy.failures.empty.bodyMobile,
        body: copy.failures.empty.body,
      };
    case "badCsv":
      return {
        heading: copy.failures.badCsv.heading,
        bodyMobile: copy.failures.badCsv.bodyMobile(failure.detail),
        body: copy.failures.badCsv.body(failure.detail),
      };
    case "unexpected":
      return {
        heading: copy.failures.unexpectedCompare.heading,
        bodyMobile: copy.failures.unexpectedCompare.bodyMobile(failure.detail),
        body: copy.failures.unexpectedCompare.body(failure.detail),
      };
  }
}

function FailureBanner({ failure, onAction }: { failure: Failure; onAction: () => void }) {
  const { heading, bodyMobile, body } = failureText(failure);
  return (
    <div
      id="update-failure"
      role="alert"
      className="flex items-start gap-[10px] md:gap-[12px] rounded-lg md:rounded-[10px] p-[12px_14px] md:p-[16px_18px] mt-[12px] md:mt-[14px] bg-[color:var(--elevated-hover)] border border-solid border-[color:var(--border-strong)] [border-left:3px_solid_var(--warning)]"
    >
      <span
        aria-hidden
        className="text-[15px] md:text-[17px] leading-[1.3] md:leading-[1.2] text-[color:var(--warning)]"
      >
        ⚠
      </span>
      <div>
        <p className="text-[14px] md:text-[15px] font-semibold leading-[1.4] text-[color:var(--fg)]">
          {heading}
        </p>
        <p className="mt-[5px] md:mt-[6px] text-[12.5px] md:text-[14px] leading-[1.55] md:leading-[1.6] text-[color:var(--fg-body)]">
          <span className="md:hidden">{bodyMobile}</span>
          <span className="hidden md:inline">{body}</span>
        </p>
        <GhostButton
          onClick={onAction}
          className="w-full md:w-auto mt-[14px] text-[14px] md:text-[13px] py-[12px] md:py-[10px] md:px-[20px] min-h-[44px]"
        >
          {FAILURE_ACTION[failure.kind]}
        </GhostButton>
      </div>
    </div>
  );
}
