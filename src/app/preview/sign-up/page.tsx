// /preview/sign-up: open sign-up's three steps exactly as `/sign-up` draws them (the same `OpenSignUpFlow`), for an admin to
// read and edit before the switch goes on. Anyone else gets the app's 404 (`requireAdmin`). Shown whatever
// `OPEN_SIGN_UP_ENABLED` says; its presses only move between the steps, so no account is made and no email is sent.
// Not public in `src/proxy.ts`: only a signed-in admin has a use for it.

import type { Metadata } from "next";
import Link from "next/link";
import { FLYER_MAIN } from "../../../components/join/newcomer-column";
import { PendingReporter } from "../../../components/shell/pending-reporter";
import { OpenSignUpFlow, type SignUpStep } from "../../../components/sign-up/open-sign-up-flow";
import { adminMetadata, requireAdmin } from "../../../lib/admin/access";
import { openSignUpCopy } from "../../../lib/copy/open-sign-up";

const copy = openSignUpCopy.preview;
const STEPS = Object.keys(copy.steps) as SignUpStep[];
const LINK = "inline-flex min-h-[44px] items-center text-[color:var(--fg)] underline decoration-[color:var(--fg-faint)] underline-offset-2 md:min-h-[32px]";

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: copy.title, robots: { index: false, follow: false } });

export default async function SignUpPreviewPage({ searchParams }: { searchParams: Promise<{ step?: string | string[] }> }) {
  await requireAdmin();
  const asked = (await searchParams).step;
  const step = STEPS.find((s) => s === asked) ?? "email";
  const links = [...STEPS.map((s) => ({ href: `/preview/sign-up?step=${s}`, label: copy.steps[s], current: s === step })), { href: "/preview/landing?sign-up=open", label: copy.home, current: false }];
  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-x-[16px] border-b-[1px] border-b-[color:var(--border)] bg-[color:var(--surface)] px-4 py-2 text-center text-[13px] text-[color:var(--fg-muted)]">
        <span>{copy.note}</span>
        {links.map(({ href, label, current }) => (
          <Link key={href} href={href} prefetch={false} aria-current={current ? "page" : undefined} className={LINK}>{label}<PendingReporter href={href} /></Link>
        ))}
      </div>
      <div className={FLYER_MAIN}><OpenSignUpFlow key={step} preview={step} /></div>
    </>
  );
}
