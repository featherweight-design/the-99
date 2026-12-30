import type { ReactNode } from "react";
import { BRACKET_NAMES } from "../../lib/copy/deck-analysis";
import { dollars } from "../../lib/copy/dollars";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import { landingCopy } from "../../lib/copy/landing";
import { GUIDED_V2_UNITS } from "../../lib/guided/constants";
import { keyCards, winCards, type ReadyCard } from "../../lib/guided/ready-v2";
import type { GuidedState } from "../../lib/guided/store";
import type { LandingClaims } from "../../lib/public/landing-claims";
import { BracketMark } from "../decks/bracket-mark";
import { FadingImg } from "../ui/hydrated-art";
import { CostChip } from "./demo/demo-tabs";
import { Icon } from "./icons";
import { Lead, rise, Section } from "./section";

const c = landingCopy.guided;
const ready = guidedBuildCopy.run.result;
/** The demo's Guided build step, opened from its address (`demo.tsx` reads it on load). */
const DEMO_STEP = 4;
/** How many of each the picture draws: enough to show what a reason reads like, never the whole screen. */
const SHOWN = 2;

const KICK = "font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]";

function Card({ card, role }: { card: ReadyCard; role?: string }) {
  return (
    <li className={`grid grid-cols-[auto_minmax(0,1fr)] items-start gap-[12px] rounded-[10px] border border-solid ${role ? "border-[color:var(--border)]" : "border-[color:color-mix(in_oklab,var(--accent)_45%,var(--border))]"} bg-[color:var(--surface-sunken)] p-[10px]`}>
      {card.imageUri && (
        <span className="block h-[101px] w-[72px] overflow-hidden rounded-[5px] md:h-[123px] md:w-[88px]">
          <FadingImg src={card.imageUri} alt="" loading="lazy" className="block h-full w-full object-cover" />
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-[3px]">
        {role && <span className={KICK}>{(ready.roles.one as Record<string, string>)[role] ?? role}</span>}
        <b className="text-[13.5px] font-semibold text-[color:var(--fg)]">{card.name}</b>
        <span className="text-pretty text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{card.reason}</span>
      </span>
    </li>
  );
}

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <span className={`flex min-w-0 flex-col gap-[3px] px-[12px] py-[8px] ${wide ? "col-span-2" : ""}`}>
      <span className={KICK}>{label}</span>
      <span className="flex min-w-0 items-center gap-[6px] text-[14px] font-semibold text-[color:var(--fg)]">{children}</span>
    </span>
  );
}

/** The top of a finished build's Ready screen, from the demo's stored run: static markup, as the hero phone is. */
function Shot({ run, deckName }: { run: GuidedState; deckName: string }) {
  const roles = run.roles ?? [];
  const wins = winCards(roles, run.facts?.winCons ?? []);
  const shown = new Set([...Object.values(run.plan?.cards ?? {}), ...wins].map((x) => x.oracleId));
  const keys = keyCards(roles, shown).slice(0, SHOWN);
  const bracket = run.bracketTarget as 2 | 3 | 4;
  const cents = run.toBuy?.cents ?? run.buyTotalCents ?? 0;
  const heading = "m-0 font-sans text-[14px] font-semibold text-[color:var(--fg)]";
  return (
    <div role="img" aria-label={c.frameLabel(deckName)} className="anim-gentle-in overflow-hidden rounded-[16px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] shadow-[0_18px_50px_rgba(0,0,0,0.35)]" style={rise(2)}>
      <div aria-hidden className="flex flex-col gap-[14px] p-[16px] md:p-[22px]">
        <p className="m-0 font-display text-[20px] text-[color:var(--fg)] md:text-[24px]">{ready.title(deckName)}</p>
        <div className="grid grid-cols-2 gap-[2px] rounded-[10px] bg-[color:var(--surface-sunken)] p-[3px] md:grid-cols-4">
          <Fact label={ready.themesFact} wide><span className="truncate">{(run.themes ?? []).map((t) => t.label).join(" · ")}</span></Fact>
          <Fact label={ready.facts.bracket}><BracketMark bracket={bracket} px={22} />{BRACKET_NAMES[bracket]}</Fact>
          <Fact label={ready.facts.toBuy}><span className="font-mono text-[12px] font-normal text-[color:var(--fg-body)]">{cents > 0 ? dollars(cents) : ready.none}</span></Fact>
        </div>
        <p className={heading}>{ready.roles.names.wincon}</p>
        <ul className="m-0 -mt-[6px] grid list-none gap-[8px] p-0 xl:grid-cols-2">{wins.slice(0, SHOWN).map((x) => <Card key={x.oracleId} card={x} />)}</ul>
        <p className={heading}>{ready.roles.key}</p>
        <ul className="m-0 -mt-[6px] grid list-none gap-[8px] p-0 xl:grid-cols-2">{keys.map(({ card, role }) => <Card key={card.oracleId} card={card} role={role} />)}</ul>
      </div>
    </div>
  );
}

