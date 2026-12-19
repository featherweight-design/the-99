"use client";
// Home's release card (Set release R9, readiness C20; story teaser, Lore boost H4–H6): the lead story's frame (accent edge, rail ground, the headliner's
// art blurred behind) with the release hero's fan in place of the one card, for the release's first 7 days. One filled
// press into the release page, and the lead's ✕. Afterwards the release is a What's new row; the newest release holds
// the card when two overlap. A fan needs all three hero cards; with fewer the headliner stands alone.

import Link from "next/link";
import type { CSSProperties } from "react";
import { PendingReporter } from "../shell/pending-reporter";
import type { FeedView } from "../../lib/feed/home";
import { releaseCopy } from "../../lib/copy/release";
import { feedAge } from "../../lib/feed/age";
import { ArtLayer } from "../ui/art-layer";
import { DismissButton } from "../feed/dismiss";
import { releaseByCode } from "../../lib/releases/records";
import { ReleaseFxBack, ReleaseFxRing } from "./release-fx";

const FAN = [
  "left-[2px] top-[14px] -rotate-[9deg]",
  "left-1/2 -ml-[40px] top-[2px] z-[1] md:-ml-[50px]",
  "right-[2px] top-[14px] rotate-[9deg]",
];
const CARD = "absolute h-[112px] w-[80px] overflow-hidden rounded-[5px] shadow-[0_10px_24px_rgba(0,0,0,.6)] md:h-[140px] md:w-[100px]";

export function ReleaseLead({ item, now, onDismiss }: { item: FeedView; now: string; onDismiss?: (from: HTMLElement) => void }) {
  const r = item.release!;
  // A fan only when all three cards have a picture; otherwise the headliner alone, and nothing without its picture.
  const fan = r.cards.length === 3 && r.cards.every((c) => c.image) ? r.cards : item.card?.image ? [item.card] : [];
  const art = item.card?.art ?? null;
  // The set's look (R12): Home's card wears the same E as the release page's hero. A release no longer on file wears the plain border light.
  const theme = releaseByCode(r.code)?.theme ?? "plain";
  return (
    <section data-lead-story="release" data-feed-lead aria-labelledby="home-lead-title"
      className="relative flex flex-col gap-[16px] overflow-hidden rounded-[14px] [border:1px_solid_var(--accent)] bg-[color:var(--surface-rail)] p-[18px_16px_18px_16px] md:flex-row md:items-center md:gap-[30px] md:p-[22px_26px_22px_24px]">
      {art ? (
        <div aria-hidden className="pointer-events-none absolute inset-[-40px] opacity-[.3] [filter:blur(34px)_saturate(1.25)]">
          <ArtLayer src={art} />
        </div>
      ) : null}
      <ReleaseFxBack theme={theme} code={r.code} size="card" />
      {fan.length > 0 ? (
        <div aria-hidden data-release-lead-fan={fan.length} className="relative mx-auto h-[128px] w-[196px] flex-none md:mx-0 md:h-[160px] md:w-[236px]">
          {fan.map((card, i) => (
            <span key={`${i}-${card.oracleId}`} style={{ "--rfx-i": i } as CSSProperties} className={`${CARD} ${fan.length === 3 ? FAN[i] : FAN[1]}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a card at card size */}
              <img src={card.image ?? undefined} alt="" className="block h-full w-full object-cover" />
            </span>
          ))}
        </div>
      ) : null}
      <div className={`relative flex min-w-0 flex-1 flex-col gap-[6px] ${onDismiss ? "pr-[26px] md:pr-[30px]" : ""}`}>
        <p className="m-0 flex items-center gap-[8px] font-mono text-[10px] font-medium tracking-[.14em] uppercase text-[color:var(--accent-text)]">
          <span>{releaseCopy.kicker}</span>
          <small className="text-[10.5px] tracking-normal text-[color:var(--fg-muted)] normal-case before:mr-[7px] before:content-['·']">{feedAge(item.at, now)}</small>
        </p>
        <h3 id="home-lead-title" className="m-0 font-display text-[19px] leading-[1.25] font-bold text-[color:var(--fg)] md:text-[24px]">{releaseCopy.home.title(r.name)}</h3>
        <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-body)] md:max-w-[560px] md:text-[13.5px]">{releaseCopy.home.line(r.fitDecks, r.decks, !!r.story)}</p>
        {/* The story's teaser (lore boost R1, H4–H6): the arc strip's week box, one row, into the page's story block. */}
        {r.story ? (
          <Link href={`/release/${r.code}#release-story`} data-release-teaser className="mt-[6px] flex max-w-[460px] items-center gap-[10px] rounded-[10px] [border:1px_solid_var(--border)] bg-[color:color-mix(in_srgb,var(--bg)_55%,transparent)] p-[10px] no-underline md:hover:[border-color:var(--fg-faint)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]">
            {r.story.art ? (
              // eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image
              <img src={r.story.art} alt="" className="block h-[40px] w-[56px] flex-none rounded-[6px] object-cover" />
            ) : null}
            <span className="flex min-w-0 flex-col gap-[2px]">
              <span className="font-mono text-[9.5px] font-medium tracking-[.14em] uppercase text-[color:var(--accent-text)]">{releaseCopy.teaser.kicker(r.story.startsOn)}</span>
              <span className="text-[13px] leading-[1.35] font-medium text-[color:var(--fg)]">{releaseCopy.teaser.line(r.story.arc, r.story.weeks)}</span>
            </span>
            <span aria-hidden className="ml-auto flex-none pl-[4px] text-[color:var(--fg-muted)]">›</span>
            <PendingReporter href={`/release/${r.code}#release-story`} />
          </Link>
        ) : null}
        <div className="mt-[8px] flex">
          <Link href={item.href ?? `/release/${r.code}`} className="inline-flex h-[40px] items-center justify-center rounded-[8px] bg-[color:var(--accent)] px-[16px] font-sans text-[13.5px] font-semibold whitespace-nowrap text-[color:var(--bg)] no-underline md:h-[36px] md:text-[13px]">
            {`${releaseCopy.home.press} ›`}
            <PendingReporter href={item.href ?? `/release/${r.code}`} />
          </Link>
        </div>
      </div>
      <ReleaseFxRing theme={theme} />
      {onDismiss ? <span data-lead-x className="absolute right-[6px] top-[6px] z-[2] md:right-[10px] md:top-[10px]"><DismissButton title={releaseCopy.home.title(r.name)} onPress={onDismiss} /></span> : null}
    </section>
  );
}
