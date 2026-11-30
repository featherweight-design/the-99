// Pieces the creator note and the tester note both draw: the italic ink and the paw that closes the signature.

export const ITALIC = "font-medium italic text-[color:var(--fg)]";

export function Paw() {
  return (
    <svg
      aria-hidden
      width="58"
      height="58"
      viewBox="0 0 58 58"
      fill="var(--accent)"
      className="flex-none opacity-[0.85]"
      style={{ transform: "rotate(-16deg)" }}
    >
      <ellipse cx="29" cy="38" rx="14" ry="11.5" />
      <ellipse cx="11" cy="24" rx="5.5" ry="7.5" transform="rotate(-18 11 24)" />
      <ellipse cx="22" cy="14" rx="5.5" ry="8" transform="rotate(-6 22 14)" />
      <ellipse cx="36" cy="14" rx="5.5" ry="8" transform="rotate(6 36 14)" />
      <ellipse cx="47" cy="24" rx="5.5" ry="7.5" transform="rotate(18 47 24)" />
    </svg>
  );
}
