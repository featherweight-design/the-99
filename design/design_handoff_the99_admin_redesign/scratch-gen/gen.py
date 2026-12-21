# Admin redesign R1 (2026-12-20). python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
ROOT = os.path.join(HERE, "..")
BLOB = json.load(open(os.path.join(ROOT, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ROOT, "art", "sizes.json"))).items()}
def src(k): return BLOB[k]
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("A1", "<b>Today is the landing</b> (<code>/admin</code>), built for the daily phone scan. In order: <i>N things need you</i>, <i>This month</i>, <i>Newest feedback</i>; then <i>Flags changed lately</i> and <i>Elsewhere</i> (a right column from 1024). Every line links into the tab that holds it."),
 ("A2", "<b>Needs you lists only what wants an action:</b> new problem reports, an open dispute or paused buyer, a killed flag, Monday's Lore piece still a draft, a cap past 80%, and Anthropic or Clerk not read. A quiet day is one line: <i>Nothing needs you.</i>"),
 ("A3", "<b>This month, four tiles:</b> Model spend with a bar against the The 99 workspace cap ($150), Paid net, <b>Net less model spend</b> (new: the margin a paid launch raises), and <b>Every app cost</b> from fwd-costs (The 99's line against its $150 budget, from the report it commits each Monday; the admin already holds a GitHub token for Models)."),
 ("A4", "<b>Elsewhere links out,</b> in a new tab, to your real dashboards: Sentry <i>The 99: errors</i>, <i>The 99: performance</i>, Issues and Alerts; PostHog <i>Core actions</i>, <i>Funnels</i>, <i>Newcomers</i>, <i>Retention</i>; and the fwd-costs month report. The links live in one admin file, not env vars."),
 ("A5", "<b>Six tabs: Today · Money · Feedback · Flags · People · Lore.</b> They fit a 390 phone with no sideways scroll (measured: strip 358 of 358). Feedback carries its new count in accent, the Feedback pills' own mono count. Money = Spend · Revenue · Breakdown (Costs, Payments, and Models folded into Breakdown) under one month bar; People = Accounts · Groups · Invites. Old URLs redirect."),
 ("A6", "<b>Feedback gets a triage loop:</b> <i>Open</i> leads (not done), <i>Done</i> is a fourth pill. Each row has <i>Mark done</i> (Instant, with the Undo toast), done rows say <i>✓ Done Dec 19</i> and <i>Reopen</i>. The masked name links to the account page, the error chip opens Sentry's search for that digest, and <i>Copy as issue</i> copies a ready GitHub issue body (problem reports only)."),
 ("A7", "<b>No new spend alerts.</b> Anthropic's console already emails at $100 and $125 on the workspace and $150 and $175 on the org, and fwd-costs flags 80% of each budget. Today shows a cap past 80% in Needs you. See Q1 for the one alert I'd add."),
]
QS = [
 ("Q1", "<b>A push for new problem reports and disputes?</b> Nothing alerts you to these today. <b>My recommendation:</b> yes, to your account only, at most one push an hour (\"2 new problem reports\"), opening Today."),
 ("Q2", "<b>A live Sentry count on Today</b> (\"2 new issues in 24h\" in Needs you) needs a Sentry read token in the app. <b>My recommendation:</b> yes, read-only token, but after launch; R1 links out only."),
 ("Q3", "<b>Money and People:</b> R1 draws the structure below, not the screens. <b>My recommendation:</b> approve the structure here and I draw Money's Spend/Revenue/Breakdown and People in R2."),
]
b = head("Admin redesign, R1",
  "From the audit and your answers: daily phone scans, weekend desktop dives, deep dives when something breaks. Every frame is the real admin from current main (3d2f03aa) with <i>proposal.diff</i> on top, rendered at 390 and 1300 with sample data. "
  "Built only from the admin's own pieces: the page head, SectionHead, the Costs tile, the detail tables' row card and the Feedback pills.")
