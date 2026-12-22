// Which documents fetch Clerk's prebuilt UI (Hugh, 2026-11-28: "sign-up only"). The app draws its own sign-in and sign-up, so
// the bundle's one job is Clerk's challenge for suspicious sign-ups (bot sign-up protection, #2925): the sign-up by invitation
// and the open sign-up draw it on `/sign-up`, and the Google way back settles a pending one on `/sso-callback`. Every other document holds it back
// (261KB over five files, measured when it was first held back on 2026-10-12).
//
// Decided per document, on the server: the proxy marks a request for one of these addresses with `CLERK_UI_HEADER` (stripped
// first, so no client can supply it), and the root layout hands Clerk `prefetchUI` from it. Clerk reads that option once, when
// it first loads in a document, and the root layout is not drawn again on a soft navigation, so the address the document was
// loaded at decides. Every way into the challenge is a document load of its own: the invitation's link, `SignUpLink`, and Google's redirect
// to `/sso-callback` (whose `?google=missing` hand-off to `/sign-up` stays inside a document that already has the UI). The
// open sign-up is reached by `SignUpLink`, a full load for this reason; never link to `/sign-up` softly. Pure, so the proxy and tests share it.

/** The request header the proxy sets on a document that draws Clerk's challenge. */
export const CLERK_UI_HEADER = "x-clerk-ui";

const CHALLENGE_PATH = /^\/(sign-up|sso-callback)(\/|$)/;

/** Whether a document at this address draws Clerk's challenge for suspicious sign-ups, and so fetches Clerk's prebuilt UI. */
export function drawsClerkChallenge(pathname: string): boolean {
  return CHALLENGE_PATH.test(pathname);
}
