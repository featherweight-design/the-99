import type { Metadata } from "next";
import { headers } from "next/headers";
import { cache } from "react";

import { UnsubscribeView } from "../../components/unsubscribe/unsubscribe-view";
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
  return <UnsubscribeView outcome={await outcomeFor(t)} />;
}