b += row(panel("The calls", calls(CALLS)), panel("Open questions", calls(QS), w=480), gap=32)
b += h2("Today", "Phone 390 and desktop 1300. Sample figures; the Sentry and PostHog links are your real dashboards.")
b += row(f("a1-today-390", "Phone 390", "One column: needs, money, feedback, flags, links.", "A1 A2 A3 A4", show=390), f("a1-today-1300", "Desktop 1300", "Two columns from 1024.", "A1 A3 A4", show=1000), gap=40)
MAIN_H = 2800
MAIN = page("Admin redesign R1", 1600, MAIN_H, b)

b = head("Tabs and structure", "Nine tabs in build order become six by job. Head only, top of the page.")
b += h2("Phone 390")
b += row(f("a1-base-head-390", "Today's admin", "Nine tabs; five start off screen.", show=390), f("a1-head-390", "R1", "Six tabs, all on screen. Feedback carries its new count.", "A5", show=390), gap=40)
b += h2("Desktop 1300")
b += f("a1-base-head-1300", "Today's admin", "", show=1300)
b += f("a1-head-1300", "R1", "", "A5", show=1300)
MAP = [("Costs", "Money › Spend (tiles, trend, caps) and Money › Breakdown (by model, feature, account, refunds, reserved, labels, evals)"),
       ("Payments", "Money › Revenue, as it is, plus the Net less model spend tile"),
       ("Models", "Money › Breakdown, its Where it lives and job variables beside By feature"),
       ("Feedback", "Feedback, with Open / Done and Mark done"),
       ("Feature flags", "Flags (shorter name), unchanged; its history feeds Today's Flags changed lately"),
       ("Accounts, Groups", "People › Accounts and People › Groups"),
       ("Invites", "People › Invites (tree, flyer codes, launch email, email previews)"),
       ("Lore", "Lore, unchanged"),
       ("(new)", "Today, the landing at /admin")]
rows = "".join(f'<tr><td style="padding:10px 14px;border-top:1px solid #262A35;font:500 14px IBM Plex Sans,sans-serif;color:#E6E8F0;white-space:nowrap">{a}</td><td style="padding:10px 14px;border-top:1px solid #262A35;font-size:14px;line-height:1.5;color:#C9CDDA">{c}</td></tr>' for a, c in MAP)
b += h2("Where each tab goes")
b += f'<table style="border-collapse:collapse;width:1300px;border:1px solid #262A35;border-radius:12px;background:#11131A"><thead><tr><th style="text-align:left;padding:10px 14px;font:600 12px IBM Plex Mono,monospace;color:#959AAD">Today\'s tab</th><th style="text-align:left;padding:10px 14px;font:600 12px IBM Plex Mono,monospace;color:#959AAD">Its home in R1</th></tr></thead><tbody>{rows}</tbody></table>'
TABS_H = 2050
TABS = page("Tabs and structure", 1450, TABS_H, b)

b = head("Feedback", "Open pill leads, Mark done on every row, name links to the account, error chip opens Sentry.")
b += h2("Phone 390")
b += row(f("a1-base-fb-390", "Today's admin", "Read or unread only.", show=390), f("a1-fb-390", "R1, Open", "", "A6", show=390), f("a1-done-390", "R1, Done", "Done rows keep their date and Reopen.", "A6", show=390), gap=32)
b += h2("Desktop 1300")
b += f("a1-base-fb-1300", "Today's admin", "", show=1300)
b += f("a1-fb-1300", "R1, Open", "", "A6", show=1300)
FB_H = 4300
FB = page("Feedback", 1450, FB_H, b)

