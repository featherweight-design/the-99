// How the stack works (stack guide R2): five small pictures and one list, from the example's own game. On the Rules page
// and in the life tracker's guide. No state and no network but the art, so it can be drawn anywhere.
import type { ReactNode } from "react";
import { stackGuideCopy } from "../../lib/copy/stack-guide";
import { EXAMPLE_ART } from "../../lib/rules/example";
import { FadingImg } from "../ui/hydrated-art";

const copy = stackGuideCopy.how;
const PEOPLE = ["Ana", "Ben", "Cal", copy.you] as const;
const PILE = [
  { name: "Swan Song", by: "Ana", art: EXAMPLE_ART.swanSong },
  { name: "Counterspell", by: copy.you, art: EXAMPLE_ART.counterspell },
  { name: "Craterhoof Behemoth", by: "Ana", art: EXAMPLE_ART.craterhoof },
] as const;

const Tick = () => <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
const Next = () => <svg width="16" height="10" viewBox="0 0 16 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mt-[14px] flex-none text-[color:var(--fg-muted)]"><path d="M1 5h13M10.5 1.5L14 5l-3.5 3.5" /></svg>;

/** The table, in turn order: who acts first is lit, or everyone has passed. */
function Table({ passed }: { passed?: boolean }) {
  return (
    <div className="flex w-full max-w-[250px] justify-between">
      {PEOPLE.map((p, i) => (
        <span key={p} className="contents">
          {i ? passed ? null : <Next /> : null}
          <span className="flex flex-col items-center gap-[5px]">
            <span className={"relative grid size-[38px] place-items-center rounded-full bg-[color:var(--elevated)] font-display text-[15px] font-bold " + (!passed && i === 0 ? "text-[color:var(--accent-text)] shadow-[0_0_0_2px_var(--accent)]" : "text-[color:var(--fg-body)] shadow-[inset_0_0_0_1px_var(--border-strong)]")}>
              {p[0]}
              {passed ? <span className="absolute -bottom-[2px] -right-[4px] grid size-[17px] place-items-center rounded-full bg-[color:var(--fg)] text-[color:var(--bg)] shadow-[0_0_0_2px_var(--surface)]"><Tick /></span> : null}
            </span>
            <span className="text-[12px] font-semibold text-[color:var(--fg)]">{p}</span>
          </span>
        </span>
      ))}
    </div>
  );
}

/** A pile, top first. `marks` says what became of each. `lift` parts the top one from the rest. */
function Pile({ from = 0, marks, lift }: { from?: number; marks?: readonly string[]; lift?: boolean }) {
  return (
    <div className="flex w-full max-w-[250px] flex-col">
      {PILE.slice(from).map((c, i) => (
        <span key={c.name} className={"relative flex h-[40px] items-center gap-[10px] overflow-hidden rounded-[9px] bg-[color:var(--elevated)] pr-[10px] after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] " + (i === 0 ? "after:shadow-[inset_0_0_0_1.5px_var(--accent)] " : "after:shadow-[inset_0_0_0_1px_var(--border-strong)] ") + (i === 0 ? "" : lift && i === 1 ? "mt-[10px]" : "mt-[4px]")}>
          <FadingImg src={c.art} alt="" className="h-full w-[48px] flex-none object-cover" />
          <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-[color:var(--fg)]">{c.name}</span>
          <span className={"flex-none text-[11.5px] " + (marks && i === 0 ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-muted)]")}>{marks ? marks[i] : c.by}</span>
        </span>
      ))}
    </div>
  );
}

function Skips() {
  return (
    <ul className="m-0 flex w-full max-w-[250px] list-none flex-col gap-[4px] p-0">
      {copy.skips.list.map((x) => (
        <li key={x} className="flex h-[40px] items-center gap-[10px] rounded-[9px] border border-dashed border-[color:var(--border-strong)] px-[12px] text-[13px] font-semibold text-[color:var(--fg-body)]">
          <span aria-hidden className="h-[7px] w-[7px] flex-none rotate-45 bg-[color:var(--accent)]" />{x}
        </li>
      ))}
    </ul>
  );
}

const STEPS: readonly { words: { title: string; text: string }; picture: ReactNode }[] = [
  { words: copy.waits, picture: <Pile from={2} /> },
  { words: copy.priority, picture: <Table /> },
  { words: copy.top, picture: <Pile /> },
  { words: copy.passes, picture: <Table passed /> },
  { words: copy.order, picture: <Pile marks={copy.order.marks} lift /> },
  { words: copy.skips, picture: <Skips /> },
];

export function HowStackWorks() {
  return (
    <div className="@container" data-how-stack>
      <ol className="m-0 grid list-none grid-cols-1 gap-[12px] p-0 @[640px]:grid-cols-2 @[860px]:grid-cols-3">
        {STEPS.map(({ words, picture }, i) => (
          <li key={words.title} className="flex flex-col overflow-hidden rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)]">
            <div aria-hidden className="grid min-h-[104px] flex-none place-items-center bg-[color:var(--bg)] px-[16px] py-[18px] [border-bottom:1px_solid_var(--border)] @[640px]:h-[176px]">{picture}</div>
            <div className="flex gap-[11px] p-[14px]">
              <span aria-hidden className="grid size-[24px] flex-none place-items-center rounded-full font-mono text-[12px] font-semibold text-[color:var(--accent-text)] shadow-[inset_0_0_0_1.5px_var(--accent)]">{i + 1}</span>
              <div className="min-w-0">
                <h3 className="m-0 text-[15.5px] font-semibold leading-[1.4] text-[color:var(--fg)] [text-wrap:balance]">{words.title}</h3>
                <p className="m-0 mt-[3px] text-[14px] leading-[1.55] text-[color:var(--fg-body)] [text-wrap:pretty]">{words.text}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
