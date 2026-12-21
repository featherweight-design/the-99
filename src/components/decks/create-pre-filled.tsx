"use client";

// §Create — Pre-filled (/decks/new?commander=…)
// Full-card display (desktop) / thumb (mobile) + name input + Create/Change buttons.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useEffect, useRef, useState, useTransition } from "react";
import { searchTagCards } from "../../app/cards/tag-actions";
import Link from "next/link";
import { commanderGradient } from "../../lib/cards/gradients";
import { WUBRG_COLOR } from "../../lib/collection/browse";
import { inWubrgOrder } from "../../lib/cards/colors";
import { createDeck } from "../../app/decks/actions";
import { colorLabel } from "../../lib/decks/format";
import { GhostButton, PrimaryButton } from "@/components/ui/button";
import { waiting as waitingMark } from "@/components/ui/pending-mark";
import { TextField } from "@/components/ui/text-field";
import { DECK_NAME_MAX } from "../../lib/decks/deck-name";
import { CommanderThumb, CARD_ART_RING } from "../ui/commander-thumb";
import {
  HandOffAnswersBlock, needsBracketChoice, type BracketChoice, type BracketReachState,
} from "../intake/hand-off-answers";
import { handOffBracketReach } from "../../app/decks/new/hand-off-actions";
import { fromMineBracket } from "../../lib/intake/hand-off-reach";
import { addPanelCopy, createPreFilledCopy, renameCopy, shortCommanderName } from "../../lib/copy/decks-builder";
import { helpMeChooseCopy } from "../../lib/copy/help-me-choose";
import type { CreateAnswers } from "../../lib/intake/answers";
import type { HandOffAnswers } from "../../lib/intake/hand-off-load";
import { PendingReporter } from "../shell/pending-reporter";
import { ArtLayer } from "../ui/art-layer";
import { BuildChoice } from "./build-choice";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import type { CreateBuildKind } from "../../lib/decks/build-kind";
import { carryIn } from "../../lib/guided/carry-in";
import { guidedChoice, GUIDED_READING, OFFER_SETTLE_MS, type GuidedChoice } from "../../lib/guided/choice";
import type { GuidedOffer } from "../../lib/guided/offer";
import type { GuidedPicks } from "../../lib/guided/run";
import { GuidedSheet } from "./guided/guided-sheet";
import { foldIntroForVisit, useCommanderRead } from "./guided/use-commander-read";
import { guidedOfferAction, hideGuidedIntroAction, readWordsAction } from "../../app/decks/guided-actions";
import type { WordsReadState } from "../../lib/words/state";
import type { SelectedPick } from "../../lib/decks/selected-picks";
import { SteadyLabel } from "../ui/steady-label";
import { captureEngagement } from "../../lib/analytics/posthog";
import { rethrowAfterRedirect } from "../../lib/analytics/engagement-redirect";
import { ArrowLabel } from "../ui/chevron";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { partnerAbilityLabel } from "../../lib/decks/partner";
import type { PartnerChoices } from "../../lib/decks/partner-choices";
import { BuyTag } from "./buy-tag";
import { AvailabilityMarker } from "../ui/availability-marker";
import { commanderDisplayName } from "../../lib/cards/printed-name";
import { createRow } from "./commander-picker-row";
import { PartnerSheet } from "./partner-sheet";
import { PartnerSlot } from "./partner-slot";

