"use client";

// Mounts the release-day takeover (Set release R13; readiness C28) over every signed-in page, from the shell. On the
// first app open of a release's street date (the reader's own date, T1) it asks the server whether this reader is owed
// it, marks it seen the moment it opens (any device, once), and holds the Moments bubbles for the visit. No question is
// asked on any other day: the records are checked in the browser first. Not over the admin preview (which replays it
// on its own button), and not while the shell is locked (the shell passes `on` false).

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { markReleaseSeenAction, releaseTakeoverAction } from "../../app/release/actions";
import { useYieldMoment } from "../moments/moments-provider";
import { captureClientError } from "../../lib/sentry/capture-client";
import { localDateOf, releaseOnDay } from "../../lib/releases/records";
import type { ReleaseTakeoverView } from "../../lib/releases/takeover";
import { ReleaseTakeover } from "./release-takeover";

/** Where the takeover never opens: the admin preview replays it itself. */
export const takeoverSkips = (pathname: string | null): boolean => /^\/release\/[^/]+\/preview(\/|$)/.test(pathname ?? "");

export function ReleaseTakeoverHost({ on }: { on: boolean }) {
  const pathname = usePathname();
  const yieldMoment = useYieldMoment();
  const [view, setView] = useState<ReleaseTakeoverView | null>(null);
  const asked = useRef(false);
  const firstPath = useRef(pathname);

  useEffect(() => {
    // Once per app open: the first page decides (T1), so a later navigation never opens it.
    if (!on || asked.current || takeoverSkips(firstPath.current)) return;
    asked.current = true;
    if (!releaseOnDay(localDateOf(new Date()))) return;
    releaseTakeoverAction(localDateOf(new Date())).then(
      (owed) => {
        if (!owed) return;
        setView(owed);
        markReleaseSeenAction(owed.code).catch((error: unknown) => captureClientError("release-takeover-seen", error));
      },
      (error: unknown) => captureClientError("release-takeover-read", error),
    );
  }, [on]);

  // No Moment bubble on the visit the takeover opens on (C28): held from the open until the app closes or reloads.
  const held = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (view && !held.current) held.current = yieldMoment();
  }, [view, yieldMoment]);
  useEffect(() => () => held.current?.(), []);

  if (!view) return null;
  return <ReleaseTakeover view={view} href={`/release/${view.code}`} onClose={() => setView(null)} />;
}
