import Link from "next/link";
import { PendingReporter } from "../shell/pending-reporter";

/** One state of a preview screen, drawn as Admin › Feedback's filter pills are. */
export function StatePill({ href, label, on = false }: { href: string; label: string; on?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      scroll={!on}
      prefetch={false}
      className={`relative inline-flex h-[32px] flex-none items-center whitespace-nowrap rounded-full border border-solid px-[12px] text-[13px] no-underline before:absolute before:inset-x-0 before:-inset-y-[4px] before:content-[''] md:before:hidden ${
        on
          ? "border-[color:var(--fg-faint)] bg-[color:var(--elevated)] text-[color:var(--fg)]"
          : "border-[color:var(--border-strong)] text-[color:var(--fg-body)]"
      }`}
    >
      {label}
      <PendingReporter href={href} />
    </Link>
  );
}
