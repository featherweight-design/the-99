"use client";
// A spares ask answered from its Home row (Social R3 addendum, N1 to N2): Share my spares saves the direct share, and the
// row becomes its receipt in place. A failure (a refusal, the network) keeps the row as it was, with the box's toast.

import { useRef, useState } from "react";
import { shareSparesWithFriendAction } from "../../app/friends/actions";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { captureClientError } from "../../lib/sentry/capture-client";
import { SocialToast, type SocialToastState } from "./social-toast";

export function useShareFromFeed() {
  const [busy, setBusy] = useState(false);
  const [shared, setShared] = useState(false);
  const [toast, setToast] = useState<SocialToastState | null>(null);
  const seq = useRef(0);
  async function share(publicId: string) {
    if (busy || shared) return;
    setBusy(true);
    let ok = false;
    try {
      ok = (await shareSparesWithFriendAction(publicId, true)).ok;
    } catch (e) {
      captureClientError("feed.share-spares", e);
    }
    setBusy(false);
    if (ok) setShared(true);
    else setToast({ id: ++seq.current, text: friendShareCopy.box.failed });
  }
  return { busy, shared, share, toast: <SocialToast toast={toast} onDone={() => setToast(null)} /> };
}
