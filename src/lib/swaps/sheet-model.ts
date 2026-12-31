/**
 * What the stand-ins sheet draws, from one `StandInsRead`. Pure, so every kind the design names is a unit test rather
 * than a browser walk: spells, lands, fetches, a partner deck, no role, nothing close, a sold-out original (F5).
 *
 * The sheet leads with at most three PICKS, each with its rules text, what it keeps and what it costs, then the rest as
 * one-line rows behind a press (three-picks round, approved by Hugh on Dec 27, 2026). The component draws this and
 * decides nothing. Copy is keyed here and never composed in JSX.
 */
import { swapToolsCopy } from "../copy/swap-tools";
import { isLandFace } from "../cards/facet";
import { shortName } from "../cards/short-name";
import { formatCents } from "../decks/price";
import { frontFaceOracle } from "../recs/faces";
import type { StandInsRead } from "./gather";
import { colorSource, type BasicType, type Color, type Drawback, type GivenUp } from "./land";
import { searchOf } from "./same-use";
import type { CardRow, Job, JobKey, StandIn } from "./stand-ins";

const copy = swapToolsCopy.sheet;

const COLOR_WORD: Record<Color, string> = { W: "white", U: "blue", B: "black", R: "red", G: "green" };
const TYPE_WORD: Record<BasicType, string> = {
  plains: "Plains", island: "Island", swamp: "Swamp", mountain: "Mountain", forest: "Forest",
};

/** `white`, `white and red`, `white, blue, and red`. */
export function listWords(words: readonly string[], joiner: "and" | "or"): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")}${words.length > 2 ? "," : ""} ${joiner} ${words.at(-1)}`;
}

const colorsText = (colors: readonly Color[]) => listWords(colors.map((c) => COLOR_WORD[c]), "and");
const article = (word: string) => `${/^[AEIOU]/.test(word) ? "an" : "a"} ${word}`;
/** `a Mountain or Forest card`: what a fetch finds. */
const typesText = (types: readonly BasicType[]) =>
  `${listWords(types.map((t, i) => (i === 0 ? article(TYPE_WORD[t]) : TYPE_WORD[t])), "or")} card`;

