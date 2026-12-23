import { previewScreensCopy as copy } from "../../lib/copy/preview-screens";
import { GROUPS, linksOf } from "../../lib/preview/screens";
import { StatePill } from "./state-pill";

/** `/preview/screens`: every screen by group, each with a link per state. */
export function ScreenList() {
  return (
    <section className="mx-auto flex w-full max-w-[1000px] flex-col gap-[26px] px-[16px] py-[20px] md:px-[34px] md:py-[28px]">
      <header>
        <p className="m-0 font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--accent-text)]">{copy.kicker}</p>
        <h1 className="m-0 mt-[4px] font-display text-[24px] text-[color:var(--fg)] md:text-[28px]">{copy.title}</h1>
        <p className="m-0 mt-[6px] max-w-[620px] text-[13.5px] leading-[1.6] text-[color:var(--fg-body)]">{copy.body}</p>
      </header>
      {GROUPS.map((group) => (
        <section key={group.name} aria-labelledby={`preview-${group.name}`}>
          <h2 id={`preview-${group.name}`} className="m-0 font-display text-[17px] font-semibold text-[color:var(--fg)]">{copy.groups[group.name].title}</h2>
          <p className="m-0 mt-[2px] text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.groups[group.name].note}</p>
          <ul className="m-0 mt-[10px] list-none overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] p-0">
            {group.screens.map((screen) => (
              <li key={screen} className="grid grid-cols-1 gap-[9px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] py-[12px] first:border-t-0 md:grid-cols-[230px_minmax(0,1fr)] md:gap-[16px]">
                <span className="text-[14px] font-medium leading-[1.4] text-[color:var(--fg)] md:pt-[6px]">{copy.screens[screen]}</span>
                <span className="flex flex-wrap gap-x-[6px] gap-y-[8px]">
                  {linksOf(screen).map((l) => <StatePill key={l.href} href={l.href} label={copy.states[l.state]} />)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
