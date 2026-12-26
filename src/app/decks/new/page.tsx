// /decks/new — two doors: pre-filled (when ?commander= is valid) or picker.
// §Create — Pre-filled / §Create — Picker
import { requireUserId } from "../../../lib/auth";
import { loadPreFilledCommander } from "../../../lib/decks/pre-filled-commander";
import { listOwnedLegalCommanders } from "../../../lib/decks/read";
import { loadPartnerChoices } from "../../../lib/decks/partner-choices";
import { captureServerError } from "../../../lib/sentry/capture";
import { parseSelectParam, sanitizeSelection } from "../../../lib/decks/selection-param";
import { commanderPageHref, loadSelectedPicks } from "../../../lib/decks/selected-picks";
import { CreatePreFilled } from "../../../components/decks/create-pre-filled";
import { CreatePicker } from "../../../components/decks/create-picker";
import { hasListableRun } from "../../../lib/intake/history-read";
import { MAX_THEMES } from "../../../lib/intake/answers";
import { handOffFrom, handOffSets, pastFrom, resultsHref } from "../../../lib/intake/hand-off";
import { hasAnswerRows, loadHandOffAnswers } from "../../../lib/intake/hand-off-load";
import { serializeChooseParams } from "../../../lib/intake/params";
import { loadIntakeCatalog } from "../../../lib/intake/search";
import { choosePath } from "../../../lib/commanders/place-paths";
import { requestFlags } from "../../../lib/flags/request";
import { readerStoreForPage } from "../../../lib/stores/preference";
import { loadGuidedOffer } from "../../../lib/guided/offer";
import { preconUpgradeEnabled } from "../../../lib/precons/upgrade/flag";
import { reportSurvived } from "../../../lib/sentry/survived";
import { strategyIdeasEnabled } from "../../../lib/commander-strategies/flag";
import { readStrategyToBuild } from "../../../lib/commander-strategies/read";

// The guided build's run (createDeck's `after()`) lives under this page's limit: two upgrade calls and the Overview's deadline
// fit under it (`src/lib/guided/limits.test.ts` pins the arithmetic).
export const maxDuration = 300;

