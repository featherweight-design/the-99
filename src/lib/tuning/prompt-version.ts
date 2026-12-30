// Stored per run in deck_suggestion_runs.prompt_version and compared there — never hashed into
// the tuning fingerprint, so a prompt change reopens the gate as an improvement and never reads
// as the player having changed their deck. (PROFILE_VERSION cites this file as its precedent.)
// 2 (2026-09-23): up to five swaps, the `mix` citation, note dates in the log's form, and the
// bracket and result rules.
// 3 (2026-09-24): v2. The deck's own strategy and Key cards, universal staples, 4 to 5 swaps sized
// to the gap, and the rationale rules (chips never restated, no repeated opening, notes quoted).
// 4 (2026-10-03): the deck intent and every note are wrapped in `playerText`'s delimited data
// block, with the system rule naming the tags, so a player's own words can no longer read as an
// instruction. A deck with a successful run stored at an earlier version reopens the gate and
// runs again against the safer prompt rather than going on serving a suggestion generated before
// this boundary existed.
// 5 (2026-10-04, H35 PR 4a): "Propose up to 8 swaps" replaces "at most 5... fewer is better... an
// empty list is acceptable" — unconditional for every deck, unlike the limits rules below it,
// which stay absent (and so version-exempt) for a deck with none set.
// 6 (2026-10-05, H35 PR 4b): "one of six kinds" replaces "one of five kinds", and a new "A notes
// citation quotes..." line names the sixth — unconditional for every deck, like version 5's
// swaps-count change above it, never absent the way the limits/notes rules themselves are.
// 7 (2026-10-06): the `intent` and `notes` citation lines now say "Quote the player's whole
// line in quotation marks, or cite a part WITHOUT quotation marks" instead of the ambiguous
// "whole or a part of them" — the old wording let the model quote a part in quotation marks,
// which `presentationFailures` (`validate.ts`) now repairs to bare rather than drops, but a
// clearer instruction up front is cheaper than a repair downstream. The `note` citation line
// is untouched (it already asked for a verbatim quote, never "whole or a part"). Unconditional
// for every deck, like 5 and 6.
// 8 (2026-10-10, Tuning sub-project 8): two lists, Additions and Cuts, one rationale and one set
// of citations per card instead of one swap with one rationale. The reply shape moves from
// `suggestions[{add, cut}]` to `additions[]` and `cuts[]` (up to six apiece, five kept), so the
// system message's size line, the independence rule and the `oneCard` rule all change.
// Unconditional for every deck. A deck with a successful run stored at version 7 reopens the gate
// and can run again; its stored swaps stay on screen, drawn as the swap card, until it does.
// 9 (2026-10-12, model tiering): no wording change. The model moves from Sonnet 5 to Sonnet 5.5
// (`TUNING_MODEL`), whose answers differ in length and in what they choose, so a deck with a successful
// run stored at version 8 reopens the gate and can run again on the model now in use. The model is
// recorded per run but is not what the gate compares; this number is.
// 10 (2026-10-27, the lopsided run): the reply schema's citation kinds gain `focus`, for every deck, and a deck with a focus
// is told to cite it as `focus`, never as `intent`. With no kind for it the model filed the focus under `intent`, which a deck
// with no intent fails, and HD - Goblins lost all five additions. A deck with a run stored at version 9 reopens the gate.
// 11 (2026-11-01, US date order): a note's date is quoted month first, `Aug 26` and `Dec 31, 2025`, as the game log
// writes it, and the note citation line's example says so. The validator reads the same form. A deck with a run stored at
// version 10 reopens the gate.
export const PROMPT_VERSION = 11;

/** The first v2 prompt that asks for each list strongest first: a run from it on is drawn in its own order. */
export const STRONGEST_FIRST_FROM = 26;

