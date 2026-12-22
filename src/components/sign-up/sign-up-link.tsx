"use client";
// The way to the open sign-up, as a full document load on purpose: Clerk's bot challenge is drawn by its prebuilt UI, which only
// a document loaded at `/sign-up` fetches (`lib/auth/clerk-ui.ts`). A soft navigation would arrive without it, and a visitor
// Clerk wants to check could not sign up until they reloaded.

import { useState, type MouseEvent, type ReactNode } from "react";
import { HOME, withReturn } from "../../lib/auth/return-to";
import { SIGN_UP_PATH } from "../public/links";
import { BUSY_HOST, BusyEdge } from "../ui/pending-mark";
import { useCacheRestore } from "../ui/use-cache-restore";

export function SignUpLink({ landing = HOME, className = "", children }: {
  /** Where the new member lands: a same-site path. */
  landing?: string;
  className?: string;
  children: ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  useCacheRestore(() => setLeaving(false));
  // A press that opens a new tab leaves this page where it is.
  const press = (e: MouseEvent) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) setLeaving(true);
  };
  return (
    <a href={withReturn(SIGN_UP_PATH, landing)} className={`${BUSY_HOST} ${className}`} aria-busy={leaving || undefined} onClick={press}>
      {children}
      <BusyEdge busy={leaving} />
    </a>
  );
}