# ---------- R2 (2026-12-20, after Hugh's R1 review) ----------
CALLS2 = [
 ("B1", "<b>Admin tabs are the app's tab strip</b> (<code>PlaceStrip</code>, as on Collection and Decks): accent underline, mono counts, and on phones the six tabs share the full width (measured 390 of 390, no scroll). Today carries the accent diamond when something needs you; Feedback carries its new count. From 768 each tab takes its own width, as in the app."),
 ("B2", "<b>Icons say what a line is before you read it.</b> One small set drawn in the nav icons' style (20 grid, 1.5 stroke), each on a tinted square: amber for problems, red for disputes, accent for Lore and model spend, green for money in, grey for costs elsewhere. The same glyph means the same thing on Today, Feedback and the push."),
 ("B3", "<b>The money tiles draw their month:</b> a day-by-day spark (today's bar full ink), a pace mark on the cap bar, and ▲/▼ against last month. Feedback rows show check-in ratings as ◆ diamonds."),
 ("B4", "<b>Elsewhere is a grid of link tiles</b> grouped by Sentry, PostHog and Costs, each with its icon, name, what it shows and ↗ (opens a new tab)."),
 ("B5", "<b>Money</b> = Spend · Revenue · Breakdown on the app's segmented switch under the tabs. Spend is today's Costs page as it is; Revenue is Payments, with its count when a dispute is open; Breakdown takes Costs' detail tables and Models' jobs."),
 ("B6", "<b>People</b> = Accounts · Groups · Invites on the same switch, each page as it is today. Counts are the whole list."),
 ("B7", "<b>The admin push</b> (your Q1 yes): to your account only, at most one an hour, grouping whatever arrived since the last one. It names counts and a masked name, never what the player wrote. Tapping it opens Today. It rides the existing quiet hours: overnight reports wait for the 9:00 waiting-on-you slot, so one push, not a pile."),
]
b = head("Admin redesign, R2",
  "Your R1 notes: tabs like the app's, full width together, and more to look at than boxes and text. Same real admin from current main (3d2f03aa) with the proposal on top, sample data, at 390 and 1300. R1 stays below for reference.")
b += panel("What changed in R2", calls(CALLS2))
b += h2("Today", "Phone 390 and desktop 1300.")
b += row(f("a2-today-390", "Phone 390", "Tabs share the width; icons lead every line.", "B1 B2 B3 B4", show=390), f("a2-today-1300", "Desktop 1300", "Two columns from 1024; tabs take their own width.", "B1 B3 B4", show=1000), gap=40)
def note(title, body, when, glyph, tone):
    return f'''<div style="width:360px;box-sizing:border-box;display:flex;gap:12px;padding:14px 16px;border-radius:22px;background:rgba(48,46,44,.92);font-family:-apple-system,'IBM Plex Sans',sans-serif">
<div style="flex:none;width:38px;height:38px;border-radius:9px;background:#151311;display:flex;align-items:center;justify-content:center;font:700 13px 'Chakra Petch',sans-serif;color:#D98A3D">99</div>
<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;font-size:13px;color:#BDB6AE"><span>THE 99</span><span>{when}</span></div>
<div style="font-weight:600;font-size:15px;color:#F2EEE9;margin-top:2px"><span style="color:{tone}">{glyph}</span> {title}</div>
<div style="font-size:14px;line-height:1.4;color:#D8D2CB;margin-top:1px">{body}</div></div></div>'''
PUSH = row(
  note("2 new problem reports", "Newest from Dana K., testers. Opens Today.", "now", "▲", "#E3A33B"),
  note("1 new dispute", "$9.99 from Lee W. Buying is paused. Opens Today.", "12m ago", "◆", "#E5604C"),
  note("3 new problem reports, 1 dispute", "Since 9 PM. Opens Today.", "9:00 AM", "▲", "#E3A33B"), gap=24)
b += h2("The admin push", "Drawn as it lands on a phone. Left: a report in the day. Middle: a dispute. Right: what overnight looks like, one push in the 9:00 slot.")
b += f'<div style="padding:28px;border-radius:18px;background:linear-gradient(160deg,#3a3f52,#1d1f29)">{PUSH}</div>'
b += para("Sent by the push path every reminder uses, as a new kind <code>admin_attention</code> in the 9:00 waiting-on-you slot. A new report inside the hour folds into the next push instead of sending another.")
R2_H = 3600
R2MAIN = page("Admin redesign R2", 1600, R2_H, b)

