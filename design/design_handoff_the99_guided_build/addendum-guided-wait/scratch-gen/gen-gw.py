import json, os, sys
out = sys.argv[1]; D = "/home/user/work"
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
BLOB = json.load(open(D + "/blobs-gw.json")); SZ = {k: tuple(v) for k, v in json.load(open(D + "/sizes-gw.json")).items()}
def src(k): return ("art/" + k + ".webp") if os.environ.get("HANDOFF") else BLOB[k]
def F(k, label, cap="", show=None, t="NEW"):
    w, h = SZ["gw-" + k]; return fig("gw-" + k, w, h, label, cap, show_w=show or w // 2, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)
W = [
 ("W1", "<b>A row per step, in the run's own order</b> (names agreed with the build thread): <i>Gathering the cards that fit</i>, <i>Reading Yuriko</i>, <i>Drafting the 99</i>, <i>A second look</i>, <i>Setting the mana base</i> (the save folds into the last row, it takes a second). Each finished row says what it found: <i>312 cards fit · 141 are spare copies</i>, <i>Reads as Ninjas · Big reveals</i>, <i>63 cards picked</i>, <i>3 cards swapped · 1 combo broken up for your bracket</i>, <i>31 lands</i>. The player watches the deck take shape instead of a spinner."),
 ("W2", "<b>The row it's on says why it takes the time it does</b>: drafting says <i>The long step, about 40 seconds: each card is picked for a role and for the plan.</i> The second look names your bracket, budget and words. That's the answer to \"why so long\" at the moment someone wonders."),
 ("W3", "<b>An honest bar.</b> One segment per step, as wide as that step usually takes (drafting is the widest). Finished steps fill; the current one shows a quarter and never runs ahead. No made-up percentage."),
 ("W4", "<b>Clock and pace</b>: <i>0:31 usually about a minute</i>. Past 2:30 the words become <i>slower than usual, still going</i>, and the run is never stopped from here."),
 ("W5", "<b>Credits in the foot</b>: <i>3 credits held until it's done. All 3 come back if it doesn't come through.</i> The shipped firefly still circles the box, and the current row carries the pending mark. Under Reduce Motion both hold still. A screen reader hears each step as it's reached, but not the clock."),
]
P = [
 ("P1", "<b>Nothing lives in the window.</b> The run writes its step and what each step found to the run's row on the server, so closing the window, leaving the page, refreshing or switching devices all pick it up at the step it's on. The leave line says so (R3): <i>The build runs on our side, not on this page: come back to Yuriko from Decks and it picks up at the same step, or shows what was built.</i>"),
 ("P2", "<s>Deck page line naming the step.</s> <b>Replaced in R3 by G1</b>: the wait is the deck page while it runs."),
  ("P3", "<b>Lost connection.</b> After two reads in a row fail (6 seconds), one quiet line joins the box: <i>We can't reach the build right now. It's still running on our side, and we'll keep checking.</i> The steps hold, the clock keeps going, and the line goes away at the next good read. It isn't styled as an error, because nothing failed."),
 ("P4", "<b>Deck tiles and Home's resume row</b> use a cached payload, so they don't know the step. Their words drop <i>Sharpening</i>: <i>Guided build toward Ninjas · 0:31</i> and <i>Building · 0:31</i>. That's in the copy pass and not drawn here."),
]
N = [
 ("N1", "<b>New deck, Guided build row</b>: now <i>3 credits</i>, with a new line (themes, a whole draft, checked against your picks) and <i>All 3 credits come back</i>. While the welcome credits help pay, an accent line with the welcome mark adds <i>Welcome credits cover it · 15 left</i> (R2: shorter, so it fits one line on a phone; <i>· 15 left</i> never splits even on the narrowest screen). The row isn't pre-selected, because spending stays the player's own press."),
 ("N2", "<b>Home's welcome strip (R2)</b>: <i>Build a deck, Upgrade a precon, and more</i>. <i>Build a deck</i> goes to New deck, <i>Upgrade a precon</i> to the precons list, and <i>more</i> opens Where they work. Each spend shows only while the credits left can pay for it: with 2 left it reads <i>Upgrade a precon, and more</i>; with 1, the shipped <i>Where they work</i>."),
 ("N3", "<b>Upgrade this precon</b>: the same accent line under <i>2 credits a run.</i> on the flow's first screen. Upgrade stays at 2 credits and keeps its 12 to 18 swaps."),
 ("N4", "<b>3-credit copy everywhere Guided build is named</b>: the confirm line, the wait's foot, the failed line and its retry, the short-credits lines, and the credits list (<i>3 credits per build</i>, <i>Drafts the whole 99 toward the themes you pick, then checks it against your bracket and budget.</i>). <i>12 to 18</i> leaves Guided's copy. R2: <b>the landing page too</b>: the Guided tile in <i>What one run costs</i> takes three diamonds, its row reads <i>3 credits</i>, its tip is the new line, and the <i>With credits</i> chip reads <i>1–3 per run</i>. All of them read <code>GUIDED_UNITS</code>, now 3, as does the charge itself."),
]
Q = [
 ("Q1", "<b>Answered: whenever welcome credits help pay.</b>"),
 ("Q2", "<b>Answered: Where credits work stays as it is.</b>"),
 ("Q3", "<b>Answered: no push for now.</b>"),
]
E = [
 ("E1", "<code>guided_builds.stage</code> jsonb (build thread's wiring migration): <code>{stage, facts}</code>, where stage is pool | reading | drafting | checking | lands | saving. The facts are <code>candidates, spare, themes[], cards, swaps, combosBroken, lands</code>, each written as its step finishes. GuidedState carries <code>stage</code> and <code>stageFacts</code>; an absent stage draws today's wait."),
 ("E2", "<code>useGuidedRun</code> takes a new read when the stage changes, not only the state, and sets <code>lost</code> after two failed reads in a row."),
 ("E4", "<code>GUIDED_UNITS</code> goes to 3 in the same PR that turns guided v2 on, so v1 runs never charge 3. The landing tests move to 20 welcome credits for the twice sentence (it sums every tool's low cost)."),
 ("E3", "<code>GuidedChoice.welcomeLeft</code>, <code>IntroStep welcomeLeft</code> and the strip link come from the allowance the loaders already read. No new call is needed."),
]
b = head("Guided build v2: the wait, and pointing welcome credits at it, R3", "From your notes on the v2 build. It takes 60 to 85 seconds, so the wait should show what's happening and why, and survive a player leaving or losing their connection. Guided build now costs 3 credits, so the welcome credits should point there, and Upgrade this precon should be pointed at the same way. R3 (board R3, left): the wait IS the deck page until the build is done (no editing mid-build), and a How it works panel on the sheet. R2: live prototype, one-line welcome count, the strip in your words, 3 credits on the landing page. Rendered from main 94d2490f plus the proposal. Figures are illustrative, from the B arm's Yuriko build.")
b += row(panel("The wait", calls(W), w=656), panel("Leaving and coming back", calls(P), w=656), gap=32)
b += row(panel("Welcome credits and 3-credit copy", calls(N), w=656), panel("Your answers", calls(Q), w=656), gap=32)
b += row(panel("For engineering", calls(E), w=656), gap=32)
open(os.path.join(out, "Main.dc.html"), "w").write(page("Calls", 1460, 2000, b))

b = head("The wait", "W1 to W5, P1 to P3. Yuriko, bracket 3, Buy some cards. Phone 390 first, then the 720 dialog at 1300. The sheet's empty middle is trimmed.")
b += row(F("w-ship-390", "Now", "Today: two rows, sized for an 8-second swap run.", t="NOW"), F("w-draft-390", "Drafting", "W1 two steps done, W2 why on the current one, W3 bar."), F("w-check-390", "A second look, connection lost", "P3: one quiet line, steps hold."), F("w-lands-390", "Mana base", "Swaps and the combo the check broke up."), gap=40)
b += h2("Desktop 1300 (720 dialog)")
b += row(F("w-read-1300", "Reading Yuriko", "", 600), F("w-draft-1300", "Drafting", "", 600), gap=40)
b += F("w-slow-1300", "Past 2:30", "W4: slower than usual, still going.", 600)
open(os.path.join(out, "Wait.dc.html"), "w").write(page("The wait", 1460, 4300, b))

b = head("Welcome credits point at the builders", "N1 to N4: a fresh account with 15 welcome credits.")
b += row(F("choice-390", "New deck: Guided build", "N1: 3 credits, the welcome line."), F("choice-1300", "Desktop", "", 560), gap=40)
b += row(F("strip-390", "Home: welcome strip", "N2: Build a deck, Upgrade a precon, and more.", 390), F("strip-1300", "Desktop", "", 760), gap=40)
b += row(F("strip2-390", "2 credits left", "Only what they can pay for.", 390), gap=40)
b += row(F("intro-390", "Upgrade this precon, first screen", "N3: the same line under 2 credits a run."), gap=40)
b += h2("Landing page", "N4: Guided at 3 in the cost strip and the list, chip 1–3 per run.")
b += row(F("landing-390", "Phone", "", 390), F("landing-1300", "Desktop", "", 900), gap=40)
open(os.path.join(out, "Credits.dc.html"), "w").write(page("Welcome credits", 1460, 4200, b))

R3G = [
 ("G1", "<b>The wait takes the deck's place.</b> While a drafted build runs, the deck's page shows the wait instead of the deck: same steps, bar and clock, as a page (no ×, no window). The free fill is never shown, so there is nothing to edit and nothing for the build to fit around. Create lands here."),
 ("G2", "<b>Leaving is still free.</b> The shell stays: Home, Decks, anywhere. Coming back to the deck opens on the same step. Deck tiles and Home say <i>Building toward Lands matter · 0:31</i> (was <i>Sharpening</i>)."),
 ("G3", "<b>The result shows once, in the same place.</b> When it finishes the page turns into <i>Zimone is ready</i> (plan, what we weighed, the roles). <i>Open Zimone</i> reveals the deck and marks the result seen, so later visits open straight on the deck. If they were away when it finished, the result is waiting for them the first time they open the deck. Failed and short runs work the same way, with Try again and the free build."),
 ("G4", "<b>For engineering</b>: <code>GuidedGate</code> wraps the deck page's body and is drawn from the page's server read, so the deck never flashes first. <code>guided_builds.ready_seen_at</code> (new column) plus <code>markGuidedSeenAction</code>. The server should also refuse deck writes while a drafted run is pending, so a second tab can't edit around it. v1 swap runs keep today's line."),
]
R3H = [
 ("H1", "<b>How it works, on the sheet's first step</b>, above <i>Where should it go?</i>. Help me choose's intro look, smaller for the sheet."),
 ("H2", "<b>Three steps that match the wait's rows</b>: <i>We read Yuriko</i>, <i>We draft the 99</i>, <i>We check it</i>, each with one line on what it does."),
 ("H3", "<b>What you get</b>: <i>the deck, how it plays, and a reason for every card. Undo puts the free build back.</i> Then <i>3 credits · all 3 come back if it doesn't come through</i>."),
 ("H4", "<b>Folds after the first build or Hide</b> (an account mark, like Help me choose) to one line: <i>How Guided build works · 3 credits · a reason for every card</i>. Opening it again is this visit only."),
 ("H5", "Only on the v2 sheet (with the commander read). Phone stacks the steps; desktop puts them in three columns."),
]
b = head("R3: wait in the deck's place, and How it works", "Your rulings: no editing while it builds, and a small How it works that folds after the first build. Zimone, from the live prototype; Yuriko on the sheet.")
b += row(panel("While it builds", calls(R3G), w=656), panel("How it works", calls(R3H), w=656), gap=32)
b += h2("The deck page while it builds", "G1, G2. Phone 390, desktop 1300.")
b += row(F("gate2-390", "Building", "The page is the wait."), F("gate2-1300", "Desktop", "", 760), gap=40)
b += h2("When it's done", "G3: the result in the deck's place, once; Open Zimone reveals the deck.")
b += row(F("gdone-390", "Ready, in place", ""), F("gdeck-390", "After Open Zimone", "The deck, built."), F("gdone-1300", "Desktop", "", 620), gap=40)
b += h2("How it works on the sheet", "H1 to H5.")
b += row(F("gi-390", "First time", ""), F("gi-fold-390", "After the first build", "One line."), F("gi-1300", "Desktop", "", 620), gap=40)
open(os.path.join(out, "R3.dc.html"), "w").write(page("R3", 1460, 5200, b))

R4M = [
 ("M1", "<b>A Guided build mark on the deck</b>, in the chips row after the status and bracket: the builder's Guided build drawing and <i>Guided build</i>, the notice tag's quiet face. Only on decks a guided build drafted, once its result has been opened. A failed build has nothing to look back on, so no mark."),
 ("M2", "<b>Pressing it opens the same overview</b> the player saw when the build finished (plan, what we weighed, the roles), as a window over the deck. Its press is <i>Back to the deck</i>."),
 ("M3", "<b>Titled as a look back</b>: <i>How Zimone was built</i>, with <i>Built Dec 21. Changes you've made since aren't shown here.</i> The overview is the build as it landed, so it says so rather than pretend to be the deck now."),
]
R4A = [
 ("A1", "<b>The commander's art leads How it works</b>, the way Help me choose's example leads with Ghalta: the same 5:1 band of the art crop, trimmed of its frame arc. <i>Hide</i> moves below the art, never on it."),
 ("A2", "<b>Folded, the line takes a small art thumb</b> in place of the ? mark (Help me choose's rank thumbs). No art read: the panel draws as R3 did."),
 ("A3", "<b>For engineering</b>: the sheet already knows the commander; its <code>artCropUri</code> rides in with it."),
]
b = head("R4: see the build again, and the commander's art", "Your notes on R3: a simple way back to the Ready overview from the deck, and the selected commander's art in How it works, as in Help me choose.")
b += row(panel("Back to the overview", calls(R4M), w=656), panel("Commander art", calls(R4A), w=656), gap=32)
b += h2("The Guided build mark", "M1. Phone 390, desktop 1300.")
b += row(F("mark-390", "Deck header", "After Open Zimone."), F("mark-1300", "Desktop", "", 820), gap=40)
b += h2("Pressing it", "M2, M3.")
b += row(F("revisit-390", "Phone", ""), F("revisit-1300", "Desktop", "", 820), gap=40)
b += h2("How it works with the commander's art", "A1, A2. Yuriko.")
b += row(F("gi2-390", "First time", ""), F("gi2-fold-390", "After the first build", "Art thumb."), F("gi2-1300", "Desktop", "", 620), gap=40)
open(os.path.join(out, "R4.dc.html"), "w").write(page("R4", 1460, 5600, b))

R5M = [
 ("M1", "<b>How it was built moves into the deck's ⋯ menu</b>, first row, on guided-built decks only (once the result has been seen). Nothing new in the header: your note that the chips row is already crowded and doesn't read as pressable stands, and the chip is dropped."),
 ("M2", "<b>The row opens the same overview</b> as R4: <i>How Zimone was built</i>, dated, with <i>Back to the deck</i>."),
 ("M3", "<b>The plan leads with card images</b>, as it does today: each stage shows the first card it names. R4's prototype data named none, so you saw text only. Real builds name them (the plan reply marks its cards)."),
]
R5A = [
 ("A1", "<b>The whole art crop, beside the title</b>, so the face is in it whatever the commander: a band only ever shows a slice, and where the face sits differs card to card. 96×70 on a phone, 137×100 on desktop."),
 ("A2", "Folded: the same small thumb as R4. Yuriko and Zimone both shown."),
]
b = head("R5: How it was built in the ⋯ menu, the commander's face", "Your notes on R4. The header audit you raised is its own round.")
b += row(panel("How it was built", calls(R5M), w=656), panel("Commander art", calls(R5A), w=656), gap=32)
b += h2("The deck's ⋯ menu", "M1. Phone sheet and desktop menu.")
b += row(F("menu-390", "Phone", ""), F("menu-1300", "Desktop", "", 820), gap=40)
b += h2("The overview, with its cards", "M2, M3.")
b += row(F("gdone2-390", "Phone", "Card art per stage."), F("revisit2-1300", "Desktop, from the menu", "", 820), gap=40)
b += h2("How it works", "A1, A2.")
b += row(F("gi3-390", "Yuriko", ""), F("giz3-390", "Zimone", ""), F("gi3-1300", "Desktop", "", 620), gap=40)
b += row(F("giz3-1300", "Desktop, Zimone", "", 620), gap=40)
open(os.path.join(out, "R5.dc.html"), "w").write(page("R5", 1460, 5200, b))

c = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-21T04:20:00Z"}, "title": "Guided build: the wait + welcome credits", "launch": {"view": "canvas"}, "pages": [],
 "boards": {"R5.dc.html": {"x": -4620, "y": 0, "w": 1460, "h": 5200, "title": "R5: menu row + commander face"}, "R4.dc.html": {"x": -3080, "y": 0, "w": 1460, "h": 5600, "title": "R4: see the build again + commander art"}, "R3.dc.html": {"x": -1540, "y": 0, "w": 1460, "h": 5200, "title": "R3: no editing + How it works"}, "Main.dc.html": {"x": 0, "y": 0, "w": 1460, "h": 2000, "title": "The calls"}, "Wait.dc.html": {"x": 1540, "y": 0, "w": 1460, "h": 4300, "title": "The wait"}, "Credits.dc.html": {"x": 3080, "y": 0, "w": 1460, "h": 4200, "title": "Welcome credits"}},
 "order": ["R5.dc.html", "R4.dc.html", "R3.dc.html", "Main.dc.html", "Wait.dc.html", "Credits.dc.html"], "notes": {}, "designSystems": []}
json.dump(c, open(os.path.join(out, "canvas.json"), "w")); print("ok")
