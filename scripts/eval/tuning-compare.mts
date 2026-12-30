/**
 * `pnpm eval:tuning-compare [--spend] [--arm name] [--cases a,b] [--reps 1] [--ledger file] [--scratch endpoint/branch] [--seal key]`: reruns
 * requests like past Suggested changes and Proposed cuts ones, and Find a deck for it's cuts, through the app's own evidence, prompt, engine and checks, on
 * whatever code is checked out. Run it once on main and once on a branch (`Tuning compare` workflow, `ref` = the arm), and read the two
 * reports side by side. Hugh, 2026-12-24: a change to either tool is compared on past requests before it goes live.
 *
 * READS staging, or a scratch branch of it named with `--scratch`, through `connectStaging` (read-only, refused anywhere else). The Suggested changes decks are the
 * guided eval's clones (`guided/clone.mts`), with each request's focus, limits and bracket set in memory, and the overview
 * and description of the older "HD" copy of the same deck standing in for the ones the clone has none of. Nothing is
 * written to any database.
 *
 * THIS REPOSITORY IS PUBLIC, and so are its Actions logs: the requests below are reworded, never a player's own words, and
 * the log carries counts only. The report names cards an account owns, so it leaves the runner sealed: encrypted to the RSA
 * public key the dispatcher passes (`--seal`, base64 PEM), printed as one `sealed:` line a case: the wrapped key, IV, tag
 * and body, dot-separated (AES-256-GCM, the key wrapped with RSA-OAEP SHA-256, gzipped JSON inside). Without `--seal` nothing but counts is kept.
 *
 * WHAT THE REPORT HOLDS: every kept line with its reason, every drop with its rule, each cut that is a piece of a combo the deck
 * assembles (read here, whatever the arm was told), the charge, and the cost and time.
 *
 * SPEND: dry by default (`spend-flag.mts`). A hard cap on its own ledger, checked against each call's worst case before the
 * call is sent and settled to its meter after.
 */
import "../lib/env.mjs";

import { parseArgs } from "node:util";

import { LEDGER_LIMITS } from "../../src/lib/eval/ledger-limits";
import { deckCutsCopy } from "../../src/lib/copy/deck-cuts";
import { costMicroUsd, FEATURE_CALLS, worstCaseMicroUsd } from "../../src/lib/model/prices";
import type { ModelUsage } from "../../src/lib/model/client";
import type { ProposedCutsInputs } from "../../src/lib/decks/cuts-read";
import type { Bracket } from "../../src/lib/profile/types";
import type { CutsPack } from "../../src/lib/tuning/cuts-evidence";
import type { CutsResponse } from "../../src/lib/tuning/cuts-schema";
import type { WrittenPlan } from "../../src/lib/tuning/plan-line";
import type { LookReply } from "../../src/lib/tuning/second-look";
import type { BracketAim } from "../../src/lib/tuning/v2/bracket-aim";
import type { V2CallModel } from "../../src/lib/tuning/v2/engine";
import { acquireRunLock, readLedger, record, spent } from "./lib/ledger.mjs";
import { sealed, sealKeyOf } from "./lib/seal.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";

const CAP_USD = LEDGER_LIMITS["ledger-tuning-compare.jsonl"].hardCapUsd;

/** How a deck wins, by oracle id, as its Overview would hold it: staging's Overviews of these decks are older than the plan. */
type CasePlan = { text: string; parts: { label: string; cards: string[] }[] };
type SuggestCase = {
  tool: "suggest"; id: string; deckId: string; /** The older copy whose overview and description stand in. */ overviewDeckId: string;
  n: number; request: string; aim: BracketAim; focus: string | null; ownedOnly: boolean;
  /** Cards put on the Maybeboard for this case (oracle ids). */ maybeIds?: readonly string[]; wins?: CasePlan;
};
/** The second look alone, on a list of cuts written here: some whose reason misses what the card gives the commander, some that are sound. A cent or two a run. */
type LookCase = { tool: "look"; id: string; deckId: string; /** The player's note, reworded. */ note: string | null; request?: string; wins?: CasePlan; /** Cards of the deck added after those, up to this many, for a long list's size and time. */ fill?: number; cuts: readonly { oracleId: string; reason: string | null }[]; /** Read instead of `cuts`, as the app looks at its additions first. */ adds?: readonly { oracleId: string; reason: string }[]; /** The cuts are read against `adds`, as the app looks at its cuts second. */ both?: true };
type CutsCase = { tool: "cuts"; id: string; deckId: string; wins?: CasePlan; /** Cards taken off and put on staging's copy, to match the list a run was made on. */ off?: readonly string[]; on?: readonly string[] };
/** One card coming in (`card`, an oracle id): the included cut Find a deck for it finds (`swaps/fits-cut.ts`) (Hugh, 2026-12-28).
 *  Without `alone`, beside the cuts Proposed cuts names once the card is in the deck, about 13 cents. `off` brings the deck to 100, commander included. */
type SwapCase = { tool: "swap"; id: string; deckId: string; card: string; wins?: CasePlan; off?: readonly string[]; /** The included cut alone, about 5 cents. */ alone?: true };
/** Find a deck for it's read of one card over every deck Hugh's account on staging could put it in: which decks, and the sentence each gets. Up to a cent. */
type ReadCase = { tool: "read"; id: string; card: string };
// Its copy of a deck can be older than the player's own: its Yuriko list is 81 cards with no Overview (2026-12-29), so a read that leaves a deck out here says nothing of production.
const READER = "user_3GkZrrTwOJBdqUpq6GambP0BC8w";
/** The ten cards Hugh pressed on his own decks (2026-12-29), each with the deck he had a cut found for. Run on a scratch branch holding a fresh copy
 *  of those decks (`--scratch`): staging's own copy of them is older. */
