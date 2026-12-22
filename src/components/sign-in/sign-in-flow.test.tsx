// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ClerkAPIResponseError } from "@clerk/nextjs/errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { joinCopy, signInCopy, type Parts } from "../../lib/copy/join";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { waitPhrase } from "../../lib/copy/wait-phrase";

// Clerk's signal sign-in, as a mutable double: each test sets what a call answers and the status it leaves behind.
const m = vi.hoisted(() => ({
  signIn: {} as Record<string, unknown>,
  loaded: true,
  push: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("@clerk/nextjs", () => ({ useClerk: () => ({ loaded: m.loaded }), useSignIn: () => ({ signIn: m.signIn, errors: {}, fetchStatus: "idle" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: m.push, replace: m.replace }) }));
vi.mock("../ui/hydrated-art", () => ({ FadingImg: () => null, useHydrated: () => true }));
vi.mock("../ui/art-layer", () => ({ ArtLayer: () => null }));
// K5's estimator, reached by the panel's dynamic import on the field's first focus: 8 or more characters read Good.
vi.mock("../../lib/auth/strength-estimator", () => ({
  estimate: (pw: string) => ({
    strength: pw.length >= 8 ? "good" : "short",
    commonOk: pw.length >= 8,
    guides: { length: pw.length >= 8, numberOrSymbol: false, common: pw.length >= 8 },
  }),
}));

import { FLOOR_MS, RESET_FLOOR_MS, SignInFlow } from "./sign-in-flow";
import { GOOGLE_LEAVE_MS, LINE_ID } from "./auth-parts";
import { STRENGTH_ID } from "./strength-panel";

const ok = () => vi.fn(async () => ({ error: null }));
const refusal = (code: string, status = 422) => new ClerkAPIResponseError(code, { data: [{ code, message: code }], status });
const fails = (code: string, status?: number) => vi.fn(async () => ({ error: refusal(code, status) }));

function fresh() {
  const s = {
    status: "needs_identifier" as string,
    identifier: null as string | null,
    supportedSecondFactors: [{ strategy: "email_code" }] as { strategy: string }[],
    password: ok(),
    create: ok(),
    emailCode: { sendCode: ok(), verifyCode: ok() },
    resetPasswordEmailCode: { sendCode: ok(), verifyCode: ok(), submitPassword: ok() },
    mfa: { sendEmailCode: ok(), verifyEmailCode: ok() },
    sso: ok(),
    id: null as string | null,
    reset: ok(),
    finalize: vi.fn(async ({ navigate }: { navigate: (p: { decorateUrl: (u: string) => string }) => void }) => {
      navigate({ decorateUrl: (u) => u });
      return { error: null };
    }),
  };
  m.signIn = s;
  return s;
}
let s = fresh();

const line = (parts: Parts) => {
  const want = parts.map((p) => (typeof p === "object" && "em" in p ? p.em : String(p))).join("");
  return (_: string, el: Element | null) => el?.tagName === "P" && el.textContent === want;
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const settle = (ms = FLOOR_MS) => act(() => vi.advanceTimersByTimeAsync(ms));
const alert = () => screen.queryByRole("alert")?.textContent ?? null;

function toPassword(email = "sam@example.com") {
  render(<SignInFlow />);
  type(joinCopy.emailLabel, email);
  press(signInCopy.continue);
}
async function signInWith(password = "hunter22") {
  toPassword();
  type(signInCopy.passwordLabel, password);
  press(signInCopy.signIn);
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { cb(0); return 0; });
  s = fresh();
  m.loaded = true;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  m.push.mockReset();
  m.replace.mockReset();
});

describe("SignInFlow: P1 and P2", () => {
  it("P1 → P2 for every email, and asks Clerk nothing", () => {
    toPassword("nobody@example.com");
    expect(screen.getByRole("heading", { name: signInCopy.passwordTitle })).toBeTruthy();
    expect(screen.getByText(line(signInCopy.forEmail("nobody@example.com")))).toBeTruthy();
    expect(s.password).not.toHaveBeenCalled();
    expect(s.create).not.toHaveBeenCalled();
    expect(s.emailCode.sendCode).not.toHaveBeenCalled();
  });

  it("dims Continue until the email has an address's shape (P1, G1)", () => {
    render(<SignInFlow />);
    const cont = () => screen.getByRole("button", { name: signInCopy.continue }) as HTMLButtonElement;
    expect(cont().disabled).toBe(true);
    expect(cont().className).toContain("disabled:opacity-50");
    type(joinCopy.emailLabel, "nope");
    expect(cont().disabled).toBe(true);
    press(signInCopy.continue);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(signInCopy.title);
    type(joinCopy.emailLabel, "sam@example.com");
    expect(cont().disabled).toBe(false);
  });

  it("once anyone can make an account, the foot and Google's refusal lead to it, with the destination", () => {
    render(<SignInFlow open googleRefused landing="/friend/abc" />);
    expect(screen.getByRole("link", { name: openSignUpCopy.makeOne }).getAttribute("href")).toBe("/sign-up?redirect_url=%2Ffriend%2Fabc");
    expect(screen.getByText(openSignUpCopy.googleRefused)).toBeTruthy();
    expect(screen.queryByText(signInCopy.googleRefused)).toBeNull();
  });

  // The pointer to /sign-up is a sibling after the column, on P1, P4 (and P5) and G1 only.
  const foot = () => screen.queryByText((_, el) => el?.tagName === "P" && !!el.textContent?.startsWith(signInCopy.newHere));
  it("draws the foot after the column on P1 and P4, and not on P2 or P6", async () => {
    render(<SignInFlow />);
    expect(foot()).toBeTruthy();
    expect(foot()!.closest("section")).toBeNull();
    expect(screen.getByRole("link", { name: signInCopy.howToJoin }).getAttribute("href")).toBe("/sign-up");
    type(joinCopy.emailLabel, "sam@example.com");
    press(signInCopy.continue);
    expect(foot()).toBeNull();
    press(signInCopy.codeInstead);
    await settle();
    expect(foot()).toBeTruthy();
    expect(foot()!.closest("section")).toBeNull();
    cleanup();
    toPassword();
    press(signInCopy.forgot);
    await settle(RESET_FLOOR_MS);
    expect(foot()).toBeNull();
    cleanup();
    render(<SignInFlow googleRefused />);
    expect(foot()!.closest("section")).toBeNull();
  });

  it("P6's Back to sign in returns to P1", async () => {
    toPassword();
    press(signInCopy.forgot);
    await settle(RESET_FLOOR_MS);
    press(signInCopy.backToSignIn);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(signInCopy.title);
  });

  it("a right password signs in and goes Home", async () => {
    s.password.mockImplementation(async () => { s.status = "complete"; return { error: null }; });
    await signInWith();
    expect(s.password).toHaveBeenCalledWith({ identifier: "sam@example.com", password: "hunter22" });
    expect(s.finalize).toHaveBeenCalled();
    expect(m.push).toHaveBeenCalledWith("/");
  });
});

describe("SignInFlow: where a sign-in lands", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("a right password lands on the page the reader was sent from, not Home", async () => {
    s.password.mockImplementation(async () => { s.status = "complete"; return { error: null }; });
    render(<SignInFlow landing="/decks/abc?tab=cards" />);
    type(joinCopy.emailLabel, "sam@example.com");
    press(signInCopy.continue);
    type(signInCopy.passwordLabel, "hunter22");
    press(signInCopy.signIn);
    await settle();
    expect(m.push).toHaveBeenCalledWith("/decks/abc?tab=cards");
    expect(m.push).not.toHaveBeenCalledWith("/");
  });

  it("a right emailed code lands there too", async () => {
    s.emailCode.verifyCode.mockImplementation(async () => { s.status = "complete"; return { error: null }; });
    render(<SignInFlow landing="/collection" />);
    type(joinCopy.emailLabel, "sam@example.com");
    press(signInCopy.continue);
    press(signInCopy.codeInstead);
    await settle();
    fireEvent.change(screen.getByRole("textbox", { name: joinCopy.codeAria }), { target: { value: "123456" } });
    press(joinCopy.confirm);
    await settle();
    expect(m.push).toHaveBeenCalledWith("/collection");
  });

  const passwordIn = async () => {
    type(joinCopy.emailLabel, "sam@example.com");
    press(signInCopy.continue);
    type(signInCopy.passwordLabel, "hunter22");
    press(signInCopy.signIn);
    await settle();
  };
  const hashTo = (url: string) => `/sign-in#/?redirect_url=${encodeURIComponent(url)}`;

  // A <SignInButton> opens the page by a client-side push: the page can mount before the address carries the hash.
  it("reads a <SignInButton>'s destination from a hash that arrives after mount, made safe, and takes it off the address", async () => {
    s.password.mockImplementation(async () => { s.status = "complete"; return { error: null }; });
    window.history.replaceState(null, "", "/sign-in");
    render(<SignInFlow />);
    act(() => {
      window.history.replaceState(null, "", hashTo(`${window.location.origin}/friends`));
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(window.location.hash).toBe("");
    await passwordIn();
    expect(m.push).toHaveBeenCalledWith("/friends");
  });

  it("reads the hash on a page loaded with it, and refuses an unsafe one", async () => {
    s.password.mockImplementation(async () => { s.status = "complete"; return { error: null }; });
    window.history.replaceState(null, "", hashTo(`${window.location.origin}/friends`));
    await signInWith();
    expect(m.push).toHaveBeenCalledWith("/friends");
    expect(window.location.hash).toBe("");
    cleanup();
    m.push.mockReset();
    window.history.replaceState(null, "", hashTo("https://evil.com/x"));
    await signInWith();
    expect(m.push).toHaveBeenCalledWith("/");
  });

  it("follows a new landing from the server rather than the first one it was drawn with", async () => {
    s.password.mockImplementation(async () => { s.status = "complete"; return { error: null }; });
    const { rerender } = render(<SignInFlow landing="/decks" />);
    rerender(<SignInFlow landing="/collection" />);
    await passwordIn();
    expect(m.push).toHaveBeenCalledWith("/collection");
    expect(m.push).not.toHaveBeenCalledWith("/decks");
  });

  it("carries the destination through Google: the finish and the callback's address", () => {
    s.sso.mockImplementation(() => new Promise(() => {}));
    render(<SignInFlow landing="/decks?x=1" />);
    press(signInCopy.google);
    expect(s.sso).toHaveBeenCalledWith({ strategy: "oauth_google", redirectUrl: "/decks?x=1", redirectCallbackUrl: "/sso-callback?redirect_url=%2Fdecks%3Fx%3D1" });
  });
});

describe("SignInFlow: never says whether an email has an account (ruling 2)", () => {
  // Each answer Clerk can give for a password that does not sign in, drawn and navigated alike.
  async function drawnFor(error: ClerkAPIResponseError) {
    s = fresh();
    s.password.mockResolvedValue({ error } as never);
    await signInWith();
    const html = document.body.innerHTML;
    const nav = [m.push.mock.calls.length, m.replace.mock.calls.length, s.finalize.mock.calls.length];
    cleanup();
    return { html, nav };
  }

  it("P3: a wrong password, an unknown email and protection's merged code draw the same page", async () => {
    const wrong = await drawnFor(refusal("form_password_incorrect"));
    expect(wrong.html).toContain(signInCopy.wrong);
    expect(wrong.nav).toEqual([0, 0, 0]);
    for (const code of ["form_identifier_not_found", "form_password_or_identifier_incorrect", "strategy_for_user_invalid"]) {
      const other = await drawnFor(refusal(code));
      expect(other, code).toEqual(wrong);
    }
  });

  it("T1: a locked account and a 429 read the same pause, with Clerk's wait, on the password screen", async () => {
    const locked = new ClerkAPIResponseError("user_locked", { data: [{ code: "user_locked", message: "locked" }], status: 403, retryAfter: 840 });
    s.password.mockResolvedValue({ error: locked } as never);
    await signInWith();
    expect(alert()).toBe(signInCopy.paused(waitPhrase(840_000)));
    expect(screen.getByRole("heading", { name: signInCopy.passwordTitle })).toBeTruthy();
    expect(screen.getByRole("button", { name: signInCopy.signIn })).toBeTruthy();
    cleanup();
    s = fresh();
    const limited = new ClerkAPIResponseError("too_many_requests", { data: [{ code: "too_many_requests", message: "slow" }], status: 429, retryAfter: 840 });
    s.password.mockResolvedValue({ error: limited } as never);
    await signInWith();
    expect(alert()).toBe(signInCopy.paused(waitPhrase(840_000)));
  });

  it("T2: a pause with no wait from Clerk says a few minutes, still the same for a lock and a 429", async () => {
    s.password.mockResolvedValue({ error: refusal("user_locked", 403) } as never);
    await signInWith();
    expect(alert()).toBe(signInCopy.pausedNoWait);
    cleanup();
    s = fresh();
    s.password.mockResolvedValue({ error: refusal("too_many_requests", 429) } as never);
    await signInWith();
    expect(alert()).toBe(signInCopy.pausedNoWait);
  });

  it("an unmapped refusal and a throw are the failed line", async () => {
    s.password.mockResolvedValue({ error: refusal("captcha_invalid") } as never);
    await signInWith();
    expect(alert()).toBe(joinCopy.failed);
    cleanup();
    s = fresh();
    s.password.mockRejectedValue(new Error("network"));
    await signInWith();
    expect(alert()).toBe(joinCopy.failed);
  });

  it("P4: the code page is the same whether Clerk sent the code, refused the email or threw", async () => {
    const drawn: string[] = [];
    for (const send of [ok(), fails("form_identifier_not_found"), vi.fn(async () => { throw new Error("network"); })]) {
      s = fresh();
      s.emailCode.sendCode = send as never;
      toPassword();
      press(signInCopy.codeInstead);
      await settle();
      expect(send).toHaveBeenCalledWith({ emailAddress: "sam@example.com" });
      expect(screen.getByText(line(signInCopy.codeBody("sam@example.com")))).toBeTruthy();
      expect(m.push).not.toHaveBeenCalled();
      drawn.push(document.body.innerHTML);
      cleanup();
    }
    expect(new Set(drawn).size).toBe(1);
  });

  it("P5: any refused code is the shipped wrong-code line, and a right one signs in", async () => {
    s.emailCode.verifyCode = fails("form_code_incorrect") as never;
    toPassword();
    press(signInCopy.codeInstead);
    await settle();
    fireEvent.change(screen.getByRole("textbox", { name: joinCopy.codeAria }), { target: { value: "123456" } });
    press(joinCopy.confirm);
    await settle();
    expect(alert()).toBe(joinCopy.codeWrong);
    s.emailCode.verifyCode = vi.fn(async () => { s.status = "complete"; return { error: null }; }) as never;
    press(joinCopy.confirm);
    await settle();
    expect(s.emailCode.verifyCode).toHaveBeenCalledWith({ code: "123456" });
    expect(m.push).toHaveBeenCalledWith("/");
  });

  it("P6: the reset page is the same whether Clerk knew the email or not", async () => {
    const drawn: string[] = [];
    for (const create of [ok(), fails("form_identifier_not_found")]) {
      s = fresh();
      s.create = create as never;
      toPassword();
      press(signInCopy.forgot);
      await settle(RESET_FLOOR_MS);
      expect(create).toHaveBeenCalledWith({ identifier: "sam@example.com" });
      expect(screen.getByRole("heading", { name: signInCopy.resetTitle })).toBeTruthy();
      expect(screen.getByText(line(signInCopy.resetBody("sam@example.com")))).toBeTruthy();
      drawn.push(document.body.innerHTML);
      cleanup();
    }
    expect(new Set(drawn).size).toBe(1);
  });

  /** Nothing lands before `floor`, and the screen is there at `floor`. */
  async function holds(floor: number, before: () => boolean, after: () => boolean) {
    await act(() => vi.advanceTimersByTimeAsync(floor - 1));
    expect(before()).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(after()).toBe(true);
  }
  const onCode = () => !!screen.queryByText(line(signInCopy.codeBody("sam@example.com")));
  const onReset = () => !!screen.queryByRole("heading", { name: signInCopy.resetTitle });
  const throws = () => vi.fn(async () => { throw new Error("network"); });

  it("holds Sign in to the floor, however fast Clerk refuses", async () => {
    s.password.mockResolvedValue({ error: refusal("form_identifier_not_found") } as never);
    toPassword();
    type(signInCopy.passwordLabel, "hunter22");
    press(signInCopy.signIn);
    await holds(FLOOR_MS, () => alert() === null, () => alert() === signInCopy.wrong);
  });

  it.each([["sent", ok], ["refused", () => fails("form_identifier_not_found")], ["thrown", throws]] as const)(
    "holds P4 to the floor when the send is %s",
    async (_, send) => {
      s.emailCode.sendCode = send() as never;
      toPassword();
      press(signInCopy.codeInstead);
      await holds(FLOOR_MS, () => !onCode(), onCode);
    },
  );

  it.each([["known", ok], ["refused", () => fails("form_identifier_not_found")], ["thrown", throws]] as const)(
    "holds P6 to its own longer floor when the email is %s",
    async (_, create) => {
      s.create = create() as never;
      toPassword();
      press(signInCopy.forgot);
      await holds(RESET_FLOOR_MS, () => !onReset(), onReset);
    },
  );

  it("holds a refused code to the floor, on P4, P6 and N2 alike", async () => {
    s.emailCode.verifyCode = fails("form_identifier_not_found") as never;
    toPassword();
    press(signInCopy.codeInstead);
    await settle();
    fireEvent.change(screen.getByRole("textbox", { name: joinCopy.codeAria }), { target: { value: "123456" } });
    press(joinCopy.confirm);
    await holds(FLOOR_MS, () => alert() === null, () => alert() === joinCopy.codeWrong);
    cleanup();

    s.resetPasswordEmailCode.verifyCode = throws() as never;
    toPassword();
    press(signInCopy.forgot);
    await settle(RESET_FLOOR_MS);
    fireEvent.change(screen.getByRole("textbox", { name: joinCopy.codeAria }), { target: { value: "123456" } });
    press(joinCopy.confirm);
    await holds(FLOOR_MS, () => alert() === null, () => alert() === joinCopy.codeWrong);
    cleanup();

    s.password.mockImplementation(async () => { s.status = "needs_second_factor"; return { error: null }; });
    s.mfa.verifyEmailCode = fails("form_code_incorrect") as never;
    await signInWith();
    fireEvent.change(screen.getByRole("textbox", { name: joinCopy.codeAria }), { target: { value: "123456" } });
    press(joinCopy.confirm);
    await holds(FLOOR_MS, () => alert() === null, () => alert() === joinCopy.codeWrong);
  });

  it("counts the floor from the press: an answer at 600ms lands at 900ms, not later", async () => {
    s.emailCode.sendCode = vi.fn(() => new Promise((done) => setTimeout(() => done({ error: null }), 600))) as never;
    toPassword();
    press(signInCopy.codeInstead);
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(onCode()).toBe(false);
    await holds(FLOOR_MS - 600, () => !onCode(), onCode);
  });

  it("the emailed-code link waits on its own while Sign in stays idle", async () => {
    s.emailCode.sendCode = vi.fn(() => new Promise((done) => setTimeout(() => done({ error: null }), 600))) as never;
    toPassword();
    press(signInCopy.codeInstead);
    const link = screen.getByRole("button", { name: signInCopy.sendingCode });
    expect(link.getAttribute("aria-busy")).toBe("true");
    expect(link.getAttribute("aria-disabled")).toBe("true");
    const signIn = screen.getByRole("button", { name: signInCopy.signIn });
    expect(signIn.getAttribute("aria-busy")).toBeNull();
    expect(screen.queryByRole("button", { name: signInCopy.signingIn })).toBeNull();
    await settle();
  });
});

describe("SignInFlow: N1, N2 and K5", () => {
  it.each([
    "form_password_pwned", "form_password_pwned__sign_in", "form_password_compromised", "form_password_compromised__sign_in",
    "form_password_untrusted", "form_password_untrusted__sign_in",
  ])("N1: %s says the password can't be used, offers only the emailed code, and the press resets it", async (code) => {
    s.password.mockResolvedValue({ error: refusal(code) } as never);
    await signInWith();
    expect(alert()).toBe(signInCopy.cantUse);
    expect(screen.queryByRole("button", { name: signInCopy.forgot })).toBeNull();
    expect(screen.getByRole("button", { name: signInCopy.codeInstead })).toBeTruthy();
    press(signInCopy.resetPassword);
    await settle(RESET_FLOOR_MS);
    expect(s.create).toHaveBeenCalledWith({ identifier: "sam@example.com" });
    expect(s.resetPasswordEmailCode.sendCode).toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: signInCopy.resetTitle })).toBeTruthy();
  });

  it("N1: a right password Clerk wants replaced (needs_new_password) is the same line", async () => {
    s.password.mockImplementation(async () => { s.status = "needs_new_password"; return { error: null }; });
    await signInWith();
    expect(alert()).toBe(signInCopy.cantUse);
    expect(screen.getByRole("button", { name: signInCopy.resetPassword })).toBeTruthy();
    expect(s.finalize).not.toHaveBeenCalled();
  });

  it.each(["needs_second_factor", "needs_client_trust"])("N2: %s emails a code and draws S2, and its code signs in", async (status) => {
    s.password.mockImplementation(async () => { s.status = status; return { error: null }; });
    await signInWith();
    expect(s.mfa.sendEmailCode).toHaveBeenCalled();
    expect(screen.getByText(line(joinCopy.codeBody("sam@example.com")))).toBeTruthy();
    s.mfa.verifyEmailCode = vi.fn(async () => { s.status = "complete"; return { error: null }; }) as never;
    fireEvent.change(screen.getByRole("textbox", { name: joinCopy.codeAria }), { target: { value: "654321" } });
    press(joinCopy.confirm);
    await settle();
    expect(s.mfa.verifyEmailCode).toHaveBeenCalledWith({ code: "654321" });
    expect(m.push).toHaveBeenCalledWith("/");
  });

  it("N2: a refused second-factor code is the wrong-code line", async () => {
    s.password.mockImplementation(async () => { s.status = "needs_second_factor"; return { error: null }; });
    s.mfa.verifyEmailCode = fails("form_code_incorrect") as never;
    await signInWith();
    fireEvent.change(screen.getByRole("textbox", { name: joinCopy.codeAria }), { target: { value: "654321" } });
    press(joinCopy.confirm);
    await settle();
    expect(alert()).toBe(joinCopy.codeWrong);
    expect(m.push).not.toHaveBeenCalled();
  });

  it("N2: an account whose second factor is not the emailed code gets the failed line (known limit)", async () => {
    s.password.mockImplementation(async () => { s.status = "needs_second_factor"; return { error: null }; });
    s.supportedSecondFactors = [{ strategy: "totp" }];
    await signInWith();
    expect(alert()).toBe(joinCopy.failed);
    expect(s.mfa.sendEmailCode).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: signInCopy.passwordTitle })).toBeTruthy();
  });

  it("a finalize that throws unlocks the page with the failed line", async () => {
    s.password.mockImplementation(async () => { s.status = "complete"; return { error: null }; });
    s.finalize.mockRejectedValueOnce(new Error("network"));
    await signInWith();
    expect(alert()).toBe(joinCopy.failed);
    expect((screen.getByRole("button", { name: signInCopy.signIn }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: signInCopy.forgot }) as HTMLButtonElement).disabled).toBe(false);
  });

  async function toK5() {
    toPassword();
    press(signInCopy.forgot);
    await settle(RESET_FLOOR_MS);
    fireEvent.change(screen.getByRole("textbox", { name: joinCopy.codeAria }), { target: { value: "111111" } });
    press(joinCopy.confirm);
    await settle();
    expect(screen.getByRole("heading", { name: signInCopy.newPasswordTitle })).toBeTruthy();
  }
  const save = async (password: string) => {
    type(signInCopy.newPasswordLabel, password);
    press(signInCopy.save);
    await settle();
  };

  const failedMark = (guide: string) => document.querySelector(`[data-guide="${guide}"] [data-mark]`)?.getAttribute("data-mark");

  it("K5: a password under 8 fails the length guide, one holding the email fails the common guide, and neither asks Clerk", async () => {
    await toK5();
    await save("short");
    expect(alert()).toBe(signInCopy.tooShort);
    expect(failedMark("length")).toBe("fail");
    await save("Sam@Example.com-1");
    expect(alert()).toBe(signInCopy.hasEmail);
    expect(failedMark("common")).toBe("fail");
    expect(meter()).toBe("short");
    expect(s.resetPasswordEmailCode.submitPassword).not.toHaveBeenCalled();
  });

  it("K5: a password Clerk calls too long is the too-long line and meter empties", async () => {
    s.resetPasswordEmailCode.submitPassword = fails("form_password_length_too_long") as never;
    await toK5();
    await save("a-long-enough-password-1");
    expect(alert()).toBe(signInCopy.tooLong);
    expect(meter()).toBe("short");
  });

  it("P6: a refused reset code stays on P6 with the wrong-code line", async () => {
    s.resetPasswordEmailCode.verifyCode = fails("form_code_incorrect") as never;
    toPassword();
    press(signInCopy.forgot);
    await settle(RESET_FLOOR_MS);
    fireEvent.change(screen.getByRole("textbox", { name: joinCopy.codeAria }), { target: { value: "111111" } });
    press(joinCopy.confirm);
    await settle();
    expect(alert()).toBe(joinCopy.codeWrong);
    expect(screen.getByRole("heading", { name: signInCopy.resetTitle })).toBeTruthy();
  });

  const meter = () => document.querySelector("[data-strength]")?.getAttribute("data-strength");
  const described = () => screen.getByLabelText(signInCopy.newPasswordLabel).getAttribute("aria-describedby");

  it("K5: refuses a short password before asking Clerk, in the slot under the meter, with the guides kept", async () => {
    await toK5();
    // The strength panel replaces the retired hint, and the field names its guides (G2).
    expect(document.getElementById(STRENGTH_ID)).toBeTruthy();
    expect(described()).toBe(STRENGTH_ID);
    await save("short");
    expect(alert()).toBe(signInCopy.tooShort);
    expect(document.getElementById(STRENGTH_ID)).toBeTruthy();
    expect(described()).toBe(`${LINE_ID} ${STRENGTH_ID}`);
    // The next keystroke clears the refusal.
    type(signInCopy.newPasswordLabel, "short2");
    expect(alert()).toBeNull();
    expect(described()).toBe(STRENGTH_ID);
    expect(s.resetPasswordEmailCode.submitPassword).not.toHaveBeenCalled();
  });

  it("K5: Clerk's refusal empties the meter; the failed line keeps its reading (clarification 3)", async () => {
    s.resetPasswordEmailCode.submitPassword = fails("form_password_not_strong_enough") as never;
    await toK5();
    fireEvent.focus(screen.getByLabelText(signInCopy.newPasswordLabel));
    await settle(0);
    type(signInCopy.newPasswordLabel, "longenough");
    expect(meter()).toBe("good");
    press(signInCopy.save);
    await settle();
    expect(alert()).toBe(signInCopy.tooWeak);
    expect(meter()).toBe("short");

    s.resetPasswordEmailCode.submitPassword = fails("something_else") as never;
    type(signInCopy.newPasswordLabel, "longenough2");
    press(signInCopy.save);
    await settle();
    expect(alert()).toBe(joinCopy.failed);
    expect(meter()).toBe("good");
  });

  it.each([
    ["form_password_not_strong_enough", signInCopy.tooWeak],
    ["form_password_pwned", signInCopy.breached],
    ["something_else", joinCopy.failed],
  ])("K5: Clerk's %s is its own line, and the password stays", async (code, want) => {
    s.resetPasswordEmailCode.submitPassword = fails(code) as never;
    await toK5();
    await save("longenough");
    expect(alert()).toBe(want);
    // The line takes the slot under the meter, and the guides stay.
    expect(document.getElementById(STRENGTH_ID)).toBeTruthy();
    expect((screen.getByLabelText(signInCopy.newPasswordLabel) as HTMLInputElement).value).toBe("longenough");
    expect(m.push).not.toHaveBeenCalled();
  });

  it("K5: a breached password Clerk also calls weak reads as breached", async () => {
    s.resetPasswordEmailCode.submitPassword = vi.fn(async () => ({
      error: new ClerkAPIResponseError("weak", { data: [{ code: "form_password_not_strong_enough", message: "weak" }, { code: "form_password_pwned", message: "pwned" }], status: 422 }),
    })) as never;
    await toK5();
    await save("longenough");
    expect(alert()).toBe(signInCopy.breached);
  });

  it("K5: Save and sign in sets the password and goes Home", async () => {
    s.resetPasswordEmailCode.submitPassword = vi.fn(async () => { s.status = "complete"; return { error: null }; }) as never;
    await toK5();
    await save("longenough");
    expect(s.resetPasswordEmailCode.submitPassword).toHaveBeenCalledWith({ password: "longenough" });
    expect(m.push).toHaveBeenCalledWith("/");
  });
});