/** The front face's rules text as one paragraph, its reminder text dropped: what a pick prints under its name. */
export function rulesText(card: Pick<CardRow, "oracleText">): string {
  return frontFaceOracle(card.oracleText)
    .replace(/ ?\([^)]*\)/g, "")
    .split("\n").map((line) => line.trim()).filter(Boolean)
    .map((line) => (/[.!?:—"”]$/.test(line) ? line : `${line}.`))
    .join(" ");
}

export type StandInRow = {
  oracleId: string;
  name: string;
  imageUri: string | null;
  free: boolean;
  /** Soft-held by a brew: the availability marker's count. */
  soft: number;
  cents: number | null;
  foilOnly: boolean;
};

export type StandInPick = StandInRow & {
  rules: string;
  /** `saves $30.00`, or null for a free copy and for a sold-out original, which has no price to beat. */
  saves: string | null;
  /** What it still does of the original's work, a line each. */
  keeps: string[];
  /** What it costs or loses against it, a line each: never capped, never dropped. */
  costs: string[];
  /** That this commander's decks often play it, in words: no figure on a stand-in (Hugh's Q2). */
  played: string | null;
};

/** `note` is the one catch a row must not hide: a land that stays tapped. */
export type StandInMore = StandInRow & { note: string | null };

export type SheetModel = {
  picks: StandInPick[];
  more: StandInMore[];
  /** The heading over the picks and its note; the note is dropped where a pick costs over half, or there is no price to halve. */
  heading: string;
  headingNote: string;
  /** Said above a sold-out original's list. */
  lead: string | null;
  /** The press that opens `more`; null when there is none. */
  seeMore: string | null;
  /** The box drawn where no pick comes close; its body names the card. */
  noneClose: string | null;
  /** The one sentence drawn in place of everything: no role, no job here, sold out with nothing free. */
  sentence: string | null;
  /** Whether the foot's price provenance is drawn: only over a list. */
  foot: boolean;
};

const row = (s: StandIn): StandInRow => ({
  oracleId: s.card.oracleId, name: s.card.name, imageUri: s.card.imageUri,
  free: s.free, soft: s.soft, cents: s.cents, foilOnly: s.foilOnly,
});

/** An evasion job as the keyword both cards are about, `trample`, or the family's own word. */
function evasionWord(a: string, b: string): string {
  const both = Object.keys(copy.evasionWord).find((k) => a.includes(k) && b.includes(k));
  return both ? copy.evasionWord[both as keyof typeof copy.evasionWord] : copy.job.evasion;
}

type Place = keyof typeof copy.place;
/** Where a search puts the card it finds. */
function placeOf(text: string): Place | null {
  const at = text.indexOf("search your library");
  if (at < 0) return null;
  const rest = text.slice(at);
  const places: [Place, number][] = [
    ["hand", rest.search(/into your hand/)], ["graveyard", rest.search(/into your graveyard/)],
    ["battlefield", rest.search(/onto the battlefield/)], ["top", rest.search(/on top|from the top/)],
  ];
  return places.filter(([, i]) => i >= 0).sort((x, y) => x[1] - y[1])[0]?.[0] ?? null;
}

/** The subtypes a search names, which print capitalized. */
const SUBTYPE = /\b(?:aura|equipment|plains|island|swamp|mountain|forest)\b/g;
const EXTRA_COST = /as an additional cost to cast this spell, ([^.]+)\./i;

function spellLines(original: CardRow, s: StandIn): Pick<StandInPick, "keeps" | "costs"> {
  const own = frontFaceOracle(original.oracleText).toLowerCase();
  const text = frontFaceOracle(s.card.oracleText);
  const lower = text.toLowerCase();
  const words = (jobs: readonly JobKey[]) =>
    [...new Set(jobs.map((j) => (j === "evasion" ? evasionWord(own, lower) : copy.job[j])))];

  const kept = [...s.shared, ...s.sharedThemes];
  const finds = kept.includes("tutor") ? searchOf(s.card) : null;
  const jobs = words(kept.filter((j) => !(finds && j === "tutor")));
  const keeps = [
    ...(finds ? [finds.any ? copy.keeps.findsAny : copy.keeps.finds(finds.words.replace(SUBTYPE, (w) => w[0].toUpperCase() + w.slice(1)))] : []),
    ...(jobs.length ? [copy.keeps.jobs(listWords(jobs, "and"))] : []),
  ];

  const over = s.card.cmc - original.cmc;
  const to = finds ? placeOf(lower) : null;
  const usual = placeOf(own);
  const extra = EXTRA_COST.exec(text)?.[1];
  const lost = words(s.missing).filter((w) => !jobs.includes(w));
  const costs = [
    ...(over > 0 ? [copy.costs.moreMana(over)] : []),
    ...(to && usual && to !== usual ? [copy.costs.goesTo(copy.place[to], copy.usual[usual])] : []),
    ...(extra && !EXTRA_COST.test(own) ? [copy.costs.alsoHaveTo(extra)] : []),
    ...(lost.length ? [copy.costs.loses(listWords(lost, "and"))] : []),
    ...s.lostMethods.map((m) => copy.method[m]),
  ];
  return { keeps, costs };
}

const BASIC = /\b(plains|island|swamp|mountain|forest)\b/g;
const NUMBER_WORDS = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const NUMBER = new RegExp(`\\b(?:${NUMBER_WORDS.join("|")})\\b(?= or (?:more|fewer|less)\\b)`, "gi");
const EARLY_TURNS = /^it'?s your first, second,? or third turn of the game$/;
const REVEAL = /^you revealed an? ([\w-]+) card this way or you control an? \1$/;
/** A condition in the card's own words, its land types capitalized and its counts as figures. */
function conditionText(condition: string): string {
  if (EARLY_TURNS.test(condition)) return copy.costs.early;
  const reveal = REVEAL.exec(condition);
  if (reveal) return copy.costs.revealed(reveal[1][0].toUpperCase() + reveal[1].slice(1));
  return condition
    .replace(BASIC, (t) => t[0].toUpperCase() + t.slice(1))
    .replace(NUMBER, (w) => String(NUMBER_WORDS.indexOf(w.toLowerCase()) + 2));
}

/** What a land gives up, in one line: the named abilities listed, the rest counted, never quoted (ruling 6). */
export function abilitiesLost(list: readonly GivenUp[]): string[] {
  if (list.length === 0) return [];
  const named = list.flatMap((g) => (g.kind === "named" ? [g.label] : []));
  const unnamed = list.length - named.length;
  return [copy.costs.losesAbilities(
    listWords(unnamed > 0 ? [...named, copy.otherAbilities(unnamed, named.length > 0)] : named, "and"),
  )];
}

function landLines(job: Extract<Job, { kind: "land" | "fetch" }>, s: StandIn): Pick<StandInPick, "keeps" | "costs"> {
  const colors = job.kind === "land" ? job.colors : [];
  /** `colored mana` when it is every color the original makes, or the colors by name. */
  const manaOf = (some: readonly Color[]) =>
    some.length === 0 || colors.every((c) => some.includes(c)) ? copy.costs.coloredMana : colorsText(some);
  const cost = (d: Drawback): string | null => {
    switch (d.kind) {
      case "entersTapped": return copy.costs.entersTapped;
      case "entersTappedUnless": return copy.costs.entersTappedUnless(conditionText(d.condition));
      case "damage":
      case "life": {
        const paid = colors.filter((c) => d.colors.includes(c));
        // Paid only for a color the original never made: no cost against it (Murmuring Bosk for Gaea's Cradle).
        return colors.length > 0 && d.colors.length > 0 && paid.length === 0 ? null : copy.costs.life(d.amount, manaOf(paid));
      }
      case "lifeFetch": return copy.costs.lifeFetch(d.amount);
      case "basicOnly": return copy.costs.basicOnly;
    }
  };
  // A color it makes only beside another land (a verge, Tainted Peak): every such condition, once each.
  const asks = [...new Set(
    [...frontFaceOracle(s.card.oracleText).matchAll(/activate only if you control ([^.]+)\./gi)].map((m) => conditionText(m[1].toLowerCase())),
  )];
  const asked = colors.filter((c) => colorSource(s.card, c) === "conditional");
  return {
    keeps: [
      job.kind === "fetch" ? copy.keeps.finds(typesText(job.types))
      : colors.length === 1 ? copy.keeps.oneColor(COLOR_WORD[colors[0]])
      : colors.length === 2 ? copy.keeps.bothColors
      : copy.keeps.allColors,
    ],
    costs: [
      // `Finds only a basic` leads: it is what the fetch IS, and its costs follow.
      ...[...s.drawbacks].sort((a, b) => Number(b.kind === "basicOnly") - Number(a.kind === "basicOnly")).map(cost).filter((line) => line !== null),
      ...(asks.length && asked.length ? [copy.costs.needs(listWords(asks, "and"), manaOf(asked))] : []),
      ...(s.staysTapped ? [copy.costs.staysTapped] : []),
      ...abilitiesLost(s.givesUp),
    ],
  };
}

/** How often a commander's decks play a card before the sheet says they do, in percent. */
const OFTEN_PLAYED = 20;
/** The commander as players say it: `Kaervek` for Kaervek the Merciless. */
const spokenName = (name: string) => shortName(name).split(/ (?:of )?the /)[0];

export function sheetModel(read: StandInsRead): SheetModel {
  const { job, original, originalCents } = read;
  const nothing: SheetModel = {
    picks: [], more: [], heading: "", headingNote: "", lead: null, seeMore: null, noneClose: null, sentence: null, foot: false,
  };
  // E1: a spell whose every job is limited to cards this deck doesn't play has no job here.
  // A saved list needs no job named: it says itself whether anything comes close.
  if (job.kind === "spell" && read.jobRoles.length === 0 && !read.judged) return { ...nothing, sentence: copy.noJobHere(original.name) };
  if (job.kind === "none") {
    // The front face decides, as `jobOf` does: a spell with a land back face is a spell here.
    return { ...nothing, sentence: isLandFace(original.typeLine) ? copy.noRoleLand(original.name) : copy.noRole(original.name) };
  }
  const soldOut = originalCents === null;
  if (soldOut && read.picks.length + read.more.length === 0) return { ...nothing, sentence: copy.soldOutNone(original.name) };

  const commander = read.commanders.map(spokenName).join(" + ");
  const picks = read.picks.map((s): StandInPick => ({
    ...row(s),
    rules: rulesText(s.card),
    saves: !s.free && s.cents !== null && originalCents !== null ? copy.saves(formatCents(originalCents - s.cents)) : null,
    ...(job.kind === "spell" ? spellLines(original, s) : landLines(job, s)),
    played: (s.inclusion ?? 0) >= OFTEN_PLAYED ? copy.oftenPlayed(commander) : null,
  }));
  const more = read.more.map((s): StandInMore => ({ ...row(s), note: s.staysTapped ? copy.costs.staysTapped : null }));
  const none = picks.length === 0;
  return {
    picks,
    more,
    heading: copy.closestTo(shortName(original.name)),
    headingNote: !soldOut && read.picks.every((s) => s.free || (s.cents ?? 0) * 2 <= (read.originalCents ?? 0)) ? copy.halfPrice : "",
    lead: soldOut ? copy.leadSoldOut : null,
    seeMore: more.length === 0 ? null : none ? copy.seePart(more.length) : copy.seeMore(more.length),
    // Sold out, there is no price to beat, so the lead says what the list is and no box calls the card worth keeping.
    noneClose: none && !soldOut ? copy.noneClose.body(shortName(original.name)) : null,
    sentence: null,
    foot: picks.length + more.length > 0,
  };
}

/** The loading status, from what the tapped row already knows. Only a spell's job is readable there. */
export function loadingStatus(role: string): string | null {
  return role === "land" || role === "other" ? null : copy.loadingSpells(role);
}
