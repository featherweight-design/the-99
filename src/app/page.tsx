import { randomUUID } from "node:crypto";
import type { ComponentProps } from "react";
import { perfRoute } from "../lib/perf/timing";
import { auth } from "@clerk/nextjs/server";
import { SignInButton } from "@clerk/nextjs";
import { Crowned99 } from "../components/marks";
import type { ReceiptCounts } from "../lib/commanders/in-use";
import { loadAvailability } from "../lib/decks/availability-query";
import { listDecksWithStats } from "../lib/decks/read";
import { loadShoppingRollup } from "../lib/decks/shopping-rollup";
import { commitmentFigures, type Commitments } from "../lib/home/commitments";
import { getCollectionLastUpdated, getCollectionStats } from "../lib/home/summary";
import { FirstRunChecklist } from "../components/home/first-run";
import { Dashboard } from "../components/home/dashboard";
import { HomeTour } from "../components/discovery/home-tour";
import { cachePageForUser, type PageLoad } from "../lib/cache/page-cache";
import { recordSoftFailure } from "../lib/cache/soft-failure";
import { announcementsEnabled } from "../lib/announcements/flag";
import { requestFlags } from "../lib/flags/request";
import { readerStoreOrNull } from "../lib/stores/preference";
import { faceAskPlaces, facePromptDone } from "../lib/discovery/face-prompt";
import { SignatureRow, SignatureStrip } from "../components/home/signature-ask";
import { loadHomeTables } from "../lib/social/rule-zero-home";
import { HomeTableCard } from "../components/rule-zero/home-table-card";
import { HomeLogCard } from "../components/rule-zero/home-log-card";
import { HomeTrackerCard } from "../components/home/home-tracker-card";
import { playMarker } from "../lib/tracker/play-marker";
import { loadHomeLogGames } from "../lib/social/rule-zero-log-home";
import { loadInviteCount } from "../lib/invites/read";
import { loadHomeFriends } from "../lib/social/home-friends";
import { LaunchNoteOnHome } from "../components/about/reference/launch-note";
import { launchNotePreviewRequested, readLaunchNote } from "../lib/rewards/launch-note";
import { readRewardsState } from "../lib/rewards/read";
import { readTourSeen, tourDue } from "../lib/discovery/tour";
import { testerNoteDue, testerNotePreviewRequested } from "../lib/discovery/tester-note";
import { TESTER_NOTE_PREVIEW } from "../lib/discovery/tester-note-preview";
import { TesterNote } from "../components/about/reference/tester-note";
import { ensureSenderProfile } from "./friends/sender-profile";
import { redirect } from "next/navigation";
import { aboutLine } from "../lib/about/notice";
import { withRulesLaunch } from "../lib/about/rules-launch";
import { visibleSections } from "../lib/about/pages-visible";
import { aboutSeen } from "../lib/about/read";
import type { SeenState } from "../lib/about/visible";
import { PICK_RECEIPT_PARAM } from "../lib/precons/pick";
import { readPickReceipt, type PickReceipt } from "../lib/precons/pick-receipt-read";
import { PreconPickReceipt } from "../components/home/precon-pick-receipt";
import { readFreeAllowance, readWelcomeState, welcomeSheetFor } from "../lib/payments/welcome-read";
import { stripFacts, tourCreditsFor, type WelcomeFacts } from "../lib/payments/welcome-sheet";
import { RefreshOnReturn } from "../components/shell/refresh-on-return";
import { WelcomeStrip } from "../components/welcome/welcome-strip";
import { after } from "next/server";
import { homeFeedAfter, loadFeedOffer, loadHomeFeed, type HomeFeed } from "../lib/feed/home";
import { loadUpcomingDrops, withUpcoming } from "../lib/feed/upcoming";
import { resolveZone } from "../lib/zone/server";
import { loadTradeAsk } from "../lib/social/trade-ask";
import { pushEnabled } from "../lib/push/flag";
import { PushLanding } from "../components/push/push-landing";
import type { Metadata } from "next";
import { homePost } from "../lib/news/home-rule";
import { newsHref } from "../lib/news/posts";
import { hereBefore } from "../lib/news/read";
import { SignedOutLanding, signUpIsOpen, landingMetadata } from "./landing-entry";
import { CheckInPrompt } from "../components/feedback/check-in-prompt";
import { FEEDBACK_PARAM } from "../lib/feedback/ask-link";
import { feedbackEnabled } from "../lib/feedback/flag";
import { INVITE_PARAM } from "../components/public/links";
import { DeletedToast } from "../components/landing/deleted-toast";
import { landingCopy } from "../lib/copy/landing";
import { openSignUpCopy } from "../lib/copy/open-sign-up";
import { reportSurvived } from "../lib/sentry/survived";

