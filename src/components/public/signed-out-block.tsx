"use client";

import { landingCopy } from "../../lib/copy/landing";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { publicPagesCopy } from "../../lib/copy/public-pages";
import { LaunchForm, LaunchListProvider, LaunchSent, SignUpPress, offerLine, useListed, type LaunchAction, type OpenOffer } from "../landing/launch-panel";
import { Crowned99 } from "../marks";
import { ARROW_CLASS } from "../ui/chevron";
import { JOIN_ANCHOR, LANDING_PATH, SIGN_IN_PATH } from "./links";
import { GROUP_RING } from "./top-bar";

const c = publicPagesCopy.signedOut;

/**
 * The signed-out block (C1, README call 4): one in-flow block, the same on every public page, under the card from `lg` and
 * last before the footer below it, where the top bar's `Join` jumps to it. The mark, `This is The 99`, what it does,
 * then something a stranger can do: leave an address for launch (the landing's own form and action, handed down by the
 * route) or see how it works (`/`, which is the landing for a stranger and Home for a member). `Sign in` stays, quieter. It reads no session: a member who opens a public page is shown it
 * too, so the page stays the same for everyone. `launchAction` is null while there is no launch list
 * (`PUBLIC_LANDING_ENABLED` off): the block then says the way in is a friend, and has no field or tour link. While anyone can make an account (`open`), the form's place holds what a new account gets and
 * one press to sign-up, whatever the landing's switch says (J4).
 */
export function SignedOutBlock({ launchAction, open = null }: { launchAction: LaunchAction | null; open?: OpenOffer | null }) {
  return (
    <section
      id={JOIN_ANCHOR}
      aria-label={c.regionLabel}
      data-testid="public-signed-out"
      className="flex scroll-mt-[20px] flex-col rounded-[12px] border border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[16px] pt-[18px] pb-[14px] md:px-[22px] md:pt-[20px]"
    >
      <div className="flex items-start gap-[14px]">
        <span aria-hidden="true" className="flex h-[30px] w-[30px] flex-none items-center justify-center">
          <Crowned99 variant="rail-62" className="max-h-[30px] w-auto" />
        </span>
        <div className="flex min-w-0 flex-col gap-[6px]">
          <h2 className="m-0 font-display font-semibold text-[16px] leading-[1.25] text-[color:var(--fg)]">{c.title}</h2>
          <p className="m-0 text-[13.5px] leading-[1.6] text-[color:var(--fg-body)]">{launchAction || open ? c.body : `${c.body} ${c.inviteOnly}`}</p>
        </div>
      </div>
      {open ? (
        <div className="mt-[14px] flex flex-col gap-[14px]">
          <p className="m-0 text-[13.5px] leading-[1.6] text-[color:var(--fg-body)]">{offerLine(open)}</p>
          <SignUpPress />
        </div>
      ) : launchAction ? (
        <LaunchListProvider action={launchAction}>
          <Launch />
        </LaunchListProvider>
      ) : null}
      <div className="mt-[16px] flex items-center justify-between gap-[14px] border-t border-solid border-t-[color:var(--border)] pt-[4px]">
        {launchAction ? <FootLink href={LANDING_PATH} label={c.tour} arrow /> : null}
        <FootLink href={SIGN_IN_PATH} label={c.signIn} />
      </div>
      <p className="m-0 whitespace-pre-line font-mono text-[11px] leading-[1.5] text-[color:var(--fg-faint)]">{open ? openSignUpCopy.panel.fine : c.fine}</p>
    </section>
  );
}

/** The form, or once an address is left, the list's answer in its place. */
function Launch() {
  const listed = useListed();
  if (listed) {
    return (
      <div role="status" aria-label={landingCopy.launch.regionLabel} data-testid="launch-sent" className="mt-[16px] flex items-start gap-[12px]">
        <LaunchSent email={listed} />
      </div>
    );
  }
  return (
    <div className="mt-[14px] flex flex-col gap-[14px]">
      <p className="m-0 text-[13.5px] leading-[1.6] text-[color:var(--fg-body)]">{c.untilLaunch}</p>
      <LaunchForm stacked />
    </div>
  );
}

/** A quiet way out: a 44px target, the keyboard ring round the words. A plain `<a>`, as every exit from a public page is. */
function FootLink({ href, label, arrow = false }: { href: string; label: string; arrow?: boolean }) {
  return (
    <a href={href} className="group inline-flex min-h-[44px] items-center text-[14px] font-semibold text-[color:var(--accent-text)] no-underline outline-none">
      <span className={`inline-flex items-center gap-[8px] rounded-[2px] ${GROUP_RING}`}>
        {label}
        {arrow ? <span aria-hidden className={ARROW_CLASS}>→</span> : null}
      </span>
    </a>
  );
}
