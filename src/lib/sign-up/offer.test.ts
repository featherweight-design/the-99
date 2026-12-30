import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));

import { welcomeCreditsEnabled } from "../payments/flag";
import { REWARD_WELCOME_UNITS, WELCOME_UNITS } from "../payments/welcome";
import { OFFER_REWARD_WELCOME_UNITS, OFFER_WELCOME_UNITS, newAccountOffer, openOffer } from "./offer";

const env = (over: Record<string, string>) => over as unknown as NodeJS.ProcessEnv;

describe("openOffer", () => {
  it("is nothing while The 99 is invite-only", () => {
    expect(openOffer(env({ WELCOME_CREDITS_ENABLED: "true", PAYMENTS_ENABLED: "true" }))).toBeNull();
    // A visitor holding a working invite code can still make one, and gets the same credits.
    expect(newAccountOffer(env({ WELCOME_CREDITS_ENABLED: "true", PAYMENTS_ENABLED: "true" }))).toEqual({ welcome: WELCOME_UNITS });
  });

  it("names the credits an account really gets, and only while it gets them", () => {
    expect(OFFER_WELCOME_UNITS).toBe(WELCOME_UNITS);
    expect(OFFER_REWARD_WELCOME_UNITS).toBe(REWARD_WELCOME_UNITS);
    for (const WELCOME_CREDITS_ENABLED of ["true", "false"]) for (const PAYMENTS_ENABLED of ["true", "off"]) {
      const e = env({ OPEN_SIGN_UP_ENABLED: "true", WELCOME_CREDITS_ENABLED, PAYMENTS_ENABLED });
      expect(openOffer(e)).toEqual({ welcome: welcomeCreditsEnabled(e) ? WELCOME_UNITS : null });
    }
  });
});
