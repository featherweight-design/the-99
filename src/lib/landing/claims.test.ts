import { describe, expect, it } from "vitest";
import { PACKS, PLANS } from "../payments/packs";
import { UPGRADE_UNITS } from "../precons/upgrade/constants";
import { landingClaims } from "./claims";

const WELCOME = { units: 15, rewardUnits: 10, days: 30 };
const PRICES = { STRIPE_PRICE_PACK_40: "price_pack", STRIPE_PRICE_PLAN_MONTHLY: "price_plan" };
const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;
const ALL_ON = env({ PAYMENTS_ENABLED: "true", WELCOME_CREDITS_ENABLED: "true", PUBLIC_PAGES_ENABLED: "true", PRECON_UPGRADE_ENABLED: "true" });

describe("landingClaims", () => {
  it("reads the prices and counts from the shipped packs and plan, never typed", () => {
    const c = landingClaims(ALL_ON, WELCOME, PRICES);
    expect(c.buying).toEqual({
      pack: { units: PACKS.pack40.units, priceCents: PACKS.pack40.priceCents },
      plan: { units: PLANS.monthly.units, priceCents: PLANS.monthly.priceCents },
    });
    expect(c.welcome).toEqual({ units: 15, days: 30 });
    expect(c.suggestedTwo).toBe(true);
    expect(c.publicPages).toBe(true);
    expect(c.upgrade).toEqual({ units: UPGRADE_UNITS });
  });

  // Suggested changes v2's 2-credit rule has no switch any more (retired 2026-12-21): it is always promised.
  it("leaves a promise out when its switch is off", () => {
    const c = landingClaims(env({}), WELCOME, PRICES);
    expect(c).toEqual({ welcome: null, buying: null, suggestedTwo: true, upgrade: null, publicPages: false });
  });

  it("offers no prices while a Stripe Price is unset: the pack or the plan is then not on sale", () => {
    expect(landingClaims(ALL_ON, WELCOME, { ...PRICES, STRIPE_PRICE_PLAN_MONTHLY: undefined }).buying).toBeNull();
    expect(landingClaims(ALL_ON, WELCOME, { ...PRICES, STRIPE_PRICE_PACK_40: " " }).buying).toBeNull();
    expect(landingClaims(ALL_ON, WELCOME, {}).buying).toBeNull();
  });

  it("promises welcome credits only with payments on too (the welcome switch needs its parent)", () => {
    expect(landingClaims(env({ WELCOME_CREDITS_ENABLED: "true" }), WELCOME, PRICES).welcome).toBeNull();
    expect(landingClaims(env({ PAYMENTS_ENABLED: "true" }), WELCOME, PRICES).welcome).toBeNull();
  });

  it("promises 10 welcome credits and a weekly one while reward credits are on", () => {
    const c = landingClaims({ ...ALL_ON, REWARD_CREDITS_ENABLED: "true" }, WELCOME, PRICES);
    expect(c.welcome).toEqual({ units: 10, days: 30 });
    expect(c.weekly).toBe(true);
    expect(landingClaims(ALL_ON, WELCOME, PRICES).weekly).toBeUndefined();
  });

  it("the kill value is off for every promise", () => {
    expect(landingClaims(env({ PAYMENTS_ENABLED: "off", WELCOME_CREDITS_ENABLED: "off" }), WELCOME, PRICES)).toMatchObject({ welcome: null, buying: null });
  });
});
