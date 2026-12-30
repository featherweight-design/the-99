"use client";

// The landing's launch panel in its two states. Invite-only (public landing PR 4a, `Launch-List.dc.html`): one email field and
// `Tell me at launch`, whose states are entry, sending, sent, not an email, and throttled. A visitor who left their address in
// the hero sees the same `sent` card in the close, so the list's answer is shared between the two panels (`LaunchListProvider`)
// while each keeps its own field.
//
// Open sign-up (`open`): every panel is the sign-up panel instead: the same frame, one press to `/sign-up`. The public pages' block draws the same press and line (`SignUpPress`, `offerLine`).
//
// The save is a server action the ROUTE hands in as a prop (the root page's `app/landing-entry.tsx`, `/sign-up`, and the public
// card, commander and deck pages, whose signed-out block draws `LaunchForm`): this directory is walked as public
// surface (`check:public-reads`), which forbids importing an action. `Already on the list` answers exactly as `sent` does
// (the action returns the same `ok`), so the page never says whether an address is listed. A refusal of the field is the
// shipped line; a transport failure keeps the field as typed.

import { captureClientError } from "../../lib/sentry/capture-client";
import { createContext, useContext, useId, useState, type FormEvent, type ReactNode } from "react";
import { landingCopy } from "../../lib/copy/landing";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { SIGN_IN_PATH } from "../public/links";
import { SignUpLink } from "../sign-up/sign-up-link";
import { AFFIX_FOCUS, AFFIX_INPUT } from "../ui/text-field";
import { isEmailShape } from "../../lib/email-shape";
import { BUSY_HOST, BusyEdge, waiting } from "../ui/pending-mark";
import { PRIMARY } from "../ui/button";
import { MutationError } from "../ui/mutation-error";
import { SteadyLabel } from "../ui/steady-label";

const c = landingCopy.launch;
const o = openSignUpCopy.panel;

/** What the action answers: saved (or already listed), or the field's refusal, or too many tries. */
export type LaunchAction = (email: string) => Promise<{ ok: true } | { ok: false; reason: "invalid" | "throttled" }>;

/** What the open sign-up says on a public page: the welcome credits a new account gets, or null while they are off. */
export type OpenOffer = {
  welcome: number | null;
  /** In place of `/sign-up`: the page of the code a visitor came from, or the admin preview's own steps. */
  to?: string;
};

type Shared = { action: LaunchAction; open: OpenOffer | null; listed: string | null; setListed: (email: string) => void };
const Launch = createContext<Shared | null>(null);

/** `open` (anyone can make an account) turns every panel under it into the sign-up panel. */
export function LaunchListProvider({ action, open = null, children }: { action: LaunchAction; open?: OpenOffer | null; children: ReactNode }) {
  const [listed, setListed] = useState<string | null>(null);
  return <Launch.Provider value={{ action, open, listed, setListed }}>{children}</Launch.Provider>;
}

/** One line per refusal, keyed by reason: a reason the action gains is a type error here until it has its words. */
const REFUSAL: Record<Extract<Awaited<ReturnType<LaunchAction>>, { ok: false }>["reason"], string> = {
  invalid: c.notAnEmail,
  throttled: c.throttled,
};

const CHECK = (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
  </svg>
);

/** The address left on this page, or null. Shared, so every form on the page answers together. */
export function useListed(): string | null {
  const shared = useContext(Launch);
  if (!shared) throw new Error("useListed needs a LaunchListProvider");
  return shared.listed;
}

/** Whether anyone can make an account, as the page around the panel was told. */
export function useOpenSignUp(): boolean {
  return !!useContext(Launch)?.open;
}

