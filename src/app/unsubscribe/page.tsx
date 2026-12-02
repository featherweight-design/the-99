import type { Metadata } from "next";
import { headers } from "next/headers";
import { cache } from "react";

import Link from "next/link";

import { PendingReporter } from "../../components/shell/pending-reporter";
import { PRIMARY } from "../../components/ui/button";
import { DiamondRule } from "../../components/ui/diamond-rule";
import { unsubscribePageCopy } from "../../lib/copy/emails";
import { tokenShaped, unsubscribeByToken, type UnsubscribeOutcome } from "../../lib/flyer/launch-unsubscribe";
import { overAnonymousLimit } from "../../lib/rate/anon";

// The launch email's unsubscribe link (launch email R2c, boards U1 and U2): the shipped offline page's body, signed out, no
// shell. Opening the link is the one press: it deletes the address and says so (U1). A missing or malformed link is U2 and
// deletes nothing. The answer never says whether the address was on the list: an address already gone or purged is U1 too.
// Public in `src/proxy.ts`; each open counts against the visitor's `launch-unsubscribe` allowance.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ t?: string | string[] }> };

/** One answer per request: the title and the body read the same outcome, and the delete runs once. */
const outcomeFor = cache(async (t: unknown): Promise<UnsubscribeOutcome> => {
  if (!tokenShaped(t)) return "broken";
  // Over the allowance, nothing is read or deleted, and the link reads as one to open again (U2's words).
  if (await overAnonymousLimit(await headers(), "launch-unsubscribe")) return "broken";
  return (await unsubscribeByToken(t)).outcome;
});

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { t } = await searchParams;
  const outcome = await outcomeFor(t);
  return { title: unsubscribePageCopy[outcome].documentTitle, robots: { index: false, follow: false } };
}

export default async function UnsubscribePage({ searchParams }: Props) {
  const { t } = await searchParams;
  const copy = unsubscribePageCopy;
  const state = copy[await outcomeFor(t)];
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
