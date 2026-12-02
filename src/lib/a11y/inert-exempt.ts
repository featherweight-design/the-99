// The mark that keeps a node live under a modal (`inert-page.ts` explains the hold). Kept apart from that "use client"
// module so a server component (the shell) can spread it: a value imported across the client boundary is a reference.
export const INERT_EXEMPT = "data-inert-exempt";
/** Spread onto the root of a portal that stays live under a modal, or a sheet's scrim. */
export const inertExemptProps = { [INERT_EXEMPT]: "" } as const;
