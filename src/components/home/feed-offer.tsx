"use client";
// The news offer's control, shared by What's new's offer line (announcements call 3) and the first-run Choose your
// news row: Pick ▾ opens the shipped boxes (handoff call 7) in place. One control, two hosts; each host places it.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveFeedKinds } from "../../app/settings/feed-actions";
import { feedCopy } from "../../lib/copy/feed";
import type { FeedKind } from "../../lib/feed/kinds";
import { captureClientError } from "../../lib/sentry/capture-client";
import { Checkbox } from "../ui/checkbox";
import { PrimaryButton } from "../ui/button";
import { waiting } from "../ui/pending-mark";

const c = feedCopy.home;

/** Pick ▾: opens the boxes. `className` places it in its host. */
export function PickButton({ onPress, className }: { onPress: () => void; className: string }) {
  return (
    <button
      type="button"
      aria-expanded={false}
      onClick={onPress}
      className={`${className} flex min-h-[32px] cursor-pointer items-center gap-[5px] whitespace-nowrap border-0 bg-transparent px-[6px] py-0 font-sans text-[13px] font-medium text-[color:var(--accent-text)]`}
    >
      {c.offer.pick}
      <span aria-hidden>▾</span>
    </button>
  );
}

/**
 * The shipped boxes (handoff call 7), drawn by the opened offer: the kinds offered, every box empty, Show these, and the
 * foot. Saving writes through Settings' own action and redraws the page, after which the
 * reader has chosen.
 */
export function KindBoxes({ offer }: { offer: FeedKind[] }) {
  const router = useRouter();
  const [on, setOn] = useState<FeedKind[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save() {
    if (on.length === 0 || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const r = await saveFeedKinds(on, offer);
      // Saved, or the feed went off for this reader meanwhile: either way the page's next render decides. A refusal
      // (a kind went unavailable under the page) redraws too, so the boxes it offers are the current ones.
      if (r.ok || r.reason === "off") router.refresh();
      else {
        setFailed(true);
        router.refresh();
      }
    } catch (e) {
      captureClientError("home.offer-save", e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ul className="m-0 list-none p-0 md:grid md:grid-cols-2 md:gap-x-[24px]">
        {offer.map((kind) => {
          const k = feedCopy.news.kinds[kind];
          return (
            <li key={kind} className="[&+li]:[border-top:1px_solid_var(--border)] md:[&:nth-child(2)]:[border-top:0]">
              <label className="flex min-h-[44px] cursor-pointer items-start gap-[12px] py-[8px]">
                <Checkbox
                  checked={on.includes(kind)}
                  busy={busy}
                  onChange={(v) => {
                    if (busy) return;
                    setOn((prev) => (v ? [...prev.filter((x) => x !== kind), kind] : prev.filter((x) => x !== kind)));
                  }}
                  className="mt-[1px]"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                  <b className="font-sans text-[14px] font-medium text-[color:var(--fg)]">{k.name}</b>
                  <span className="text-[12.5px] leading-[1.45] text-[color:var(--fg-muted)]">{k.line}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-[8px] flex gap-[8px]">
        <PrimaryButton
          onClick={save}
          disabled={on.length === 0}
          {...waiting(busy)}
          className="h-[44px] flex-1 whitespace-nowrap rounded-[10px] px-[16px] text-[14px] font-medium md:h-[32px] md:flex-none md:rounded-[8px] md:px-[14px] md:text-[12.5px]"
        >
          {c.offer.save}
        </PrimaryButton>
      </div>
      {failed && (
        <p role="alert" className="m-0 mt-[6px] text-[12.5px] text-[color:var(--warning)]">
          {feedCopy.news.failed}
        </p>
      )}
    </>
  );
}
