import { landingCopy } from "../../lib/copy/landing";

/** The head of a section for something that is not out yet: its name, a "Coming soon" tag beside it, and the title. */
export function SoonHead({ id, name, title }: { id: string; name: string; title: string }) {
  return (
    <>
      <p className="m-0 mb-[12px] flex items-center gap-[10px] font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-[color:var(--accent-text)]">
        {name}
        <span className="rounded-[5px] bg-[color:var(--accent)] px-[8px] py-[3px] text-[11px] text-[color:var(--bg)]">{landingCopy.soon}</span>
      </p>
      <h2 id={id} className="m-0 text-balance font-display text-[27px] font-bold leading-[1.15] text-[color:var(--fg)] md:text-[40px]">{title}</h2>
    </>
  );
}
