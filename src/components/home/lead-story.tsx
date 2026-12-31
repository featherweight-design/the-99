"use client";
// Home's lead story (menu and Home handoff, direction B; property table `menu-home-home.md` § Lead story): the first
// UNSEEN item by the lead priority, drawn big at the top of the main column. The card at card shape, tilted -4deg, the
// friend's face on its corner when a friend is the news, its art crop blurred behind the band. It is never repeated in
// the list below (`splitLead`), and once seen it drops back into it.
//
// A spare request that leads while its ask is still answerable (`item.ask`; spare requests PR 3d, board `Friend-Side`)
// carries Yes and No and the days left on the story, the same answer as Waiting on you's row (`spare-answer.tsx`); an
// answer turns the story into that row's receipt for the visit. The action revalidates `/friends`, and any revalidation
// in an action re-renders the page it was pressed from, so Home's lead moves on (the answered ask has left the feed)
// as the action lands. `LeadSlot` therefore HOLDS the story from the press: the same item, so the same instance, keeps
// its receipt for the visit; a failed answer lets it go again. A server lead the held story displaces is drawn by What's
// new as one of its rows (`held-lead.tsx`), so it is never marked seen without being drawn.
//
// A Wizards post leads (Secret Lair or Commander decklists; Wizards news never does, `NEVER_LEADS`) with its hero
// landscape, the only place it is shown whole (board Lead-Story): a 164px band across the top at -1.5deg on a phone,
// 272x153 at -3deg where the card stands from `md`, over its own blurred hero. With no hero, or one that fails, the
// words take the band alone. Its press is the filled button, out to the post; a Commander decklists post whose lists
// are in (Announcements UI 6b, board Lead-Story `.yg2`) leads with See the lists filled, into Precons, and Read the
// post beside it as a ghost (`--fg-muted`).

import { useRef, useState } from "react";
import type { FeedView } from "../../lib/feed/home";
import { spareCopy } from "../../lib/copy/social";
import { shortName } from "../../lib/cards/short-name";
import { refreshCopy } from "../../lib/copy/refresh";
import { feedCopy } from "../../lib/copy/feed";
import type { ProfileCommander } from "../../lib/social/commander";
import { FeedPress, feedText, listsText, pressWraps, seesLists, usePostHero } from "../feed/feed-item";
import Link from "next/link";
import { PendingReporter } from "../shell/pending-reporter";
import { feedAge } from "../../lib/feed/age";
import { comboViewHref } from "../../lib/feed/combo-view-href";
import { PersonText } from "../../lib/person-name";
import { Face } from "../social/face";
import { ArtLayer } from "../ui/art-layer";
import { DeckPlate } from "../decks/precons/deck-plate";
import { CommanderThumb } from "../ui/commander-thumb";
import { FeedAskBack } from "../social/trade-sheet-host";
import { AnswerPresses, receiptText, useLandFocus, useSpareAnswer, useSpareToast, type Answer, type SpareToast } from "../social/spare-answer";
import { useHeldLead } from "./held-lead";
import { HOME_HEADING_ID } from "./home-heading";
import { DismissButton, useFeedDismiss } from "../feed/dismiss";
import { ReleaseLead } from "../release/release-lead";
import { captureEngagement } from "../../lib/analytics/posthog";

type Face = Pick<ProfileCommander, "artCropUri"> | null;

