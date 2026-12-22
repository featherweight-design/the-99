"use client";
// The open sign-up (handoff `design_handoff_the99_open_sign_up`, boards Main and States): an account with no invitation, in
// three steps, on Clerk's signal sign-up (`useSignUp` from @clerk/nextjs, the Future API). Email or Google; the code Clerk
// emails; then a first name and a password. Drawn by `/sign-up` while `OPEN_SIGN_UP_ENABLED` is on; an invitation's own
// sign-up is `SignUpFlow`.
//
// Ruling 2 (Hugh, 2026-11-11) binds the first two steps: nothing here says whether an email has an account. Clerk's
// enumeration protection answers a known email as it does a new one and mails that person a note instead of a code, so the
// code step describes both; an instance without it refuses the email by name (`form_identifier_exists`), which is read as
// sent, and no code is then right. Both presses are padded to the sign-in's floors, so a fast answer says nothing either.
//
// Google (`sso()`) comes back to `/sso-callback?from=sign-up`: a new account lands on `landing`, one short of a name or a
// password comes back here (`?google=missing`, the third step), a Google account already on The 99 is signed in, and
// anything else is `?google=failed`.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useClerk, useSignUp } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { passwordLength } from "../../lib/auth/password";
import { HOME, withReturn } from "../../lib/auth/return-to";
import { flyerJoinCopy, joinCopy, signInCopy, signUpCopy, type Parts } from "../../lib/copy/join";
import { legalCopy } from "../../lib/copy/legal/shared";
import { openSignUpCopy as copy } from "../../lib/copy/open-sign-up";
import { CODE_LENGTH, CODE_RESEND_MS, isEmailShape, parseCode } from "../../lib/invites/rules";
import { CodeBoxes, LINKS, QUIET, QUIET_LINK, link, mmss, press, useTicking } from "../join/join-parts";
import { FORM, NewcomerColumn } from "../join/newcomer-column";
import { PendingReporter } from "../shell/pending-reporter";
import { CODE_ERR, Field, GOOGLE, GoogleMark, HINT, LINE_ID, MIN_PASSWORD, OR, SIGN_ERR, SSO_CALLBACK_SIGN_UP, SignLine, codeOf, codesOf, failedGuide, holdsEmail, isPasswordRefusal, liftOnPhone, passwordLine, pausedLine, toLanding, useLeaveDeadline } from "../sign-in/auth-parts";
import { FLOOR_MS, RESET_FLOOR_MS } from "../sign-in/sign-in-flow";
import { beyondPage, challengeUnshown } from "./sign-up-flow";
import { STRENGTH_ID, StrengthPanel } from "../sign-in/strength-panel";
import { usePasswordStrength } from "../sign-in/use-password-strength";
import { FriendCard, type CardFace } from "../social/friend-card";
import { held, waiting } from "../ui/pending-mark";
import { useWindowTop } from "../ui/scroll-reset";
import { SteadyLabel } from "../ui/steady-label";
import { useCacheRestore } from "../ui/use-cache-restore";

/** The card is the 99's own face, as an invitation's is, with no word of an invitation. */
const FACE: CardFace = {
  name: signUpCopy.cardName,
  commander: null,
  type: copy.cardType,
  rules: signUpCopy.cardRules,
  crown: { credit: signUpCopy.cardCredit, mark: flyerJoinCopy.cardMark },
};
const LEGAL = "m-0 mt-[14px] max-w-[320px] text-center text-[12.5px] leading-[1.55] text-[color:var(--fg-muted)] [text-wrap:pretty]";
const LEGAL_LINK = "text-[color:var(--fg-muted)] underline decoration-[color:var(--fg-faint)] underline-offset-2 hover:text-[color:var(--fg)]";

/** Where an admin walks the steps before the switch goes on (`src/app/preview/sign-up`). */
const PREVIEW = "/preview/sign-up";
export type SignUpStep = "email" | "code" | "name";

// Read only from presses, as the sign-in's is.
const clock = () => Date.now();
/** How long the way back from Google waits for Clerk to load before it gives the page back, with the failed line. */
export const RETURN_LOAD_MS = 20_000;
/** Waits out what is left of the floor since the press. */
const padded = (since: number, floor = FLOOR_MS) => new Promise<void>((done) => setTimeout(done, Math.max(0, floor - (Date.now() - since))));

