// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ClerkAPIResponseError } from "@clerk/nextjs/errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { joinCopy, signInCopy, signUpCopy } from "../../lib/copy/join";
import { openSignUpCopy as copy } from "../../lib/copy/open-sign-up";

// Clerk's signal sign-up, as a mutable double: each test sets what a call answers and the state it leaves behind.
const m = vi.hoisted(() => ({ signUp: {} as Record<string, unknown>, loaded: true, push: vi.fn(), capture: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ loaded: m.loaded }),
  useSignUp: () => ({ signUp: m.signUp, errors: {}, fetchStatus: "idle" }),
  useSignIn: () => ({ signIn: {}, errors: {}, fetchStatus: "idle" }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: m.push, replace: vi.fn() }) }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: m.capture }));
vi.mock("../ui/hydrated-art", () => ({ FadingImg: () => null, useHydrated: () => true }));
vi.mock("../ui/art-layer", () => ({ ArtLayer: () => null }));
vi.mock("../../lib/auth/strength-estimator", () => ({
  estimate: (pw: string) => ({ strength: "good", commonOk: true, guides: { length: pw.length >= 8, numberOrSymbol: false, common: true } }),
}));

import { OpenSignUpFlow, RETURN_LOAD_MS } from "./open-sign-up-flow";

const EMAIL = "sam@example.com";
const refusal = (code: string, status = 422) => new ClerkAPIResponseError(code, { data: [{ code, message: code }], status });
const ok = () => vi.fn(async (_params?: unknown) => ({ error: null as unknown }));

function fresh() {
  const s = {
    id: undefined as string | undefined,
    status: "missing_requirements" as string,
    emailAddress: null as string | null,
    missingFields: ["first_name", "password"] as string[],
    verifications: { externalAccount: { status: null as string | null }, emailAddress: { status: null as string | null }, sendEmailCode: ok(), verifyEmailCode: ok() },
    create: ok(),
    update: vi.fn(async (_params?: unknown) => { s.status = "complete"; return { error: null as unknown }; }),
    reset: ok(),
    sso: ok(),
    finalize: vi.fn(async ({ navigate }: { navigate: (p: { decorateUrl: (u: string) => string }) => void }) => {
      navigate({ decorateUrl: (u) => u });
      return { error: null as unknown };
    }),
  };
  m.signUp = s;
  return s;
}
let s = fresh();

const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label, { selector: "input" }), { target: { value } });
const alert = () => screen.queryByRole("alert")?.textContent ?? null;
/** Past the floor every emailed press is padded to. */
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(1600); });

async function toCode() {
  type(joinCopy.emailLabel, EMAIL);
  press(signInCopy.continue);
  await settle();
}
async function toName() {
  await toCode();
  type(joinCopy.codeAria, "123456");
  press(joinCopy.confirm);
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  s = fresh();
  m.loaded = true;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  m.push.mockReset();
  m.capture.mockReset();
});

