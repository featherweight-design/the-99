"use client";

// What a hidden commander's row becomes on For you and Discover (design_handoff_the99_hide_commander README §2, the
// Undo board): the deck builder's Undo row (`UndoShell`), across the list's width, *{name} hidden* and **Undo**. No
// toast and no timer. Phone: 48px, 14px in; desktop: 44px, 16px in (`.urow`).

import type { Ref } from "react";
import { UndoShell } from "../ui/undo-row";
import { MutationError } from "../ui/mutation-error";
import { hideCommanderCopy } from "../../lib/copy/commander-explained";
import { addPanelCopy } from "../../lib/copy/decks-builder";

// A refused undo: the app's one error line under the row (error placement W3, MutationError's --warning), the Hidden
// list's Undo row too. README §2 drew it in --danger before the Dec 5 error-placement ruling.
function commanderUndoRefusedLine(message: string) {
  return <MutationError message={message} />;
}

/** The commander Undo row's shell, the Hidden list's too (the board draws both as `.urow`). */
const COMMANDER_UNDO_SHELL = "flex items-center gap-[12px] min-h-[48px] px-[14px] rounded-[8px] sm:min-h-[44px] sm:px-[16px]";

/** What the row says. A hide's by default (*{name} hidden*, its whole `label`); the Hidden list's Unhide hands only
    where it went (`destination`, *back in For you*), and the row draws the name and it, so both draw one row. */
export type CommanderUndoCopy = {
  actionAria: (name: string) => string;
  /** The line under the row once the undo is refused. */
  refused: string;
} & (
  | { label: (name: string) => string; destination?: never }
  /** The label's end after the name: the row keeps it whole on one line and wraps a long name before it rather than
      cutting the label off. */
  | { destination: string; label?: never }
);

export function CommanderUndoRow({
  name,
  refused,
  onUndo,
  undoRef,
  frameRef,
  copy = hideCommanderCopy.undoRow,
}: {
  name: string;
  /** The undo was refused: no button, and the line under the row. */
  refused: boolean;
  onUndo: () => void;
  undoRef?: Ref<HTMLButtonElement>;
  frameRef?: Ref<HTMLDivElement>;
  copy?: CommanderUndoCopy;
}) {
  return (
    <UndoShell
      marks={{ "data-commander-undo-row": "" }}
      shell={COMMANDER_UNDO_SHELL}
      label={
        copy.destination !== undefined ? (
          <>
            {name} <span className="whitespace-nowrap">{copy.destination}</span>
          </>
        ) : (
          copy.label(name)
        )
      }
      wrap={copy.destination !== undefined}
      action={addPanelCopy.undo.action}
      actionAria={copy.actionAria(name)}
      onUndo={onUndo}
      error={refused ? copy.refused : null}
      undoRef={undoRef}
      frameRef={frameRef}
      errorLine={commanderUndoRefusedLine}
    />
  );
}