export function OpenSignUpFlow({ landing = HOME, google: back = null, preview }: {
  /** Where a new member lands: a same-site path the server page already checked. */
  landing?: string;
  /**
   * The way back from Google: `missing` asks for what it did not send, `failed` draws the failed line under its press, and
   * `returning` is this page with that press busy, as `/sso-callback` draws it while it works.
   */
  google?: "missing" | "failed" | "returning" | null;
  /** The admin preview (`/preview/sign-up`): opens at this step, Clerk is never asked. The presses move between the steps, a new code starts its countdown, and Google does nothing. */
  preview?: SignUpStep;
}) {
  const clerk = useClerk();
  const { signUp } = useSignUp();
  const router = useRouter();
  const [screen, setScreen] = useState<SignUpStep>(preview ?? "email");
  const [email, setEmail] = useState(preview && preview !== "email" ? joinCopy.emailPlaceholder : "");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  // What the third step asks for: only what Clerk still lacks.
  const [asks, setAsks] = useState({ name: true, password: true });
  const [line, setLine] = useState<string | null>(null);
  const [googleLine, setGoogleLine] = useState<string | null>(back === "failed" ? joinCopy.failed : null);
  const [busy, setBusy] = useState(false);
  // Google's press stays busy from the first paint back from it, until the sign-up it left has been read.
  const [returning, setReturning] = useState(back === "missing" || back === "returning");
  // Google, not a code, confirmed this email.
  const [byGoogle, setByGoogle] = useState(false);
  // Clerk refused the email by name: nothing was sent, and an earlier email's sign-up may still be the one Clerk holds.
  const unsent = useRef(false);
  const [resending, setResending] = useState(false);
  const [google, setGoogle] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const codeRef = useRef<HTMLInputElement>(null);
  const address = email.trim();
  const locked = busy || leaving || google || returning;
  // The press itself is waiting; the resend link's send is not it.
  const working = (busy && !resending) || leaving;
  const cooling = waitUntil > now;
  useTicking(cooling, () => setNow(Date.now()));
  useWindowTop(screen);

  // A new step hands focus to its code field, or to its heading (as the sign-in does).
  const firstScreen = useRef(true);
  useEffect(() => {
    if (firstScreen.current) {
      firstScreen.current = false;
      return;
    }
    if (screen === "code") codeRef.current?.focus({ preventScroll: true });
    else document.getElementById("friend-landing-title")?.focus({ preventScroll: true });
  }, [screen]);
  const leave = useLeaveDeadline();
  useCacheRestore(() => {
    leave.disarm();
    setGoogle(false);
  });

  const to = (next: SignUpStep) => {
    // The preview's steps are addresses, so its banner's links and a reload agree with what is drawn.
    if (preview) {
      setBusy(true);
      router.push(`${PREVIEW}?step=${next}`);
      return;
    }
    setLine(null);
    setScreen(next);
  };

  async function run(act: () => Promise<void>) {
    if (locked) return;
    setBusy(true);
    setLine(null);
    try {
      await act();
    } catch (e) {
      if (!codeOf(e)) captureClientError("open-sign-up.run", e);
      setLine(joinCopy.failed);
    } finally {
      setBusy(false);
      setResending(false);
    }
  }

  /** The account is made: Clerk activates its session, then the page goes to `landing`. */
  async function finish() {
    setLeaving(true);
    let failed = true;
    try {
      failed = !!(await signUp.finalize({ navigate: toLanding((url) => router.push(url), landing) })).error;
    } catch (e) {
      if (!codeOf(e)) captureClientError("open-sign-up.finalize", e);
    }
    if (failed) {
      setLeaving(false);
      setLine(joinCopy.failed);
    }
  }

  /** What follows an email Clerk (or Google) confirmed: Home when nothing is missing, else the third step for what is. */
  async function next() {
    if (signUp.status === "complete") return finish();
    const missing: readonly string[] = signUp.missingFields;
    // Clerk's challenge could not be shown: the press tries again.
    if (challengeUnshown(missing) && !beyondPage(missing)) return setLine(joinCopy.failed);
    const wants = { name: missing.includes("first_name"), password: missing.includes("password") };
    // An emailed sign-up asks for the name even where Clerk leaves it optional, as an invitation's does: friends see it.
    if (wants.password && !signUp.firstName) wants.name = true;
    // Something this page does not draw, or a sign-up Clerk no longer holds: it cannot be finished here.
    if (signUp.status !== "missing_requirements" || beyondPage(missing) || (!wants.name && !wants.password)) {
      captureClientError("open-sign-up.unfinished", new Error("unfinished"));
      setLine(joinCopy.failed);
      return;
    }
    setAsks(wants);
    to("name");
  }

  // Back from Google with something missing: the sign-up is read once Clerk has loaded it (a stub until it has). One Google
  // did not verify is not this page's to finish, so the reader starts at the first step.
  const landed = useRef(false);
  useEffect(() => {
    if (back !== "missing" || !clerk.loaded || landed.current) return;
    landed.current = true;
    void (async () => {
      try {
        if (signUp.verifications?.externalAccount?.status === "verified") {
          setEmail(signUp.emailAddress ?? "");
          setByGoogle(true);
          await next();
        }
      } finally {
        setReturning(false);
      }
    })();
    // Once, when Clerk has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [back, clerk.loaded]);

  // Clerk's script has no deadline of its own, so a page it never reaches is given back rather than left busy.
  useEffect(() => {
    if (back !== "missing" || clerk.loaded) return;
    const timer = setTimeout(() => {
      landed.current = true;
      setReturning(false);
      setGoogleLine(joinCopy.failed);
    }, RETURN_LOAD_MS);
    return () => clearTimeout(timer);
  }, [back, clerk.loaded]);

  /** Starts a sign-up for the email and sends its code. Null when it reads as sent, else the line to show. */
  async function send(): Promise<string | null> {
    let error: unknown = null;
    unsent.current = false;
    try {
      error = (await signUp.create({ emailAddress: address })).error ?? (await signUp.verifications.sendEmailCode()).error;
    } catch (thrown) {
      if (!codeOf(thrown)) captureClientError("open-sign-up.send-threw", thrown);
      error = thrown ?? new Error("send");
    }
    if (!error) return null;
    const codes = codesOf(error);
    // An email with an account, on an instance that says so: this page never does.
    if (codes.includes("form_identifier_exists")) {
      unsent.current = true;
      return null;
    }
    if (codes.includes("form_param_format_invalid")) return joinCopy.notAnEmail;
    const paused = pausedLine(error);
    if (paused) return paused;
    // Reported: Clerk still in restricted mode answers here, and so does anything else that turns every newcomer away.
    captureClientError("open-sign-up.send", error);
    return joinCopy.failed;
  }

  /** Another code for the sign-up already started: never a new one, whose bot check only the first step can draw. */
  async function sendAgain(): Promise<string | null> {
    if (unsent.current) return null;
    const { error } = await signUp.verifications.sendEmailCode();
    if (!error) return null;
    captureClientError("open-sign-up.resend", error);
    return pausedLine(error) ?? joinCopy.failed;
  }

  function sendCode(ask: () => Promise<string | null>) {
    void run(async () => {
      const since = clock();
      const refused = await ask();
      // Two calls for a new email, one for a known one: the sign-in's two-call floor.
      await padded(since, RESET_FLOOR_MS);
      if (refused) return setLine(refused);
      setCode("");
      const at = clock();
      setWaitUntil(at + CODE_RESEND_MS);
      setNow(at);
      to("code");
    });
  }

  function withEmail(e: FormEvent) {
    e.preventDefault();
    if (locked) return;
    setGoogleLine(null);
    if (!isEmailShape(email)) {
      setLine(joinCopy.notAnEmail);
      return;
    }
    setByGoogle(false);
    if (preview) return to("code");
    sendCode(send);
  }

  function resend() {
    if (locked) return;
    if (preview) {
      const at = Date.now();
      setNow(at);
      setWaitUntil(at + CODE_RESEND_MS);
      return;
    }
    setResending(true);
    sendCode(sendAgain);
  }

  function confirm(e: FormEvent) {
    e.preventDefault();
    if (locked) return;
    const parsed = parseCode(code);
    if (!parsed) {
      setLine(joinCopy.codeWrong);
      return;
    }
    if (preview) return to("name");
    void run(async () => {
      const since = clock();
      let error: unknown = null;
      // Confirmed by an earlier press whose answer was lost, or whose next step failed: the code is spent, so go on.
      if (!unsent.current && signUp.verifications.emailAddress?.status === "verified") return next();
      if (unsent.current) {
        await padded(since);
        return setLine(joinCopy.codeWrong);
      }
      try {
        error = (await signUp.verifications.verifyEmailCode({ code: parsed })).error;
      } catch (thrown) {
        if (!codeOf(thrown)) captureClientError("open-sign-up.verify", thrown);
        error = thrown ?? new Error("verify");
      }
      await padded(since);
      if (!error) return next();
      const codes = codesOf(error);
      if (codes.includes("verification_already_verified")) return next();
      // `verification_failed`: too many wrong tries, so this code is finished too.
      setLine(pausedLine(error) ?? (codes.includes("verification_expired") || codes.includes("verification_failed") ? joinCopy.codeExpired : codes.length > 0 ? joinCopy.codeWrong : joinCopy.failed));
    });
  }

  function make(e: FormEvent) {
    e.preventDefault();
    if (locked) return;
    if (asks.password && passwordLength(password) < MIN_PASSWORD) {
      setLine(signInCopy.tooShort);
      return;
    }
    if (asks.password && holdsEmail(password, address)) {
      setLine(signInCopy.hasEmail);
      return;
    }
    if (preview) return to("email");
    void run(async () => {
      const complete = () => signUp.status === "complete";
      // An earlier press made the account but could not open it: only that is tried again.
      if (complete()) return finish();
      // FAPI's update takes a password, but the Future `update` type names none (`password()` would start a new sign-up and
      // drop the confirmed email): the param is widened, not cast.
      const params: Parameters<typeof signUp.update>[0] & { password?: string } = {
        ...(asks.name ? { firstName: name.trim() } : {}),
        ...(asks.password ? { password } : {}),
      };
      const { error } = await signUp.update(params);
      const line = passwordLine(error) ?? pausedLine(error);
      if (line) return setLine(line);
      // No answer from Clerk (a dropped connection): the same press can be tried again.
      if (error && codesOf(error).length === 0) return setLine(joinCopy.failed);
      if (complete()) return finish();
      // A sign-up Clerk no longer holds, or one still short of something: no press here can finish it, so start again.
      captureClientError("open-sign-up.incomplete", error ?? new Error("incomplete"));
      setCode("");
      to("email");
      setLine(joinCopy.failed);
    });
  }

  // A sign-up already on this browser (an email typed first, or an earlier round with Google) would be carried into Google,
  // email and all. `reset()` clears it, and the fresh one is only on the next render's `signUp`, so Google starts from there
  // (the sign-in's `googleAfterReset`, for the same reason).
  const [googleAfterReset, setGoogleAfterReset] = useState(false);
  const comeBack = () => {
    leave.disarm();
    setGoogleAfterReset(false);
    setGoogle(false);
    setGoogleLine(joinCopy.failed);
  };

  async function startGoogle() {
    let failed = false;
    try {
      failed = !!(await signUp.sso({ strategy: "oauth_google", redirectUrl: landing, redirectCallbackUrl: withReturn(SSO_CALLBACK_SIGN_UP, landing) })).error;
    } catch (e) {
      if (!codeOf(e)) captureClientError("open-sign-up.google-start", e);
      failed = true;
    }
    // A success is leaving for Google; one that never leaves is the deadline's.
    if (failed) comeBack();
  }

  async function withGoogle() {
    if (locked || preview) return;
    setGoogle(true);
    setGoogleLine(null);
    setLine(null);
    leave.arm(comeBack);
    if (!signUp.id) return startGoogle();
    try {
      if ((await signUp.reset()).error) return comeBack();
      setGoogleAfterReset(true);
    } catch (e) {
      if (!codeOf(e)) captureClientError("open-sign-up.google-reset", e);
      comeBack();
    }
  }

  useEffect(() => {
    if (!googleAfterReset || signUp.id) return;
    // The render after a reset: this `signUp` is the fresh one.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGoogleAfterReset(false);
    void startGoogle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleAfterReset, signUp]);

  const naming = screen === "name";
  const passwordRefused = isPasswordRefusal(line);
  const strength = usePasswordStrength(naming ? password : "", [name, address], naming && !!line);

  let title: string;
  let body: string | Parts | undefined;
  let actions: React.ReactNode;
  if (screen === "email") {
    title = copy.title;
    body = copy.body;
    actions = (
      <>
        <button type="button" {...(google || returning ? waiting(true) : held(locked))} className={GOOGLE} onClick={() => void withGoogle()}>
          <GoogleMark />
          {signInCopy.google}
        </button>
        {googleLine && <p role="alert" className={SIGN_ERR}>{googleLine}</p>}
        <div className={OR}>{signInCopy.or}</div>
        <form onSubmit={withEmail} noValidate className={FORM.replace("mt-[22px]", "mt-[14px]")}>
          <Field
            label={joinCopy.emailLabel} value={email} line={!!line} locked={locked} danger={line === joinCopy.notAnEmail}
            type="email" inputMode="email" autoComplete="email" placeholder={joinCopy.emailPlaceholder}
            onChange={(e) => { setEmail(e.target.value); setLine(null); }}
          />
          {line && <SignLine line={line} />}
          {/* Clerk draws its bot check here when it wants one; without the element it falls back to an invisible one that
              turns a doubtful visitor away with no way to answer. */}
          <div id="clerk-captcha" data-cl-theme="dark" data-cl-size="flexible" className="empty:hidden mt-[14px]" />
          <button type="submit" {...(working ? waiting(true) : held(locked))} className={press(working ? "busy" : "ready")}>
            <SteadyLabel hold={[signInCopy.sendingCode, signInCopy.continue]}>{working ? signInCopy.sendingCode : signInCopy.continue}</SteadyLabel>
          </button>
        </form>
      </>
    );
  } else if (screen === "code") {
    const digits = code.replace(/\D/g, "").slice(0, CODE_LENGTH);
    title = copy.codeTitle;
    body = copy.codeBody(address);
    actions = (
      <form onSubmit={confirm} noValidate className={FORM}>
        <CodeBoxes
          digits={digits} label={joinCopy.codeAria} wrong={line === joinCopy.codeWrong} busy={locked} describedBy={line ? LINE_ID : undefined} inputRef={codeRef}
          onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH)); setLine(null); }}
        />
        {line && <SignLine line={line} className={CODE_ERR} />}
        <button type="submit" disabled={!locked && digits.length < CODE_LENGTH} {...(working ? waiting(true) : held(locked))} className={press(working ? "busy" : "ready")}>
          <SteadyLabel hold={[joinCopy.confirming, joinCopy.confirm]}>{working ? joinCopy.confirming : joinCopy.confirm}</SteadyLabel>
        </button>
        <div className={LINKS}>
          <button type="button" className={link(cooling)} disabled={cooling} {...(resending ? waiting(true) : held(locked))} onClick={resend}>
            <SteadyLabel hold={[signInCopy.sendingCode, joinCopy.resend, joinCopy.resendIn(mmss(CODE_RESEND_MS))]}>
              {resending ? signInCopy.sendingCode : cooling ? joinCopy.resendIn(mmss(waitUntil - now)) : joinCopy.resend}
            </SteadyLabel>
          </button>
          <button type="button" className={link(false)} {...held(locked)} onClick={() => { if (!locked) to("email"); }}>{joinCopy.otherEmail}</button>
        </div>
      </form>
    );
  } else {
    const ready = (!asks.name || name.trim().length > 0) && (!asks.password || password.length > 0);
    title = copy.nameTitle;
    body = address ? (byGoogle ? signUpCopy.googleBody(address) : copy.nameBody(address)) : undefined;
    actions = (
      <form onSubmit={make} noValidate className={FORM}>
        {asks.name && (
          <>
            <Field
              label={signUpCopy.nameLabel} value={name} line={false} locked={locked} type="text" autoComplete="given-name"
              onChange={(e) => { setName(e.target.value); setLine(null); }}
            />
            <p className={HINT}>{signUpCopy.nameHint}</p>
          </>
        )}
        {asks.password && (
          <>
            <Field
              label={signInCopy.passwordLabel} value={password} line={passwordRefused} locked={locked} danger={passwordRefused} top={asks.name ? "mt-[14px]" : ""}
              type="password" autoComplete="new-password" describedBy={STRENGTH_ID} onFocus={(e) => { strength.prime(); liftOnPhone(e); }}
              onChange={(e) => { setPassword(e.target.value); setLine(null); }}
            />
            <StrengthPanel reading={strength.reading} line={passwordRefused ? line : null} live={strength.live} checking={strength.checking} failed={passwordRefused ? failedGuide(line) : null} />
          </>
        )}
        <button type="submit" disabled={!locked && !ready} {...(working ? waiting(true) : {})} className={press(working ? "busy" : "ready")}>
          <SteadyLabel hold={[signUpCopy.making, signUpCopy.make]}>{working ? signUpCopy.making : signUpCopy.make}</SteadyLabel>
        </button>
        {line && !passwordRefused && <SignLine line={line} />}
      </form>
    );
  }

  const [agree, between, end] = copy.legal;
  return (
    <>
      <FriendCard face={FACE} up compact word={copy.cardType} />
      <NewcomerColumn variant="join" title={title} body={body} actions={actions} balance />
      {screen !== "name" && (
        <p className={QUIET.replace("mt-[22px]", "mt-[18px]")}>
          {copy.haveOne} <Link href={withReturn("/sign-in", landing)} className={QUIET_LINK}>{copy.signIn}<PendingReporter href="/sign-in" /></Link>
        </p>
      )}
      {screen !== "code" && (
        <p className={LEGAL}>
          {agree}<Link href="/terms" className={LEGAL_LINK}>{legalCopy.termsTitle}<PendingReporter href="/terms" /></Link>
          {between}<Link href="/privacy" className={LEGAL_LINK}>{legalCopy.privacyTitle}<PendingReporter href="/privacy" /></Link>{end}
        </p>
      )}
    </>
  );
}
