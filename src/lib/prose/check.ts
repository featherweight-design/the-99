// The second read (Hugh, 2026-12-22): every sentence that passes the form contract (`accept.ts`) is checked against the card's
// rules text and the theme counts before it is stored. The form checks cannot see a false claim: of 60 stored sentences read by
// hand, 2 were wrong and 3 misleading, and all 60 had passed them. Version 4 also has it refuse broken English and overstatement:
// the 172 version 3 sentences read by hand held "La La Forge", "it's under the controller's control" and a cost called free.

import type { EdhrecTag } from "../edhrec/parse";
import { cardLines, themeLine, type ProseCard } from "./prompt";

export type ProseVerdict = { ok: true } | { ok: false; problem: string };

export function buildProseCheckPrompt(commanderName: string, tags: EdhrecTag[], card: ProseCard, sentence: string): string {
  const themes = themeLine(tags);
  return [
    "Fact-check one sentence about a Magic: The Gathering commander. A player who knows the card will read it.",
    "",
    ...cardLines(commanderName, card),
    themes !== null ? `Themes of its decks, with how many decks carry each: ${themes}.` : "Themes of its decks: too few decks to say.",
    "",
    "Sentence:",
    sentence.replace(/\s+/g, " ").trim(),
    "",
    "Fail it if any of these is true:",
    "- It says or implies the card does something its rules text does not do, or names the wrong trigger or the wrong payoff.",
    "- It has the wrong player helped or hurt.",
    "- It gets the direction of play backward: calling a deck defensive or slow when the card's point is to attack, or the reverse.",
    "- It names a plan, creature type or mechanic that neither the rules text nor a listed theme supports.",
    themes !== null
      ? "- It presents a minor theme as the main plan."
      : "- It says what decks do, usually do or tend to do.",
    "- It overstates or softens the card in a way that changes what it does: calling a cost free, a counter that stays spent, or",
    "  something the card forbids merely hard.",
    "- It is not correct, finished English: a word repeated or missing, a name garbled, or two sentences joined by only a comma.",
    "",
    "Do not fail it for plain or dull style, for leaving something out, for a fair summary in plain words, or for common play patterns that",
    "follow directly from the rules text or a listed theme.",
    "",
    "Write one short line per claim: the claim, then what supports it or what contradicts it. Then a last line, either",
    "PASS",
    "or",
    "FAIL: what is wrong with it, and what is true or correct instead, in one sentence.",
  ].join("\n");
}

/** The reply's verdict, read off its last line. Null when it gave none (cut off, or another shape): never read as a pass. */
export function readProseVerdict(reply: string): ProseVerdict | null {
  const last = reply.trim().split("\n").at(-1)?.replace(/[*`]/g, "").trim() ?? "";
  if (/^PASS\.?$/.test(last)) return { ok: true };
  const fail = /^FAIL\b[:.\s-]*(.*)$/.exec(last);
  return fail ? { ok: false, problem: fail[1].trim() || "a claim the card does not support." } : null;
}
