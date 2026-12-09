"use client";
// A friend's Spares tab with nothing to list (Social R3 addendum, E2 to E4): face down with Ask {name} to share, face
// down once asked (the press held until the ask is `SPARE_SHARE_ASK_DAYS` old), or shared with none spare. The fan of
// three backs and the friend's face is decorative. The ask is decided on the server: a press it holds draws the held
// state with the server's date, and one it finds already shared redraws the page.

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { askFriendToShareSparesAction } from "../../app/friends/actions";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { PersonText, type PersonParts, type ThirdPartyName } from "../../lib/person-name";
import { captureClientError } from "../../lib/sentry/capture-client";
import { SPARE_SHARE_ASK_DAYS } from "../../lib/social/client-rules";
import type { ProfileCommander } from "../../lib/social/commander";
import { monthDay } from "../../lib/social/when";
import { ACTION_SIZE, GhostButton, PrimaryButton } from "../ui/button";
import { useHydrated } from "../ui/hydrated-art";
import { waiting } from "../ui/pending-mark";
import { Face } from "./face";
import { SocialToast, type SocialToastState } from "./social-toast";

const e = friendShareCopy.empty;
const DAY_MS = 86_400_000;

type Fan = "down" | "asked" | "open";

function CardBack({ open, className }: { open: boolean; className: string }) {
  if (open) return <span className={`absolute box-border h-[75px] w-[54px] rounded-[5px] [border:1.5px_dashed_var(--border-dashed)] ${className}`} />;
  return (
    <span className={`absolute box-border flex h-[75px] w-[54px] items-center justify-center rounded-[5px] bg-[color:var(--surface-raised)] shadow-[0_3px_10px_rgba(0,0,0,.45)] [border:1px_solid_var(--border-strong)] ${className}`}>
      <span className="absolute inset-[5px] rounded-[3px] [border:1px_solid_var(--accent-dim)]" />
      <span className="box-border h-[12px] w-[12px] rotate-45 [border:1.5px_solid_var(--accent-dim)]" />
    </span>
  );
}

function FanArt({ fan, name, commander }: { fan: Fan; name: ThirdPartyName; commander: ProfileCommander | null }) {
  const open = fan === "open";
  return (
    <div aria-hidden data-testid="friend-share-fan" data-fan={fan} className="relative h-[104px] w-[150px] flex-none">
      <CardBack open={open} className="left-[22px] top-[16px] rotate-[-12deg]" />
      <CardBack open={open} className="left-[48px] top-[8px]" />
      <CardBack open={open} className="left-[74px] top-[16px] rotate-[12deg]" />
      <span className="absolute left-[96px] top-[62px] rounded-[12px] bg-[color:var(--bg)] p-[2px]">
        <span className="relative block">
          <Face name={name} commander={commander} size={40} />
          {fan === "asked" ? (
            <span className="absolute right-[-3px] top-[-3px] flex h-[12px] w-[12px] items-center justify-center rounded-full bg-[color:var(--bg)]">
              <span className="h-[6px] w-[6px] rotate-45 bg-[color:var(--accent)]" />
            </span>
          ) : null}
        </span>
      </span>
    </div>
  );
}

function Box({ fan, name, commander, title, body, action }: {
  fan: Fan;
  name: ThirdPartyName;
  commander: ProfileCommander | null;
  title: PersonParts;
  body: PersonParts;
  action?: ReactNode;
}) {
  return (
    <div data-testid="friend-share-empty" data-state={fan} className="mt-[16px] flex flex-col items-center rounded-[12px] px-[20px] py-[22px] [border:1px_dashed_var(--border-dashed)] md:mt-[18px] md:flex-row md:gap-[30px] md:px-[32px] md:py-[30px]">
      <FanArt fan={fan} name={name} commander={commander} />
      <div className="mt-[14px] w-full min-w-0 md:mt-0 md:flex-1">
        <div className="flex min-w-0 flex-col items-center gap-[6px] text-center md:items-start md:text-left">
          <p className="m-0 font-display text-[18px] font-bold leading-[1.3] text-[color:var(--fg)] [overflow-wrap:anywhere] md:text-[19px]"><PersonText text={title} /></p>
          <p className="m-0 max-w-[600px] text-[14px] leading-[1.6] text-[color:var(--fg-muted)] [overflow-wrap:anywhere]"><PersonText text={body} /></p>
        </div>
        {action}
      </div>
    </div>
  );
}

