// Flow class strings, in a module with no "use client" directive, so a server component can read them as strings
// (a value imported from a client module is a client reference on the server: `pnpm check:client-values`).
/** A flow's page title: 22px on a phone, 28px from md. */
export const FLOW_TITLE = "m-0 font-display text-[22px] font-bold leading-[1.2] text-[color:var(--fg)] md:text-[28px]";
