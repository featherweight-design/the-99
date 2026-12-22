// The way to the open sign-up, as a full document load on purpose: Clerk's bot challenge is drawn by its prebuilt UI, which only
// a document loaded at `/sign-up` fetches (`lib/auth/clerk-ui.ts`). A soft navigation would arrive without it, and a visitor
// Clerk wants to check could not sign up until they reloaded.

import type { ReactNode } from "react";
import { HOME, withReturn } from "../../lib/auth/return-to";
import { SIGN_UP_PATH } from "../public/links";

export function SignUpLink({ landing = HOME, className, children }: {
  /** Where the new member lands: a same-site path. */
  landing?: string;
  className?: string;
  children: ReactNode;
}) {
  return <a href={withReturn(SIGN_UP_PATH, landing)} className={className}>{children}</a>;
}