b = head("Money and People", "Your Q3 yes: the two merged tabs drawn. Each keeps its pages as they are; the switch under the tabs picks the page.")
b += h2("Money › Spend")
b += row(f("a2-money-390", "Phone 390", "Spend is today's Costs page, caps at your console limits.", "B5", show=390), f("a2-money-1300", "Desktop 1300", "", "B5", show=900), gap=40)
b += h2("People › Accounts")
b += row(f("a2-people-390", "Phone 390", "Accounts as today; Groups and Invites one press away.", "B6", show=390), f("a2-people-1300", "Desktop 1300", "", "B6", show=900), gap=40)
MP_H = 3300
MP = page("Money and People", 1450, MP_H, b)

b = head("Feedback, R2 head", "Same triage loop as R1 (A6), now under the app's tab strip.")
b += row(f("a2-fb-390", "Phone 390, Open", "", "B1 A6", show=390), f("a2-done-390", "Phone 390, Done", "", "A6", show=390), gap=32)
b += f("a2-fb-1300", "Desktop 1300", "", "B1 A6", show=1300)
FB2_H = 2900
FB2 = page("Feedback R2", 1450, FB2_H, b)

# ---------- R3 (2026-12-20, tab content audit, after Hugh's answers) ----------
CALLS3M = [
 ("C1", "<b>Spend keeps the daily read and loses the bookkeeping.</b> System ceiling is gone (your call): its row, its dialog and the System tile's percent line. The System tile now says <i>free rewrites and commander prose</i>, since production makes no label calls."),
 ("C2", "<b>The caps say what they are.</b> <i>Your testing allowance</i> (no env var names), <i>The 99 workspace</i> and <i>Whole org</i> keep their source tags. Each line reads in plain words: <i>Hatched: staging and anything else on this workspace, $0.10</i>. The foot says which limit actually stops a call."),
 ("C3", "<b>Breakdown cuts Card label runs and Eval ledgers</b> (and the evals panel). Order: By model, then Keys on The 99 (moved from Spend), By feature, Player against system (two series now), Per account, Refunds, then Models' <i>Features and jobs</i> and <i>Job flags</i>, and Reserved against spent last."),
 ("C4", "<b>Models fold in without repeating numbers.</b> Features and jobs keeps model, effort and where it lives, and drops its spend column (By feature above has it). Job flags become one line, <i>7 of 8 set</i>, with a link to the repository variables on GitHub."),
 ("C5", "<b>Revenue is Paid, Tax, Net</b> (Model spend tile cut; Today does the margin). Disputes and Buying paused lead; the Credits granted table goes (plan and pack lots are the payments above, gifts are listed under Gifts); Grant credits moves to the foot."),
]
CALLS3O = [
 ("C6", "<b>Flags gets a Launch filter</b> in place of Overridden, which on production matched nearly every flag (every switch has an app-wide row). Launch = Model calls, Buying credits, Welcome credits, Flyer trial, Feedback, Push. The sub is one line; the precedence rule stays on each flag's Who gets it ladder."),
 ("C7", "<b>Feedback:</b> <i>Show me the check-in</i> leaves the pill row, where it looked like a filter, and becomes the quiet <i>Preview the check-in</i> link beside the summary."),
 ("C8", "<b>Account page:</b> the Tuning hub tile is gone (it always read Drawn). New <i>Feedback</i> section: counts only, never the player's words, and <i>Open in Feedback</i> (filtered to the account). <b>Accounts list</b> phone rows label their numbers: <i>3 of 5 credits · 2 invites (1 waiting)</i>."),
 ("C9", "<b>Invites:</b> Flyer codes stay first (the poster landing runs on them); the flyer facts end with <i>ends when you turn the trial off</i> (your call). The launch email card says <i>Sent to 23 on Jan 6. Nobody on the list is waiting.</i> once it has gone out. Email previews moves to the foot, under the tree."),
 ("C10", "<b>Not in this redesign:</b> retiring flags. The list is in the audit doc for you to mark; it ships as its own engineering PR."),
]
b = head("Admin redesign, R3: Money",
  "From the tab content audit and your answers. Real admin from current main with the proposal on top, sample data, at 390 and 1300. R2 (approved) and R1 sit below for reference.")
