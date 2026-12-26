import { noteAppScroll, reveal } from "../../lib/ui/reveal";

/** The attribute the deck tab bar carries. */
export const DECK_TABS_BAR_ATTR = "data-deck-tabs-bar";

const deckBar = () => document.querySelector<HTMLElement>(`[${DECK_TABS_BAR_ATTR}]`);

/** Where the deck's tab bar ends on screen; 0 with no bar. */
export function deckBarFoot(): number {
  return deckBar()?.getBoundingClientRect().bottom ?? 0;
}

/** Gives `el` the scroll margin that lands it `gap` px under the pinned deck tab bar. The phone header's room is the
 *  page's own scroll padding, so only the bar's height is added. */
export function marginUnderDeckBar(el: HTMLElement | null, gap: number) {
  if (el) el.style.scrollMarginTop = `${(deckBar()?.offsetHeight ?? 0) + gap}px`;
}

/** The room left between the deck's pinned tab bar and the Tuning hub under it. */
export const HUB_GAP_PX = 16;

/** Puts `el` just under the pinned deck tab bar, with nothing to watch: what was on screen is gone, so it is simply there. */
export function jumpUnderDeckBar(el: HTMLElement | null) {
  if (!el) return;
  marginUnderDeckBar(el, HUB_GAP_PX);
  noteAppScroll();
  el.scrollIntoView({ block: "start" });
}

/**
 * Suggested changes' press swaps the form for its run, which is far shorter, so the browser clamps the page and the run's
 * clock lands under the pinned foot or off screen (Hugh, 2026-12-25). The hub around `inside` comes to just under the tab
 * bar, as it does when a tool opens. When a long request still pushes the clock past what the pinned foot leaves, the clock
 * comes there instead.
 */
export function landOnRun(inside: HTMLElement | null) {
  const hub = inside?.closest<HTMLElement>("[data-tuning-hub]");
  // A hidden tab body has no box to bring.
  if (!hub || hub.getClientRects().length === 0) return;
  jumpUnderDeckBar(hub);
  const clock = hub.querySelector<HTMLElement>("[data-sc-clock]");
  if (!clock) return;
  const foot = hub.querySelector<HTMLElement>("[data-sc-bar]")?.getBoundingClientRect().top ?? window.innerHeight;
  if (clock.getBoundingClientRect().bottom > foot) jumpUnderDeckBar(clock);
}

/**
 * Bringing a press's answer into view (loading-states R2, rule F1-F4). A press that swaps what sits around it (Analyze swaps
 * the empty state for the tab's skeleton) can leave the reader looking at the middle of the new state, or, when the page
 * gets shorter, at whatever the browser clamps to. So after the swap the tab row is brought to the top of the screen, 8px
 * clear, with the loading state under it:
 *
 * - F1 Only when the tab row is above the top of the screen (the reader scrolled past it to press). On screen already: nothing
 *   moves, which is every desktop press at 1000px.
 * - F2 Only ever up, never down past what the reader chose to look at.
 * - F3 Smooth (the browser's own), and instant under reduced motion.
 * - F4 Focus goes to the tab panel, scrolled or not (it takes `tabIndex={-1}`) without a second scroll, since the pressed button is gone and
 *   focus would otherwise fall to the page; its status line is already the live region.
 */
export function revealTabPanel(panelId: string) {
  requestAnimationFrame(() => {
    const panel = document.getElementById(panelId);
    const row = panel?.parentElement?.querySelector<HTMLElement>('[role="tablist"]') ?? document.querySelector<HTMLElement>('[role="tablist"]');
    if (!panel || !row) return;
    // F4 holds on every press, scrolled or not: the pressed button is gone either way.
    panel.focus({ preventScroll: true });
    const top = row.getBoundingClientRect().top;
    if (top >= 0) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    noteAppScroll();
    window.scrollBy({ top: top - 8, behavior: reduce ? "auto" : "smooth" });
  });
}

/**
 * An arrival at the Analysis tab by its address (`?tab=analysis`: a welcome sheet's Try it, a link from elsewhere) lands on
 * the pane, since the deck's header and list headings stand above it and the arrival would otherwise sit at the top of the
 * page with the pane below the fold. The tab row comes to the top, 8px clear, as `revealTabPanel` does, scrolling down
 * only. Only from the top of the page: a reload the browser has already restored a scroll for, or a reader who has
 * moved, is left where they are, focus included. An arrival from the top puts focus on the panel as in F4.
 */
