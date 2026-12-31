"use client";
// The page's own navigation (Hugh, 2026-12-30): a link to each main section, in the top bar from `lg` and in a row under it
// below that, which scrolls sideways where it does not fit. It stays at the top as the page scrolls and marks the section in view.

import { useEffect, useRef, useState } from "react";
import { landingCopy } from "../../lib/copy/landing";

const c = landingCopy.nav;
export type NavId = keyof typeof c.items;
/** Every section carries this id (`Section`; Lore and Set releases set their own). */
const sectionId = (id: NavId) => `landing-${id}-section`;

export function SectionNav({ ids, className = "" }: { ids: readonly NavId[]; className?: string }) {
  const [now, setNow] = useState<NavId | null>(null);
  const row = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const at = ids.map((id) => [id, document.getElementById(sectionId(id))] as const);
    // The section that crosses a line a third of the way down the window; above the first and between two it marks none.
    const watch = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = at.find(([, el]) => el === e.target)?.[0];
          if (id) setNow((was) => (e.isIntersecting ? id : was === id ? null : was));
        }
      },
      { rootMargin: "-33% 0px -66% 0px" },
    );
    for (const [, el] of at) if (el) watch.observe(el);
    return () => watch.disconnect();
  }, [ids]);
  useEffect(() => {
    const ul = row.current;
    const li = now ? ul?.querySelector<HTMLElement>(`[data-nav="${now}"]`) : null;
    ul?.scrollTo({ left: li ? li.offsetLeft - 16 : 0 });
  }, [now]);
  return (
    <nav aria-label={c.label} data-testid="landing-nav" className={className}>
      <ul ref={row} className="relative m-0 flex list-none gap-[22px] overflow-x-auto p-0 px-[16px] [scrollbar-width:none] md:max-lg:px-[40px] lg:gap-[28px] lg:px-0 [&::-webkit-scrollbar]:hidden">
        {ids.map((id) => {
          const { name } = c.items[id];
          const soon = "soon" in c.items[id];
          return (
            <li key={id} data-nav={id} className="flex-none">
              <a
                href={`#${sectionId(id)}`}
                aria-current={now === id ? "location" : undefined}
                className={`flex h-[48px] items-center gap-[7px] whitespace-nowrap border-0 border-b-2 border-solid font-sans text-[14px] font-medium no-underline hover:text-[color:var(--fg)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--accent)] lg:h-[68px] ${
                  now === id ? "border-b-[color:var(--accent)] text-[color:var(--fg)]" : "border-b-transparent text-[color:var(--fg-body)]"
                }`}
              >
                {name}
                {soon && <span className="rounded-[4px] bg-[color:color-mix(in_srgb,var(--accent)_18%,transparent)] px-[5px] py-[2px] font-mono text-[10px] font-medium leading-[1.3] text-[color:var(--accent-text)]">{c.soon}</span>}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