/** Home's lead, held once its ask is pressed (see the head): the server's lead until then. */
export function LeadSlot({ lead, now, face }: { lead: FeedView | null; now: string; face?: Face }) {
  const [held, setHeld] = useState<{ item: FeedView; face: Face } | null>(null);
  // Published to What's new (`held-lead.tsx`), which draws a server lead this slot displaces as one of its rows.
  const publish = useHeldLead();
  // The failure toast lives here, not in the story: a failed answer releases the hold, and the story that showed it may
  // then be replaced or gone (the server's lead moved on while the answer was out).
  const toast = useSpareToast();
  // Hidden with its ✕ or by What's new's Clear all (`publish.gone`), the story leaves the slot at once; the refresh that follows draws Home without it.
  const dismissed = useFeedDismiss(() => document.getElementById(HOME_HEADING_ID), (key, on) =>
    publish?.setGone(on ? key : null));
  const shown = held ?? (lead && !dismissed.hidden.has(lead.key) && publish?.gone !== lead.key ? { item: lead, face: face ?? null } : null);
  if (!shown) return <>{toast.node}{dismissed.toast}</>;
  const hold = (on: boolean) => {
    setHeld(on ? shown : null);
    publish?.setKey(on ? shown.item.key : null);
  };
  // A release draws its own card (Set release R9, C20); everything else is the story below.
  if (shown.item.kind === "release" && shown.item.release) {
    return (
      <>
        <ReleaseLead item={shown.item} now={now} onDismiss={held ? undefined : (from) => dismissed.dismiss(shown.item.key, from, true, shown.item.rollup?.keys, () => captureEngagement("release_dismissed", { from: "home" }))} />
        {toast.node}
        {dismissed.toast}
      </>
    );
  }
  return (
    <>
      <LeadStory key={shown.item.key} item={shown.item} now={now} face={shown.face} onHold={hold} toast={toast}
        onDismiss={held ? undefined : (from) => dismissed.dismiss(shown.item.key, from, true, shown.item.rollup?.keys)} />
      {toast.node}
      {dismissed.toast}
    </>
  );
}

