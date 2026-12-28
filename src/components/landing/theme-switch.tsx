"use client";

// The landing's theme switch (public landing PR 4a, call 2): `See it in` with the chosen theme's name beside it, over ten
// round swatches, the chosen one ringed: the everyday ten, in one row, or two of five on a phone. A visitor already wearing a
// set's theme finds it in the tenth place (new themes T8). It sets the shipped `the99_theme` cookie with the account menu's
// own writer (`lib/theme/apply.ts`, a client-side `document.cookie` write: a public page reads no cookie on the server) and
// re-themes the page by `data-theme` on the document, so a visitor who signs in keeps what they picked. Each swatch re-binds
// the tokens inside itself to its own theme (`data-theme`, as the picker's miniature does), so no color is typed here.
//
// What is in force is read from the document, not from the server, and followed with a MutationObserver: the server answer
// cannot know the cookie, and the account menu or another tab's write moves the same attribute.

import { useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { landingCopy } from "../../lib/copy/landing";
import { themeCopy } from "../../lib/copy/theme";
import { applyTheme } from "../../lib/theme/apply";
import { subscribeToTheme, themeInForce } from "../../lib/theme/in-force";
import { themesOnLanding } from "../../lib/theme/offered";
import { DEFAULT_THEME, type ThemeKey } from "../../lib/theme/themes";

const inForce = (): ThemeKey => themeInForce(DEFAULT_THEME);

// The server snapshot is null: the layout paints `data-theme` from the cookie, which this client component cannot know on the
// server, so hydration draws no ring and no name, and the first client render fills them in from the document. Never a wrong
// theme ringed for a moment, and no mismatch (`useSyncExternalStore` hydrates on the server snapshot, then re-renders).
const onServer = (): ThemeKey | null => null;

export function ThemeSwitch() {
  const current = useSyncExternalStore<ThemeKey | null>(subscribeToTheme, inForce, onServer);
  // The other theme the visitor arrived in, kept once seen, so trying one of the ten does not take their own away.
  const [extra, setExtra] = useState<ThemeKey | null>(null);
  if (current !== null && current !== extra && !themesOnLanding(extra).some((t) => t.key === current)) {
    setExtra(themesOnLanding(null).some((t) => t.key === current) ? null : current);
  }
  const offered = themesOnLanding(extra);
  const name = offered.find((t) => t.key === current)?.name ?? "";

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    // Arrows step and wrap; Home and End go to the ends (the WAI-ARIA radio group pattern).
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? offered.length - 1 : (index + delta + offered.length) % offered.length;
    e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
    applyTheme(offered[next].key);
  }

  return (
    <div data-testid="landing-theme-switch" className="mt-[22px] flex flex-col items-center gap-[6px] md:mt-[20px] md:items-start">
      <span className="flex min-h-[20px] items-baseline gap-[8px]">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[color:var(--fg-faint)]">{landingCopy.theme.label}</span>
        <span role="status" className="text-[13px] text-[color:var(--fg-body)]">{name}</span>
      </span>
      <div role="radiogroup" aria-label={themeCopy.groupLabel} className="grid grid-cols-5 md:-ml-[9px] md:grid-cols-10">
        {offered.map(({ key, name: themeName, plane }, i) => {
          const on = key === current;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={themeCopy.optionLabel(themeName, plane)}
              tabIndex={on || (current === null && i === 0) ? 0 : -1}
              onClick={() => applyTheme(key)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className="relative flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[color:var(--accent)]"
            >
              {/* The ring is on this wrapper, in the page's own tokens: the swatch inside re-binds its own. */}
              <span className={`block h-[26px] w-[26px] rounded-full ${on ? "shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--fg)]" : ""}`}>
                <i
                  data-theme={key}
                  aria-hidden="true"
                  className="relative block h-full w-full overflow-hidden rounded-full border border-solid border-[color:var(--border-strong)] bg-[color:var(--bg)]"
                >
                  <span className="absolute inset-y-0 right-0 w-1/2 bg-[color:var(--accent)]" />
                </i>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
