import { renderToString as rts } from "react-dom/server";
import { writeFileSync, mkdirSync } from "node:fs";
const T = process.env.TREE ?? "prop";
// esbuild alias resolves "@src" to the tree
import { flyerJoinCopy, joinCopy, signInCopy, signUpCopy } from "@src/lib/copy/join";
import { FriendCard, type CardFace } from "@src/components/social/friend-card";
import { LegalLinks } from "@src/components/legal/legal-links";
import { FLYER_MAIN, FORM, NewcomerColumn } from "@src/components/join/newcomer-column";
import { field, press, LINKS, link } from "@src/components/join/join-parts";
import { Field, GOOGLE, GoogleMark, HINT, OR, SignLine } from "@src/components/sign-in/auth-parts";
import { StrengthPanel } from "@src/components/sign-in/strength-panel";
import type { StrengthReading, Strength } from "@src/lib/auth/password";
const FACE: CardFace = { name: signUpCopy.cardName, commander: null, type: joinCopy.cardType, rules: signUpCopy.cardRules, crown: { credit: signUpCopy.cardCredit, mark: flyerJoinCopy.cardMark } };
const EMAIL = "colin@example.com";
type Q = { pw: string; strength: Strength; g?: string; line?: string | null; failed?: "length" | "numberOrSymbol" | "common" | null; checking?: boolean };
const RD = (s: Q): StrengthReading => ({ strength: s.strength, commonOk: !!s.g?.includes("c"), guides: { length: !!s.g?.includes("l"), numberOrSymbol: !!s.g?.includes("m"), common: !!s.g?.includes("c") } });
const W = (el: any) => rts(<main className={FLYER_MAIN}>{el}</main>);
const q1 = (s: Q) => W(<>
  <FriendCard face={FACE} up compact word={joinCopy.cardType} />
  <NewcomerColumn variant="join" title={signUpCopy.title} body={signUpCopy.body(EMAIL)} actions={
    <form noValidate className={FORM}>
      <Field label={signUpCopy.nameLabel} line={false} locked={false} look={field(true, false)} type="text" value="Colin" onChange={() => {}} />
      <p className={HINT}>{signUpCopy.nameHint}</p>
      <Field label={signInCopy.passwordLabel} line={!!s.line} locked={false} look={field(s.pw.length > 0, false, !!s.line)} top="mt-[14px]" type="password" autoComplete="new-password" value={s.pw} onChange={() => {}} data-pw="" />
      <StrengthPanel reading={RD(s)} line={s.line ?? null} live="" checking={s.checking} failed={s.failed ?? null} />
      <button type="submit" className={press("ready")}>{signUpCopy.make}</button>
      <div className={OR}>{signInCopy.or}</div>
      <button type="button" className={GOOGLE}><GoogleMark />{signInCopy.google}</button>
      <p className={HINT}>{signUpCopy.googleHint(EMAIL)}</p>
    </form>} />
  <LegalLinks className="mt-[14px] justify-center" />
</>);
const k5 = (s: Q) => W(<>
  <FriendCard face={null} up={false} compact word={signInCopy.cardWord} />
  <NewcomerColumn variant="join" title={signInCopy.newPasswordTitle} body={signInCopy.forEmail(EMAIL)} actions={
    <form noValidate className={FORM}>
      <Field label={signInCopy.newPasswordLabel} line={!!s.line} locked={false} danger={!!s.line} type="password" value={s.pw} onChange={() => {}} data-pw="" />
      <StrengthPanel reading={RD(s)} line={s.line ?? null} live="" checking={s.checking} failed={s.failed ?? null} />
      <button type="submit" className={press("ready")}>{signInCopy.save}</button>
    </form>} />
</>);
type K = { pw: string; line?: string | null; danger?: boolean };
const k2 = (s: K) => W(<>
  <FriendCard face={null} up={false} compact word={signInCopy.cardWord} />
  <NewcomerColumn variant="join" title={signInCopy.passwordTitle} body={signInCopy.forEmail(EMAIL)} actions={
    <form noValidate className={FORM}>
      <Field label={signInCopy.passwordLabel} line={!!s.line} locked={false} danger={!!s.danger} type="password" value={s.pw} onChange={() => {}} data-pw="" />
      {s.line && <SignLine line={s.line} />}
      <button type="submit" className={press("ready")}>{signInCopy.signIn}</button>
      <div className={LINKS}>
        <button type="button" className={link(false)}>{signInCopy.forgot}</button>
        <button type="button" className={link(false)}>{signInCopy.codeInstead}</button>
      </div>
    </form>} />
</>);
const S: Record<string, string> = {
  // Sign-up refusals (the slot under the meter)
  "q1-short": q1({ pw: "colin9!", strength: "short", g: "m", line: signInCopy.tooShort, failed: "length" }),
  "q1-common": q1({ pw: "Summer2024", strength: "short", g: "lm", line: signInCopy.tooWeak, failed: "common" }),
  "q1-breach": q1({ pw: "Trombone#47x", strength: "short", g: "lmc", line: signInCopy.breached }),
  "q1-email": q1({ pw: "colin@mtg99", strength: "short", g: "lm", line: signInCopy.hasEmail, failed: "common" }),
  "k5-breach": k5({ pw: "Trombone#47x", strength: "short", g: "lmc", line: signInCopy.breached }),
  // Row states
  "q1-empty": q1({ pw: "", strength: "short" }),
  "q1-checking": q1({ pw: "tidal rum", strength: "short", g: "l", checking: true }),
  "q1-open": q1({ pw: "colinmtg", strength: "weak", g: "l" }),
  "q1-pass": q1({ pw: "tidal-rummage", strength: "good", g: "lmc" }),
  // Sign-in
  "k2-wrong": k2({ pw: "ghalta4ever", line: signInCopy.wrong, danger: true }),
  "k2-paused": k2({ pw: "ghalta4ever", line: signInCopy.paused("14 minutes") }),
  "k2-paused-hour": k2({ pw: "ghalta4ever", line: signInCopy.paused("1 hour") }),
  "k2-paused-nowait": k2({ pw: "ghalta4ever", line: signInCopy.pausedNoWait }),
  "k2-failed": k2({ pw: "ghalta4ever", line: joinCopy.failed }),
};
mkdirSync("/home/user/work/out/hero", { recursive: true });
for (const [k, h] of Object.entries(S)) writeFileSync(`/home/user/work/out/hero/${T}-${k}.html`, h);
console.log("ok", Object.keys(S).length);