/** The tools for a deck that already stands, under the build: each one's name, cost, tip and example are the credits list's own. */
function MoreTools({ suggestedTwo }: { suggestedTwo: boolean }) {
  const tools = c.more.ids.flatMap((id) => landingCopy.tools.filter((t) => t.id === id));
  return (
    <div className="mt-[40px] md:mt-[52px]">
      <h3 className="m-0 font-sans text-[18px] font-semibold text-[color:var(--fg)] md:text-[20px]">{c.more.title}</h3>
      <ul className="m-0 mt-[16px] grid list-none gap-[14px] p-0 md:gap-[18px] lg:grid-cols-3">
        {tools.map((tool, i) => (
          <li key={tool.id} className="anim-gentle-in flex flex-col gap-[10px] lg:row-span-4 lg:grid lg:grid-rows-subgrid rounded-[14px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-inset)] p-[16px] md:p-[20px]" style={rise(i)}>
            <span className="flex items-center gap-[10px] text-[color:var(--accent-text)]">
              <Icon name={tool.icon} size={20} />
              <h4 className="m-0 min-w-0 flex-1 font-sans text-[16px] font-semibold text-[color:var(--fg)]">{tool.name}</h4>
            </span>
            <p className="m-0 text-pretty text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{tool.tip}</p>
            <div className="flex flex-col gap-[6px] rounded-[10px] bg-[color:var(--surface-sunken)] p-[12px]">
              {tool.example.ask && <span className="text-[12.5px] italic text-[color:var(--fg-muted)]">{tool.example.ask}</span>}
              {tool.example.rows.map(([mark, name, why]) => (
                <span key={name} className="flex items-baseline gap-[8px] text-[12.5px] leading-[1.45]">
                  {mark && <b className={`w-[8px] flex-none font-mono font-semibold ${mark === "+" ? "text-[color:var(--success)]" : "text-[color:var(--fg-muted)]"}`}>{mark}</b>}
                  <span className="min-w-0 text-pretty text-[color:var(--fg-muted)]"><b className="font-semibold text-[color:var(--fg)]">{name}</b> {why}</span>
                </span>
              ))}
            </div>
            <span className="flex"><CostChip cost={{ kind: "credit", label: tool.id === "suggested" && suggestedTwo ? landingCopy.credits.suggestedV2 : landingCopy.credits.one }} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Guided build, after How it works: what the reader chooses, what they get, and the top of a finished build beside it. */
export function Guided({ run, deckName, welcome, suggestedTwo }: { run: GuidedState; deckName: string; welcome: LandingClaims["welcome"]; suggestedTwo: boolean }) {
  return (
    <Section id="landing-guided" eyebrow={c.eyebrow} title={c.title} testId="landing-guided" lead={<Lead>{c.lead}</Lead>}>
      <div className="mt-[24px] grid gap-[24px] lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:items-start lg:gap-[48px] xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-[20px]">
          <ol className="m-0 flex list-none flex-col gap-[18px] p-0">
            {c.steps.map((s, i) => (
              <li key={s.title} className="anim-gentle-in grid grid-cols-[44px_1fr] gap-x-[14px]" style={rise(i)}>
                <span className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] border border-solid border-[color:color-mix(in_oklab,var(--accent)_50%,var(--border-strong))] bg-[color:color-mix(in_oklab,var(--accent)_8%,transparent)] text-[color:var(--accent-text)]">
                  <Icon name={s.icon} />
                </span>
                <span className="flex flex-col gap-[3px]">
                  <h3 className="m-0 font-sans text-[16px] font-semibold text-[color:var(--fg)]">{s.title}</h3>
                  <p className="m-0 text-pretty text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{s.line}</p>
                </span>
              </li>
            ))}
          </ol>
          <p className="m-0 flex flex-wrap items-center gap-x-[10px] gap-y-[6px] text-[13.5px] text-[color:var(--fg-body)]">
            <CostChip cost={{ kind: "credit", label: c.cost(GUIDED_V2_UNITS) }} />
            {welcome && welcome.units >= GUIDED_V2_UNITS && <span>{c.welcome(welcome.units)}</span>}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-[12px]">
          <Shot run={run} deckName={deckName} />
          <a href={`?demo=step-${DEMO_STEP}#landing-demo`} data-demo-step={DEMO_STEP} className="inline-flex min-h-[44px] items-center self-start text-[14px] text-[color:var(--fg)] underline decoration-[color:var(--fg-faint)] underline-offset-[3px]">{c.open}</a>
        </div>
      </div>
      <MoreTools suggestedTwo={suggestedTwo} />
    </Section>
  );
}