describe("SignInFlow: Google", () => {
  it("starts Google's sign-in, coming back through /sso-callback, and reads Signing in… on the way", async () => {
    s.sso.mockImplementation(() => new Promise(() => {}));
    render(<SignInFlow />);
    press(signInCopy.google);
    expect(s.sso).toHaveBeenCalledWith({ strategy: "oauth_google", redirectUrl: "/", redirectCallbackUrl: "/sso-callback" });
    expect(screen.getByRole("button", { name: signInCopy.signingIn })).toBeTruthy();
  });

  it.each([
    ["returns an error", () => vi.fn(async () => ({ error: refusal("oauth_failed") }))],
    ["throws", () => vi.fn(async () => { throw new Error("network"); })],
  ] as const)("a Google press whose start %s re-enables the press with the failed line under it", async (_, sso) => {
    s.sso = sso() as never;
    render(<SignInFlow />);
    press(signInCopy.google);
    await settle();
    const google = screen.getByRole("button", { name: signInCopy.google }) as HTMLButtonElement;
    expect(google.disabled).toBe(false);
    expect(alert()).toBe(joinCopy.failed);
    // Under the Google press, before the rule.
    expect(google.nextElementSibling?.getAttribute("role")).toBe("alert");
  });

  it("clears a sign-in an earlier round left behind, then starts Google on the fresh sign-in Clerk hands the next render", async () => {
    // A Google account refused here comes back transferable, with an id: Clerk's sso() on it would go nowhere. Clerk's
    // reset() puts a NEW sign-in on the client, so the old object's sso() must never be the one called.
    const stale = s;
    stale.id = "sia_left";
    stale.reset = vi.fn(async () => {
      fresh().sso.mockImplementation(() => new Promise(() => {}));
      return { error: null };
    });
    render(<SignInFlow googleRefused />);
    press(signInCopy.google);
    await settle(0);
    expect((m.signIn as typeof s).sso).toHaveBeenCalled();
    expect(stale.reset).toHaveBeenCalledTimes(1);
    expect(stale.sso).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: signInCopy.signingIn })).toBeTruthy();
  });

  it("a press the deadline gave up on never starts Google when the fresh sign-in arrives late", async () => {
    vi.useFakeTimers();
    try {
      const stale = s;
      stale.id = "sia_left";
      // Reset succeeds, but Clerk's fresh sign-in reaches no render before the deadline.
      stale.reset = vi.fn(async () => ({ error: null }));
      const { rerender } = render(<SignInFlow googleRefused />);
      press(signInCopy.google);
      await act(async () => {});
      await act(async () => vi.advanceTimersByTime(GOOGLE_LEAVE_MS));
      expect(alert()).toBe(joinCopy.failed);
      const late = fresh();
      rerender(<SignInFlow googleRefused />);
      await act(async () => {});
      expect(late.sso).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("comes back at once when Clerk refuses the reset", async () => {
    s.id = "sia_left";
    s.reset = vi.fn(async () => ({ error: refusal("reset_failed") })) as never;
    render(<SignInFlow googleRefused />);
    press(signInCopy.google);
    await settle(0);
    expect(alert()).toBe(joinCopy.failed);
    expect(s.sso).not.toHaveBeenCalled();
  });

  it("clears nothing when there is no earlier sign-in", async () => {
    s.sso.mockImplementation(() => new Promise(() => {}));
    render(<SignInFlow />);
    press(signInCopy.google);
    await settle(0);
    expect(s.sso).toHaveBeenCalled();
    expect(s.reset).not.toHaveBeenCalled();
  });

  it("comes back pressable with the failed line when a start that reported no error never leaves", async () => {
    vi.useFakeTimers();
    try {
      render(<SignInFlow />);
      press(signInCopy.google);
      await act(async () => {});
      expect(screen.getByRole("button", { name: signInCopy.signingIn })).toHaveAttribute("aria-busy", "true");
      await act(async () => vi.advanceTimersByTime(GOOGLE_LEAVE_MS));
      expect((screen.getByRole("button", { name: signInCopy.google }) as HTMLButtonElement).disabled).toBe(false);
      expect(alert()).toBe(joinCopy.failed);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a press that left for Google and came Back from the cache never shows the failed line later", async () => {
    vi.useFakeTimers();
    try {
      render(<SignInFlow />);
      press(signInCopy.google);
      await act(async () => {});
      await act(async () => window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })));
      await act(async () => vi.advanceTimersByTime(GOOGLE_LEAVE_MS));
      expect(alert()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a page restored from the back/forward cache un-busies the Google press", async () => {
    s.sso.mockImplementation(() => new Promise(() => {}));
    render(<SignInFlow />);
    press(signInCopy.google);
    expect(screen.getByRole("button", { name: signInCopy.signingIn })).toHaveAttribute("aria-busy", "true");
    act(() => {
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    });
    expect((screen.getByRole("button", { name: signInCopy.google }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("N2 back from Google waits for Clerk to load, then sends the code once (a reload of ?google=code)", async () => {
    m.loaded = false;
    s.identifier = "sam@example.com";
    s.status = "needs_second_factor";
    const { rerender } = render(<SignInFlow googleCode />);
    await settle();
    expect(s.mfa.sendEmailCode).not.toHaveBeenCalled();
    m.loaded = true;
    rerender(<SignInFlow googleCode />);
    await settle();
    expect(s.mfa.sendEmailCode).toHaveBeenCalledTimes(1);
    expect(screen.getByText(line(joinCopy.codeBody("sam@example.com")))).toBeTruthy();
    rerender(<SignInFlow googleCode />);
    await settle();
    expect(s.mfa.sendEmailCode).toHaveBeenCalledTimes(1);
  });

  it("N2 back from Google: sends the emailed code on arrival and names the email Clerk holds", async () => {
    s.identifier = "sam@example.com";
    s.status = "needs_second_factor";
    render(<SignInFlow googleCode />);
    await settle();
    expect(s.mfa.sendEmailCode).toHaveBeenCalledTimes(1);
    expect(screen.getByText(line(joinCopy.codeBody("sam@example.com")))).toBeTruthy();
  });

  it("N2 back from Google without an email draws the body that names none", async () => {
    s.status = "needs_client_trust";
    render(<SignInFlow googleCode />);
    await settle();
    expect(screen.getByText(signInCopy.codeBodyNoEmail)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: joinCopy.codeAria })).toBeTruthy();
  });

  it("G1: back from a refusal, P1 carries the line under the Google press", () => {
    render(<SignInFlow googleRefused />);
    expect(alert()).toBe(signInCopy.googleRefused);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(signInCopy.title);
    cleanup();
    render(<SignInFlow />);
    expect(alert()).toBeNull();
  });
});
