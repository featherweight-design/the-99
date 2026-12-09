"use client";

/**
 * The Shopping limit line (swap tools, ruling 4): `Marking cards over $10 · default · 4 over`. A
 * sibling of `PriceStrip` rather than a child, because the strip returns null when there is no price
 * provenance and the limit must still show (a deck with no price feed marks nothing, and says so).
 *
 * The figure is a button that swaps in a `$` field with Save and cancel. A deck that has not set a
 * limit shows the `default` chip; one that has shows `reset to $10` in its place. Draws nothing outside
 * a deck page (no swap tools' provider), or when the Shopping list is empty.
 */
import { useId, useState, useTransition, type FormEvent } from "react";

import { swapToolsCopy as copy } from "../../lib/copy/swap-tools";
import { setShoppingLimitAction } from "../../lib/swaps/actions";
import { useSwapTools } from "../../lib/swaps/context";
import { DEFAULT_LIMIT_CENTS, formatLimit, parseLimitDollars } from "../../lib/swaps/limit";
import { AFFIX_FOCUS, AFFIX_INPUT } from "../ui/text-field";
import { held, waiting } from "../ui/pending-mark";

export function StandInLimit({
  shoppingCount,
  overCount,
  countInBox = false,
  open = false,
  onClose,
  inCell = false,
}: {
  shoppingCount: number;
  overCount: number;
  /** The To buy box draws the count and the `Change the $N mark` link; this draws the editor alone, under the box, while `open`. */
  countInBox?: boolean;
  open?: boolean;
  onClose?: () => void;
  /** 8.4 R3: drawn inside the To buy box's Price limit cell, in place of the button that opened it (Hugh, 2026-12-02: edit in place). */
  inCell?: boolean;
}) {
  const tools = useSwapTools();
  const [editingOwn, setEditing] = useState(false);
  // Null until typed: the field then reads the current limit, so opening the editor needs no effect to seed it.
  const [draftText, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [pending, startTransition] = useTransition();
  const errorId = useId();

  if (!tools || shoppingCount === 0) return null;
  // The box edits in its own Price limit cell now; the line under the box is only for a deck the box does not draw.
  if (countInBox && !inCell) return null;
  const figure = formatLimit(tools.limitCents);
  // With the box drawing the figure, the line is the editor and nothing else, shown while the box's link has it open.
  const editing = countInBox ? open : editingOwn;
  const draft = draftText ?? String(tools.limitCents / 100);
  const stopEditing = () => {
    setEditing(false);
    setDraft(null);
    onClose?.();
  };

  const save = (cents: number | null) => {
    if (pending) return;
    // The editor closes at once, outside the transition: state set inside an async action waits for the action to end.
    stopEditing();
    startTransition(async () => {
      // The figure and the over-count read the context, so every surface draws the new limit now.
      tools.setLimitOptimistic(cents);
      const { ok } = await setShoppingLimitAction(tools.deckId, cents);
      if (ok) setAnnouncement(copy.announce.limitSaved(formatLimit(cents ?? DEFAULT_LIMIT_CENTS)));
      // A refused save drops the figure back by itself and the editor comes back. The own-editor line keeps what was
      // typed; the box's cell remounts the editor, which reads the stored limit.
      else {
        if (countInBox) onClose?.();
        else setEditing(true);
        setDraft(cents === null ? null : String(cents / 100));
      }
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cents = parseLimitDollars(draft);
    if (cents === null) {
      setInvalid(true);
      return;
    }
    save(cents);
  };

  const quiet = "inline-flex items-center min-h-[44px] md:min-h-0 font-mono text-[10.5px] underline underline-offset-2 bg-transparent border-none cursor-pointer";

  return (
    <div
      data-testid="stand-in-limit"
      className={inCell ? "mt-[8px] flex flex-col" : "flex flex-col gap-0 md:gap-[4px] mt-[4px] md:mt-[10px] px-[2px] pb-[2px] md:px-[4px] md:pb-0"}
    >
      {countInBox && !open ? null : (
      <form onSubmit={submit} className="flex flex-wrap items-center gap-[8px] min-h-[44px] md:min-h-[30px]">
        {inCell ? null : <span className="text-[12.5px]" style={{ color: "var(--fg-body)" }}>{copy.limit.lead}</span>}
        {editing ? (
          <>
            <label
              className={`inline-flex items-center gap-[4px] h-[40px] md:h-[30px] px-[9px] rounded-[7px] font-mono text-[13px] ${AFFIX_FOCUS}`}
              style={{ border: "1px solid var(--accent)", background: "var(--bg)" }}
            >
              <span aria-hidden style={{ color: "var(--fg-faint)" }}>$</span>
              <input
                autoFocus
                inputMode="numeric"
                aria-label={copy.limit.fieldAria}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? errorId : undefined}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setInvalid(false);
                }}
                // 16px keeps iOS Safari from zooming the page on focus; the drawn text is 13px.
                className={`w-[7ch] ${AFFIX_INPUT} p-0 text-[16px] [@media(pointer:fine)]:md:text-[13px] caret-[color:var(--accent)]`}
                style={{ color: "var(--fg)" }}
              />
            </label>
            <button
              type="submit"
              {...waiting(pending)}
              className="inline-flex items-center h-[40px] md:h-[28px] px-[12px] rounded-[8px] md:rounded-[7px] text-[13px] md:text-[12.5px] font-semibold bg-transparent cursor-pointer aria-disabled:cursor-default border border-solid border-[color:var(--accent)] text-[color:var(--accent-text)]"
            >
              {copy.limit.save}
            </button>
            <button
              type="button"
              onClick={() => {
                setInvalid(false);
                stopEditing();
              }}
              className="inline-flex items-center min-h-[44px] md:min-h-0 px-[6px] text-[13px] md:text-[12.5px] bg-transparent border-none cursor-pointer text-[color:var(--fg-muted)]"
            >
              {copy.limit.cancel}
            </button>
            {countInBox && tools.storedLimitCents !== null ? (
              <button
                type="button"
                {...held(pending)}
                onClick={() => save(null)}
                className={`${quiet} px-[4px] md:px-0 text-[color:var(--fg-faint)] decoration-[color:var(--border-strong)]`}
              >
                {copy.limit.reset(formatLimit(DEFAULT_LIMIT_CENTS))}
              </button>
            ) : null}
          </>
        ) : (
          <>
            <button
              type="button"
              aria-label={copy.limit.editAria(figure)}
              onClick={() => {
                setDraft(String(tools.limitCents / 100));
                setEditing(true);
              }}
              className="inline-flex items-center min-h-[44px] md:min-h-0 leading-[44px] md:leading-[1.4] font-mono text-[13.5px] font-semibold bg-transparent border-0 p-0 cursor-pointer text-[color:var(--fg)] underline decoration-dotted decoration-[color:var(--accent)] underline-offset-[3px] md:no-underline md:border-b md:border-b-[color:var(--accent)] md:border-dotted md:border-[color:var(--accent)]"
            >
              {figure}
            </button>
            {tools.storedLimitCents === null ? (
              <span
                className="font-mono text-[9px] tracking-[0.1em] uppercase rounded-full px-[7px] py-[2px]"
                style={{ color: "var(--fg-faint)", border: "1px solid var(--border-strong)" }}
              >
                {copy.limit.defaultChip}
              </span>
            ) : (
              <button
                type="button"
                {...held(pending)}
                onClick={() => save(null)}
                className={`${quiet} px-[4px] md:px-0 text-[color:var(--fg-faint)] decoration-[color:var(--border-strong)]`}
              >
                {copy.limit.reset(formatLimit(DEFAULT_LIMIT_CENTS))}
              </button>
            )}
          </>
        )}
        {/* The separator travels with the count in one item, so a wrap never leaves it dangling
            at the end of the first line (the phone's editing state wraps here). */}
        {countInBox ? null : (
          <span className="inline-flex items-center gap-[8px] font-mono text-[11px] whitespace-nowrap" style={{ color: "var(--fg-muted)" }}>
            <span aria-hidden style={{ color: "var(--border-strong)" }}>·</span>
            {overCount > 0 ? copy.limit.overCount(overCount) : copy.limit.noneOver(figure)}
          </span>
        )}
      </form>
      )}
      {invalid ? (
        <p id={errorId} role="alert" className="m-0 font-mono text-[10px]" style={{ color: "var(--warning)" }}>
          {copy.limit.invalid}
        </p>
      ) : null}
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>
    </div>
  );
}
