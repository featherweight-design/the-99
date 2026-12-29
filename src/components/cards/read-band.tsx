"use client";

// FIND A DECK READ'S BAND (handoff R2 §2, §3, §5): the one place the read is offered, runs and fails,
// first under the view's head, in the same spot in every state. The press is Proposed cuts' button
// with its credit as a segment, and the standing line under it is the shared credit line.
import type { ReactNode } from "react";

import { swapToolsCopy } from "../../lib/copy/swap-tools";
import { CreditButton, FailMark } from "../ui/credit-button";
import { CreditsText } from "../ui/credits-text";
import { ArtLayer } from "../ui/art-layer";
import { ART_CROP_TRIM } from "../ui/art-crop-trim";
import { useAiSweepRef } from "../ui/use-ai-sweep";

const copy = swapToolsCopy.fits.read;

/** The commanders of the decks the card could go in, as one strip of art. */
export function DeckArtStrip({ arts }: { arts: readonly string[] }) {
  if (arts.length === 0) return null;
  const shown = arts.slice(0, 5);
  return (
    <div aria-hidden data-deck-art className="flex h-[72px] gap-[4px] overflow-hidden rounded-[7px] md:h-[84px]">
      {shown.map((src, i) => (
        <span key={i} className={`relative min-w-0 flex-1 overflow-hidden rounded-[4px] bg-[color:var(--elevated)] ${ART_CROP_TRIM.box}`}>
          <ArtLayer src={src} style={{ backgroundPosition: shown.length === 1 ? "50% 3%" : "50% 25%", ...ART_CROP_TRIM.layer }} />
        </span>
      ))}
    </div>
  );
}

function Band({ children, accent = false, testId }: { children: ReactNode; accent?: boolean; testId: string }) {
  const sweepRef = useAiSweepRef();
  return (
    <section
      ref={sweepRef}
      data-testid={testId}
      className={`flex flex-col gap-[11px] rounded-[10px] px-[16px] py-[14px]${accent ? " ai-sweep" : ""}`}
      style={{ background: "var(--surface)", border: `1px solid ${accent ? "var(--accent)" : "var(--border)"}` }}
    >
      {children}
    </section>
  );
}

const Standing = ({ line }: { line: string }) => (
  <p className="m-0 font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-faint)]"><CreditsText text={line} /></p>
);

/** P1, P1a, P1c, P8: the offer. Spent or the owner's share used, the press is off and its segment goes. */
export function OfferBand({ lead, cardName, blocked, spent, closed = false, standing, onPress, arts = [] }: {
  arts?: readonly string[];
  lead: string; cardName: string; blocked: boolean; spent: boolean;
  /** The owner's share used: the press is off and its segment goes, as when spent. */
  closed?: boolean;
  standing: string; onPress: () => void;
}) {
  return (
    <Band testId="read-band-offer">
      <DeckArtStrip arts={arts} />
      <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{lead}</p>
      <div className="flex">
        <CreditButton
          label={copy.press}
          credit={copy.credit}
          filled
          blocked={blocked}
          spent={spent || closed}
          onPress={onPress}
          ariaLabel={spent ? copy.pressAriaSpent : closed ? copy.press : copy.pressAria(cardName)}
        />
      </div>
      <Standing line={standing} />
    </Band>
  );
}

/** P2: running. Still rows hold the read's place; no Stop (the run outlives the view, lock 5). */
export function RunningBand({ title, elapsed, still = true, arts = [] }: {
  arts?: readonly string[];
  title: string; elapsed: string;
  /** Still rows hold the read's place on a first read; a Read again keeps the old read drawn instead. */
  still?: boolean;
}) {
  return (
    <>
      <Band testId="read-band-running" accent>
        <DeckArtStrip arts={arts} />
        <p className="m-0 flex items-center gap-[8px] text-[13.5px] font-semibold text-[color:var(--fg)]">
          <span aria-hidden className="w-[7px] h-[7px] flex-none rounded-full bg-[color:var(--accent)]" />
          {title}
        </p>
        <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-faint)]">{`${copy.runningSub} · ${elapsed}`}</p>
        <p className="m-0 text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.runningKeep}</p>
      </Band>
      {still ? <div aria-hidden data-testid="read-skeleton" className="anim-skeleton flex flex-col gap-[10px]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-[8px] overflow-hidden rounded-[9px] p-[12px] border border-solid border-[color:var(--border)]" style={{ background: "var(--surface-sunken)" }}>
            <span className="-mx-[12px] -mt-[12px] h-[96px]" style={{ background: "var(--elevated)" }} />
            <span className="h-[10px] w-[42%] rounded-[3px]" style={{ background: "var(--elevated)" }} />
            <span className="h-[8px] w-[88%] rounded-[3px]" style={{ background: "var(--surface-raised)" }} />
            <span className="h-[8px] w-[70%] rounded-[3px]" style={{ background: "var(--surface-raised)" }} />
          </div>
        ))}
      </div> : null}
    </>
  );
}

/** P7: failed. The credit came back; Try again carries the same segment, outlined. */
export function FailedBand({ blocked, spent, closed = false, standing, onRetry }: {
  blocked: boolean; spent: boolean; closed?: boolean; standing: string; onRetry: () => void;
}) {
  return (
    <Band testId="read-band-failed">
      <p className="m-0 flex items-center gap-[8px] text-[13.5px] font-semibold text-[color:var(--fg)]">
        <FailMark label={copy.failedTag} />
        {copy.failedHead}
      </p>
      <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{copy.failedBody}</p>
      <div className="flex">
        <CreditButton
          label={copy.retry}
          credit={copy.credit}
          filled={false}
          blocked={blocked}
          spent={spent || closed}
          onPress={onRetry}
          // The owner's share used, no credit is out: the press is named alone, never as `No credits left`.
          ariaLabel={closed && !spent ? copy.retry : undefined}
        />
      </div>
      <Standing line={standing} />
    </Band>
  );
}

/** Refused before any credit (too many decks for one read): no press, since the same decks refuse again. */
export function RefusedBand({ head, body, standing }: { head: string; body: string; standing: string }) {
  return (
    <Band testId="read-band-refused">
      <p className="m-0 text-[13.5px] font-semibold text-[color:var(--fg)]">{head}</p>
      <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{body}</p>
      <Standing line={standing} />
    </Band>
  );
}

/** P6, P6b: no real fit. No press: the same inputs would say the same thing. */
export function NoFitBox({ body, foot }: { body: string; foot: string }) {
  return (
    <Band testId="read-band-nofit">
      <p className="m-0 text-[13.5px] font-semibold text-[color:var(--fg)]">{copy.noFitHead}</p>
      <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{body}</p>
      <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-faint)]">{foot}</p>
    </Band>
  );
}
