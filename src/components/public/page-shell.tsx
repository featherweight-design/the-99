// The one shell the three public pages share (public pages alignment R1, 2026-12-19): the deck link's (Dec 17) frame,
// card band, left-column head and cross-link, and the deck list's section head. Before it each page drew its own copy,
// at three frame widths and two head placements. Pure parts only (`check:public-reads`).

import type { ReactNode } from "react";

import { identityGradient } from "../../lib/cards/gradients";
import { DecklistGroupHeader } from "../decks/decklist-group-header";
import { ARROW_CLASS } from "../ui/chevron";
import { PublicTopBar } from "./top-bar";
import { SignedOutBlock } from "./signed-out-block";

export const RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]";

/** S1: one frame for every public page, the deck link's: 1320px, a 384px left column, 56px apart from `lg`. */
export function PublicShell({ testId, left, right }: { testId: string; left: ReactNode; right: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[color:var(--bg)] text-[color:var(--fg)]">
      <PublicTopBar />
      <main data-testid={testId} className="flex-1 md:px-[40px] md:pt-[44px] md:pb-[80px]">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 lg:grid-cols-[384px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-[56px]">
          <div className="flex flex-col md:gap-[14px] lg:col-start-1 lg:row-start-1">{left}</div>
          <div className="mt-[22px] min-w-0 px-[16px] md:px-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">{right}</div>
          <div className="mt-[30px] px-[16px] pb-[36px] md:p-0 lg:col-start-1 lg:row-start-2 lg:mt-[26px]">
            <SignedOutBlock />
          </div>
        </div>
      </main>
    </div>
  );
}

/** The card on its own art's wash on a phone (or the identity gradient at 18%), bare from `md`. */
export function PublicCardBand({ imageUri, identity, testId, children }: { imageUri: string | null; identity: string[]; testId?: string; children: ReactNode }) {
  return (
    <div className="relative flex justify-center overflow-hidden bg-[color:var(--surface-sunken)] pt-[26px] pb-[24px] md:overflow-visible md:bg-transparent md:p-0">
      <span
        aria-hidden
        data-testid={testId}
        className="pointer-events-none absolute inset-0 md:hidden"
        style={imageUri
          ? { backgroundImage: `url("${encodeURI(imageUri)}")`, backgroundSize: "cover", backgroundPosition: "center", filter: "blur(28px)", transform: "scale(1.25)", opacity: 0.55 }
          : { background: identityGradient(identity), opacity: 0.18 }}
      />
      {imageUri ? (
        <span aria-hidden className="pointer-events-none absolute inset-0 md:hidden" style={{ background: "linear-gradient(180deg, color-mix(in srgb, var(--bg) 0%, transparent) 40%, color-mix(in srgb, var(--bg) 92%, transparent) 100%)" }} />
      ) : null}
      <div className="relative flex flex-col items-center md:gap-[18px]">{children}</div>
    </div>
  );
}

/** S2: kicker, name (and a back face), one line under it, then the identity line. The same on all three pages. */
export function PublicHead({ kicker, title, titleNoCapture = false, back, cost, line, identity }: {
  kicker: string; title: string; titleNoCapture?: boolean; back?: string | null; cost?: ReactNode; line: string; identity: ReactNode;
}) {
  return (
    <>
      <div className="flex flex-col px-[16px] pt-[20px] md:mt-[10px] md:gap-[4px] md:p-0">
        <span className="font-mono text-[10.5px] leading-[normal] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{kicker}</span>
        <div className="mt-[6px] flex items-start justify-between gap-x-[14px] md:mt-[2px]">
          <h1 className={`m-0 min-w-0 font-display font-bold text-[24px] leading-[1.15] text-[color:var(--fg)] ${titleNoCapture ? "ph-no-capture" : ""}`}>{title}</h1>
          {cost ? <span className="flex-none">{cost}</span> : null}
        </div>
        {back ? (
          <p className="m-0 mt-[2px] font-display font-semibold text-[16px] leading-[1.2] text-[color:var(--fg-muted)]">
            <span aria-hidden className="mr-[6px] font-mono text-[12px] text-[color:var(--fg-faint)]">{"//"}</span>{back}
          </p>
        ) : null}
        <p className="m-0 mt-[6px] text-[13.5px] leading-[1.45] text-[color:var(--fg-body)] md:mt-0">{line}</p>
      </div>
      <div className="px-[16px] md:p-0">{identity}</div>
    </>
  );
}

/** One dot per color, then the identity's name and whatever follows it (`· 100 cards`, `· Out Apr 9, 2027`). */
export function IdentityLine({ identity, text, testId }: { identity: string[]; text: string; testId: string }) {
  return (
    <div data-testid={testId} className="mt-[10px] flex flex-wrap items-center gap-[5px] md:mt-0">
      {identity.map((color) => (
        <span key={color} aria-hidden className="inline-block h-[14px] w-[14px] flex-none rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.4)] md:h-[16px] md:w-[16px]" style={{ background: `var(--${color.toLowerCase()})` }} />
      ))}
      <span className={`font-mono text-[12px] leading-[normal] text-[color:var(--fg-faint)] ${identity.length > 0 ? "ml-[4px]" : ""}`}>{text}</span>
    </div>
  );
}

/** S3: each page's one cross-link, in the same slot under the head. */
export function PublicHeadLink({ href, label, testId }: { href: string; label: string; testId?: string }) {
  return (
    <div className="mx-[16px] mt-[10px] border-y border-[color:var(--border)] md:mx-0 md:mt-0 md:border-b-0 md:pt-[4px]">
      <a href={href} data-testid={testId} className={`inline-flex min-h-[44px] items-center gap-[8px] text-[14px] font-semibold text-[color:var(--accent-text)] no-underline ${RING}`}>
        {label}
        <span aria-hidden className={ARROW_CLASS}>→</span>
      </a>
    </div>
  );
}

/** S4: every section's head is the deck list's group head (◆, display face, accent count); its gloss sits under it. */
export function PublicSectionHead({ id, title, count = null, sub }: { id: string; title: string; count?: number | null; sub?: string }) {
  return (
    <div className="mb-[10px]">
      <DecklistGroupHeader label={title} count={count} diamond headingId={id} />
      {sub ? <p className="m-0 -mt-[6px] pl-[17px] font-mono text-[11px] leading-[1.5] text-[color:var(--fg-faint)]">{sub}</p> : null}
    </div>
  );
}
