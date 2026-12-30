"use client";
// Rules in card details (rules R4). Under the card's own text, in the same box: a button for each keyword the card has, one
// open at a time, showing the printed definition and its number in the official rules. Below: the card's rulings from
// Wizards, folded, and a way out to Reddit marked as players talking. Nothing here is AI.
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { rulesCopy } from "../../lib/copy/rules";
import { keywordsOnCard, RULES_URL, type Keyword } from "../../lib/rules/keywords";
import { Chevron } from "../ui/chevron";
import { reveal } from "../../lib/ui/reveal";
import { ExternalLink } from "../ui/external-link";
import { LinkOutLabel } from "../ui/link-out-icon";
import { PendingReporter } from "../shell/pending-reporter";
import { RulesLine } from "./oracle-text";

const LABEL = "m-0 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[color:var(--fg-faint)]";
const copy = rulesCopy.card;
export type Ruling = { date: string; text: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

export function RuleNumber({ k }: { k: Keyword }) {
  return (
    <a href={RULES_URL} target="_blank" rel="noopener" aria-label={copy.ruleAria(k.name, k.rule)}
      className="inline-flex min-h-[44px] flex-none items-center whitespace-nowrap font-mono text-[11.5px] text-[color:var(--accent-text)] no-underline hover:underline md:min-h-0">
      <LinkOutLabel>{copy.rule(k.rule)}</LinkOutLabel>
    </a>
  );
}

export function CardKeywords({ keywords, oracleText, cardName }: { keywords: readonly string[]; oracleText: string; cardName: string }) {
  const known = keywordsOnCard(keywords, oracleText);
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  // On a desktop the box scrolls, and a definition can open below its edge.
  const region = useRef<HTMLDivElement>(null);
  useEffect(() => reveal(open ? region.current : null, "nearest"), [open]);
  if (known.length === 0) return null;
  const shown = known.find((x) => x.name === open);
  return (
    <div data-card-keywords className="mt-[14px] pt-[12px] md:mt-[16px] md:pt-[14px]" style={{ borderTop: "1px solid var(--border)" }}>
      <h3 className={LABEL}>{copy.keywords}</h3>
      <div className="mt-[9px] flex flex-wrap gap-[8px]">
        {known.map((x) => {
          const on = x.name === open;
          return (
            <button key={x.name} type="button" aria-expanded={on} aria-controls={on ? id : undefined} onClick={() => setOpen(on ? null : x.name)}
              className={`inline-flex min-h-[44px] cursor-pointer items-center rounded-[9px] border border-solid px-[13px] text-[13.5px] leading-none md:min-h-[32px] md:px-[11px] md:text-[13px] ${
                on
                  ? "border-[color:var(--accent)] bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] font-semibold text-[color:var(--fg)]"
                  : "border-[color:var(--border-strong)] bg-transparent text-[color:var(--fg-body)] hover:text-[color:var(--fg)]"}`}>
              {x.name}
            </button>
          );
        })}
      </div>
      {shown ? (
        <div ref={region} id={id} role="region" aria-label={shown.name} className="mt-[12px]">
          <p className="m-0 text-[13.5px] leading-[1.6] text-[color:var(--fg)] [text-wrap:pretty] md:text-[14.5px]"><RulesLine text={shown.text} /></p>
          {shown.card && shown.card !== cardName ? <p className="m-0 mt-[3px] text-[12.5px] text-[color:var(--fg-muted)]">{rulesCopy.page.printed(shown.card)}</p> : null}
          <div className="-mb-[10px] flex flex-wrap items-center gap-x-[18px] md:mb-0 md:mt-[8px]">
            <RuleNumber k={shown} />
            <Link href="/rules" className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-[color:var(--accent-text)] no-underline hover:underline md:min-h-0">{copy.all}<PendingReporter href="/rules" /></Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function CardRulings({ name, rulings }: { name: string; rulings: readonly Ruling[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  // The first ruling, not the whole list, which can be taller than the box.
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => reveal(open ? first.current?.querySelector("li") : null, "nearest"), [open]);
  const front = name.split(" // ")[0];
  const days = [...new Set(rulings.map((r) => r.date))].sort().reverse();
  const reddit = `https://www.reddit.com/search/?q=${encodeURIComponent(`"${front}" (subreddit:mtgrules OR subreddit:EDH)`)}`;
  return (
    <section data-card-rulings className="mt-[16px] overflow-hidden rounded-[10px] md:mt-[22px]" style={{ background: "var(--bg)", border: "1px solid var(--border)" }}>
      {rulings.length > 0 ? (
        <h3 className="m-0">
          <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}
            className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-[12px] border-0 bg-transparent px-[16px] py-[12px] text-left md:px-[20px]">
            <span className="flex min-w-0 flex-col gap-[4px]">
              <span className="flex items-center gap-[7px] text-[14.5px] font-semibold text-[color:var(--fg)] md:text-[15px]">{copy.rulings}<Chevron kind="disclosure" open={open} /></span>
              <span className="text-[13px] font-normal text-[color:var(--fg-muted)]">{copy.rulingsLine(rulings.length, day(days[0]), days.length > 1)}</span>
            </span>
          </button>
        </h3>
      ) : (
        <div className="flex min-h-[60px] flex-col justify-center gap-[4px] px-[16px] py-[12px] md:px-[20px]">
          <h3 className="m-0 text-[14.5px] font-semibold text-[color:var(--fg)] md:text-[15px]">{copy.rulings}</h3>
          <p className="m-0 text-[13px] text-[color:var(--fg-muted)]">{copy.rulingsNone}</p>
        </div>
      )}
      {open ? (
        <div ref={first} id={id} className="px-[16px] pb-[14px] pt-[2px] md:px-[20px] md:pb-[18px]">
          {days.map((d) => (
            <div key={d} className="mb-[14px]">
              {days.length > 1 ? <h4 className={`${LABEL} mb-[8px]`}>{day(d)}</h4> : null}
              <ul className="m-0 flex list-none flex-col gap-[12px] p-0">
                {rulings.filter((r) => r.date === d).map((r) => (
                  <li key={r.text} className="relative pl-[15px] text-[13.5px] leading-[1.6] text-[color:var(--fg-body)] [text-wrap:pretty] md:text-[14.5px]">
                    <span aria-hidden className="absolute left-0 top-[8px] h-[5px] w-[5px] rotate-45 bg-[color:var(--accent)] opacity-70 md:top-[9px]" />
                    <RulesLine text={r.text} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="m-0 text-[12px] text-[color:var(--fg-muted)]">{copy.from}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-[12px] gap-y-[2px] px-[16px] py-[10px] md:px-[20px]" style={{ borderTop: "1px solid var(--border)" }}>
        <ExternalLink href={reddit} label={copy.reddit} />
        <span className="text-[12.5px] text-[color:var(--fg-muted)]">{copy.redditLine}</span>
      </div>
    </section>
  );
}
