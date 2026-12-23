import Link from "next/link";
import { unsubscribePageCopy as copy } from "../../lib/copy/emails";
import type { UnsubscribeOutcome } from "../../lib/flyer/launch-unsubscribe";
import { PendingReporter } from "../shell/pending-reporter";
import { PRIMARY } from "../ui/button";
import { DiamondRule } from "../ui/diamond-rule";

/** What `/unsubscribe` draws for its outcome; the page does the deleting. */
export function UnsubscribeView({ outcome }: { outcome: UnsubscribeOutcome }) {
  const state = copy[outcome];
  return (
    // Collection refresh P2: the 404 and error notice's shape (centered, the display heading at 21/24, the body at 13.5/15),
    // with ZeroState's diamond mark and the eyebrow as a mono line under it. 16px gutter.
    <main className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col items-center justify-center px-[16px] py-[40px] text-center">
      <DiamondRule />
      <span className="mt-[14px] font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--accent-text)]">{copy.eyebrow}</span>
      <h1 className="m-0 mt-[6px] font-display text-[21px] font-bold text-[color:var(--fg)] md:text-[24px]">{state.title}</h1>
      <p className="m-0 mt-[10px] max-w-[380px] text-[13.5px] leading-[1.6] text-[color:var(--fg-body)] md:text-[15px]">{state.sub}</p>
      <div className="mt-[24px]">
        <Link
          href="/"
          className={`${PRIMARY} inline-flex w-fit min-h-[44px] items-center rounded-lg px-[20px] font-sans text-[14px] font-semibold`}
        >
          {copy.button}
          <PendingReporter href="/" />
        </Link>
      </div>
    </main>
  );
}
