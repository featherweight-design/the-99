"use client";
// Rules in the life tracker (stack guide R1), opened from the Menu. Three tabs: the stack, "Can I respond?", and the
// keyword definitions from /rules. The stack is a pile the table builds: add what was played, press Everyone passes, and it
// says whose turn it is to act and which rule says so. It asks something only when the answer changes the result: whose
// turn it is, an order a player picks, what a counterspell stopped, and whether a sacrifice was a cost.
//
// Drawn like a player's sheet: the whole screen on a phone, turned by its own button because the device lies flat. Its
// steps are its own list, so its Undo never touches a life total. No AI, and no network except card search.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ANSWERS, stackGuideCopy as copy, type Answer, type Who } from "../../lib/copy/stack-guide";
import { PersonInitials, PersonName, PersonText, personAttrs, type PersonParts } from "../../lib/person-name";
import { RULES_URL } from "../../lib/rules/keywords";
import { begun, from, frames, newStack, picksOrder, replay, RULE, splitSecond, triggerOrder, undoStack, type Event, type Kind, type NewItem, type StackItem, type StackSession, type StackState } from "../../lib/rules/stack";
import { countersAs, type StackCard } from "../../lib/rules/stack-card";
import type { PlaySeat } from "../../lib/tracker/seat";
import type { Cell } from "../../lib/tracker/layouts";
import { EXAMPLE_ACTIVE, EXAMPLE_SEATS, EXAMPLE_STEPS } from "../../lib/rules/example";
import { TurnOrder } from "../rules/turn-order";
import { HowStackWorks } from "../rules/how-stack-works";
import { Keywords } from "../rules/keywords-box";
import { useYieldMoment } from "../moments/moments-context";
import { Checkbox } from "../ui/checkbox";
import { PanelMark } from "../ui/empty-marks";
import { FadingImg } from "../ui/hydrated-art";
import { LinkOutLabel } from "../ui/link-out-icon";
import { SearchIcon } from "../ui/search-icon";
import { AFFIX_FOCUS, AFFIX_INPUT } from "../ui/text-field";
import { UndoIcon } from "./icons";

type Tab = "stack" | "respond" | "keywords";
export type StackTab = Tab;
export type StackView = { v: "main" } | { v: "add"; seat: number; kind: Kind; pending: NewItem[] } | { v: "order"; items: NewItem[]; seat: number } | { v: "how" } | { v: "example" };
type View = StackView;
/** Card search, a server action (`app/play/stack-actions.ts`). Without a signal a typed name does the job. */
export type StackSearch = (q: string) => Promise<StackCard[]>;

const MAIN = "relative flex h-[52px] min-w-0 flex-1 cursor-pointer items-center justify-center rounded-[10px] border-0 bg-[color:var(--accent)] px-3 text-[16px] font-semibold text-[color:var(--bg)] disabled:cursor-default disabled:opacity-50";
const SIDE = "relative flex h-[48px] min-w-0 flex-1 cursor-pointer items-center justify-center rounded-[10px] border-0 bg-[color:var(--elevated)] px-3 text-[15px] font-semibold text-[color:var(--fg)] shadow-[inset_0_0_0_1px_var(--border-strong)] disabled:cursor-default disabled:opacity-50";
const ROUND = "relative grid size-[44px] shrink-0 place-items-center rounded-full bg-[color:var(--elevated)] text-[color:var(--fg)] shadow-[inset_0_0_0_1px_var(--border-strong)] disabled:opacity-50";
const TEXT = "relative flex min-h-[44px] cursor-pointer items-center border-0 bg-transparent px-1 text-[14px] font-semibold text-[color:var(--accent-text)]";
const LABEL = "m-0 text-[14px] font-semibold text-[color:var(--fg)]";
const PICK = "cursor-pointer rounded-[10px] border border-solid text-[14px] font-semibold leading-[1.2] disabled:cursor-default disabled:opacity-50 ";
const pickInk = (on: boolean) => (on ? "border-[color:var(--accent)] bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] text-[color:var(--fg)]" : "border-[color:var(--border-strong)] bg-transparent text-[color:var(--fg-body)]");
const WASH = { borderColor: "color-mix(in srgb, var(--accent) 40%, transparent)", background: "color-mix(in srgb, var(--accent) 8%, transparent)" };

