// The app's empty mark: three hairline diamonds. No client code, so a server page (/offline, /unsubscribe) can draw it
// without pulling ZeroState's client module into its bundle.

/** Three hairline diamonds, the same rotated square the end-of-ranking rule
    draws on /commanders, so every full-stop there is furniture of one family.
    Decorative: the heading below says the same thing in words. */
export function DiamondRule() {
  return (
    <div data-diamond-rule className="flex gap-[7px]" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="block h-[10px] w-[10px] rotate-45 border border-solid border-[color:var(--border-strong)]"
        />
      ))}
    </div>
  );
}
