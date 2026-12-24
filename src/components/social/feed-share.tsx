"use client";
// A spares ask answered from its Home row (Social R3 addendum, N1 to N2): Share my spares saves the direct share, and the
// row becomes its receipt in place. A failure (a refusal, the network) keeps the row as it was, with the box's toast.

import { useState } from "react";
import { shareSparesWithFriendAction } from "../../app/friends/actions";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { captureClientError } from "../../lib/sentry/capture-client";
import { useAnsweredRow, useRowToast } from "../feed/answered-rows";

/** `key` is the item's: its receipt holds for the visit, in every row that draws it (`answered-rows.tsx`). */
export function useShareFromFeed(key: string) {
  const [busy, setBusy] = useState(false);
  const [answered, setAnswered] = useAnsweredRow<"shared">(key);
  const shared = answered === "shared";
  const toast = useRowToast(friendShareCopy.box.failed);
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
    if (ok) setAnswered("shared");
    else toast.fail();
  }
  return { busy, shared, share, toast: toast.node };
}
