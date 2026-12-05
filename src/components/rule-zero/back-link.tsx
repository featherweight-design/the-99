// `‹ Friends` above a Rule 0 table (boards R1 and R2, and L4): the phone's 44px row draws the chevron as its own 20px
// glyph; desktop's head band draws it as one run of text.

import Link from "next/link";

import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { socialCopy } from "../../lib/copy/social";
import { PendingReporter } from "../shell/pending-reporter";

const friendsBack = socialCopy.friendPage.back; // "‹ Friends"
const homeBack = ruleZeroCopy.page.backHome; // "‹ Home"

/**
 * `‹ Friends`, or `‹ Home` for a table set from Home (D10 addendum, G3): the phone draws the chevron as its own 20px
 * glyph, desktop as one run of text.
 */
export function BackLink({ className, glyph = false, home = false }: { className: string; glyph?: boolean; home?: boolean }) {
  const back = home ? homeBack : friendsBack;
  const href = home ? "/" : "/friends";
  return (
    <Link href={href} className={`flex flex-none items-center text-[color:var(--fg-muted)] no-underline hover:text-[color:var(--fg)] ${className}`}>
      {glyph ? (
        <>
          <b aria-hidden className="-mt-[2px] text-[20px] font-normal leading-none">{back.slice(0, 1)}</b>
          {back.slice(1).trim()}
        </>
      ) : (
        back
      )}
      <PendingReporter href={href} />
    </Link>
  );
}