export function LeadStory({
  item,
  now,
  face,
  className = "",
  onHold,
  toast: shared,
  onDismiss,
}: {
  item: FeedView;
  now: string;
  face?: Face;
  className?: string;
  /** Called true as an answer is pressed and false when it fails, so the slot keeps this story through the redraw. */
  onHold?: (on: boolean) => void;
  /** A toast owned by the slot, which outlives this story; without one the story keeps its own. */
  toast?: SpareToast;
  /** The ✕ (Hugh's ruling 2026-10-27): hides the story's item for good. Absent (an answer under way or answered), none. */
  onDismiss?: (from: HTMLElement) => void;
}) {
  const feed = feedText(item);
  const ask = item.ask ?? null;
  const [answered, setAnswered] = useState<Answer | null>(null);
  const root = useRef<HTMLElement | null>(null);
  const land = useLandFocus(root);
  const { busy, answer, toast } = useSpareAnswer(shared);
  const post = item.post ?? null;
  const postHero = usePostHero(item);
  const lists = listsText(item);
  const two = seesLists(item);
  const setFits = item.kind === "new-set" && !!item.fits && item.fits.cards.length > 0;
  const friend = item.friend?.displayName ?? "";
  const cardName = item.card?.name ?? "";
  const offer = ask?.offer !== undefined;
  const receipt = ask && answered ? receiptText(answered, shortName(cardName), friend, offer) : null;
  const text = receipt
    ? { title: receipt.title, line: <PersonText text={receipt.detail} />, press: null }
    : ask
      ? { title: feed.title, line: <PersonText text={ask.offer ? spareCopy.request.offer.detail(friend, ask.spare, ask.offer.want) : spareCopy.request.incomingDetail(ask.spare, friend, ask.copies, ask.deckName)} />, press: null }
      : feed;
  // The ✕ is absent while an answer is out and on the receipt, as shipped.
  const dismiss = receipt || busy ? undefined : onDismiss;
  async function press(a: Answer, from: Element) {
    if (!ask || busy) return;
    onHold?.(true);
    land('[data-testid="spare-receipt-status"]', from);
    await answer(ask.id, a, offer, {
      apply: () => setAnswered(a),
      revert: () => {
        setAnswered(null);
        onHold?.(false);
      },
    });
  }
  const art = post ? postHero.hero : item.card?.art ?? null;
  const image = item.card?.image ?? null;
  // A precon's price alert with no commander shown yet: the plate its row draws.
  const plate = !!item.precon && !item.card;
  return (
    <section
      ref={root}
      data-lead-story={item.kind}
      data-answered={answered ?? undefined}
      data-feed-lead
      aria-labelledby="home-lead-title"
      className={`relative flex ${post ? "flex-col gap-[14px] md:flex-row" : "gap-[16px]"} overflow-hidden rounded-[14px] [border:1px_solid_var(--accent)] bg-[color:var(--surface-rail)] p-[16px_16px_16px_14px] md:items-center md:gap-[28px] md:p-[20px_24px_20px_26px] ${className}`}
    >
      {art && (
        <div aria-hidden data-lead-blur className="pointer-events-none absolute inset-[-40px] opacity-[.28] [filter:blur(34px)_saturate(1.25)]">
          <ArtLayer src={art} />
        </div>
      )}
      {post ? (
        postHero.hero && (
          <span aria-hidden data-lead-hero className="relative m-[4px_4px_0] block h-[164px] flex-none -rotate-[1.5deg] overflow-hidden rounded-[8px] shadow-[0_10px_24px_rgba(0,0,0,.55)] md:m-0 md:h-[153px] md:w-[272px] md:-rotate-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- a Wizards hero, cropped by its band; a failure drops the band */}
            <img src={postHero.hero} alt="" onError={postHero.onError} className="block h-full w-full object-cover" />
          </span>
        )
      ) : (
        <div aria-hidden className="relative m-[6px_2px_0_4px] h-[134px] w-[96px] flex-none -rotate-4 md:m-0 md:h-[168px] md:w-[120px]">
          <span className="block rounded-[5px] shadow-[0_10px_24px_rgba(0,0,0,.6)] md:hidden">
            {plate ? <DeckPlate className="h-[134px] w-[96px]" /> : <CommanderThumb imageUri={image} colorIdentity={item.card?.colorIdentity ?? null} size="lead" />}
          </span>
          <span className="hidden rounded-[6px] shadow-[0_10px_24px_rgba(0,0,0,.6)] md:block">
            {plate ? <DeckPlate className="h-[168px] w-[120px]" /> : <CommanderThumb imageUri={image} colorIdentity={item.card?.colorIdentity ?? null} size="leadWide" />}
          </span>
          {item.friend && (
            <span data-lead-face className="absolute right-[-10px] bottom-[-8px] h-[36px] w-[36px] rotate-4 overflow-hidden rounded-[10px] [border:2px_solid_var(--surface-rail)]">
              <Face name={item.friend.displayName} commander={face ?? null} size={36} className="h-full! w-full! rounded-none!" />
            </span>
          )}
        </div>
      )}
      <div data-testid={receipt ? "spare-receipt-status" : undefined} tabIndex={receipt ? -1 : undefined} className={`relative flex min-w-0 flex-1 flex-col gap-[6px] ${dismiss ? "pr-[26px] md:pr-[30px]" : ""}`}>
        <p className={`m-0 flex items-center gap-[8px] font-mono text-[10px] font-medium tracking-[.14em] uppercase ${answered === "yes" ? "text-[color:var(--success)]" : answered === "no" ? "text-[color:var(--fg-muted)]" : "text-[color:var(--accent-text)]"}`}>
          <span className="min-w-0">{receipt ? receipt.kind : offer ? feedCopy.home.offerKicker : feedCopy.home.kicker[item.kind]}</span>
          <small className="flex-none whitespace-nowrap text-[10.5px] tracking-normal text-[color:var(--fg-muted)] normal-case before:mr-[7px] before:content-['·']">{receipt ? refreshCopy.home.elapsed.justNow : feedAge(item.at, now)}</small>
        </p>
        <h3 id="home-lead-title" className="m-0 font-display [overflow-wrap:anywhere] text-[18px] leading-[1.25] font-bold text-[color:var(--fg)] md:text-[22px]">
          <PersonText text={text.title} />
        </h3>
        {text.line && <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-body)] md:max-w-[640px] md:text-[13.5px]">{text.line}</p>}
        {lists && <p data-lead-lists className="m-0 font-mono text-[10.5px] text-[color:var(--fg-muted)]">{lists}</p>}
        {/* The action line (board `Dismiss-X`, `.d4n .ld .la`): the press, or Yes, No and the days left, then the ✕ at
            its end. The ✕ is not in this line: it holds the card's top right corner. */}
        {/* Make it a trade (A2): a Yes to an ask, not to an offer, turns the receipt's action line into the filled press. */}
        {ask && answered === "yes" && !offer && (
          <div data-lead-actions className="mt-[6px] flex min-w-0 flex-nowrap items-center gap-[8px]">
            <FeedAskBack item={item} answered={answered} size="lead" />
          </div>
        )}
        {(text.press || (ask && !receipt)) && (
          <div data-lead-actions className={`mt-[6px] flex min-w-0 ${setFits ? "flex-wrap gap-y-[4px]" : "flex-nowrap"} items-start gap-[8px] md:items-center`}>
            {two && text.press ? (
              // Board `.ld .la .yg2`: the filled See the lists, then the ghost Read the post, 8px 16px apart.
              <span data-lead-two className="flex min-w-0 flex-wrap items-center gap-x-[16px] gap-y-[8px]">
                <FeedPress
                  item={two.lists}
                  label={feedCopy.home.press.seeLists}
                  stretch=""
                  className="inline-flex h-[40px] items-center justify-center rounded-[8px] bg-[color:var(--accent)] px-[16px] font-sans text-[13.5px] font-semibold whitespace-nowrap text-[color:var(--bg)] md:h-[36px] md:text-[13px]"
                />
                <FeedPress
                  item={two.post}
                  label={text.press}
                  stretch=""
                  className="inline-flex h-[40px] items-center px-[4px] font-sans text-[13.5px] font-medium whitespace-nowrap text-[color:var(--fg-muted)] md:h-[36px] md:text-[13px]"
                />
              </span>
            ) : text.press && (
              <FeedPress
                item={setFits ? { ...item, href: `${item.href}?for=decks` } : item}
                label={text.press}
                stretch=""
                filled
                className={`${setFits ? "shrink-0 " : ""}inline-flex max-w-full min-w-0 items-center justify-center rounded-[8px] bg-[color:var(--accent)] px-[16px] text-center font-sans text-[13.5px] font-semibold text-[color:var(--bg)] md:text-[13px] ${pressWraps(item) ? "min-h-[40px] py-[6px] [overflow-wrap:anywhere] md:min-h-[36px]" : "min-h-[40px] py-[6px] [overflow-wrap:anywhere] min-[390px]:h-[40px] min-[390px]:py-0 min-[390px]:whitespace-nowrap md:h-[36px] md:min-h-[36px]"}`}
              />
            )}
            {/* New cards for your decks: the shipped See the set beside the filled Cards for your decks, the ghost press's look. */}
            {setFits && item.href && (
              <Link href={item.href} data-feed-set-view className="inline-flex h-[40px] items-center px-[4px] font-sans text-[13.5px] font-medium whitespace-nowrap text-[color:var(--fg-muted)] md:h-[36px] md:text-[13px]">
                {`${feedCopy.home.press.newSet} ›`}
                <PendingReporter href={item.href} />
              </Link>
            )}
            {/* A new-combo lead: the Collection's combos view beside the filled See the combo, the ghost press's look. */}
            {item.kind === "combo" && item.combo && (
              <Link href={comboViewHref(item.combo.variantId)} data-feed-combos-view className="inline-flex h-[40px] items-center px-[4px] font-sans text-[13.5px] font-medium whitespace-nowrap text-[color:var(--fg-muted)] md:h-[36px] md:text-[13px]">
                {`${feedCopy.home.press.combosView} ›`}
                <PendingReporter href={comboViewHref(item.combo.variantId)} />
              </Link>
            )}
            {ask && !receipt && (
              <AnswerPresses friend={friend} card={cardName} daysLeft={ask.daysLeft} busy={busy?.answer ?? null} locked={busy !== null}
                onAnswer={(a, from) => void press(a, from)} size="lead" offer={offer} />
            )}
          </div>
        )}
      </div>
      {/* The ✕ sits in the card's top right corner (Q17 A), where it stays out of the action line's way. */}
      {dismiss && <span data-lead-x className="absolute right-[6px] top-[6px] z-[2] md:right-[10px] md:top-[10px]"><DismissButton title={text.title} onPress={dismiss} /></span>}
      {!shared && toast}
    </section>
  );
}
