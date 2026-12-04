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
