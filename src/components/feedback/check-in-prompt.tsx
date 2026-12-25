"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import { useEffect, useState } from "react";
import { checkInDue } from "../../app/check-in-actions";
import { captureSurveyShown } from "../../lib/analytics/posthog";
import { FEEDBACK_PARAM } from "../../lib/feedback/ask-link";
import { useAsked } from "../../lib/url/asked";
import { CheckInForm } from "./check-in-form";

// Mounted on Home for a signed-in reader whose FEEDBACK_ENABLED is on (flyer trial PR 6). Home is cached whole, so the due
// test cannot ride its payload: about a second and a half after hydration this asks `checkInDue`, which counts today's
// visit once per UTC day and answers whether the check-in is due. Draws nothing until it is. A failed ask is silence.
//
// `?feedback=1` (Earn free credits' feedback row) opens the same form at once, whatever the due test says: closing it then
// ends or snoozes nothing, and its answer is kept even after the check-in has ended.

/** After the page settles: the sheet never opens over the first paint. */
export const CHECK_IN_DELAY_MS = 1500;

/**
 * `quiet`: a note is open over Home, so the visit is counted and the form waits for the next one. `askedOnly`: a first-run
 * Home, which never asks by itself; only the reward row's link opens the form there.
 */
export function CheckInPrompt({ quiet = false, askedOnly = false }: { quiet?: boolean; askedOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const asks = useAsked(FEEDBACK_PARAM, "1");
  const [answeredAsks, setAnsweredAsks] = useState(0);

  useEffect(() => {
    if (askedOnly) return;
    let live = true;
    const timer = setTimeout(() => {
      checkInDue()
        .then((due) => {
          if (live && due && !quiet) setOpen(true);
        })
        .catch((e) => captureClientError("feedback.check-in-due", e));
    }, CHECK_IN_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [quiet, askedOnly]);

  useEffect(() => {
    if (open) captureSurveyShown();
  }, [open]);

  if (asks !== answeredAsks) return <CheckInForm key={asks} asked onClose={() => { setAnsweredAsks(asks); setOpen(false); }} />;
  return open ? <CheckInForm onClose={() => setOpen(false)} /> : null;
}
