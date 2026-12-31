import type { ReactNode } from "react";
import { landingCopy } from "../../lib/copy/landing";
import { formatCents } from "../../lib/cards/price-fact";
import { FadingImg } from "../ui/hydrated-art";
import { CostChip } from "./demo/demo-tabs";
import { Lead, rise, Section } from "./section";
import { TrackerShot } from "./tracker-shot";

const c = landingCopy.friends;
const scryfall = (kind: "normal" | "art_crop", id: string) => `https://cards.scryfall.io/${kind}/front/${id[0]}/${id[1]}/${id}.jpg`;

/** Extraplanar Lens and Chandra's Ignition for Thassa's Oracle. The pictures' own example, as the hero phone's: made-up friends, real cards, and the prices on the day it was drawn. */
const TRADE = {
  them: { label: c.trade.shot.them, cards: [{ id: "f050a675-c6a2-4d0d-bac6-1d8c51ecf824", cents: 1417 }, { id: "960f45a3-f9cf-41e6-b813-f3dee620a944", cents: 594 }] },
  you: { label: c.trade.shot.you, cards: [{ id: "726e8b29-13e9-4138-b6a9-d2a0d8188d1c", cents: 2265 }] },
} as const;

const FRAME = "overflow-hidden rounded-[14px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--bg)] shadow-[0_14px_36px_rgba(0,0,0,0.3)]";

function Side({ label, cards }: { label: string; cards: readonly { id: string; cents: number }[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-[10px] border-l border-solid border-l-[color:var(--border)] p-[14px] first:border-l-0 md:p-[16px]">
      <span className="font-mono text-[10px] font-medium uppercase tracking-[.12em] text-[color:var(--fg-faint)]">{label}</span>
      <span className="flex gap-[8px]">
        {cards.map((card) => (
          <span key={card.id} className="relative block w-[min(92px,calc((100%-8px)/2))] flex-none overflow-hidden border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] [aspect-ratio:63/88] [border-radius:4.5%/3.2%]">
            <FadingImg src={scryfall("normal", card.id)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          </span>
        ))}
      </span>
      <span className="mt-auto flex items-baseline gap-[8px]">
        <b className="font-sans text-[17px] font-semibold text-[color:var(--fg)]">{formatCents(cards.reduce((sum, x) => sum + x.cents, 0))}</b>
        <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{c.trade.shot.cards(cards.length)}</span>
      </span>
    </div>
  );
}

function TradeShot() {
  return (
    <div role="img" aria-label={c.trade.frameLabel} className={`${FRAME} flex flex-col max-lg:min-h-[344px] lg:aspect-[1180/820]`}>
      <div aria-hidden="true" className="flex flex-1 flex-col">
        <p className="m-0 flex items-center gap-[10px] border-b border-solid border-b-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[16px] py-[12px] font-display text-[16px] font-bold text-[color:var(--fg)]">
          <i className="block h-[7px] w-[7px] rotate-45 bg-[color:var(--accent)]" />
          {c.trade.shot.title}
        </p>
        <div className="grid flex-1 grid-cols-2"><Side {...TRADE.them} /><Side {...TRADE.you} /></div>
        <div className="flex gap-[8px] border-t border-solid border-t-[color:var(--border)] px-[16px] py-[12px] font-sans text-[13px] font-semibold">
          <span className="rounded-[8px] bg-[color:var(--fg)] px-[16px] py-[7px] text-[color:var(--bg)]">{c.trade.shot.yes}</span>
          <span className="rounded-[8px] border border-solid border-[color:var(--border-strong)] px-[16px] py-[7px] text-[color:var(--fg)]">{c.trade.shot.no}</span>
          <span className="px-[8px] py-[8px] text-[color:var(--fg)]">{c.trade.shot.counter}</span>
        </div>
      </div>
    </div>
  );
}

function Panel({ copy, picture, n, children }: { copy: { title: string; line: string; points: readonly string[] }; picture: ReactNode; n: number; children?: ReactNode }) {
  return (
    <article className="anim-gentle-in flex min-w-0 flex-col gap-[18px]" style={rise(n)}>
      {picture}
      <div className="flex flex-col gap-[8px]">
        <span className="flex items-center gap-[10px]">
          <h3 className="m-0 font-sans text-[18px] font-semibold text-[color:var(--fg)] md:text-[20px]">{copy.title}</h3>
          <CostChip cost={{ kind: "free", label: c.free }} />
        </span>
        <p className="m-0 max-w-[520px] text-pretty text-[14.5px] leading-[1.6] text-[color:var(--fg-body)]">{copy.line}</p>
        <ul className="m-0 flex list-none flex-col gap-[4px] p-0">
          {copy.points.map((point) => (
            <li key={point} className="flex gap-[8px] text-[13.5px] leading-[1.5] text-[color:var(--fg-muted)]">
              <span aria-hidden="true" className="mt-[7px] h-[5px] w-[5px] flex-none rotate-45 bg-[color:var(--fg-faint)]" />
              {point}
            </li>
          ))}
        </ul>
        {children}
      </div>
    </article>
  );
}

/** Trading and the life tracker, after the deck tools (Hugh, 2026-12-30). Both pictures are static markup, as the hero phone is. */
export function Friends({ demoStep, played }: { demoStep: number | null; played: Parameters<typeof TrackerShot>[0]["played"] }) {
  return (
    <Section id="landing-friends" eyebrow={c.eyebrow} title={c.title} testId="landing-friends" lead={<Lead>{c.lead}</Lead>}>
      <div className="mt-[24px] grid gap-[40px] lg:grid-cols-2 lg:gap-[36px]">
        <Panel copy={c.trade} picture={<TradeShot />} n={0} />
        <Panel copy={c.tracker} picture={<TrackerShot label={c.tracker.frameLabel} played={played} />} n={1}>
          {demoStep !== null && <a href={`?demo=step-${demoStep}#landing-demo`} data-demo-step={demoStep} className="inline-flex min-h-[44px] items-center self-start text-[14px] text-[color:var(--fg)] underline decoration-[color:var(--fg-faint)] underline-offset-[3px]">{c.tracker.open}</a>}
        </Panel>
      </div>
    </Section>
  );
}