export function landOnTabPanel(panelId: string) {
  requestAnimationFrame(() => {
    const panel = document.getElementById(panelId);
    const row = panel?.parentElement?.querySelector<HTMLElement>('[role="tablist"]') ?? document.querySelector<HTMLElement>('[role="tablist"]');
    if (!panel || !row) return;
    if (window.scrollY > 4) return;
    panel.focus({ preventScroll: true });
    const top = row.getBoundingClientRect().top - 8;
    if (top <= 0) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    noteAppScroll();
    window.scrollBy({ top, behavior: reduce ? "auto" : "smooth" });
  });
}

/** How much of a panel must show under the tab row for a press that opened it to leave the page where it is. */
export const TAB_PRESS_ROOM_PX = 160;

/**
 * A press elsewhere on the page that opens a tab (the deck header's bracket chip opens Analysis, deck header chips T2).
 * The tab changes under the row, so when the row stands near the window's foot (a phone, where the header is taller than
 * the screen's room for it) or has scrolled above the top, the press would look like it did nothing. Then the row comes
 * to 8px under the top, eased (a jump under reduced motion). With `TAB_PRESS_ROOM_PX` of the panel already showing under
 * the row, nothing moves: every desktop window 768px tall or more. Focus goes to the panel either way, as in F4.
 */
export function landOnTabPress(panelId: string) {
  requestAnimationFrame(() => {
    const panel = document.getElementById(panelId);
    const row = panel?.parentElement?.querySelector<HTMLElement>('[role="tablist"]') ?? document.querySelector<HTMLElement>('[role="tablist"]');
    if (!panel || !row) return;
    panel.focus({ preventScroll: true });
    const box = row.getBoundingClientRect();
    if (box.top >= 0 && box.bottom <= window.innerHeight - TAB_PRESS_ROOM_PX) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    noteAppScroll();
    window.scrollBy({ top: box.top - 8, behavior: reduce ? "auto" : "smooth" });
  });
}

/** How far a tab switch's landing eases; the rest of a longer trip jumps. */
export const TAB_SWITCH_GLIDE_PX = 240;

/**
 * A plain tab switch (the tab row's press, not Analyze's), and a press on the deck tab bar's All · Shopping · Stats · Notes
 * switch, which lands on the deck panel's top. The deck's tab bar is pinned, so the bar itself is on screen
 * wherever the reader is; what a switch can leave behind is the reader deep in the page, looking at the foot of a
 * shorter tab or the middle of a longer one. So when the new panel's top is above the pinned bar's foot, the panel's top is
 * brought to 8px under the bar, and focus goes to the panel:
 *
 * - Only up, and only when the panel's top has scrolled out of sight. A panel whose top is on screen already: nothing moves.
 * - Eased by the app's own scroll (`reveal`), and a jump under reduced motion. A trip longer than `TAB_SWITCH_GLIDE_PX`
 *   jumps to that far short of the panel and eases only the rest.
 * - Focus goes to the panel (it takes `tabIndex={-1}`) without a scroll, except when the reader is driving the tabs from
 *   the keyboard: a press made by keyboard (arrow, Enter or Space) keeps focus on the tab so the next arrow lands (the tablist's own pattern).
 */
export function landOnTabSwitch(panelId: string) {
  // A shorter panel makes the browser clamp the page's scroll upward in the commit that follows this press. That is the
  // press's own doing, not the reader scrolling up, so it must not bring the phone header back over the bar.
  noteAppScroll();
  requestAnimationFrame(() => {
    const panel = document.getElementById(panelId);
    if (!panel) return;
    const active = document.activeElement;
    const onTabByKeyboard = active instanceof HTMLElement && active.getAttribute("role") === "tab" && active.matches(":focus-visible");
    if (!onTabByKeyboard) panel.focus({ preventScroll: true });
    const foot = deckBarFoot();
    if (panel.getBoundingClientRect().top >= foot) return;
    const clear = foot + 8;
    // `reveal` is the app's own scroll: it holds the phone header where it is for the whole run (a plain `scrollBy` up
    // brings the header back mid-scroll and slides the bar down over the panel), and it jumps under reduced motion.
    // From deep in a long list the trip can be thousands of pixels; the new panel shares nothing with the page it
    // scrolls past, so only the last stretch eases (Hugh, 2026-12-20: "the scroll is rather long").
    reveal(panel, "start", undefined, () => ({ top: clear, bottom: window.innerHeight }), { beat: false, glide: TAB_SWITCH_GLIDE_PX });
  });
}
