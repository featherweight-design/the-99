"use client";
// The in-app sign-in (Small items 11, item 4: addenda A1 and A2; boards P1 to P8, K5, N1, N2 and G1), on Clerk's signal
// sign-in (`useSignIn` from @clerk/nextjs, the Future API). Ruling 2 (Hugh, 2026-11-11) binds every step: nothing a reader sees,
// and nowhere the page goes, says whether an email has an account. So Continue asks Clerk nothing (P2 for every email); a
// wrong password, an unknown email, a code-only account and a locked one are one line (P3); the code and the reset code are
// "sent" whatever Clerk answers (P4, P6); and four presses are held, so each lands no sooner than its floor: Sign in with a
// password, Email me a code, the reset (`RESET_FLOOR_MS`, two calls) and every code's Confirm (`FLOOR_MS` for the rest). The
// floor pads a fast answer only: it hides a difference shorter than itself (an unknown email Clerk refuses at once), not a
// slower one, so Clerk's own enumeration protection, which answers an unknown email as it does a real one, carries the rest.
// That protection is on at its Strict level in every Clerk instance (Bulk still confirms a single account); the page is
// public and noindex. What only a real account can reach (a correct password Clerk refuses, a second factor) is the boards'
// own N1 and N2. Every way the reader is signed in lands on `destination`, the page they came from, made safe by `returnTo`:
// the server page's `landing` (the query), or, when that is Home, what a `<SignInButton>` wrote after the hash (`hashReturn`).
// Google's way lands there too: it rides to `/sso-callback` as `redirect_url`.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useClerk, useSignIn } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { joinCopy, signInCopy as copy, type Parts } from "../../lib/copy/join";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { SignUpLink } from "../sign-up/sign-up-link";
import { CODE_LENGTH, CODE_RESEND_MS, isEmailShape, parseCode } from "../../lib/invites/rules";
import { FriendCard } from "../social/friend-card";
import { PendingReporter } from "../shell/pending-reporter";
import { FORM, NewcomerColumn } from "../join/newcomer-column";
import { CodeBoxes, LINKS, QUIET, QUIET_LINK, link, mmss, press, useTicking } from "../join/join-parts";
import { passwordLength } from "../../lib/auth/password";
import { HOME, hashReturn, withReturn } from "../../lib/auth/return-to";
import { mirrorUrl } from "../../lib/url/mirror";
import { CODE_ERR, Field, GOOGLE, GoogleMark, LINE_ID, MIN_PASSWORD, OR, SIGN_ERR, SSO_CALLBACK, SignLine, codeOf, failedGuide, holdsEmail, liftOnPhone, passwordLine, pausedLine, toLanding, useLeaveDeadline } from "./auth-parts";
import { STRENGTH_ID, StrengthPanel } from "./strength-panel";
import { usePasswordStrength } from "./use-password-strength";
import { held as heldProps, waiting as busyProps } from "../ui/pending-mark";
import { SteadyLabel } from "../ui/steady-label";
import { useCacheRestore } from "../ui/use-cache-restore";

/** The least time from a press to the screen it leads to, on the password, code and reset paths (ruling 2). */
export const FLOOR_MS = 900;
/** P6's floor: its press makes two Clerk calls (a fresh sign-in, then the code), and only an email Clerk knows reaches the
 * second, so the gap a floor must cover is about twice P4's. */
export const RESET_FLOOR_MS = 1500;

// P3's codes. `strategy_for_user_invalid` only ever answers an email that has an account, so it reads exactly as an unknown
// one does. `user_locked` is the pause (`pausedLine`): it reads as a 429 does, the same words for any email.
const WRONG = new Set(["form_password_incorrect", "form_password_or_identifier_incorrect", "form_identifier_not_found", "strategy_for_user_invalid"]);
// N1's: a correct password Clerk will not take. The `__sign_in` forms are the sign-in variants @clerk/shared names.
const REFUSED = new Set([
  "form_password_pwned", "form_password_pwned__sign_in",
  "form_password_compromised", "form_password_compromised__sign_in",
  "form_password_untrusted", "form_password_untrusted__sign_in",
]);

