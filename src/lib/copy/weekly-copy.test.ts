import { expect, it } from "vitest";

import { WEEKLY_FREE_CREDITS } from "../model/allowance-rule";
import { flagCopy } from "./admin";
import { creditsPageCopy } from "./credits-page";
import { launchEmailCopy } from "./emails";
import { helpMeChooseIntroCopy } from "./help-me-choose-intro";
import { landingCopy } from "./landing";
import { launchNoteCopy } from "./launch-note";
import { REWARD_TERMS } from "./legal/terms";
import { welcomeCreditsCopy } from "./welcome-credits";

// The weekly free credits are written out in public copy, so the copy editor can match each line. This holds every one to the rule.
it("every line that promises weekly free credits gives the number the rule gives", () => {
  const n = String(WEEKLY_FREE_CREDITS);
  const feature = launchEmailCopy.features.find((f) => f.image === "feature-credits")!;
  const lines = [
    creditsPageCopy.bal.weekReady,
    creditsPageCopy.bal.weekWaits,
    feature.alt,
    feature.textBody,
    helpMeChooseIntroCopy.paid.weekly,
    launchNoteCopy.facts.weekly.head,
    REWARD_TERMS[0][1][0],
    welcomeCreditsCopy.strip.freeBack(WEEKLY_FREE_CREDITS, true),
    welcomeCreditsCopy.sheet.held(10, "", WEEKLY_FREE_CREDITS, true).rest,
    welcomeCreditsCopy.sheet.partly(2, 10, "", WEEKLY_FREE_CREDITS, true).rest,
    flagCopy.REWARD_CREDITS_ENABLED.description,
  ];
  for (const line of lines) expect(line).toMatch(new RegExp(`(^|[^0-9])${n} (free credits )?(a|every) week`));
  // Once 2 or fewer welcome credits are left the weekly ones have started, so the line stops saying "after that".
  const left = (n: number) => welcomeCreditsCopy.sheet.partly(n, 10, "", WEEKLY_FREE_CREDITS, true).rest;
  expect([left(3).includes("After that, you get"), left(2).includes("You also get")]).toEqual([true, true]);
  expect([landingCopy.credits.weekly.figure, launchNoteCopy.facts.weekly.mark]).toEqual([n, n]);
});
