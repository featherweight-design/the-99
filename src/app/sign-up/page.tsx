// /sign-up: the invite-only page (invites R1 PR 5; boards `R1 - Invite-Only`, I1 and I2), and the in-app sign-up by
// invitation (Small items 11, item 4: addendum A2 Ruling 1 and Ruling 3; boards Q1 to Q8, R2, R3 and R5).
//
// Public in `src/proxy.ts`. Clerk's sign-up takes only an invitation ticket, so the page draws the sign-up only for an address
// that asks for one (`signUpEntry`): an invitation's ticket, which Clerk's accept link hands back here as `__clerk_ticket`
// (an invitation is made with this page as its `redirectUrl` when the deployment's origin is known,
// `lib/invites/redirect.ts`; otherwise, or once Clerk refuses that `redirect_url`, its link lands on Clerk's hosted
// sign-up), or the way back from Google with something still owed (`?google=missing`, Q6). That render is kept out of
// search: the address carries a ticket. A reader with neither is told how the app is joined (R1), with the landing's launch
// panel under Sign in (while the public landing is on) so a reader with no invitation can still leave an address for launch,
// reusing the landing's own component and action; it is a render, never a redirect, so this page never sends a reader to itself. A reader who has an account is signed in and goes Home. Sign in
// stays a redirect, to the app's own `/sign-in` (`clerk-hosted.test.ts`).
//
// With open sign-up on (`OPEN_SIGN_UP_ENABLED`), an address with no ticket draws the open sign-up instead (`OpenSignUpFlow`),
// Google's ways back to it included, and a refused ticket leads there. It lands where `redirect_url` says, checked as /sign-in's is.

import { auth } from "@clerk/nextjs/server";
import { SignInButton } from "@clerk/nextjs";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { inviteOnlyCopy as copy } from "../../lib/copy/join";
import { PRIMARY_BUTTON } from "../../components/social/friend-landing-buttons";
import { FLYER_MAIN, INVITE_MAIN, NewcomerColumn } from "../../components/join/newcomer-column";
import { LegalLinks } from "../../components/legal/legal-links";
import { InviteFan } from "../../components/social/friend-card";
import { LaunchListProvider, LaunchPanel } from "../../components/landing/launch-panel";
import { OpenSignUpFlow } from "../../components/sign-up/open-sign-up-flow";
import { SignUpFlow } from "../../components/sign-up/sign-up-flow";
import { signUpEntry, type SignUpQuery } from "../../components/sign-up/sign-up-query";
import { saveLandingLaunchEmailAction } from "../landing-actions";
import { resolveFlags } from "../../lib/flags/snapshot";
import { publicLandingEnabled } from "../../lib/public/flag";
import { openSignUpEnabled } from "../../lib/sign-up/flag";
import { requestHost, signInReturn } from "../../lib/auth/return-to";

type Props = { searchParams: Promise<SignUpQuery> };

/** The sign-up's render, a way back from Google and an address carrying a destination are kept out of search; the bare page keeps the page's own (the layout's). */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = await searchParams;
  return signUpEntry(query) || query.google || query.redirect_url ? { robots: { index: false, follow: false } } : {};
}

export default async function SignUpPage({ searchParams }: Props) {
  const { userId } = await auth();
  const query = await searchParams;
  const flags = await resolveFlags(null);
  const open = openSignUpEnabled(flags);
  const landing = open ? signInReturn(query, requestHost(await headers())) : "/";
  if (userId) redirect(landing);
  const entry = signUpEntry(query);
  if (open && !entry?.ticket) {
    return (
      <main className={FLYER_MAIN}>
        <OpenSignUpFlow landing={landing} google={query.google === "missing" || query.google === "failed" ? query.google : null} />
      </main>
    );
  }
  if (entry) {
    return (
      // A <main> of its own: signed out, the shell draws none (`Shell`).
      <main className={FLYER_MAIN}>
        <SignUpFlow key={entry.ticket ?? "google"} ticket={entry.ticket} googleMissing={entry.googleMissing} open={open} />
      </main>
    );
  }
  // The launch list belongs to the public landing: with `PUBLIC_LANDING_ENABLED` off (decided with no account, as `/` does),
  // the page has no launch panel.
  const launchList = publicLandingEnabled(flags);
  return (
    <main className={INVITE_MAIN}>
      <InviteFan word={copy.backWord} />
      <NewcomerColumn
        variant="invite"
        kicker={copy.kicker}
        title={copy.title}
        body={copy.body}
        actions={
          <div className="mt-[22px] flex w-full flex-col md:mt-[20px] md:items-start">
            <SignInButton mode="redirect">
              <button type="button" className={PRIMARY_BUTTON}>{copy.signIn}</button>
            </SignInButton>
            {launchList ? (
              <LaunchListProvider action={saveLandingLaunchEmailAction}>
                <LaunchPanel invitationLine={false} />
              </LaunchListProvider>
            ) : null}
            <LegalLinks className="mt-[18px]" />
          </div>
        }
        fine={copy.fine}
      />
    </main>
  );
}