describe("OpenSignUpFlow by email", () => {
  it("makes an account in three steps and lands where the visitor was headed", async () => {
    render(<OpenSignUpFlow landing="/friend/abc" />);
    expect(heading()).toBe(copy.title);
    await toCode();
    expect(s.create).toHaveBeenCalledWith({ emailAddress: EMAIL });
    expect(s.verifications.sendEmailCode).toHaveBeenCalledTimes(1);
    expect(heading()).toBe(copy.codeTitle);
    type(joinCopy.codeAria, "123456");
    press(joinCopy.confirm);
    await settle();
    expect(s.verifications.verifyEmailCode).toHaveBeenCalledWith({ code: "123456" });
    expect(heading()).toBe(copy.nameTitle);
    type(signUpCopy.nameLabel, " Sam ");
    type(signInCopy.passwordLabel, "a long password");
    press(signUpCopy.make);
    await settle();
    expect(s.update).toHaveBeenCalledWith({ firstName: "Sam", password: "a long password" });
    expect(m.push).toHaveBeenCalledWith("/friend/abc");
  });

  it("asks Clerk nothing for something that is not an email", () => {
    render(<OpenSignUpFlow />);
    type(joinCopy.emailLabel, "sam");
    press(signInCopy.continue);
    expect(alert()).toBe(joinCopy.notAnEmail);
    expect(s.create).not.toHaveBeenCalled();
  });

  it("never says an email has an account, even when Clerk does: it reads as sent, no sooner than a new one", async () => {
    s.create.mockResolvedValue({ error: refusal("form_identifier_exists") });
    render(<OpenSignUpFlow />);
    type(joinCopy.emailLabel, EMAIL);
    press(signInCopy.continue);
    await act(async () => { await vi.advanceTimersByTimeAsync(1400); });
    expect(heading()).toBe(copy.title);
    await settle();
    expect(heading()).toBe(copy.codeTitle);
    expect(alert()).toBeNull();
  });

  it("keeps the email and reports when Clerk turns a newcomer away (its restricted mode left on)", async () => {
    s.create.mockResolvedValue({ error: refusal("sign_up_mode_restricted", 403) });
    render(<OpenSignUpFlow />);
    await toCode();
    expect(heading()).toBe(copy.title);
    expect(alert()).toBe(joinCopy.failed);
    expect((screen.getByLabelText(joinCopy.emailLabel) as HTMLInputElement).value).toBe(EMAIL);
    expect(m.capture).toHaveBeenCalledWith("open-sign-up.send", expect.anything());
  });

  it.each([
    ["form_code_incorrect", joinCopy.codeWrong],
    ["verification_expired", joinCopy.codeExpired],
    ["verification_failed", joinCopy.codeExpired],
  ])("a code refused as %s stays on the step with its line", async (code, words) => {
    s.verifications.verifyEmailCode.mockResolvedValue({ error: refusal(code) });
    render(<OpenSignUpFlow />);
    await toName();
    expect(heading()).toBe(copy.codeTitle);
    expect(alert()).toBe(words);
  });

  it("holds the resend for its cooldown, then sends again", async () => {
    render(<OpenSignUpFlow />);
    await toCode();
    expect(screen.queryByRole("button", { name: joinCopy.resend })).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000); });
    press(joinCopy.resend);
    await settle();
    expect(s.verifications.sendEmailCode).toHaveBeenCalledTimes(2);
    // Never a second sign-up: its bot check has nowhere to draw on this step.
    expect(s.create).toHaveBeenCalledTimes(1);
  });

  it("goes on, without spending the code twice, when an earlier press already confirmed the email", async () => {
    render(<OpenSignUpFlow />);
    await toCode();
    s.verifications.emailAddress.status = "verified";
    type(joinCopy.codeAria, "123456");
    press(joinCopy.confirm);
    await settle();
    expect(heading()).toBe(copy.nameTitle);
    expect(s.verifications.verifyEmailCode).not.toHaveBeenCalled();
  });

  it("an email Clerk refused by name never goes on with the sign-up an earlier email confirmed", async () => {
    render(<OpenSignUpFlow />);
    await toCode();
    s.verifications.emailAddress.status = "verified";
    press(joinCopy.otherEmail);
    s.create.mockResolvedValue({ error: refusal("form_identifier_exists") });
    type(joinCopy.emailLabel, "other@example.com");
    press(signInCopy.continue);
    await settle();
    type(joinCopy.codeAria, "123456");
    press(joinCopy.confirm);
    await settle();
    expect(heading()).toBe(copy.codeTitle);
    expect(alert()).toBe(joinCopy.codeWrong);
    expect(s.verifications.verifyEmailCode).not.toHaveBeenCalled();
  });

  it("sends nothing again for an email Clerk refused by name, whatever sign-up is still held", async () => {
    s.create.mockResolvedValue({ error: refusal("form_identifier_exists") });
    render(<OpenSignUpFlow />);
    await toCode();
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000); });
    press(joinCopy.resend);
    await settle();
    expect(s.verifications.sendEmailCode).not.toHaveBeenCalled();
    expect(alert()).toBeNull();
  });

  it("after the account is made but not opened, the press only opens it", async () => {
    s.finalize.mockResolvedValueOnce({ error: new Error("network") });
    render(<OpenSignUpFlow />);
    await toName();
    type(signUpCopy.nameLabel, "Sam");
    type(signInCopy.passwordLabel, "a long password");
    press(signUpCopy.make);
    await settle();
    expect(alert()).toBe(joinCopy.failed);
    press(signUpCopy.make);
    await settle();
    expect(s.update).toHaveBeenCalledTimes(1);
    expect(m.push).toHaveBeenCalledWith("/");
  });

  it("starts again when Clerk no longer holds the sign-up, the email kept", async () => {
    s.update.mockResolvedValue({ error: refusal("resource_not_found", 404) });
    render(<OpenSignUpFlow />);
    await toName();
    type(signUpCopy.nameLabel, "Sam");
    type(signInCopy.passwordLabel, "a long password");
    press(signUpCopy.make);
    await settle();
    expect(heading()).toBe(copy.title);
    expect(alert()).toBe(joinCopy.failed);
    expect((screen.getByLabelText(joinCopy.emailLabel) as HTMLInputElement).value).toBe(EMAIL);
  });

  it("asks for the name even where Clerk leaves it optional", async () => {
    s.missingFields = ["password"];
    render(<OpenSignUpFlow />);
    await toName();
    expect(screen.getByLabelText(signUpCopy.nameLabel)).toBeTruthy();
  });

  it("a sign-up that needs something the page does not draw stops with the failed line, reported", async () => {
    s.missingFields = ["first_name", "password", "legal_accepted"];
    render(<OpenSignUpFlow />);
    await toName();
    expect(heading()).toBe(copy.codeTitle);
    expect(alert()).toBe(joinCopy.failed);
    expect(m.capture).toHaveBeenCalledWith("open-sign-up.unfinished", expect.anything());
  });

  it("shows a refused password in the strength panel and keeps the reader on the step", async () => {
    s.update.mockResolvedValue({ error: refusal("form_password_pwned") });
    render(<OpenSignUpFlow />);
    await toName();
    type(signUpCopy.nameLabel, "Sam");
    type(signInCopy.passwordLabel, "a long password");
    press(signUpCopy.make);
    await settle();
    expect(alert()).toBe(signInCopy.breached);
    expect(m.push).not.toHaveBeenCalled();
  });
});

