"use client";

import { Fragment, type MouseEvent } from "react";

import { creditsCopy } from "../../lib/copy/credits";
import { useCreditsModal } from "../credits/credits-modal";
import { useHydrated } from "./hydrated-art";
import { GetMoreLink } from "./get-more-link";

/**
 * A credit line as text, with `What uses credits?` drawn as a link to the About `credits` entry
 * (Hugh, 2026-10-12: link, never list). Every surface that draws `creditsCopy.spent`, or
 * a line built around them, renders it through here, so the phrase is a link wherever it appears and
 * nothing else in the line changes. A line without the phrase renders as it is.
 *
 * The link inherits the line's size and face; it takes `--accent` with a `--accent-shadow` rule, as
 * the handoff draws it (find-a-deck-read design table, "Credits link (R2)").
 */
export function CreditsText({ text, onMore }: { text: string; /** Runs as `Get more credits` is pressed, before it leaves. */ onMore?: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  const { rest, more } = splitGetMore(text);
  if (!more) return <Phrases text={text} />;
  return (
    <>
      <Phrases text={rest} />
      <GetMoreLink onClick={onMore} />
    </>
  );
}

/** `Get more credits` (L4) is its own line under the spent line: the model appends it after a line break. A surface that
 *  draws it somewhere other than under the line (Help me choose's phone, R3 item 10) splits it off here. */
export function splitGetMore(text: string): { rest: string; more: boolean } {
  const more = `\n${creditsCopy.getMore}`;
  return text.endsWith(more) ? { rest: text.slice(0, -more.length), more: true } : { rest: text, more: false };
}

export { GetMoreLink, BUY_HREF } from "./get-more-link";

/**
 * L7: an expiry at the end of the line, in `--warning` (the words carry it; the colour only agrees). Two can stand on
 * one line (G5: the welcome lot's, then a cancelled plan's), so the welcome tail is taken out first. Its date is the
 * reader's own day (G4), formatted by the client render that built the line, so the whole tail, its ` · ` included, is
 * held back until hydration: the server's render and the hydrating one both draw nothing there, and the render after it
 * draws the reader's date, the way the /credits Free cell draws its reset time.
 */
function Expiring({ text }: { text: string }) {
  const w = creditsCopy.welcomeExpiringPattern.exec(text);
  if (w) {
    return (
      <>
        <PlanExpiring text={text.slice(0, w.index)} />
        <WelcomeTail phrase={w[1]} />
        <PlanExpiring text={text.slice(w.index + w[0].length)} />
      </>
    );
  }
  return <PlanExpiring text={text} />;
}

function WelcomeTail({ phrase }: { phrase: string }) {
  const hydrated = useHydrated();
  if (!hydrated) return null;
  return (
    <>
      {" · "}
      <span data-testid="credit-expiring" data-lot="welcome" style={{ color: "var(--warning)" }}>{phrase}</span>
    </>
  );
}

function PlanExpiring({ text }: { text: string }) {
  const m = creditsCopy.expiringPattern.exec(text);
  if (!m) return <>{text}</>;
  return (
    <>
      {text.slice(0, m.index)}
      <span data-testid="credit-expiring" style={{ color: "var(--warning)" }}>{m[0]}</span>
      {text.slice(m.index + m[0].length)}
    </>
  );
}

function Phrases({ text }: { text: string }) {
  // The phrase opens the one credits modal (D9, C10) over the surface the reader is on. Its load, its pending state and its
  // failure line are `useCreditsModal`'s; with no loader (the landing, a signed-out page) the phrase is plain text.
  const credits = useCreditsModal("credit_line");
  const parts = text.split(creditsCopy.link);
  if (parts.length === 1) return <Expiring text={text} />;
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          <Expiring text={part} />
          {i < parts.length - 1 ? (!credits.available ? creditsCopy.link : (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-busy={credits.pending || undefined}
              onClick={credits.press}
              className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-[length:inherit] text-[color:var(--accent-text)] underline decoration-[color:var(--accent-shadow)] underline-offset-2"
            >
              {creditsCopy.link}
            </button>
          )) : null}
          {i < parts.length - 1 ? credits.status : null}
        </Fragment>
      ))}
      {credits.modal}
    </>
  );
}