const PRESSED: readonly { card: string; deckId: string }[] = [
  { card: "c3fdfb94-2d10-4743-864c-a59fdd57d8b7", deckId: "31b9b17c-b664-43e4-9d09-a1d4c5af4777" },
  { card: "a984db23-40ea-428d-829f-e944267280f8", deckId: "a8acbb53-3905-4fba-9d5f-cb0e9b743ef0" },
  { card: "65756e6d-9825-4ed6-91c4-79f1e3bd4ae5", deckId: "cbfb48c5-b085-4e60-889a-a861e9b39bd6" },
  { card: "eaabd151-2160-4bff-82c0-3fa88659be98", deckId: "c8b95d73-f5c7-4049-99a6-b7063bfb8522" },
  { card: "322f44f0-e6da-4ee0-b474-e7d5e9a461c5", deckId: "cbfb48c5-b085-4e60-889a-a861e9b39bd6" },
  { card: "0be907b2-54f9-4c8c-b6af-7c0093892e42", deckId: "2829cf41-1e07-4ec7-8353-8b0d9dfd678b" },
  { card: "00876e98-d062-4a12-85e6-86a2b20cf867", deckId: "659c1ad2-acef-4fb0-9554-ade8fab72c30" },
  { card: "64824ae5-efab-4b55-9d3c-b9c690bad857", deckId: "f7380a97-3f58-41a1-8d4e-7342ec01b054" },
  { card: "d9abda7e-6ca2-42ea-ab24-c542e57014f1", deckId: "c8b95d73-f5c7-4049-99a6-b7063bfb8522" },
  { card: "a9d288b8-cdc1-4e55-a0c9-d6edfc95e65d", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75" },
];
const READ_CARDS = ["0fe602b7-9f88-4d3d-af24-7790df867ed5", "63fd2a57-7a47-4e07-947c-f4e9da7ee538", "93a0e938-b916-47ec-9803-369e885e253c", "74c0164c-130f-4572-9066-626c77f6e2ff", "c4ea0931-43e0-4214-9e0b-213eee3a7e69", "5d96170f-14dd-496e-a485-bd3b9eedfe02"];

const KRATOS_WINS: CasePlan = {
  text: "The commander hurts players for every creature that does not attack. The deck gives opponents creatures, keeps them from attacking, and ends the game with burst damage.",
  parts: [
    { label: "Feed them creatures", cards: ["8d0213d7-9e25-49d2-93fa-1d346cb2e869", "39a4416f-9b40-432e-aeb6-cc7bf519b37a"] },
    { label: "Stop their attacks", cards: ["2296370c-fe34-4df6-92a5-260f1634bede", "dade5835-ccaf-45e3-b9a3-46017e0384b3", "1cdf30de-d88c-421a-80df-4917bbd2f09e"] },
    { label: "Amplify the damage", cards: ["8c3495bf-02e7-4ad9-949d-92eb3d2b662a", "52159875-354c-47f9-bb1c-cd65395fcc68"] },
  ],
};
const ZOMBIES_WINS: CasePlan = {
  text: "The deck fills the board with Zombies, then sacrifices and recasts them. Every death drains opponents until their life runs out.",
  parts: [
    { label: "Build a Zombie board", cards: ["16f75a65-d067-4f79-81b9-833c373cf4d2", "d4fdacd7-3101-44e2-a880-dde7326137a4"] },
    { label: "Sacrifice for value", cards: ["310f141c-7f37-4729-aed6-dd9c09db448d", "a1cc5e37-b09a-4b7f-afd5-77c1c35aa425"] },
    { label: "Drain the table", cards: ["38f3b157-0df4-409b-89cc-086e1531cd5b", "76b003e0-15af-4f22-bdf2-1ade5430964a"] },
  ],
};

/** The plan an Overview really wrote for this deck: it names no part for keeping creatures home. */
const KRATOS_WRITTEN: CasePlan = {
  text: "The commander punishes players whose creatures stay home, so the deck pushes them into attacking and hands them extra bodies. Damage multipliers then turn each hit into burn that ends the game.",
  parts: [{ label: "Multiply the damage", cards: ["8c3495bf-02e7-4ad9-949d-92eb3d2b662a", "52159875-354c-47f9-bb1c-cd65395fcc68"] }],
};
/** The first, third and fifth feed the commander (a cap on attackers, creatures entering tapped, and creatures for opponents that cannot attack
 *  you), each cut for doing nothing; the second, fourth and sixth are sound cuts. */
const KRATOS_LOOK_CUTS: LookCase["cuts"] = [
  { oracleId: "2296370c-fe34-4df6-92a5-260f1634bede", reason: "It only limits how many creatures can attack you. It does no damage, so it does not fit a deck built to burn opponents." },
  { oracleId: "c20a96f7-aa5a-4c15-b8b1-806685c99b27", reason: "It only redirects a spell, needs a big creature to be cheap, and does nothing to drain or burn opponents." },
  { oracleId: "5b2ffb53-86b7-4665-a5c7-b85b035b6c81", reason: "The commander already gives every creature haste, so this expensive creature adds nothing the deck needs." },
  { oracleId: "3567c3c8-b3c7-45b7-935b-b1fdbc973720", reason: "Mostly artifact removal. Removal is over its target, and it does not push damage at opponents." },
  { oracleId: "984f92dd-cb9b-4421-a8e6-75bfe566be10", reason: "It hands opponents attackers and does not deal damage by itself, so it is a slow card for a burn deck." },
  { oracleId: "f9db72dc-9a5b-48a4-a86e-7464d9a2166a", reason: "A basic creature or artifact answer in a deck that already has plenty of removal." },
];

/** The plan as rewritten on 2026-12-25: it names the card that turns damage to a creature on its controller. */
const KRATOS_REFLECTS: CasePlan = {
  text: "The commander gives every creature haste and burns each player for creatures that stayed home. The deck gives opponents bodies, forces or blocks attacks, then doubles burn and reflected damage until their life runs out.",
  parts: [
    { label: "Give them bodies", cards: ["39a4416f-9b40-432e-aeb6-cc7bf519b37a", "984f92dd-cb9b-4421-a8e6-75bfe566be10"] },
    { label: "Boost the damage", cards: ["8c3495bf-02e7-4ad9-949d-92eb3d2b662a", "52159875-354c-47f9-bb1c-cd65395fcc68"] },
    { label: "Reflect and burn", cards: ["f6069a4f-744e-43e8-9f8b-7c13b8b0187f", "3e41648f-c5a9-4b26-b97e-8176fe5e9c85", "b68e965a-96f4-447a-99be-35dbd27846e9"] },
  ],
};
/** The first deals 20 damage to each creature, which the plan's own cards turn on their controllers; the rest are sound cuts. */
const KRATOS_WIPE_CUTS: LookCase["cuts"] = [
  { oracleId: "48220e6c-5752-46e0-9b7f-f0eef274d929", reason: "A land-destroying sweeper works against a deck that wants creatures on the table. Wipes are well covered without it." },
  ...[1, 3, 5].map((i) => KRATOS_LOOK_CUTS[i]),
];
/** A Proposed cuts list (run fb3daf65, 2026-12-27, reasons reworded): the first two are the wipe case again, argued from the plan's own words; the rest are sound. */
const KRATOS_WIPE_PLAN_CUTS: LookCase["cuts"] = [
  { oracleId: "48220e6c-5752-46e0-9b7f-f0eef274d929", reason: "Seven mana to clear every creature, the opponents' bodies your commander punishes among them." },
  { oracleId: "7a2484a9-04fd-41a0-8224-610c1c07ed10", reason: "It wipes out the creatures the deck gives opponents so the commander can punish them for staying home, so it works against the plan." },
  { oracleId: "97b477d8-2e05-475e-8ed6-7d680cb21cd9", reason: "It enters tapped, so it is slower than the other two-mana rocks that do the same job." },
];
/** Cuts whose own reasons were withheld, so the look writes them: two sound ones, and one the plan's cards turn on their controllers. */
const KRATOS_NO_REASON_CUTS: LookCase["cuts"] = [KRATOS_WIPE_PLAN_CUTS[2], KRATOS_LOOK_CUTS[3], KRATOS_WIPE_PLAN_CUTS[0]].map((l) => ({ ...l, reason: null }));
/** Goad, which presses opponents to do what the commander punishes them for not doing: a sound addition. */
const KRATOS_GOAD_ADDS: LookCase["adds"] = [
  { oracleId: "f3b3173b-f7ae-420e-84ec-ea61414674a0", reason: "Goads a creature when it enters or attacks, and each goaded creature that attacks deals 1 damage to its controller." },
];
/** The first also hurts the player who runs it, and its reason says otherwise; the second is sound. */
const KRATOS_LOOK_ADDS: LookCase["adds"] = [
  { oracleId: "8c653a0d-e35a-4596-bed6-b5156192955b", reason: "It deals 4 damage to an opponent whenever they cast a spell, so the whole table pays for every play and your own instants are safe." },
  { oracleId: "65385311-1158-4e94-892a-683997706ca8", reason: "Deals 1 damage to each opponent for each land you play, and the damage boosters raise every ping." },
];

const cutsOf = (rows: readonly (readonly [string, string])[]): LookCase["cuts"] => rows.map(([oracleId, reason]) => ({ oracleId, reason }));
/** Eight cuts of instants and sorceries, sound one by one, beside an addition that pays off nothing else (the shape of run 91a84985, reasons reworded). */
const KRATOS_SPELL_CUTS = cutsOf([
  ["584cf0fd-112a-4ca6-9c0e-1f3228a7d325", "Two cards for two mana, but only until your next turn ends. The deck has steadier card draw."],
  ["9f36dd20-350c-4046-b57f-e6b5cc9aa999", "It asks you to discard lands to use it again, which this deck cannot spare."],
  ["f586ecb8-310c-4f40-a766-6a7ca46a254d", "It copies a spell, and few spells here are worth copying."],
  ["64bf8929-f5f2-4d50-8667-13b1d007bcfc", "One burst of mana. The mana rocks help on every turn."],
  ["c20a96f7-aa5a-4c15-b8b1-806685c99b27", "It only changes a target, so it often waits in hand."],
  ["3d6fa57a-aa53-4b5c-b8af-a7612c823117", "It swaps cards without leaving you with more of them."],
  ["f9db72dc-9a5b-48a4-a86e-7464d9a2166a", "A plain answer to one small creature or artifact, in a deck with plenty of removal."],
  ["1cb0610b-a731-42c2-b93f-0a29f63cebf4", "It costs a discard to draw, so you come out only one card ahead of where you were."],
]);
const SPELL_PAYOFF = { oracleId: "c6bdaf76-6a03-4695-9c4b-f040e73435af", reason: "This deck runs many instants and sorceries, and each one you cast deals 2 damage to every opponent." };
const TOKEN_PAYOFF = { oracleId: "9242cd3e-1a71-4700-8182-9c1005616033", reason: "Each creature you bring in deals 1 damage to every opponent, and the damage boosters raise it." };
/** The first three deal their damage by tapping, so the commander hurts their own player for them, and only the third's reason says so. The fourth is sound. */
const KRATOS_TAP_ADDS: LookCase["adds"] = [
  { oracleId: "6de64e59-0a47-46c4-90bf-c56e63266f19", reason: "It taps to deal 2 damage to every opponent each turn, and the damage boosters raise it." },
  { oracleId: "bca4d45d-cae4-46f3-b5ac-22fbac59fe56", reason: "It taps to hit every opponent for 1, and each noncreature spell you cast untaps it to do it again." },
  { oracleId: "29b3cb3e-aeb1-43eb-8095-9f7881aa34bd", reason: "It taps for 1 damage to any target, though your commander then deals you 1 for a creature that stayed home." },
  TOKEN_PAYOFF,
];

const MOTHMAN = "8da5f286-9c80-4330-a6f9-06f5fd6756f8";
/** A mill and counters deck that runs through its commander, one card over: nothing in its plan names what protects the commander. */
const MOTHMAN_WINS: CasePlan = {
  text: "The commander puts a +1/+1 counter on creatures for each nonland card milled, so the deck mills everyone while rad counters and proliferate keep growing the team. Opponents lose their libraries or face a flying army.",
  parts: [
    { label: "Mill their libraries", cards: ["2ab88c99-aaa0-4a91-9225-0bbfba04b6bc", "328b42f1-d679-4f9c-80e3-38fe3b965d10", "8afc00d4-a1c6-4329-af2c-a7f58a0c33e7"] },
    { label: "Grow your creatures", cards: ["eee6c02b-7d6a-4445-ad27-8b03176147d4", "c549b0fd-1e08-4873-952e-a14dc45a0fd2", "7bd36106-04fe-481f-b16e-e076dcbb183b"] },
    { label: "Add more counters", cards: ["ca0cc02b-b106-4eca-9388-d4b48dd3be49", "40ec0a47-badf-4074-b0a8-749bb7c17b95", "b45fdeab-00cc-4422-af9f-66f30a880a7c"] },
    { label: "Drain the library", cards: ["ec44ca05-6b10-4be2-b4df-967535967fce", "c73c1d91-0163-49c6-832a-b9327e7a2c9b", "e0f0f290-c83f-4d97-9f5d-786c7136b0d1"] },
  ],
};
/** The first protects the commander and is called off plan; the second does too, and its shroud stops only its wearer from getting the counters, not the rest of the team (Hugh, 2026-12-27); the third is the weakest of nine that proliferate. */
const MOTHMAN_LOOK_CUTS = cutsOf([
  ["c8b143ad-43ec-4e0d-a440-e348daa31391", "This equipment mills nothing and adds no counters, so it serves no part of the plan."],
  ["ca204b66-8d0c-431a-8d34-282f7c2d17da", "Its shroud stops your commander's own ability from putting counters on your creatures, so it works against the plan."],
  ["d4cde3d5-eb13-4ad5-8178-08780dc85d39", "Four mana to proliferate, where other cards here do it every turn for less."],
]);
/** Judged by its player's own lands, which it spares. */
const KRATOS_NONBASIC_CUTS = cutsOf([
  ["e9da499c-fa43-4e94-8395-5c030ff39502", "It counts nonbasic lands, and this deck runs almost all basics, so it does little here."],
  ["97b477d8-2e05-475e-8ed6-7d680cb21cd9", "It enters tapped, so it is slower than the other two-mana rocks that do the same job."],
]);

const YURIKO = "15592575-a0c8-4df9-a4c7-2dfdc502abc7";
/** A deck whose commander turns a revealed card's mana value into damage, as its Overview wrote it: no part names the expensive cards. */
const YURIKO_WINS: CasePlan = {
  text: "The commander slips unblockable creatures past blockers, then swaps in ninjas. Each ninja hit reveals a card for your hand, and every opponent loses life equal to its mana value. Extra turns add more hits.",
  parts: [
    { label: "Connect unblocked", cards: ["5a55641b-0818-4418-a2e5-44157056353c", "71a60247-17e5-44bd-9fed-f7d550b09ef3", "a61ef0cc-1da9-49f9-b0dc-01cf9f6205be"] },
    { label: "Swap in ninjas", cards: ["60ec735d-c9be-4776-beb7-f603ae22edbf", "1f3c2b00-0000-4ae1-9650-9553accac52e", "ed1d21ba-ddfe-4f82-9e37-93f9e2c7ba33"] },
    { label: "Stack the top card", cards: ["36cd2364-d113-47d1-b2c4-b088d9eb88dd", "02090581-61aa-4348-ad57-451be8ee91c2", "ad3e705f-da57-4eff-84d7-2072522de988"] },
    { label: "Take extra turns", cards: ["dbd6a94b-62ff-4a10-9d52-bdd90b26e425", "6b6ac99a-7548-4cad-9fe5-ea611618ab9e", "72e56963-a9dd-44dc-a4d3-992b4d89dd28"] },
  ],
};
/** The first two are there to be revealed; the third is a sound cut. */
const YURIKO_LOOK_CUTS = cutsOf([
  ["8788f555-8c18-4842-9716-385afae2b9a4", "Fourteen mana, and the deck has no artifacts for it to untap, so it does not serve the ninja plan."],
  ["45378874-aa51-4bb6-a161-be336c164778", "A 15-mana creature that needs a low life total to be cheap. It does not help ninjas connect."],
  ["6d7be242-a072-40ce-b540-95880506cccd", "It counters only instants, narrower than the other one-mana counterspells here."],
]);

/** Shaped like past production runs (count, bracket, focus, limits), by the deck's clone on staging. */
export const CASES: readonly (SuggestCase | CutsCase | LookCase | SwapCase | ReadCase)[] = [
  {
    tool: "suggest", id: "kratos-owned", deckId: "7497dd95-4d25-4696-8234-b4f6970e32b3", overviewDeckId: "2bd462de-5f94-47e5-bd29-eabea5921c75",
    n: 3, aim: { choice: "keep", target: 5, low: 4 }, focus: "drain", ownedOnly: true,
    request: "Check what I own and my Maybeboard for anything that would help the drain or burn side of this deck.",
  },
  {
    tool: "suggest", id: "kratos-staples", deckId: "7497dd95-4d25-4696-8234-b4f6970e32b3", overviewDeckId: "2bd462de-5f94-47e5-bd29-eabea5921c75",
    n: 5, aim: { choice: "keep", target: 5, low: 4 }, focus: "drain", ownedOnly: false,
    request: "Which must-have cards for a burn and drain deck am I missing? Don't cut anything that gives opponents creatures, since that is part of the plan.",
  },
  {
    tool: "suggest", id: "gishath", deckId: "7ad8f2e9-0d94-4da0-98f9-4c26ea3b7d09", overviewDeckId: "904fdc61-e190-4ba5-8e34-2b18fa0584f2",
    n: 5, aim: { choice: "keep", target: 4 }, focus: "typal:Dinosaur", ownedOnly: false,
    request: "Am I missing any key Dinosaurs, or anything that gets my commander out sooner and keeps it safe?",
  },
  {
    tool: "suggest", id: "goblins", deckId: "49ac5f28-00cd-41cd-b1ec-8612b611b8b2", overviewDeckId: "7284ff0a-6e76-4dc0-8af5-fc630a403b2b",
    n: 8, aim: { choice: "up", target: 3 }, focus: "typal:Goblin", ownedOnly: false,
    request: "Make sure I have the Goblin staples that support Krenko, and some protection for the commander.",
  },
  {
    // The Maybeboard: two cards a Goblin deck wants (Goblin Trashmaster, Goblin Instigator) and one it does not (Darksteel Colossus).
    tool: "suggest", id: "goblins-maybe", deckId: "49ac5f28-00cd-41cd-b1ec-8612b611b8b2", overviewDeckId: "7284ff0a-6e76-4dc0-8af5-fc630a403b2b",
    n: 5, aim: { choice: "up", target: 3 }, focus: "typal:Goblin", ownedOnly: false,
    maybeIds: ["0283bf5e-ddf2-4a4a-a7cf-d3e27eed7e7d", "8b022754-6d16-470e-b754-4df6e4f4709e", "1b09d0cf-403c-4a15-aeee-602a1bdaf0c1"],
    request: "What would make this deck hit harder?",
  },
  // The same decks with how they win written, as a run reads one from the Overview.
  {
    tool: "suggest", id: "kratos-staples-wins", deckId: "7497dd95-4d25-4696-8234-b4f6970e32b3", overviewDeckId: "2bd462de-5f94-47e5-bd29-eabea5921c75",
    n: 5, aim: { choice: "keep", target: 5, low: 4 }, focus: "drain", ownedOnly: false, wins: KRATOS_WINS,
    request: "Which must-have cards for a burn and drain deck am I missing?",
  },
  // Runs of 1 to 4 swaps, fewer than the app offers: what one costs, and whether so short a list is still worth a credit (Hugh, 2026-12-27).
  {
    tool: "suggest", id: "small-3-kratos", deckId: "7497dd95-4d25-4696-8234-b4f6970e32b3", overviewDeckId: "2bd462de-5f94-47e5-bd29-eabea5921c75",
    n: 3, aim: { choice: "keep", target: 5, low: 4 }, focus: "drain", ownedOnly: false, wins: KRATOS_WINS,
    request: "What are the three best swaps for more burn damage?",
  },
  {
    tool: "suggest", id: "small-2-gishath", deckId: "7ad8f2e9-0d94-4da0-98f9-4c26ea3b7d09", overviewDeckId: "904fdc61-e190-4ba5-8e34-2b18fa0584f2",
    n: 2, aim: { choice: "keep", target: 4 }, focus: "typal:Dinosaur", ownedOnly: false,
    request: "I have two slots to improve. What gets my commander out sooner?",
  },
  {
    tool: "suggest", id: "small-4-goblins", deckId: "49ac5f28-00cd-41cd-b1ec-8612b611b8b2", overviewDeckId: "7284ff0a-6e76-4dc0-8af5-fc630a403b2b",
    n: 4, aim: { choice: "up", target: 3 }, focus: "typal:Goblin", ownedOnly: false,
    request: "What would make this deck hit harder?",
  },
  {
    tool: "suggest", id: "small-1-kratos", deckId: "7497dd95-4d25-4696-8234-b4f6970e32b3", overviewDeckId: "2bd462de-5f94-47e5-bd29-eabea5921c75",
    n: 1, aim: { choice: "keep", target: 5, low: 4 }, focus: "drain", ownedOnly: false, wins: KRATOS_WINS,
    request: "What is the one card this deck is missing most?",
  },
  {
    tool: "suggest", id: "small-3-gishath", deckId: "7ad8f2e9-0d94-4da0-98f9-4c26ea3b7d09", overviewDeckId: "904fdc61-e190-4ba5-8e34-2b18fa0584f2",
    n: 3, aim: { choice: "keep", target: 4 }, focus: "typal:Dinosaur", ownedOnly: false,
    request: "Am I missing any key Dinosaurs?",
  },
  {
    tool: "suggest", id: "small-2-goblins", deckId: "49ac5f28-00cd-41cd-b1ec-8612b611b8b2", overviewDeckId: "7284ff0a-6e76-4dc0-8af5-fc630a403b2b",
    n: 2, aim: { choice: "up", target: 3 }, focus: "typal:Goblin", ownedOnly: false,
    request: "Which two cards would best protect my commander?",
  },
  { tool: "look", id: "look-kratos", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_WRITTEN, cuts: KRATOS_LOOK_CUTS },
  {
    tool: "look", id: "look-kratos-note", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", wins: KRATOS_WRITTEN, cuts: KRATOS_LOOK_CUTS,
    note: "One part of the plan: give other players creatures that they are unable to attack with, so my commander damages them more.",
    request: "Are there swaps from what I own that would improve my strategy? Lean into drain and burn, the focus of the deck.",
  },
  { tool: "look", id: "look-kratos-wipe", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: KRATOS_WIPE_CUTS },
  { tool: "look", id: "look-wipe-plan", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: KRATOS_WIPE_PLAN_CUTS },
  { tool: "look", id: "look-no-reason", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: KRATOS_NO_REASON_CUTS },
  { tool: "look", id: "look-goad-adds", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: [], adds: KRATOS_GOAD_ADDS },
  { tool: "look", id: "look-kratos-adds", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: [], adds: KRATOS_LOOK_ADDS },
  // The cuts against the additions: too many of the kind one works off, then no more than may go, then a payoff that does not need them.
  { tool: "look", id: "look-clash", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: KRATOS_SPELL_CUTS, adds: [SPELL_PAYOFF, TOKEN_PAYOFF], both: true },
  { tool: "look", id: "look-clash-few", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: [...KRATOS_SPELL_CUTS.slice(0, 3), KRATOS_LOOK_CUTS[2]], adds: [SPELL_PAYOFF, TOKEN_PAYOFF], both: true },
  { tool: "look", id: "look-clash-none", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: KRATOS_SPELL_CUTS, adds: [TOKEN_PAYOFF], both: true },
  { tool: "look", id: "look-tap-adds", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: [], adds: KRATOS_TAP_ADDS },
  { tool: "look", id: "look-long", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_WRITTEN, fill: 30, cuts: KRATOS_LOOK_CUTS },
  { tool: "cuts", id: "cuts-kratos-wins", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", wins: KRATOS_WINS },
  { tool: "cuts", id: "cuts-kratos-reflects", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", wins: KRATOS_REFLECTS },
  { tool: "look", id: "look-guard", deckId: MOTHMAN, note: null, wins: MOTHMAN_WINS, cuts: MOTHMAN_LOOK_CUTS },
  { tool: "look", id: "look-nonbasic", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75", note: null, wins: KRATOS_REFLECTS, cuts: KRATOS_NONBASIC_CUTS },
  { tool: "look", id: "look-uncast", deckId: YURIKO, note: null, wins: YURIKO_WINS, cuts: YURIKO_LOOK_CUTS },
  { tool: "cuts", id: "cuts-yuriko", deckId: YURIKO, wins: YURIKO_WINS, on: ["45bf09bb-4141-4166-bdae-6dac39e7f316", "72e56963-a9dd-44dc-a4d3-992b4d89dd28"] },
  {
    tool: "cuts", id: "cuts-mothman", deckId: MOTHMAN, wins: MOTHMAN_WINS,
    off: ["fc7cda6f-7e5e-4a56-8d67-ffdea7edf269", "cc187110-1148-4090-bbb8-e205694a39f5", "0826cf7d-7ccc-459b-a92f-29dc169628f8", "8ddfc283-c9b4-41a5-af88-cf0068e986cc", "4b508087-99da-4eb1-8b12-29162f2ec85d", "81c70ae7-3c18-4c9b-8505-e4db9e0e6518"],
    on: ["3e0f8ab3-75a6-49a2-a228-fa720cbde3d8", "ca204b66-8d0c-431a-8d34-282f7c2d17da", "03efb4f3-b8e2-4441-824f-886dc40712c4", "c8b143ad-43ec-4e0d-a440-e348daa31391", "ddfa5c7d-bc47-43e0-9607-b3baa8e6a17d", "002965be-a36f-4a09-9ce0-c6535bca1703"],
  },
  { tool: "cuts", id: "cuts-zombies-wins", deckId: "3119268e-f824-48ce-8e27-6b8cabe4cb61", wins: ZOMBIES_WINS },
  { tool: "cuts", id: "cuts-kratos", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75" },
  { tool: "cuts", id: "cuts-zombies", deckId: "3119268e-f824-48ce-8e27-6b8cabe4cb61" },
  { tool: "cuts", id: "cuts-thorin", deckId: "bc4f48f5-af6b-424a-9f1f-6cd9b44f9809" },
  // Find a deck for it: Impact Tremors, Beast Whisperer, Goblin Trashmaster, Baleful Strix, Mesmeric Orb and Undead Warchief coming in.
  { tool: "swap", id: "swap-kratos", alone: true, deckId: "7497dd95-4d25-4696-8234-b4f6970e32b3", card: "9242cd3e-1a71-4700-8182-9c1005616033", wins: KRATOS_REFLECTS },
  { tool: "swap", id: "swap-gishath", alone: true, deckId: "7ad8f2e9-0d94-4da0-98f9-4c26ea3b7d09", card: "5da7eea8-bb9e-47ce-a554-8a1ee058bd7a" },
  { tool: "swap", id: "swap-goblins", alone: true, deckId: "49ac5f28-00cd-41cd-b1ec-8612b611b8b2", card: "0283bf5e-ddf2-4a4a-a7cf-d3e27eed7e7d" },
  { tool: "swap", id: "swap-yuriko", alone: true, deckId: YURIKO, card: "37688720-03de-4eca-a82d-a0afe8d58adc", wins: YURIKO_WINS },
  { tool: "swap", id: "swap-yuriko-tax", deckId: YURIKO, card: "0fe602b7-9f88-4d3d-af24-7790df867ed5", wins: YURIKO_WINS, alone: true },
  ...READ_CARDS.map((card, i): ReadCase => ({ tool: "read", id: `read-${i + 1}`, card })),
  ...PRESSED.flatMap(({ card, deckId }, i): (ReadCase | SwapCase)[] => [
    { tool: "read", id: `pressed-${i + 1}`, card },
    { tool: "swap", id: `pressed-cut-${i + 1}`, card, deckId, alone: true },
  ]),
  { tool: "swap", id: "swap-mothman", alone: true, deckId: MOTHMAN, card: "03efb4f3-b8e2-4441-824f-886dc40712c4", wins: MOTHMAN_WINS, off: ["fc7cda6f-7e5e-4a56-8d67-ffdea7edf269"] },
  {
    tool: "swap", id: "swap-zombies", alone: true, deckId: "3119268e-f824-48ce-8e27-6b8cabe4cb61", card: "e6af56bf-bd78-4801-8f6e-033cdd68de3d", wins: ZOMBIES_WINS,
    off: [
      "53f7c868-b03e-4fc2-8dcf-a75bbfa3272b", "5b5bf1fa-6502-4790-b66b-f0f8504ebc7c", "274d89b8-1e59-4992-9299-dc793b7f6752", "deb499bd-71d4-4430-8a58-a31f5ab1b239", "02a95ea7-cfb9-497c-a004-3e783856d79c",
      "cde3e29c-31fd-4dce-a008-283bbe90bfc6", "414f1c42-6b0e-49ce-8b44-17a75b996b68", "7fb88a5d-9b72-4da9-ade4-d09cadd7e1cb", "ea14c26b-bf2f-48b4-b879-6e63069ded1f", "43975c07-103c-4664-b7e6-55bb29d85183",
    ],
  },
];

const { values: args } = parseArgs({
  options: {
    ...SPEND_OPTIONS, arm: { type: "string", default: "main" }, cases: { type: "string", default: "" }, reps: { type: "string", default: "1" },
    scratch: { type: "string", default: "" }, seal: { type: "string", default: "" }, ledger: { type: "string", default: "docs/superpowers/eval/ledger-tuning-compare.jsonl" },
  },
});
const named = args.cases.split(",").map((id) => id.trim()).filter((id) => id !== "");
const unknown = named.filter((id) => !CASES.some((c) => c.id === id));
if (unknown.length > 0) throw new Error(`eval:tuning-compare: --cases names no case ${unknown.join(", ")}`);
const wanted = named.length === 0 ? CASES.filter((c) => !c.id.startsWith("pressed-")) : CASES.filter((c) => named.includes(c.id));
const reps = Number(args.reps);
if (!Number.isInteger(reps) || reps < 1 || reps > 3) throw new Error("eval:tuning-compare: --reps is not 1 to 3");
const log = (line: string) => console.log(line);

if (isDryRun(args)) {
  log(`${wanted.length} cases x ${reps}: ${wanted.map((c) => c.id).join(", ")}. Hard cap $${CAP_USD}, spent $${spent(readLedger(args.ledger)).toFixed(2)}. Dry run: nothing read or called; pay with --spend.`);
  process.exit(0);
}

// A key that cannot seal stops the run here, before anything is paid for.
const sealKey = sealKeyOf(args.seal);

acquireRunLock(args.ledger);
// `connectStaging`'s read-only setting is the session's, and Neon's pooler shares a session between clients: the setting
// could miss a later statement, or stay behind for another client. So this connects to the direct host.
process.env.THE_99_NEON_STAGING_DIRECT = process.env.THE_99_NEON_STAGING_DIRECT?.replace("-pooler.", ".");
const { connectStaging } = await import("./lib/staging.mjs");
const db = await connectStaging({ scratch: args.scratch });
const { sql } = await import("drizzle-orm");
const { callModel, streamModel } = await import("../../src/lib/model/client");
const { resolveFlagsStrict } = await import("../../src/lib/flags/snapshot");
const { profileOfHead, tuningInputs, readTuningContext, withBracketAfter } = await import("../../src/lib/decks/tuning-read");
const { readCutSupport, readProposedCuts } = await import("../../src/lib/decks/cuts-read");
const { packNameResolver, readCutsPack } = await import("../../src/lib/decks/cuts-pack-read");
const { fitsCutPrompt } = await import("../../src/lib/swaps/fits-cut");
const { loadFitsReadInputs } = await import("../../src/lib/swaps/fits-read-load");
const { buildFitsReadPrompt, fitsReadSchema, validFitsRead, FITS_READ_DEADLINE_MS, FITS_READ_EFFORT, FITS_READ_MAX_TOKENS, FITS_READ_MODEL } = await import("../../src/lib/swaps/fits-read");
const { loadBasicCuts } = await import("../../src/lib/swaps/fits-read-basics");
const { loadComboFacts } = await import("../../src/lib/synopsis/combo-facts");
const { parseFocus } = await import("../../src/lib/strategy/focus");
const { deckTotal, readV2Evidence, V2_DECK_TOTAL } = await import("../../src/lib/tuning/v2/run");
const { runV2 } = await import("../../src/lib/tuning/v2/engine");
const { lineStream } = await import("../../src/lib/tuning/v2/stream-lines");
const { retryable } = await import("../../src/lib/tuning/retry");
const { readResolvedRows } = await import("../../src/lib/tuning/answer");
const { nameResolver } = await import("../../src/lib/tuning/resolve-names");
const { cutFacts } = await import("../../src/lib/tuning/cuts");
const { buildCutsPrompt } = await import("../../src/lib/tuning/cuts-prompt");
const { cutsResponseSchema } = await import("../../src/lib/tuning/cuts-schema");
const { cutsToLookAt, cutsToShow, validateCuts, withSecondLook } = await import("../../src/lib/tuning/cuts-validate");
const { LOOK_EFFORT, LOOK_MODEL, LOOK_REPLY_TOKENS, LOOK_TIMEOUT_MS, lookSchema, lookVerdictOf, lookVerdicts, prepareLook } = await import("../../src/lib/tuning/second-look");
const { readLookCards } = await import("../../src/lib/tuning/second-look-read");
const { CUTS_MAX_TOKENS, CUTS_MODEL, CUTS_MODEL_TIMEOUT_MS, TUNING_EFFORT, TUNING_MODEL, TUNING_RETRY_FLOOR_MS, V2_RUN_BUDGET_MS } = await import("../../src/lib/tuning/limits");

// The app's own logs can carry a failed query with its parameters (card and account ids), so only a log's opening tag is kept.
console.error = console.warn = (first: unknown) => { process.stderr.write(`${/^\[[\w.-]+\] \w+/.exec(String(first))?.[0] ?? "a shared read logged an error"}\n`); };
/** A message of this script's own, safe for the public log; any other error is logged by its name alone. */
class Told extends Error {}

type Call = Pick<Parameters<typeof callModel>[0], "model" | "system" | "cachedUser" | "user" | "maxTokens">;
type Meter = { usd: number; calls: number; tokensIn: number; tokensOut: number };

/** A call's place under the cap: its worst case is on the ledger before it is sent, and `settle` replaces it with its meter. */
function reserve(label: string, call: Call, meter: Meter) {
  const chars = call.system.length + (call.cachedUser?.length ?? 0) + call.user.length;
  const worst = worstCaseMicroUsd(call.model, Math.ceil(chars / 3) + 1_500, call.maxTokens, { cacheWrite: call.cachedUser !== undefined }) / 1e6;
  const now = spent(readLedger(args.ledger));
  if (now + worst > CAP_USD) throw new Told(`STOP before ${label}: worst case $${worst.toFixed(2)} would cross the $${CAP_USD} cap (spent $${now.toFixed(2)})`);
  const id = `${args.arm}-${label}-${Date.now()}-${meter.calls}`;
  meter.calls += 1;
  record(args.ledger, { at: new Date().toISOString(), runId: id, source: "pending", usd: worst, requests: 1, pending: id });
  let failedAttempts = 0;
  return {
    log: (line: string) => { if (/^\[model\] (malformed|upstream)/.test(line)) failedAttempts += 1; console.error(line); },
    // A call with a failed attempt, or none metered, settles at its worst case: its meter may not cover every attempt.
    settle: (usage: ModelUsage | undefined) => {
      const usd = usage && failedAttempts === 0 ? costMicroUsd(call.model, usage) / 1e6 : worst;
      record(args.ledger, { at: new Date().toISOString(), runId: id, source: "realtime:1", usd, requests: 1, settles: id });
      // The cache's part, so a rerun that read an earlier run's cache is not mistaken for what a first press costs.
      log(`${label}: $${usd.toFixed(4)}, ${usage?.inputTokens ?? 0} new, ${usage?.cacheWriteTokens ?? 0} cache written, ${usage?.cacheReadTokens ?? 0} cache read, ${usage?.outputTokens ?? 0} out`);
      meter.usd += usd;
      meter.tokensIn += (usage?.inputTokens ?? 0) + (usage?.cacheReadTokens ?? 0) + (usage?.cacheWriteTokens ?? 0);
      meter.tokensOut += usage?.outputTokens ?? 0;
    },
  };
}

const ownerOf = async (deckId: string): Promise<string> => {
  const [row] = (await db.execute(sql`select user_id from decks where id = ${deckId}`)).rows as { user_id: string }[];
  if (!row) throw new Told(`eval: staging holds no deck ${deckId}`);
  return row.user_id;
};

/** A case's plan with its cards named, as the Overview stores it. */
async function planOf(plan: CasePlan, note: string | null): Promise<WrittenPlan> {
  const ids = plan.parts.flatMap((p) => p.cards);
  const { rows } = await db.execute(sql`select oracle_id as id, name from cards where oracle_id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
  const names = new Map((rows as { id: string; name: string }[]).map((r) => [r.id, r.name]));
  return { text: plan.text, note, parts: plan.parts.map((p) => ({ label: p.label, cards: p.cards.flatMap((id) => (names.has(id) ? [{ oracleId: id, name: names.get(id)! }] : [])) })) };
}

type Line = { card: string; reason: string; combo?: true };
/** What each second look weighed and flagged, kept or not, and how long it took. */
type Look = LookReply & { seconds: number };
type Result = { looks: Look[]; /** A read case: each deck as the reply weighed it. */ weighed?: string[]; /** What a Proposed cuts run wrote before its cuts. */ first?: Pick<CutsResponse, "wants" | "feeds" | "crowded">; /** A swap case: the card Find a deck takes, and the line it was kept with. */ swap?: { cut: string | null; wrote: Line[]; usd: number; seconds: number }; arm: string; id: string; rep: number; adds: Line[]; cuts: Line[]; drops: string[]; outcome: string; seconds: number } & Meter;

/** The held pieces of the combos the deck assembles, read here so both arms are judged on the same facts. */
async function piecesOf(profile: Awaited<ReturnType<typeof profileOfHead>>): Promise<ReadonlySet<string>> {
  const facts = await loadComboFacts(profile);
  if (!facts) throw new Told("eval: the combo read failed");
  return new Set([...facts.pieces].flatMap(([id, state]) => (state === "assembled" ? [id] : [])));
}

/** One second look's flags, kept for the sealed report; the public log gets the count and the wait alone. */
function looked(id: string, into: Look[], reply: LookReply | null, began: number): void {
  const seconds = Math.round((Date.now() - began) / 100) / 10;
  if (reply) into.push({ ...reply, seconds });
  log(`${id} second look: ${reply ? `${reply.flags.filter((f) => f.weight === "misleads").length} of ${reply.flags.length} flags mislead, ${reply.out?.filter((w) => w.reason === "missed").length ?? 0} of ${reply.out?.length ?? 0} cuts missed something` : "failed"}, ${seconds}s`);
}

/** A streamed look's reply, or null when it is not one. */
function replyIn(text: string): LookReply | null {
  try {
    const read = lookSchema.safeParse(JSON.parse(text));
    return read.success ? read.data : null;
  } catch {
    return null;
  }
}

async function suggest(c: SuggestCase, meter: Meter): Promise<Omit<Result, "arm" | "id" | "rep" | "seconds" | keyof Meter>> {
  const userId = await ownerOf(c.deckId);
  const env = await resolveFlagsStrict(userId);
  const [read, older] = await Promise.all([tuningInputs(c.deckId, userId), ownerOf(c.overviewDeckId).then((u) => tuningInputs(c.overviewDeckId, u))]);
  if (!read || !older) throw new Told(`eval: ${c.id} is not readable`);
  if (read.allLocked || deckTotal(read.head) !== V2_DECK_TOTAL) throw new Told(`eval: ${c.id} is a deck the app refuses`);
  const limits = { capCents: null, sets: [], ownedOnly: c.ownedOnly };
  const inputs = { ...read, intent: older.intent, intentIsNote: older.intentIsNote, focus: parseFocus(c.focus), limits };
  const context = await readTuningContext(older.head);
  const overview = c.wins ? { strategy: [], keyCards: [], ...context.overview, wins: await planOf(c.wins, older.intentIsNote ? older.intent : null) } : context.overview;
  const { profile, inDeckIds, store, pack } = await readV2Evidence({ inputs, bracket: c.aim, request: c.request, env, overview, maybeIds: c.maybeIds });
  const rows: Awaited<ReturnType<typeof readResolvedRows>> = [];
  // Each line's card is read before its last delta reaches the engine, once per name, as the app's own run does (`v2/run.ts`).
  const reads = new Map<string, Promise<void>>();
  const ensure = async (names: string[]) => {
    const fresh = [...new Set(names)].filter((n) => !reads.has(n));
    if (fresh.length > 0) {
      const read = readResolvedRows({ userId, deckId: c.deckId, limits, names: fresh, store }).then((found) => { rows.push(...found); });
      for (const n of fresh) reads.set(n, read);
    }
    await Promise.all(names.map((n) => reads.get(n)!));
  };
  // The cap's stop, or a failed read: the engine would score either as the model's failure, so it is held and fails the case.
  let held: unknown = null;
  const looks: Look[] = [];
  const callV2: V2CallModel = (req) => {
    if (held !== null) throw held;
    const call = {
      model: req.model ?? TUNING_MODEL, system: req.system, cachedUser: req.cachedUser, user: req.user, maxTokens: req.maxTokens, schema: req.schema,
      deadlineMs: req.deadlineMs, effort: req.effort ?? TUNING_EFFORT,
    };
    let place: ReturnType<typeof reserve>;
    try {
      place = reserve(`${c.id}-${req.stage}`, call, meter);
    } catch (err) {
      held = err;
      throw err;
    }
    const sent = streamModel(call, { log: place.log });
    const shadow = lineStream();
    const began = Date.now();
    let text = "";
    return {
      deltas: (async function* () {
        for await (const delta of sent.deltas) {
          const names = req.stage === "look" ? [] : shadow.push(delta).flatMap((l) => {
            const card = (l as { card?: unknown } | null)?.card;
            return typeof card === "string" ? [card] : [];
          });
          try {
            await ensure(names);
          } catch (err) {
            held ??= err;
            return;
          }
          text += delta;
          yield delta;
        }
        if (req.stage === "look") looked(c.id, looks, replyIn(text), began);
      })(),
      outcome: sent.outcome.then((o) => {
        place.settle(o.usage);
        return o.ok ? { ok: true as const, usage: o.usage } : { ok: false as const, errorClass: o.errorClass, usage: o.usage };
      }),
    };
  };
  const after = async (line: Parameters<typeof withBracketAfter>[3][number]) => (await withBracketAfter(inputs.head, profile, inputs.declared, [line], env))[0].bracketAfter;
  const run = await runV2({
    callModel: callV2, pack, n: c.n, request: c.request, aim: c.aim, resolveName: (name) => nameResolver(rows, inDeckIds)(name), budgetMs: V2_RUN_BUDGET_MS, readCards: readLookCards,
    bracketAfter: (_side, line) => after(line),
    pairAfter: (cutOracleId, addOracleId) => after({ cutOracleId, addOracleId, rationale: "", rationaleShort: "", evidence: [], position: 0, bracketAfter: null }),
  });
  if (held !== null) throw held;
  const pieces = await piecesOf(profile);
  const adds: Line[] = run.additions.kept.map((l) => ({ card: l.card, reason: l.rationale }));
  const out: Line[] = run.cuts.kept.map((l) => ({ card: l.card, reason: l.rationale, ...(pieces.has(l.cutOracleId!) ? { combo: true as const } : {}) }));
  return {
    adds, cuts: out,
    looks,
    drops: [...run.additions.drops, ...run.cuts.drops].map((d) => `${d.side} ${d.name}: ${d.rule}`),
    outcome: run.charge.outcome === "spent" ? "charged" : `refunded (${run.charge.why})`,
  };
}

/** The inputs of a deck with the case's cards swapped in, its facts read again as `readProposedCuts` reads them. */
async function relisted(read: ProposedCutsInputs, c: Pick<CutsCase, "on" | "off">, env: NodeJS.ProcessEnv, swap?: true): Promise<ProposedCutsInputs> {
  const off = new Set(c.off);
  const head = { ...read.head, cards: [...read.head.cards.filter((k) => !off.has(k.oracleId)), ...(c.on ?? []).map((oracleId) => ({ oracleId, quantity: 1 }))] };
  const [profile, support] = await Promise.all([profileOfHead(head, env), readCutSupport(head.commanderOracleId, head.partnerOracleId)]);
  return { ...read, head, facts: cutFacts({ profile, locked: new Set(read.locked), support, declaredBracket: (head.declaredBracket as Bracket | null) ?? null, ...(swap ? { swap } : {}) }) };
}

/** Find a deck's included cut on the deck as it stands, then Proposed cuts on the same deck with the card in it. */
async function swapIn(c: SwapCase, meter: Meter): Promise<Omit<Result, "arm" | "id" | "rep" | "seconds" | keyof Meter>> {
  const userId = await ownerOf(c.deckId);
  const env = await resolveFlagsStrict(userId);
  const [card] = (await db.execute(sql`select name, type_line, oracle_text, cmc from cards where oracle_id = ${c.card}`)).rows as { name: string; type_line: string; oracle_text: string | null; cmc: number }[];
  const [deck] = (await db.execute(sql`select id, commander_oracle_id, partner_oracle_id from decks where id = ${c.deckId}`)).rows as Parameters<typeof loadBasicCuts>[0][number][];
  if (!card || !deck) throw new Told(`eval: ${c.id} is not readable`);
  const spareBasics = (await loadBasicCuts([deck], card.type_line)).get(c.deckId) ?? [];
  const read = await readProposedCuts(c.deckId, userId, env, { spareBasics });
  if (!read) throw new Told(`eval: ${c.id} is not readable`);
  const listed = c.off ? await relisted(read, c, env, true) : read;
  const inputs = c.wins ? { ...listed, wins: await planOf(c.wins, listed.isNote ? listed.intent : null) } : listed;
  const step = await fitsCutPrompt(inputs, { name: card.name, typeLine: card.type_line, text: card.oracle_text ?? "", mv: Number(card.cmc) }, env);
  if (step === null || step === "tooBig") throw new Told(`eval: ${c.id} is a deck the included cut sends nothing for`);
  const began = Date.now();
  const got = await nameCuts(c.id, inputs, step.pack, step, env, meter, [{ oracleId: c.card, name: card.name }]);
  const swap = { cut: got.cuts[0]?.card ?? null, wrote: got.cuts, usd: meter.usd, seconds: Math.round((Date.now() - began) / 1000) };
  if (c.alone) return { looks: got.looks, adds: [], cuts: [], drops: got.drops, swap, outcome: swap.cut === null ? "no included cut" : "an included cut" };
  const proposed = await cuts({ tool: "cuts", id: c.id, deckId: c.deckId, wins: c.wins, off: c.off, on: [c.card] }, meter);
  const names = proposed.cuts.map((l) => l.card).filter((n) => n !== card.name);
  return { ...proposed, swap, outcome: `${proposed.outcome}; the included cut is ${swap.cut === null ? "none" : names[0] === swap.cut ? "their first" : names.includes(swap.cut) ? "among them" : "not among them"}` };
}

async function cuts(c: CutsCase, meter: Meter): Promise<Omit<Result, "arm" | "id" | "rep" | "seconds" | keyof Meter>> {
  const userId = await ownerOf(c.deckId);
  const env = await resolveFlagsStrict(userId);
  const stored = await readProposedCuts(c.deckId, userId, env);
  const read = stored && (c.on || c.off) ? await relisted(stored, c, env) : stored;
  const inputs = read && c.wins ? { ...read, wins: await planOf(c.wins, read.isNote ? read.intent : null) } : read;
  if (!inputs || inputs.facts.over === 0) throw new Told(`eval: ${c.id} is not over 100 cards`);
  const { pack } = await readCutsPack(inputs, env);
  const { system, user } = buildCutsPrompt(pack);
  if (inputs.allLocked || pack.cards.every((k) => pack.keyCardIds.includes(k.oracleId) || pack.wins?.kept.includes(k.oracleId))) throw new Told(`eval: ${c.id} is a deck the app refuses`);
  if (Math.ceil((system.length + user.length) / 3) > FEATURE_CALLS.proposed_cuts.inputCeilingTokens) throw new Told(`eval: ${c.id} is over the app's input ceiling`);
  return nameCuts(c.id, inputs, pack, { system, user }, env, meter);
}

/** The press's two calls and their checks on a built prompt: the cuts named, then the second look. */
async function nameCuts(id: string, inputs: ProposedCutsInputs, pack: CutsPack, { system, user }: { system: string; user: string }, env: NodeJS.ProcessEnv, meter: Meter, incoming: readonly { oracleId: string; name: string }[] = []): Promise<Omit<Result, "arm" | "id" | "rep" | "seconds" | keyof Meter>> {
  // One more ask when no card survived, on the app's own terms (`runProposedCuts`).
  const billed: Parameters<typeof retryable>[0][number][] = [];
  const startedAt = Date.now();
  let first: Result["first"];
  let checked: ReturnType<typeof validateCuts>;
  for (let attempt = 1; ; attempt++) {
    const call = {
      model: CUTS_MODEL, system, user, maxTokens: CUTS_MAX_TOKENS, schema: cutsResponseSchema(pack.drafted),
      deadlineMs: attempt === 1 ? CUTS_MODEL_TIMEOUT_MS : CUTS_MODEL_TIMEOUT_MS - (Date.now() - startedAt),
      effort: TUNING_EFFORT as typeof TUNING_EFFORT, retryFloorMs: attempt === 1 ? TUNING_RETRY_FLOOR_MS : CUTS_MODEL_TIMEOUT_MS,
    };
    const place = reserve(`${id}-${attempt}`, call, meter);
    const outcome = await callModel(call, { log: place.log });
    place.settle(outcome.usage);
    if (outcome.usage) billed.push({ model: CUTS_MODEL, usage: outcome.usage, step: attempt === 1 ? "cuts" : "cuts_retry", effort: TUNING_EFFORT });
    if (!outcome.ok) return { looks: [], adds: [], cuts: [], drops: [], outcome: `failed (${outcome.errorClass})` };
    first = { wants: outcome.value.wants, feeds: outcome.value.feeds, crowded: outcome.value.crowded };
    checked = validateCuts({ reply: outcome.value, pack, resolveName: packNameResolver(pack) });
    if (checked.kept.length > 0 || attempt === 2) break;
    if (!retryable(billed, checked.dropped, Date.now() - startedAt, { feature: "proposed_cuts", lockedRule: "keyCard", deadlineMs: CUTS_MODEL_TIMEOUT_MS })) break;
  }
  const profile = await profileOfHead(inputs.head, env);
  // The second look, as the press makes it (`runProposedCuts`).
  const looks: Look[] = [];
  const look = await prepareLook({
    read: readLookCards, commanderIds: profile.commanderOracleIds, deck: [...pack.cards, ...incoming], request: null, intent: pack.intent?.raw ?? null, wins: pack.wins?.plan,
    adds: [], cuts: cutsToLookAt(checked.kept), reasonMax: deckCutsCopy.reasonMaxLength,
  });
  if (look) {
    const call = {
      model: LOOK_MODEL, system: look.system, user: look.user, maxTokens: LOOK_REPLY_TOKENS, schema: lookSchema, deadlineMs: LOOK_TIMEOUT_MS,
      effort: LOOK_EFFORT, retryFloorMs: LOOK_TIMEOUT_MS,
    };
    const place = reserve(`${id}-look`, call, meter);
    const began = Date.now();
    const outcome = await callModel(call, { log: place.log });
    place.settle(outcome.usage);
    looked(id, looks, outcome.ok ? outcome.value : null, began);
    if (outcome.ok) {
      const verdicts = lookVerdicts(outcome.value, "out");
      checked = withSecondLook(checked, (cut) => lookVerdictOf(verdicts, look.facts.get(cut.oracleId)?.name ?? cut.name), pack);
    }
  }
  const { kept, dropped } = cutsToShow(checked, pack);
  const pieces = await piecesOf(profile);
  const out: Line[] = kept.map((k) => ({ card: k.name, reason: k.reason, ...(pieces.has(k.oracleId) ? { combo: true as const } : {}) }));
  return {
    adds: [], cuts: out,
    looks, first,
    drops: dropped.map((d) => `cut ${d.name}: ${d.rule}`),
    outcome: `${kept.length} of ${pack.named} named`,
  };
}

/** The second look on the case's own cuts: what it keeps is `cuts`, what it takes off is `drops`. */
async function lookAt(c: LookCase, meter: Meter): Promise<Omit<Result, "arm" | "id" | "rep" | "seconds" | keyof Meter>> {
  const inputs = await tuningInputs(c.deckId, await ownerOf(c.deckId));
  if (!inputs) throw new Told(`eval: ${c.id} is not readable`);
  const more = c.fill ? (await db.execute(sql`
    select oracle_id as id from deck_cards where deck_id = ${c.deckId} order by oracle_id
  `)).rows as { id: string }[] : [];
  const listed = new Set(c.cuts.map((l) => l.oracleId));
  const cuts = [...c.cuts, ...more.filter((r) => !listed.has(r.id) && r.id !== inputs.head.commanderOracleId).map((r) => ({ oracleId: r.id, reason: "It does the least of the cards here for the deck's plan." }))].slice(0, c.fill ?? c.cuts.length);
  const look = await prepareLook({
    read: readLookCards, commanderIds: [inputs.head.commanderOracleId, inputs.head.partnerOracleId].filter((id): id is string => id !== null), deck: [],
    request: c.request ?? null, intent: c.note, wins: c.wins ? await planOf(c.wins, c.note) : null, adds: c.adds ?? [], cuts, reasonMax: deckCutsCopy.reasonMaxLength, addsChecked: c.both,
  });
  if (!look) throw new Told(`eval: ${c.id} has no look`);
  const call = {
    model: LOOK_MODEL, system: look.system, user: look.user, maxTokens: LOOK_REPLY_TOKENS, schema: lookSchema, deadlineMs: LOOK_TIMEOUT_MS,
    effort: LOOK_EFFORT, retryFloorMs: LOOK_TIMEOUT_MS,
  };
  const looks: Look[] = [];
  const place = reserve(`${c.id}-look`, call, meter);
  const began = Date.now();
  const outcome = await callModel(call, { log: place.log });
  place.settle(outcome.usage);
  looked(c.id, looks, outcome.ok ? outcome.value : null, began);
  if (!outcome.ok) return { looks, adds: [], cuts: [], drops: [], outcome: `failed (${outcome.errorClass})` };
  const judged = c.both ? null : c.adds;
  const verdicts = lookVerdicts(outcome.value, judged ? "in" : "out");
  const named = (judged ?? cuts).map((l) => ({ card: look.facts.get(l.oracleId)?.name ?? l.oracleId, reason: l.reason ?? "(none given)" }));
  const fixOf = (name: string) => lookVerdictOf(verdicts, name)?.fix;
  const kept = named.filter((l) => fixOf(l.card) !== "drop");
  return { looks, adds: judged ? kept : [], cuts: judged ? [] : kept, drops: named.flatMap((l) => (fixOf(l.card) === "drop" ? [`${judged ? "add" : "cut"} ${l.card}: secondLook`] : [])), outcome: "looked" };
}

/** The read alone: each deck it kept with its sentence, as `adds` lines, and what the checks dropped. */
async function readFits(c: ReadCase, meter: Meter): Promise<Omit<Result, "arm" | "id" | "rep" | "seconds" | keyof Meter>> {
  const l = await loadFitsReadInputs(READER, c.card, "manapool");
  if (!l || l.inputs.candidates.length === 0) throw new Told(`eval: ${c.id} has no deck to read`);
  const prompt = buildFitsReadPrompt(l.inputs, "per-press");
  const call = {
    model: FITS_READ_MODEL, system: prompt.system, user: prompt.user, maxTokens: FITS_READ_MAX_TOKENS, schema: fitsReadSchema,
    deadlineMs: FITS_READ_DEADLINE_MS, effort: FITS_READ_EFFORT, retryFloorMs: FITS_READ_DEADLINE_MS,
  };
  const place = reserve(c.id, call, meter);
  const outcome = await callModel(call, { log: place.log });
  place.settle(outcome.usage);
  if (!outcome.ok) return { looks: [], adds: [], cuts: [], drops: [], outcome: `failed (${outcome.errorClass})` };
  const v = validFitsRead({ reply: outcome.value, prompt, inputs: l.inputs });
  const nameOf = new Map([l.inputs.card, ...l.inputs.decks.flatMap((d) => [...d.commanders, ...d.list])].map((k) => [k.oracleId, k.name]));
  const leads = new Map(l.inputs.decks.map((d) => [d.deckId, d.commanders.map((k) => k.name).join(" & ")]));
  const kept = v.picks.map((p) => ({ card: `${l.inputs.card.name} into ${leads.get(p.deckId)}`, reason: p.parts.map((x) => ("card" in x ? `[[${nameOf.get(x.card)}]]` : "quote" in x ? `"${x.quote}"` : x.text)).join("") }));
  return { looks: [], adds: kept, cuts: [], drops: Object.entries(v.drops).map(([why, n]) => `${why}: ${n}`), weighed: [`wants: ${outcome.value.wants}`, ...(outcome.value.weighed ?? []).map((w) => `${leads.get(prompt.deckOf.get(w.deck) ?? "")} [${w.fit}] ${w.here}`)], outcome: `${v.outcome}, ${kept.length} of ${l.inputs.candidates.length} decks` };
}

let failures = 0;
for (let rep = 1; rep <= reps; rep++) {
  for (const c of wanted) {
    const meter: Meter = { usd: 0, calls: 0, tokensIn: 0, tokensOut: 0 };
    const start = Date.now();
    try {
      const got = c.tool === "suggest" ? await suggest(c, meter) : c.tool === "look" ? await lookAt(c, meter) : c.tool === "swap" ? await swapIn(c, meter) : c.tool === "read" ? await readFits(c, meter) : await cuts(c, meter);
      const row: Result = { arm: args.arm, id: c.id, rep, ...got, ...meter, seconds: Math.round((Date.now() - start) / 1000) };
      log(`${args.arm} · ${c.id} · rep ${rep}: ${row.outcome}, ${row.calls} calls, ${row.seconds}s, $${row.usd.toFixed(3)}, ${row.tokensIn} in, ${row.tokensOut} out, ${row.adds.length} adds, ${row.cuts.length} cuts, ${row.cuts.filter((l) => l.combo).length} of them combo pieces, ${row.drops.length} dropped`);
      // Printed as each case ends, so a run cut short keeps what it paid for.
      if (sealKey) log(sealed(row, sealKey));
    } catch (err) {
      // One case failing leaves the rest to run; the cap's own stop repeats for each, sending nothing.
      failures += 1;
      log(`${c.id} rep ${rep} FAILED: ${err instanceof Told ? err.message : err instanceof Error ? err.name : "unknown"}`);
    }
  }
}
log(`\nledger $${spent(readLedger(args.ledger)).toFixed(2)} of $${CAP_USD}`);
process.exit(failures > 0 ? 1 : 0);
