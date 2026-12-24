"use client";

// The theme picker (design_handoff_the99_new_themes). The account menu has one Theme row, which opens the Themes sheet over
// it; the first-run tour draws the same picker inside its card. No Save anywhere: a press applies the theme at once.
//
// Every preview sets `data-theme` on itself, which re-binds every token inside it to the theme on offer, so it shows the
// three things a theme changes (ground, accent, display face) rather than standing in for them with a swatch. The default
// carries its own attribute selector in globals.css for exactly this reason.
//
// Selection is a ring *and* a tick, never colour alone: a picker that says
// "this one" in a colour is unreadable to exactly the people most likely to be
// choosing a theme deliberately.

import { useRef, useState, type ReactNode, type RefObject } from "react";
import { themeCopy } from "../../lib/copy/theme";
import { SocialModal } from "../social/social-modal";
import { captureEngagement } from "../../lib/analytics/posthog";
import { localDateOf } from "../../lib/releases/records";
import { applyTheme } from "../../lib/theme/apply";
import { themeInForce, useThemeInForce } from "../../lib/theme/in-force";
import { themesInSheet, themesInTour } from "../../lib/theme/offered";
import { RETIRED_THEMES, THEMES, isRetiredThemeKey, themeCookieValue, type ThemeKey } from "../../lib/theme/themes";

/**
 * `sheet`: the Themes sheet, a tile per theme, three columns from `md` and two below. `tour`: the first-run tour's step 5
 * (discovery R3·1b, R3 gap 14), rows of a miniature and a name in two columns at every width (ten in three columns would
 * leave one alone on a fourth row), and the status line drawn.
 */
type PanelKind = "sheet" | "tour";

const nameOf = (key: ThemeKey) => THEMES.find((t) => t.key === key)!.name;

/**
 * The miniature: canvas, panel with "99" set in the theme's display face, and an accent bar. The tour's is `narrow`, so the
 * longest name fits beside it in a 340px card.
 */
function ThemeMiniature({ theme, narrow = false }: { theme: ThemeKey; narrow?: boolean }) {
  return (
    <span
      // Everything inside this box resolves against `theme`, not the theme in force.
      data-theme={theme}
      aria-hidden
      className={`relative block h-[38px] shrink-0 overflow-hidden rounded-[6px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--bg)] ${
        narrow ? "w-[42px]" : "w-[52px]"
      }`}
    >
      <span className="absolute inset-x-[4px] top-[5px] flex h-[16px] items-center justify-center rounded-[3px] bg-[color:var(--surface)]">
        <span className="font-display text-[10px] font-bold leading-none text-[color:var(--fg)]">99</span>
      </span>
      <span className="absolute bottom-[5px] left-[4px] h-1 w-[16px] rounded-[2px] bg-[color:var(--accent)]" />
    </span>
  );
}

/**
 * The retirement notice, or nothing. Read from the cookie rather than threaded
 * down from the layout: the persisted value is the only thing that distinguishes
 * an affected user, and `theme` is already five components deep.
 *
 * Writing the survivor over the retired id is what dismisses this permanently —
 * so is choosing any theme, since both go through `applyTheme`. That is the
 * whole of "persist the dismissal": no second key, and no way for the two to
 * disagree.
 */
function retirementNotice() {
  if (typeof document === "undefined") return null;
  const persisted = themeCookieValue(document.cookie);
  if (!isRetiredThemeKey(persisted)) return null;
  const { was, survivor } = RETIRED_THEMES[persisted];
  return { was, survivor, nowCalled: nameOf(survivor) };
}

/** The check on the selected option, in the accent of whatever box it sits in. */
function Tick({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      data-selected-tick
      className={`absolute flex items-center justify-center rounded-full bg-[color:var(--accent)] font-bold leading-none text-[color:var(--bg)] ${className}`}
    >
      ✓
    </span>
  );
}

const tileChip = (selected: boolean) =>
  `block rounded-[10px] p-0 ${
    selected
      ? "outline outline-2 outline-offset-[2px] outline-[color:var(--accent)]"
      : "hover:outline hover:outline-1 hover:outline-offset-[2px] hover:outline-[color:var(--border-strong)]"
  }`;

const tourChip = (selected: boolean) =>
  `flex min-h-[48px] items-center gap-[8px] rounded-[9px] p-[5px] transition-colors duration-[120ms] ${
    selected ? "bg-[color:var(--elevated)] outline outline-[1.5px] outline-[color:var(--accent)]" : "hover:bg-[color:var(--surface-raised)]"
  }`;

