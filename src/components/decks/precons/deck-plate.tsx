/** A deck with no commander shown yet, at the alert row's two thumb sizes: the plate and diamond its Announced row draws. */
export function DeckPlate({ className = "h-[48px] w-[34px] md:h-[89px] md:w-[64px]" }: { className?: string }) {
  return (
    <span aria-hidden className={`flex flex-none items-center justify-center rounded-[3px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] ${className}`}>
      <i className="block h-[6px] w-[6px] rotate-45 md:h-[8px] md:w-[8px] bg-[color:var(--fg-locked)]" />
    </span>
  );
}
