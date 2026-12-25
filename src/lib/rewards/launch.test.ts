import { describe, expect, it } from "vitest";
import { launchNoteCopy } from "../copy/launch-note";
import { LAUNCH_AT, LAUNCH_NOTE_FROM, launched, launchNoteOpen } from "./launch";
import { BONUS_MOST, launchBonus } from "./rule";

const at = (d: Date, ms = 0) => new Date(d.getTime() + ms);

describe("launch day", () => {
  it("opens the note a week before and closes it at launch, when the bonus starts", () => {
    expect([at(LAUNCH_NOTE_FROM, -1), LAUNCH_NOTE_FROM, at(LAUNCH_AT, -1), LAUNCH_AT].map(launchNoteOpen)).toEqual([false, true, true, false]);
    expect([launched(at(LAUNCH_AT, -1)), launched(LAUNCH_AT)]).toEqual([false, true]);
  });

  it("is the day the note names", () => {
    const day = LAUNCH_AT.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Denver" });
    expect(launchNoteCopy.paragraphs.join(" ")).toContain(`On ${day}, The 99 opens`);
  });

  it("gives 5 and one a day, never over the cap", () => {
    expect([0, 1, 7, 10, 40].map(launchBonus)).toEqual([5, 6, 12, 15, BONUS_MOST]);
  });
});
