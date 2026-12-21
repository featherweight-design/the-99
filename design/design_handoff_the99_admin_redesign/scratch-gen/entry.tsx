import { createRoot } from "react-dom/client";
import { AdminHead } from "@/components/admin/admin-head";
import { TodayView } from "@/components/admin/today-view";
import { FeedbackList } from "@/components/admin/feedback-list";
import { CostsView } from "@/components/admin/costs-view";
import { AccountsList } from "@/components/admin/accounts-list";
import { SegmentedSwitch } from "@/components/ui/segmented-switch";
import { costSummary } from "@/lib/admin/costs-rule";
import { costDetail } from "@/lib/admin/costs-detail-rule";
import { PaymentsView } from "@/components/admin/payments-view";
import { SwitchesList } from "@/components/admin/flags-list";
import { switchRows } from "@/lib/admin/flags-rule";
import { explainAccounts } from "@/lib/flags/explain";
import { SWITCH_NAMES } from "@/lib/flags/registry";
import { AccountPageView } from "@/components/admin/account-page";
import { FlyerCodes } from "@/components/admin/flyer-codes";
import { flyersView } from "@/lib/admin/flyers-rule";
import { LaunchEmailCard } from "@/components/admin/launch-email-card";
import { EmailPreviewCard } from "@/components/admin/email-preview-card";
import { InviteTreeView } from "@/components/admin/invite-tree";
import { buildInviteTree } from "@/lib/admin/invite-tree-rule";
import { ModelsView } from "@/components/admin/models-view";
import { MODEL_ROWS, rowSpend } from "@/lib/admin/models";
import { usdToMicro } from "@/lib/model/spend-rule";
const DEC = { year: 2026, month: 11 }; const NOWD = new Date(Date.UTC(2026, 11, (window as any).FIX?.day ?? 20, 22, 37));
const SET: any = { account_cap_usd: { micro: usdToMicro(150), asOf: "2026-12-01", note: null }, org_cap_usd: { micro: usdToMicro(200), asOf: "2026-12-01", note: null } };
const daySp = [1.1,2.4,1.8,0.9,3.2,2.1,1.4,2.8,1.9,0.6,2.2,3.4,2.6,1.2,1.7,2.9,3.1,2.2,1.6,2.0,2.5,1.3,0.4,0.2,0.8,3.6,2.7,1.9,2.4,3.0,1.1].slice(0, (window as any).FIX?.day ?? 20);
const costRows: any = { days: [...daySp.map((v, i) => ({ day: i + 1, origin: "player", runs: Math.round(v * 9), micro: usdToMicro(v * 0.93) })), ...daySp.map((v, i) => ({ day: i + 1, origin: "system", runs: 3, micro: usdToMicro(v * 0.07) }))],
  playerAccounts: 23, ownerMicro: usdToMicro(2.1), ownerShareMicro: usdToMicro(5), previous: { runs: 612, micro: usdToMicro(38.4) }, settings: SET,
  anthropic: { ok: true, asOf: "2026-12-20T22:30:00.000Z", workspaceMicro: usdToMicro(41.2), otherMicro: usdToMicro(6.1), orgMicro: usdToMicro(47.3), keys: { ok: true, rows: [{ name: "Production app", hint: "sk-ant-api03-Abc...wxyz", status: "active", statusWord: "active" }] } } };
