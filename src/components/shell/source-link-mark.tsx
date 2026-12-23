"use client";

import { useEffect } from "react";
import { markNeeds } from "../../lib/source-links/rule";

/** Tells the server that this browser came through a source link: once signed out (the visit), once signed in (the account). Draws nothing. */
export function SourceLinkMark({ signedIn }: { signedIn: boolean }) {
  useEffect(() => {
    if (!markNeeds(document.cookie, signedIn)) return;
    fetch("/api/source-link", { method: "POST", keepalive: true }).catch(() => {
      // silent-catch: expected: offline
      // The cookie stays, so the next page load tries again.
    });
  }, [signedIn]);
  return null;
}