/**
 * What the signed-in Home draws, cached whole. First run draws none of the Dashboard. Both carry the reader's About
 * seen state (null when the read failed), which About's banner lines are decided
 * from; `user_prefs` carries the stamp trigger, so a write to it retires the entry.
 */
type HomePayload =
  | { firstRun: true; aboutSeen: SeenState | null; tourDue: boolean }
  | ({ firstRun: false; aboutSeen: SeenState | null } & Omit<ComponentProps<typeof Dashboard>, "now" | "about" | "feed" | "commandersPlace">);

/** The reader's About seen state for the banner line, or null. A failed read draws no line and is not stored. */
async function readAboutSeen(userId: string): Promise<SeenState | null> {
  try {
    return await aboutSeen(userId);
  } catch (error) {
    reportSurvived("home.about-seen", error);
    recordSoftFailure();
    return null;
  }
}

/**
 * When the reader's tour was spent, or undefined when the read failed: a failed read is treated as spent, so no tour
 * opens, and that render is not stored.
 */
async function readTourSeenFor(userId: string): Promise<Date | null | undefined> {
  try {
    return await readTourSeen(userId);
  } catch (error) {
    reportSurvived("home.tour-seen", error);
    recordSoftFailure();
    return undefined;
  }
}

// A newcomer's first upload runs here (the first-run step hosts `ReplaceFlow`), and `confirmUpload`'s `after()` warm scores
// every commander candidate, which on a cold EDHREC cache is ~40 sequential fetch batches (see `collection/replace/page.tsx`,
// which sets the same limit for the same action). `maxDuration` on a page bounds the Server Actions invoked from it
// (Next's route segment config), and the `after()` runs inside that same invocation; Home sets none, so the action ran under
// the platform default and the warm could be cut off. A cap, not a reservation: Home's own render does not run longer.
export const maxDuration = 300;

/** The landing's metadata for a signed-out reader while its switch is on; otherwise none, so the layout's stays. */
export async function generateMetadata(): Promise<Metadata> {
  const { userId } = await auth();
  return (userId ? null : await landingMetadata()) ?? {};
}

/** How long a reader is away before Home is a new visit. */
const HOME_AWAY_MS = 5 * 60_000;

