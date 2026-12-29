// /commanders/choose: Help me choose, a tab of the Commanders place (was /decks/new/choose; sub-project 8, PR 5b). One route, three moments, told apart
// by `v` (see `src/lib/intake/params.ts`):
//  - no `v`: the form, pre-filled from the URL (*Change answers* lands here; bare is *Start over*);
//  - `v=submit`: the retired GET submit. It lands on the form with its answers, never charging:
//    the submit is a Server Action now (`submitChoose`, rework plan PR 3), which starts the read;
//  - `v=results`: the results. The bar is drawn at once, and the search streams in under it;
//  - a results address with `h=1` is a past run opened from History (PR 3): the same page, dated and
//    read-only, its note in the read panel's place;
//  - `v=history`: the phone's History view (Help me choose history, PR 2). From `lg` (1024px) up History is a
//    column beside the form, so there the form draws as ever.
//
// Help me choose's switch is deleted (always on): the route always draws.
import { plainText } from "../../../../lib/decks/notes-body";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { CardDetailProvider } from "../../../../components/cards/card-detail-provider";
import { ChooseResults, HeldResults, ResultsSkeleton } from "../../../../components/intake/choose-results";
import { ChooseHeader, RESULTS_COLUMN } from "../../../../components/intake/choose-header";
import { ChooseFormPage } from "../../../../components/intake/choose-form-page";
import { ChooseHistory } from "../../../../components/intake/choose-history";
import { HistoryLink } from "../../../../components/intake/history-link";
import { IntakeForm } from "../../../../components/intake/intake-form";
import { ChooseIntro } from "../../../../components/intake/choose-intro";
import { readChooseIntroSeen } from "../../../../lib/intake/intro-seen";
import { loadChooseIntroArt } from "../../../../lib/intake/intro-art";
import { ReadAsBar } from "../../../../components/intake/read-as-bar";
import { SearchFailed } from "../../../../components/intake/search-failed";
import { requireUserId } from "../../../../lib/auth";
import { helpMeChooseCopy as copy } from "../../../../lib/copy/help-me-choose";
import { helpMeChooseHistoryCopy as historyCopy } from "../../../../lib/copy/help-me-choose-history";
import { loadChooseHistory, loadPastRead } from "../../../../lib/intake/history-read";
import { choosePath } from "../../../../lib/commanders/place-paths";
import { requestFlags } from "../../../../lib/flags/request";
import { readerStoreForPage } from "../../../../lib/stores/preference";
import type { Store } from "../../../../lib/stores/rows";
import { answersOf, parseLiveParams, serializeChooseParams, type ChooseParams } from "../../../../lib/intake/params";
import { answerChips, figureCount } from "../../../../lib/intake/present";
import { isAnyOf } from "../../../../lib/intake/rank";
import { buysCard } from "../../../../lib/intake/buys-card";
import { loadCardChip, loadResultsPage } from "../../../../lib/intake/rows";
import { loadIntakeThemes } from "../../../../lib/intake/search";
import { loadCommanderPrintings } from "../../../../lib/sets/printed-in-read";
import { BUSY_PARAM, formTarget, FORM_PARAM, PAST_PARAM, REPEAT_PARAM } from "../../../../lib/intake/submit";
import { GonePicks, PastRunMeta, PastRunNote, PastWontOpen } from "../../../../components/intake/past-run";
import { completePastDeckNames, loadGonePicks } from "../../../../lib/intake/past-run";
import { withPayments } from "../../../../lib/payments/flag";
import { toStanding } from "../../../../lib/intake/standing";
import { DimWhileReading, ReadAnnouncer, ReadPanel, ReadScope } from "../../../../components/intake/read-panel";
import { phaseOf } from "../../../../lib/intake/read-phase";
import { loadTheRead, type TheReadState } from "../../../../lib/intake/run-store";
import { loadReadDecks } from "../../../../lib/intake/the-read-load";
import { shortName, type ReadPicks } from "../../../../lib/intake/the-read";
import { readAllowance } from "../../../../lib/model/allowance";
import { pageLanding } from "../../../../lib/discovery/page-landing";
import { TOOL_PARAM } from "../../../../lib/discovery/tool-param";
import { ToolLandingMount } from "../../../../components/discovery/tool-landing-mount";
import { reportSurvived } from "../../../../lib/sentry/survived";

