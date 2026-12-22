import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const run = vi.hoisted(() => vi.fn());
const users = vi.hoisted(() => ({ getUserList: vi.fn(), createUser: vi.fn() }));
const createSignInToken = vi.hoisted(() => vi.fn());
vi.mock("../../../../lib/measure/github-token", () => ({ isMeasureRun: run }));
vi.mock("../../../../lib/sentry/capture", () => ({ captureServerError: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ clerkClient: async () => ({ users, signInTokens: { createSignInToken } }) }));

const { POST } = await import("./route");
const call = (authorization?: string) => POST(new NextRequest("https://the-99.dev/api/measure/session?userId=user_hugh", {
  method: "POST", headers: authorization ? { authorization } : {}, body: JSON.stringify({ userId: "user_hugh" }),
}));

describe("POST /api/measure/session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    run.mockResolvedValue(true);
    users.getUserList.mockResolvedValue({ data: [{ id: "user_timing", externalId: "the-99-measure" }] });
    createSignInToken.mockResolvedValue({ token: "ticket" });
  });

  it("refuses a call with no token, or with one that is not the job's, before it asks Clerk for anything", async () => {
    expect((await call()).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
    run.mockResolvedValue(false);
    expect((await call("Bearer x")).status).toBe(401);
    expect(users.getUserList).not.toHaveBeenCalled();
    expect(createSignInToken).not.toHaveBeenCalled();
  });

  it("answers for the timing account alone, whatever the call names", async () => {
    const response = await call("Bearer x");
    expect(await response.json()).toEqual({ ticket: "ticket" });
    expect(createSignInToken).toHaveBeenCalledWith({ userId: "user_timing", expiresInSeconds: 300 });
    expect(users.createUser).not.toHaveBeenCalled();
  });

  it("makes the account the first time, marked so the sign-up webhook leaves it alone", async () => {
    users.getUserList.mockResolvedValue({ data: [] });
    users.createUser.mockResolvedValue({ id: "user_new", externalId: "the-99-measure" });
    expect((await call("Bearer x")).status).toBe(200);
    expect(users.createUser).toHaveBeenCalledWith(expect.objectContaining({ externalId: "the-99-measure", publicMetadata: { measure: true } }));
    expect(createSignInToken).toHaveBeenCalledWith({ userId: "user_new", expiresInSeconds: 300 });
  });

  it("signs in nobody when Clerk answers with another account", async () => {
    users.getUserList.mockResolvedValue({ data: [{ id: "user_hugh", externalId: null }] });
    expect((await call("Bearer x")).status).toBe(503);
    expect(createSignInToken).not.toHaveBeenCalled();
  });
});
