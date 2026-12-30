"use client";

// The first-run tour (discovery R3·1b; handoff R3 `STATES-tour-and-need.md`, `design-tables/discovery-r3.md`, boards
// `r3/Tour-*.dc.html` and `TourCard.dc.html`). Six stops (seven with Credits or Install, eight with both) over the first-run Home: a scrim with one cutout on the lit
// control, R1's halo ring around it, and `TourCard`, a modal dialog outside the app, which is `inert` while it runs. The
// card, scrim and run are the tours' shared ones (`../tour/tour-card`); this file is Home's definition of its stops and
// what its cards add (precons, pictures, Credits, the theme picker, Install's pass-throughs, the note).
//
// It opens once the page has settled, plus `ARRIVE_MS` (an asked-for tour, `?tour=1`, skips that hush), with nothing open over Home; a sheet open at load holds it
// until it closes. Opening takes the visit (no moment arrives the same visit) and spends the tour on the server, so a
// reload, a closed tab or Back never shows it again (R3 gap 4). ✕, Esc, Finish and `Read the note ›` end it.
//

import { captureClientError } from "../../lib/sentry/capture-client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { spendTourAction } from "../../app/tour-actions";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { creatorNoteCopy, tourCopy } from "../../lib/copy/discovery";
import { pwaInstallCopy } from "../../lib/copy/pwa-install";
import { PICTURE_FOCUS, phoneDock, stepsFor, tourPictureSrc, type Box, type Step, type TourCredits, type TourMode } from "../../lib/discovery/tour-steps";
import { overPageCount, subscribeOverPage } from "../../lib/moments/hold";
import { takeVisit, withVisitLock } from "../../lib/moments/visit";
import { DEFAULT_THEME } from "../../lib/theme/themes";
import { useTourPreload } from "../../lib/tour/preload";
import { noteAppScroll } from "../../lib/ui/reveal";
import { NoteDialog } from "../about/reference/creator-note";
import { ARRIVE_MS } from "../moments/moments-provider";
import { holdInstallRowForTour, installAsk, markInstallStopSeen } from "../pwa/install-ask";
import { ThemePicker } from "../shell/theme-picker";
import { themeInForce } from "../../lib/theme/in-force";
import { TourCard, sameBox, useTourRun } from "../tour/tour-card";
import { useIsDesktop } from "../ui/use-is-desktop";
import { useNavLocked, useTargets } from "./targets-provider";

const c = tourCopy;
/** Shipped names the card repeats: the ways group's `Precons I own`, and the note's own title. */
const collectionPrecons = collectionEditCopy.ways.precons;
const noteTitle = creatorNoteCopy.title;

/**
 * This tab spent the tour, for this account. Back can restore a Home whose payload still says the tour is due (the
 * router keeps it), and that remount must not run it again; a reload reads the server, which has the stamp. Keyed by
 * the account, so another account signed in in the same tab still gets its own tour.
 */
const spentKey = (account: string) => `the99.tour.spent:${account}`;
function spentHere(account: string | null | undefined): boolean {
  if (!account) return false;
  try {
    return sessionStorage.getItem(spentKey(account)) === "1";
  } catch {
    // silent-catch: expected: refusal, blocked storage reads as not spent
    return false;
  }
}
function markSpentHere(account: string | null | undefined) {
  if (!account) return;
  try {
    sessionStorage.setItem(spentKey(account), "1");
  } catch {
    // silent-catch: expected: refusal, not a fallback: without storage a restored Home can show the tour once more, as before this guard.
  }
}

/**
 * What a step's card says. The checklist's tour is the shipped copy. The tour taken again on a dashboard (R3·2, plan
 * decision 6) points step 1 at the Collection slot and drops the precon line, and its Commanders body follows the shell's
 * own `locked`: a dashboard with decks and no cards still draws a locked nav, so it keeps the lock sentence, and only an
 * unlocked nav drops it.
 */
