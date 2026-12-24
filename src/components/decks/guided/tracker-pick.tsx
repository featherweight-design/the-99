/** A finished step's pick in the tracker: one line, whose short form stands on phones where the full one would lose its meaning. */
export function TrackerPick({ full, short }: { full: string; short: string | null }) {
  const cls = "min-w-0 truncate text-[12px] text-[color:var(--fg)]";
  if (!short) return <span className={`block ${cls}`}>{full}</span>;
  return (
    <>
      <span aria-hidden className={`block md:hidden ${cls}`}>{short}</span>
      <span className={`max-md:sr-only md:block ${cls}`}>{full}</span>
    </>
  );
}
