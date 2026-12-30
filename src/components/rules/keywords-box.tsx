"use client";
// The keyword definitions, searchable: on the Rules page and in the life tracker's guide.
import { useState } from "react";
import { rulesCopy } from "../../lib/copy/rules";
import { KEYWORDS } from "../../lib/rules/keywords";
import { RulesLine } from "../cards/oracle-text";
import { RuleNumber } from "../cards/card-rules";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "../decks/deck-box";
import { PageMark, LoreMark } from "../ui/empty-marks";
import { SearchIcon } from "../ui/search-icon";

const copy = rulesCopy.page;

export function Keywords({ start }: { start: string }) {
  const [q, setQ] = useState(start);
  const t = q.trim().toLowerCase();
  const rows = KEYWORDS.filter((k) => k.name.toLowerCase().includes(t));
  return (
    <DeckBox className="!mt-0">
      <DeckBoxBand title={copy.tabs.keywords} count={rows.length} />
      <div className="px-[14px] pt-[14px] md:px-[16px]">
        <label className="flex h-[44px] items-center gap-[10px] rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--bg)] px-[13px] text-[color:var(--fg-muted)]">
          <SearchIcon />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={copy.search} aria-label={copy.search}
            className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] text-[color:var(--fg)] outline-none placeholder:text-[color:var(--fg-muted)] md:text-[14.5px]" />
        </label>
      </div>
      {rows.length > 0 ? (
        <dl className="m-0 px-[14px] pb-[4px] pt-[6px] md:px-[16px]">
          {rows.map((k) => (
            <div key={k.name} className="grid grid-cols-[1fr_auto] items-center gap-x-[12px] py-[6px] [border-bottom:1px_solid_var(--border)] last:[border-bottom:0] md:grid-cols-[170px_1fr_auto] md:items-baseline md:py-[13px]">
              <dt className="text-[15px] font-semibold text-[color:var(--fg)]"><RulesLine text={k.as ?? k.name} /></dt>
              <dd className="order-3 col-span-2 m-0 pb-[8px] text-[14px] leading-[1.55] text-[color:var(--fg-body)] [text-wrap:pretty] md:order-none md:col-span-1 md:pb-0">
                <RulesLine text={k.text} />
                {k.card ? <span className="mt-[3px] block text-[12.5px] text-[color:var(--fg-muted)]">{copy.printed(k.card)}</span> : null}
              </dd>
              <dd className="m-0"><RuleNumber k={k} /></dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="flex flex-col items-center px-[24px] pb-[36px] pt-[26px] text-center">
          <PageMark mark={(size) => <LoreMark size={size} />} />
          <h3 className="m-0 mt-[14px] font-display text-[18px] font-semibold text-[color:var(--fg)]">{copy.none.title}</h3>
          <p className="m-0 mt-[6px] max-w-[360px] text-[14px] leading-[1.55] text-[color:var(--fg-body)] [text-wrap:balance]">{copy.none.body(q.trim())}</p>
        </div>
      )}
      <DeckBoxFoot>
        <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)] [text-wrap:pretty]">{copy.source}</span>
      </DeckBoxFoot>
    </DeckBox>
  );
}