/** How it works' Hide (addendum-guided-wait H4): the panel folds on the press; a failed mark only leaves it open next visit. */
const hideGuidedIntro = () => {
  foldIntroForVisit();
  void hideGuidedIntroAction()
    .then((r) => { if (!r.ok) captureClientError("guided.intro-hide", new Error("intro mark not written")); })
    .catch((err: unknown) => captureClientError("guided.intro-hide", err));
};

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface CreatePreFilledProps {
  oracleId: string;
  name: string;
  typeLine: string;
  colorIdentity: string[];
  imageUri: string | null;
  /** The synergy picks carried from the commander page in `?select=`. Optional
      so the picker door, which has no commander in the URL and therefore no
      selection to carry, needs no change. */
  selectedOracleIds?: string[];
  /** Those picks as the screen draws them (name, image, owned), and the commander's own page where they are changed. */
  picks?: SelectedPick[];
  commanderHref?: string | null;
  /** Who can lead beside the commander, the player's own and those to buy; null draws no partner slot. */
  pairing?: PartnerChoices | null;
  /**
   * Set when a Help me choose result brought the player here (HANDOFF §6): every way back leads to
   * those results, the subs say the deck is built from the answers, the answers block is drawn
   * when there is a row to draw, and the create carries the answers to the fill. Absent, this is
   * today's page, byte for byte.
   */
  /** The Guided row's offer (strategies, the reader's credits); null draws no row: the switch is off or the offer could not be read. */
  guided?: GuidedOffer | null;
  handOff?: {
    answers: HandOffAnswers;
    /** What `createDeck` is handed: the answers as the block shows them. */
    create: CreateAnswers;
    resultsHref: string;
    changeHref: string;
    /** False when nothing but colors or words was asked: the block has no row to draw. */
    drawBlock: boolean;
    /** The words the player typed into Help me choose: they pre-fill the guided sheet's direction box. */
    words?: string;
    /** Read the bracket reach for the Bracket row (bracket reach PR 3b): a bracket of 3 or more was
     *  asked. False draws the ceiling line. */
    readReach?: boolean;
  };
}

const handOffCopy = helpMeChooseCopy.handOff;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/** The empty slot's line: both groups' counts, or the one there is (the slot's own line when nothing is left to buy). */
function partnerLine({ ability, yours, toBuy }: PartnerChoices): string | undefined {
  if (toBuy.length === 0) return undefined;
  const label = partnerAbilityLabel(ability);
  return yours.length === 0
    ? deckImportCopy.commander.partnerBuyOnly(label, toBuy.length)
    : deckImportCopy.commander.partnerYoursAndBuy(label, yours.length, toBuy.length);
}

/** A stable lookup for the sheet's `[[` picker: a new function each render would reset the field's search. */
const searchGuidedCards = (query: string) => searchTagCards("guided", query);

