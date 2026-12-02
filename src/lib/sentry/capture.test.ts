// captureServerError carries a fixed site tag, the SQLSTATE and a Stripe error's class name, never a message.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock("@sentry/nextjs", () => sentry);

import { captureServerError, stripeType } from "./capture";

beforeEach(() => sentry.captureException.mockReset());

describe("captureServerError", () => {
  it("tags a Stripe error with its class and sends none of its message", () => {
    captureServerError("checkout-plan", Object.assign(new Error("cus_secret lacks permission"), { type: "StripePermissionError" }));
    const [sent, hint] = sentry.captureException.mock.calls[0];
    expect(sent.message).toBe("checkout-plan");
    expect(hint).toEqual({ tags: { site: "checkout-plan", stripe_type: "StripePermissionError" } });
  });

  it("leaves the Stripe tag off an error that is not Stripe's", () => {
    captureServerError("x", Object.assign(new Error("boom"), { type: "something else" }));
    expect(sentry.captureException.mock.calls[0][1]).toEqual({ tags: { site: "x" } });
  });

  it("does not read a Stripe error's code as a SQLSTATE", () => {
    captureServerError("x", Object.assign(new Error("s"), { type: "StripeAPIError", code: "AB123" }));
    expect(sentry.captureException.mock.calls[0][1]).toEqual({ tags: { site: "x", stripe_type: "StripeAPIError" } });
  });

  it("keeps the SQLSTATE", () => {
    captureServerError("x", Object.assign(new Error("db"), { code: "57P01" }));
    expect(sentry.captureException.mock.calls[0][1]).toEqual({ tags: { site: "x", sqlstate: "57P01" } });
  });
});

describe("stripeType", () => {
  it("accepts only a Stripe class name", () => {
    expect(stripeType({ type: "StripeAPIError" })).toBe("StripeAPIError");
    expect(stripeType({ type: "Stripe cus_1" })).toBeNull();
    expect(stripeType(null)).toBeNull();
  });
});
