import { expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ rules: vi.fn() }));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../model/allowance", () => ({ freeRulesFor: (...a: unknown[]) => m.rules(...a) }));

import { deckTuningCopy } from "../copy/deck-tuning";
import { ALLOWANCE_WINDOW_MS, WEEKLY_WINDOW_MS } from "../model/allowance-rule";
import { spentMessage } from "./spent-message";

const ON = { REWARD_CREDITS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
const words = deckTuningCopy.allowance;

it("names the week only for a player whose own free credit is weekly", async () => {
  m.rules.mockResolvedValue(new Map([["user_a", { limit: 1, windowMs: WEEKLY_WINDOW_MS }]]));
  expect(await spentMessage("user_a", ON)).toBe(words.spentWeekly);
  m.rules.mockResolvedValue(new Map([["user_a", { limit: 5, windowMs: ALLOWANCE_WINDOW_MS }]]));
  expect(await spentMessage("user_a", ON)).toBe(words.spent);
});

it("reads nothing while the switch is off", async () => {
  m.rules.mockClear();
  expect(await spentMessage("user_a", {} as NodeJS.ProcessEnv)).toBe(words.spent);
  expect(m.rules).not.toHaveBeenCalled();
});