// *Show 12 more* and an open tab's older figures action post here. The figures themselves have their own route and limit
// (`/api/choose-figures`). Card details opens here too, and Find a cut's work runs on past its answer (`FITS_CUT_DEADLINE_MS`, 150 s).
export const maxDuration = 300;

/** The title's id on a past run, which `PastRunMeta` moves focus to when the run opens. */
const PAST_TITLE_ID = "past-run-title";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function toSearchParams(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) {
    const first = Array.isArray(v) ? v[0] : v;
    if (first !== undefined) sp.set(k, first);
  }
  return sp;
}

export default async function ChoosePage({ searchParams }: { searchParams: SearchParams }) {
  // The reader first: the switches are theirs (`requestFlags`).
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  const store = await readerStoreForPage(userId);
  // On the Commanders place the strip is the way out, so the form draws no "back to New deck" link.
  const chooseAt = choosePath(true);
  const rawQuery = await searchParams;
  const sp = toSearchParams(rawQuery);
  const p = parseLiveParams(sp);

  // Outside any try: `redirect` throws, and a catch would swallow it.
  if (sp.get("v") === "submit") redirect(formTarget(chooseAt, p));

  // The labels only: nothing on this route builds the card-name index any more.
  // The form needs the vocabulary to draw its picker, and fails without it. The results only name
  // themes with it: a failed read there draws each theme by its slug rather than taking the page
  // down above the results' own recovery (*Search failed*, with Retry).
  const themes = p.results ? await loadIntakeThemes().catch((error) => {
    reportSurvived("choose.themes", error);
    return [];
  }) : await loadIntakeThemes();
  // The Sets answer's list, and its names on the results: a decoration either way, so a failed
  // read draws codes rather than taking the page down.
  const sets = await loadCommanderPrintings().then((x) => x.sets).catch((error) => {
    reportSurvived("choose.sets", error);
    return [];
  });

  // Try it's landing (discovery R2·3; R12, G29): `?tool=help-me-choose` haloes the intro panel while it is open; anything
  // else, and any `?tool=` on the results (which draw no target), is stripped. Read from the raw query: `toSearchParams`
  // keeps a repeated parameter's first value.
  const { landing: asked, request } = pageLanding(rawQuery[TOOL_PARAM], env, "help-me-choose");

  if (!p.results) {
    // The press's credit standing (F7). A failed read draws the plain button: the submit re-checks.
    const now = new Date();
    // The runs are a decoration beside the form: a failed read draws History's own retry, never a broken form.
    // History is read FIRST: its read refunds abandoned reads, and an allowance read beside it could
    // count a credit the list has just returned, leaving the form saying nothing is left.
    const history = await loadChooseHistory(userId, { path: chooseAt, now }).catch((error) => {
      reportSurvived("choose.history", error);
      return null;
    });
    const allowance = await readAllowance(userId, now, "intake").then((a) => withPayments(a, env)).catch((error) => {
      reportSurvived("choose.allowance", error);
      return null;
    });
    const historyView = sp.get("v") === "history";
    // The intro (Help me choose intro, G1/G2): open until the reader has run the tool or pressed Hide. A failed
    // read of the mark draws it open; a failed art read draws the example without art.
    const [introSeen, introArt] = await Promise.all([
      readChooseIntroSeen(userId).catch((error) => {
        reportSurvived("choose.intro-seen", error);
        return null;
      }),
      loadChooseIntroArt().catch((error) => {
        reportSurvived("choose.intro-art", error);
        return null;
      }),
    ]);
    const standing = allowance && toStanding(allowance, now);
    // Folded (after the first run, or Hide), the intro is no target: the landing is the top of the page, no halo, and
    // the moment is left unspent (R12-C5).
    const landing = asked && introSeen !== null ? { ...asked, target: null } : asked;
    return (
      <ChooseFormPage>
      <div className="flex flex-col pb-[24px] md:px-[40px] md:pb-[48px]">
        <ToolLandingMount landing={landing} request={request} />
        <div className="md:mx-auto md:w-full md:max-w-[1100px] lg:flex lg:items-start lg:justify-center lg:gap-[40px]">
          <div className={`min-w-0 md:w-[680px] md:max-w-full md:shrink ${historyView ? "hidden lg:block" : ""}`}>
            <ChooseHeader
              title={copy.intake.title}
              sub={copy.intake.sub}
              subPhone={copy.intake.subPhone}
              centered
              trailing={<HistoryLink href={`${chooseAt}?v=history`} label={historyCopy.link} />}
            />
            <ChooseIntro key={introSeen === null ? "open" : "seen"} initiallyOpen={introSeen === null} art={introArt} daily={standing && !standing.paused ? standing.limit : null} weekly={standing?.weekly ?? false} />
            <IntakeForm themes={themes} sets={sets} initial={p} standing={standing} />
          </div>
          <aside className="hidden lg:sticky lg:top-[24px] lg:mt-[34px] lg:block lg:w-[320px] lg:shrink-0 min-[1100px]:w-[380px]">
            <ChooseHistory initial={history} layout="column" />
          </aside>
          {historyView ? (
            <div className="lg:hidden">
              <HistoryLink href={chooseAt} label={historyCopy.back} back />
              <ChooseHistory initial={history} layout="view" />
            </div>
          ) : null}
        </div>
      </div>
      </ChooseFormPage>
    );
  }

  const themeLabels = Object.fromEntries(themes.map((t) => [t.slug, t.label]));
  // A decoration, read outside the results' own recovery: a failure here draws the page without the
  // card's chip rather than taking the whole route down before *Search failed* could offer a retry.
  // Three decorations, none of which may take the page down: the card's chip, the read `r` names,
  // and the credit standing its panel's line says.
  const words = p.words.trim();
  const now = new Date();
  const openedFromHistory = !!words && !!p.readId && sp.get(PAST_PARAM) === "1";
  const [card, [served, allowance, pastAt]] = await Promise.all([
    // `undefined` when the read failed, which says nothing about the card; `null` when it is no card.
    p.card ? loadCardChip(userId, p.card, store).catch((error) => {
      reportSurvived("choose.card", error);
      return undefined;
    }) : null,
    // The standing is read AFTER the read's state: reading the state can reap an abandoned read and
    // refund its credit, and a standing read beside it could count the credit the panel says came back.
    (async () => {
      // A run opened from History is read with its date; a run that is not the player's reads as none.
      if (openedFromHistory) {
        const past = await loadPastRead(p.readId!, userId, now).catch((error) => {
          reportSurvived("choose.past-read", error);
          return null;
        });
        return [past?.state ?? ({ kind: "none" } as TheReadState), null, past?.at ?? null] as const;
      }
      // A failed read of the read's state draws it as running: the panel then asks again itself.
      const state = words && p.readId
        ? await loadTheRead(p.readId, userId, now).catch((error): TheReadState => {
          reportSurvived("choose.read-state", error);
          return { kind: "pending", phase: null };
        })
        : null;
      return [state, words ? await readAllowance(userId, now, "intake").then((a) => withPayments(a, env)).catch((error) => {
        reportSurvived("choose.allowance", error);
        return null;
      }) : null, null] as const;
    })(),
  ]);
  // A past run is one that settled with an answer; a run still in flight opens as the live page, and one
  // that is gone, another player's or failed will not open.
  const isPast = openedFromHistory && pastAt !== null && (served?.kind === "done" || served?.kind === "nothing");
  if (openedFromHistory && !isPast && served?.kind !== "pending") {
    return (
      <div className="flex flex-col">
        <ToolLandingMount landing={null} request={request} />
        <ChooseHeader
          back={{ href: `${chooseAt}?v=history`, label: historyCopy.past.back }}
          title={copy.results.title}
          sub={copy.results.sub}
          subPhone={copy.results.subPhone}
        />
        <div className={RESULTS_COLUMN}>
          <PastWontOpen historyHref={`${chooseAt}?v=history`} />
        </div>
      </div>
    );
  }
  // A done read orders the results, and its reasons name the player's decks by their commanders.
  const picks: ReadPicks | null = served?.kind === "done" ? served.result : null;
  const decks = picks ? await loadReadDecks(userId).catch((error) => {
    reportSurvived("choose.read-decks", error);
    return null;
  }) : null;
  const deckNames: Record<string, string> = Object.fromEntries((decks ?? []).map((d) => [d.commanderOracleId, shortName(d.commander)]));
  // A past run's reasons name decks the read listed THEN: see `completePastDeckNames`.
  let deckLookupFailed = isPast && picks !== null && decks === null;
  if (isPast && picks && !deckLookupFailed) deckLookupFailed = !(await completePastDeckNames(userId, picks, deckNames, shortName));
  const setNames = new Map(sets.map((s) => [s.code, s.name]));
  const labels = {
    theme: (slug: string) => themeLabels[slug] ?? slug,
    card: card?.name ?? null,
    set: (code: string) => setNames.get(code) ?? code.toUpperCase(),
  };
  // A change of answers is a new ask: it carries neither the read nor its marks.
  const changeHref = `${chooseAt}${serializeChooseParams({ ...p, notUsed: [], readId: null, results: false })}`;
  // The form's own submit started this read: the free list was never on screen, and an inaccurate
  // list replaced moments later reads as a bug. While the read is pending the results' loading
  // state stands in for it; a settled read (or a failed one) draws the list as ever.
  const holdList = !!words && !isPast && sp.get(FORM_PARAM) === "1" && served?.kind === "pending";
  const panel = words && !isPast ? (
    <ReadPanel
      key={served?.kind ?? "unread"}
      readId={p.readId}
      served={served}
      standing={allowance && toStanding(allowance, now)}
      params={p}
      changeHref={changeHref}
      repeat={sp.get(REPEAT_PARAM) === "1"}
      busy={sp.get(BUSY_PARAM) === "1"}
      hasDecks={decks === null ? null : decks.length > 0}
    />
  ) : null;
  // A past run that found nothing keeps today's empty panel, with its stored pool and no credit line.
  const nothingPanel = isPast && served?.kind === "nothing" ? (
    <ReadPanel key="past-nothing" readId={p.readId} served={served} standing={null} params={p} changeHref={changeHref} repeat={false} busy={false} hasDecks={null} />
  ) : null;
  const queryString = serializeChooseParams(p).slice(1);
  // What the Suspense is keyed on: the answers, not the read. A retry's address carries a new `r`
  // but asks for the same commanders, and a new key would swap the list the player is looking at
  // for the loading state. A change of answers changes this, and starts the loading state as ever.
  const resultsKey = serializeChooseParams({ ...p, readId: null }).slice(1);
  const ranking = [...p.themes.map(labels.theme), ...(card ? [card.name] : [])];
  // Said as the order line will say it: any of with no card ranks by the best-fitting theme.
  const by = isAnyOf(p) && !card
    ? copy.results.loadingBy.bestTheme
    : ranking.length === 0 ? copy.results.loadingBy.owned : ranking.length === 1 ? ranking[0] : copy.results.loadingBy.all;

  return (
    <CardDetailProvider>
      <div className="flex flex-col">
        <ToolLandingMount landing={null} request={request} />
        <ChooseHeader
          back={isPast ? { href: `${chooseAt}?v=history`, label: historyCopy.past.back } : { href: changeHref, label: copy.results.back }}
          title={copy.results.title}
          sub={copy.results.sub}
          subPhone={copy.results.subPhone}
          titleId={isPast ? PAST_TITLE_ID : undefined}
          meta={isPast && pastAt ? <PastRunMeta at={pastAt} titleId={PAST_TITLE_ID} /> : undefined}
        />
        <div className={RESULTS_COLUMN}>
          {/* Keyed on the read: a new read (Try again) starts silent, while the refresh that draws
              this read settled keeps what it just announced. */}
          {words && !isPast && <ReadAnnouncer key={p.readId ?? "unread"} />}
          {/* NOT keyed on the server's state: a remount here would remount the results' Suspense, and a
              settled read would flash its loading skeleton again. The scope adopts the new state in
              place; the panel (above) and the results list (in `Results`) are keyed on it instead. */}
          <ReadScope initial={words ? phaseOf(served) : null}>
          <ReadAsBar
            chips={answerChips(p, labels)}
            words={plainText(words)}
            offer={isPast && served?.kind === "nothing" ? nothingPanel : panel}
            card={card ?? null}
            changeHref={changeHref}
            startOverHref={chooseAt}
          />
          <DimWhileReading hold={holdList}>
          <Suspense
            key={resultsKey}
            fallback={isPast ? <><PastRunNote nothing={served?.kind === "nothing"} aged={null} /><ResultsSkeleton by={by} reasons={picks !== null || holdList} figures={figureCount(p)} /></> : <ResultsSkeleton by={by} reasons={picks !== null || holdList} figures={figureCount(p)} />}
          >
            <Results
              userId={userId}
              store={store}
              params={p}
              themeLabels={themeLabels}
              cardName={card?.name ?? null}
              // The chip's own reading, for rows whose figures are still counting (4e on every row).
              cardUnpriced={!!card && buysCard(card) && card.price.kind !== "priced"}
              queryString={queryString}
              changeHref={changeHref}
              picks={picks}
              deckNames={deckNames}
              hold={holdList ? by : null}
              past={isPast ? { nothing: served?.kind === "nothing", picks: picks?.picks.length ?? 0, at: pastAt as string, deckLookupFailed } : null}
            />
          </Suspense>
          </DimWhileReading>
          </ReadScope>
        </div>
      </div>
    </CardDetailProvider>
  );
}

