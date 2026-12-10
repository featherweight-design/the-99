import { noteAppScroll } from "../../lib/ui/reveal";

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
