import { describe, expect, it } from "vitest";
import { mendReason, reportable } from "./mend-reason";

const breaks = (text: string) => /BAD/.test(text);
const GOOD = "It deals 2 damage to each opponent every turn.";

describe("mendReason", () => {
  it("returns a sound reason as it is", () => expect(mendReason("Cheap.", breaks)).toEqual({ reason: "Cheap.", removed: [] }));

  it("takes out only the sentence that breaks the rule, wherever it stands", () => {
    expect(mendReason(`BAD claim. ${GOOD}`, breaks)?.reason).toBe(GOOD);
    expect(mendReason(`${GOOD} BAD claim.`, breaks)?.reason).toBe(GOOD);
  });

  it("takes a sentence that leans on the one it lost", () => {
    expect(mendReason(`${GOOD} It is BAD. That makes it a finisher. It also blocks.`, breaks)?.reason).toBe(`${GOOD} It also blocks.`);
  });

  it("is null when nothing worth reading is left", () => {
    expect(mendReason("BAD claim.", breaks)).toBeNull();
    expect(mendReason("BAD claim. It is cheap.", breaks)).toBeNull();
  });

  it("names what it took out, and never takes out a warning", () => {
    expect(mendReason(`${GOOD} BAD claim. He attacks too.`, breaks)).toEqual({ reason: GOOD, removed: ["BAD claim."] });
    expect(mendReason(`${GOOD} BAD claim, but it dies fast.`, breaks)).toBeNull();
  });

  it("never leaves \"it\" to mean another card, nor a list one short", () => {
    expect(mendReason(`${GOOD} Fellwar Stone is BAD. It costs two mana.`, breaks)?.reason).toBe(GOOD);
    expect(mendReason("There are two problems with this six mana creature. It is BAD. Second, it is slow.", breaks)).toBeNull();
  });
});

describe("reportable", () => {
  it("keeps the model's sentence, and none that quotes or repeats the player", () => {
    expect(reportable("It suits another table.", ["more burn please"])).toBe("It suits another table.");
    expect(reportable('You said "burn".', [])).toBeNull();
    expect(reportable("Fits more burn damage right here.", ["Add more burn damage right away"])).toBeNull();
    expect(reportable("It would hate Dave too.", ["hate Dave"])).toBeNull();
    expect(reportable("Нужно больше драконов для мести.", ["больше драконов для мести Борису"])).toBeNull();
  });
});
