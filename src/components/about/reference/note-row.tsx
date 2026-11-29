"use client";

import { useState } from "react";
import { creatorNoteCopy as copy } from "../../../lib/copy/discovery";
import { CreatorFace } from "./creator-face";
import { NoteDialog } from "./creator-note";

// About's row for the creator note (discovery R4, board `Note`, art `about-p` / `about-d`): under the index line and above
// the six tiles, in the shape of the Report row. Hugh's face, the title over its line, and `Read it` at the right, which
// opens the note over About.
export function NoteRow() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div
        data-about-note
        className="mx-[16px] mt-[16px] flex items-center gap-[12px] rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] py-[12px] pl-[14px] pr-[6px] md:mx-0 md:mt-[22px] md:max-w-[560px]"
      >
        <CreatorFace className="h-[40px] w-[40px] rounded-[10px] border border-solid border-[color:var(--border-strong)]" />
        <span className="flex-1 text-[13.5px] leading-[1.45] text-[color:var(--fg-body)] [text-wrap:pretty]">
          <b className="block font-semibold text-[color:var(--fg)]">{copy.title}</b>
          {copy.row.line}
        </span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-[44px] cursor-pointer items-center whitespace-nowrap border-0 bg-transparent px-[10px] text-[13.5px] font-semibold text-[color:var(--accent-text)] hover:underline"
        >
          {copy.row.press}
        </button>
      </div>
      {open && <NoteDialog onClose={() => setOpen(false)} />}
    </>
  );
}