/** One theme in the tour: the miniature with its name beside it, in the ambient theme. The tick is on the cell's corner (R3, step 5). */
function TourRow({ theme, name, short, tick }: { theme: ThemeKey; name: string; short: string; tick: ReactNode }) {
  return (
    <>
      <ThemeMiniature theme={theme} narrow />
      {tick}
      <span className="flex min-w-0 flex-col gap-[1px]">
        <span className="truncate text-[12.5px] font-medium leading-[1.25] text-[color:var(--fg)]">{name}</span>
        <span className="truncate font-mono text-[9px] leading-[1.2] tracking-[0.04em] text-[color:var(--fg-muted)]">{short}</span>
      </span>
    </>
  );
}

/**
 * One theme in the Themes sheet: its own ground, its own name in its own display face, its accent on its panel. The
 * whole tile resolves against the theme on offer; only the selected ring and check belong to the theme in force, which
 * after a press are the same one.
 */
function ThemeTile({ theme, name, short, selected }: { theme: ThemeKey; name: string; short: string; selected: boolean }) {
  return (
    <span
      data-theme={theme}
      className="flex h-[88px] w-full flex-col justify-between overflow-hidden rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--bg)] md:h-[92px]"
    >
      <span className="flex min-w-0 flex-col gap-[1px] px-[12px] pt-[10px]">
        <span className="truncate pr-[18px] font-display text-[17px] font-bold leading-[1.4] text-[color:var(--fg)]">{name}</span>
        <span className="truncate font-mono text-[11px] leading-[1.25] text-[color:var(--fg-muted)]">{short}</span>
      </span>
      <span className="flex h-[22px] flex-none items-center gap-[6px] border-0 border-t border-solid border-t-[color:var(--border)] bg-[color:var(--surface)] px-[12px]">
        <span className="h-[5px] w-[34px] rounded-[2px] bg-[color:var(--accent)]" />
        <span className="h-[5px] flex-1 rounded-[2px] bg-[color:var(--border-strong)]" />
      </span>
      {selected && <Tick className="right-[9px] top-[9px] h-[18px] w-[18px] text-[11px]" />}
    </span>
  );
}

/** The account menu's row: the theme in force, and the door to the sheet that holds them all. */
export function ThemeRow({ current, sheet, onOpen, rowRef }: { current: ThemeKey; sheet: boolean; onOpen: () => void; rowRef: RefObject<HTMLButtonElement | null> }) {
  const key = useThemeInForce(current);
  return (
    <button
      ref={rowRef}
      type="button"
      data-theme-row=""
      aria-haspopup="dialog"
      onClick={onOpen}
      className={`flex w-full items-center text-left transition-colors duration-[120ms] hover:bg-[color:var(--elevated)] focus-visible:bg-[color:var(--elevated)] ${
        sheet ? "mt-[10px] min-h-[58px] gap-[14px] rounded-[10px] px-[6px] py-[10px]" : "mt-[8px] gap-[12px] rounded-lg px-3 py-[9px]"
      }`}
    >
      <ThemeMiniature theme={key} />
      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <span className={`leading-[1.25] text-[color:var(--fg)] ${sheet ? "text-[15px]" : "text-[14px]"}`}>{themeCopy.label}</span>
        <span className="truncate text-[12.5px] leading-[1.3] text-[color:var(--fg-muted)]">{nameOf(key)}</span>
      </span>
      <span aria-hidden className="flex-none text-[18px] leading-none text-[color:var(--fg-faint)]">›</span>
    </button>
  );
}

/** The Themes sheet, opened over the account menu as the signature picker is. Closing it returns to the menu's row. */
export function ThemesSheet({ current, onClose, returnFocusRef }: { current: ThemeKey; onClose: () => void; returnFocusRef: RefObject<HTMLElement | null> }) {
  const chipRef = useRef<HTMLElement | null>(null);
  return (
    <SocialModal title={themeCopy.sheetTitle} closeLabel={themeCopy.close} onClose={onClose} initialFocusRef={chipRef} returnFocusRef={returnFocusRef} width={640} raised>
      <ThemePicker current={current} panel="sheet" selectedChipRef={chipRef} />
    </SocialModal>
  );
}

