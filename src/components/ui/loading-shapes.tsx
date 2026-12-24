// What a list, a sheet or a panel draws while its content is read: the shapes of the rows (or tiles) it becomes, breathing,
// never a line of text alone (Hugh, 2026-12-22). The caller draws the shapes with its own rows' classes, so nothing moves
// when they land; the words go to a screen reader only.

import type { CSSProperties, ReactNode } from "react";

export function LoadingShapes({ label, role = "status", className, children }: {
  /** The status a screen reader hears. */
  label: string;
  /** Null inside a listbox, which may own only its options. */
  role?: "status" | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role={role ?? undefined} data-loading-shapes>
      <span className="sr-only">{label}</span>
      <div aria-hidden className={`anim-skeleton ${className ?? ""}`}>{children}</div>
    </div>
  );
}

/**
 * One line of text as a bar, standing in the height of the line it becomes (`line`, in px). `--border-strong` rather
 * than `--elevated`: these stand on raised grounds (a sheet, a menu), where `--elevated` disappears.
 */
export function LineShape({ w, h = 10, line, className }: { w: CSSProperties["width"]; h?: number; line: number; className?: string }) {
  return (
    <span className={`flex items-center ${className ?? ""}`} style={{ height: line }}>
      <span className="block max-w-full rounded-[3px] bg-[color:var(--border-strong)]" style={{ width: w, height: h }} />
    </span>
  );
}

/** A bar over the middle of each line, the weight of `LineShape`'s. */
const BARS = "linear-gradient(transparent 20%, var(--border-strong) 20% 80%, transparent 80%)";

/** Words not usable yet, as bars: the text holds its own width and wrap, and each line is drawn as a bar in its place. */
export function WordShapes({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <span className={className}>
      <span className="box-decoration-clone text-transparent [&_*]:!border-transparent [&_*]:!text-transparent" style={{ backgroundImage: BARS }}>{children}</span>
    </span>
  );
}
