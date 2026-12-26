import type { ReactNode } from "react";

/** A glyph on the accent plate, as Home's banner draws one (`arrivals-banner.tsx`), at 40px. */
export const Plate = ({ children }: { children: ReactNode }) => (
  <span aria-hidden className="flex h-[40px] w-[40px] flex-none items-center justify-center rounded-[10px] bg-[color:color-mix(in_srgb,var(--accent)_12%,transparent)] text-[color:var(--accent-text)] [border:1px_solid_color-mix(in_srgb,var(--accent)_40%,transparent)]">
    {children}
  </span>
);