b += panel("The calls", calls(CALLS3M))
b += h2("Money › Spend")
b += row(f("a3-money-390", "Phone 390", "No System ceiling, plain cap lines, no Keys.", "C1 C2", show=390), f("a3-money-1300", "Desktop 1300", "", "C1 C2", show=900), gap=40)
b += h2("Money › Breakdown", "Phone drawn smaller to fit the board.")
b += row(f("a3-breakdown-390", "Phone 390", "No label runs, no eval ledgers.", "C3 C4", show=270), f("a3-breakdown-1300", "Desktop 1300", "", "C3 C4", show=1000), gap=40)
b += h2("Money › Revenue")
b += row(f("a3-revenue-390", "Phone 390", "Three tiles; Grant credits at the foot.", "C5", show=390), f("a3-revenue-1300", "Desktop 1300", "", "C5", show=900), gap=40)
R3M_H = 7500
R3M = page("Admin redesign R3, Money", 1600, R3M_H, b)

b = head("Admin redesign, R3: Flags, Feedback, People", "The rest of the tabs. Today and Lore have no changes in R3.")
b += panel("The calls", calls(CALLS3O))
b += h2("Flags")
b += row(f("a3-flags-launch-390", "Phone 390, Launch", "The six launch levers.", "C6", show=390), f("a3-flags-390", "Phone 390, All", "", "C6", show=390), f("a3-flags-1300", "Desktop 1300", "", "C6", show=640), gap=32)
b += h2("Feedback and an account")
b += row(f("a3-feedback-390", "Feedback 390", "Preview the check-in, beside the summary.", "C7", show=390), f("a3-account-390", "Account 390", "No Tuning hub; Feedback counts.", "C8", show=390), f("a3-account-1300", "Account 1300", "", "C8", show=640), gap=32)
b += h2("People › Accounts and Invites")
b += row(f("a3-people-390", "Accounts 390", "Labelled numbers on phone rows.", "C8", show=390), f("a3-invites-390", "Invites 390", "Flyer codes, launch email, tree, then Email previews.", "C9", show=390), f("a3-invites-new-390", "New flyer code", "The facts' last chip.", "C9", show=390), f("a3-invites-sent-390", "Launch email, after it's sent", "", "C9", show=390), gap=32)
R3O_H = 7500
R3O = page("Admin redesign R3, other tabs", 1700, R3O_H, b)

