// Pieces every letter from Hugh draws (creator note, tester note, launch note): the italic ink, and the foot with the
// signature and the paw.

import type { ReactNode } from "react";
import { noteSignatureFont } from "./note-signature-font";

export const ITALIC = "font-medium italic text-[color:var(--fg)]";

/** The letter's foot: the sign-off, the name in pen script over one tapered stroke, and the paw. `children` sit under the name. */
export function NoteSignature({ signOff, name, children }: { signOff?: string; name?: string; children?: ReactNode }) {
  return (
    <div className="mt-[18px] flex items-end justify-between gap-[12px]">
      <div>
        <p className="m-0 italic">{signOff}</p>
        <div className="relative pb-[4px] pl-[4px]">
          <p data-note-signature className={`${noteSignatureFont.className} m-0 text-[70px] leading-[1] text-[color:var(--fg)]`}>
            {name}
          </p>
          <svg aria-hidden width="150" height="14" viewBox="0 0 150 14" fill="var(--accent)" className="absolute bottom-[4px] left-0">
            <path d="M2 11.5C38 5.2 92 2.6 148 5.2 94 4.6 42 7.4 2 11.5Z" />
          </svg>
        </div>
        {children}
      </div>
      <Paw />
    </div>
  );
}

function Paw() {
  return (
    <svg
      aria-hidden
      width="42"
      height="42"
      viewBox="0 0 64 64"
      fill="var(--accent)"
      className="mb-[6px] flex-none opacity-[0.85]"
      style={{ transform: "rotate(-14deg)" }}
    >
      <path d="M32 30c7.5 0 11.2 6.2 15.6 11.2 3.8 4.3 3.4 11.6-3 13.3-4.6 1.2-7.9-1.9-12.6-1.9s-8 3.1-12.6 1.9c-6.4-1.7-6.8-9-3-13.3C20.8 36.2 24.5 30 32 30Z" />
      <path d="M23.2 5.5c4.2-.6 7.3 4.3 7.5 10 .2 5.3-1.9 9.6-5.5 10-3.8.4-7.3-3.5-8-9-.7-5.4 2-10.4 6-11Z" />
      <path d="M40.8 5.5c-4.2-.6-7.3 4.3-7.5 10-.2 5.3 1.9 9.6 5.5 10 3.8.4 7.3-3.5 8-9 .7-5.4-2-10.4-6-11Z" />
      <path d="M8.2 20.5c3.7-1.5 7.8 1.7 9.7 6.5 1.9 4.9.9 9.6-2.6 10.9-3.5 1.2-7.6-1.6-9.5-6.3-1.9-4.8-1.1-9.7 2.4-11.1Z" />
      <path d="M55.8 20.5c-3.7-1.5-7.8 1.7-9.7 6.5-1.9 4.9-.9 9.6 2.6 10.9 3.5 1.2 7.6-1.6 9.5-6.3 1.9-4.8 1.1-9.7-2.4-11.1Z" />
    </svg>
  );
}
