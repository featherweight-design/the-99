"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { aiUseCopy as c } from "../../lib/copy/ai-use";
import { PendingReporter } from "../shell/pending-reporter";

/** The mark itself, "AI" in a small box: beside a heading, and in the sentence on /ai that says what it means. */
export function AiMark() {
  return <span aria-hidden="true" className="flex h-[17px] w-[20px] items-center justify-center rounded-[4px] border border-solid border-current font-sans text-[10px] font-semibold leading-none tracking-[0.02em]">{c.mark}</span>;
}

/**
 * Says a piece of writing is AI (open sign-up R6). It sits beside a heading, never inside it. A hovering mouse shows what it
 * means and the way to /ai; a press or Enter pins that open, and a press elsewhere, Esc or focus leaving closes it. Not
 * `InfoTip`: that tip closes when focus leaves its button, so a keyboard could never reach the link in it.
 *
 * Only on commander write-ups and Overviews, and once on Where credits work (`tools`), which speaks for the tools: a tool's
 * own result carries no icon (Hugh, 2026-12-22).
 */
export function AiLabel({ tools = false, className = "" }: { tools?: boolean; className?: string }) {
  const words = tools ? c.tools : c.line;
  return <LinkTip testid="ai-label" name={words} words={words} href={c.href} link={c.link} className={className} mark={<AiMark />} />;
}

/** An ⓘ whose tip holds a link. The same tip as `AiLabel`'s, with the ring every other ⓘ in the app has. */
export function InfoLinkTip({ name, words, href, link, className = "" }: { name: string; words: ReactNode; href: string; link: string; className?: string }) {
  return <LinkTip testid="info-link-tip" name={name} words={words} href={href} link={link} className={className} wide
    mark={<span aria-hidden="true" className="flex size-[18px] items-center justify-center rounded-full border border-solid border-[color:var(--fg-faint)] font-mono text-[10.5px]">i</span>} />;
}

function LinkTip({ testid, name, words, href, link, mark, wide = false, className }: { testid: string; name: string; words: ReactNode; href: string; link: string; mark: ReactNode; wide?: boolean; className: string }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hover || pinned;
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLSpanElement>(null);
  const id = useId();
  // Drawn in the browser's top layer, so neither a box that clips what spills out of it (a one-line write-up's) nor a sheet cuts
  // it off. It hangs from the icon, stays 16px inside the screen's right edge, and goes above the icon with no room below.
  useLayoutEffect(() => {
    const el = pop.current;
    if (!open || !el) return;
    el.showPopover?.();
    const place = () => {
      const at = button.current?.getBoundingClientRect();
      if (!at) return;
      const { width, height } = el.getBoundingClientRect();
      el.style.left = `${Math.max(16, Math.min(at.left, document.documentElement.clientWidth - 16 - width))}px`;
      el.style.top = `${at.bottom + height > window.innerHeight && at.top > height ? at.top - height : at.bottom}px`;
    };
    place();
    window.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setPinned(false); };
    // Stopped here, before a dialog's own Esc on `window`: the first Esc closes this panel, the next one the dialog.
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      // Its link is about to go: a keyboard on it goes back to the icon, never to the top of the page.
      if (pop.current?.contains(document.activeElement)) button.current?.focus();
      setPinned(false);
      setHover(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <span
      ref={box}
      data-testid={testid}
      className={`relative inline-flex flex-none align-middle font-sans font-normal normal-case tracking-normal ${className}`}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setHover(false); }}
      onBlur={(e) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setPinned(false); }}
    >
      <button
        ref={button}
        type="button"
        aria-label={name}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => { setPinned(!pinned); if (pinned) setHover(false); }}
        className={`relative inline-flex cursor-pointer items-center rounded-[4px] after:absolute after:-inset-x-[12px] after:-inset-y-[13px] after:content-[''] hover:text-[color:var(--fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] ${open ? "text-[color:var(--fg)]" : "text-[color:var(--fg-muted)]"}`}
      >
        {mark}
      </button>
      {open && (
        // The 8px between the icon and the box is part of it, so the pointer can cross to the link.
        <span id={id} ref={pop} popover="manual" className="fixed inset-auto m-0 overflow-visible border-0 bg-transparent p-0 py-[8px]">
          <span className={(wide ? "w-[300px]" : "w-[250px]") + " block rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)] px-[14px] py-[12px] text-left text-[13px] leading-[1.5] text-[color:var(--fg-body)] shadow-[0_8px_24px_rgba(0,0,0,0.45)]"}>
            {words}
            <Link href={href} className={(wide ? "mt-[4px] " : "") + "block w-fit whitespace-nowrap text-[color:var(--accent-text)] underline underline-offset-2"}>{link}<PendingReporter href={href} /></Link>
          </span>
        </span>
      )}
    </span>
  );
}
