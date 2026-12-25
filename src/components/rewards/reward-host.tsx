"use client";
// The message when a reward credit lands (reward credits), once for the whole app: mounted by the shell while the reader's
// switch is on. A credit is written after the press that earned it has answered, so no page can say it: this asks
// (`landedRewardsAction`, which grants what is owed and claims what has not been told) once the page settles, a moment
// after a press that can earn one (`mayHaveEarned`), and on a navigation when it has not asked for a while, which is how a
// friend's half of a trade or a third smart tool is found.
//
// It never stacks on another toast or draws over a sheet or dialog: it waits for the page to be clear before it asks, so
// a credit is claimed only when it can be shown.

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { landedRewardsAction } from "../../app/reward-actions";
import { dialogIsUp } from "../../lib/card-search/shortcut";
import type { Landed } from "../../lib/rewards/rule";
import { EARNED_EVENT } from "../../lib/rewards/signal";
import { captureClientError } from "../../lib/sentry/capture-client";
import { sessionTokenRenewed } from "../../lib/session-token";
import { COLLECTION_SAVED_EVENT } from "../collection/edit-toast-frame";
import { RewardToast } from "./reward-toast";

/** After the page settles, and after a press that can earn, so its own receipt goes first. */
export const REWARD_ASK_MS = 2000;
/** How often the page is looked at while something stands over it. */
const CLEAR_TICK_MS = 500;
/** A navigation asks again only this long after the last ask. */
const NAV_ASK_MS = 3 * 60 * 1000;

/** Nothing stands over the page: no dialog, sheet or menu, and no other toast. */
function pageIsClear(): boolean {
  return document.visibilityState === "visible" && !document.querySelector('[data-toast]:not([data-toast="inline"])') && !dialogIsUp(document, null);
}

export function RewardHost() {
  const router = useRouter();
  const pathname = usePathname();
  const [landed, setLanded] = useState<Landed | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAsk = useRef(0);
  const where = useRef(pathname);
  const refresh = useRef(router.refresh);
  useEffect(() => {
    where.current = pathname;
    refresh.current = router.refresh;
  });

  const ask = useCallback((after: number) => {
    if (timer.current) clearTimeout(timer.current);
    const tick = () => {
      if (!pageIsClear()) {
        timer.current = setTimeout(tick, CLEAR_TICK_MS);
        return;
      }
      timer.current = null;
      lastAsk.current = Date.now();
      sessionTokenRenewed().then(() => landedRewardsAction()).then(
        (got) => {
          if (got.keys.length === 0) {
            if (got.bonus) refresh.current();
            return;
          }
          setLanded(got);
          // The two pages that list what is earned were drawn before it was.
          if (got.bonus || where.current === "/" || where.current === "/credits") refresh.current();
        },
        (e) => captureClientError("rewards.landed", e),
      );
    };
    timer.current = setTimeout(tick, after);
  }, []);

  useEffect(() => {
    ask(REWARD_ASK_MS);
    const soon = () => ask(REWARD_ASK_MS);
    window.addEventListener(EARNED_EVENT, soon);
    // A save that may hold a scanned card.
    window.addEventListener(COLLECTION_SAVED_EVENT, soon);
    return () => {
      window.removeEventListener(EARNED_EVENT, soon);
      window.removeEventListener(COLLECTION_SAVED_EVENT, soon);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [ask]);

  useEffect(() => {
    if (timer.current === null && lastAsk.current > 0 && Date.now() - lastAsk.current > NAV_ASK_MS) ask(REWARD_ASK_MS);
  }, [pathname, ask]);

  // Keyed by what landed, so a second message in one visit gets its own clock.
  return landed ? <RewardToast key={landed.keys.join()} keys={landed.keys} credits={landed.credits} earned={landed.earned} onDone={() => setLanded(null)} /> : null;
}
