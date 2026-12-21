"use client";

// The excluded-match aside (§2c). One sentence above a live list, saying that a
// match exists that the reader cannot see, and offering the one control that
// would bring it back.
//
// `role="status"`: it appears in response to typing, above content the reader is
// already reading, so it is announced rather than found. Not `alert` — nothing
// went wrong.

import Link from "next/link";
import type { ExcludedReport } from "../../lib/commanders/excluded-report";
import { Emphasised } from "./emphasis";
import { PendingReporter } from "../shell/pending-reporter";
import { GhostButton, PrimaryButton } from "../ui/button";
import { planeCopy } from "../../lib/copy/commanders-plane";

const CORRECTION =
  "font-mono text-[11.5px] cursor-pointer bg-transparent border-0 p-0 text-[color:var(--accent-text)] hover:underline";

/**
 * `href` is the correction for the two causes no list can undo in place: the
 * commander is already built, or the player hid it, and either way its own page
 * is where it still opens. A route is a link, so it middle-clicks and opens in a
 * new tab like any other. A built or hidden match with no `href` has no page any
 * list holds a slug for, so the sentence stands
 * alone rather than offering a control that does nothing.
 */
export function ExcludedMatchAside({
  report,
  onCorrect,
  href,
  hrefFor,
}: {
  report: ExcludedReport;
  onCorrect: () => void;
  href?: string;
  /** Where each of several built or hidden matches opens: one link per commander, as the held state. */
  hrefFor?: (slug: string) => string;
}) {
  const several = hrefFor && report.pages.length > 1 ? report.pages.slice(0, HELD_PAGES_SHOWN) : null;
  return (
    <div
      role="status"
      className="rounded-lg p-[12px_14px] bg-[color:var(--surface)] [border:1px_solid_var(--border-strong)] [border-left:2px_solid_var(--accent)]"
    >
      {/* The correction wraps to its own line on the phone rather than shrinking:
          it carries the identity clause in full, because that clause is the
          reason the row is missing and a sentence naming a control without a
          cause is one the reader has to take on trust. */}
      <p className="m-0 flex flex-wrap items-baseline gap-[4px] text-[12.5px] leading-[1.6] text-[color:var(--fg-muted)]">
        {/* The name is the sentence's one marked phrase, and it is found inside
            the finished sentence rather than composed around it. */}
        <span>
          <Emphasised
            text={report.body}
            values={report.name ? [report.name] : []}
            color="var(--fg)"
          />
        </span>
        {several && hrefFor ? (
          <>
            {several.map((p) => (
              <Link key={p.slug} href={hrefFor(p.slug)} className={CORRECTION}>
                {planeCopy.excluded.hiddenCtaNamed(p.name)}
                <PendingReporter href={hrefFor(p.slug)} />
              </Link>
            ))}
            {/* Past the cap the rest are counted, as under the held state's presses. */}
            {report.pages.length > HELD_PAGES_SHOWN ? (
              <span>{planeCopy.excluded.pagesMore(report.pages.length - HELD_PAGES_SHOWN)}</span>
            ) : null}
          </>
        ) : href ? (
          <Link href={href} className={CORRECTION}>
            {report.cta}
            <PendingReporter href={href} />
          </Link>
        ) : report.cause === "hidden" || report.cause === "built" ? null : (
          <button type="button" onClick={onCorrect} className={CORRECTION}>
            {report.cta}
          </button>
        )}
      </p>
    </div>
  );
}

/** The most commanders a held state offers a press for; the rest are counted (`pagesMore`). */
export const HELD_PAGES_SHOWN = 3;

/**
 * The held state's presses for a `built` or `hidden` report: the commander's page, one press per
 * commander (Hugh, 2026-12-21: two Ghaltas found and one button for the first was the wrong offer).
 * One match keeps the single primary `Open its page`; several stack one ghost press each, named, up to
 * `HELD_PAGES_SHOWN` (the rest are counted by `heldFoot`). Nothing when no page opens for any of them.
 */
export function HeldPagePresses({
  report,
  hrefFor,
  primaryClass,
  secondaryClass,
}: {
  report: ExcludedReport;
  hrefFor: (slug: string) => string;
  primaryClass: string;
  secondaryClass: string;
}) {
  const pages = report.pages;
  if (pages.length === 0) return null;
  if (pages.length === 1) {
    return (
      <PrimaryButton href={hrefFor(pages[0].slug)} className={primaryClass}>
        {report.cta}
      </PrimaryButton>
    );
  }
  const shown = pages.slice(0, HELD_PAGES_SHOWN);
  return (
    <div className="flex w-full flex-col gap-[9px] sm:w-auto sm:items-center">
      {shown.map((p) => (
        <GhostButton key={p.slug} href={hrefFor(p.slug)} className={`${secondaryClass} sm:w-full`}>
          {planeCopy.excluded.hiddenCtaNamed(p.name)}
        </GhostButton>
      ))}
    </div>
  );
}

/** The quiet line under a held state's presses: the report's own count, or, past `HELD_PAGES_SHOWN`
    pages, how many have no press and that typing narrows them (one line, never two). */
export function heldFoot(report: ExcludedReport): string | null {
  const more = report.pages.length - HELD_PAGES_SHOWN;
  return more > 0 ? planeCopy.excluded.pagesMore(more) : report.aside;
}