export function ThemePicker({
  current,
  panel,
  selectedChipRef,
}: {
  current: ThemeKey;
  panel: PanelKind;
  /**
   * The checked chip, handed back to the hosting panel so it can be the panel's
   * initial focus. Without it the panel falls back to the first focusable in DOM
   * order, which the retirement notice's ✕ would otherwise become — a sheet that
   * opens with "Dismiss" selected, one Enter away from a user losing the notice
   * they had not read yet.
   */
  selectedChipRef?: RefObject<HTMLElement | null>;
}) {
  const tour = panel === "tour";
  const [selected, setSelected] = useState<ThemeKey>(() => themeInForce(current));
  // The tour draws its status line, so it opens saying what is in force; elsewhere it is a live region only.
  const [announcement, setAnnouncement] = useState(() => (tour ? themeCopy.applied(nameOf(themeInForce(current))) : ""));
  // Read at mount rather than in an effect. Both hosts render this only once
  // client state opens them, so the picker never appears in server output and
  // there is no hydration pass to mismatch. `offered` reads the clock on the same ground.
  const [notice, setNotice] = useState(retirementNotice);
  // Held while the picker is open: a theme tried and left again must not take its tile with it.
  const [offered] = useState(() => {
    const worn = themeInForce(current);
    return tour ? themesInTour(worn) : themesInSheet(localDateOf(new Date()), worn);
  });
  const ownChipRef = useRef<HTMLElement | null>(null);
  const chipRef = selectedChipRef ?? ownChipRef;

  function choose(key: ThemeKey, name: string) {
    // Pressing the theme already on is not a pick.
    if (key !== selected) captureEngagement("theme_picked", { theme: key, via: tour ? "tour" : "menu" });
    setSelected(key);
    applyTheme(key);
    setNotice(null);
    setAnnouncement(themeCopy.applied(name));
  }

  function dismissNotice(survivor: ThemeKey) {
    applyTheme(survivor);
    setNotice(null);
    // The button that ran this unmounts with the notice. Hand focus to the
    // checked chip rather than let it fall to the body, which would drop the
    // user out of the panel's focus trap mid-Tab.
    chipRef.current?.focus();
  }

  // Roving tabindex, per the picker rules: arrows move focus and select in one
  // step. Both axes step by one — a radiogroup treats Right/Down as "next" and
  // Left/Up as "previous" however the options are laid out, so the 3-up and
  // 2-up grids need no separate handling.
  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const delta =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? 1
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? -1
          : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + offered.length) % offered.length;
    const chips = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]');
    chips?.[next]?.focus();
    choose(offered[next].key, offered[next].name);
  }

  return (
    <div>
      {notice && (
        <div className="mx-1 mb-2 flex items-start gap-2 rounded-[8px] bg-[color:var(--surface-raised)] p-[10px] text-[11.5px] leading-[1.35] text-[color:var(--fg-body)]">
          <p className="m-0 min-w-0 flex-1">
            <strong className="font-semibold text-[color:var(--fg)]">
              {themeCopy.retired.headline(notice.was)}
            </strong>{" "}
            {themeCopy.retired.body(notice.nowCalled)}
          </p>
          <button
            type="button"
            aria-label={themeCopy.retired.dismiss}
            onClick={() => dismissNotice(notice.survivor)}
            // Negative margin so a 44px touch target does not force the line
            // taller than its text: the hit area grows, the footprint does not.
            className="-m-[10px] flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[6px] leading-none text-[color:var(--fg-muted)] transition-colors hover:text-[color:var(--fg)]"
          >
            ✕
          </button>
        </div>
      )}
      <div
        role="radiogroup"
        aria-label={themeCopy.groupLabel}
        className={`grid grid-cols-2 ${tour ? "mt-[12px] gap-[6px]" : "gap-[10px] p-[3px] md:grid-cols-3 md:gap-[12px]"}`}
      >
        {offered.map(({ key, name, plane, short }, i) => {
          const isSelected = key === selected;
          return (
            <button
              key={key}
              ref={
                isSelected
                  ? (el) => {
                      chipRef.current = el;
                    }
                  : undefined
              }
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={themeCopy.optionLabel(name, plane)}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => choose(key, name)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`relative text-left ${tour ? tourChip(isSelected) : tileChip(isSelected)}`}
            >
              {tour ? (
                <TourRow theme={key} name={name} short={short} tick={isSelected && <Tick className="-right-[5px] -top-[5px] h-[13px] w-[13px] text-[8.5px]" />} />
              ) : (
                <ThemeTile theme={key} name={name} short={short} selected={isSelected} />
              )}
            </button>
          );
        })}
      </div>
      <p
        role="status"
        aria-live="polite"
        className={tour ? "m-0 mt-[10px] font-mono text-[10.5px] text-[color:var(--fg-faint)]" : "sr-only"}
      >
        {announcement}
      </p>
    </div>
  );
}
