# Guided Ready trust + theme picks R1 canvas. python3 gen.py <outdir>
import json, os, sys
out = sys.argv[1]; D = "/home/user/work"
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
BLOB = json.load(open(D + "/blobs.json")); SZ = {k: tuple(v) for k, v in json.load(open(D + "/sizes.json")).items()}
def src(k): return ("art/" + k + ".webp") if os.environ.get("LOCAL") else BLOB[k]
def F(k, label, cap="", show=None, t=None):
    w, h = SZ["rt-" + k]; return fig("rt-" + k, w, h, label, cap, show_w=show or w // 2, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)
R = [
 ("R1", "<b>The plan comes first.</b> Under the facts, <i>How Yuriko plays</i> is the shipped game plan (Early, Mid, Close, each led by its card). The v2 draft already writes those three lines, so it costs nothing extra."),
 ("R2", "<b>What we weighed</b>: up to seven checks, each a bold head and one line. Every row is something code checked on the finished draft, never the model's own claim: the commander read and its mechanics; the land count from the curve (Yuriko's big reveals don't add lands, so 29); the bracket as a ceiling, naming each Game Changer used (two-card combos only at bracket 4); the money (spent, the $12 cap or the budget, spare copies first); the win conditions that can't be trimmed; your words that were held; and the second look's swaps, only when there were any. Two columns from md."),
 ("R3", "<b>What's in the 99</b>: one count per role (the draft's roles plus Lands). Tap a role to see its cards, each with the build's one-line reason. Win conditions are tagged <i>stays in</i>, buys <i>buy</i>. One role open at a time, and all closed at first, so the screen stays short. This is where a discerning player checks the picks: Payoffs shows that Draco is there to be revealed, not cast."),
 ("R4", "<b>Facts.</b> <i>Themes</i> takes two cells (the lead's icon, then every theme). <i>Sharpened</i> goes, since v2 drafts the whole deck instead of swapping 12 to 18. Bracket and To buy stay. <b>R1b (Hugh):</b> the bracket fact and the bracket row in What we weighed carry the app's bracket mark, followed by the bracket's name alone (<i>Clash</i>, <i>Clash, as a ceiling</i>): the mark already shows the number."),
]
S = [
 ("S1", "<b>The Strategy step opens on the commander read.</b> <i>We read Yuriko as</i> lists its themes as chips, already selected, with the read-back chips' look (the three heading levels approved in the words round). × removes one, and <i>Removed: Big reveals · Put back</i> brings it back. The first theme leads; order is the weight."),
 ("S2", "<b>Built around</b>: the read's mechanics on one plain line (Ninjutsu · Reveals the top card · Damage equal to its mana value). They can't be removed, because code builds around them, for example by leaving reveal cards out of the land count."),
 ("S3", "<b>Add a theme</b>: the shipped strategy cards (backing count, blurb, three cards) for strategies the read didn't name, each with + Add. Three themes at most: at three, the cards dim and say <i>Three themes at most. Remove one to add another.</i> With every theme removed, Next is unavailable and the row says <i>Keep at least one theme to build toward.</i>"),
 ("S4", "<b>A commander read for the first time</b> shows the section wait (<i>Reading Yuriko's text…</i>) and Next waits. The read is cached per commander, so this is rare. A failed read falls back to today's single pick."),
 ("S5", "<b>Tracker and confirm.</b> The Strategy cell reads <i>Equipment +2</i>. The confirm keeps <i>Build toward {lead}</i>, which fits on a phone."),
]
Q = [
 ("Q1", "Should v2's Ready screen drop <b>How it was built</b> (Foundation / Best fits / Guided)? I recommend yes: the draft makes the whole deck, so those sources no longer describe it. R3 takes its place."),
 ("Q2", "Should each card's reason also be on the deck after Ready (a <i>Why it's in</i> line in card details)? I recommend yes, in a later round. This round keeps it to Ready."),
 ("Q3", "The wait still says <i>Sharpening 12 to 18 cards</i> and the credit line still says <i>finds fewer than 12</i>. Both need v2 words. I'd fold that into the build PR's copy pass rather than draw it here."),
]
E = [
 ("E1", "Store the weighed facts on the run, all from <code>DraftChecked</code> and the V2 report, with no extra call: lands (count, average mana value, reveal count, basics), Game Changers used and the bracket's max, the combo flag, the spare-copy count, the protected win conditions by name, the hard word chips held, and the critic's swap count."),
 ("E2", "Ready reads the draft's stored role and reason per card (<code>DraftCard.role</code>, <code>.reason</code>), grouped by role, with <code>protected</code> as <i>stays in</i> and the held-copy rule's buys as <i>buy</i>."),
 ("E3", "The commander read needs theme <code>key</code>s that the strategy icon knows (EDHREC slugs or ring keys), so the chips and the Themes fact get real icons. The mechanics are short labels, three at most. <code>picks.themes</code> (ordered) joins the picks, and the lead stays <code>strategyKey</code> so every surface that reads one strategy still works. The read's final shape comes from the build thread. The rig uses a stand-in."),
]
b = head("Guided build: trust on Ready, themes on Strategy, R1", "Two asks from your guided build v2 review: give a discerning player reasons to trust the deck before they open it, without burying them, and assess the commander first so a build can carry more than one theme (Dogmeat's equipment AND auras, Yuriko's reveals). Rendered from main edead354 plus the proposal. NOW is main, NEW is the proposal. Figures and reasons are illustrative, drawn from the B arm's Yuriko and Dogmeat builds.")
b += row(panel("Ready calls", calls(R), w=656), panel("Strategy step calls", calls(S), w=656), gap=32)
b += row(panel("Open questions", calls(Q), w=656), panel("For engineering", calls(E), w=656), gap=32)
open(os.path.join(out, "Main.dc.html"), "w").write(page("Calls", 1460, 1300, b))

b = head("Ready: why this deck", "R1–R4 (R1b: bracket marks). Yuriko, bracket 3, Buy some cards, with your words. Phone 390: NOW, NEW with every role closed, NEW with Payoffs open. The sheet's empty middle is trimmed.")
b += row(F("base-rd-390", "Now", "On main: facts, How it was built, How Yuriko plays.", t="NOW"), F("prop-rdp-390", "Proposed", "R1 plan, R2 weighed, R3 roles closed, R4 facts.", t="NEW"), F("prop-rdo-390", "Payoffs open", "R3: each card and why it's in.", t="NEW"), gap=40)
b += h2("Desktop 1300 (720 dialog)")
b += row(F("base-rd-1300", "Now", "", 600, t="NOW"), F("prop-rdo-1300", "Proposed, Payoffs open", "Weighed in two columns, roles four across.", 600, t="NEW"), gap=40)
open(os.path.join(out, "Ready.dc.html"), "w").write(page("Ready", 1460, 4200, b))

b = head("Strategy: the commander read", "S1–S5. Yuriko and Dogmeat, nothing typed yet. Phone 390 first.")
b += row(F("base-st-390", "Now", "Today's single pick, three cards.", t="NOW"), F("prop-stp-390", "Yuriko, proposed", "S1 read chips, S2 Built around, S3 Add a theme.", t="NEW"), F("prop-rm-390", "Big reveals removed", "S1: Removed · Put back.", t="NEW"), gap=40)
b += row(F("prop-dog-390", "Dogmeat, Tokens added", "S3: three themes, so Go wide dims with its reason.", t="NEW"), F("prop-rdg-390", "First read of a commander", "S4: section wait, Next waits.", t="NEW"), F("prop-trk-390", "Next step", "S5: the tracker reads Equipment +2.", t="NEW"), gap=40)
b += h2("Desktop 1300 (720 dialog)")
b += row(F("base-st-1300", "Now", "", 600, t="NOW"), F("prop-stp-1300", "Yuriko, proposed", "", 600, t="NEW"), gap=40)
b += F("prop-dog-1300", "Dogmeat, three themes", "", 600, t="NEW")
open(os.path.join(out, "Strategy.dc.html"), "w").write(page("Strategy", 1460, 4300, b))

c = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-21T01:30:00Z"}, "title": "Guided build: trust on Ready + theme picks", "launch": {"view": "canvas"}, "pages": [],
 "boards": {"Main.dc.html": {"x": 0, "y": 0, "w": 1460, "h": 1300, "title": "The calls"}, "Ready.dc.html": {"x": 1540, "y": 0, "w": 1460, "h": 4200, "title": "Ready: why this deck"}, "Strategy.dc.html": {"x": 3080, "y": 0, "w": 1460, "h": 4300, "title": "Strategy: the commander read"}},
 "order": ["Main.dc.html", "Ready.dc.html", "Strategy.dc.html"], "notes": {}, "designSystems": []}
json.dump(c, open(os.path.join(out, "canvas.json"), "w")); print("ok")