const T0 = 0;
const T = "11111111-1111-4111-8111-111111111111", FR = "22222222-2222-4222-8222-222222222222";
const ACC: any[] = [
  { id: "user_2hugh", name: "Hugh H.", email: "h•••@e•••.com", owner: true, initials: null, group: null, credits: "7 of 10", spend: "$2.10", invites: { left: 0, waiting: 0, invitedBy: { kind: "founder" } } },
  { id: "user_9mara", name: "Mara Q.", email: "m•••@e•••.com", owner: false, initials: "MQ", group: { id: FR, name: "friends" }, credits: "3 of 5", spend: "$1.42", invites: { left: 2, waiting: 1, invitedBy: { kind: "account", id: "user_2hugh", name: "Hugh H.", joinedAt: new Date(0) } } },
  { id: "user_5dana", name: "Dana K.", email: "d•••@e•••.com", owner: false, initials: "DK", group: { id: T, name: "testers" }, credits: "1 of 5", spend: "$3.08", invites: { left: 1, waiting: 0, invitedBy: { kind: "account", id: "user_9mara", name: "Mara Q.", joinedAt: new Date(0) } } },
  { id: "user_4theo", name: "Theo", email: null, owner: false, initials: "TH", group: null, credits: "5 of 5", spend: "$0", invites: { left: 3, waiting: 0, invitedBy: { kind: "deleted", joinedAt: new Date(0) } } },
];
const FEAT: [string, string, number, number][] = [["tuning","claude-sonnet-5-5",0.11,120],["suggested_changes_v2","claude-sonnet-5-5",0.13,60],["synopsis","claude-haiku-5-5",0.03,90],["intake","claude-sonnet-5-5",0.09,40],["proposed_cuts","claude-sonnet-5-5",0.08,30],["guided_build","claude-opus-5-5",0.21,25],["precon_upgrade","claude-sonnet-5-5",0.12,5]];
const USERS = ["user_2hugh","user_9mara","user_5dana","user_6sam","user_7ari"];
let cid = 0; const CALLS: any[] = [];
FEAT.forEach(([feature, model, usd, n]) => { for (let i = 0; i < n; i++) { const day = 1 + (i * 7 + feature.length) % 20; CALLS.push({ id: "c" + (++cid), userId: USERS[(i + feature.length) % 5], feature, origin: "player", status: i % 37 === 5 ? "refunded" : "spent", model, micro: usdToMicro(usd * (0.7 + ((i * 13) % 7) / 10)), effort: "medium", createdAt: new Date(Date.UTC(2026, 11, day, 15)) }); } });
for (let i = 0; i < 60; i++) CALLS.push({ id: "c" + (++cid), userId: USERS[i % 5], feature: "synopsis", origin: "system", status: "spent", model: "claude-haiku-5-5", micro: usdToMicro(0.048), createdAt: new Date(Date.UTC(2026, 11, 1 + (i % 20), 9)) });
const DETAIL = costDetail({ calls: CALLS, parts: [], labelRuns: [], ledgers: [] } as any, DEC);
const MROWS = MODEL_ROWS.map((def: any) => ({ ...def, ...rowSpend(def, DETAIL) }));
const JOBS: any = { values: { CATALOG_REFRESH_ENABLED: "true", COMBO_REFRESH_ENABLED: "true", COMMANDER_INDEX_ENABLED: "true", CARD_LABELS_ENABLED: null, TUNING_CHECK_ENABLED: "true", PROSE_MAX_USD: "4", PRECON_OVERVIEWS_ENABLED: "true", PRECON_OVERVIEW_MAX_USD: "3" } };
const PAY: any = { revenue: [{ currency: "usd", payments: 23, grossCents: 12_772, taxCents: 433, unattributed: 0, refundedCents: 499, refundedTaxCents: 0, netCents: 11_840 }],
  grants: [], grantsTotal: 0,
  gifts: [{ at: new Date("2026-12-12T15:00:00Z"), actorId: "user_2hugh", userId: "user_5dana", units: 4, note: "Suggested changes failed twice on the Kenrith deck" }],
  disputes: [{ disputeId: "dp_1", status: "open", unitsRevoked: 40, createdAt: new Date("2026-12-19T00:00:00Z"), closedAt: null, amountCents: 999, currency: "usd", userId: "user_8lee" }],
  blocked: [{ userId: "user_8lee", at: new Date("2026-12-19T00:00:00Z") }] };
