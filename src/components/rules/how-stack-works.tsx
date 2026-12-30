"use client";
// How the stack works (stack guide R2): five small pictures and one list, from the example's own game. On the Rules page
// and in the life tracker's guide. No network but the art, so it can be drawn anywhere. The two pictures of the table play when they come into view.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { stackGuideCopy } from "../../lib/copy/stack-guide";
import { EXAMPLE_ART, EXAMPLE_CARDS, EXAMPLE_SEATS } from "../../lib/rules/example";
import { PersonName } from "../../lib/person-name";
import { TurnOrder } from "./turn-order";
import { FadingImg } from "../ui/hydrated-art";

const copy = stackGuideCopy.how;
const PILE = [
  { name: EXAMPLE_CARDS.swanSong, by: "Ana", art: EXAMPLE_ART.swanSong },
  { name: EXAMPLE_CARDS.counterspell, by: stackGuideCopy.you, art: EXAMPLE_ART.counterspell },
  { name: EXAMPLE_CARDS.craterhoof, by: "Ana", art: EXAMPLE_ART.craterhoof },
] as const;

const SEATS = [1, 2, 3, 0].map((n) => EXAMPLE_SEATS[n]).map((x) => ({ id: x.seat, name: x.you ? stackGuideCopy.you : <PersonName n={x.name} />, face: <FadingImg src={x.art!} alt="" className="size-[38px] rounded-full object-cover object-top" /> }));
const IDS = SEATS.map((s) => s.id);

/**
 * The table, in turn order. It plays each time it comes into view, one pass at a time, and rests on its last moment: the
 * next player's chance to act, or everyone having passed.
 */
function Table({ all }: { all?: boolean }) {
  const end = all ? 4 : 3;
  const [n, setN] = useState(end);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setN(0), { threshold: 0.9 });
    io.observe(box.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => { if (n < end) { const id = setTimeout(() => setN(n + 1), n ? 1050 : 900); return () => clearTimeout(id); } }, [n, end]);
  return <div ref={box} className="w-full max-w-[270px]"><TurnOrder seats={SEATS} size={38} label={copy.turnOrder} acts={n < 4 ? IDS[n] : null} passed={IDS.slice(0, n)} /></div>;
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
  { words: copy.passes, picture: <Table all /> },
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
