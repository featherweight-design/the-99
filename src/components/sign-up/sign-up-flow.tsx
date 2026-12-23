"use client";
// The in-app sign-up by invitation (Small items 11, item 4: addendum A2 Ruling 1 and Ruling 3; boards Q1 to Q8, R2, R3 and
// R5), on Clerk's signal sign-up (`useSignUp` from @clerk/nextjs, the Future API). The invitation's ticket proves the mailbox,
// so the landing starts the sign-up with it at once and Q1 names the email it is for; there is no code step. Every refusal
// of the ticket (used, revoked, expired, unknown, or an invited email that already has an account, `invitation_account_exists`)
// is R3: one page, one copy, one address, so it says nothing about the email. Any other refusal, Clerk's bot check among them,
// is not the invitation's: it is the failed line, which tries again. An existing holder is never signed in from here with the
// ticket (ruling C): R3's Sign in is the way on.
//
// Make my account sends the ticket again with the name and the password in one `create`: `password()` would start a sign-up
// of its own without the ticket. Google (R2) first starts the sign-up with the ticket again, so a ticket that stopped working
// since the landing is refused before Google opens, then continues that same sign-up into Google with the Future `sso()`. Back from Google with
// something missing, `/sso-callback` sends the reader to `?google=missing` (Q6), which asks only for what Clerk still lacks
// and sends it with `update` (FAPI takes a password there, though the Future type does not declare one).
// Drawn by `/sign-up` for an address with a ticket or `?google=missing` (kept out of search there): an invitation is made
// with `/sign-up` as its `redirectUrl` when the deployment's origin is known, so Clerk's accept link hands the reader here
// with `__clerk_ticket`. Otherwise, or once Clerk refuses that `redirect_url`, it is made with none and its link lands on
// Clerk's hosted sign-up.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useClerk, useSignUp } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { OpenDoor } from "./open-door";
import { flyerJoinCopy, inviteOnlyCopy, joinCopy, signInCopy, signUpCopy as copy } from "../../lib/copy/join";
import { FriendCard, type CardFace } from "../social/friend-card";
import { PendingReporter } from "../shell/pending-reporter";
import { LegalLinks } from "../legal/legal-links";
import { FORM, NewcomerColumn } from "../join/newcomer-column";
import { field, press, quietPress } from "../join/join-parts";
import { Field, GOOGLE, GoogleMark, HINT, MIN_PASSWORD, OR, SIGN_ERR, SSO_CALLBACK_INVITE, SignLine, codesOf, failedGuide, holdsEmail, isPasswordRefusal, liftOnPhone, passwordLine, toLanding, useLeaveDeadline } from "../sign-in/auth-parts";
import { STRENGTH_ID, StrengthPanel } from "../sign-in/strength-panel";
import { usePasswordStrength } from "../sign-in/use-password-strength";
import { passwordLength } from "../../lib/auth/password";
import { SteadyLabel } from "../ui/steady-label";
import { useCacheRestore } from "../ui/use-cache-restore";
import { held, waiting } from "../ui/pending-mark";

/** Q1's card: the 99's own face, as a flyer's is, typed Invitation. */
const FACE: CardFace = {
  name: copy.cardName,
  commander: null,
  type: joinCopy.cardType,
  rules: copy.cardRules,
  crown: { credit: copy.cardCredit, mark: flyerJoinCopy.cardMark },
};

// R3's Sign in is the outline press (`.jbtn.q`): 14px under the body, as every `.jbtn`.
const PRESS_SIGN_IN = quietPress("mt-[14px]");
// Q5 draws both fields locked (`.jfld` without `.on`): the resting edge and the locked ink, whatever they hold.
const FIELD_LOCKED = field(false, "held");

/**
 * The refusals that are the invitation's or the account's, not the password's nor the bot check's: R3, at the landing, at
 * Google's press and at Make my account. Any `ticket_` or `invitation_` code (an account behind the invited email, an
 * invitation already accepted), an email that already has an account, and anything Clerk says of the ticket param.
 */
const isTicketRefusal = (error: unknown) =>
  codesOf(error).some((c) => c === "form_identifier_exists" || c.startsWith("ticket_") || c.startsWith("invitation_")) ||
  (isClerkAPIResponseError(error) && error.status !== 429 && error.errors.some((e) => e.meta?.paramName === "ticket"));

/** A sign-up held for something this page does not draw (anything past a name and a password, `legal_accepted` among them). */
export const beyondPage = (missing: readonly string[]) => missing.some((f) => f !== "first_name" && f !== "password" && f !== "protect_check");

/**
 * Clerk's challenge for suspicious sign-ups could not be shown (`protect_check` still missing after a call returned with no
 * error). The reader did nothing wrong and the page can try again, so it is the failed line, never R3. A challenge that
 * expires, is blocked or cannot load (`protect_check_script_load_failed`) comes back as an error and is the same line.
 */