// Suggested changes v2's OWN number (plan 2026-10-27, P1), stamped on a v2 run beside v10's unchanged `PROMPT_VERSION`, and
// compared against a run of its own path. 11 (2026-10-27): the count and the two-call wording (additions, then cuts that make
// room for what is coming in; additions asked ceil(1.5N), and since then the first cut call ceil(1.5·min(N, K1)) for the K1
// additions kept, `cutPlanFor`, a sizing change that left the prompt text as it was), the refill's question, `notes` renamed
// `request`, the signal-trust order, and the bracket choice (`buildPromptV2`).
// 12 (2026-10-29): an owned-only run's additions are offered a second owned list, "Other cards the player owns that fit
// this deck's colors" (owned cards off the commander's index, ranked by its neighbour commanders), and told to prefer the
// first; the cut calls are sent neither owned list.
// 13 (2026-10-30, the cached prefix): every call of a run sends one identical prefix, the rules every call shares and then
// the deck's evidence, sent as a cached block; what a call says and another does not (its size, aim and bracket lines, the
// cut's narrowed result-claim rule, the additions' owned lists and the rule that names them, "Coming in", the refill) moves
// after it, under "This step". The owned-only rule in the shared part is the listless sentence for every call.
// 14 (2026-10-30, numbered lines): every ask (additions, cuts, both refills) adds "Number the lines 1 to {ask}; stop only
// after line {ask}." after "This step", and the one reply schema gains each line's `n`. A reply had closed its list early, far
// under its token cap (a cut call asked 30 stopped at 4); the number is a counting aid, never read. The cached prefix is unchanged.
// 15 (2026-11-01, US date order): the note citation's example date and every note's date read month first, `Aug 26`, as the
// game log does. The cached prefix changes with it.
// 16 (2026-11-13, card facts): the additions' owned lists and the focus candidates list each card's rules text (~160 characters,
// reminder text stripped), and every call's step adds "Describe a card only by what its listed rules text says". The validator
// drops a reason naming an evergreen keyword the card lacks (`cardFact`). The cached prefix changes with it (the focus candidates sit in it).
// 17 (2026-12-23, swap requests; run 77eea9f4): the decklist carries each card's rules text, Game Changers are tagged in the
// decklist, the staples, the owned lists and Coming in (and listed whole when the request asks about them), a request to swap a named card out is answered on both
// lists, and a Keep call is told a swap's two halves are judged together. The cached prefix changes with it.
// 18 (2026-12-23, card text; run 3409165e): the staples and the Game Changers list carry each card's type and rules text (they
// were names alone, so reasons said a card's text "isn't available"), no reason may say text is missing, and the evidence and
// the step's rules are in American English. The cached prefix changes with it.
// 19 (2026-12-24, combos and whole text; run 50dea9f0): the evidence lists the combos the deck assembles and tags every piece
// in the decklist, the cut stage never takes a piece the player did not ask out (`comboPiece`, `combo-guard.ts`), and every
// card's rules text is whole, reminder text and both faces included (it was cut near 160 characters). The cached prefix
// changes with it.
// 20 (2026-12-24, owned cards by what they do): an owned-only run's additions step lists, between the two owned lists, the
// owned cards that count toward a strategy the request names, the focus or the deck's top strategies, whatever other decks
// play (`owned-by-job.ts`). The cached prefix is unchanged.
// 21 (2026-12-24, second look): each list is read once more against its cards' real text before it is saved (`second-look.ts`),
// which drops a line or corrects its reason, and a refill is told what that took off. The cached prefix is unchanged.
// 22 (2026-12-24, the Maybeboard): the additions step lists the deck's Maybeboard cards it could take and weighs each one, on
// every run (`maybe-evidence.ts`). The cached prefix is unchanged.
// 23 (2026-12-25, how the deck wins): the plan written with the deck's Overview is in the evidence, over the overview and the
// focus and under the player's words, and the cut stage never takes a card it names unasked (`planCard`, `plan-line.ts`). What
// the player says about the deck is named as its plan. A tagline is read only on a deck with no plan. The cached prefix changes with it.
// 24 (2026-12-25, what a cut gives the deck): the second look writes out what each card going out gives the commander or the plan, and
// takes off a cut whose reason missed it, unless the player asked for that cut (`second-look.ts`). The cached prefix is unchanged.
// 25 (2026-12-26, the plan's cards): the second look reads the plan's cards by their text, so a cut that sets them off is caught, and takes
// off an addition whose corrected reason argues against it. The cached prefix is unchanged.
// 26 (2026-12-27, clashes and costs): the cut step is told which kinds of card the additions work off (`clash.ts`), and to leave most of them in
// (run 91a84985 added a card that pays off instants and sorceries and cut eight of them), and the second look puts the
// extra cuts back. An addition whose use makes the commander cost its own player says so. A count needs its denominator only when
// it counts games or the deck's cards. A card that hits every creature is read against the deck's own payoffs before it is cut as a
// sweeper, and each list comes strongest first. The cached prefix changes with it.
// 27 (2026-12-27): no wording change here; the second look counts what protects the commander, judges a card that punishes opponents by what they
// run, and reads a card for what it does when it is revealed, not only cast; the cut stage never takes an expensive card a
// commander like Yuriko reveals for its mana value.
// 28 (2026-12-28): no wording change here; the second look judges a card in hand, in play and in the graveyard, and a life cost by what this
// deck pays (`AGAIN_LINE`), and keeps close abilities apart (`ABILITY_LINE`): Reanimate was cut from a deck of cheap Ninjas.
// 29 (2026-12-30): no wording change here; the second look sets each comparison a cut's reason makes beside both cards' text, costs that drop included.
export const PROMPT_VERSION_V2 = 29;
