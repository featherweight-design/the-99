import { creditsCopy, monthName } from "../../lib/copy/credits";
import { deckNoticesCopy } from "../../lib/copy/notices";
import { synopsisCopy } from "../../lib/copy/synopsis";
import type { SynopsisView } from "./synopsis-state";
import { hasCredit } from "../../lib/model/allowance-rule";
import { creditCount, creditLineKind, creditSpent, nextLot } from "../../lib/model/credit-line";

/**
 * The credit note beside a press that also writes the overview (`CREDITS-overview.md`, the four
 * items; the credits audit, item 2), and whether that press writes.
 *
 * ONE CONDITION, from the server: `pressWrites`, the live list has no overview (fingerprint alone,
 * ruling B), or its overview has not read the player's saved note. Then the allowance picks the form: credits left, the credit note, and the press
 * writes; none left, the used-up lead and line, and the press reads the bracket only. While the
 * method-change rewrite has a free try left, the free note replaces all of those. A list that
 * already has its overview draws NO note (7d), and neither does a state not yet read for the list
 * on screen: until it is, nothing is known about what the press would spend, so it spends nothing.
 */
export type PressWhere = "analyze" | "reanalyze";

/** `see`: the note is the overview check's, which carries *See which →* to the Notices sheet. */
export type PressNote = { text: string; writes: boolean; see?: true };

export function pressNote(view: SynopsisView, where: PressWhere): PressNote | null {
  if (view.kind !== "ready" || !view.current) return null;
  // THE CHECK FIRST (deck notices HANDOFF §6, plan D10): while a legality entry stands, the press
  // reads the bracket and the overview is withheld, whatever the list or the credits would say. The
  // slot then reads the check note, on a list that already has its overview too. A short deck's
  // `blocked` line still wins over it (F13): the components draw no note over a blocked press.
  if (view.state.illegal) return { text: deckNoticesCopy.check.note, writes: false, see: true };
  if (!view.state.pressWrites) return null;
  // PAUSED FIRST: the model-call switch refuses every write, a free try's included, so the press reads
  // the bracket only and the note says why (`creditsCopy.paused`) in place of the free note and every credit form.
  if (view.state.allowance.paused) return { text: creditsCopy.paused, writes: false };
  // THE METHOD-CHANGE REWRITE IS FREE (addendum_method_notice, build rule 2): while a free try is
  // left the overview this press writes spends no credit, so it writes whatever the allowance says
  // (owner share and used-up included) and the note says so instead of any credit form.
  // The server decides the same from eligibility, so the two cannot disagree about the cost.
  if (view.state.methodNotice && view.state.methodNotice.attemptsLeft > 0) {
    return { text: synopsisCopy.pressNote.free, writes: true };
  }
  const { allowance } = view.state;
  // The press still reads the bracket, which is free; only the overview is withheld. So every form
  // that writes nothing opens with "Reads the bracket only;" and says why in its own words: the
  // owner's share is used, or every credit is out (the-99-d9's ruling, 2026-09-24).
  if (allowance.ownerShare) return { text: synopsisCopy.pressNote.ownerShare(monthName(new Date())), writes: false };
  const lead = where === "analyze" ? synopsisCopy.pressNote.analyzeUsedUp : synopsisCopy.pressNote.reanalyzeUsedUp;
  if (hasCredit(allowance)) {
    const writes = creditLineKind(allowance) !== "paidNext"
      ? synopsisCopy.pressNote.writes
      : { welcome: synopsisCopy.pressNote.writesWelcome, earned: synopsisCopy.pressNote.writesEarned, paid: synopsisCopy.pressNote.writesPaid }[nextLot(allowance)];
    return { text: writes(creditCount(allowance)), writes: true };
  }
  return { text: `${lead} ${creditSpent(allowance)}`, writes: false };
}