# ---------- R4 (2026-12-20 evening, Money readability) ----------
CALLS4 = [
 ("D1", "<b>Player runs: the figures leave the plot.</b> <i>So far</i> and <i>On pace by Dec 31</i> sit above it as two labelled numbers, so nothing is drawn over the line at month end. The plot holds marks only: the month's area to today with a dot, a dashed pace line to a hollow end dot, and a round-dollar scale ($0, $30, $60) in a left gutter."),
 ("D2", "<b>Month end draws clean.</b> Each day sits mid-column, so the line, the dots and the day bars line up; the end labels (Dec 1, Dec 31) align inward and can't run off. On the last day the pace line and its figure go and the head reads <i>Month total</i>. Each day bar shows its date and spend on hover."),
 ("D3", "<b>By feature and model is a ranked table.</b> Biggest first, each feature with a model chip (Sonnet 5.5, not claude-sonnet-5-5), effort only when recorded, a <i>free rewrite</i> chip, a bar for its share of model calls, then Runs, Avg run, p90 run, Month. On a phone the three figures sit in a labelled strip under the bar. No more \"sonnet-5-5 · not recorded · 120 runs · $0.110 a run, p90 $0.143\"."),
 ("D4", "<b>Refunds are rows:</b> feature, a bar, runs, dollars, under a head that totals them (12 runs · $1.05 · 3% of model calls). The rule (credit back, cost still counts) is one faint line under the card, said once."),
 ("D5", "<b>Features and jobs splits.</b> Player features already show their model in By feature, so Breakdown keeps only <i>Background jobs</i> (card labels, commander prose, precon overviews), each one line with chips; the code paths are gone from the phone and a single truncated line on desktop. Found while drawing: the Models list on main is missing Guided build, Suggested changes v2 and Upgrade this precon, so it had drifted; By feature reads the real calls and can't."),
 ("D6", "<b>By model</b> names models the same way (Sonnet 5.5) and says <i>255 calls · 5 features</i> instead of listing them."),
]
b = head("Admin redesign, R4: Money, made readable", "Your notes on R3: the Player runs chart and the text-heavy Breakdown sections. Same real admin with the proposal on top; sample data; R3 below.")
b += panel("The calls", calls(CALLS4))
b += h2("Player runs", "Phone 390 on day 20, day 30 and day 31 (the last day), then desktop 1300 on day 20.")
b += row(f("a4-trend-d20-390", "Day 20", "", "D1", show=390), f("a4-trend-d30-390", "Day 30", "Pace dot hides when it would touch today's.", "D2", show=390), f("a4-trend-d31-390", "Day 31", "Month total, no pace.", "D2", show=390), gap=32)
b += f("a4-trend-d20-1300", "Desktop 1300, day 20", "", "D1 D2", show=1300)
b += h2("Money › Breakdown", "Phone drawn smaller to fit the board.")
b += row(f("a4-breakdown-390", "Phone 390", "", "D3 D4 D5 D6", show=320), f("a4-breakdown-1300", "Desktop 1300", "", "D3 D4 D5 D6", show=1000), gap=40)
R4_H = 5500
R4 = page("Admin redesign R4", 1500, R4_H, b)

os.makedirs(out, exist_ok=True)
for n, h in [("R4.dc.html", R4), ("R3Money.dc.html", R3M), ("R3Tabs.dc.html", R3O), ("R2.dc.html", R2MAIN), ("MoneyPeople.dc.html", MP), ("FeedbackR2.dc.html", FB2), ("Main.dc.html", MAIN), ("Tabs.dc.html", TABS), ("Feedback.dc.html", FB)]:
    open(os.path.join(out, n), "w").write(h)
YR3 = R4_H + 240
Y0 = YR3 + max(R3M_H, R3O_H) + 240
Y1 = Y0 + max(R2_H, MP_H, FB2_H) + 240
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-20T23:30:00Z"}, "title": "Admin redesign R4", "launch": {"view": "canvas"}, "pages": [],
  "boards": {"R4.dc.html": {"x": 0, "y": 0, "w": 1500, "h": R4_H, "title": "R4: Money, made readable"}, "R3Money.dc.html": {"x": 0, "y": YR3, "w": 1600, "h": R3M_H, "title": "R3: Money"}, "R3Tabs.dc.html": {"x": 1680, "y": YR3, "w": 1700, "h": R3O_H, "title": "R3: Flags, Feedback, People"}, "R2.dc.html": {"x": 0, "y": Y0, "w": 1600, "h": R2_H, "title": "R2 (approved): Today, icons and the push"}, "MoneyPeople.dc.html": {"x": 1680, "y": Y0, "w": 1450, "h": MP_H, "title": "R2: Money and People"}, "FeedbackR2.dc.html": {"x": 3210, "y": Y0, "w": 1450, "h": FB2_H, "title": "R2: Feedback"}, "Main.dc.html": {"x": 0, "y": Y1, "w": 1600, "h": MAIN_H, "title": "R1 (reference): Today and the calls"},
             "Tabs.dc.html": {"x": 1680, "y": Y1, "w": 1450, "h": TABS_H, "title": "Tabs and structure"},
             "Feedback.dc.html": {"x": 3210, "y": Y1, "w": 1450, "h": FB_H, "title": "Feedback"}},
  "order": ["R4.dc.html", "R3Money.dc.html", "R3Tabs.dc.html", "R2.dc.html", "MoneyPeople.dc.html", "FeedbackR2.dc.html", "Main.dc.html", "Tabs.dc.html", "Feedback.dc.html"], "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(out, "canvas.json"), "w"), indent=1)