function Actions({ children, foot }: { children: ReactNode; foot: ReactNode }) {
  return (
    <div className="mt-[14px] flex flex-col items-stretch gap-[8px] md:items-start">
      {children}
      <p className="m-0 text-center font-mono text-[11px] leading-[1.5] text-[color:var(--fg-faint)] md:text-left">{foot}</p>
    </div>
  );
}

/** Not shared (E2, E3): face down, with the ask or the held press. `myAskAt` is the reader's last ask, open or answered. */
export function FriendSharesDown({ publicId, name, commander, myAskAt, nowMs }: {
  publicId: string;
  name: ThirdPartyName;
  commander: ProfileCommander | null;
  myAskAt: Date | null;
  nowMs: number;
}) {
  const router = useRouter();
  // Dates in UTC until hydrated, as the server drew them, and the reader's own after.
  const timeZone = useHydrated() ? undefined : "UTC";
  const [askedAt, setAskedAt] = useState<Date | null>(myAskAt);
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState<SocialToastState | null>(null);
  const toastSeq = useRef(0);
  const againAt = askedAt ? askedAt.getTime() + SPARE_SHARE_ASK_DAYS * DAY_MS : 0;
  const held = askedAt !== null && againAt > nowMs;

  async function ask() {
    if (pending) return;
    setPending(true);
    try {
      const out = await askFriendToShareSparesAction(publicId);
      // Never before the server's clock, so a client clock running behind still draws the press held.
      if (out.ok) setAskedAt(new Date(Math.max(Date.now(), nowMs)));
      else if (out.reason === "held") setAskedAt(new Date(out.askedAt));
      // The friend shared meanwhile: the page redraws with their spares.
      else if (out.reason === "already") router.refresh();
      else setToast({ id: ++toastSeq.current, text: e.failed });
    } catch (err) {
      captureClientError("friend.ask-share", err);
      setToast({ id: ++toastSeq.current, text: e.failed });
    }
    setPending(false);
  }

  const title = e.downTitle(name);
  return (
    <>
      {held && askedAt ? (
        <Box fan="asked" name={name} commander={commander} title={title} body={e.askedBody(name, monthDay(askedAt, timeZone))}
          action={
            <Actions foot={e.askAgain(monthDay(new Date(againAt), timeZone))}>
              <GhostButton type="button" disabled data-testid="friend-share-asked-press" className="inline-flex min-h-[44px] items-center justify-center gap-[6px] rounded-[8px] px-[14px] text-[13px] font-medium !text-[color:var(--fg-faint)]">
                <span aria-hidden>✓</span>{e.asked}
              </GhostButton>
            </Actions>
          } />
      ) : (
        <Box fan="down" name={name} commander={commander} title={title} body={e.downBody(name)}
          action={
            <Actions foot={<PersonText text={e.askNote(name)} />}>
              <PrimaryButton type="button" onClick={ask} {...waiting(pending)} data-testid="friend-share-ask" className={`${ACTION_SIZE} font-semibold`}>
                <PersonText text={e.ask(name)} />
              </PrimaryButton>
            </Actions>
          } />
      )}
      <SocialToast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

/** Shared, nothing spare (E4): the dashed fan. */
export function FriendSharesOpen({ name, commander, title }: { name: ThirdPartyName; commander: ProfileCommander | null; title: PersonParts }) {
  return <Box fan="open" name={name} commander={commander} title={title} body={e.openBody(name)} />;
}