const PNAMES = { user_2hugh: "Hugh H.", user_5dana: "Dana K.", user_8lee: "Lee W." };
const PROD_APP: [string, string][] = [["ANNOUNCEMENTS_ENABLED","on"],["FEEDBACK_ENABLED","on"],["FLYER_TRIAL_ENABLED","on"],["FRIEND_LINKS_ENABLED","on"],["LIST_CACHE_ENABLED","on"],["LORE_ENABLED","off"],["PAYMENTS_ENABLED","on"],["PRECON_UPGRADE_ENABLED","on"],["PUBLIC_DECK_LINKS_ENABLED","off"],["PUBLIC_LANDING_ENABLED","on"],["PUBLIC_PAGES_ENABLED","on"],["PUSH_ENABLED","on"],["RELEASE_ENABLED","off"],["SCAN_LAB_ENABLED","off"],["STORE_PREFERENCE_ENABLED","on"],["SUGGESTED_CHANGES_V2_ENABLED","on"],["WELCOME_CREDITS_ENABLED","on"]];
function flagRows() {
  const overrides: any[] = PROD_APP.map(([switchName, value]) => ({ switchName, scope: "app", groupId: null, userId: null, value }));
  const users = Array.from({ length: 24 }, (_, i) => "u" + i);
  const verdicts = explainAccounts({} as any, { overrides, groupOf: new Map() } as any, users);
  const values = Object.fromEntries(SWITCH_NAMES.map((n: string) => [n, null])) as any;
  return switchRows({ env: values, overrides, verdicts } as any);
}
const PAGE: any = { id: "user_5dana", name: "Dana K.", email: "d•••@e•••.com", initials: "DK", canShow: true, role: "5 credits a day.",
  tiles: [ { key: "credits", label: "Credits now", figure: "1 of 5 left", sub: null }, { key: "spent", label: "Spent in December", figure: "$3.08", sub: null }, { key: "presses", label: "Runs", figure: "28", sub: null }, { key: "invites", label: "Invites", figure: "1", sub: "0 waiting · 2 spent" } ],
  feedback: { problems: 2, checkIns: 1, open: 1, newest: "2h ago" },
  group: { id: T, name: "testers" }, groups: [{ id: FR, name: "friends" }, { id: T, name: "testers" }],
  switches: { override: [], rule: [], envOn: ["Buying credits", "Feedback", "Flyer trial", "Push notifications", "Welcome credits"], envOff: ["Card of the week", "Set release"], total: 18 },
  features: [{ feature: "tuning", name: "Suggested changes", presses: 14, spent: "$1.62" }, { feature: "synopsis", name: "Overview", presses: 10, spent: "$0.31" }, { feature: "guided_build", name: "Guided build", presses: 4, spent: "$1.15" }],
  featureTotal: { presses: 28, spent: "$3.08" },
  invites: { left: 1, waiting: 0, spent: 2, invitedBy: { kind: "account", id: "user_9mara", name: "Mara Q.", joinedAt: new Date("2026-11-20") }, invitedByFace: null, invited: [], waitingLines: [], history: [], historyCut: false },
  month: "December", clerk: "ok", allFeatures: null, overridesRead: true };