export function CreatePreFilled({
  oracleId,
  name,
  typeLine,
  colorIdentity,
  imageUri,
  selectedOracleIds,
  picks: carried = [],
  commanderHref = null,
  pairing = null,
  guided: soloGuided = null,
  handOff,
}: CreatePreFilledProps) {
  const backHref = handOff?.resultsHref ?? "/decks/new";
  const [deckName, setDeckName] = useState("");
  // The second commander (New deck's partner slot): picked in a sheet, since this screen has no commander list.
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerSheet, setPartnerSheet] = useState(false);
  const partner = partnerId === null || !pairing ? null : [...pairing.yours, ...pairing.toBuy].find((p) => p.oracleId === partnerId) ?? null;
  const partnerHeld = pairing?.yours.find((p) => p.oracleId === partnerId)?.held ?? null;
  const partnerToBuy = pairing?.toBuy.find((p) => p.oracleId === partnerId) ?? null;
  const partnerName = partner ? commanderDisplayName(partner) : null;
  const identity = partner ? inWubrgOrder([...new Set([...colorIdentity, ...partner.colorIdentity])]) : colorIdentity;
  // The page read the Guided offer for the commander alone; a pair's strategies are its own, so a partner reads them again. Keyed on
  // the partner, so a reply for an earlier pick never lands on a later one.
  const [pairOffer, setPairOffer] = useState<{ partnerId: string; offer: GuidedOffer | null } | null>(null);
  const guidedOn = soloGuided !== null;
  // A pick carried from the commander's page that now leads the deck is no longer one of the 98: the create drops it, so the count does.
  const picks = carried.filter((p) => p.oracleId !== partnerId);
  useEffect(() => {
    if (partnerId === null || !guidedOn) return;
    let live = true;
    const timer = setTimeout(() => {
      guidedOfferAction(oracleId, partnerId)
        .catch((err: unknown) => { captureClientError("deck.guided-offer", err); return null; })
        .then((offer) => { if (live) setPairOffer({ partnerId, offer }); });
    }, OFFER_SETTLE_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [oracleId, partnerId, guidedOn]);
  const guidedReading = guidedOn && partnerId !== null && pairOffer?.partnerId !== partnerId;
  const guided = partnerId === null ? soloGuided : guidedReading ? null : pairOffer?.offer ?? null;
  const guidedRow: GuidedChoice | null = guidedReading ? GUIDED_READING : guided ? guidedChoice(guided) : null;
  // Today's fill is the default and is pre-marked; the reader chooses to leave it.
  const [picked, setBuild] = useState<CreateBuildKind>("free");
  // A Guided pick whose row has since gone off (credits spent in another tab) reads as the free build, which is what the row then shows.
  const build: CreateBuildKind = picked === "guided" && !(guided && guidedChoice(guided).state === "ready") ? "free" : picked;
  const [sheet, setSheet] = useState(false);
  // Guided v2 (S1): the commander read, asked once the sheet opens on a v2 offer.
  const commanderRead = useCommanderRead(oracleId, partnerId, sheet && guided?.v2 === true);
  // The typed direction lives here, not in the sheet: closing the sheet keeps the words (C11/E7), leaving the screen drops them.
  const [direction, setDirection] = useState<string | undefined>(undefined);
  // Decision 9: the words read back as chips. Read when Next leaves the Strategy step with words that changed since the last read;
  // kept here beside the words, so closing the sheet keeps them too. `readFor` is the text the state answers, `readSeq` drops a
  // read overtaken by a newer one.
  const [read, setRead] = useState<WordsReadState>({ at: "idle" });
  const readFor = useRef<string>("");
  const readSeq = useRef(0);
  const startRead = (words: string) => {
    readFor.current = words;
    const seq = ++readSeq.current;
    if (words.trim() === "") { setRead({ at: "idle" }); return; }
    setRead({ at: "reading" });
    readWordsAction(oracleId, words, partnerId)
      .then((a) => { if (seq === readSeq.current) setRead(a.at === "read" ? { at: "read", read: a.read, removed: [] } : a); })
      .catch((e) => { captureClientError("deck.words-read", e); if (seq === readSeq.current) setRead({ at: "failed" }); });
  };
  const leaveStrategy = (words: string) => {
    // The same words keep their read (and the chips the player removed); a failed one is read again.
    if (words === readFor.current && read.at !== "failed" && read.at !== "idle") return;
    startRead(words);
  };
  /** Set or clear the partner. The words' chips are bounded by the deck's colors, so they are read again for the new pair. */
  const pickPartner = (id: string | null) => {
    setPartnerSheet(false);
    if (id === partnerId) return;
    slotFocus.current = true;
    setPartnerId(id);
    readSeq.current++;
    readFor.current = "";
    setRead({ at: "idle" });
  };
  // Picking and Remove each unmount the button pressed (or the one that opened the sheet), so focus goes to the slot's first
  // button in what replaced it, in the copy of the slot this width draws.
  const slotFocus = useRef(false);
  useEffect(() => {
    if (!slotFocus.current) return;
    slotFocus.current = false;
    const slots = [...document.querySelectorAll<HTMLElement>("[data-pre-filled-partner]")];
    (slots.find((s) => s.getClientRects().length > 0) ?? slots[0])?.querySelector("button")?.focus();
  }, [partnerId]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const readReach = handOff?.readReach === true && handOff.drawBlock;
  // The Bracket row's reach, read for the inputs the create is handed. A failed read falls back to
  // today's ceiling line and leaves *Create deck* live: the create still builds to the answers.
  //
  // THE RESULT AND THE PICK ARE KEYED ON THOSE INPUTS (the commanders, the answers, the picks). A
  // same-route change of any of them makes the stored pair someone else's, so it is read as pending
  // with no pick DURING RENDER, never corrected in an effect: a stale "Hit" must not submit even once.
  const create = handOff?.create;
  const readKey = readReach && create ? JSON.stringify([oracleId, create, selectedOracleIds ?? [], partnerId]) : null;
  const [stored, setStored] = useState<{ key: string | null; reach: BracketReachState | undefined; choice: BracketChoice }>(
    { key: readKey, reach: readKey ? { status: "pending" } : undefined, choice: null },
  );
  const current = stored.key === readKey
    ? stored
    : { key: readKey, reach: readKey ? { status: "pending" as const } : undefined, choice: null };
  const reach = current.reach;
  const choice = current.choice;
  const setChoice = (c: BracketChoice) => setStored({ ...current, choice: c });
  useEffect(() => {
    if (readKey === null) return;
    let live = true;
    // The inputs come back out of the key, so the read is exactly the one the key names.
    const [id, asked, picks, second] = JSON.parse(readKey) as [string, CreateAnswers, string[], string | null];
    const land = (r: BracketReachState) => {
      if (!live) return;
      // The pick stays only when it was made for these same inputs.
      setStored((prev) => ({ key: readKey, reach: r, choice: prev.key === readKey ? prev.choice : null }));
    };
    // The picks the create places too: the read must see the deck the create builds.
    handOffBracketReach(id, asked, picks, second)
      .then((r) => land({ status: "done", reach: r }))
      .catch((e) => { captureClientError("deck.bracket-reach", e); land({ status: "failed" }); });
    return () => { live = false; };
  }, [readKey]);
  const mustChoose = needsBracketChoice(reach);
  // Just the commander runs no fill, so the bracket reach and its choice have nothing to decide: they never hold the press.
  const waiting = build === "free" && (reach?.status === "pending" || (mustChoose && choice === null));

  const gradient = commanderGradient(colorIdentity);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // A form submit button is waiting, not disabled (K4): the click guard lives here too.
    if (isPending) return;
    const trimmed = deckName.trim();
    if (trimmed.length === 0 || trimmed.length > DECK_NAME_MAX) {
      setError(renameCopy.errorLength);
      return;
    }
    if (waiting) return;
    setError(null);
    // Guided: the sheet picks first, and its confirm is what creates the deck (`confirmGuided`).
    if (build === "guided" && guided) { setSheet(true); return; }
    // *From my collection* builds to the highest bracket the deck permits; *Hit* to the target, buying.
    const done = reach?.status === "done" ? reach.reach : null;
    const asked = handOff?.create && mustChoose && done
      ? choice === "mine"
        ? { ...handOff.create, bracket: fromMineBracket(done), bracketBuys: false }
        : { ...handOff.create, bracketBuys: true }
      : handOff?.create ?? null;
    startTransition(async () => {
      try {
        await createDeck(oracleId, trimmed, selectedOracleIds, partnerId, build === "empty" ? null : asked, build);
      } catch (err) {
        // See create-picker.tsx: the action's closing `redirect()` throws, and
        // without this the success path paints a failure on its way out.
        rethrowAfterRedirect(err, () => captureEngagement("deck_created", { source: build === "empty" ? "scratch" : "free" }));
        captureClientError("deck.create-free", err);
        setError(addPanelCopy.createPicker.failed);
      }
    });
  }

  function confirmGuided(picksOut: GuidedPicks) {
    const trimmed = deckName.trim();
    startTransition(async () => {
      try {
        // The answers steer the free fill under the run as they do for the free build; the picks go to the guided start, which re-checks each.
        // The read goes with the words it answers; the server re-checks the pairing (its key) and uses it only then.
        const words = read.at === "read" && readFor.current === (picksOut.direction ?? "") ? { read: read.read, removed: [...read.removed] } : null;
        await createDeck(oracleId, trimmed, selectedOracleIds, partnerId, handOff?.create ?? null, "guided", { ...picksOut, words });
      } catch (err) {
        rethrowAfterRedirect(err, () => captureEngagement("deck_created", { source: "guided" }));
        captureClientError("deck.create-guided", err);
        setSheet(false);
        setError(addPanelCopy.createPicker.failed);
      }
    });
  }
  const guidedPick = guided
    ? carryIn(handOff ? { themes: handOff.answers.themes, pool: handOff.answers.pool, card: handOff.answers.card, budgetDollars: handOff.answers.budgetDollars, bracket: handOff.answers.bracket, words: handOff.words } : null, guided.strategies)
    : null;
  const guidedKeeps = [
    ...(handOff?.answers.card ? [guidedBuildCopy.sheet.cards.around(handOff.answers.card.name)] : []),
    ...(picks.length > 0 ? [guidedBuildCopy.sheet.cards.picks(picks.length)] : []),
  ];

  const openPartners = () => { if (!isPending) setPartnerSheet(true); };
  const partnerSlot = pairing ? (
    <PartnerSlot
      primaryName={name}
      ability={pairing.ability}
      partner={partner && partnerName ? {
        name: partnerName, colorIdentity: partner.colorIdentity, imageUri: partner.imageUri,
        caption: createRow(partner).metaDesktop, ariaLabel: partnerName,
        mark: partnerToBuy ? <BuyTag variant="row" price={partnerToBuy.price} newestAsOf={pairing.newestAsOf} />
          : partnerHeld ? <AvailabilityMarker nameless availability={partnerHeld} density="row" className="font-mono text-[10px]" /> : undefined,
      } : null}
      pairableCount={pairing.yours.length}
      emptyLine={partnerLine(pairing)}
      onAdd={openPartners}
      onChange={openPartners}
      held={isPending}
      onRemove={() => { if (!isPending) pickPartner(null); }}
    />
  ) : null;

  return (
    <section>
      {partnerSheet && pairing && (
        <PartnerSheet
          primaryShort={shortCommanderName(name)}
          choices={pairing}
          selectedId={partnerId}
          onPick={pickPartner}
          onClose={() => setPartnerSheet(false)}
        />
      )}
      {sheet && guided && guidedPick && (
        <GuidedSheet
          commanderName={partnerName ? `${shortCommanderName(name)} and ${shortCommanderName(partnerName)}` : shortCommanderName(name)}
          deckName={deckName.trim()}
          strategies={guided.strategies}
          carry={guidedPick}
          direction={direction}
          onDirection={setDirection}
          searchCards={searchGuidedCards}
          extraKept={(selectedOracleIds ?? []).filter((id) => id !== partnerId)}
          keeps={guidedKeeps}
          pending={isPending}
          onConfirm={confirmGuided}
          onClose={() => { if (!isPending) setSheet(false); }}
          read={read}
          onLeaveStrategy={leaveStrategy}
          onReadRemove={(id) => setRead((r) => (r.at === "read" && !r.removed.includes(id) ? { ...r, removed: [...r.removed, id] } : r))}
          onReadPutBack={() => setRead((r) => (r.at === "read" ? { ...r, removed: [] } : r))}
          onReadRetry={() => startRead(readFor.current)}
          commanderRead={commanderRead}
          onIntroHide={hideGuidedIntro}
        />
      )}
      {/* ── Page header ── */}
      {/* Mobile: flex center gap-[10px] p-[20px_18px_14px] border-bottom */}
      {/* Desktop: block p-[34px_40px] no border-bottom */}
      <div
        className="flex items-center gap-[10px] p-[20px_18px_14px] md:block md:p-[34px_40px] border-b border-b-[color:var(--border)] border-[color:var(--border)] md:border-b-0"
      >
        {/* Mobile back chevron */}
        <Link
          href={backHref}
          className="md:hidden text-[color:var(--fg-faint)]"
          aria-label={handOff ? handOffCopy.backAria : createPreFilledCopy.backAria}
          style={{ fontSize: 18, lineHeight: 1 }}
        >
          ‹
          <PendingReporter href={backHref} />
        </Link>

        <div>
          {/* Desktop back link */}
          <Link
            href={backHref}
            className="hidden md:block text-[color:var(--fg-faint)]"
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 11,
              marginBottom: 6,
            }}
          >
            {handOff ? handOffCopy.back : createPreFilledCopy.back(name)}
            <PendingReporter href={backHref} />
          </Link>

          {/* §Page title "New deck": Cinzel 700 20/28px var(--fg); desktop margin 2px 0 4px */}
          <h1
            className="font-display font-bold text-[20px] md:text-[28px] m-0 md:m-[2px_0_4px]"
            style={{ color: "var(--fg)" }}
          >
            {createPreFilledCopy.title}
          </h1>

          {/* §Subtitle: mobile mono 10px var(--fg-faint) mt 1; desktop IBM Plex Sans 14px var(--fg-muted) mb 26 */}
          <p className="font-mono text-[10px] mt-[1px] md:hidden" style={{ color: "var(--fg-faint)", marginBottom: 0 }}>
            {handOff && build === "free" ? handOffCopy.subPhone : createPreFilledCopy.subPhone}
          </p>
          <p className="font-sans hidden md:block text-[14px]" style={{ color: "var(--fg-muted)", marginBottom: 26 }}>
            {handOff && build === "free" ? handOffCopy.sub : createPreFilledCopy.sub}
          </p>
        </div>
      </div>

      {/* ── Body layout: mobile = single-col, desktop = two-col (card left, form right) ── */}
      <div className="p-[20px_18px] md:p-[40px] md:flex md:gap-[48px] md:items-start">

        {/* ── Left: commander card / thumbnail ── */}
        <div className="md:shrink-0">
          {/* Mobile: thumbnail row §Commander card thumbnail */}
          <div
            className="md:hidden rounded-[12px] p-[14px] mb-[24px]"
            style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
          >
            <div className="flex gap-[14px]">
            {/* §Commander art thumb mobile — the summary thumb: this flow's
                commander is already chosen, so it takes the same box the
                picker's selected summary does. */}
            <CommanderThumb imageUri={imageUri} colorIdentity={colorIdentity} size="summary" />
            <div className="flex flex-col justify-center min-w-0">
              {/* §Commander name mobile: Cinzel 600 16px var(--fg) */}
              <p
                className="font-display font-semibold leading-[1.2] truncate"
                style={{ fontSize: 16, color: "var(--fg)", margin: 0 }}
              >
                {name}
              </p>
              {/* §Commander type line mobile: 11.5px var(--fg-muted) mt-[3px] */}
              <p
                className="truncate"
                style={{ fontSize: 11.5, color: "var(--fg-muted)", marginTop: 3, marginBottom: 0 }}
              >
                {typeLine}
              </p>
            </div>
            </div>
            {partnerSlot && <div data-pre-filled-partner="">{partnerSlot}</div>}
          </div>

          {/* Desktop: full card §Commander full card: 220px wide, 63/88 aspect, br 12px */}
          <div
            className="relative hidden overflow-hidden md:block"
            style={{
              width: 220,
              aspectRatio: "63/88",
              borderRadius: 12,
              // The ground; the art fades in over it (`ArtLayer`), carrying the ring an inset shadow here would
              // paint under.
              background: imageUri ? "var(--elevated)" : gradient,
              // The two card faces converge: `0 20px 50px` is the commander
              // page's, and the 24px offset here was drift rather than a second
              // decision. The ring takes the app's one thumb alpha with it.
              boxShadow: `0 20px 50px rgba(0,0,0,0.5), ${CARD_ART_RING}`,
            }}
          >
            {/* Desktop only (`hidden md:block`): a phone fetches none of it. */}
            {imageUri ? <ArtLayer src={imageUri} media="(min-width: 48rem)" style={{ boxShadow: CARD_ART_RING }} /> : null}
          </div>
          {/* No pip inset on the art: the locked "Color identity" row to the
              right of it shows the same pips at the same moment, with a label
              and the identity's name (#123). */}

          {/* Desktop: commander name + type below card */}
          <div className="hidden md:block" style={{ marginTop: 14 }}>
            {/* §Commander name desktop: Cinzel 600 17px var(--fg) */}
            <p
              className="font-display font-semibold leading-[1.2]"
              style={{ fontSize: 17, color: "var(--fg)", margin: 0 }}
            >
              {name}
            </p>
            {/* §Commander type line desktop: 12.5px var(--fg-muted) mt-[4px] */}
            <p
              style={{ fontSize: 12.5, color: "var(--fg-muted)", marginTop: 4, marginBottom: 0 }}
            >
              {typeLine}
            </p>
            {partnerSlot && <div data-pre-filled-partner="" className="w-[220px]">{partnerSlot}</div>}
          </div>
        </div>

        {/* ── Right: form ── */}
        <div className="flex-1 min-w-0">
          {/* §Legal-validated strip */}
          <div
            className="flex items-center gap-[9px] md:gap-[11px] rounded-[8px] md:rounded-[10px] mb-[24px] md:mb-[28px] p-[10px_13px] md:p-[13px_16px]"
            style={{
              background: "color-mix(in oklab, var(--success) 10%, transparent)",
              border: "1px solid color-mix(in srgb, var(--success) 40%, var(--bg))",
            }}
          >
            {/* Checkmark icon: 20×20px mobile / 24×24px desktop */}
            <div
              className="shrink-0 flex items-center justify-center rounded-full w-[20px] h-[20px] md:w-[24px] md:h-[24px] text-[12px] md:text-[14px]"
              style={{
                background: "color-mix(in oklab, var(--success) 20%, transparent)",
                color: "var(--success)",
              }}
            >
              ✓
            </div>
            <span
              className="text-[12.5px] md:text-[13.5px]"
              style={{ color: "var(--fg-body)" }}
            >
              {createPreFilledCopy.legal}
            </span>
          </div>

          {/* Desktop: color identity locked row */}
          <div className="hidden md:block mb-[24px]">
            {/* §Color identity locked row label */}
            <p
              className="font-mono uppercase tracking-[0.14em]"
              style={{ fontSize: 10, color: "var(--fg-faint)", marginBottom: 9 }}
            >
              {createPreFilledCopy.colorIdentity}
            </p>
            <div className="flex items-center" style={{ gap: 8 }}>
              {/* §Color identity locked row — pip chips: 22×22px */}
              {identity.map((color) => (
                <span
                  key={color}
                  className="rounded-full"
                  style={{
                    width: 22,
                    height: 22,
                    background: WUBRG_COLOR[color] ?? "var(--fg-faint)",
                  }}
                  aria-hidden
                />
              ))}
              {/* §Color identity caption: IBM Plex Mono 12px var(--fg-muted) ml-[4px] */}
              <span
                className="font-mono"
                style={{ fontSize: 12, color: "var(--fg-muted)", marginLeft: 4 }}
              >
                {colorLabel(identity)}
              </span>
            </div>
          </div>

          {handOff?.drawBlock && build === "free" && (
            <HandOffAnswersBlock
              answers={handOff.answers} changeHref={handOff.changeHref}
              reach={reach} choice={choice} onChoose={setChoice}
            />
          )}

          {/* Deck name form */}
          <form onSubmit={handleSubmit}>
            {/* §Deck name field label: IBM Plex Mono 10px 0.14em uppercase var(--fg-faint) mb 8/9px */}
            <label
              htmlFor="deck-name-input"
              className="block font-mono uppercase tracking-[0.14em] mb-[8px] md:mb-[9px]"
              style={{ fontSize: 10, color: "var(--fg-faint)" }}
            >
              {createPreFilledCopy.deckName}
            </label>

            {/* §Deck name input: bg var(--surface-sunken), border 1px var(--accent) (active), br 8/9px */}
            <TextField
              id="deck-name-input"
              value={deckName}
              onChange={(e) => setDeckName(e.target.value)}
              maxLength={DECK_NAME_MAX}
              placeholder={createPreFilledCopy.namePlaceholder}
              disabled={isPending}
              className={`block w-full rounded-[8px] md:rounded-[9px] p-[12px_14px] md:p-[14px_16px] text-[16px] border-[color:var(--accent)] ${
                error || (mustChoose && choice === null) ? "mb-[8px]" : "mb-[24px]"
              }`}
            />

            {/* The error slot. A name error wins; otherwise, while the choice waits, the line that
                says why *Create deck* is not live yet, in muted ink (board C). */}
            {error ? (
              <p
                className="font-mono text-[11px] mb-[16px]"
                style={{ color: "var(--danger)" }}
              >
                {error}
              </p>
            ) : mustChoose && choice === null ? (
              <p data-testid="bracket-choice-waiting" className="font-mono text-[11px] mb-[16px]" style={{ color: "var(--fg-muted)" }}>
                {handOffCopy.reach.waiting}
              </p>
            ) : null}

            <BuildChoice
              value={build}
              onChange={setBuild}
              commander={shortCommanderName(name)}
              partner={partnerName ? shortCommanderName(partnerName) : undefined}
              picks={picks}
              commanderHref={commanderHref}
              disabled={isPending}
              guided={guidedRow}
            />

            {/* The two CTAs are a flex row (column on mobile) with an explicit
                gap. They used to be a margin plus the whitespace between two
                inline-blocks, which collapsed to nothing on desktop (#125). */}
            <div className="flex flex-col md:flex-row md:items-center gap-[12px]">
              {/* §"Create deck →" primary button */}
              <PrimaryButton
                type="submit"
                disabled={deckName.trim().length === 0 || (build === "free" && mustChoose && choice === null)}
                {...waitingMark(isPending || (build === "free" && reach?.status === "pending"))}
                className="w-full md:w-auto text-[15px] transition-opacity py-[13px] px-[26px]"
              >
                <SteadyLabel hold={[createPreFilledCopy.creating, guidedBuildCopy.press[build]]}><ArrowLabel>{isPending ? createPreFilledCopy.creating : guidedBuildCopy.press[build]}</ArrowLabel></SteadyLabel>
              </PrimaryButton>

              {/* §"Change commander" secondary button — ADDENDUM-secondary-cta-colour.md
                  item 2: the softer mobile treatment was drift, not intent. One
                  secondary treatment at both breakpoints. */}
              <GhostButton
                href={backHref}
                className="block text-center text-[13px] md:text-[14px] p-[11px_0] md:p-[13px_20px]"
              >
                {handOff ? handOffCopy.backToResults : createPreFilledCopy.changeCommander}
              </GhostButton>
            </div>

            {/* §Helper text: mobile fs 12.5px lh 1.55; desktop fs 13px lh 1.6 border-top pt 16px */}
            <p
              className="mt-[20px] text-[12.5px] md:text-[13px] leading-[1.55] md:leading-[1.6] md:border-t md:border-[color:var(--border)] md:pt-[16px]"
              style={{ color: "var(--fg-faint)" }}
            >
              {partner ? createPreFilledCopy.notePair : createPreFilledCopy.note}
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}