export function stepCopy(step: Step, mode: TourMode, navLocked: boolean | null) {
  const unlocked = navLocked === false;
  switch (step.key) {
    case "collection": {
      const s = c.steps.collection;
      return { place: s.place, title: s.title, body: unlocked ? s.replayBody : s.body, precons: mode === "first-run" };
    }
    case "commanders": {
      const s = c.steps.commanders;
      return unlocked ? { ...s, body: s.replayBody } : s;
    }
    case "install": {
      const s = c.steps.install;
      return { place: s.place, title: s.title, body: s.body };
    }
    default:
      return c.steps[step.key];
  }
}

/**
 * Mounted on a first-run Home whose tour is due (`tourDue`), and on any Home asked for it again (`/?tour=1`, R3·2;
 * `HomeTour`). `precons`: step 1's precon line (with the ways group). `credits`: the Credits stop's rows, or null for a
 * run without the stop (decided by the server, so the run's step list is fixed). `mode`: the checklist, or the
 * real app's dashboard. `again`: asked for (`?tour=1`), so this tab's spent mark does not hold it off.
 */
export function FirstRunTour({
  precons,
  credits,
  mode = "first-run",
  again = false,
}: {
  precons: boolean;
  credits: TourCredits | null;
  mode?: TourMode;
  again?: boolean;
}) {
  const { userId: account } = useAuth();
  // A tour asked for again runs whatever this tab spent: only the unasked remount of a restored Home is held off.
  const [phase, setPhase] = useState<"waiting" | "claiming" | "running" | "done">(() => (!again && spentHere(account) ? "done" : "waiting"));
  const [note, setNote] = useState(false);
  // This tab holds the claim: anything that came over Home while the claim was asked waits it out, then the tour
  // opens without asking again.
  const claimed = useRef(false);
  // Moves on each landed claim, so the wait re-arms even when "claiming" and "waiting" commit in one batch.
  const [armed, setArmed] = useState(0);

  useEffect(() => {
    if (phase !== "waiting") return;
    let timer: number | undefined;
    // Clear means the page has settled (`load`), the tab is in front, and nothing stands over Home; every path into
    // `arm` checks all three, so a tour is never spent where nobody is looking.
    const clear = () =>
      document.readyState === "complete" && !document.hidden && overPageCount().locks === 0 && overPageCount().holds === 0 && overPageCount().toasts === 0;
    // Each time the page might be clear, start the wait again; anything opening over Home cancels it.
    const arm = () => {
      window.clearTimeout(timer);
      if (!clear()) return;
      timer = window.setTimeout(() => {
        if (!clear()) return;
        if (claimed.current) {
          // Under the lock every tab's moments share, so another tab's touch cannot write the visit back untaken.
          void withVisitLock(() => takeVisit());
          setPhase("running");
          return;
        }
        // Asked for again (`?tour=1`, R3·2): no claim, which only the tab that stamps a null `tour_seen_at` wins and a
        // replay never would. The spend still runs, and writes only while the stamp is null, so a replay moves none.
        if (again) {
          claimed.current = true;
          markSpentHere(account);
          void spendTourAction().catch((e) => captureClientError("discovery.tour-spend", e));
          void withVisitLock(() => takeVisit());
          setPhase("running");
          return;
        }
        // The account may have loaded after the first render: its mark is read again at the moment of opening.
        if (spentHere(account)) {
          setPhase("done");
          return;
        }
        // The tour opens only for the one tab whose claim stamps it: two tabs waiting on one first-run Home both ask,
        // and the second gets nothing back. A claim that fails to answer opens it anyway: it may or may not have
        // written the stamp, and showing the tour once more is the better of the two ways to be wrong.
        setPhase("claiming");
        void spendTourAction()
          .then((answer) => answer.claimed, () => true)
          .then((took) => {
            markSpentHere(account);
            if (!took) {
              setPhase("done");
              return;
            }
            // Back to the wait, which this time opens at once, and only while the page is still clear: a sheet opened,
            // or the tab left, while the claim was asked holds it until that ends.
            claimed.current = true;
            setPhase("waiting");
            setArmed((n) => n + 1);
          });
        // An asked-for tour does not wait out the arrival hush (walkthrough 3.13b): the reader pressed `Take the tour` and is
        // looking at the page, so only the page being clear holds it. The hush is for the tour nobody asked for.
      }, claimed.current || again ? 0 : ARRIVE_MS);
    };
    const settled = () => arm();
    arm();
    if (document.readyState !== "complete") window.addEventListener("load", settled, { once: true });
    const off = subscribeOverPage(arm);
    // Leaving the tab cancels the wait (`arm` clears the timer and finds the page not clear); coming back starts it again.
    document.addEventListener("visibilitychange", arm);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", settled);
      document.removeEventListener("visibilitychange", arm);
      off();
    };
  }, [phase, account, armed, again]);

  // The checklist's install row waits while this tour may still open or runs (install onboarding G6): a row drawn under
  // it would also take the header slot, and with it the Install stop's target.
  const holdsRow = phase !== "done";
  useLayoutEffect(() => (holdsRow ? holdInstallRowForTour() : undefined), [holdsRow]);

  if (phase === "running")
    return (
      <TourRun
        precons={precons}
        credits={credits}
        mode={mode}
        onEnd={(withNote) => {
          setNote(withNote);
          setPhase("done");
        }}
      />
    );
  // `Read the note ›` ends the tour and opens the note; closing it lands on Home.
  if (phase === "done" && note) return <NoteDialog onClose={() => setNote(false)} />;
  return null;
}

