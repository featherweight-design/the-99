# Words read back as chips R1 canvas. python3 gen.py <outdir>
import json, os, sys
out = sys.argv[1]; D = os.environ.get("D", "/mnt/project-files/guided-words-read")
tok = open(os.environ.get("TOK", "/mnt/project-files/token-scan-manage/scratch-gen/gen.py")).read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
BLOB = json.load(open(D + "/blobs.json")); SZ = {k: tuple(v) for k, v in json.load(open(D + "/art/sizes.json")).items()}
def src(k): return ("art/" + k + ".webp") if os.environ.get("REPO") else BLOB[k]
def f(k, label, cap, t="NEW", show=300): return fig2("wr-" + k, label, cap, t=t, show=show)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)
C = [
 ("C1", "<b>The read goes out when you leave the Strategy step.</b> Next · Bracket sends it in the background, but only when the words changed since the last read. Nothing waits on it there. It's one small Haiku call (about 1 to 2 seconds, 10-second limit), so it's usually back before you reach Cards."),
 ("C2", "<b>The chips sit in <i>You wrote</i> on the Cards step,</b> under a hairline and <i>We read it as</i>. That's one place, right above the press that spends credits. The Strategy step and its box don't change."),
 ("C3", "<b>Two rows: Must and Leans toward.</b> A <b>Must</b> is a hard limit that code holds the build to: <i>Only Avatar sets</i>, <i>Keep Approach of the Second Sun</i>, <i>No Cyclonic Rift</i>. <b>Leans toward</b> is a softer ask that steers the model: a theme (<i>Artifacts</i>, <i>Airbending</i>), <i>Fewer lands</i> or <i>More lands</i>, a style (<i>Glass cannon is fine</i>), or a tagged card you want. Code writes every label from the rule; only theme and style words are the model's, at about 32 characters. A read shows at most 6 chips, and the rest of the words still reach the model."),
 ("C4", "<b>Each chip is the filter chip</b> from Collection and Sets (<code>FilterChipPill</code>, mono 11px, × on the right, 44px hit on the ×). Its × reads <i>Remove Fewer lands</i>. Removing is Instant and stays on this screen."),
 ("C5", "<b>A removed chip can come back.</b> <i>Removed: Fewer lands · Put back</i> shows under the rows until the sheet closes. Your words aren't edited. The build is told to ignore that part of them."),
 ("C6", "<b>Reading:</b> a section wait, the pulsing crown plus <i>Reading your words…</i> in the block. Build toward Blink is unavailable (its existing unavailable look), and the foot line says <i>Reading your words first.</i> That way nothing is paid for before you've seen the chips. It flips back by itself when the read lands."),
 ("C7", "<b>Nothing to hold:</b> <i>Nothing here to hold the build to. Your words still steer its picks.</i> No chips. Build stays live."),
 ("C8", "<b>Read failed:</b> the one error line in <code>--warning</code>, <i>We couldn’t read your words back.</i>, with <b>Try again</b> beside it and <i>You can still build: your words steer its picks, with no musts held.</i> under it. Build stays live."),
 ("C9", "<b>Past the day's read limit</b> (the limit the words call already has): the same block as C8, reading <i>We’ve read back all the words we can for today.</i>, with no Try again. The words go in as soft text only."),
 ("C10", "<b>The caption under the box follows decision 5.</b> It used to say the strategy wins over your words, which v2 reverses. It now reads: <i>Steers which cards the build picks. Your bracket and budget still hold, and you’ll see what we read before you build.</i>"),
 ("C11", "<b>Edit</b> on <i>You wrote</i> goes back to the Strategy step as today. Changed words are read again on Next, and anything you removed resets."),
 ("C13", "<b>R1b: three looks for three levels</b> (your note). <i>You wrote</i> keeps its mono caps label. <i>We read it as</i> is now a 14px sans semibold head in <code>--fg</code>, with a bit more room above it. <i>Must</i> and <i>Leans toward</i> are 12px sans medium in <code>--fg-muted</code>, in sentence case, so they read as labels under that head rather than as more headings."),
 ("C12", "<b>One shared piece.</b> <code>WordsReadBack</code> and the <code>src/lib/words/rules.ts</code> + <code>state.ts</code> shapes take no guided-only props. Suggested Changes and Upgrade this precon place it above their own run press later, once the guided build proves it."),
]
Q = [
 ("Q1", "Should the chips show only on the Cards step? I recommend yes: that's where you pay, and by then the read is almost always back. The other place would be right under the box on the Strategy step, which needs a wait or a press there."),
 ("Q2", "With <i>Only Avatar sets</i>, the build may still add an outside card for a basic need (ramp, draw, removal, lands), and Ready names those cards. I'd draw that Ready line (<i>3 cards from outside Avatar sets</i>) in the Phase 5 Ready pass rather than here. OK?"),
]
E = [
 ("E1", "Agreed with the build thread: <code>WordsRule</code> = sets / keep / avoid (hard) | lands (fewer or more, never a number) / theme / style / want (soft); <code>WordsChip {id, hard, rule, label}</code>; <code>WordsRead {wordsKey, chips}</code>; the create's picks gain <code>words: {text, read, removed}</code>."),
 ("E2", "Before credits are reserved, the server reads again if <code>wordsKey</code> doesn't match the words sent. Removed chips reach the prompt as <i>ignore this ask</i>, and the words still go through <code>playerText</code>."),
 ("E3", "Code drops keep, avoid and want cards that are off the commander's colours or not legal before the chips are drawn. A tagged card reads as want unless the words say keep, must or never cut (C6 of D8 still holds)."),
 ("E4", "The read replaces the note-to-themes Haiku call (its types become theme chips) and keeps that call's daily limit (<code>noteCallAllowed</code>). It costs the player nothing."),
 ("E5", "<code>FilterChip</code> gains an optional <code>removeAria</code>, because <i>Remove filter: …</i> is wrong for a read-back chip. Press registry: chip × and Put back are Instant (local); Try again is Waits."),
]
b = head("Your words, read back as chips: R1b", "Decision 9 of the guided build v2 plan. Before any credits are spent, a small call reads <i>In your own words</i> back as chips you can remove. Every frame is the real guided sheet rendered from current main (3706d2fa), with the change applied. Brago is the example; Aang shows a set limit. Phone 390 first, desktop after. R1b (C13) makes the read-back's heads distinct from <i>You wrote</i>.")
b += row(panel("Open questions", calls(Q), w=660), panel("For engineering", calls(E), w=660), gap=32)
b += panel("Calls", calls(C))
open(os.path.join(out, "Main.dc.html"), "w").write(page("Calls", 1460, 1500, b))

