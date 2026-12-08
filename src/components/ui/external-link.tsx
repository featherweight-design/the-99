import { twMerge } from "tailwind-merge";
import { TOUCH_HIT_INLINE } from "./touch-hit";
import { LinkOutLabel } from "./link-out-icon";

// The shared outbound-link primitive (design table: "StoreLink"). Text only —
// no box, no padding, no margin of its own, so the container it sits in owns
// its spacing and the focus ring is an `outline` that takes no layout space.

/** Lives here rather than in a copy file because every instance renders it and
 *  no call site may vary it. */
export const NEW_TAB_SUFFIX = " (opens in a new tab)";

const LINK =
  "inline rounded-[6px] text-[14px] font-medium leading-[1.45] text-[color:var(--accent-hover)] " +
  "underline decoration-1 underline-offset-[3px] " +
  "decoration-[color-mix(in_srgb,var(--accent-hover)_45%,transparent)] " +
  "hover:text-[color:var(--fg)] hover:decoration-[color:var(--fg)] " +
  "active:text-[color:var(--fg)] active:decoration-[color:var(--fg)] active:decoration-2 transition-[color,text-decoration-color,text-decoration-thickness] " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]";

type ExternalLinkProps = {
  href: string;
  label: string;
  className?: string;
  /** A count only, never a reason to hold the press: the link still opens. */
  onOpen?: () => void;
};

export function ExternalLink({ href, label, className, onOpen }: ExternalLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      onClick={onOpen}
      // A middle-click opens the link in a new tab without a click event.
      onAuxClick={onOpen ? (e) => { if (e.button === 1) onOpen(); } : undefined}
      // A one-line link drawn at its text's height; a coarse pointer gets a 44px-tall hit that stays off its neighbours.
      className={twMerge("group", TOUCH_HIT_INLINE, LINK, className)}
    >
      {/* The icon is bound to the last word so it can never wrap alone. It belongs here and not in the copy string. */}
      <LinkOutLabel iconClassName="text-[color:var(--fg-muted)] group-hover:text-[color:var(--fg)] group-active:text-[color:var(--fg)] transition-colors">
        {label}
      </LinkOutLabel>
      <span className="sr-only">{NEW_TAB_SUFFIX}</span>
    </a>
  );
}
