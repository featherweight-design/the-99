"use client";

import { useState } from "react";
import { reportCopy as copy } from "../../lib/copy/report";
import type { ReportSource } from "../../lib/feedback/report-rule";
import { ModalChrome } from "../decks/receipt-modal";
import { SocialToast } from "../social/social-toast";
import { DiscardReport, ReportBody, useReportDraft } from "./report-body";

// The Report a problem form inside the app (flyer trial PR 5; handoff Report-Phone R3 to R6, Report-Desktop D3 and D4):
// `ModalChrome` at 520 on desktop, its sheet on the phone, around the one form body (`report-body.tsx`, which `/report`
// draws too). The dialog cannot close mid-send.

export function ReportForm({
  source,
  digest,
  eventId,
  onClose,
}: {
  source: ReportSource;
  /** The boundary's digest, when a server error carried one. */
  digest?: string | null;
  /** The Sentry event id of a browser-side throw. */
  eventId?: string | null;
  onClose: () => void;
}) {
  const draft = useReportDraft({ source, digest, eventId });

  const [discarding, setDiscarding] = useState(false);

  // Escape, the scrim, a swipe, Cancel and the ✕ all come here. Sending holds the dialog open; something typed and not
  // sent asks first.
  const close = () => {
    if (draft.phase === "sending") return;
    if (draft.dirty) setDiscarding(true);
    else onClose();
  };

  return (
    <>
      <ModalChrome
        title={copy.title}
        closeLabel={copy.close}
        onClose={close}
        mayStay={draft.dirty}
        width={520}
        fit
        tallest
        titleClassName="!font-sans !font-semibold text-[15px] leading-tight md:text-[16px] md:leading-[17px]"
      >
        <ReportBody draft={draft} layout="modal" onClose={onClose} onCancel={close} />
      </ModalChrome>
      {discarding ? <DiscardReport onDiscard={onClose} onKeep={() => setDiscarding(false)} /> : null}
      <SocialToast toast={draft.toast} onDone={draft.clearToast} />
    </>
  );
}
