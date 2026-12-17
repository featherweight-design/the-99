"use client";

import { useEffect, useRef } from "react";
import { recordRulesVisit } from "../../../app/about/actions";
import { acknowledgeAbout } from "../../home/arrivals-seen";

/**
 * Answers Home's rules line once the rules page is open in a browser (rules history H1), as `RecordPageVisit` does for
 * About's pages: an effect, so a prefetch or a server render writes nothing. The key it wrote is acknowledged in this
 * document when the write lands, so Back to Home drops the line. A failed write acknowledges nothing: the line shows
 * again on a later load, the cheaper failure. Renders nothing.
 */
export function RecordRulesVisit({ owed }: { owed: boolean }) {
  const sent = useRef(false);
  useEffect(() => {
    if (!owed || sent.current) return;
    sent.current = true;
    recordRulesVisit().then(acknowledgeAbout, () => {
      sent.current = false;
    });
  }, [owed]);
  return null;
}
