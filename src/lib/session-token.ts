// A tab that has rested (a sleeping laptop, an app in the background) holds a session cookie past its one minute, because
// Clerk's browser client renews it on a timer that rested too. A Server Action sent before the renewal reads as signed out:
// a document request is handed back to Clerk for a fresh token, but an action's POST is not.

/** How long a call waits for the renewal before it goes anyway: Clerk retries a failed fetch for far longer than a press can wait. */
export const RENEW_WAIT_MS = 3_000;

type ClerkGlobal = { session?: { getToken: () => Promise<string | null> } | null };

/**
 * Settles once the session cookie is current, for a call that can fire as the tab wakes. `getToken` answers from Clerk's
 * memory while the token is good, and fetches one and writes the cookie when it is not. Never rejects: with no Clerk on the
 * page, no session or a failed renewal, the call goes and its own answer decides.
 */
export async function sessionTokenRenewed(): Promise<void> {
  const session = (window as { Clerk?: ClerkGlobal }).Clerk?.session;
  if (!session) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, RENEW_WAIT_MS);
  });
  try {
    await Promise.race([session.getToken(), waited]);
  } catch {
    // silent-catch: expected: offline: the renewal could not be fetched, and the call that waited reports its own failure.
  } finally {
    clearTimeout(timer);
  }
}
