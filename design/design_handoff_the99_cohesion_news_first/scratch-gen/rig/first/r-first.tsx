// Cohesion pass frames: landing, loader + install, emails. Same fixture BEFORE (stash) and AFTER.
import * as React from "react";
import * as ReactDOM from "react-dom";
import { app } from "./rig";

// ---- State forcing: a client component renders its initial state only, so for a named component the first useState
// calls answer from a queue (matched by the component's frame in the stack), and useSyncExternalStore likewise.
const R = require("react") as any;
const origUseState = R.useState;
const origUSES = R.useSyncExternalStore;
const forceState: Record<string, any[]> = {};
const forceStore: Record<string, any[]> = {};
const counters: Record<string, number> = {};
function who(table: Record<string, any[]>): string | null {
  const stack = new Error().stack ?? "";
  const lines = stack.split("\n").slice(3, 5).join("\n");
  for (const name of Object.keys(table)) if (new RegExp(`at ${name} `).test(lines)) return name;
  return null;
}
R.useState = (init: any) => {
  const n = who(forceState);
  const [v, set] = origUseState(init);
  if (n) {
    const k = "s:" + n;
    const i = counters[k] ?? 0; counters[k] = i + 1;
    const q = forceState[n];
    if (i < q.length && q[i] !== SKIP) return [q[i], set];
  }
  return [v, set];
};
R.useSyncExternalStore = (sub: any, get: any, server: any) => {
  const n = who(forceStore);
  const v = origUSES(sub, get, server);
  if (n) {
    const k = "x:" + n;
    const i = counters[k] ?? 0; counters[k] = i + 1;
    const q = forceStore[n];
    if (i < q.length && q[i] !== SKIP) return q[i];
  }
  return v;
};
const SKIP = Symbol("skip");
function forced(states: Record<string, any[]>, stores: Record<string, any[]>, fn: () => React.ReactNode) {
  return () => {
    for (const k of Object.keys(counters)) delete counters[k];
    for (const k of Object.keys(forceState)) delete forceState[k];
    for (const k of Object.keys(forceStore)) delete forceStore[k];
    Object.assign(forceState, states); Object.assign(forceStore, stores);
    return <Reset>{fn()}</Reset>;
  };
}
function Reset({ children }: { children: React.ReactNode }) { return <>{children}</>; }
// Portals render in place (no document on the server).
require("react-dom").createPortal = (node: any) => node;
(globalThis as any).document ??= { body: {}, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }) };

// ---- Components (imported after the patches).
const { Landing } = require("../src/components/landing/landing");
const { LaunchListProvider, LaunchPanel } = require("../src/components/landing/launch-panel");
const { landingCopy } = require("../src/lib/copy/landing");
const { IosInstallSheet } = require("../src/components/pwa/ios-install-sheet");
const { InstallSlot } = require("../src/components/pwa/install-slot");
const { InstallRow } = require("../src/components/pwa/install-row");
const { LoadingScreen } = require("../src/components/shell/loading-screen");
const { shellCopy } = require("../src/lib/copy/shell");
const { LaunchLoader } = require("../src/components/shell/launch-loader");
const { codeEmailParts } = require("../src/lib/email/code-mail");
const { inviteEmailParts, PLAIN_HAND_PATH } = require("../src/lib/email/invite-mail");
const { launchEmailParts } = require("../src/lib/email/launch-mail");

const FULL = { commanders: 3469, commandersWithProse: 3379, precons: 206, combos: 114223, cards: 35986 };
const CLAIMS: any = { welcome: { units: 15, days: 30 }, buying: { pack: { units: 40, priceCents: 500 }, plan: { units: 50, priceCents: 500 } }, suggestedTwo: true, upgrade: null, publicPages: true };
const ok = async () => ({ ok: true }) as any;
const landing = () => <Landing stats={FULL} commanders={[]} launchAction={ok} precon={null} claims={CLAIMS} />;

// 1. Landing full page.
app("LF-desk", "desk", "/", landing, { bare: true, vh: 4100 });
app("LF-phone", "phone", "/", landing, { bare: true, vh: 5620 });

