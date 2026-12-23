"use client";

import { useEffect, useState } from "react";
import type { SourceCounts, SourceLinksRead, SourceOther } from "../../lib/admin/source-links";
import { sourceLinksCopy as copy } from "../../lib/copy/admin";
import { SteadyLabel } from "../ui/steady-label";
import { SHOWN, SourceLinkForm } from "./source-link-form";

// The Links section on the Invites tab (open sign-up, board Links): a row per link with its four counts, then a row for each
// other way in, so the sign-ups add up to everyone. One markup for both widths: a card's row of four figures on the phone, the
// six-column row from `md`.

const CARD = "overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]";
const TEXT_BUTTON = "inline-flex min-h-[44px] cursor-pointer items-center whitespace-nowrap border-0 bg-transparent px-[6px] text-[13px] font-medium text-[color:var(--accent-text)] md:min-h-[32px]";
const COLS = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.7fr)_70px_80px_100px_90px]";
const OTHERS: readonly SourceOther[] = ["friends", "stores", "none"];
const COPIED_MS = 2000;

function Num({ label, value }: { label: string; value: number }) {
  return (
    <span className="flex flex-col gap-[2px]">
      <small className="font-mono text-[10px] text-[color:var(--fg-faint)] md:sr-only">{label}</small>
      <b className="font-mono text-[13px] font-medium text-[color:var(--fg)]">{value.toLocaleString("en-US")}</b>
    </span>
  );
}

function CopyLink({ slug, name }: { slug: string; name: string }) {
  const [said, setSaid] = useState<"copied" | "copyFailed" | null>(null);
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), COPIED_MS);
    return () => clearTimeout(t);
  }, [said]);
  async function press() {
    try {
      await navigator.clipboard.writeText(`https://${SHOWN}${slug}`);
      setSaid("copied");
    } catch {
      // silent-catch: expected: refusal
      setSaid("copyFailed");
    }
  }
  return (
    <button type="button" aria-label={said ? undefined : copy.copyAria(name)} onClick={() => void press()} className={TEXT_BUTTON}>
      <SteadyLabel hold={[copy.copyFailed, copy.copied, copy.copy]}><span aria-live="polite">{copy[said ?? "copy"]}</span></SteadyLabel>
    </button>
  );
}

function Row({ name, link, counts }: { name: string; link?: { slug: string; visits: number }; counts: SourceCounts }) {
  return (
    <li className={`grid ${link ? "grid-cols-4" : "grid-cols-3"} items-center gap-x-[10px] gap-y-[6px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] py-[12px] first:border-t-0 ${COLS} md:min-h-[52px] md:gap-[14px] md:px-[16px] md:py-0`}>
      <span className={`col-span-full truncate text-[14px] md:col-span-1 ${link ? "font-medium text-[color:var(--fg)]" : "text-[color:var(--fg-muted)]"}`}>{name}</span>
      {link ? (
        <span className="col-span-full flex min-w-0 items-center justify-between gap-[8px] md:col-span-1 md:justify-start">
          <span className="truncate font-mono text-[12px] text-[color:var(--fg-body)]">{SHOWN}{link.slug}</span>
          <CopyLink slug={link.slug} name={name} />
        </span>
      ) : <span aria-hidden className="max-md:hidden" />}
      {link ? <Num label={copy.cols.visits} value={link.visits} /> : <span aria-hidden className="max-md:hidden" />}
      <Num label={copy.cols.signups} value={counts.signups} />
      <Num label={copy.cols.deck} value={counts.deck} />
      <Num label={copy.cols.back} value={counts.back} />
    </li>
  );
}

export function SourceLinks({ links, others }: SourceLinksRead) {
  const [making, setMaking] = useState(false);
  return (
    <section aria-label={copy.section} data-testid="source-links" className="flex flex-col gap-[12px] px-[16px] pt-[16px] md:px-[28px] md:pt-[22px]">
      <div className="flex flex-wrap items-baseline gap-x-[10px] gap-y-[2px] pt-[10px]">
        <h2 className="m-0 text-[15px] font-semibold text-[color:var(--fg)]">{copy.section}</h2>
        <small className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">{links.length > 0 ? copy.meta(links.length) : copy.metaNone}</small>
        {!making && (
          <button type="button" onClick={() => setMaking(true)} className={`${TEXT_BUTTON} ml-auto md:px-0 md:font-normal`}>
            {copy.newLink}
          </button>
        )}
      </div>
      {making && <SourceLinkForm onClose={() => setMaking(false)} />}
      <div className={CARD}>
        {links.length === 0 ? (
          <p className="m-0 px-[16px] py-[18px] text-[13px] leading-[1.6] text-[color:var(--fg-muted)] [text-wrap:pretty]">{copy.empty}</p>
        ) : (
          <>
            <div aria-hidden className={`hidden min-h-[36px] items-center gap-[14px] bg-[color:var(--surface-rail)] px-[16px] font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)] md:grid ${COLS}`}>
              {Object.values(copy.cols).map((label) => <span key={label}>{label}</span>)}
            </div>
            <ul role="list" className="m-0 list-none p-0">
              {links.map((l) => <Row key={l.slug} name={l.name} link={l} counts={l} />)}
              {OTHERS.map((k) => <Row key={k} name={copy.others[k]} counts={others[k]} />)}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
