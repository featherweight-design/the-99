"use client";
// Share my spares with one friend (Social R3 addendum, T1 to T3): the box under a friend's head, on every tab, mounted
// once by the page group's layout. The pod card's own checkbox and label; the line under it says who else can see
// them, or that the friend asked (T3). The press saves at once and redraws the page, so the strip's Spares figure and
// the friend's own Spares tab agree; a failure puts the box back and draws the pod card's toast.

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { shareSparesWithFriendAction } from "../../app/friends/actions";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { PersonText, personAttrs, type ThirdPartyName } from "../../lib/person-name";
import { captureClientError } from "../../lib/sentry/capture-client";
import type { FriendShareBox as BoxState } from "../../lib/social/spares";
import { SHARE_ROW_HASH } from "../../lib/social/client-rules";
import { daysSince } from "../../lib/social/when";
import { Checkbox } from "../ui/checkbox";
import { useHydrated } from "../ui/hydrated-art";
import { SocialToast, type SocialToastState } from "./social-toast";
import { useWashFromHash } from "../settings/wash-from-hash";

const b = friendShareCopy.box;

const WASH_IDS = [SHARE_ROW_HASH] as const;
// N4: the accent at 12% with an accent-dim ring. The bleed is always there (net zero), so the wash never moves the box.
const SHARE_WASH =
  "data-[washed]:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] data-[washed]:shadow-[inset_0_0_0_1px_var(--accent-dim)] motion-safe:transition-[background-color,box-shadow] motion-safe:duration-500";

export function FriendShareBox({ publicId, name, box, nowMs }: {
  publicId: string;
  name: ThirdPartyName;
  box: BoxState;
  nowMs: number;
}) {
  const router = useRouter();
  const [, startRefresh] = useTransition();
  // Days in UTC until hydrated, as the server drew them, and the reader's own after (the head's rule).
  const timeZone = useHydrated() ? undefined : "UTC";
  // The press's own value while it saves; a failure lets go of it, so the box reads the server's again.
  const [saving, setSaving] = useState<boolean | null>(null);
  const [toast, setToast] = useState<SocialToastState | null>(null);
  const toastSeq = useRef(0);
  const shared = saving ?? box.shared;
  useWashFromHash(WASH_IDS);

  async function press(on: boolean) {
    if (saving !== null) return;
    setSaving(on);
    let ok = false;
    try {
      ok = (await shareSparesWithFriendAction(publicId, on)).ok;
    } catch (e) {
      captureClientError("friend.share-spares", e);
    }
    if (ok) startRefresh(() => { router.refresh(); setSaving(null); });
    else {
      setSaving(null);
      setToast({ id: ++toastSeq.current, text: b.failed });
    }
  }

  const pods = box.pods;
  const line = shared
    ? pods.length > 0 ? b.podToo(name, pods) : b.on(name)
    : pods.length > 0 ? b.podCovers(name, pods) : null;
  const asked = !shared && box.theirAskAt ? b.asked(name, b.ago(daysSince(box.theirAskAt, new Date(nowMs), timeZone))) : null;
  const aria = personAttrs({ label: b.aria(name) });
  return (
    <div id={SHARE_ROW_HASH} data-testid="friend-share-box" data-share-row className={`-mx-[10px] mt-[10px] rounded-[10px] px-[10px] pb-[2px] md:max-w-[540px] ${SHARE_WASH}`}>
      <label className={`relative flex min-h-[44px] cursor-pointer items-center gap-[10px] font-sans text-[13px] leading-[1.35] text-[color:var(--fg-body)] ${aria.className ?? ""}`}>
        <Checkbox checked={shared} busy={saving !== null} ariaLabel={aria.label} onChange={press} />
        <span>{b.label}</span>
      </label>
      {/* The line's wrapper is always drawn, empty with no line, so the box keeps the board's height (T1). */}
      <div className="-mt-[8px]">
        {asked ? (
          <p data-testid="friend-share-asked" className="m-0 flex items-center gap-[7px] font-mono text-[11px] leading-[1.5] text-[color:var(--accent-text)]">
            <span aria-hidden className="inline-block h-[6px] w-[6px] flex-none rotate-45 bg-[color:var(--accent)]" />
            <PersonText text={asked} />
          </p>
        ) : line ? (
          <p data-testid="friend-share-line" className="m-0 font-mono text-[11px] leading-[1.5] text-[color:var(--fg-faint)]">
            <PersonText text={line} />
          </p>
        ) : null}
      </div>
      <SocialToast toast={toast} onDone={() => setToast(null)} />
    </div>
  );
}
