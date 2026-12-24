"use client";

import { useId, useRef } from "react";
import { renameCopy } from "../../lib/copy/decks-builder";
import { PrimaryButton } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useDeckRename } from "./use-deck-rename";
import { DECK_NAME_MAX } from "../../lib/decks/deck-name";
import { held, waiting } from "../ui/pending-mark";
import { SteadyLabel } from "../ui/steady-label";

interface RenameFormProps {
  deckId: string;
  currentName: string;
  onDone: () => void;
  /**
   * In the deck menu's phone sheet (decks addendum `addendum-phone-menu-sheet`, P6): a visible `Deck name` label over a
   * 48px field at 16px, and Cancel then Save, side by side at 48px.
   */
  sheet?: boolean;
  /** The sheet's Cancel: back to the menu's rows, as Delete's Keep it is, rather than closing the sheet (`onDone`). */
  onCancel?: () => void;
}

/**
 * Inline rename form — the DeckCardOverflow menu's stacked layout. The builder
 * spine renders the same behaviour in its own two layouts; all three share
 * `useDeckRename`.
 *
 * No `onBlur`. Blur-commit is a ruling about the deck header's title-in-place,
 * not about this form, and wiring it here would double-submit: blur lands before
 * the Save button's click.
 */
export function RenameForm({ deckId, currentName, onDone, sheet = false, onCancel }: RenameFormProps) {
  const { value, setValue, error, isPending, canSubmit, commit, cancel, onKeyDown } = useDeckRename(
    deckId,
    currentName,
    onDone,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();

  if (sheet) {
    const status = isPending ? renameCopy.saving : error ? renameCopy.retry : renameCopy.save;
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          commit();
        }}
        className="flex grow flex-col px-[6px] pt-[8px]"
      >
        <label htmlFor={fieldId} className="block font-mono text-[11px] leading-none tracking-[0.12em] text-[color:var(--fg-faint)] uppercase">
          {renameCopy.fieldAria}
        </label>
        <TextField
          ref={inputRef}
          id={fieldId}
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={DECK_NAME_MAX}
          readOnly={isPending}
          className="mt-[8px] h-[48px] w-full rounded-[10px] px-[14px] text-[16px] font-sans bg-[color:var(--bg)]"
        />
        {error && (
          <p className="mt-[8px] mb-0 font-mono text-[11px]" style={{ color: "var(--critical-fg)" }}>
            {error}
          </p>
        )}
        <div className="mt-auto flex gap-[10px] pt-[14px]">
          <button
            type="button"
            onClick={() => { if (!isPending) (onCancel ?? cancel)(); }}
            onMouseDown={(e) => e.preventDefault()}
            {...held(isPending)}
            className="h-[48px] flex-1 rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-transparent font-sans text-[15px] font-medium text-[color:var(--fg)]"
            style={{ cursor: isPending ? "default" : "pointer" }}
          >
            {renameCopy.cancel}
          </button>
          <PrimaryButton type="submit" disabled={!canSubmit} {...waiting(isPending)} className="h-[48px] flex-1 rounded-[10px] text-[15px] font-medium">
            <SteadyLabel hold={[renameCopy.saving, renameCopy.retry, renameCopy.save]}>{status}</SteadyLabel>
          </PrimaryButton>
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        commit();
      }}
      className="flex flex-col gap-[8px]"
    >
      <TextField
        ref={inputRef}
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        maxLength={DECK_NAME_MAX}
        // readOnly, never disabled: a disabled input blurs, and the header's
        // layout commits on blur.
        readOnly={isPending}
        aria-label={renameCopy.fieldAria}
        className="w-full rounded-[6px] px-[10px] py-[7px] text-[16px] [@media(pointer:fine)]:text-[13px] font-sans bg-[color:var(--bg)]"
      />
      {error && (
        <p className="font-mono text-[11px]" style={{ color: "var(--critical-fg)" }}>
          {error}
        </p>
      )}
      <div className="flex gap-[8px]">
        {/* §rename-form — Save: PRIMARY submit — rounded-[6px] overrides primitive's rounded-lg */}
        <PrimaryButton
          type="submit"
          disabled={!canSubmit}
          {...waiting(isPending)}
          className="flex-1 rounded-[6px] py-[7px] text-[13px]"
        >
          <SteadyLabel hold={[renameCopy.saving, renameCopy.retry, renameCopy.save]}>{isPending ? renameCopy.saving : error ? renameCopy.retry : renameCopy.save}</SteadyLabel>
        </PrimaryButton>
        <button
          type="button"
          onClick={() => { if (!isPending) cancel(); }}
          // Guards the blur-then-click order the header's layout depends on.
          onMouseDown={(e) => e.preventDefault()}
          {...held(isPending)}
          className="rounded-[6px] px-[12px] py-[7px] text-[13px] font-sans transition-colors bg-transparent border border-[color:var(--border-strong)] text-[color:var(--fg-muted)]"
          style={{ cursor: isPending ? "default" : "pointer" }}
        >
          {renameCopy.cancel}
        </button>
      </div>
    </form>
  );
}