type Screen = "email" | "password" | "code" | "reset" | "newPassword" | "mfa";
/** One moment of the sign-in, for the admin's preview screens (`/preview/screens`): the page opens on it and asks Clerk nothing. */
export type SignInPreview = { screen: Screen; email: string; line?: string; cantUse?: boolean };

// Read only from presses; the compiler cannot tell a press's handler from render when the handler is chosen at render.
const clock = () => Date.now();
/** Waits out what is left of `floor` since the press: a fast answer is padded to it, a slow one is not delayed further. */
const held = (since: number, floor = FLOOR_MS) => new Promise<void>((done) => setTimeout(done, Math.max(0, floor - (Date.now() - since))));

export function SignInFlow({ landing = HOME, googleRefused = false, googleCode = false, googleReturning = false, open = false, preview }: {
  /** Where a signed-in reader lands: a same-site path `returnTo` already checked on the server, from the query. */
  landing?: string;
  googleRefused?: boolean;
  /** `/sso-callback` draws P1 with the Google press busy while it finishes the sign-in (A1 M2). */
  googleReturning?: boolean;
  /** Anyone can make an account (`openSignUpEnabled`): the foot and Google's refusal lead to that. */
  open?: boolean;
  /** Back from Google to a real account that asks for a second factor (`/sso-callback`): N2 at once. */
  googleCode?: boolean;
  preview?: SignInPreview;
}) {
  const clerk = useClerk();
  const { signIn } = useSignIn();
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>(preview?.screen ?? "email");
  const [email, setEmail] = useState(preview?.email ?? "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [line, setLine] = useState<string | null>(preview?.line ?? null);
  // G1: the line under the Google press, set by the way back from Google (`?google=refused`).
  const [googleLine, setGoogleLine] = useState<string | null>(googleRefused ? (open ? openSignUpCopy.googleRefused : copy.googleRefused) : null);
  // N1: the password was right but Clerk will not take it, so the press resets it instead.
  const [cantUse, setCantUse] = useState(preview?.cantUse ?? false);
  const [busy, setBusy] = useState(false);
  // Which emailed-code link was pressed while Clerk answers: that link waits, the press above it stays idle.
  const [sending, setSending] = useState<"code" | "reset" | null>(null);
  const [google, setGoogle] = useState(googleReturning);
  // Set once Clerk made the session: the page is leaving for `destination`.
  const [leaving, setLeaving] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const codeRef = useRef<HTMLInputElement>(null);
  // What a `<SignInButton>` wrote after the hash, made safe. Read after mount and again on `hashchange`, never during render:
  // the button opens this page by a client-side push, so a render can run while the address is still the page being left.
  // Once read, the parameters come off the address so a reload or a shared link does not carry them.
  const [fromHash, setFromHash] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const found = hashReturn(window.location.hash, window.location.host);
      if (found === null) return;
      setFromHash(found);
      mirrorUrl(`${window.location.pathname}${window.location.search}`);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  // Decided at use, so a new `landing` from the server is followed: the query's destination, else the hash's, else Home.
  const destination = landing !== HOME ? landing : (fromHash ?? HOME);
  const address = email.trim();
  const codeScreen = screen === "code" || screen === "reset" || screen === "mfa";

  // A screen change hands focus to the new screen: the code field on a code screen, the heading otherwise (as /join does).
  const firstScreen = useRef(true);
  useEffect(() => {
    if (firstScreen.current) {
      firstScreen.current = false;
      return;
    }
    if (codeScreen) codeRef.current?.focus();
    else document.getElementById("friend-landing-title")?.focus();
  }, [screen, codeScreen]);
  const leave = useLeaveDeadline();
  useCacheRestore(() => {
    leave.disarm();
    setGoogle(false);
  });
  const waiting = waitUntil > now;
  useTicking(waiting, () => setNow(Date.now()));

  const locked = busy || leaving || google;
  // The press itself is waiting; a link's send is not it.
  const working = (busy && !sending) || leaving;
  const to = (next: Screen) => {
    setLine(null);
    setScreen(next);
  };
  function toCode(next: Screen) {
    setCode("");
    const at = clock();
    setWaitUntil(at + CODE_RESEND_MS);
    setNow(at);
    to(next);
  }

  async function run(act: () => Promise<void>) {
    if (locked) return;
    setBusy(true);
    setLine(null);
    try {
      await act();
    } catch (e) {
      if (!codeOf(e)) captureClientError("sign-in.run", e);
      setLine(joinCopy.failed);
    } finally {
      setBusy(false);
      setSending(null);
    }
  }

  /** The session is made: Clerk activates it, then the page goes to `destination`. */
  async function finish() {
    setLeaving(true);
    let failed = true;
    try {
      failed = !!(await signIn.finalize({ navigate: toLanding((url) => router.push(url), destination) })).error;
    } catch (e) {
      if (!codeOf(e)) captureClientError("sign-in.finalize", e);
      failed = true;
    }
    if (failed) {
      setLeaving(false);
      setLine(joinCopy.failed);
    }
  }

  /** N2: a new device or a second factor. Only a real account with its right password or code gets here. */
  async function secondFactor() {
    // Known limit: only the emailed code is drawn (S2). An account whose second factor is an authenticator app or a phone
    // cannot finish here, and gets the failed line.
    if (!signIn.supportedSecondFactors?.some((f) => f.strategy === "email_code")) {
      setLine(joinCopy.failed);
      return;
    }
    const { error } = await signIn.mfa.sendEmailCode();
    if (error) setLine(joinCopy.failed);
    else toCode("mfa");
  }
  // Back from Google at a second factor: the email is the one Clerk holds for the sign-in, when it says. The sign-in is only
  // read once Clerk has loaded it (a reload of `?google=code` mounts before it has), and the code is sent once, then.
  const googleSent = useRef(false);
  useEffect(() => {
    if (!googleCode || !clerk.loaded || googleSent.current) return;
    googleSent.current = true;
    setEmail(signIn.identifier ?? "");
    void run(secondFactor);
    // Once, when Clerk has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleCode, clerk.loaded]);

  /** What follows a first factor Clerk accepted. */
  async function next() {
    const status = signIn.status;
    if (status === "complete") await finish();
    else if (status === "needs_second_factor" || status === "needs_client_trust") await secondFactor();
    else if (status === "needs_new_password") {
      setCantUse(true);
      setLine(copy.cantUse);
    } else setLine(joinCopy.failed);
  }

  // P1 → P2: every email, and Clerk is not asked.
  function toPassword(e?: FormEvent) {
    e?.preventDefault();
    if (locked) return;
    if (!isEmailShape(email)) {
      setLine(joinCopy.notAnEmail);
      return;
    }
    setPassword("");
    setCantUse(false);
    setGoogleLine(null);
    to("password");
  }

  function withPassword(e?: FormEvent) {
    e?.preventDefault();
    if (locked) return;
    if (cantUse) return reset();
    if (password.length === 0) return;
    void run(async () => {
      const since = Date.now();
      let error: unknown = null;
      try {
        error = (await signIn.password({ identifier: address, password })).error;
      } catch (thrown) {
        if (!codeOf(thrown)) captureClientError("sign-in.password", thrown);
        error = thrown ?? new Error("password");
      }
      await held(since);
      if (!error) return next();
      const code = codeOf(error);
      const paused = pausedLine(error);
      if (paused) setLine(paused);
      else if (code && WRONG.has(code)) setLine(copy.wrong);
      else if (code && REFUSED.has(code)) {
        setCantUse(true);
        setLine(copy.cantUse);
      } else setLine(joinCopy.failed);
    });
  }

  /** Runs `send`, keeps none of its answer, and lands on `next` no sooner than the floor. */
  function sendQuietly(send: () => Promise<unknown>, nextScreen: Screen, floor: number) {
    void run(async () => {
      const since = Date.now();
      try {
        await send();
      } catch (e) {
        // Swallowed: an unknown email must look sent. A Clerk-coded answer is that case; anything else is a real failure.
        if (!codeOf(e)) captureClientError("sign-in.send-quiet", e);
      }
      await held(since, floor);
      toCode(nextScreen);
    });
  }

  // P4 (and its resend).
  const emailCode = () => sendQuietly(() => signIn.emailCode.sendCode({ emailAddress: address }), "code", FLOOR_MS);

  // P6 (and its resend): a fresh sign-in for the email, then the reset code, whatever either answers.
  const reset = () =>
    sendQuietly(async () => {
      const { error } = await signIn.create({ identifier: address });
      if (!error) await signIn.resetPasswordEmailCode.sendCode();
    }, "reset", RESET_FLOOR_MS);

  const resendMfa = () => void run(secondFactor);

  function confirm(e?: FormEvent) {
    e?.preventDefault();
    if (locked) return;
    const parsed = parseCode(code);
    if (!parsed) {
      setLine(joinCopy.codeWrong);
      return;
    }
    void run(async () => {
      // Timed from the press like the sends: an unknown email's code is refused at once, a real one's is checked.
      const since = Date.now();
      const verify = () =>
        screen === "reset" ? signIn.resetPasswordEmailCode.verifyCode({ code: parsed })
          : screen === "mfa" ? signIn.mfa.verifyEmailCode({ code: parsed })
            : signIn.emailCode.verifyCode({ code: parsed });
      let ok = false;
      try {
        ok = !(await verify()).error;
      } catch (e) {
        if (!codeOf(e)) captureClientError("sign-in.verify-code", e);
        ok = false;
      }
      await held(since);
      // P5: any refusal of a code is the shipped wrong-code line, for an email with an account or without.
      if (!ok) setLine(joinCopy.codeWrong);
      else if (screen === "reset") {
        setPassword("");
        to("newPassword");
      } else await next();
    });
  }

  // K5.
  function savePassword(e?: FormEvent) {
    e?.preventDefault();
    if (locked) return;
    if (passwordLength(password) < MIN_PASSWORD) {
      setLine(copy.tooShort);
      return;
    }
    if (holdsEmail(password, address)) {
      setLine(copy.hasEmail);
      return;
    }
    void run(async () => {
      const { error } = await signIn.resetPasswordEmailCode.submitPassword({ password });
      if (!error) return next();
      setLine(passwordLine(error) ?? joinCopy.failed);
    });
  }

  // A sign-in an earlier round left on this browser (a Google account refused here comes back `transferable`, with an id and
  // no redirect) makes Clerk's `sso()` skip its fresh attempt and resolve with no error and nowhere to go: the press would
  // say "Signing in…" for ever. `reset()` clears it locally (no API call), but it puts a NEW sign-in on Clerk's client, which
  // only the next render's `signIn` holds; `sso()` on this render's object would still act on the old one. So a press over
  // a leftover resets and waits for that render to start Google (`googleAfterReset`).
  const [googleAfterReset, setGoogleAfterReset] = useState(false);

  const comeBackFromGoogle = () => {
    leave.disarm();
    // A press the deadline gave up on never starts Google later, when the fresh sign-in arrives.
    setGoogleAfterReset(false);
    setGoogle(false);
    setGoogleLine(joinCopy.failed);
  };

  async function startGoogle() {
    let failed = false;
    try {
      // The destination goes both ways: as `redirectUrl` for a sign-in Clerk completes on its own, and on the callback's
      // address for the one `/sso-callback` finishes, which checks it again.
      failed = !!(await signIn.sso({ strategy: "oauth_google", redirectUrl: destination, redirectCallbackUrl: withReturn(SSO_CALLBACK, destination) })).error;
    } catch (e) {
      if (!codeOf(e)) captureClientError("sign-in.google-start", e);
      failed = true;
    }
    // A success is leaving for Google; only a refusal before it comes back here. One that never leaves is the deadline's.
    if (failed) comeBackFromGoogle();
  }

  async function withGoogle() {
    if (locked) return;
    setGoogle(true);
    setGoogleLine(null);
    setLine(null);
    // Armed from the press: whatever happens next (a reset whose render never comes, a "success" that never leaves), the
    // press comes back.
    leave.arm(comeBackFromGoogle);
    if (!signIn.id) return startGoogle();
    try {
      // Clerk answers a failed reset with `{ error }`, not a throw.
      if ((await signIn.reset()).error) return comeBackFromGoogle();
      setGoogleAfterReset(true);
    } catch (e) {
      if (!codeOf(e)) captureClientError("sign-in.google-reset", e);
      comeBackFromGoogle();
    }
  }

  useEffect(() => {
    if (!googleAfterReset || signIn.id) return;
    // The render after a reset: this `signIn` is the fresh one, so Google starts from a new attempt.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGoogleAfterReset(false);
    void startGoogle();
    // `startGoogle` is a fresh closure each render over this `signIn`; the effect runs on the sign-in changing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleAfterReset, signIn]);

  // K5's live strength reads only K5's field, and the address as the player's own words (READINESS clarification 4).
  const choosing = screen === "newPassword";
  const strength = usePasswordStrength(choosing ? password : "", [address], choosing && !!line);
  const errLine = line && <SignLine line={line} className={codeScreen ? CODE_ERR : SIGN_ERR} />;
  const foot = (
    <p className={QUIET.replace("mt-[22px]", "mt-[18px]")}>
      {open ? openSignUpCopy.newHere : copy.newHere}{" "}
      {open
        ? <SignUpLink landing={destination} className={QUIET_LINK}>{openSignUpCopy.makeOne}</SignUpLink>
        : <Link href="/sign-up" className={`${QUIET_LINK} whitespace-nowrap`}>{copy.howToJoin}<PendingReporter href="/sign-up" /></Link>}
    </p>
  );

  let title: string;
  let body: string | Parts;
  let actions: React.ReactNode;
  if (screen === "email") {
    title = copy.title;
    body = copy.body;
    actions = (
      <>
        <form onSubmit={toPassword} noValidate className={FORM}>
          <button type="button" {...(google ? busyProps(true) : heldProps(locked))} className={GOOGLE} onClick={() => void withGoogle()}>
            <GoogleMark />
            <SteadyLabel hold={[copy.signingIn, copy.google]}>{google ? copy.signingIn : copy.google}</SteadyLabel>
          </button>
          {googleLine && <p role="alert" className={SIGN_ERR}>{googleLine}</p>}
          <div className={OR}>{copy.or}</div>
          <Field
            label={joinCopy.emailLabel} line={!!line} locked={locked} top="mt-[16px]"
            type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            value={email} placeholder={joinCopy.emailPlaceholder}
            onChange={(e) => { setEmail(e.target.value); setLine(null); }}
          />
          {errLine}
          <button type="submit" disabled={!locked && !isEmailShape(email)} {...busyProps(working)} {...heldProps(google)} className={press()}>{copy.continue}</button>
        </form>
      </>
    );
  } else if (screen === "password") {
    title = copy.passwordTitle;
    body = copy.forEmail(address);
    actions = (
      <form onSubmit={withPassword} noValidate className={FORM}>
        <Field
          label={copy.passwordLabel} line={!!line} locked={locked} danger={line === copy.wrong || line === copy.cantUse}
          type="password" autoComplete="current-password" value={password}
          onChange={(e) => { setPassword(e.target.value); setLine(cantUse ? copy.cantUse : null); }}
        />
        {errLine}
        <button type="submit" disabled={!locked && !cantUse && password.length === 0} {...busyProps(working)} {...heldProps(google)} className={press(working ? "busy" : "ready")}>
          <SteadyLabel hold={[copy.resetPassword, copy.signingIn, copy.signIn]}>{cantUse ? copy.resetPassword : working ? copy.signingIn : copy.signIn}</SteadyLabel>
        </button>
        <div className={LINKS}>
          {/* N1 offers the emailed code alone: its press is already the reset. */}
          {!cantUse && <button type="button" className={link(false)} {...(sending === "reset" ? busyProps(true) : heldProps(locked))} onClick={() => { if (!locked) { setSending("reset"); reset(); } }}><SteadyLabel hold={[copy.sendingCode, copy.forgot]}>{sending === "reset" ? copy.sendingCode : copy.forgot}</SteadyLabel></button>}
          <button type="button" className={link(false)} {...(sending === "code" ? busyProps(true) : heldProps(locked))} onClick={() => { if (!locked) { setSending("code"); emailCode(); } }}><SteadyLabel hold={[copy.sendingCode, copy.codeInstead]}>{sending === "code" ? copy.sendingCode : copy.codeInstead}</SteadyLabel></button>
        </div>
      </form>
    );
  } else if (codeScreen) {
    const digits = code.replace(/\D/g, "").slice(0, CODE_LENGTH);
    title = screen === "reset" ? copy.resetTitle : joinCopy.codeTitle;
    body = screen === "reset" ? copy.resetBody(address) : screen === "mfa" ? (address ? joinCopy.codeBody(address) : copy.codeBodyNoEmail) : copy.codeBody(address);
    const resend = screen === "reset" ? reset : screen === "mfa" ? resendMfa : emailCode;
    actions = (
      <>
        <form onSubmit={confirm} noValidate className={FORM}>
          <CodeBoxes
            digits={digits} label={joinCopy.codeAria} wrong={line === joinCopy.codeWrong} busy={locked} describedBy={line ? LINE_ID : undefined} inputRef={codeRef}
            onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH)); setLine(null); }}
          />
          {errLine}
          <button type="submit" disabled={!locked && digits.length < CODE_LENGTH} {...busyProps(working)} {...heldProps(google)} className={press()}>
            <SteadyLabel hold={[joinCopy.confirming, joinCopy.confirm]}>{working ? joinCopy.confirming : joinCopy.confirm}</SteadyLabel>
          </button>
          <div className={LINKS}>
            <button type="button" className={link(waiting)} disabled={waiting} {...heldProps(locked)} onClick={() => { if (!locked) resend(); }}>
              {waiting ? joinCopy.resendIn(mmss(waitUntil - now)) : joinCopy.resend}
            </button>
            {screen === "reset" ? (
              <button type="button" className={link(false)} {...heldProps(locked)} onClick={() => { if (locked) return; setPassword(""); setCantUse(false); to("email"); }}>{copy.backToSignIn}</button>
            ) : (
              <button type="button" className={link(false)} {...heldProps(locked)} onClick={() => { if (!locked) to("email"); }}>{joinCopy.otherEmail}</button>
            )}
          </div>
        </form>
      </>
    );
  } else {
    title = copy.newPasswordTitle;
    body = copy.forEmail(address);
    actions = (
      <form onSubmit={savePassword} noValidate className={FORM}>
        <Field
          label={copy.newPasswordLabel} line={!!line} locked={locked} danger={!!line}
          type="password" autoComplete="new-password" value={password} describedBy={STRENGTH_ID} onFocus={(e) => { strength.prime(); liftOnPhone(e); }}
          onChange={(e) => { setPassword(e.target.value); setLine(null); }}
        />
        {/* Live strength (R1c): any line takes the slot under its meter. Only Clerk's verdict empties the meter; the failed
            line is no verdict on strength (READINESS clarification 3). */}
        <StrengthPanel reading={strength.reading} line={line} live={strength.live} checking={strength.checking} failed={failedGuide(line)} />
        <button type="submit" {...busyProps(working)} {...heldProps(google)} className={press(working ? "busy" : "ready")}><SteadyLabel hold={[copy.saving, copy.save]}>{working ? copy.saving : copy.save}</SteadyLabel></button>
      </form>
    );
  }

  return (
    <>
      <FriendCard face={null} up={false} compact word={copy.cardWord} />
      <NewcomerColumn variant="join" title={title} body={body} actions={actions} />
      {/* The pointer to /sign-up sits under the column, not in it (P1, P4, P5, G1). */}
      {(screen === "email" || screen === "code") && foot}
    </>
  );
}