export default async function HomePage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  const { userId } = await auth();

  if (!userId) {
    // The landing, when its switch is on; otherwise the short sign-in page below. Either one says "Your account is
    // deleted." after a delete (`DeletedToast`, account settings call 10).
    const landing = await SignedOutLanding((await searchParams)?.[INVITE_PARAM]);
    const open = landing === null && (await signUpIsOpen());
    if (landing) return (
      <>
        {landing}
        <DeletedToast />
      </>
    );
    return (
      <>
      <DeletedToast />
      <section
        // Page layout per §Signed-Out Landing / Page layout.
        // Radial gradient differs between mobile and desktop (table row appshell.md:346):
        //   mobile:  600px 360px at 50% 22%, color-mix(in oklab, var(--accent) 12%, transparent)
        //   desktop: 1000px 520px at 50% 8%,  color-mix(in oklab, var(--accent) 10%, transparent)
        // Expressed as two Tailwind arbitrary-value bg utilities split at the md
        // breakpoint so no inline style is used on this element.
        className="flex min-h-screen flex-col items-center justify-center px-8 md:px-10 text-center bg-[color:var(--bg)] bg-[radial-gradient(600px_360px_at_50%_22%,color-mix(in_oklab,var(--accent)_12%,transparent),transparent_70%)] md:bg-[color:var(--bg)] md:bg-[radial-gradient(1000px_520px_at_50%_8%,color-mix(in_oklab,var(--accent)_10%,transparent),transparent_70%)]"
      >
        {/* Hero mark — 92px mobile / 132px desktop per §Hero numeral "99" */}
        <Crowned99 variant="hero-mobile" className="md:hidden" />
        <Crowned99 variant="hero-desktop" className="hidden md:block" />

        {/* "THE NINETY-NINE" sub-label per §"THE NINETY-NINE" sub-label
            mobile: 11px / 0.4em; desktop: 13px / 0.44em
            margin-top: 14px mobile / 16px desktop */}
        <p
          className="mt-[14px] md:mt-[16px] text-[11px] md:text-[13px] tracking-[0.4em] md:tracking-[0.44em] text-accent-text font-mono uppercase"
        >
          {landingCopy.fallback.sublabel}
        </p>

        {/* Tagline per §Tagline
            font-size 17px mobile / 21px desktop
            line-height 1.5 mobile only
            margin-top 22px mobile / 26px desktop
            max-width 280px mobile only */}
        <p
          className="mt-[22px] md:mt-[26px] max-w-[280px] md:max-w-none italic leading-[1.5] text-[17px] md:text-[21px] text-fg-body font-sans"
        >
          {landingCopy.hero.kicker}
        </p>

        {/* Sign in button per §Sign in button
            margin-top 34px mobile / 36px desktop
            padding 14px 0 (full width up to 260px) mobile / 14px 40px desktop */}
        <SignInButton mode="redirect">
          <button
            type="button"
            className="mt-[34px] md:mt-[36px] w-full max-w-[260px] md:w-auto md:max-w-none rounded-[8px] py-[14px] px-0 md:px-[40px] font-semibold text-[15px] font-sans bg-accent hover:bg-accent-hover text-bg transition-colors cursor-pointer border-none"
          >
            {landingCopy.topBar.signIn}
          </button>
        </SignInButton>

        {/* "Invite-only" note per §"Invite-only" note
            font-size 11px mobile / 12px desktop
            margin-top 18px mobile / 20px desktop
            letter-spacing 0.04em both
            mobile: "Invite-only · access by request"
            desktop: appends " · a Commander companion"
            Once anyone can make an account it reads `openSignUpCopy.fallback`. */}
        <p
          className="mt-[18px] md:mt-[20px] text-[11px] md:text-[12px] tracking-[0.04em] text-fg-faint font-mono"
        >
          {open ? openSignUpCopy.fallback : landingCopy.fallback.invite}
          <span className="hidden md:inline">{" "}{landingCopy.fallback.inviteMore}</span>
        </p>
      </section>
      </>
    );
  }

  // Awaited before the rest: first run renders none of what follows, and there
  // is no point loading three more things to throw them away. The
  // `currentUser()` that used to ride alongside is gone with the name — neither
  // greeting interpolates one now, and a Clerk round trip nothing renders is a
  // request paid for nothing.
  //
  // The decks are read here rather than below because first run is "no
  // collection read AND no decks", both halves. A player who imported a deck
  // before reading a collection is not a new player, and that state is
  // reachable by design: `/decks/import` has no collection gate, and step 1's
  // ways group links to it. Showing them
  // the three steps would hide the deck they have.
  // `measure:load`'s spans (PERF_TIMING=1 only; a pass-through otherwise).
  const perf = perfRoute("/");
  // The reader's resolved switches, once for the whole render: the cached payload's key, its load
  // and the first-run checklist all decide from this one env.
  const env = await requestFlags(userId);
  // ONE clock for the whole render. The rotation's day boundary and the
  // dashboard's stamp both read it, and two `new Date()` calls either side of an
  // await can straddle UTC midnight — which would draw yesterday's pair beside a
  // figure stamped today.
  const now = new Date();
  // The whole payload is cached for this reader, keyed on their data stamp: see page-cache.ts
  // for why that is correct after any write, from anywhere. The UTC DATE is in the key because
  // the Ready-to-build pair rotates on it (`dailyPicks`, whose boundary is UTC by Hugh's call),
  // so a pair cached yesterday is never served today.
  // The reader's store (store choice) prices the Commitments row's To buy figure and keys the entry, so a store
  // change never serves another store's total. An unreadable preference prices in Mana Pool, the default, and draws no
  // first-run store row, which would otherwise hold Mana Pool over the store the reader chose.
  const chosenStore = await readerStoreOrNull(userId);
  const store = chosenStore ?? "manapool";
  const data = await cachePageForUser(userId, "home", [now.toISOString().slice(0, 10), store], async (): Promise<PageLoad<HomePayload>> => {
    const [stats, decks, seen, tourSeen] = await Promise.all([
      perf.timed("collectionStats", () => getCollectionStats(userId)),
      // `name`, which is the CHEAPEST ORDER this reader offers. Home does not use
      // the order it asks for: the resume block re-sorts by `byTouched` and
      // nothing else on the page renders this list. `lastPlayed` — what Home took
      // while the deck rail existed — spends a correlated `max()` over
      // `deck_games` in its ORDER BY, and that ORDERING became dead work the
      // moment the rail went.
      //
      // The COLUMN it orders by is still read and still needed: `lastPlayedAt` is
      // one of the three timestamps `byTouched` weighs, and it is what makes a row
      // print `played`. Only the sorting of the whole list by it is dropped.
      // Proxy stats on, because this payload's rows are RENDERED here: `ResumeDecks`
      // draws each deck's status pill, and without the figures a deck whose last
      // slots are printed reads `To buy` on Home while `/decks` says `Complete`
      // about the same deck.
      // Commander art on, for the same reason proxy stats are: these rows are
      // RENDERED here, and the resume row's portrait is the commander's own art.
      perf.timed("listDecks", () => listDecksWithStats(userId, "name", {
        includeProxyStats: true,
        includeDeckState: true,
        includeCommanderArt: true,
        // The bracket chip on the resume row (Home bracket-chip addendum), as `/decks` reads it.
        // 0.83ms on staging.
        includeBracket: true,
      })),
      // About's notice (About on the banner): read on both surfaces, since About's first run and Home's checklist
      // are separate states. One primary-key lookup.
      perf.timed("aboutSeen", () => readAboutSeen(userId)),
      // The tour's stamp (R3·1a): one primary-key lookup. Beside the reads that decide
      // first run rather than after them, so first run's render waits on no extra round trip.
      perf.timed("tourSeen", () => readTourSeenFor(userId)),
    ]);
    if (stats.uniqueCards === 0 && decks.length === 0) {
      // `tourDue` is the first-run tour's (R3·1b) one reader.
      const due = tourSeen !== undefined && tourDue(true, tourSeen);
      return { value: { firstRun: true, aboutSeen: seen, tourDue: due }, store: true };
    }

    // Direction B: the feed is Home's news, so Ready to build is not on Home (no ranked list or rotation read) and the
    // arrivals banner keeps About's line alone (G6: new precons are the feed's). `ready`, `inUse` and `arrivals` stay in
    // the payload as null/empty for the dashboard's props.
    const [lastUpdated, shopping] = await Promise.all([
      perf.timed("lastUpdated", () => getCollectionLastUpdated(userId)),
      perf.timed("shoppingRollup", () => loadShoppingRollup(userId, undefined, store)),
    ]);
    const ready = null;
    const arrivals = null;

    // One availability read for the Commitments card.
    // Fail soft, the same way src/app/commanders/page.tsx does: losing
    // availability must cost that card, never the page.
    const inUse = new Map<string, ReceiptCounts>();
    let commitments: Commitments | null = null;
    try {
      // No narrowing: the whole-user vantage, as /collection already takes.
      const availability = await perf.timed("availability", () => loadAvailability(userId));
      commitments = commitmentFigures(availability.values());
    } catch (error) {
      reportSurvived("home.availability", error);
      // Both consumers render nothing rather than a zero, which would be a claim.
      // A fallback, so this render is served and not cached (see soft-failure.ts).
      recordSoftFailure();
    }

    return {
      value: { firstRun: false, aboutSeen: seen, stats, lastUpdated, ready, inUse, decks, commitments, shopping, arrivals },
      store: true,
    };
  }, env);
  // THE PER-REQUEST READS, ALL STARTED HERE and awaited where each is drawn. None needs another's answer, and one after
  // another they were half of Home's time (about 430 of 851 ms in one staging load, 2026-12-22). `perRequest` answers a failure for
  // each, so none can reject while another is awaited. Each is called straight in this body, never from a function, so the
  // cached load above can never reach one: `check:list-cache` holds that for the modules in `PER_REQUEST_READS`.
  const perRequest = <T, F>(label: string, read: Promise<T>, failed: (error: unknown) => F): Promise<T | F> =>
    perf.timed(label, async () => {
      try {
        return await read;
      } catch (error) {
        // not a fallback: the read runs after the cached load and is never stored, and `failed` says what its place draws.
        return failed(error);
      }
    });
  // The welcome-credits strip (welcome credits D2, PR 2): read per request, after the cached load and never stored,
  // beside the chip's read in the shell, because neither `credit_grants` nor `model_calls` moves the reader's stamp. A
  // failed read draws no strip. Its sheet's list reads nothing more: it is judged on the deck list the payload holds.
  const welcomeRead = perRequest("welcome", Promise.all([readWelcomeState(userId, env, now), readFreeAllowance(userId)])
    .then(([state, free]): WelcomeFacts | null => stripFacts(state, now, free)), (error) => {
    // not a fallback: this read runs after the cached load and is never stored, so nothing stale can be kept.
    console.error("home: the welcome credits could not be read", error instanceof Error ? error.message : "");
    return null;
  });
  // Rule 0's `Tonight's table` (plan decision 1): read per request after the cached load, never stored, so a reseat,
  // a rename and an expiry show on the next request. A failed read draws no card. Awaited
  // before the first-run return: a reader with no cards and no decks can still sit at a table, their seat waiting.
  const tablesRead = perRequest("tables", loadHomeTables(userId), (error) => {
    // not a fallback: this read runs after the cached load and is never stored, so nothing stale can be kept.
    console.error("home: tonight's table could not be read", error);
    return [];
  });
  // The log reminder (2b): games the reader played at a friends table and has not logged, read per request for the same
  // reason. A failed read draws no card.
  const logGamesRead = perRequest("logGames", loadHomeLogGames(userId), (error) => {
    recordSoftFailure();
    console.error("home: the log reminder could not be read", error);
    return [];
  });
  // Friends on Home (Social R3 addendum, readiness gap 1): read per request, outside the cached payload, because a
  // friend's rename, a link made or revoked and a link's expiry move nothing its key carries. A failed read draws no
  // section, as a failed Commitments read draws no card. Awaited before the first-run return, so the checklist's Friends
  // row (Discovery R3·3) draws from the same read, and a failed read draws no row there either.
  const friendsRead = perRequest("friends", loadHomeFriends(userId, now), (error) => {
    // not a fallback: this read runs after the cached load and is never stored, so nothing stale can be kept.
    console.error("home: the friends section could not be read", error);
    return null;
  });
  // Add a friend opens /friends' chooser (addendum G4), which shows the reader's invite count. Read
  // per request like the rest of the section; a count that cannot be read draws Add a friend as a plain link, as
  // /friends does.
  const invitesRead = perRequest("invites", loadInviteCount(userId, now), (error) => {
    // not a fallback: read after the cached load and never stored.
    console.warn("[invites] count unreadable; drawing Home's Add a friend without it", error instanceof Error ? error.message : "");
    return null;
  });
  // Whether the signature card was asked for already (avatar handoff 20): `ask`, below.
  const faceDoneRead = perRequest("facePrompt", facePromptDone(userId), (error) => {
    // not a fallback: read after the cached load and never stored.
    console.warn("[signature] ask flag unreadable; asking nothing", error instanceof Error ? error.message : "");
    return null;
  });
  // The Home feed (menu and Home PR 6), read per request after the cached load and never stored: a new feed item moves no
  // data stamp. A failed read draws no feed. The visit's
  // writes (the seen cursor, the trade-match notice) run after the response, on first run too, since a first-run
  // Home is still a Home visit and its badge clears there.
  // The reader's store: a price drop's press goes there (the drops read are that store's).
  const feedRead = data.firstRun ? null : perRequest("feed", loadHomeFeed(userId, env, now, undefined, store), (error) => {
    // not a fallback: this read runs after the cached load and is never stored, so nothing stale can be kept.
    console.error("home: the feed could not be read", error instanceof Error ? error.message : "");
    return "failed" as const;
  });
  // Its own read: a failure draws the feed without the group, never no feed.
  const dropsRead = data.firstRun ? null : perRequest("drops", loadUpcomingDrops(userId, now), (error) => {
    console.error("home: the upcoming drops could not be read", error instanceof Error ? error.message : "");
    recordSoftFailure();
    return [];
  });
  // The card-shop tester's note: read per request, outside the cached payload, because a flyer group's membership moves
  // no data stamp (a cached answer could not see a reader added after the entry was stored). Spending it as it opens
  // does retire the cache, through the `user_prefs` stamp trigger. A failed read draws no note.
  // An admin's `?preview=tester-note` shows it on demand, without reading or spending the due state and without the
  // tour lead-in (so the button only closes).
  const asked = (await searchParams)?.[TESTER_NOTE_PREVIEW.param];
  const notePreview = testerNotePreviewRequested(userId, asked);
  const noteRead = notePreview ? null : perRequest("testerNote", testerNoteDue(userId), () => {
    recordSoftFailure();
    return null;
  });
  // Earn free credits (reward credits), and the launch note: per request too, since a credit earned, a tool run and a day
  // passing move no data stamp. Neither draws on a first run. A failed read draws nothing.
  const launchPreview = launchNotePreviewRequested(userId, asked);
  const launchRead = data.firstRun ? null : perRequest("launchNote", readLaunchNote(userId, now, launchPreview), (error) => {
    reportSurvived("home.launch-note", error);
    recordSoftFailure();
    return null;
  });
  // The card about the newest big feature (`/new`), for a reader who was here before it and has not opened or closed it: decided from
  // the cached seen ids and this request's switches, and the account's age is read only while one is waiting. A failed read draws none.
  const newPost = data.firstRun ? null : homePost(env, data.aboutSeen);
  const newPostRead = newPost && perRequest("featurePost", hereBefore(userId, newPost), (error) => {
    reportSurvived("home.feature-post", error);
    recordSoftFailure();
    return false;
  });
  const rewardsRead = data.firstRun ? null : perRequest("rewards", readRewardsState(userId, env, now), (error) => {
    reportSurvived("home.rewards", error);
    recordSoftFailure();
    return null;
  });

  const [welcome, homeTables, homeLogGames, homeFriends, inviteCount, faceDone] = await Promise.all([
    welcomeRead, tablesRead, logGamesRead, friendsRead, invitesRead, faceDoneRead,
  ]);
  const welcomeSheet = welcome && welcome.lot !== "usedUp"
    ? welcomeSheetFor(env, data.firstRun ? { cards: 0, decks: [] } : { cards: data.stats.uniqueCards, decks: data.decks })
    : null;
  // The tour's Credits stop is decided here, once per run: only while the strip draws a `Where they work` to point at.
  const tourCredits = tourCreditsFor(welcomeSheet);

  // About's lines (About visual PR 6b), decided per request from the cached seen state and THIS request's resolved
  // switches (env and `flag_overrides`), so a unit switched off for the reader never reaches the banner.
  // The Commander rules change rides it first (rules history H1), one line per rules version.
  const about = data.aboutSeen ? withRulesLaunch(aboutLine(data.aboutSeen, visibleSections(env)), data.aboutSeen) : null;
  // The no-collection entry (S1, S12): step 1's ways group, and the dashboard's zero-card header for an account with
  // decks and no cards. Decided per request from the resolved switches, outside the cached payload.
  const invites = homeFriends ? inviteCount : null;
  // Asked once for a signature card (avatar handoff 20, calls 4 and 5). Decided per request
  // beside the friends read it draws from, never inside the cached payload: the face is a friends-table read the
  // stamp does not cover. The flag is `user_prefs`, so Skip, ✕ and a pick all move the stamp too. A failed friends read
  // asks nothing, as it draws no Friends row; a flag that cannot be read asks nothing either.
  const ask = homeFriends && faceDone !== null
    ? { face: homeFriends.you?.commander ?? null, name: homeFriends.you?.displayName ?? null, done: faceDone }
    : null;
  // The first-run row: to do until picked or skipped, and once picked it stays, done. The strip: no face and never
  // asked, past first run (a profile made before the checklist asked, or an import before a collection).
  const places = faceAskPlaces(ask && { hasFace: ask.face !== null, done: ask.done });
  const signatureRow = ask && places.row ? <SignatureRow face={ask.face} name={ask.name} /> : null;
  const signatureStrip = ask && places.strip ? <SignatureStrip name={ask.name} /> : null;

  const [served, drops] = await Promise.all([feedRead, dropsRead]);
  let feedFailed = served === "failed";
  let feed: HomeFeed | null = null;
  try {
    feed = served && served !== "failed" ? withUpcoming(served, drops ?? []) : null;
  } catch (error) {
    reportSurvived("home.feed-draw", error);
    feedFailed = true;
    // not a fallback: this runs after the cached load and is never stored, so nothing stale can be kept.
    console.error("home: the feed could not be drawn", error instanceof Error ? error.message : "");
  }
  // A trade match's Ask opens its spares sheet over Home (product call 8): the cards it can open and their prices, read
  // per request beside the feed. `askable` is spare requests on for this reader; without it nothing is read.
  const tradeAsk = feed?.chosen
    ? await loadTradeAsk(
        [...(feed.lead ? [feed.lead] : []), ...feed.items]
          .flatMap((i) => (i.kind === "trade-match" && i.askable && i.card && i.friend ? [{ oracleId: i.card.oracleId, name: i.card.name, imageUri: i.card.image }] : [])),
        store,
      )
    : null;
  // Not after a failed read: the cursor would clear items that were never drawn.
  if (!feedFailed) after(homeFeedAfter(userId, env, now));
  // Push (plan `2026-10-22-push.md`, PR 5): with this reader's PUSH_ENABLED on (`pushEnabled`;
  // `pushAvailable` would bring key parsing onto the cached page's path, which `list-cache-tables` refuses), a push's landing opens its card and the
  // visit closes every delivered notification (D4: opening Home closes them all), but only when the visit also marks the
  // feed seen (not after a failed read). An item written after this request began, whose push landed before the page
  // mounted, can be closed while still unseen: its row stays in the feed and on the badge until the next visit.
  const push = pushEnabled(env) && !feedFailed;
  // This server visit's own token, outside the cached payload: a Home restored by Back runs the client again with the
  // SAME token, and closes nothing, because no fresh visit marked anything seen (`PushLanding`).
  const pushVisit = push ? randomUUID() : null;

  const noteDue = await noteRead;
  const testerNote = notePreview || noteDue === true;
  let noteJustDue = false;
  // A shop sign-up lands here straight from sign-up, often before the `user.created` webhook has joined it to its
  // flyer's group, so the note was not due yet and showed only on a later visit. On a first run with no note due, the
  // webhook's idempotent spend runs here too (`ensureSenderProfile`, which asks Clerk only for an account with no profile
  // yet), and the note is read again live: whichever request spent (this one, a render racing it, or the webhook), a note
  // due now gets one redirect to the same URL, so the next request's proxy snapshots the group's switches (the spend
  // that joined the group already retired the old snapshot) and draws the note. It cannot loop: that request finds the
  // note due and never comes here. Home imports nothing from the switch snapshot: it is a cached page's path.
  if (noteDue === false && data.firstRun) {
    try {
      await ensureSenderProfile(userId, { onlyNew: true });
      noteJustDue = await testerNoteDue(userId);
    } catch (error) {
      reportSurvived("home.sender-profile", error);
      recordSoftFailure();
    }
  }
  if (noteJustDue) {
    const query = (await searchParams) ?? {};
    const qs = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v === undefined ? [] : Array.isArray(v) ? v.map((x) => [k, x] as [string, string]) : [[k, v] as [string, string]]))).toString();
    redirect(qs ? `/?${qs}` : "/");
  }

  if (data.firstRun) {
    // The Choose your news row's boxes (`loadFeedOffer`), read per request on a first run only: a failed read leaves
    // the row the link to Settings, and is recorded so the page cache does not keep that fallback.
    const newsOffer = await loadFeedOffer(userId, env).catch((error: unknown) => {
      reportSurvived("home.news-offer", error);
      console.error("home: the news offer could not be read", error instanceof Error ? error.message : "");
      recordSoftFailure();
      return null;
    });
    const firstRun = (
      <FirstRunChecklist
        about={about}
        welcome={welcome && <WelcomeStrip facts={welcome} sheet={welcomeSheet} place="first-run" afterAbout={about !== null} />}
        friends={homeFriends && { friends: homeFriends.friends, links: homeFriends.links, now: now.toISOString(), invites, friendLinks: true }}
        signature={signatureRow}
        store={chosenStore}
        tables={
          <>
            <HomeTrackerCard marker={playMarker(userId)} show="live" />
            {homeTables.map((t) => <HomeTableCard key={t.tableId} table={t} now={now} />)}
            {homeLogGames.length > 0 ? <HomeLogCard games={homeLogGames} now={now} /> : null}
          </>
        }
        tracker={<HomeTrackerCard marker={playMarker(userId)} show="idle" hideIdle={homeTables.some((t) => t.podId !== null)} />}
        tour={data.tourDue}
        tourCredits={tourCredits}
        news
        newsOffer={newsOffer}
        commandersPlace
      />
    );
    // No feed provider on a first run, so a landing opens nothing here; it still strips the address and closes what was
    // delivered, since this visit marks the feed seen too.
    const body = testerNote ? <>{firstRun}<TesterNote key={notePreview ? "preview" : "due"} tourDue={!notePreview && data.tourDue} preview={notePreview} /></> : firstRun;
    // Only for the feedback row's link on /credits, whose list a first-run reader sees too.
    const askedFor = (await searchParams)?.[FEEDBACK_PARAM] !== undefined && feedbackEnabled(env) ? <CheckInPrompt askedOnly /> : null;
    const landed = pushVisit ? <>{body}<PushLanding visit={pushVisit} /></> : body;
    return askedFor ? <>{landed}{askedFor}</> : landed;
  }

  // A precon pick's receipt (no-collection entry S5): read per request from the ledger, outside the cached payload,
  // and only when the address claims one. A failed read draws no strip.
  let receipt: PickReceipt | null = null;
  const claim = (await searchParams)?.[PICK_RECEIPT_PARAM];
  if (claim !== undefined) {
    try {
      receipt = await readPickReceipt(userId, claim);
    } catch (error) {
      reportSurvived("home.precon-receipt", error);
      // not a fallback: the receipt is an extra, and the dashboard below draws whether or not it was read.
      console.error("home: the precon receipt could not be read", error);
    }
  }

  const [rewards, launchNote, newPostDue] = await Promise.all([rewardsRead, launchRead, newPostRead]);
  const dashboard = (
    <Dashboard
      stats={data.stats}
      lastUpdated={data.lastUpdated}
      timeZone={await resolveZone()}
      ready={data.ready}
      inUse={data.inUse}
      decks={data.decks}
      commitments={data.commitments}
      shopping={data.shopping}
      arrivals={data.arrivals}
      about={about}
      feature={newPost && newPostDue ? { slug: newPost.slug, title: newPost.copy.title, line: newPost.copy.line, href: newsHref(newPost), art: newPost.art, cards: newPost.cards } : null}
      welcome={welcome && <WelcomeStrip facts={welcome} sheet={welcomeSheet} place={data.stats.uniqueCards > 0 ? "panel" : "dashboard"} />}
      searchUserId={userId}
      rewards={rewards && !rewards.hidden && data.stats.uniqueCards > 0 ? rewards.state : null}
      signature={signatureStrip}
      noCards={data.stats.uniqueCards === 0}
      feed={feed}
      archive={announcementsEnabled(env)}
      zone={await resolveZone()}
      tradeAsk={tradeAsk}
      pushVisit={pushVisit}
      commandersPlace
      tables={homeTables}
      logGames={homeLogGames}
      trackerMarker={playMarker(userId)}
      friends={homeFriends && { you: homeFriends.you, friends: homeFriends.friends, links: homeFriends.links, invites, friendLinks: true }}
      // One clock for the whole page, read on the server, so every relative
      // date below agrees.
      now={now.toISOString()}
    />
  );
  // On the dashboard the tour runs on the real app, and is never due: only asked for.
  const withReceipt = receipt ? <><PreconPickReceipt receipt={receipt} />{dashboard}</> : dashboard;
  // The tour taken again (R3·2, plan decision 6): `/?tour=1` starts it whatever `tour_seen_at` says; the client reads and
  // strips the parameter itself.
  // The check-in (flyer trial PR 6) asks for itself after the page settles: its due test is outside the cached payload.
  const tour = <HomeTour due={false} mode="dashboard" precons={false} credits={tourCredits} />;
  // Never due for the tour here, so the note's button reads "Close".
  const page = testerNote ? <>{withReceipt}<TesterNote key={notePreview ? "preview" : "due"} tourDue={false} preview={notePreview} /></>
    // One note a visit: the testers' first.
    : launchNote ? <>{withReceipt}<LaunchNoteOnHome key={launchPreview ? "preview" : "due"} {...launchNote} preview={launchPreview} /></> : withReceipt;
  // Drawing Home marks its news seen, so the next drawing takes the lead story away: only after a real absence, never a
  // glance at another app part way through reading it.
  const onReturn = <RefreshOnReturn deploymentId={process.env.VERCEL_DEPLOYMENT_ID ?? null} awayMs={HOME_AWAY_MS} />;
  return feedbackEnabled(env) ? <>{page}{tour}{onReturn}<CheckInPrompt quiet={testerNote || launchNote !== null} /></> : <>{page}{tour}{onReturn}</>;
}