const TurnIcon = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20.5 3.5v4.6h-4.6" /></svg>;
const Arrow = ({ up }: { up?: boolean }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} /></svg>;
/** The empty stack: three cards piled flat, the top one lit. */
function StackMark({ size = 100 }: { size?: number }) {
  return (
    <svg width={size * 1.25} height={size} viewBox="0 0 150 120" fill="none" aria-hidden>
      {[62, 44].map((y, i) => <path key={y} d={`M75 ${y}l58 24-58 24-58-24z`} fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.6" strokeLinejoin="round" opacity={i ? 1 : 0.75} />)}
      <path d="M75 20l58 24-58 24-58-24z" fill="color-mix(in srgb, var(--accent) 22%, var(--surface))" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M75 34l8 10-8 10-8-10z" fill="var(--accent)" />
    </svg>
  );
}

function Face({ seat, size }: { seat: PlaySeat; size: string }) {
  return seat.art ? <FadingImg src={seat.art} alt="" className={`${size} rounded-full object-cover object-top`} /> : <span aria-hidden className={`${size} grid place-items-center rounded-full bg-[color:var(--elevated)] font-display font-bold text-[color:var(--fg-muted)]`}><PersonInitials n={seat.name} /></span>;
}
function Rule({ n }: { n: string }) {
  return <a href={RULES_URL} target="_blank" rel="noopener" className="relative inline-flex whitespace-nowrap font-mono text-[11.5px] text-[color:var(--accent-text)] no-underline after:absolute after:-inset-x-2 after:-inset-y-3.5 after:content-['']"><LinkOutLabel>{copy.rule(n)}</LinkOutLabel></a>;
}

export function StackGuide({ seats, session, onEvents, tracked, rot = 0, tablet = false, onTurn, onClose, search, tab: startTab = "stack", view: startView = { v: "main" }, spread = false }: {
  seats: readonly PlaySeat[];
  /** The game's stack, which the tracker keeps, so closing this and coming back finds it (`syncStack`). */
  session: StackSession;
  onEvents: (events: readonly Event[]) => void;
  /** Turns are tracked, so the tracker's own turn is offered as the answer. */
  tracked: boolean;
  rot?: Cell["rot"];
  /** A tablet draws it over part of the table, as a player's sheet does, so the far life totals stay in view. */
  tablet?: boolean;
  onTurn: () => void;
  onClose: () => void;
  search: StackSearch;
  tab?: Tab;
  view?: View;
  /** Every answer and choice open at once, so each line can be read and edited (the admin's preview). */
  spread?: boolean;
}) {
  const { start, events } = session;
  const active = start.active;
  const [tab, setTab] = useState<Tab>(startTab);
  const [view, setView] = useState<View>(startView);
  const [whose, setWhose] = useState<number | null>(tracked ? active : null);
  const state = useMemo(() => replay(start, events), [start, events]);
  const add = (...e: Event[]) => onEvents([...events, ...e]);
  const who = (n: number) => { const x = seats.find((y) => y.seat === n)!; return { name: x.name, you: x.you }; };
  const sideways = rot === 90 || rot === -90;
  const closeRef = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const yieldMoment = useYieldMoment();
  useEffect(() => yieldMoment(), [yieldMoment]);
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), []);
  // A press that swaps the screen takes its own button away, and focus with it: keep it here, so Escape and the next Tab still work.
  useEffect(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true }); }, [tab, view, events]);
  const begin = () => { if (whose === null) return; if (whose !== state.active) add({ t: "turn", seat: whose }); setView({ v: "add", seat: whose, kind: "spell", pending: [] }); };
  const put = (items: NewItem[]) => {
    const pick = items.length > 1 ? picksOrder(items)[0] : undefined;
    if (pick !== undefined) return setView({ v: "order", items, seat: pick });
    add(items[0].kind === "trigger" ? { t: "triggers", items } : { t: "play", item: items[0] });
    setView({ v: "main" });
  };

  return (
    <div className="absolute inset-0 z-40" style={{ containerType: "size" }}>
      {tablet ? <button type="button" tabIndex={-1} aria-hidden onClick={onClose} className="absolute inset-0 cursor-default border-0 bg-[rgba(0,0,0,.42)]" /> : null}
      <div className="absolute left-1/2 top-1/2" style={{ width: sideways ? "100cqh" : "100%", height: sideways ? "100cqw" : "100%", transform: `translate(-50%, -50%) rotate(${rot}deg)` }}>
        <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={copy.title} onKeyDown={(e) => e.key === "Escape" && onClose()} data-testid="stack-guide"
          className={"@container flex flex-col outline-none bg-[color:var(--surface-raised)] text-[color:var(--fg)] " + (tablet ? "absolute inset-x-0 bottom-0 h-[58%] min-h-[470px] overflow-hidden rounded-t-[20px] shadow-[0_-12px_40px_rgba(0,0,0,.45),inset_0_1px_0_var(--border-strong)] motion-safe:animate-[sheet-up_.26s_cubic-bezier(.2,.8,.2,1)_both]" : "h-full w-full motion-safe:animate-[sheet-in_.26s_cubic-bezier(.2,.8,.2,1)]")}>
          <div className="flex flex-none flex-wrap items-center gap-x-2 [border-bottom:1px_solid_var(--border)] px-4 pt-2 @[700px]:flex-nowrap @[700px]:gap-x-5 @[700px]:px-6">
            <h2 className="m-0 mr-auto font-display text-[21px] font-bold @[700px]:mr-0">{copy.title}</h2>
            <div role="tablist" aria-label={copy.tabsAria} className="order-last -mb-px flex w-full gap-0.5 @[700px]:order-none @[700px]:mr-auto @[700px]:w-auto @[700px]:self-end">
              {(Object.keys(copy.tabs) as Tab[]).map((x) => (
                <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => setTab(x)}
                  className={"min-h-[44px] whitespace-nowrap border-b-2 px-3 text-[14px] font-semibold @[700px]:min-h-[50px] " + (tab === x ? "border-[color:var(--accent)] text-[color:var(--fg)]" : "border-transparent text-[color:var(--fg-muted)]")}>{copy.tabs[x]}</button>
              ))}
            </div>
            <button type="button" aria-label={copy.undo} disabled={undoStack(events) === events || view.v === "example"} onClick={() => { onEvents(undoStack(events)); setView({ v: "main" }); }} className={ROUND} data-testid="stack-undo"><UndoIcon size={20} /></button>
            <button type="button" aria-label={copy.turnAround} onClick={onTurn} className={ROUND} data-testid="stack-turn"><TurnIcon /></button>
            <button ref={closeRef} type="button" aria-label={copy.close} onClick={onClose} className={ROUND + " text-[24px] leading-none"}>×</button>
          </div>
          {tab === "keywords" ? <div className="min-h-0 flex-1 overflow-y-auto p-4 @[700px]:px-6"><Keywords /></div>
            : tab === "respond" ? <Respond holder={who(state.priority)} live={state.stack.length > 0} spread={spread} onSpecial={() => { add({ t: "special" }); setTab("stack"); }} />
            : view.v === "add" ? <Add key={view.pending.length} view={view} state={state} seats={seats} who={who} search={search} onBack={() => setView({ v: "main" })} onMore={(items) => setView({ ...view, kind: "trigger", pending: items })} onPut={put} />
            : view.v === "order" ? <Order view={view} state={state} who={who} onBack={() => setView({ v: "main" })} onPut={(items) => { add({ t: "triggers", items }); setView({ v: "main" }); }} />
            : view.v === "how" ? <Shell title={copy.how.title} onBack={() => setView({ v: "main" })}><HowStackWorks /><p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[color:var(--fg-muted)]">{copy.how.source}<Rule n="117" /><Rule n="405" /></p></Shell>
            : view.v === "example" ? <StackExample onDone={() => setView({ v: "main" })} />
            : !begun(events) ? (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto p-4 @[700px]:flex-row @[700px]:gap-14">
                <div className="flex flex-col items-center text-center">
                  <PanelMark mark={(size) => <StackMark size={size} />} />
                  <h3 className="m-0 mt-3 font-display text-[21px] font-semibold">{copy.empty.title}</h3>
                  <p className="m-0 mt-1.5 max-w-[320px] text-[14.5px] leading-[1.55] text-[color:var(--fg-body)] [text-wrap:balance]">{copy.empty.body}</p>
                </div>
                <div className="flex w-full max-w-[400px] flex-col gap-2.5">
                  <h4 className={LABEL}>{copy.empty.whose}</h4>
                  <Seats aria={copy.empty.whose} seats={seats.filter((x) => state.order.includes(x.seat))} value={whose} onPick={setWhose} who={who} />
                  <div className="mt-2 flex"><button type="button" className={MAIN} disabled={whose === null} onClick={begin} data-testid="stack-begin">{copy.empty.add}</button></div>
                  <div className="flex justify-center gap-5">
                    <button type="button" className={TEXT} onClick={() => setView({ v: "how" })} data-testid="stack-how">{copy.empty.how}</button>
                    <button type="button" className={TEXT} onClick={() => setView({ v: "example" })} data-testid="stack-example">{copy.empty.example}</button>
                  </div>
                </div>
              </div>
            ) : <Main state={state} seats={seats} who={who} add={add} onAdd={(seat, kind) => setView({ v: "add", seat, kind, pending: [] })} onOver={() => onEvents(events.filter((e) => e.t === "out"))} spread={spread} onHow={() => setView({ v: "how" })} onExample={() => setView({ v: "example" })} />}
        </div>
      </div>
    </div>
  );
}

