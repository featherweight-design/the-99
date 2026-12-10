// The upload mark every collection surface draws for Update collection and the upload (collection update home R1, M1):
// a page with its corner turned and an arrow leaving it upward, "send a file in". It replaced the ↻ (R5 head, Add cards
// sheet row), which read as refresh or Sync beside Export's download tray, and sat close to the tutor key's ↑-on-a-bar.
// 14px beside 13px text, 16px on a menu or sheet row, 18px in a tile. Drawn on Export's 24 grid at its 2px stroke, so the
// head's two marks and the ⋯ sheet's two rows match.
export function ReplaceIcon({
  size = 14,
  className = "inline-block align-[-2px] mr-[6px]",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M12 18v-6" />
      <path d="m9 15 3-3 3 3" />
    </svg>
  );
}
