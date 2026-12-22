// /sso-callback: where Google hands a reader back to the in-app sign-in (Small items 11 A2, ruling 3 and G1).
//
// Public in `src/proxy.ts`: the reader has no session until this page finishes the sign-in. Kept out of search. `?from=invite`
// marks the way back from the invitation's Google press (`/sign-up`, R2), read as a sign-up, and a new
// account lands Home. `?from=sign-up` marks the open sign-up's. That way back and the sign-in's carry where they land as
// `redirect_url`, checked here again rather than trusted, because anyone can write this address into a link.

import type { Metadata } from "next";
import { headers } from "next/headers";
import { FLYER_MAIN } from "../../components/join/newcomer-column";
import { SSO_FROM_INVITE, SSO_FROM_SIGN_UP } from "../../components/sign-in/sso-paths";
import { SsoCallback } from "../../components/sign-in/sso-callback";
import { HOME, requestHost, signInReturn } from "../../lib/auth/return-to";
import { resolveFlags } from "../../lib/flags/snapshot";
import { openSignUpEnabled } from "../../lib/sign-up/flag";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function SsoCallbackPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const fromInvite = params.from === SSO_FROM_INVITE;
  const fromSignUp = params.from === SSO_FROM_SIGN_UP;
  const landing = fromInvite ? HOME : signInReturn(params, requestHost(await headers()));
  return (
    <main className={FLYER_MAIN}>
      <SsoCallback fromInvite={fromInvite} fromSignUp={fromSignUp} open={openSignUpEnabled(await resolveFlags(null))} landing={landing} />
    </main>
  );
}