function TourRun({ precons, credits, mode, onEnd }: { precons: boolean; credits: TourCredits | null; mode: TourMode; onEnd: (withNote: boolean) => void }) {
  const targets = useTargets();
  const navLocked = useNavLocked();
  const dock = phoneDock(navLocked);
  // The run's stops are decided once, when it opens: the server's rows AND the strip actually registered to light. A strip
  // closed in this tab since the server drew Home (the close revalidates nothing) would otherwise leave a stop that lights
  // nothing, and a list that changed under a running tour would leave `STEPS[index]` undefined.
  const [run] = useState(() => (credits !== null && targets?.targetRect("tour:welcome") ? credits : null));
  // The Install stop, decided the same way (install onboarding call 2): only while the phone header's slot draws as the
  // run opens, so never from md up. Its ask (which sheet, or Android's prompt) is held for the run.
  const [ask] = useState(() => (targets?.targetRect("tour:install") ? installAsk() : null));
  const STEPS = stepsFor(mode, run !== null, ask !== null);
  // Every capture the run can show, and the display face, fetched as the run starts.
  useTourPreload(themeInForce(DEFAULT_THEME), STEPS.flatMap((s) => (s.picture ? [s.picture] : [])));
  const desktop = useIsDesktop();
  // Esc skips.
  const tour = useTourRun({ stops: STEPS, desktop, dock, onEscape: () => onEnd(false) });
  const { stop: step, rect, nextRef, cardH } = tour;

  // On the Install stop, the slot's Install button and its ✕: the pass-throughs over them are the only controls under the
  // scrim a press reaches (G2). The page is inert while the tour runs, so the slot itself takes no press or focus. Read
  // every frame, as the lit box is.
  const [pressBox, setPressBox] = useState<Box | null>(null);
  // And its ✕, which the boards keep operable mid-stop (STATES: the slot dismissed mid-run just goes).
  const [closeBox, setCloseBox] = useState<Box | null>(null);
  const onInstall = step.key === "install" && ask !== null;
  useEffect(() => {
    // Off the Install stop nothing reads them (the pass-throughs draw only on it), so a box left from it is never drawn.
    if (!onInstall) return;
    let raf = 0;
    const tick = () => {
      const lit = targets?.targetRect(step.target) ?? null;
      const b = lit ? (ask?.button()?.getBoundingClientRect() ?? null) : null;
      // A box with no size is a button not drawn (the slot stepping aside): no pass-through over it.
      const press = b && b.width > 0 && b.height > 0 ? { x: b.left, y: b.top, w: b.width, h: b.height } : null;
      setPressBox((prev) => (sameBox(prev, press) ? prev : press));
      const x = lit ? (ask?.closeButton()?.getBoundingClientRect() ?? null) : null;
      const close = x && x.width > 0 && x.height > 0 ? { x: x.left, y: x.top, w: x.width, h: x.height } : null;
      setCloseBox((prev) => (sameBox(prev, close) ? prev : close));
      raf = window.requestAnimationFrame(tick);
    };
    tick();
    return () => window.cancelAnimationFrame(raf);
  }, [onInstall, targets, step.target, ask]);

  // A run that reached the Install stop never gets the fallback row (install onboarding G6).
  useEffect(() => {
    if (step.key === "install") markInstallStopSeen();
  }, [step.key]);

  // From md the card floats beside its target rather than docking, so TourCard pads no foot; the run pads the page foot
  // by a viewport instead, so first-run step 1 can scroll to the top of a page shorter than that (discovery r5). A
  // dashboard's step 1 is a fixed slot, so it gets none. Declared before the scroll below, so the room is there when it
  // scrolls; it goes when the run ends, back to what the page had.
  useLayoutEffect(() => {
    if (!desktop || mode !== "first-run") return;
    const body = document.body;
    const prev = body.style.paddingBottom;
    body.style.paddingBottom = `${window.innerHeight}px`;
    return () => {
      body.style.paddingBottom = prev;
    };
  }, [desktop, mode]);

  // Step 1 brings its lit box to the top, 22 under it so its cutout (8 of room) sits at 14: on the phone the fan above
  // the fold (discovery r4, call 3), and from md too, since the setup group above step 1 would push its card past the
  // fold (r5). The Credits stop, on the phone only, brings the welcome strip 14 under the top, so the docked card sits
  // under it, never over it. Every other step reads from the top, and so does the dashboard's step 1, whose slot is in
  // the fixed tab bar.
  useLayoutEffect(() => {
    const r =
      step.target === "tour:step-one" || step.target === "tour:rules" || (!desktop && step.target === "tour:welcome") ? targets?.targetRect(step.target) : null;
    const offset = step.target === "tour:step-one" ? 22 : 14;
    const top = r ? window.scrollY + r.top : 0;
    // Rules' card is far down a first-run page: it comes up only as far as the tour card needs to stand under it, so the
    // page stays full behind both.
    const under = r ? top + r.height + 23 + (cardH ?? 0) + 14 + (desktop ? 0 : dock) - window.innerHeight : 0;
    noteAppScroll();
    window.scrollTo({ top: !r ? 0 : step.target === "tour:rules" ? Math.max(0, under) : top - offset, behavior: "instant" });
  }, [desktop, step.key, step.target, targets, cardH, dock]);

  // Step 6 with no line on Home to light (R3 gap 6): the card stands centred and drops the line's sentence. The Install
  // stop's slot dismissed mid-stop (its ✕ is under the scrim, but the slot may still go) keeps the card docked.
  const fallback = !rect && step.key !== "install";
  const theme = themeInForce(DEFAULT_THEME);
  const picture = step.picture ? { src: tourPictureSrc(theme, step.picture) } : null;
  const copy = stepCopy(step, mode, navLocked);

  return (
    <TourCard
      run={tour}
      place={copy.place}
      title={copy.title}
      body={fallback && step.key === "whatsNew" ? null : copy.body}
      lit={fallback ? null : c.lit[step.lit]}
      onEnd={() => onEnd(false)}
      after={
        <>
          {onInstall && ask && pressBox && (
            // Over the lit Install button, in the card's own focus cycle after Finish (READINESS clarification 2). A
            // press ends the tour, then does the slot's own press once the page is live again: the sheet on an iPhone,
            // `prompt()` on Android, still inside the press's activation window.
            <button
              type="button"
              aria-label={pwaInstallCopy.slotAria}
              data-tour-install-press
              onClick={() => {
                onEnd(false);
                window.setTimeout(() => ask.press(), 0);
              }}
              className="fixed rounded-[12px] border-0 bg-transparent p-0 focus-visible:shadow-[0_0_0_2px_var(--accent)] focus-visible:outline-none"
              style={{ left: pressBox.x, top: pressBox.y, width: pressBox.w, height: pressBox.h }}
            />
          )}
          {onInstall && ask && closeBox && (
            // Over the slot's ✕, after the Install pass-through: the slot's own dismiss. The slot goes, the card stays docked
            // with its ring dropped, and focus moves to Finish, which ends the tour.
            <button
              type="button"
              aria-label={pwaInstallCopy.dismissAria}
              data-tour-install-dismiss
              onClick={() => {
                ask.dismiss();
                nextRef.current?.focus({ preventScroll: true });
              }}
              className="fixed rounded-[12px] border-0 bg-transparent p-0 focus-visible:shadow-[0_0_0_2px_var(--accent)] focus-visible:outline-none"
              style={{ left: closeBox.x, top: closeBox.y, width: closeBox.w, height: closeBox.h }}
            />
          )}
        </>
      }
    >
      {step.key === "collection" && precons && "precons" in copy && copy.precons && (
        <p className="m-0 mt-[8px] text-pretty text-[14px] leading-[1.55] md:text-[13.5px]">
          {c.steps.collection.precons.lead} <b className="font-semibold text-[color:var(--fg)]">{collectionPrecons}</b>{" "}
          {c.steps.collection.precons.rest}
        </p>
      )}

      {picture && "pictureAlt" in copy && (
        <div className="mt-[12px] h-[128px] shrink-0 overflow-hidden rounded-[9px] border border-solid border-[color:var(--border-strong)] md:h-[118px]">
          {/* Keyed on the source: a reused <img> whose src changes keeps painting the last step's picture until the new
              one decodes, so each step gets a fresh element that is empty until its own picture arrives. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- a checked-in capture, sized by its box */}
          <img key={picture.src} data-tour-picture src={picture.src} alt={copy.pictureAlt} className="block h-full w-full object-cover" style={{ objectPosition: step.picture ? PICTURE_FOCUS[step.picture] : undefined }} />
        </div>
      )}

      {step.key === "credits" && run && (
        <ul role="list" data-tour-credits className="m-0 mt-[10px] flex list-none flex-col p-0">
          {run.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-[12px] border-0 border-t border-solid border-t-[color:var(--border)] py-[7px]">
              <span className="min-w-0 text-[13.5px] font-semibold leading-[1.3] text-[color:var(--fg)]">{r.name}</span>
              <span className="flex-none whitespace-nowrap rounded-full border border-solid border-[color:var(--accent-dim)] px-[9px] py-[2px] font-mono text-[11px] text-[color:var(--accent-text)]">
                <span aria-hidden>{r.short}</span>
                <span className="sr-only">{r.cost}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {step.key === "look" && <ThemePicker current={theme} panel="tour" />}

      {step.key === "whatsNew" && (
        <div className="mt-[14px] flex flex-col gap-[6px] border-0 border-t border-solid border-[color:var(--border)] pt-[12px]">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{noteTitle}</span>
          <p className="m-0 text-[14px] italic leading-[1.55] text-[color:var(--fg-muted)] md:text-[13px]">{c.steps.whatsNew.noteLead}</p>
          <button
            type="button"
            onClick={() => onEnd(true)}
            className="min-h-[44px] self-start border-0 bg-transparent p-0 text-[14px] text-[color:var(--accent-text)] underline decoration-[color-mix(in_oklab,var(--accent)_55%,transparent)] underline-offset-[3px] md:min-h-[24px] md:text-[13px]"
          >
            {c.steps.whatsNew.notePress}
          </button>
        </div>
      )}
    </TourCard>
  );
}
