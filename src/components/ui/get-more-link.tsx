"use client";

import Link from "next/link";
import type { MouseEvent } from "react";

import { creditsCopy } from "../../lib/copy/credits";
import { PendingReporter } from "../shell/pending-reporter";
import { ARROW_CLASS } from "./chevron";

export function GetMoreLink({ className = "", onClick }: { className?: string; onClick?: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <Link
      href={BUY_HREF}
      onClick={onClick}
      className={`mt-[2px] flex min-h-[44px] w-fit items-center gap-[7px] font-sans text-[13px] font-semibold text-[color:var(--accent-text)] md:min-h-[32px] ${className}`}
    >
      {creditsCopy.getMore}<span aria-hidden="true" className={ARROW_CLASS}>→</span>
      <PendingReporter href={BUY_HREF} />
    </Link>
  );
}

/** Where `Get more credits` leads. Exported for a surface that draws the link in its own row (SC-Cost C). */
export const BUY_HREF = "/credits";