describe("OpenSignUpFlow as the admin preview", () => {
  it("moves on by address and asks Clerk for nothing", async () => {
    const at = (step: string) => expect(m.push).toHaveBeenLastCalledWith(`/preview/sign-up?step=${step}`);
    const first = render(<OpenSignUpFlow preview="email" />);
    press(signInCopy.google);
    await toCode();
    at("code");
    first.unmount();
    const resending = render(<OpenSignUpFlow preview="code" />);
    press(joinCopy.resend);
    expect(screen.queryByRole("button", { name: joinCopy.resend })).toBeNull();
    press(joinCopy.otherEmail);
    at("email");
    // Held until the step's own page arrives: a second press goes nowhere.
    press(joinCopy.otherEmail);
    resending.unmount();
    const second = render(<OpenSignUpFlow preview="code" />);
    type(joinCopy.codeAria, "123456");
    press(joinCopy.confirm);
    at("name");
    second.unmount();
    render(<OpenSignUpFlow preview="name" />);
    type(signUpCopy.nameLabel, "Sam");
    type(signInCopy.passwordLabel, "a long password");
    press(signUpCopy.make);
    at("email");
    expect(m.push).toHaveBeenCalledTimes(4);
    await settle();
    for (const call of [s.create, s.verifications.sendEmailCode, s.verifications.verifyEmailCode, s.update, s.finalize, s.sso]) expect(call).not.toHaveBeenCalled();
  });

  it("opens at the step asked for", () => {
    render(<OpenSignUpFlow preview="name" />);
    expect(heading()).toBe(copy.nameTitle);
  });
});

describe("OpenSignUpFlow with Google", () => {
  it("leaves for Google with the open sign-up's own way back, the landing on both", async () => {
    render(<OpenSignUpFlow landing="/friend/abc" />);
    press(signInCopy.google);
    await settle();
    expect(s.sso).toHaveBeenCalledWith({
      strategy: "oauth_google",
      redirectUrl: "/friend/abc",
      redirectCallbackUrl: "/sso-callback?from=sign-up&redirect_url=%2Ffriend%2Fabc",
    });
  });

  it("clears a sign-up already started before it leaves, so its email is not carried into Google", async () => {
    s.id = "sua_1";
    const { rerender } = render(<OpenSignUpFlow />);
    press(signInCopy.google);
    await settle();
    expect(s.reset).toHaveBeenCalledTimes(1);
    expect(s.sso).not.toHaveBeenCalled();
    const next = fresh();
    rerender(<OpenSignUpFlow />);
    await settle();
    expect(next.sso).toHaveBeenCalledTimes(1);
  });

  it("back with only the name missing, asks for the name alone", async () => {
    s.emailAddress = EMAIL;
    s.missingFields = ["first_name"];
    s.verifications.externalAccount.status = "verified";
    render(<OpenSignUpFlow google="missing" />);
    await settle();
    expect(heading()).toBe(copy.nameTitle);
    expect(screen.queryByLabelText(signInCopy.passwordLabel)).toBeNull();
    type(signUpCopy.nameLabel, "Sam");
    press(signUpCopy.make);
    await settle();
    expect(s.update).toHaveBeenCalledWith({ firstName: "Sam" });
    expect(m.push).toHaveBeenCalledWith("/");
  });

  it("back with nothing Google verified, starts at the first step", async () => {
    render(<OpenSignUpFlow google="missing" />);
    await settle();
    expect(heading()).toBe(copy.title);
    type(joinCopy.emailLabel, EMAIL);
    press(signInCopy.continue);
    expect(s.create).toHaveBeenCalled();
  });

  it("back while Clerk loads, keeps Google's press busy, then gives the page back if Clerk never comes", async () => {
    m.loaded = false;
    render(<OpenSignUpFlow google="missing" />);
    expect(screen.getByRole("button", { name: signInCopy.google })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("button", { name: signInCopy.sendingCode })).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(RETURN_LOAD_MS); });
    expect(alert()).toBe(joinCopy.failed);
    expect(screen.getByRole("button", { name: signInCopy.google })).not.toHaveAttribute("aria-busy", "true");
  });

  it("back with nothing made, says so under Google's press", () => {
    render(<OpenSignUpFlow google="failed" />);
    expect(alert()).toBe(joinCopy.failed);
  });
});
