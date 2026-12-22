/**
 * Whether anyone can make an account without an invitation (open sign-up, handoff `design_handoff_the99_open_sign_up`).
 * A `plumbing` switch like `publicLandingEnabled`: the visitor has no account, so the page decides it from the app-wide
 * answer alone (`resolveFlags(null)`). Off, `/sign-up` is the invite-only page.
 *
 * It opens the app's own pages only. Clerk's instance has its own restricted mode, which refuses every sign-up without a
 * ticket: turn that off in Clerk first, or each Continue on the open page answers with the failed line. Its
 * enumeration protection has to be on: it is what emails a member who types their own address there.
 */
export function openSignUpEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.OPEN_SIGN_UP_ENABLED === "true";
}