// 2. Launch panel states: waiting (busy, typed address) and refused (not an email). Panel alone on the page ground.
const c = landingCopy.launch;
const panel = (states: any[]) => forced({ LaunchPanel: states }, {}, () => (
  <div className="mx-auto w-full max-w-[560px] px-[16px] py-[24px]">
    <LaunchListProvider action={ok}><LaunchPanel /></LaunchListProvider>
  </div>
));
const busy = panel(["sam@example.com", true, null]);
const refused = panel(["sam@example", false, c.notAnEmail]);
app("LW-desk", "desk", "/", busy, { bare: true, vh: 360 });
app("LW-phone", "phone", "/", busy, { bare: true, vh: 420 });
app("LE-desk", "desk", "/", refused, { bare: true, vh: 360 });
app("LE-phone", "phone", "/", refused, { bare: true, vh: 460 });

// 3. iOS install sheet over a dimmed page (the Sheet draws its own scrim).
const sheet = () => (
  <div className="relative min-h-dvh">
    <div className="p-[16px]"><LoadingScreen copy={shellCopy.loading.decks} still watch={false} /></div>
    <IosInstallSheet browser="safari" onClose={() => {}} />
  </div>
);
app("IS-desk", "desk", "/decks", sheet, { bare: true, vh: 860 });
app("IS-phone", "phone", "/decks", sheet, { bare: true, vh: 844 });

// 4. Install slot in the shipped mobile header (Safari on iPhone, not dismissed), and the checklist's install row.
const slotAndRow = forced(
  { InstallSlot: [null, "safari", false, false] },
  { InstallRow: [{ ask: { kind: "safari", press() {}, dismiss() {} }, tour: false, row: true }, null] },
  () => (
    <div className="mx-auto w-full max-w-[560px] px-[16px] py-[24px]">
      <p className="m-0 mb-[8px] font-mono text-[11px] text-[color:var(--fg-faint)]">First-run checklist · install row</p>
      <InstallRow />
    </div>
  ),
);
app("IN-phone", "phone", "/", slotAndRow, { vh: 400 });

// 5. A route LoadingScreen (app/decks/[id]/changes/loading.tsx).
const loading = () => <LoadingScreen copy={shellCopy.loading.decks} />;
app("RL-desk", "desk", "/decks", loading, { vh: 700 });
app("RL-phone", "phone", "/decks", loading, { vh: 844 });

// 6. Launch loader (static, html[data-launch], amonkhet only). The shot pauses its animation part-way (see shoot-first.cjs).
const loader = () => (
  <>
    <script dangerouslySetInnerHTML={{ __html: "document.documentElement.setAttribute('data-launch','')" }} />
    <LaunchLoader />
  </>
);
app("LL-desk", "desk", "/", loader, { bare: true, vh: 860 });
app("LL-phone", "phone", "/", loader, { bare: true, vh: 844 });

// 7. Emails, in an iframe (their own document and styles), images from public/email.
const ORIGIN = "https://the-99.dev";
const local = (html: string) => html.replaceAll(`${ORIGIN}/email/`, "file:///home/user/work-first/public/email/");
const mails: Record<string, { html: string; h: number; hp: number }> = {
  code: { html: codeEmailParts("000000", ORIGIN).html, h: 680, hp: 740 },
  invite: {
    html: inviteEmailParts({ to: "sam@example.com", senderName: "A friend", url: `${ORIGIN}/preview-sample`, days: 7, origin: ORIGIN, handUrl: `${ORIGIN}${PLAIN_HAND_PATH}`, commanderName: null }).html,
    h: 1200, hp: 1380,
  },
  launch: { html: launchEmailParts({ origin: ORIGIN, source: "landing", unsubscribeUrl: `${ORIGIN}/preview-sample` }).html, h: 2920, hp: 2860 },
};
for (const [k, m] of Object.entries(mails)) {
  const hp = Number(process.env[`H_${k}_phone`] ?? m.hp);
  const hd = Number(process.env[`H_${k}_desk`] ?? m.h);
  const frame = (w: string, h: number) => () => (
    <div className="flex justify-center bg-[#0b0a08]">
      <iframe srcDoc={local(m.html)} style={{ width: w, height: h, border: 0, display: "block" }} />
    </div>
  );
  app(`EM-${k}-desk`, "desk", "/", frame("1300px", hd), { bare: true, vh: hd });
  app(`EM-${k}-phone`, "phone", "/", frame("390px", hp), { bare: true, vh: hp });
}
