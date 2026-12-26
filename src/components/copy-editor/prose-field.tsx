"use client";
// The editor's box for a whole piece (a feature post's note): a plain writing box that grows with its words, where Return works
// and paragraphs can be added, joined or dropped. It holds no fill-ins, so `fill-field.tsx`'s chips are not needed here.
import { useLayoutEffect, useRef } from "react";

export function ProseField({ value, onChange, invalid, label }: { value: string; onChange: (next: string) => void; invalid: boolean; label: string }) {
  const box = useRef<HTMLTextAreaElement>(null);
  // As tall as its words, up to the half screen the class allows; past that it scrolls.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <textarea
      ref={box}
      aria-label={label}
      aria-invalid={invalid}
      spellCheck
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`block max-h-[50dvh] min-h-[160px] w-full resize-none overflow-y-auto rounded-[10px] border bg-[color:var(--surface)] px-3 py-[10px] text-[16px] leading-[1.5] text-[color:var(--fg)] outline-none focus:ring-2 [@media(pointer:fine)]:md:text-[15px] ${
        invalid ? "border-[color:var(--danger)] focus:ring-[color:var(--danger)]" : "border-[color:var(--border-strong)] focus:ring-[color:var(--accent)]"
      }`}
    />
  );
}