export const challengeUnshown = (missing: readonly string[]) => missing.includes("protect_check");

/** `ok`: the sign-up holds the ticket. `refused`: Clerk refused the ticket (R3). `failed`: anything else (a throw, a 429, the bot check). */
type Start = "ok" | "refused" | "failed";
type Screen = "checking" | "make" | "refused";
/** One moment of the sign-up, for the admin's preview screens (`/preview/screens`): the page opens on it and asks Clerk nothing. */
export type SignUpPreview = { screen: Screen; email: string; line?: string };

export function SignUpFlow({ ticket, googleMissing = false, open = false, preview }: {
  /** The invitation's ticket, from its link. Null only on the way back from Google. */
  ticket: string | null;
  /** Back from Google with something missing (Q6, `/sso-callback`): the sign-up is Google's, and holds no ticket to send. */
  googleMissing?: boolean;
  /** Anyone can make an account (`openSignUpEnabled`): a refused invitation leads to that instead of back to a friend. */
  open?: boolean;
  preview?: SignUpPreview;
}) {
  const clerk = useClerk();
  const { signUp, fetchStatus } = useSignUp();
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>(preview?.screen ?? "checking");
  const [email, setEmail] = useState(preview?.email ?? "");
  // What Q1 asks for; Q6 asks only for what Clerk still lacks.
  const [asks, setAsks] = useState({ name: true, password: true });
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [line, setLine] = useState<string | null>(preview?.line ?? null);
  const [googleLine, setGoogleLine] = useState<string | null>(null);
  // Busy from the first paint: the landing checks the ticket as soon as Clerk has loaded.
  const [busy, setBusy] = useState(!preview);
  const [google, setGoogle] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // `fetching` also while Clerk's challenge dialog is open, which the reader cannot close: the presses stay locked under it.
  const locked = busy || leaving || google || fetchStatus === "fetching";

  // A screen change hands focus to the new screen's heading (as /join does).
  const firstScreen = useRef(true);
  useEffect(() => {
    if (firstScreen.current) {
      firstScreen.current = false;
      return;
    }
    document.getElementById("friend-landing-title")?.focus();
  }, [screen]);
  const leave = useLeaveDeadline();
  useCacheRestore(() => {
    leave.disarm();
    setGoogle(false);
  });

  /** The account is made: Clerk activates its session, then the page goes Home. */
  async function finish() {
    setLeaving(true);
    let failed = true;
    try {
      failed = !!(await signUp.finalize({ navigate: toLanding((url) => router.push(url)) })).error;
    } catch (e) {
      if (codesOf(e).length === 0) captureClientError("sign-up.finalize", e);
      failed = true;
    }
    if (failed) {
      setLeaving(false);
      setLine(joinCopy.failed);
    }
  }

  async function start(): Promise<Start> {
    if (!ticket) return "refused";
    try {
      const { error } = await signUp.ticket({ ticket });
      if (!error) return "ok";
      return isTicketRefusal(error) ? "refused" : "failed";
    } catch (e) {
      if (codesOf(e).length === 0) captureClientError("sign-up.ticket", e);
      return "failed";
    }
  }

  /** What follows a sign-up Clerk holds: Home when it needs nothing more, Q1 (or Q6) for what it does, else R3. */
  async function next(missing: boolean) {
    if (signUp.status === "complete") return finish();
    if (signUp.status !== "missing_requirements") return setScreen("refused");
    // Anything this page does not draw cannot be finished here, so it is R3 rather than a failed line that loops. That
    // includes `legal_accepted`: the page never consents for the reader.
    if (beyondPage(signUp.missingFields)) return setScreen("refused");
    // After the line above: a reader held for something this page cannot draw is R3 whatever else is missing, so the retry
    // never loops on a sign-up that cannot be finished.
    if (challengeUnshown(signUp.missingFields)) return setLine(joinCopy.failed);
    const wants = { name: !missing || signUp.missingFields.includes("first_name"), password: !missing || signUp.missingFields.includes("password") };
    // Q6 with nothing this page draws (Clerk asks for something else): it cannot be finished here.
    if (!wants.name && !wants.password) return setScreen("refused");
    setEmail(signUp.emailAddress ?? "");
    setAsks(wants);
    setScreen("make");
  }

  async function land() {
    setBusy(true);
    setLine(null);
    try {
      if (googleMissing) {
        // Only a sign-up Google verified is Q6's, the test `/sso-callback` makes: anything else on this address is R3.
        if (signUp.verifications?.externalAccount?.status !== "verified") return setScreen("refused");
        return await next(true);
      }
      const started = await start();
      if (started === "refused") setScreen("refused");
      else if (started === "failed") setLine(joinCopy.failed);
      else await next(false);
    } finally {
      setBusy(false);
    }
  }

  // The landing, once Clerk has loaded the sign-up (a stub until it has).
  const landed = useRef(false);
  useEffect(() => {
    if (preview || !clerk.loaded || landed.current) return;
    landed.current = true;
    void land();
    // Once, when Clerk has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clerk.loaded]);

  // Q5.
  function make(e?: FormEvent) {
    e?.preventDefault();
    if (locked) return;
    // Q2, before Clerk is asked.
    if (asks.password && passwordLength(password) < MIN_PASSWORD) {
      setLine(signInCopy.tooShort);
      return;
    }
    // Q3's has-your-email, before Clerk is asked: Clerk takes such a password.
    if (asks.password && holdsEmail(password, email)) {
      setLine(signInCopy.hasEmail);
      return;
    }
    const firstName = name.trim();
    void (async () => {
      setBusy(true);
      setLine(null);
      try {
        // Clerk's sign-up changes under the awaits below, so its status is read fresh each time, never narrowed.
        const complete = () => signUp.status === "complete";
        // A sign-up an earlier press finished but whose finalize failed: the ticket is spent and the sign-up takes no
        // update, so the press retries only the finalize.
        if (complete()) return await finish();
        let error: unknown;
        if (googleMissing) {
          // FAPI's update takes a password, but the Future `update` type names none (`password()` would start a new sign-up
          // and drop Google's): the param is widened, not cast.
          const params: Parameters<typeof signUp.update>[0] & { password?: string } = {
            ...(asks.name ? { firstName } : {}),
            ...(asks.password ? { password } : {}),
          };
          ({ error } = await signUp.update(params));
        } else {
          ({ error } = await signUp.create({ strategy: "ticket", ticket: ticket ?? "", firstName, password }));
        }
        if (!error) {
          if (complete()) await finish();
          // As the landing reads the same sign-up: one Clerk no longer holds, or held for something this page does not
          // draw, is R3, so the press never loops on a line it cannot clear. Still short of only a name or a password it
          // was just sent, it is the failed line, and the press tries again.
          else if (signUp.status !== "missing_requirements" || beyondPage(signUp.missingFields)) setScreen("refused");
          else if (challengeUnshown(signUp.missingFields)) setLine(joinCopy.failed);
          else setLine(joinCopy.failed);
          return;
        }
        const refusal = passwordLine(error);
        if (refusal) setLine(refusal);
        else if (isTicketRefusal(error)) setScreen("refused");
        else setLine(joinCopy.failed);
      } catch (e) {
        if (codesOf(e).length === 0) captureClientError("sign-up.submit", e);
        setLine(joinCopy.failed);
      } finally {
        setBusy(false);
      }
    })();
  }

  // R2: the ticket first, so a bad one is refused before Google opens.
  async function withGoogle() {
    if (locked) return;
    setGoogle(true);
    setGoogleLine(null);
    setLine(null);
    // A press that has not left by the deadline comes back, from the press: a ticket check or a start that never settles is
    // covered too.
    const comeBack = () => {
      leave.disarm();
      setGoogle(false);
      setGoogleLine(joinCopy.failed);
    };
    leave.arm(comeBack);
    const started = await start();
    if (started === "refused") {
      leave.disarm();
      setGoogle(false);
      setScreen("refused");
      return;
    }
    let failed = started === "failed";
    if (!failed) {
      // `start()` left the ticket's own sign-up on the client, so the Future `sso()` PATCHes that sign-up into oauth_google
      // rather than POSTing a new one: the ticket-verified email and restricted mode's leave are kept, and `sso()` meets a
      // challenge Clerk sets on suspicious sign-ups before it leaves for Google.
      try {
        failed = !!(await signUp.sso({ strategy: "oauth_google", redirectCallbackUrl: SSO_CALLBACK_INVITE, redirectUrl: "/" })).error;
      } catch (e) {
        if (codesOf(e).length === 0) captureClientError("sign-up.google", e);
        failed = true;
      }
    }
    // A success is leaving for Google; only a refusal before it comes back here. One that never leaves is the deadline's.
    if (failed) comeBack();
  }

  const passwordRefused = isPasswordRefusal(line);
  // The estimator reads the player's own words (READINESS clarification 4): the typed first name and the invited email.
  // Quiet while any line's alert shows: a refusal in the panel's slot, or J3's failed line under the press.
  const strength = usePasswordStrength(password, [name, email], !!line);
  const errLine = line && <SignLine line={line} />;

  if (screen === "refused" && open) return <OpenDoor title={openSignUpCopy.deadTitle} body={openSignUpCopy.deadBody} />;
  if (screen === "refused") {
    return (
      <>
        <FriendCard face={null} up={false} compact word={inviteOnlyCopy.backWord} />
        <NewcomerColumn
          variant="join"
          title={copy.refusedTitle}
          body={copy.refusedBody}
          actions={
            <div className={FORM}>
              <Link href="/sign-in" className={PRESS_SIGN_IN}>{joinCopy.signIn}<PendingReporter href="/sign-in" /></Link>
            </div>
          }
        />
      </>
    );
  }

  let body: React.ComponentProps<typeof NewcomerColumn>["body"];
  let actions: React.ReactNode;
  let legal = false;
  if (screen === "checking") {
    // The landing: the ticket is with Clerk. A failure with no answer keeps the page here, with a press that tries again.
    actions = (
      <div className={FORM}>
        {errLine}
        <button type="button" disabled={locked} className={press(locked ? "busy" : "ready")} onClick={() => void land()}>
          <SteadyLabel hold={[copy.checking, joinCopy.retry]}>{locked ? copy.checking : joinCopy.retry}</SteadyLabel>
        </button>
      </div>
    );
  } else {
    body = email ? (googleMissing ? copy.googleBody(email) : copy.body(email)) : undefined;
    const ready = (!asks.name || name.trim().length > 0) && (!asks.password || password.length > 0);
    // Q5: Make my account pressed. Both fields locked, the password's hint and Google gone until it answers. R2 (Google
    // pressed) keeps the fields as typed (`.jfld.on`).
    const making = busy || leaving;
    const look = (typed: boolean, danger = false) => (making ? FIELD_LOCKED : field(typed, false, danger));
    // The strength panel hides with Q5 (call 9), unless a refusal holds its slot; the field names it only while it shows.
    const showStrength = passwordRefused || !making;
    legal = true;
    actions = (
      <form onSubmit={make} noValidate className={FORM}>
        {asks.name && (
          <>
            <Field
              label={copy.nameLabel} line={false} locked={locked} look={look(name.length > 0)}
              type="text" autoComplete="given-name" value={name}
              onChange={(e) => { setName(e.target.value); setLine(null); }}
            />
            <p className={HINT}>{copy.nameHint}</p>
          </>
        )}
        {asks.password && (
          <>
            <Field
              label={signInCopy.passwordLabel} line={passwordRefused} locked={locked} look={look(password.length > 0, passwordRefused)} top={asks.name ? "mt-[14px]" : ""}
              type="password" autoComplete="new-password" value={password} describedBy={showStrength ? STRENGTH_ID : undefined} onFocus={(e) => { strength.prime(); liftOnPhone(e); }}
              onChange={(e) => { setPassword(e.target.value); setLine(null); }}
            />
            {/* Live strength (R1c): Q2 to Q4 take the slot under its meter; Q5 hides it with the hint it replaced (call 9). */}
            {showStrength && <StrengthPanel reading={strength.reading} line={passwordRefused ? line : null} live={strength.live} checking={strength.checking} failed={passwordRefused ? failedGuide(line) : null} />}
          </>
        )}
        {/* Waits (K1/K2): while it makes the account it keeps its look and width, swaps to its waiting word and draws the busy edge; held (rest look) while Google is out; native disabled only when the fields are not filled. */}
        <button type="submit" disabled={!making && !ready} {...(making ? waiting(true) : held(locked))} className={press(making ? "busy" : "ready")}>
          <SteadyLabel hold={[copy.making, copy.make]}>{making ? copy.making : copy.make}</SteadyLabel>
        </button>
        {/* J3: a failure under the press, which stays and retries. */}
        {!passwordRefused && errLine}
        {!googleMissing && !making && (
          <>
            <div className={OR}>{signInCopy.or}</div>
            <button type="button" {...(google ? waiting(true) : held(locked))} className={GOOGLE} onClick={() => void withGoogle()}>
              <GoogleMark />
              <SteadyLabel hold={[copy.checking, signInCopy.google]}>{google ? copy.checking : signInCopy.google}</SteadyLabel>
            </button>
            {googleLine && <p role="alert" className={SIGN_ERR}>{googleLine}</p>}
            {/* R2 draws no hint under the busy press. */}
            {email && !google && <p className={HINT}>{copy.googleHint(email)}</p>}
          </>
        )}
      </form>
    );
  }

  return (
    <>
      <FriendCard face={FACE} up compact word={joinCopy.cardType} />
      <NewcomerColumn variant="join" title={copy.title} body={body} actions={actions} />
      {/* `.s7legal`: under the column, 14px down, on Q1 to Q8 (the landing's check and R3 draw none). */}
      {legal && <LegalLinks className="mt-[14px] justify-center" />}
    </>
  );
}
