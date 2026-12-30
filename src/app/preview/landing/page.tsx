// /preview/landing: the signed-out landing exactly as `/` draws it (the same `landingTree`), for an admin to test before launch.
// Public in `src/proxy.ts` so a signed-out visitor reaches the page, which answers the app's 404 to anyone who is not an
// admin (`requireAdmin`), so nothing says the route exists. Shown whatever `PUBLIC_LANDING_ENABLED` says; the promises still
// NOT in robots.txt on purpose: a Disallow line would advertise an admin-only route. A non-admin gets a 404 and an admin gets
// noindex, nofollow, so nothing can be crawled or indexed anyway.
// read `resolveFlags(null)`, so it shows what the public would get. The launch form is a no-op action, and a banner says so.

import type { Metadata } from "next";
import Link from "next/link";
import { PendingReporter } from "../../../components/shell/pending-reporter";
import { adminMetadata, requireAdmin } from "../../../lib/admin/access";
import { landingCopy } from "../../../lib/copy/landing";
import { openSignUpCopy } from "../../../lib/copy/open-sign-up";
import { resolveFlags } from "../../../lib/flags/snapshot";
import { openSignUpEnabled } from "../../../lib/sign-up/flag";
import { landingTree } from "../../landing-entry";
import { previewLaunchEmailAction } from "./actions";

// Gated like the render: a stranger's 404 carries the root's metadata alone. No canonical and no Open Graph of its own (the layout's default stands).
export const generateMetadata = (): Promise<Metadata> =>
  adminMetadata<Metadata>({ title: "The 99 landing preview", robots: { index: false, follow: false } });

export default async function LandingPreviewPage({ searchParams }: { searchParams?: Promise<{ "sign-up"?: string | string[] }> } = {}) {
  await requireAdmin();
  // `?sign-up=open`: the page as it is once anyone can make an account, whatever that switch says.
  const asked = (await searchParams)?.["sign-up"] === "open";
  const flags = { ...(await resolveFlags(null)), ...(asked ? { OPEN_SIGN_UP_ENABLED: "true" } : {}) };
  const open = openSignUpEnabled(flags);
  const landing = await landingTree(flags, previewLaunchEmailAction, { signUpAt: "/preview/sign-up" });
  return (
    <>
      <p className="border-b-[1px] border-b-[color:var(--border)] bg-[color:var(--surface)] px-4 py-2 text-center text-[13px] text-[color:var(--fg-muted)]">
        {landingCopy.preview.note}
        {open ? <>{" "}<Link href="/preview/sign-up" prefetch={false} className="text-[color:var(--fg)] underline decoration-[color:var(--fg-faint)] underline-offset-2">{openSignUpCopy.preview.back}<PendingReporter href="/preview/sign-up" /></Link></> : null}
      </p>
      {landing}
    </>
  );
}