const fday = (d: number, m = 12) => new Date(Date.UTC(2026, m - 1, d, 9));
const fcode = (o: any) => ({ id: "c", code: "MOX4QK", label: "Mox Boston", groupName: "mox-boston", capacity: 50, createdAt: fday(14), revokedAt: null, taken: 12, listed: 0, ...o });
const FLY = flyersView({ codes: [fcode({}), fcode({ id: "k", code: "KNT3HZ", label: "Knight Moves Cafe", groupName: "knight-moves", taken: 31, createdAt: fday(16) }), fcode({ id: "p", code: "PZA9TC", label: "Pizza Pod test", groupName: "testers", taken: 2, listed: 4, createdAt: fday(2, 11), revokedAt: fday(20, 11) })], listed: 4, held: 40, open: [], holds: [], launchDate: null } as any, NOWD);
const TREE = buildInviteTree({ accounts: [{ id: "u_hugh", name: "Hugh H.", email: null, named: true }, { id: "u_mara", name: "Mara Q.", email: null, named: true }, { id: "u_dana", name: "Dana K.", email: null, named: true }], ownerId: "u_hugh", balances: new Map([["u_hugh", 5], ["u_mara", 2], ["u_dana", 1]]), open: [], edges: [{ inviter: "u_hugh", invitee: "u_mara", kind: "email", joinedAt: fday(18, 11) }, { inviter: "u_mara", invitee: "u_dana", kind: "email", joinedAt: fday(20, 11) }], now: NOWD } as any);
function Sub({ segs, v }: { segs: [string, string, number?][]; v: string }) {
  return <div className="px-[16px] pt-[16px] md:px-[28px]"><SegmentedSwitch kind="tabs" ariaLabel="View" fill size="compact" value={v} onChange={() => {}} segments={segs.map(([value, label, count]) => ({ value, label, ...(count ? { count } : {}) })) as any} /></div>;
}
const F = (window as any).FIX;
const now = Date.parse("2026-12-20T22:37:00Z");
const ago = (h: number) => new Date(now - h * 3600e3).toISOString();
const fb = (rows: any[], extra: any = {}) => ({ rows, counts: { all: 9, problem: 5, check_in: 4, done: 23 }, fresh: 4, avg: 4.3, hasMore: false, ...extra });
const P = (id: string, name: string, h: number, unread: boolean, what: string, doing: string, more: any = {}) => ({ id, kind: "problem", name, group: "testers", at: ago(h), unread, page: "/decks/[id]", device: "Android · Chrome 131", digest: more.digest ?? null, source: more.source ?? null, answers: { what, doing }, ...more });
const C = (id: string, name: string, h: number, unread: boolean, rating: number, note: string, more: any = {}) => ({ id, kind: "check_in", name, group: "friends", at: ago(h), unread, page: null, device: null, digest: null, source: null, answers: { rating, uses: ["Decks", "Life tracker"], pod: "Yes", note }, ...more });
const prop = F.tree === "prop";
const acct = (s: string) => (prop ? { accountHref: "/admin/accounts/" + s } : {});
const rows = [
  P("a", "Dana K.", 2, true, "Suggested changes spun for a minute and then said something went wrong.", "Tuning my Kenrith deck", { digest: "a81f03c2", source: "error", ...acct("d") }),
  C("b", "Sam P.", 5, true, 4, "Love the life tracker. Wish the guided build asked about budget sooner.", acct("s")),
  P("c", "Ari M.", 9, true, "The scan screen didn't pick up foil copies.", "Adding a booster box", acct("a")),
  C("d", "Jules T.", 26, false, 5, "", acct("j")),
];
const doneRows = [
  P("e", "Rae V.", 50, false, "Couldn't find where to change my commander.", "Editing a deck", { ...acct("r"), doneAt: "Dec 19" }),
];
const sp = (n: number[]) => n;
const today = {
  asOf: "as of 5:37 PM",
  needs: [
    { icon: "problem", tone: "warning", text: "3 new problem reports", meta: "newest 2h ago", href: "/admin/feedback" },
    { icon: "dispute", tone: "danger", text: "1 open dispute", meta: "$9.99 · Lee W. · buying paused", href: "/admin/money?view=revenue" },
    { icon: "lore", tone: "accent", text: "Monday's Lore piece is a draft", meta: "goes out Dec 21, 10 AM", href: "/admin/lore/x" },
  ],
  month: "December, day 20 of 31",
  tiles: [
    { icon: "spark", tone: "accent", label: "Model spend", fig: "$41.20", sub: "on pace for $63.86 · 43% of the $150 cap", spark: sp([1.1,2.4,1.8,0.9,3.2,2.1,1.4,2.8,1.9,0.6,2.2,3.4,2.6,1.2,1.7,2.9,3.1,2.2,1.6,2.0]), bar: { pct: 27, mark: 43 } },
    { icon: "coin", tone: "success", label: "Paid, net", fig: "$118.40", sub: "23 payments · 1 refund", spark: sp([0,0,4.99,0,9.98,4.99,0,0,14.97,4.99,0,9.98,4.99,0,0,19.96,4.99,9.98,4.99,9.98]), delta: { text: "$31 on Nov", up: true } },
    { icon: "scale", tone: "fact", label: "Net less model spend", fig: "$77.20", sub: "65% of net kept · $5.15 a paying player", bar: { pct: 65 } },
    { icon: "receipt", tone: "muted", label: "Every app cost", fig: "$27.95", sub: "of the $150 budget · fwd-costs, Mon Dec 15", bar: { pct: 19 } },
  ],
  feedback: { meta: "4 new · check-ins average 4.3 of 5", rows: [
    { kind: "problem", name: "Dana K.", text: "Suggested changes spun for a minute and then said something went wrong.", ago: "2h ago", unread: true },
    { kind: "check_in", name: "Sam P.", text: "Love the life tracker. Wish the guided build asked about budget sooner.", ago: "5h ago", unread: true, rating: 4 },
    { kind: "problem", name: "Ari M.", text: "The scan screen didn't pick up foil copies.", ago: "9h ago", unread: true },
  ] },
  flags: [
    { label: "Guided build", state: "on", scope: "testers", when: "Hugh, Dec 19", href: "/admin/flags/GUIDED_BUILD_ENABLED" },
    { label: "Public pages", state: "on", scope: "app-wide", when: "Hugh, Dec 18", href: "/admin/flags/PUBLIC_PAGES_ENABLED" },
    { label: "Collection value", state: "off", scope: "app-wide", when: "Hugh, Dec 16", href: "/admin/flags/COLLECTION_VALUE_ENABLED" },
  ],
  out: [
    { title: "Sentry", tone: "danger", links: [
      { icon: "bug", label: "The 99: errors", meta: "production", href: "https://fw-design.sentry.io/dashboard/10854307/" },
      { icon: "gauge", label: "The 99: performance", meta: "production", href: "https://fw-design.sentry.io/dashboard/10854309/" },
      { icon: "issues", label: "Issues", meta: "unresolved, the-99", href: "#" },
      { icon: "bell", label: "Alerts", meta: "4 rules, error spike", href: "#" },
    ] },
    { title: "PostHog", tone: "warning", links: [
      { icon: "cursor", label: "Core actions", meta: "weekly readers", href: "https://us.posthog.com/project/697531/dashboard/2410038" },
      { icon: "funnel", label: "Funnels", meta: "where readers get to", href: "https://us.posthog.com/project/697531/dashboard/2410039" },
      { icon: "newcomer", label: "Newcomers", meta: "poster to first action", href: "https://us.posthog.com/project/697531/dashboard/2394091" },
      { icon: "loop", label: "Retention", meta: "weekly, eight weeks", href: "https://us.posthog.com/project/697531/dashboard/2410040" },
    ] },
    { title: "Costs across apps", tone: "fact", links: [
      { icon: "receipt", label: "fwd-costs", meta: "December report", href: "#" },
      { icon: "cap", label: "Anthropic limits", meta: "console, spend alerts", href: "#" },
    ] },
  ],
};
function App() {
  const head = <AdminHead env="production" {...(prop ? { counts: { feedback: 4, needs: 3 } } : {})} />;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {head}
      {F.view === "today" ? <TodayView d={today as any} /> : F.view === "done" ? <FeedbackList filter={"done" as any} read={fb(doneRows) as any} nowMs={now} /> : F.view === "money" ? <><Sub v="spend" segs={[["spend","Spend"],["revenue","Revenue",1],["breakdown","Breakdown"]]} /><CostsView s={costSummary(costRows, DEC, NOWD)} names={{}} month={DEC} current={DEC} now={NOWD} /></> : F.view === "invites" ? <><Sub v="invites" segs={[["accounts","Accounts",4],["groups","Groups",3],["invites","Invites",2]]} /><FlyerCodes view={FLY} groups={[{ id: T, name: "testers" }]} /><div className="flex flex-col gap-[12px] px-[16px] pt-[16px] md:px-[28px] md:pt-[22px]"><LaunchEmailCard sent={F.sent ? { count: 23, on: "Jan 6" } : null} /></div><InviteTreeView roots={TREE.roots} accounts={TREE.accounts} invited={TREE.invited} waiting={TREE.waiting} clerk="ok" /><div className="px-[16px] pb-[28px] md:px-[28px]"><EmailPreviewCard /></div></> : F.view === "account" ? <AccountPageView page={PAGE} /> : F.view === "flags" ? <SwitchesList rows={flagRows()} total={24} env="production" overridesRead clerk="ok" /> : F.view === "revenue" ? <><Sub v="revenue" segs={[["spend","Spend"],["revenue","Revenue",1],["breakdown","Breakdown"]]} /><PaymentsView month={DEC} current={DEC} payments={PAY} spendMicro={0} names={PNAMES} accounts={[]} clerk="ok" /></> : F.view === "breakdown" ? <><Sub v="breakdown" segs={[["spend","Spend"],["revenue","Revenue",1],["breakdown","Breakdown"]]} /><CostsView part="breakdown" s={costSummary(costRows, DEC, NOWD)} detail={DETAIL} names={{ user_2hugh: "Hugh H.", user_9mara: "Mara Q.", user_5dana: "Dana K.", user_6sam: "Sam P.", user_7ari: "Ari M." }} viewerId="user_2hugh" env="production" month={DEC} current={DEC} now={NOWD} models={<ModelsView embedded rows={MROWS} jobs={JOBS} month="December" env="production" />} /></> : F.view === "people" ? <><Sub v="accounts" segs={[["accounts","Accounts",4],["groups","Groups",3],["invites","Invites",2]]} /><AccountsList viewerId="user_2hugh" rows={ACC} clerk="ok" month="December" env="production" /></> : F.view === "feedback" ? <FeedbackList filter="all" read={fb(rows) as any} nowMs={now} /> : null}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