/** The search, streamed under the bar. A failure is the search-failed state, never the error page. */
async function Results({
  userId,
  store,
  params,
  themeLabels,
  cardName,
  cardUnpriced,
  queryString,
  changeHref,
  picks,
  deckNames,
  hold,
  past,
}: {
  userId: string;
  store: Store;
  params: ChooseParams;
  themeLabels: Record<string, string>;
  cardName: string | null;
  cardUnpriced: boolean;
  queryString: string;
  changeHref: string;
  picks: ReadPicks | null;
  deckNames: Record<string, string>;
  /** Non-null while the form's read is pending: the order line to name, and no rows to draw. */
  hold: string | null;
  /** A run opened from History: its note, the picks that went, and a line for a deleted deck's reason. */
  past: { nothing: boolean; picks: number; at: string; deckLookupFailed: boolean } | null;
}) {
  let page;
  try {
    page = await loadResultsPage(userId, store, answersOf(params), 0, picks);
  } catch (error) {
    // Next's own control flow (a bailout, a redirect) passes through untouched.
    unstable_rethrow(error);
    reportSurvived("choose.search", error);
    console.error("help me choose: search failed", error);
    return <SearchFailed changeHref={changeHref} />;
  }
  // The search still runs, for the pool the read's first step names; its rows wait for the read.
  if (hold !== null) return <HeldResults total={page.total} by={hold} figures={figureCount(params)} />;
  // The picks that went since the run: a decoration, so a failed read draws the run without the group.
  const gone = past ? await loadGonePicks(userId, page.gone, new Date(past.at), store).catch((error) => {
    reportSurvived("choose.gone-picks", error);
    return [];
  }) : [];
  const results = (
    <ChooseResults
      // A settled read re-orders the list: a fresh list, mounted inside the Suspense that already
      // shows the old one, so the swap needs no loading skeleton.
      key={picks ? "read" : "free"}
      page={page}
      params={params}
      themeLabels={themeLabels}
      cardName={cardName}
      cardUnpriced={cardUnpriced}
      queryString={queryString}
      changeHref={changeHref}
      deckNames={deckNames}
      pastRun={past !== null}
      pastReasons={past !== null && !past.deckLookupFailed}
      gone={gone.length > 0 ? <GonePicks picks={gone} /> : null}
    />
  );
  if (!past) return results;
  // A pick hidden since the run is neither open nor gone: it leaves the count it would have joined.
  const shownPicks = past.picks - page.hiddenPicks;
  return (
    <>
      <PastRunNote nothing={past.nothing} aged={page.gone.length > 0 ? { open: shownPicks - page.gone.length, picks: shownPicks } : null} />
      {results}
    </>
  );
}
