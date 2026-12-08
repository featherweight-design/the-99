// The loading marks a control or a section draws while it waits.
//
// A section waiting on an answer (the commanders search's lookup) holds its space with `PendingMark`, the crown at
// a control's text size. A button never draws the crown: its busy state is `BusyEdge`, the bottom-border strip
// (Hugh, 2026-11-30), drawn through `PendingLabel` or directly. Dimming alone reads as a control switched off, not
// one waiting, which is why a waiting control draws either at all.

import { CrownDiamonds, crownBox, type CrownGeometry } from "./crown";

const GEOMETRY: CrownGeometry = { small: 8, large: 11, gap: 5 };
const WIDTH = 28;

export function PendingMark() {
  const { width, height } = crownBox(GEOMETRY);
  return (
    <svg
      aria-hidden
      data-pending-mark
      viewBox={`0 0 ${width} ${height}`}
      width={WIDTH}
      height={Math.round((WIDTH * height) / width)}
      className="block"
    >
      <CrownDiamonds geometry={GEOMETRY} fill="currentColor" pulse />
    </svg>
  );
}

/**
 * The busy edge: the app's one loader for a control that is waiting (Hugh, 2026-11-30: every button's busy state
 * draws this, never the diamond). It is the navigation-pending handoff's in-page link track (P2): a strip along the
 * bottom of the control's border box with a 40% `--fg-muted` segment sweeping through it, indeterminate, after the
 * shared 120ms beat. `PendingTrack` draws it for a link in flight; a button draws it through `PendingLabel` or
 * directly.
 *
 * It clips itself to the host's corners (`rounded-[inherit]`), so the host needs only `BUSY_HOST` (positioning) and
 * never `overflow-hidden`, which would also clip a coarse pointer's `TOUCH_HIT` pseudo-element.
 */
export const BUSY_HOST = "relative";

export function BusyEdge({ busy }: { busy: boolean }) {
  if (!busy) return null;
  return (
    <span
      aria-hidden
      data-pending
      data-busy-edge
      className="anim-pending-in pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      <span className="pending-track absolute inset-x-0 bottom-0 overflow-hidden">
        <span className="anim-pending-sweep block h-full w-[40%] bg-[color:var(--busy-ink)]" />
      </span>
    </span>
  );
}

/**
 * A button label with its busy state: the label stays as it is and the busy edge runs along the bottom of the
 * button, which carries `BUSY_HOST`. Nothing in the label moves, so the button is exactly as wide waiting as idle,
 * and the label keeps naming it (the Retry buttons take their accessible name from this text).
 */
export function PendingLabel({
  pending,
  children,
}: {
  pending: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <BusyEdge busy={pending} />
    </>
  );
}

/**
 * The markup of a control that is waiting (pending pattern K1, K4): `aria-busy` + `aria-disabled`, never native
 * `disabled`, so the control keeps its look at full opacity and keeps focus. The global `button[aria-busy]` rule in
 * `globals.css` draws the busy edge. `aria-disabled` only announces the state, so the handler must also return early
 * while `pending` (the click guard); a form submit button needs it in the form's `onSubmit` too.
 */
export function waiting(pending: boolean): { "aria-busy"?: true; "aria-disabled"?: true } {
  return pending ? { "aria-busy": true, "aria-disabled": true } : {};
}

/**
 * A control held by a press elsewhere on the same card, row or form (K1, K4): it keeps its rest look and takes no
 * edge, `aria-disabled` and a click guard only.
 */
export function held(on: boolean): { "aria-disabled"?: true } {
  return on ? { "aria-disabled": true } : {};
}
