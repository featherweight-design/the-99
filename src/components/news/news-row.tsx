import Link from "next/link";
import { newsCopy } from "../../lib/copy/news";
import { PendingReporter } from "../shell/pending-reporter";
import { Plate } from "./plate";

/** About's way to `/new`, in the creator note row's shape (`note-row.tsx`). `latest` is the newest post's title. */
export function NewsRow({ latest }: { latest: string }) {
  return (
    <div data-about-news className="mx-[16px] mt-[10px] flex items-center gap-[12px] rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] py-[12px] pr-[6px] pl-[14px] md:mx-0 md:max-w-[560px]">
      <Plate><span className="h-[11px] w-[11px] rotate-45 bg-[color:var(--accent)]" /></Plate>
      <span className="flex-1 text-[13.5px] leading-[1.45] text-[color:var(--fg-body)] [text-wrap:pretty]">
        <b className="block font-semibold text-[color:var(--fg)]">{newsCopy.name}</b>
        {newsCopy.about.line(latest)}
      </span>
      <Link href="/new" className="flex min-h-[44px] items-center rounded-[3px] px-[10px] text-[13.5px] font-semibold whitespace-nowrap text-[color:var(--accent-text)] no-underline hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--accent)]">
        {newsCopy.about.press}
        <PendingReporter href="/new" />
      </Link>
    </div>
  );
}
