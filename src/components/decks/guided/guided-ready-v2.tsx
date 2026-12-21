"use client";

// Guided build v2's Ready parts (handoff addendum-ready-trust, R1b): the Themes fact (R4), What we weighed (R2) and What's in the 99
// (R3). A draft run that stored its themes draws the Themes fact; What we weighed needs its facts, What's in the 99 its roles. A v1 run
// never reaches them.
import { useId, useState, type ReactNode } from "react";
import { BRACKET_NAMES } from "../../../lib/copy/deck-analysis";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { avgText, roleTiles, type GuidedFacts, type ReadyRole, type ReadyTheme } from "../../../lib/guided/ready-v2";
import type { StrategyKey } from "../../../lib/strategy/score";
import { BracketMark } from "../bracket-mark";
import { StrategyIcon } from "../strategy-icon";

const copy = guidedBuildCopy.run.result;
const landsLine = (avg: number, reveals: number) => {
  const w = copy.weighed;
  const tail = reveals === 0 ? "" : ` ${reveals === 1 ? w.revealsOne : w.reveals(reveals)}`;
  return w.landsLine(avgText(avg)) + tail;
};
const landsTileLine = (basics: number, others: number) => {
  const r = copy.roles;
  return r.lands(basics === 1 ? r.basicOne : r.basics(basics), others === 1 ? r.otherOne : r.others(others));
};
const KICK = "font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]";
const CHECK = "mt-[1px] flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--accent)_22%,var(--surface))] font-mono text-[10px] text-[color:var(--accent-text)]";

/** R4: the lead theme's icon, the lead in semibold, the rest after it in body ink, on one truncating line. Spans two fact cells. */
export function ThemesFact({ themes, fallbackKey }: { themes: readonly ReadyTheme[]; /** The run's strategy pick: its icon leads when the lead theme has no key (READINESS 2). */ fallbackKey: string | null }) {
  const [lead, ...rest] = themes;
  if (!lead) return null;
  const icon = lead.key ?? fallbackKey;
  return (
    <div className="col-span-2 flex min-w-0 flex-col gap-[3px] rounded-[7px] px-[12px] py-[8px]">
      <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{copy.themesFact}</span>
      <span className="flex min-w-0 items-baseline gap-[6px] text-[14px] font-semibold text-[color:var(--fg)]">
        {icon && <span className="self-center text-[color:var(--accent-text)]"><StrategyIcon strategy={icon as StrategyKey} size={14} /></span>}
        <span className="min-w-0 truncate">{lead.label}{rest.length > 0 && <span className="font-normal text-[color:var(--fg-body)]">{` · ${rest.map((t) => t.label).join(" · ")}`}</span>}</span>
      </span>
    </div>
  );
}

