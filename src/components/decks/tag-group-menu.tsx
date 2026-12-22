"use client";
// A tag group's ⋮ (per-deck card tags T7), at the end of its head under By tag: the card ⋮ menu's panel and sheet, two
// rows. Rename tag opens a step (the deck menu's Rename: one field, Save and Cancel); Save is Instant, the group takes
// its new name at the press, and a rename onto a tag the deck already has merges the two. Delete tag is Instant: the
// tag comes off every card in the frame of the press and its group goes, so the page's toast says it, with Undo (W4).
// Deleting a tag never touches a card: the cards stay in the deck.

import { useState } from "react";
import { CardMenu } from "./card-menu";
import { TextField } from "../ui/text-field";
import { PrimaryButton } from "../ui/button";
import { deckCardTagsCopy as copy } from "../../lib/copy/deck-card-tags";
import { normalizeTag } from "../../lib/decks/card-tag-rules";
import { MutationError } from "../ui/mutation-error";
import { useDeckCardTags } from "./deck-card-tags-handle";
import { capTag } from "./deck-card-tags-step";

function RenameTag({ tag, sheet, onDone }: { tag: string; sheet: boolean; onDone: () => void }) {
  const tags = useDeckCardTags();
  const [value, setValue] = useState(tag);
  const [empty, setEmpty] = useState(false);
  const save = () => {
    // Typed: the words stay and the line goes under the field (W2).
    if (!normalizeTag(value)) {
      setEmpty(true);
      return;
    }
    tags?.rename(tag, value);
    onDone();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onClick={(e) => e.stopPropagation()}
      className={sheet ? "flex grow flex-col px-[6px] pt-[8px]" : "flex flex-col gap-[8px] p-[12px]"}
    >
      {sheet ? <label className="block font-mono text-[11px] leading-none tracking-[0.12em] text-[color:var(--fg-faint)] uppercase">{copy.renameField}</label> : null}
      <TextField
        autoFocus
        value={value}
        onChange={(e) => {
          setValue(capTag(e.target.value));
          setEmpty(false);
        }}
        aria-label={copy.renameField}
        className={sheet
          ? "mt-[8px] h-[48px] w-full rounded-[10px] px-[14px] text-[16px] font-sans bg-[color:var(--bg)]"
          : "w-full rounded-[6px] px-[10px] py-[7px] text-[16px] [@media(pointer:fine)]:text-[13px] font-sans bg-[color:var(--bg)]"}
      />
      {empty ? <MutationError message={copy.emptyField} /> : null}
      <div className={sheet ? "mt-auto flex gap-[10px] pt-[14px]" : "flex gap-[8px]"}>
        {sheet ? (
          <>
            <button type="button" onClick={onDone} className="h-[48px] flex-1 cursor-pointer rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-transparent font-sans text-[15px] font-medium text-[color:var(--fg)]">{copy.cancel}</button>
            <PrimaryButton type="submit" disabled={!value.trim()} className="h-[48px] flex-1 rounded-[10px] text-[15px] font-medium">{copy.save}</PrimaryButton>
          </>
        ) : (
          <>
            <PrimaryButton type="submit" disabled={!value.trim()} className="flex-1 rounded-[6px] py-[7px] text-[13px]">{copy.save}</PrimaryButton>
            <button type="button" onClick={onDone} className="cursor-pointer rounded-[6px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[12px] py-[7px] font-sans text-[13px] text-[color:var(--fg-muted)]">{copy.cancel}</button>
          </>
        )}
      </div>
    </form>
  );
}

export function TagGroupMenu({ tag }: { tag: string }) {
  const tags = useDeckCardTags();
  if (!tags) return null;
  const n = tags.all.find((t) => t.tag === tag)?.n ?? 0;
  return (
    <CardMenu
      name={tag}
      typeLine={copy.groupTypeLine(n)}
      label={copy.groupMenu(tag)}
      place="head"
      items={[
        { key: "rename", label: copy.rename, onPress: () => {}, step: { title: copy.rename, render: (sheet, close) => <RenameTag tag={tag} sheet={sheet} onDone={close} /> } },
        { key: "delete", label: copy.remove, danger: true, onPress: () => tags.remove(tag) },
      ]}
    />
  );
}
