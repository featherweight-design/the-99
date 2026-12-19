// Pending K1/K2 on the auth flows and the copy editor tray: each waiting press, BEFORE (main) and AFTER.
import * as React from "react";
import { app } from "./rig";

const R = require("react") as any;
const origUseState = R.useState;
const forceState: Record<string, any[]> = {};
const counters: Record<string, number> = {};
const SKIP = Symbol("skip");
function who(): string | null {
  const lines = (new Error().stack ?? "").split("\n").slice(2, 4).join("\n");
  for (const name of Object.keys(forceState)) if (new RegExp(`at ${name} `).test(lines)) return name;
  return null;
}
R.useState = (init: any) => {
  const n = who();
  const [v, set] = origUseState(init);
  if (n) {
    const k = n; const i = counters[k] ?? 0; counters[k] = i + 1;
    const q = forceState[n];
    if (i < q.length && q[i] !== SKIP) return [q[i], set];
  }
  return [v, set];
};
function forced(states: Record<string, any[]>, fn: () => React.ReactNode) {
  return () => {
    for (const k of Object.keys(counters)) delete counters[k];
    for (const k of Object.keys(forceState)) delete forceState[k];
    Object.assign(forceState, states);
    return fn();
  };
}
require("react-dom").createPortal = (node: any) => node;

const { JoinFlow } = require("../src/components/join/join-flow");
const { NEWCOMER_MAIN, FLYER_MAIN } = require("../src/components/join/newcomer-column");
const { SignInFlow } = require("../src/components/sign-in/sign-in-flow");
const { SignUpFlow } = require("../src/components/sign-up/sign-up-flow");
const { Tray } = require("../src/components/copy-editor/tray");
const { named } = require("../src/lib/person-name/mint");

const sender = { displayName: named("Ada"), commander: null };
const S = SKIP;

// 1. /join/[token], email step, Send code waiting (useState: step, email, listed, code, line, busy).
const join = forced({ JoinFlow: [S, "sam@example.com", S, S, null, true] }, () => (
  <main className={NEWCOMER_MAIN}><JoinFlow token="tok" start={{ kind: "email", sender }} /></main>
));
app("JN-desk", "desk", "/join/tok", join, { bare: true, vh: 900 });
app("JN-phone", "phone", "/join/tok", join, { bare: true, vh: 1000 });

// 2. /sign-in, password step, Email me a code instead waiting (screen, email, password, code, line, googleLine, cantUse, busy, sending).
const signIn = forced({ SignInFlow: ["password", "sam@example.com", "hunter2hunter2", S, null, null, false, true, "code"] }, () => (
  <main className={FLYER_MAIN}><SignInFlow /></main>
));
app("SI-desk", "desk", "/sign-in", signIn, { bare: true, vh: 900 });
app("SI-phone", "phone", "/sign-in", signIn, { bare: true, vh: 900 });

// 3. /sign-up?ticket, Q5 Make my account waiting (screen, email, asks, name, password, line, googleLine, busy).
const signUp = forced({ SignUpFlow: ["make", "sam@example.com", S, "Sam", "a long password", null, null, true] }, () => (
  <main className={FLYER_MAIN}><SignUpFlow ticket="tkt" /></main>
));
app("SU-desk", "desk", "/sign-up", signUp, { bare: true, vh: 1000 });
app("SU-phone", "phone", "/sign-up", signUp, { bare: true, vh: 1100 });

// 4. Copy editor tray open, two edits, Open pull request waiting.
const edits = [
  { key: "src/lib/copy/join.ts#joinCopy.body", from: "Type your own email. We’ll send it a code to check it’s yours, then you’ll make your account.", to: "Type your email. We’ll send a code to check it’s yours, then you’ll make your account." },
  { key: "src/lib/copy/join.ts#signInCopy.codeInstead", from: "Email me a code instead", to: "Send me a code instead" },
];
const rows = edits.map((e) => ({ key: e.key, kind: "text", text: e.from, placeholders: [], condition: "", readOnly: false }));
const tray = () => (
  <div className="relative min-h-dvh">
    <Tray edits={edits} rows={rows} sub={{ phase: "submitting" }} modeOn onEdit={() => {}} onRemove={() => {}} onClear={() => {}} onSubmit={() => {}} onClose={() => {}} />
  </div>
);
app("CE-desk", "desk", "/", tray, { bare: true, vh: 760 });
app("CE-phone", "phone", "/", tray, { bare: true, vh: 760 });

// 3b. /sign-up, R2 Continue with Google waiting (screen, email, asks, name, password, line, googleLine, busy, google).
const signUpGoogle = forced({ SignUpFlow: ["make", "sam@example.com", S, "Sam", "", null, null, false, true] }, () => (
  <main className={FLYER_MAIN}><SignUpFlow ticket="tkt" /></main>
));
app("SG-desk", "desk", "/sign-up", signUpGoogle, { bare: true, vh: 1000 });
app("SG-phone", "phone", "/sign-up", signUpGoogle, { bare: true, vh: 1100 });