type WhoOf = (n: number) => Who;
const label = (i: Pick<StackItem, "name" | "seat" | "kind">, who: WhoOf): string | PersonParts => i.name ?? copy.item(who(i.seat), i.kind);

function Seats({ aria, seats, value, onPick, who }: { aria: string; seats: readonly PlaySeat[]; value: number | null; onPick: (n: number) => void; who: WhoOf }) {
  return (
    <div role="radiogroup" aria-label={aria} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${seats.length > 4 ? 3 : seats.length}, minmax(0, 1fr))` }}>
      {seats.map((x) => (
        <button key={x.seat} type="button" role="radio" aria-checked={value === x.seat} onClick={() => onPick(x.seat)} className={PICK + "flex min-w-0 flex-col items-center gap-1.5 px-1 py-2.5 " + pickInk(value === x.seat)}>
          <Face seat={x} size="size-9" /><span className="max-w-full truncate">{who(x.seat).you ? copy.you : <PersonName n={who(x.seat).name} />}</span>
        </button>
      ))}
    </div>
  );
}

function Main({ state, seats, who, add, onAdd, onOver, onHow, onExample, coach, allPassed, spread }: { state: StackState; seats: readonly PlaySeat[]; who: WhoOf; add: (...e: Event[]) => void; onAdd: (seat: number, kind: Kind) => void; onOver: () => void; onHow?: () => void; onExample?: () => void; /** The example: this stands where the buttons do, and nothing above it can be pressed. */ coach?: ReactNode; /** The example, for the moment between the last pass and the top one happening. */ allPassed?: boolean; spread?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const holder = who(state.priority);
  const w = state.why;
  const line = w.k === "turn" ? (state.active === state.priority ? copy.why.turn(holder) : copy.why.turnOut(holder))
    : w.k === "played" ? copy.why.played(holder) : w.k === "triggers" ? copy.why.triggers(holder) : w.k === "passed" ? copy.why.passed(who(w.seat), holder)
    : w.k === "resolved" ? (state.active === state.priority ? copy.why.resolved(holder) : copy.why.turnOut(holder)) : w.k === "special" ? copy.why.special(who(w.seat)) : w.k === "left" ? copy.why.left(who(w.seat)) : copy.why.stepEnds(holder);
  const shows = (id: number) => open === id || !!spread;
  const split = splitSecond(state);
  const pile = [...state.stack].reverse();
  const batch = state.stack.filter((i) => state.batch.includes(i.id));
  const mixed = batch.length > 1 && batch[0].seat === state.active && batch[batch.length - 1].seat !== state.active;
  return (
    <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)_auto] @[700px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @[700px]:grid-rows-[minmax(0,1fr)_auto]">
      <div inert={!!coach} className="flex flex-col px-4 pt-3.5 @[700px]:col-start-2 @[700px]:row-start-1 @[700px]:overflow-y-auto @[700px]:px-6">
        <p className="m-0 font-display text-[25px] font-bold leading-[1.15]" aria-live="polite" data-testid="stack-holder">{allPassed ? copy.allPassed.title : <PersonText text={copy.has(holder)} />}</p>
        <p className={"m-0 mt-1.5 text-[14.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]" + (coach ? " min-h-[3em]" : "")}>{allPassed ? copy.allPassed.line : <PersonText text={line} />}</p>
        <p className="m-0 mt-1"><Rule n={allPassed ? RULE.stepEnds : w.k === "turn" && state.active !== state.priority ? "800.4j" : RULE[w.k]} /></p>
        <div className="mt-2">
          <TurnOrder size={40} aria={copy.seats} label={<PersonText text={copy.turnOrder(who(state.active))} />} note={{ acts: copy.acts, passed: copy.passed }} acts={allPassed ? null : state.priority} passed={state.passed}
            seats={from(state, state.active).map((n) => ({ id: n, name: who(n).you ? copy.you : <PersonName n={who(n).name} />, face: <Face seat={seats.find((x) => x.seat === n)!} size="size-10" /> }))} />
        </div>
      </div>
      <div inert={!!coach} className="flex min-h-0 flex-col overflow-y-auto px-4 pb-3 pt-3 @[700px]:col-start-1 @[700px]:row-span-2 @[700px]:row-start-1 @[700px]:[border-right:1px_solid_var(--border)] @[700px]:px-6 @[700px]:pt-4">
        {state.resolved ? (
          <div className="mb-3 rounded-[12px] border border-solid p-3" style={WASH} data-testid="stack-resolved">
            <p className="m-0 text-[15px] font-semibold"><PersonText text={copy.resolved.title(label(state.resolved, who))} /></p>
            <p className="m-0 mt-0.5 text-[13.5px] leading-[1.5] text-[color:var(--fg-body)]">{copy.resolved.line}</p>
            {state.askCountered && !coach ? (
              <>
                <p className={LABEL + " mt-2.5"}>{copy.resolved.ask}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {pile.map((i) => <button key={i.id} type="button" onClick={() => add({ t: "countered", id: i.id })} className={PICK + "min-h-[44px] max-w-full truncate px-3.5 " + pickInk(false)}><PersonText text={label(i, who)} /></button>)}
                  <button type="button" onClick={() => add({ t: "countered", id: null })} className={PICK + "min-h-[44px] px-4 " + pickInk(false)}>{copy.resolved.none}</button>
                </div>
              </>
            ) : null}
            {!state.askCountered && !coach ? <button type="button" onClick={() => onAdd(state.active, "trigger")} className={PICK + "mt-2.5 min-h-[44px] px-3.5 " + pickInk(false)}>{copy.resolved.triggered}</button> : null}
          </div>
        ) : null}
        {mixed ? <p className="m-0 mb-3 rounded-[12px] border border-solid p-3 text-[14px] leading-[1.5] [text-wrap:pretty]" style={WASH}><PersonText text={copy.batch(who(state.active), who(batch[batch.length - 1].seat))} /></p> : null}
        {split && !state.resolved ? <p className="m-0 mb-3 rounded-[12px] border border-solid p-3 text-[14px] leading-[1.5] [text-wrap:pretty]" style={WASH}><PersonText text={copy.splitLine(label(split, who))} /></p> : null}
        {pile.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-4 text-center">
            {coach ? null : <PanelMark mark={(size) => <StackMark size={size} />} />}
            <h3 className="m-0 mt-3 font-display text-[19px] font-semibold">{copy.clear.title}</h3>
            <p className="m-0 mt-1.5 max-w-[320px] text-[14px] leading-[1.55] text-[color:var(--fg-body)] [text-wrap:balance]"><PersonText text={copy.clear.body(holder)} /></p>
          </div>
        ) : (
          <>
            <p className="m-0 mb-2 font-mono text-[11px] uppercase tracking-[.08em] text-[color:var(--accent-text)]">{copy.next}</p>
            <ol className="m-0 flex list-none flex-col p-0" data-testid="stack-pile">
              {pile.map((i, n) => (
                <li key={i.id} className="relative" style={{ marginInline: Math.min(n, 3) * 7, marginTop: n ? -6 : 0, zIndex: 20 - n }}>
                  <button type="button" aria-expanded={shows(i.id)} onClick={() => setOpen(open === i.id ? null : i.id)}
                    className={"relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] flex w-full items-center gap-3 overflow-hidden rounded-[12px] border-0 bg-[color:var(--elevated)] text-left text-[color:var(--fg)] " + (n === 0 ? "min-h-[68px] shadow-[0_8px_18px_rgba(0,0,0,.45)] after:shadow-[inset_0_0_0_1.5px_var(--accent)]" : "min-h-[62px] pt-1.5 shadow-[0_8px_16px_rgba(0,0,0,.35)] after:shadow-[inset_0_0_0_1px_var(--border-strong)]")}>
                    <span className={"relative w-[76px] flex-none self-stretch overflow-hidden " + (n ? "-mt-1.5" : "")}>
                      {i.art ? <FadingImg src={i.art} alt="" className="absolute inset-0 size-full object-cover" /> : <span aria-hidden className="absolute inset-0 grid place-items-center bg-[color:var(--surface)]"><Face seat={seats.find((x) => x.seat === i.seat)!} size="size-9" /></span>}
                    </span>
                    <span className="min-w-0 flex-1 py-2 pr-3">
                      <span className="block truncate text-[15.5px] font-semibold"><PersonText text={label(i, who)} /></span>
                      <span className="block truncate text-[13px] text-[color:var(--fg-muted)]">{i.name ? <PersonText text={copy.item(who(i.seat), i.kind)} /> : null}{i.splitSecond ? `${i.name ? " · " : ""}${copy.split}` : null}</span>
                    </span>
                    {coach ? null : <span className="pr-3 text-[color:var(--fg-muted)]"><Arrow up={shows(i.id)} /></span>}
                  </button>
                  {shows(i.id) ? (
                    <div className="flex flex-wrap gap-2 px-1 pb-4 pt-2.5">
                      <button type="button" className={PICK + "min-h-[44px] px-3.5 " + pickInk(false)} onClick={() => { add({ t: "remove", id: i.id }); setOpen(null); }}>{copy.options.gone}</button>
                      {i.kind === "spell" ? <button type="button" className={PICK + "min-h-[44px] px-3.5 " + pickInk(false)} onClick={() => { add({ t: "split", id: i.id, on: !i.splitSecond }); setOpen(null); }}>{i.splitSecond ? copy.options.splitOff : copy.options.splitOn}</button> : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
            {coach ? null : <p className="m-0 mt-3 text-[12.5px] text-[color:var(--fg-muted)]">{copy.goesBy}</p>}
            {onHow ? <div className="-mt-1 flex flex-wrap gap-x-5">
              <button type="button" className={TEXT + " !px-0 !text-[13px]"} onClick={onHow}>{copy.empty.how}</button>
              <button type="button" className={TEXT + " !px-0 !text-[13px]"} onClick={onExample} data-testid="stack-example">{copy.empty.example}</button>
            </div> : null}
          </>
        )}
      </div>
      <div className="flex flex-col gap-2 [border-top:1px_solid_var(--border)] px-4 pb-4 pt-3 @[700px]:col-start-2 @[700px]:row-start-2 @[700px]:![border-top:0] @[700px]:px-6">
        {coach ?? (pile.length === 0 ? <>
          <div className="flex"><button type="button" className={SIDE} onClick={onOver}>{copy.clear.over}</button></div>
          <div className="flex"><button type="button" className={MAIN} onClick={() => onAdd(state.priority, "spell")}>{copy.empty.add}</button></div>
        </> : <>
          <div className="flex gap-2">
            <button type="button" className={SIDE} onClick={() => onAdd(state.priority, split ? "trigger" : "spell")} data-testid="stack-respond"><span className="truncate">{split ? copy.trigger : <PersonText text={copy.respond(holder)} />}</span></button>
            <button type="button" className={SIDE} onClick={() => add({ t: "pass" })} data-testid="stack-pass"><span className="truncate"><PersonText text={copy.pass(holder)} /></span></button>
          </div>
          <div className="flex"><button type="button" className={MAIN} onClick={() => add({ t: "everyone" })} data-testid="stack-everyone">{copy.everyone}</button></div>
        </>)}
      </div>
    </div>
  );
}

/** How long each moment stays before the next: long enough to read whose turn it is to act. */
const BEAT = { first: 500, each: 1050 };

/** The example: one short game on the guide's own screen, a press at a time. Each press plays the passes in it one by one,
 * then rests on what happened. It never touches the table's own stack. */
export function StackExample({ onDone, start = 0, frame }: { onDone?: () => void; start?: number; /** Hold on one moment of the step, for a picture of it. */ frame?: number }) {
  const [at, setAt] = useState(start);
  const t = copy.example;
  const last = at === t.steps.length - 1;
  // What the step starts from, then every moment in it.
  const film = useMemo(() => { const before = replay(newStack([0, 1, 2, 3], EXAMPLE_ACTIVE), EXAMPLE_STEPS.slice(0, at).flat()); return at === 0 ? frames(before, EXAMPLE_STEPS[0]) : [{ state: before }, ...frames(before, EXAMPLE_STEPS[at])]; }, [at]);
  const plays = film.length > 2;
  const [now, setNow] = useState(frame ?? film.length - 1);
  const shown = film[Math.min(now, film.length - 1)];
  useEffect(() => {
    if (frame !== undefined || now >= film.length - 1) return;
    const id = setTimeout(() => setNow(now + 1), now === 0 ? BEAT.first : BEAT.each);
    return () => clearTimeout(id);
  }, [now, film, frame]);
  /** Forward plays the step, Back shows how it ended. */
  const go = (n: number) => { setAt(n); setNow(n > at && EXAMPLE_STEPS[n].some((e) => e.t === "pass" || e.t === "everyone") ? 0 : 99); };
  const who = (n: number) => { const x = EXAMPLE_SEATS[n]; return { name: x.name, you: x.you }; };
  return (
    <Main state={shown.state} allPassed={shown.allPassed} seats={EXAMPLE_SEATS} who={who} add={() => {}} onAdd={() => {}} onOver={() => {}} coach={
      <div className="flex flex-col gap-3">
        <div className="min-h-[112px] @[700px]:min-h-[92px]">
          <div className="flex h-[17px] items-center justify-between">
            <p className="m-0 font-mono text-[11px] uppercase tracking-[.08em] text-[color:var(--accent-text)]">{t.kicker(at + 1, t.steps.length)}</p>
            {plays ? <button type="button" className={TEXT + " !text-[13px]"} onClick={() => setNow(0)} data-testid="example-replay">{t.replay}</button> : null}
          </div>
          <div aria-live="polite">
            <p className="m-0 mt-1 text-[16.5px] font-semibold leading-[1.35]">{t.steps[at].title}</p>
            <p className="m-0 mt-1 text-[14.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{t.steps[at].text}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" className={SIDE + " !h-[52px] !flex-none !px-6"} disabled={at === 0} onClick={() => go(at - 1)}>{t.back}</button>
          <button type="button" className={MAIN} onClick={() => (last ? (onDone ? onDone() : go(0)) : go(at + 1))} data-testid="example-next">{last ? (onDone ? t.done : t.again) : t.next}</button>
        </div>
      </div>
    } />
  );
}

/** The example outside the tracker: on the Rules page and in the New in The 99 post. Start again replaces Done. */
export function StackExampleBox() {
  return (
    <div data-stack-example className="@container w-full">
      <div className="flex h-[690px] w-full max-w-[420px] flex-col overflow-hidden rounded-[12px] bg-[color:var(--surface-raised)] text-[color:var(--fg)] [border:1px_solid_var(--border-strong)] @[700px]:h-[464px] @[700px]:max-w-none"><StackExample /></div>
    </div>
  );
}

function Shell({ title, onBack, children, foot }: { title: string | PersonParts; onBack: () => void; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-none flex-col items-start px-4 pb-3 pt-2 @[700px]:flex-row @[700px]:items-center @[700px]:gap-3 @[700px]:px-6">
        <button type="button" onClick={onBack} className="relative -ml-1.5 flex min-h-[44px] items-center border-0 bg-transparent px-1.5 text-[14px] font-semibold text-[color:var(--accent-text)]">‹ {copy.add.back}</button>
        <h3 className="m-0 font-display text-[21px] font-semibold"><PersonText text={title} /></h3>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 @[700px]:px-6">
        {children}
      </div>
      {foot ? <div className="flex flex-none gap-2 [border-top:1px_solid_var(--border)] px-4 pb-4 pt-3 @[700px]:px-6">{foot}</div> : null}
    </div>
  );
}

function Add({ view, state, seats, who, search, onBack, onMore, onPut }: { view: Extract<View, { v: "add" }>; state: StackState; seats: readonly PlaySeat[]; who: WhoOf; search: StackSearch; onBack: () => void; onMore: (items: NewItem[]) => void; onPut: (items: NewItem[]) => void }) {
  const [seat, setSeat] = useState(view.seat);
  const [kind, setKind] = useState<Kind>(view.kind);
  const [q, setQ] = useState("");
  const [named, setNamed] = useState<{ name: string; card?: StackCard } | null>(null);
  const [found, setFound] = useState<StackCard[]>([]);
  const split = splitSecond(state);
  const text = q.trim();
  // Asked once the typing rests. With no signal nothing comes back, and the name as typed is always the last row.
  useEffect(() => {
    if (text.length < 2) return;
    let on = true;
    const id = setTimeout(() => {
      search(text).then((x) => on && setFound(x), () => {
        // silent-catch: expected: offline: a table with no signal types the name instead.
        if (on) setFound([]);
      });
    }, 200);
    return () => { on = false; clearTimeout(id); };
  }, [text, search]);
  const rows = text.length < 2 ? [] : found;
  const typed = named?.name ?? (text || null);
  const item: NewItem = { name: typed, seat, kind, art: named?.card?.art ?? null, splitSecond: kind === "spell" && !!named?.card?.splitSecond, counters: named?.card ? countersAs(named.card, kind) : null };
  const items = [...view.pending, item];
  const late = kind !== "trigger" && state.passed.includes(seat);
  return (
    <Shell title={copy.add.title} onBack={onBack} foot={<>
      {kind === "trigger" ? <button type="button" className={SIDE + " !h-[52px]"} onClick={() => onMore(items)} data-testid="stack-more">{copy.add.more}</button> : null}
      <button type="button" className={MAIN} onClick={() => onPut(items)} data-testid="stack-put">{copy.add.submit}</button>
    </>}>
      {view.pending.length ? (
        <div>
          <h4 className={LABEL}>{copy.add.with}</h4>
          <ul className="m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
            {view.pending.map((i, n) => <li key={n} className="flex max-w-full items-center gap-2 rounded-full bg-[color:var(--elevated)] py-1 pl-1 pr-3 text-[13.5px] font-semibold shadow-[inset_0_0_0_1px_var(--border-strong)]"><Face seat={seats.find((x) => x.seat === i.seat)!} size="size-7" /><span className="truncate"><PersonText text={label(i, who)} /></span></li>)}
          </ul>
        </div>
      ) : null}
      <div className="grid gap-4 @[700px]:grid-cols-2 @[700px]:gap-8">
        {/* On a tablet the players stand on the right, as on every other screen of the guide. */}
        <div className="flex flex-col gap-4 @[700px]:order-2">
          <div className="flex flex-col gap-2">
            <h4 className={LABEL}>{copy.add.who}</h4>
            <Seats aria={copy.add.who} seats={seats.filter((x) => state.order.includes(x.seat))} value={seat} onPick={setSeat} who={who} />
            {late ? <p className="m-0 rounded-[10px] border border-solid p-3 text-[13.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]" style={WASH}><PersonText text={copy.add.alreadyPassed(who(seat))} /></p> : null}
          </div>
          <div className="flex flex-col gap-2">
            <h4 className={LABEL}>{copy.add.what}</h4>
            <div role="radiogroup" aria-label={copy.add.kindsAria} className="grid grid-cols-3 gap-2">
              {(["spell", "ability", "trigger"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} disabled={(split && k !== "trigger") || (view.pending.length > 0 && k !== "trigger")} onClick={() => setKind(k)} className={PICK + "min-h-[48px] px-1.5 " + pickInk(kind === k)}>{copy.add.kinds[k]}</button>)}
            </div>
            {split ? <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-muted)]"><PersonText text={copy.add.splitOnly(label(split, who))} /></p> : null}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <h4 className={LABEL}>{copy.add.name}</h4>
          {named ? (
            <div className="relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] after:shadow-[inset_0_0_0_1.5px_var(--accent)] flex min-h-[60px] items-center gap-3 overflow-hidden rounded-[10px] bg-[color:var(--elevated)]">
              {named.card?.art ? <FadingImg src={named.card.art} alt="" className="h-[60px] w-[76px] flex-none object-cover" /> : null}
              <span className={"min-w-0 flex-1 truncate text-[15.5px] font-semibold " + (named.card?.art ? "" : "pl-3.5")}>{named.name}</span>
              <button type="button" aria-label={copy.add.clear} onClick={() => { setNamed(null); setQ(""); }} className="grid size-[44px] flex-none place-items-center border-0 bg-transparent text-[20px] text-[color:var(--fg-muted)]">×</button>
            </div>
          ) : (
            <>
              <label className={`flex h-[48px] items-center gap-[10px] rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--bg)] px-[13px] text-[color:var(--fg-muted)] ${AFFIX_FOCUS}`}>
                <SearchIcon />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={copy.add.placeholder} aria-label={copy.add.name} data-testid="stack-name" className={`min-w-0 flex-1 p-0 text-[16px] text-[color:var(--fg)] placeholder:text-[color:var(--fg-muted)] ${AFFIX_INPUT}`} />
              </label>
              {text ? (
                <ul className="m-0 flex list-none flex-col overflow-hidden rounded-[10px] bg-[color:var(--surface)] p-0 shadow-[inset_0_0_0_1px_var(--border)]">
                  {rows.map((c) => <li key={c.name} className="[border-bottom:1px_solid_var(--border)]"><button type="button" onClick={() => setNamed({ name: c.name, card: c })} className="flex min-h-[52px] w-full items-center gap-3 border-0 bg-transparent text-left text-[15px] font-semibold text-[color:var(--fg)]">{c.art ? <FadingImg src={c.art} alt="" className="h-[52px] w-[66px] flex-none object-cover" /> : <span className="w-[66px] flex-none" />}<span className="min-w-0 truncate">{c.name}</span></button></li>)}
                  <li><button type="button" onClick={() => setNamed({ name: text })} className="flex min-h-[56px] w-full flex-col justify-center border-0 bg-transparent px-3.5 text-left text-[color:var(--fg)]"><span className="max-w-full truncate text-[15px] font-semibold">{copy.add.use(text)}</span><span className="text-[12.5px] text-[color:var(--fg-muted)]">{copy.add.useLine}</span></button></li>
                </ul>
              ) : null}
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}

const MOVE = "grid size-[44px] place-items-center rounded-[9px] border-0 bg-transparent text-[color:var(--fg)] disabled:opacity-50";
/** Only a player with two or more triggers has an order to pick. The top row resolves first, so the list is put on from the bottom. */
function Order({ view, state, who, onBack, onPut }: { view: Extract<View, { v: "order" }>; state: StackState; who: WhoOf; onBack: () => void; onPut: (items: NewItem[]) => void }) {
  const [all, setAll] = useState<NewItem[]>(view.items);
  const [turn, setTurn] = useState(0);
  const pickers = picksOrder(view.items);
  const seat = pickers[turn];
  const rows = triggerOrder(state, all).filter((i) => i.seat === seat).reverse();
  /** Those another trigger set off always go on after the rest, so the two kinds never change places. */
  const swaps = (a: NewItem | undefined, b: NewItem) => !!a && !a.chained === !b.chained;
  const swap = (a: NewItem, b: NewItem) => setAll((x) => x.map((i) => (i === a ? b : i === b ? a : i)));
  return (
    <Shell title={copy.order.title(who(seat))} onBack={onBack} foot={<button type="button" className={MAIN} onClick={() => (turn + 1 < pickers.length ? setTurn(turn + 1) : onPut(all))} data-testid="stack-ordered">{copy.order.submit}</button>}>
      <p className="m-0 -mt-1.5 text-[14.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{copy.order.line}</p>
      <ol className="m-0 flex max-w-[640px] list-none flex-col gap-2 p-0">
        {rows.map((i, n) => (
          <li key={n} className={"relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] overflow-hidden rounded-[12px] bg-[color:var(--elevated)] " + (n === 0 ? "after:shadow-[inset_0_0_0_1.5px_var(--accent)]" : "after:shadow-[inset_0_0_0_1px_var(--border-strong)]")}>
            <div className="flex min-h-[68px] items-center gap-3">
              {i.art ? <FadingImg key={i.art} src={i.art} alt="" className="h-[68px] w-[76px] flex-none object-cover" /> : <span className="w-1" />}
              <span className="min-w-0 flex-1"><span className="block truncate text-[15.5px] font-semibold"><PersonText text={label(i, who)} /></span>{n === 0 ? <span className="block text-[12.5px] text-[color:var(--accent-text)]">{copy.order.first}</span> : null}</span>
              <span className="flex flex-none gap-1 pr-2">
                <button type="button" {...personAttrs({ "aria-label": copy.order.up(label(i, who)) }, MOVE)} disabled={!swaps(rows[n - 1], i)} onClick={() => swap(i, rows[n - 1])}><Arrow up /></button>
                <button type="button" {...personAttrs({ "aria-label": copy.order.down(label(i, who)) }, MOVE)} disabled={!swaps(rows[n + 1], i)} onClick={() => swap(i, rows[n + 1])}><Arrow /></button>
              </span>
            </div>
            <label className="flex min-h-[44px] items-center gap-2.5 [border-top:1px_solid_var(--border)] px-3.5 text-[13.5px] text-[color:var(--fg-body)]">
              <Checkbox checked={!!i.chained} onChange={(on) => setAll((x) => x.map((y) => (y === i ? { ...y, chained: on } : y)))} />{copy.order.chained}
            </label>
          </li>
        ))}
      </ol>
    </Shell>
  );
}

function Respond({ holder, live, spread, onSpecial }: { holder: Who; live: boolean; spread: boolean; onSpecial: () => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const t = copy.respondTab;
  const badge = (a: Answer["a"]) => <span className={"flex-none font-mono text-[12px] font-semibold " + (a === "no" ? "text-[color:var(--fg-muted)]" : "text-[color:var(--accent-text)]")}>{t[a]}</span>;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-3.5 @[700px]:px-6">
      <p className="m-0 text-[14.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{t.line}</p>
      <ul className="m-0 mt-3 list-none overflow-hidden rounded-[12px] bg-[color:var(--surface)] p-0 shadow-[inset_0_0_0_1px_var(--border)] @[700px]:max-w-[760px]">
        {ANSWERS.map((x, n) => {
          const on = spread || open === n;
          const got = x.ask && pick !== null ? x.ask.options[pick] : null;
          return (
            <li key={x.q} className={n ? "[border-top:1px_solid_var(--border)]" : ""}>
              <button type="button" aria-expanded={on} onClick={() => { setOpen(on ? null : n); setPick(null); }} className="flex min-h-[52px] w-full items-center gap-3 border-0 bg-transparent px-3.5 text-left text-[15px] font-semibold text-[color:var(--fg)]">
                <span className="min-w-0 flex-1">{x.q}</span>{badge(got ? got.a : x.a)}<span className="text-[color:var(--fg-muted)]"><Arrow up={on} /></span>
              </button>
              {on ? (
                <div className="flex flex-col items-start gap-2.5 px-3.5 pb-4 text-[14px] leading-[1.55] text-[color:var(--fg-body)]">
                  {x.ask ? <>
                    <p className={LABEL}>{x.ask.q}</p>
                    <div className="flex w-full flex-col gap-2 @[700px]:flex-row">{x.ask.options.map((o, i) => <button key={o.label} type="button" aria-pressed={pick === i} onClick={() => setPick(i)} className={PICK + "min-h-[48px] flex-1 px-3.5 py-2 text-left " + pickInk(pick === i)}>{o.label}</button>)}</div>
                    {(spread ? x.ask.options : got ? [got] : []).map((o) => <p key={o.text} className="m-0 [text-wrap:pretty]">{o.text}</p>)}
                  </> : <p className="m-0 [text-wrap:pretty]">{x.text}</p>}
                  {!x.ask || got ? <Rule n={x.rule} /> : null}
                  {x.special && live ? <button type="button" onClick={onSpecial} className={PICK + "min-h-[44px] px-3.5 " + pickInk(false)}><PersonText text={t.did(holder)} /></button> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="m-0 mt-3 text-[13px] text-[color:var(--fg-muted)]">{t.outro}</p>
    </div>
  );
}
