"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { makeLink } from "../../app/admin/invites/source-link-actions";
import { adminCopy, sourceLinksCopy as copy } from "../../lib/copy/admin";
import { captureClientError } from "../../lib/sentry/capture-client";
import { NAME_MAX, parseLinkName, parseSlug, slugChars } from "../../lib/source-links/rule";
import { UNAVAILABLE_FILLED } from "../ui/button";
import { held, waiting } from "../ui/pending-mark";
import { SteadyLabel } from "../ui/steady-label";
import { AFFIX_FOCUS, AFFIX_INPUT } from "../ui/text-field";

// The New link form (open sign-up, board Links): opens in place under the section's head, as the flyer code's does. An
// ending in use is said under its field, what was typed kept; anything else is the form's own line.

const BOX = "rounded-[8px] border border-solid bg-[color:var(--surface-sunken)] text-[color:var(--fg)]";
/** A field on its own, as the flyer code's form draws it. */
const FIELD = `${BOX} h-[40px] w-full border-[color:var(--border-strong)] px-[12px] text-[16px] focus:border-[color:var(--accent)] focus:outline-none [@media(pointer:fine)]:text-[14px]`;
const LABEL = "text-[13px] font-semibold text-[color:var(--fg)] md:leading-[17px]";
const HELP = "text-[12px] leading-[1.5] text-[color:var(--fg-muted)]";
const ERROR = "text-[12.5px] leading-[1.5] text-[color:var(--warning)]";
const BUTTON = "flex h-[44px] flex-1 items-center justify-center whitespace-nowrap rounded-[10px] px-[16px] text-[14px] md:h-[32px] md:flex-none md:rounded-[8px] md:px-[14px] md:text-[12.5px]";

export function SourceLinkForm({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [failed, setFailed] = useState<"taken" | "failed" | null>(null);
  const [pending, start] = useTransition();
  const ready = parseLinkName(name) !== null && parseSlug(slug) !== null;
  const taken = failed === "taken";

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || pending) return;
    setFailed(null);
    start(async () => {
      try {
        const result = await makeLink(name, slug);
        if (result.ok) onClose();
        else setFailed(result.reason === "taken" ? "taken" : "failed");
      } catch (error) {
        captureClientError("admin.source-link-new", error);
        // A lost reply may follow a commit: refresh to reconcile, keep what was typed.
        setFailed("failed");
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={submit} data-testid="source-link-form" className="flex flex-col gap-[14px] rounded-[12px] border border-solid border-[color:var(--accent-shadow)] bg-[color:var(--surface)] p-[16px]">
      <div className="grid grid-cols-1 gap-[14px] md:grid-cols-2">
        <div className="flex flex-col gap-[6px]">
          <label htmlFor={`${id}-name`} className={LABEL}>{copy.nameLabel}</label>
          <input
            id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} readOnly={pending} maxLength={NAME_MAX} autoComplete="off" aria-describedby={`${id}-name-help`}
            className={FIELD}
          />
          <small id={`${id}-name-help`} className={HELP}>{copy.nameHelp}</small>
        </div>
        <div className="flex flex-col gap-[6px]">
          <label htmlFor={`${id}-slug`} className={LABEL}>{copy.slugLabel}</label>
          <div className={`${BOX} ${AFFIX_FOCUS} flex h-[40px] items-center px-[12px] font-mono text-[16px] [@media(pointer:fine)]:text-[12.5px] ${taken ? "border-[color:var(--warning)]" : "border-[color:var(--border-strong)]"}`}>
            <span aria-hidden className="flex-none text-[12.5px] text-[color:var(--fg-faint)]">{SHOWN}</span>
            <input
              id={`${id}-slug`} value={slug} onChange={(e) => { setSlug(slugChars(e.target.value)); setFailed(null); }} readOnly={pending}
              autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={taken || undefined} aria-describedby={`${id}-slug-help`}
              className={`h-full min-w-0 flex-1 p-0 text-[color:var(--fg)] ${AFFIX_INPUT}`}
            />
          </div>
          {taken
            ? <small id={`${id}-slug-help`} role="alert" className={ERROR}>{copy.taken}</small>
            : <small id={`${id}-slug-help`} className={HELP}>{copy.slugHelp}</small>}
        </div>
      </div>
      {failed === "failed" && <p role="alert" className={`m-0 ${ERROR}`}>{adminCopy.groups.errors.unknown}</p>}
      <div className="flex items-center gap-[10px] md:justify-end">
        <button type="button" onClick={() => { if (!pending) onClose(); }} {...held(pending)} className={`${BUTTON} border border-solid border-[color:var(--border-strong)] bg-transparent text-[color:var(--fg)]`}>
          {copy.cancel}
        </button>
        <button type="submit" disabled={!ready && !pending} {...waiting(pending)} className={`${BUTTON} border-0 bg-[color:var(--fg)] font-medium text-[color:var(--bg)] ${UNAVAILABLE_FILLED}`}>
          <SteadyLabel hold={[copy.making, copy.make]}>{pending ? copy.making : copy.make}</SteadyLabel>
        </button>
      </div>
    </form>
  );
}

/** The link as it is read out, and before the ending in the field. */
export const SHOWN = "the-99.dev/from/";