/** The list's answer: the check, `You’re on the list` and the address. The caller owns the frame and its `role="status"`. */
export function LaunchSent({ email }: { email: string }) {
  return (
    <>
      <span className="flex h-[28px] w-[28px] flex-none items-center justify-center rounded-full border-[1.5px] border-solid border-[color:var(--success)] text-[color:var(--success)]">{CHECK}</span>
      <div className="min-w-0">
        <b className="block text-[15px] font-semibold text-[color:var(--fg)]">{c.sentTitle}</b>
        <p className="m-0 mt-[3px] text-[13.5px] leading-[1.55] text-[color:var(--fg-body)] [overflow-wrap:anywhere]">
          {c.sentBody(email).map((p, i) =>
            typeof p === "string" ? p : <b key={i} className="ph-no-capture font-medium text-[color:var(--fg)]">{p.em}</b>,
          )}
        </p>
      </div>
    </>
  );
}

/**
 * The field and `Tell me at launch`, side by side from `md`. `stacked` puts the press back under the field from `lg`, where the
 * public pages' block sits in a 384px column. `column` keeps the phone's order at every width: on `/sign-up` the
 * panel shares the screen with the card fan, and the field beside the press has no room for an address.
 */
export function LaunchForm({ stacked = false, column = false }: { stacked?: boolean; column?: boolean }) {
  const shared = useContext(Launch);
  const id = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  if (!shared) throw new Error("LaunchForm needs a LaunchListProvider");
  const { action, setListed } = shared;

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (busy) return;
    // Checked before sending: the page says so itself, in the shipped words.
    if (!isEmailShape(email)) {
      setLine(c.notAnEmail);
      return;
    }
    setLine(null);
    setBusy(true);
    try {
      const r = await action(email);
      if (r.ok) setListed(email.trim().toLowerCase());
      else setLine(REFUSAL[r.reason]);
    } catch (e) {
      captureClientError("landing.launch", e);
      setLine(c.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={`flex flex-col gap-[10px] ${stacked ? "md:max-lg:flex-row md:max-lg:items-start" : column ? "" : "md:flex-row md:items-start"}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
        <label htmlFor={`${id}-email`} className={`font-mono text-[10.5px] uppercase tracking-[0.06em] text-[color:var(--fg-faint)] ${stacked ? "md:max-lg:sr-only" : column ? "" : "md:sr-only"}`}>
          {c.emailLabel}
        </label>
        {/* The frame takes the border and the focus (`AFFIX_FOCUS`); the input inside wears only `AFFIX_INPUT`. */}
        <div
          className={`box-border flex h-[48px] w-full items-center rounded-[8px] bg-[color:var(--surface-inset)] px-[14px] ${AFFIX_FOCUS} ${
            line === c.notAnEmail ? "[border:1px_solid_var(--warning)]" : "[border:1px_solid_var(--border-strong)]"
          }`}
        >
          {/* No `name`: a press before the page is interactive submits natively, and a named field would put the address in the URL. */}
          <input
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            placeholder={c.emailPlaceholder}
            aria-invalid={line === c.notAnEmail ? true : undefined}
            aria-describedby={line ? `${id}-msg` : undefined}
            onChange={(e) => {
              setEmail(e.target.value);
              if (line) setLine(null);
            }}
            className={`ph-no-capture min-w-0 flex-1 ${AFFIX_INPUT} font-sans text-[16px] text-[color:var(--fg)] placeholder:text-[color:var(--fg-placeholder)]`}
          />
        </div>
        {/* The shared refusal line (error-placement R1, R3): `--warning` ink under the field. The column's gap is the space, so the line's own top margin is taken back. */}
        {line && (
          <div id={`${id}-msg`} className="-mt-[6px]">
            <MutationError message={line} />
          </div>
        )}
      </div>
      {/* The app's bone primary (`PRIMARY`), never an accent fill. Waiting swaps to its waiting word at a held width and keeps the full look (pending K1/K2): `aria-busy` + `aria-disabled` and the busy edge. */}
      <button
        type="submit"
        {...waiting(busy)}
        className={`${PRIMARY} ${BUSY_HOST} box-border inline-flex h-[48px] w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] border-0 px-[22px] font-sans text-[15px] font-semibold aria-disabled:cursor-default ${stacked ? "md:max-lg:w-auto" : column ? "" : "md:w-auto"}`}
      >
        <SteadyLabel hold={[c.press, c.sending]}>{busy ? c.sending : c.press}</SteadyLabel>
        <BusyEdge busy={busy} />
      </button>
    </form>
  );
}

const FRAME = "mt-[24px] rounded-[16px] border border-solid border-[color:color-mix(in_oklab,var(--accent)_55%,var(--border-strong))] bg-[color:var(--surface-raised)] p-[18px] shadow-[0_14px_36px_rgba(0,0,0,.35)] md:px-[24px] md:py-[22px]";

/** What a new account gets, as the panel and the public pages' box both say it. */
export const offerLine = ({ welcome }: OpenOffer) => (welcome === null ? o.body : `${o.body} ${o.welcome(welcome)}`);

/** The one press to the open sign-up, the launch form's own size and fill. */
export function SignUpPress({ to }: { to?: string }) {
  return <SignUpLink to={to} className={`${PRIMARY} box-border flex h-[48px] w-full items-center justify-center rounded-[8px] font-sans text-[15px] font-semibold no-underline`}>{o.press}</SignUpLink>;
}

/** The panel once anyone can make an account: the same frame, one press. */
function OpenPanel({ offer }: { offer: OpenOffer }) {
  return (
    <section aria-label={o.title} data-testid="open-panel" className={`${FRAME} text-left`}>
      <h2 className="m-0 flex items-center gap-[10px] font-sans text-[16px] font-semibold text-[color:var(--fg)]">
        <i aria-hidden="true" className="block h-[8px] w-[8px] flex-none rotate-45 bg-[color:var(--accent)]" />
        {o.title}
      </h2>
      <p className="m-0 mt-[6px] text-pretty text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{offerLine(offer)}</p>
      <div className="mt-[14px]">
        <SignUpPress to={offer.to} />
      </div>
      <p className="m-0 mt-[10px] font-mono text-[11.5px] leading-[1.55] text-[color:var(--fg-faint)]">
        {o.fine} {o.have} <a href={SIGN_IN_PATH} className="text-[color:var(--accent-text)] no-underline hover:text-[color:var(--accent-hover)]">{openSignUpCopy.signIn}</a>
      </p>
    </section>
  );
}

/**
 * `invitationLine` draws the fine print about an invitation, shown by default. `/sign-up` turns it off: that page says the
 * same thing in its own line just above the panel. `column` is `LaunchForm`'s, for the same page.
 */
export function LaunchPanel({ invitationLine = true, column = false }: { invitationLine?: boolean; column?: boolean } = {}) {
  const listed = useListed();
  const open = useContext(Launch)?.open;
  if (open) return <OpenPanel offer={open} />;

  if (listed) {
    return (
      <div role="status" aria-label={c.regionLabel} data-testid="launch-sent" className={`${FRAME} flex items-start gap-[12px]`}>
        <LaunchSent email={listed} />
      </div>
    );
  }

  return (
    <section aria-label={c.regionLabel} data-testid="launch-panel" className={`${FRAME} box-border w-full text-left ${column ? "md:max-lg:px-[18px]" : ""}`}>
      <h2 className="m-0 flex items-center gap-[10px] font-sans text-[16px] font-semibold text-[color:var(--fg)]">
        <i aria-hidden="true" className="block h-[8px] w-[8px] flex-none rotate-45 bg-[color:var(--accent)]" />
        {c.title}
      </h2>
      <p className="m-0 mt-[6px] text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{c.body}</p>
      <div className="mt-[14px]">
        <LaunchForm column={column} />
      </div>
      {invitationLine ? (
        <p className="m-0 mt-[10px] whitespace-pre-line font-mono text-[11.5px] leading-[1.55] text-[color:var(--fg-faint)]">{c.fine}</p>
      ) : null}
    </section>
  );
}
