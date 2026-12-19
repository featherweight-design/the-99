"use client";

// Public deck link R1 (design round 2026-12-17): the deck ⋯ menu's Share a link step. One checkbox, the same square box the
// menu's Hidden from friends row draws, decides whether the deck has a public link. Selecting is Instant: the token is minted
// in the browser and the link shows within a frame; the action stores it, and a refusal clears it and says so under the
// row (W1: pressed in a menu panel or sheet, the line is in it). Deselecting deletes the token, so every copy of the old
// link answers the public not-found; selecting it again mints a new one. The field and Copy are the friend link sheet's
// (`friend-link-sheet.tsx` OwnLink), and on a phone with the share sheet, Share leads as it does there.

import { useEffect, useRef, useState } from "react";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import { publicDeckPath } from "../../lib/decks/public-link-token";
import { MutationError } from "../ui/mutation-error";

const c = publicDeckCopy.step;
const COPIED_MS = 2000;

/** The link a token opens, on this deployment's own origin. */
export function publicDeckUrl(token: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}${publicDeckPath(token)}`;
}

/** A keyboard ring on the drawn shape (focus rule F3): the box, the button, the words. Never on a pointer press. */
const RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]";
const RING_IN = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--accent)]";

const KICK = "m-0 shrink-0 px-[13px] pt-[10px] pb-[6px] font-mono text-[10px] tracking-[0.14em] text-[color:var(--fg-faint)] uppercase";
const BOX = "ml-auto flex flex-none items-center justify-center border-[1.5px] border-solid font-bold leading-none text-[color:var(--bg)]";

export function ShareMode({
  token,
  onChange,
  sheet = false,
  failed = null,
}: {
  /** The deck's live token, or null with no link. Already the optimistic value: the menu owns the write. */
  token: string | null;
  onChange: (on: boolean) => void;
  sheet?: boolean;
  /** The last refusal, drawn under the row until the next press. */
  failed?: "on" | "off" | null;
}) {
  const on = token !== null;
  const url = token ? publicDeckUrl(token) : "";
  const [copied, setCopied] = useState(false);
  // Copy refused (as on the friend link, `OwnLink`): the field shows for a long press, and Copied is never drawn.
  const [manual, setManual] = useState(false);
  // Read once at mount, as the friend link sheet does: the menu only ever opens in the browser.
  const [canShare] = useState(() => typeof navigator !== "undefined" && typeof navigator.share === "function");
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    row.current?.focus();
  }, []);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // silent-catch: expected: refusal. The field is shown for a long press, as the friend link's is.
      setManual(true);
    }
  }

  const share = sheet && canShare;
  const hideField = share && !manual;
  const pad = sheet ? "px-[6px]" : "px-[13px]";
  return (
    <div data-share-step className={`flex min-h-0 flex-col ${sheet ? "pb-[8px]" : "pb-[12px]"}`}>
      {sheet ? null : <p className={KICK}>{c.heading}</p>}
      <div className={`flex flex-col gap-[4px] ${pad} ${sheet ? "pt-[2px] pb-[10px]" : "pb-[8px]"}`}>
        <p className={`m-0 leading-[1.5] text-[color:var(--fg-body)] ${sheet ? "text-[14px]" : "text-[12.5px]"}`}>{c.lead} {c.shows}</p>
        <p className={`m-0 leading-[1.5] text-[color:var(--fg-muted)] ${sheet ? "text-[13px]" : "text-[12px]"}`}>{c.hides}</p>
      </div>
      <button
        ref={row}
        type="button"
        role="checkbox"
        aria-checked={on}
        data-share-toggle={on ? "on" : "off"}
        onClick={() => onChange(!on)}
        className={
          sheet
            ? `flex min-h-[50px] w-full cursor-pointer items-center gap-[12px] border-x-0 border-b-0 border-t border-solid border-t-[color:var(--border)] bg-transparent px-[6px] text-left font-sans text-[15px] leading-[20px] text-[color:var(--fg)] ${RING_IN}`
            : `flex min-h-[38px] w-full cursor-pointer items-center gap-[10px] border-x-0 border-b-0 border-t border-solid border-t-[color:var(--elevated)] bg-transparent px-[13px] py-[7px] text-left font-sans text-[13px] text-[color:var(--fg)] hover:bg-[color:var(--elevated)] pointer-coarse:min-h-[44px] pointer-coarse:text-[14px] ${RING_IN}`
        }
      >
        <span className="flex min-w-0 flex-col gap-[1px]">
          <span className="truncate">{c.toggle}</span>
          {on ? null : <span className={`font-mono text-[color:var(--fg-faint)] ${sheet ? "text-[11px]" : "text-[10.5px]"}`}>{c.toggleLine}</span>}
        </span>
        <span
          aria-hidden
          className={`${BOX} ${sheet ? "h-[20px] w-[20px] rounded-[5px] text-[13px]" : "h-[16px] w-[16px] rounded-[4px] text-[11px]"} ${on ? "border-[color:var(--accent)] bg-[color:var(--accent)]" : "border-[color:var(--border-dashed)] bg-transparent"}`}
        >
          {on ? "✓" : null}
        </span>
      </button>
      {failed ? <div className={pad}><MutationError message={failed === "on" ? c.failedOn : c.failedOff} /></div> : null}

      {on ? (
        <div data-share-link className={`flex flex-col ${pad} ${sheet ? "gap-[8px] pt-[6px]" : "gap-[8px] pt-[4px]"}`}>
          {share ? (
            <button type="button" onClick={() => navigator.share?.({ url }).catch(() => { /* silent-catch: expected: abort */ })} className={`flex h-[48px] w-full cursor-pointer items-center justify-center gap-[8px] rounded-[8px] border-0 bg-[color:var(--accent)] font-sans text-[15px] font-semibold text-[color:var(--bg)] ${RING}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4" /><path d="M5 12v7a1 1 0 001 1h12a1 1 0 001-1v-7" /></svg>
              {c.share}
            </button>
          ) : null}
          <div className={`flex gap-[8px] ${share ? "flex-col" : ""}`}>
            <input
              readOnly
              value={url}
              aria-label={c.linkAria}
              onFocus={(e) => e.currentTarget.select()}
              className={`min-w-0 flex-1 rounded-[6px] bg-[color:var(--surface-sunken)] px-[10px] font-mono text-[color:var(--fg-body)] [border:1px_solid_var(--border-strong)] ${sheet ? "h-[44px] text-[16px] [@media(pointer:fine)]:text-[12.5px]" : "h-[34px] text-[11.5px]"} ${hideField ? "hidden" : ""} ${RING_IN}`}
            />
            <button
              type="button"
              onClick={copy}
              className={`flex-none cursor-pointer rounded-[6px] font-sans font-semibold ${RING} ${sheet ? "h-[44px] px-[16px] text-[14px]" : "h-[34px] px-[12px] text-[12.5px]"} ${share ? "w-full font-medium" : ""} ${
                copied
                  ? "bg-[color:var(--elevated)] text-[color:var(--success)] [border:1px_solid_var(--border-strong)]"
                  : share
                    ? "bg-transparent text-[color:var(--fg)] [border:1px_solid_var(--border-strong)]"
                    : "border-0 bg-[color:var(--accent)] text-[color:var(--bg)]"
              }`}
            >
              {copied ? <><span aria-hidden className="mr-[5px]">✓</span>{c.copied}</> : c.copy}
            </button>
          </div>
          <a href={url} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-[6px] self-start font-sans font-medium text-[color:var(--accent-text)] no-underline ${RING} ${sheet ? "min-h-[44px] text-[14px]" : "min-h-[28px] text-[12.5px]"}`}>
            {c.open}
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden="true"><path d="M5 2H2v8h8V7M7 2h3v3M10 2L5.5 6.5" /></svg>
          </a>
          <p className={`m-0 font-mono leading-[1.55] text-[color:var(--fg-faint)] ${sheet ? "text-[11px]" : "text-[10.5px]"}`}>{c.meta}</p>
        </div>
      ) : null}
    </div>
  );
}