b = head("Phone 390", "Each frame is the Cards step scrolled to the bottom, except the first pair (the Strategy step).")
b += h2("Typed, on the Strategy step", "C10: only the caption under the box changes.")
b += row(f("base-typed-390", "Typed, now", "On main today.", t="NOW"), f("prop-typed-390", "Typed, proposed", "C10 caption."), f("base-cards-390", "Cards step, now", "You wrote, no read.", t="NOW"), gap=48)
b += h2("On the Cards step")
b += row(f("prop-reading-390", "Reading", "C6: crown wait; Build unavailable until it lands."), f("prop-chips-390", "Chips shown", "C3, C4: Must and Leans toward."), f("prop-removed-390", "A chip removed", "C5: Fewer lands removed, Put back."), f("prop-sets-390", "A set limit (Aang)", "Only Avatar sets as a Must."), gap=48)
b += row(f("prop-none-390", "Nothing understood", "C7."), f("prop-failed-390", "Read failed", "C8: Try again; Build stays live."), f("prop-skipped-390", "Past the day's limit", "C9: no Try again."), gap=48)
open(os.path.join(out, "Phone.dc.html"), "w").write(page("Phone", 1460, 2600, b))

b = head("Desktop 1300 (720 dialog)", "Row labels take a 104px column beside the chips; on the phone they sit above.")
def g(k, label, cap, t="NEW"): return fig2("wr-" + k, label, cap, t=t, show=640)
b += row(g("base-cards-1300", "Cards step, now", "On main today.", t="NOW"), g("prop-chips-1300", "Chips shown", "C2 to C4."), gap=48)
b += row(g("prop-reading-1300", "Reading", "C6."), g("prop-removed-1300", "A chip removed", "C5."), gap=48)
b += row(g("prop-sets-1300", "A set limit (Aang)", "C3."), g("prop-none-1300", "Nothing understood", "C7."), gap=48)
b += row(g("prop-failed-1300", "Read failed", "C8."), g("prop-skipped-1300", "Past the day's limit", "C9."), gap=48)
b += row(g("base-typed-1300", "Typed, now", "Strategy step on main.", t="NOW"), g("prop-typed-1300", "Typed, proposed", "C10 caption."), gap=48)
open(os.path.join(out, "Desktop.dc.html"), "w").write(page("Desktop", 1460, 4700, b))

json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-20T19:40:00Z"}, "title": "Guided words read back as chips", "launch": {"view": "canvas"}, "pages": [],
 "boards": {"Main.dc.html": {"x": 0, "y": 0, "w": 1460, "h": 1500, "title": "The calls"}, "Phone.dc.html": {"x": 1540, "y": 0, "w": 1460, "h": 2600, "title": "Phone 390"}, "Desktop.dc.html": {"x": 3080, "y": 0, "w": 1460, "h": 4700, "title": "Desktop 1300"}},
 "order": ["Main.dc.html", "Phone.dc.html", "Desktop.dc.html"], "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