/** R2: up to seven rows, each a fact code checked on the draft. The bracket row leads with the bracket's mark, the rest with a check. */
export function Weighed({ facts, commanderName, bracket, money }: {
  facts: GuidedFacts;
  /** Null when the run did not store it: the read row then has no honest head and is left out. */
  commanderName: string | null;
  bracket: 2 | 3 | 4;
  /** The money row's head, as the pool mode words it. */
  money: string;
}) {
  const w = copy.weighed;
  const rows: { head: string; line: ReactNode; mark?: ReactNode }[] = [
    ...(facts.notes.length > 0 && commanderName ? [{ head: w.read(commanderName), line: facts.notes.join(" ") }] : []),
    { head: w.lands(facts.lands.count), line: landsLine(facts.lands.avg, facts.lands.reveals) },
    { head: w.bracket(BRACKET_NAMES[bracket]), line: w.bracketLine(facts.gameChangers, facts.gcMax, bracket, facts.combos), mark: <BracketMark bracket={bracket} px={22} /> },
    { head: money, line: w.moneyLine(facts.spares) },
    ...(facts.winCons.length > 0 ? [{ head: w.winCons, line: w.winConsLine(facts.winCons) }] : []),
    ...(facts.wordsHeld.length > 0 ? [{ head: w.words, line: w.wordsLine(facts.wordsHeld) }] : []),
    ...(facts.criticSwaps > 0 ? [{ head: facts.criticSwaps === 1 ? w.criticOne : w.critic(facts.criticSwaps), line: w.criticLine }] : []),
  ];
  return (
    <section data-testid="guided-weighed" className="flex flex-col gap-[12px] rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[14px] md:p-[16px]">
      <h3 className={`m-0 font-normal ${KICK}`}>{w.label}</h3>
      <ul className="m-0 grid list-none grid-cols-1 gap-[12px] p-0 md:grid-cols-2 md:gap-x-[20px]">
        {rows.map((r) => (
          <li key={r.head} className="flex items-start gap-[10px]">
            {r.mark ? <span aria-hidden className="-ml-[2px] -mt-[1px] flex w-[22px] flex-none justify-center">{r.mark}</span> : <span aria-hidden className={CHECK}>✓</span>}
            <span className="flex min-w-0 flex-col gap-[2px]">
              <span className="text-[13.5px] font-semibold leading-[1.35] text-[color:var(--fg)]">{r.head}</span>
              <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{r.line}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** R3: a tile per role; one opens at a time, a disclosure over its cards and the build's reason for each. All closed on arrival. */
export function Roles({ roles, lands, basics }: { roles: readonly ReadyRole[]; lands: number; basics: number }) {
  const r = copy.roles;
  const [open, setOpen] = useState<string | null>(null);
  const panelId = useId();
  const tiles = roleTiles(roles, lands);
  const total = tiles.reduce((n, t) => n + t.n, 0);
  // The lands entry (the mana base's cards) is for the Ready cards round's own Lands panel; the Lands tile here keeps its line.
  const group = roles.find((g) => g.role === open && g.role !== "lands") ?? null;
  return (
    <section data-testid="guided-roles" className="flex flex-col gap-[10px]">
      <div className="flex flex-col gap-[2px]">
        <h3 className="m-0 font-sans text-[15px] font-semibold text-[color:var(--fg)]">{r.label(total)}</h3>
        <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{r.hint}</span>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-[6px] p-0 md:grid-cols-4">
        {tiles.map((t) => {
          const on = open === t.role;
          return (
            <li key={t.role} className="flex">
              <button type="button" aria-expanded={on} aria-controls={on ? panelId : undefined} onClick={() => setOpen(on ? null : t.role)}
                className={"flex min-h-[44px] flex-1 cursor-pointer items-center justify-between gap-[8px] rounded-[8px] border border-solid px-[12px] py-[8px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] md:min-h-[40px] "
                  + (on ? "border-[color:var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_10%,var(--surface))]" : "border-[color:var(--border-strong)] bg-[color:var(--surface)]")}>
                <span className="text-[13px] text-[color:var(--fg)]">{(r.names as Record<string, string>)[t.role] ?? t.role}</span>
                <span className="flex items-center gap-[6px] font-mono text-[12px] text-[color:var(--fg-body)]">{t.n}<span aria-hidden className="text-[10px] text-[color:var(--fg-faint)]">{on ? "▴" : "▾"}</span></span>
              </button>
            </li>
          );
        })}
      </ul>
      {open === "lands" && <p id={panelId} className="m-0 rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[12px_14px] text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{landsTileLine(basics, Math.max(0, lands - basics))}</p>}
      {group && (
        <ul id={panelId} aria-label={(r.names as Record<string, string>)[group.role] ?? group.role} className="m-0 flex list-none flex-col rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-0">
          {group.cards.map((c) => (
            <li key={c.name} className="flex flex-col gap-[2px] border-0 border-t border-solid border-[color:var(--border)] p-[10px_14px] first:border-t-0">
              <span className="flex flex-wrap items-baseline gap-x-[8px] text-[13.5px] font-semibold text-[color:var(--fg)]">{c.name}
                {c.kept && <span className="font-mono text-[9.5px] font-normal uppercase tracking-[0.08em] text-[color:var(--accent-text)]">{r.kept}</span>}
                {c.buy && <span className="font-mono text-[9.5px] font-normal uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{r.buy}</span>}
              </span>
              {c.reason && <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{c.reason}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
