"use client";

import { useRef } from "react";
import { countCharacters } from "../../lib/text/count-characters";
import { deckDescriptionCopy } from "../../lib/copy/deck-description";
import { plainText } from "../../lib/decks/notes-body";
import { NOTES_TAGS_MAX } from "../../lib/tuning/limits";
import { useAutoGrow } from "../../lib/ui/use-auto-grow";
import { CardTagList } from "../cards/card-tag-picker";
import { TagHelpRow } from "../cards/tag-help-row";
import { TaggedBox } from "../cards/tagged-box";
import { useTaggedField } from "../cards/use-tagged-field";
import { useDeckRowWiring, useReportMissingWiring } from "./deck-row-wiring";
import { MutationError } from "../ui/mutation-error";

/** What the field asks and how much it takes. The default is the deck's description; "How does this deck win?" passes its own. */
export type DescriptionAsk = { label: string; help: string; placeholder: string; maxLength: number; warnAt: number };

/**
 * The empty-state description field (STATES-deck-description.md §1), between the second
 * paragraph and Analyze. CONTROLLED — `AnalysisEmpty` owns the value and the save, because the
 * press needs the field's latest text to await its own save before it reads (engineering note
 * 1): a field with its own local state could not hand that value to a sibling button reliably.
 *
 * It takes the `[[` card tag (card-tags plan, PR 3): `value` is the BODY, with a tag as `[[id|Name]]`, and the server
 * stores each tag as the catalog's name in plain words. The counter counts what is drawn.
 *
 * The textarea sits in a TaggedBox: the `[[ ]]` key, its words and the always-drawn counter are the frame's foot, so
 * the help line below the frame never reflows as the count grows a digit.
 */
const noSearch = async () => null;

export function DeckDescriptionField({
  value,
  onChange,
  onBlur,
  saving,
  refused,
  ask: copy = deckDescriptionCopy.description,
  inBox = false,
  focus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Blur saves (STATES §1, state 3) — the press saves through the same path, in the caller. */
  onBlur: () => void;
  saving: boolean;
  refused: string | null;
  ask?: DescriptionAsk;
  /** Drawn in the full Overview's section ("Did we miss something?"): a plain label and no margin of its own. */
  inBox?: boolean;
  /** Opened by a press, so it takes the focus. */
  focus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const wiring = useDeckRowWiring();
  useReportMissingWiring("DeckDescriptionField", wiring === null);
  const search = wiring?.searchDescriptionCards ?? noSearch;
  const { field, picker } = useTaggedField({ value, onChange, search, max: copy.maxLength, maxTags: NOTES_TAGS_MAX, field: ref, disabled: saving });
  const n = countCharacters(plainText(value));
  // The box grows with its words (Tag-Places a): two rows was a floor, never a ceiling.
  useAutoGrow(ref, field.text);
  return (
    <div className={`flex flex-col ${inBox ? "gap-[10px]" : "mt-[14px] gap-[6px] md:mt-[16px]"}`}>
      <TagHelpRow htmlFor="deck-description-field" label={copy.label} infoId="deck-description-field-info" help={deckDescriptionCopy.notes.tagHelp} plain={inBox} />
      <div className="relative">
        <TaggedBox onInsert={picker.insertTag} open={picker.open} count={n} max={copy.maxLength} warnAt={copy.warnAt}>
          <textarea
            ref={ref}
            id="deck-description-field"
            autoFocus={focus}
            value={field.text}
            {...picker.fieldProps}
            aria-describedby="deck-description-field-info"
            onBlur={onBlur}
            onChange={(e) => picker.typed(e.target.value, e.target.selectionStart)}
            onKeyDown={(e) => {
              // The list owns Escape while it is open: it closes the list, not the sheet the field stands in (the dialog hook listens on `window`).
              if (picker.onKeyDown(e) && e.key === "Escape") e.stopPropagation();
            }}
            readOnly={saving}
            rows={2}
            placeholder={copy.placeholder}
            // No `aria-label`: the visible `<label htmlFor>` above already names this field, and an
            // aria-label would override it with different words a voice-control user can't see.
            // 16px below `md`: iOS Safari zooms the viewport on focusing any input under 16px, and
            // this field is shared at both widths (pre-open review) — `md:text-[13.5px]` is the
            // desktop size the retired single-field editor used. The frame's accent edge (focus-within)
            // is the focus mark here, so the field draws no outline of its own.
            className="w-full resize-none overflow-hidden bg-transparent font-sans text-[16px] leading-[1.5] outline-none [@media(pointer:fine)]:md:text-[13.5px]"
            style={{ padding: "10px 12px 4px", color: "var(--fg)", minHeight: 72 }}
          />
        </TaggedBox>
        {picker.open && <CardTagList {...picker.list} />}
      </div>
      <p className="m-0 text-[12px] leading-[1.5]" style={{ color: inBox ? "var(--fg-muted)" : "var(--fg-faint)" }}>{copy.help}</p>
      {refused ? <MutationError message={refused} /> : null}
    </div>
  );
}