export default async function NewDeckPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const userId = await requireUserId();
  const raw = await searchParams;
  const commanderParam = typeof raw.commander === "string" ? raw.commander : undefined;
  const select = raw.select;
  const chooseAt = choosePath(true);

  // Pre-filled door: validate the ?commander= param server-side, and draw the copy the
  // reader owns. Both live in `loadPreFilledCommander` so they can be tested — a route
  // module cannot be, and reverting the resolution here was invisible to the suite.
  if (commanderParam) {
    const commander = await loadPreFilledCommander(userId, commanderParam);
    if (commander) {
      // A Help me choose result's press carries the results' own params beside `commander`.
      const asked = handOffFrom(searchParamsOf(raw));
      const answers = asked ? await loadHandOffAnswers(userId, await readerStoreForPage(userId), commander.oracleId, asked) : null;
      // The sets the create (and the Bracket row's trial) fill toward: the picked ones plus any
      // the typed words name. A failed catalog read is the picked sets alone.
      const fillSets = asked && answers
        ? handOffSets(
          answers.sets.map((s) => s.code),
          asked.words,
          asked.words.trim() === "" ? null : await loadIntakeCatalog().then((c) => c.index).catch((error) => {
            reportSurvived("new-deck.words-index", error);
            return null;
          }),
        )
        : [];
      const handOff = asked && answers ? {
        answers,
        create: {
          // The first eight, which `createDeck` bounds at: they write the brief and choose the fill's
          // build (engine plan A4b). The block still lists every theme the player asked for.
          themes: answers.themes.slice(0, MAX_THEMES).map((t) => t.label),
          themeJoin: answers.themeJoin,
          // The picked sets and those the words name, at most eight (`handOffSets`): they word the
          // brief and rank the owned cards the fill takes first.
          sets: fillSets,
          pool: answers.pool,
          // A card whose read failed is still the answer: `createDeck` checks it against the catalog.
          cardOracleId: answers.card?.oracleId ?? (answers.cardUnread ? asked.card : null),
          budgetDollars: answers.budgetDollars,
          bracket: answers.bracket,
          // No screen asks for a bracket buy: the free build lands where the player's cards reach.
          bracketBuys: false,
        },
        resultsHref: resultsHref(chooseAt, asked, pastFrom(searchParamsOf(raw))),
        changeHref: `${chooseAt}${serializeChooseParams({ ...asked, notUsed: [], readId: null, results: false })}`,
        drawBlock: hasAnswerRows(answers),
        words: asked.words,
        // The Bracket row reads what the deck reaches (bracket reach PR 3b) from 3 up.
        readReach: answers.bracket !== null && answers.bracket >= 3,
      } : undefined;
      // The picks the commander page carried, drawn with their art and whether they are owned (guided build, G9). A failed
      // read draws none: the create still places them (`createDeck` re-checks each id).
      // A strategy the commander page carried stands in for the picks: its cards are the ones every option keeps. One that can't be
      // read, or isn't this commander's, leaves the screen as it is without one.
      const strategyParam = typeof raw.strategy === "string" ? raw.strategy : "";
      const strategy = strategyParam === "" ? null : await requestFlags(userId)
        .then((env) => (strategyIdeasEnabled(env) ? readStrategyToBuild(commander.oracleId, strategyParam) : null))
        .catch((error) => {
          reportSurvived("new-deck.strategy", error);
          return null;
        });
      const selected = strategy ? sanitizeSelection(strategy.cardIds) : parseSelectParam(select);
      // The Guided row rides Upgrade's switch, decided for this reader; with it off, or the offer unreadable, the screen draws no row.
      // A commander that can pair draws New deck's partner slot, over the player's own partners and those to buy. A failed read
      // draws no slot.
      const [picks, commanderHref, guided, pairing] = await Promise.all([
        loadSelectedPicks(userId, selected).catch((error) => {
          reportSurvived("new-deck.picks", error);
          return [];
        }),
        selected.length > 0 ? commanderPageHref(userId, commander.oracleId) : null,
        requestFlags(userId).then((env) => (preconUpgradeEnabled(env) ? loadGuidedOffer(userId, [commander.oracleId], env) : null)).catch((error) => {
          reportSurvived("new-deck.guided-offer", error);
          return null;
        }),
        loadPartnerChoices(userId, { ...commander, name: commander.oracleName })
          .catch((err: unknown) => { captureServerError("deck.partner-list", err); return null; }),
      ]);
      return (
        <CreatePreFilled
          // A partner, its Guided offer and the typed words are this commander's: another `?commander=` or strategy starts over.
          key={strategy ? `${commander.oracleId}:${strategy.id}` : commander.oracleId}
          oracleId={commander.oracleId}
          name={commander.name}
          typeLine={commander.typeLine}
          colorIdentity={commander.colorIdentity}
          imageUri={commander.imageUri}
          // Shape-checked in the loader, legality-checked again in `createDeck`: this
          // page has no commander context until that read resolves, and the action has
          // to re-check whatever it is handed anyway.
          selectedOracleIds={selected}
          picks={picks}
          commanderHref={commanderHref}
          strategyName={strategy?.name ?? null}
          pairing={pairing}
          guided={guided}
          handOff={handOff}
        />
      );
    }
  }

  // Picker door: load all owned legal commanders.
  const [legalCommanders, pastRuns, guided] = await Promise.all([
    listOwnedLegalCommanders(userId),
    // The door's History link: only for a player with a run to list. A failed read draws the door without it.
    hasListableRun(userId).catch((error) => {
      reportSurvived("new-deck.history-door", error);
      return false;
    }),
    // Whether the build choice draws a Guided row (new deck build choice C5): the pre-filled door's gate, read with no
    // commander, so only the allowance is read. The picker reads each pick's strategies itself.
    requestFlags(userId).then((env) => (preconUpgradeEnabled(env) ? loadGuidedOffer(userId, [], env) : null)).catch((error) => {
      reportSurvived("new-deck.guided-offer", error);
      return null;
    }),
  ]);

  return <CreatePicker legalCommanders={legalCommanders} helpDoor pastRuns={pastRuns} preconDoor guided={guided} />;
}

/** The page's params as the URL carried them; a repeated key keeps its first value, as `URLSearchParams.get` does. */
function searchParamsOf(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) {
    const first = Array.isArray(v) ? v[0] : v;
    if (first !== undefined) sp.set(k, first);
  }
  return sp;
}
