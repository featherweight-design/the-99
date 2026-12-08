"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import { useState } from "react";

import { sendEmailPreviews } from "../../app/admin/invites/email-preview-actions";
import { emailPreviewAdminCopy as copy } from "../../lib/copy/admin";
import { CopyLines } from "../copy-lines";
import { lineFor } from "../../lib/admin/email-preview-line";
import { SteadyLabel } from "../ui/steady-label";
import { waiting } from "../ui/pending-mark";

// The "send every email template to me" card on /admin/invites. Eng-drawn admin tooling, styled as the launch email card
// beside it. One press sends three emails to the admin's own address; the server decides the cooldown and the caps.
const CARD = "overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]";
const MONO_FAINT = "font-mono text-[11px] text-[color:var(--fg-faint)]";
const TEXT_BUTTON =
  "inline-flex min-h-[44px] cursor-pointer items-center whitespace-nowrap border-0 bg-transparent px-[6px] text-[13px] font-medium text-[color:var(--accent-text)] aria-disabled:cursor-default";
const LINE = "m-0 px-[14px] pb-[12px] text-[12.5px] leading-[1.5] md:px-[16px]";

export function EmailPreviewCard() {
  const [pending, setPending] = useState(false);
  const [line, setLine] = useState<{ lines: string[]; danger: boolean } | null>(null);

  async function send() {
    if (pending) return;
    setPending(true);
    try {
      setLine(lineFor(await sendEmailPreviews()));
    } catch (e) {
      captureClientError("admin.email-preview", e);
      setLine({ lines: [copy.refused.failed], danger: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={CARD} data-testid="email-preview-card">
      <div className="grid min-h-[56px] grid-cols-[minmax(0,1fr)] items-center gap-[4px] px-[14px] pb-[4px] pt-[12px] md:grid-cols-[minmax(0,1fr)_auto] md:gap-[14px] md:py-[10px] md:pl-[16px] md:pr-[10px]">
        <span className="flex flex-col gap-[4px] md:gap-[3px]">
          <b className="text-[14px] font-semibold text-[color:var(--fg)]">{copy.title}</b>
          <span className={MONO_FAINT}>{copy.meta}</span>
        </span>
        <span className="-ml-[6px] flex justify-start md:m-0 md:justify-end">
          <button type="button" data-testid="email-preview-send" {...waiting(pending)} onClick={send} className={TEXT_BUTTON}>
            <SteadyLabel hold={[copy.sending, copy.send]}>{pending ? copy.sending : copy.send}</SteadyLabel>
          </button>
        </span>
      </div>
      {line && (
        <p role={line.danger ? "alert" : "status"} data-testid="email-preview-line" className={`${LINE} ${line.danger ? "text-[color:var(--danger)]" : "text-[color:var(--fg-muted)]"}`}>
          <CopyLines lines={line.lines} />
        </p>
      )}
    </div>
  );
}
