import type { CSSProperties, ReactNode } from "react";

/** `.anim-gentle-in` with the shipped stagger worked out per item (not `.anim-reveal`'s opacity-only one): item n waits n beats longer. */
export const rise = (n: number): CSSProperties => ({ animationDelay: `calc(var(--motion-delay) + var(--motion-stagger) * ${n})` });

/** Where a link to a section stops: its top edge under the bar that stays (`SectionNav`), 49px on a phone and 69px from `lg`. */
export const UNDER_BAR = "scroll-mt-[48px] lg:scroll-mt-[68px]";
/** The same for a link to a section's title (`#landing-demo`): the bar, the section's padding and its eyebrow. */
const TITLE_UNDER_BAR = "scroll-mt-[114px] md:scroll-mt-[138px] lg:scroll-mt-[158px]";

const EYEBROW = "m-0 mb-[10px] font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[color:var(--accent-text)]";

/** A landing section below the numbers strip: the shared padding, eyebrow and title, one component at both widths. */
export function Section({ id, eyebrow, title, lead, children, testId }: { id: string; eyebrow: string; title: string; lead?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section
      id={`${id}-section`}
      aria-labelledby={id}
      data-testid={testId}
      className={`border-t border-solid border-t-[color:var(--border)] px-[16px] py-[40px] md:px-[90px] md:py-[64px] ${UNDER_BAR}`}
    >
      <p className={EYEBROW}>{eyebrow}</p>
      <h2 id={id} className={`m-0 font-display text-[24px] font-bold leading-[1.2] text-[color:var(--fg)] md:text-[32px] ${TITLE_UNDER_BAR}`}>{title}</h2>
      {lead}
      {children}
    </section>
  );
}

/** The sentence under a section title. */
export function Lead({ children }: { children: ReactNode }) {
  return <p className="m-0 mt-[10px] max-w-[620px] text-pretty text-[15px] leading-[1.6] text-[color:var(--fg-body)] md:text-[16px]">{children}</p>;
}
