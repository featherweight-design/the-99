# Password failure reasons R1 (2026-12-04): writes the boards for the canvas (/_blob urls) or the repo (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
mode, out = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SIZE = json.load(open(os.path.join(HERE, "sizes.json")))
SUPPORT = "./support.js"
def src(k): return BLOB[k] if mode == "canvas" else f"art/pf-{k}.webp"
FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
CSS = """body{margin:0}
.cap b{color:#E6E8F0;font-weight:600}
code{font-family:'IBM Plex Mono',monospace;font-size:12px;color:#E6E8F0;background:#171922;border:1px solid #262A35;border-radius:4px;padding:0 4px}
td,th{border-top:1px solid #262A35;padding:8px 14px 8px 0;text-align:left;vertical-align:top}
th{font:600 10.5px 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:#959AAD}"""
def page(title, w, h, body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="{SUPPORT}"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>
{CSS}
</style>
</helmet>
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:32px">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
def head(kicker, t, sub):
    return f'''<div style="display:flex;flex-direction:column;gap:10px">
<p style="margin:0;font:500 11px 'IBM Plex Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:#959AAD">{kicker}</p>
<h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif;color:#E6E8F0">{t}</h1>
<p class="cap" style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1180px">{sub}</p>
</div>'''
def sub(t): return f'<h2 style="margin:0;font:600 19px \'Chakra Petch\',sans-serif;color:#E6E8F0">{t}</h2>'
PILL = {"new": ("#0E0F14", "#E39A4F", "none"), "err": ("#0E0F14", "#E06C5A", "none"), "was": ("#B1B6C7", "transparent", "1px solid #343843")}
def fig(key, tag, label, cap, show_w=None, kind="new", radius=18):
    w, h = SIZE[key]; sw = show_w or w; sh = round(h * sw / w)
    c, bg, bd = PILL[kind]
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:12px;width:{sw}px;flex:none">
<div style="display:flex;align-items:center;gap:8px"><span style="font:600 10px 'IBM Plex Mono',monospace;letter-spacing:.14em;text-transform:uppercase;padding:3px 7px;border-radius:4px;color:{c};background:{bg};border:{bd}">{tag}</span><span style="font:500 11px 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:#959AAD">{label}</span></div>
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:{radius}px;border:1px solid #262A35">
<p class="cap" style="margin:0;font-size:13px;line-height:1.55;color:#A3A8B8">{cap}</p>
</figure>'''
def row(*f, gap=36): return f'<div style="display:flex;gap:{gap}px;align-items:flex-start">' + "".join(f) + '</div>'
def write(name, title, w, h, body):
    open(os.path.join(out, name), "w").write(page(title, w, h, body))

SU = "That password"
# ---- Sign-up, phone
write("SignUp-Phone.dc.html", "Sign-up refusals at 390", 2280, 1500,
 head("Why a password fails · R1 · 2026-12-04", "Sign-up: one reason, then what to do",
  "Make your account at 390, after the press. Each refusal takes the shipped slot under the meter with the danger edge (C1). The guide the reason names turns to a fail mark, so the fix is already in view (C2). Every frame is the shipped sign-up rendered with the shipped CSS (Low Sun). Copy is DRAFT for /copy-review.") +
 row(
  fig("q1-short-p", "Q2", "Too short", "<b>colin9!</b> Seven characters. The line says why and how many. <i>8 or more characters</i> fails.", kind="err"),
  fig("q1-common-p", "Q3", "Too common", "<b>Summer2024</b> ticks length and number, and Clerk still refuses it. <i>Not a common word, name or date</i> fails, which is the guide a number can't fix.", kind="err"),
  fig("q1-breach-p", "Q4", "Found in a breach", "<b>Trombone#47x</b> looked Good. Only the press can know it was in a breach. No guide explains it, so all three stay ticked (they are still true) and the line carries it alone.", kind="err"),
  fig("q1-email-p", "Q9", "Has your email", "<b>colin@mtg99</b> holds the email's name. Clerk has no answer for this, so our press checks first and never sends it (C3). The third guide fails, since the estimator reads the email as the player's own words.", kind="new"),
  fig("k5-breach-p", "K5", "Same lines on reset", "Choose a new password draws the same panel, so every line above reads the same here. Q4 shown.", kind="err"),
 ))
# ---- Sign-up, desktop
write("SignUp-Desktop.dc.html", "Sign-up refusals at 1280", 1440, 1420,
 head("Why a password fails · R1 · 1280×800", "Sign-up at desktop", "The same slot and the same fail mark. Nothing moves on desktop: the column is already in view.") +
 row(fig("q1-short-d", "Q2", "Too short", "", 640, "err", 12), fig("q1-common-d", "Q3", "Too common", "", 640, "err", 12)) +
 row(fig("q1-breach-d", "Q4", "Found in a breach", "", 640, "err", 12), fig("q1-email-d", "Q9", "Has your email", "", 640, "new", 12)))
# ---- Sign-in
write("SignIn.dc.html", "Sign-in failures", 2280, 1900,
 head("Why a password fails · R1 · Enter your password", "Sign-in: what we can say without saying an account exists",
  "Wrong password and no such account stay one line (C5). Too many tries is new: a rate limit and a locked account read the same words, with Clerk's wait (C6). Neither line says <i>account</i>, so neither tells anyone an email is on The 99.") +
 row(
  fig("k2-wrong-p", "P3", "Wrong, or no account", "<b>Shipped, unchanged.</b> One line for a wrong password, an unknown email and a code-only account (your 2026-11-11 cut). The next steps are the two presses right under it.", kind="was"),
  fig("k2-paused-p", "T1", "Too many tries", "A 429, or Clerk's <code>user_locked</code>. The wait comes from Clerk and reads through <code>waitPhrase</code>. No danger edge: the password may be right.", kind="new"),
  fig("k2-hour-p", "T1", "A long lock", "Clerk's lockout is an hour by default, so the same line says <i>1 hour</i>. A press during the pause shows the line again with the time left.", kind="new"),
  fig("k2-nowait-p", "T2", "No wait given", "If Clerk sends no wait, the line says <i>a few minutes</i> and never guesses a number.", kind="new"),
  fig("k2-failed-p", "Today", "Shipped failed line", "<b>Shipped.</b> What a 429 shows today. It stays for a real network failure only.", kind="was"),
 ) + sub("Desktop, 1280×800") +
 row(fig("k2-wrong-d", "P3", "Wrong, or no account", "", 640, "was", 12), fig("k2-paused-d", "T1", "Too many tries", "", 640, "new", 12)))
# ---- Rows
write("Rows.dc.html", "Guide row states", 2560, 2450,
 head("Why a password fails · R1 · guide rows", "Guide rows: checking, pass, fail, and the keyboard",
  "Four marks (C7). Open and pass ship today. Checking is new: the third guide only, while the estimator loads and the field holds text. Fail is new: after a press only, on the guide the refusal names. Before any press nothing is red (shipped call 4).") +
 row(
  fig("c-empty", "Open", "Empty field", "Shipped. Three rings before any typing.", 374, "was", 10),
  fig("c-checking", "Checking", "Estimator loading", "A dashed ring in <code>--fg-muted</code>, turning slowly under <code>motion-safe</code> (still under reduced motion). Screen readers hear <i>checking</i>. Length and symbol tick live meanwhile.", 374, "new", 10),
  fig("c-open", "Open", "Typing, weak", "Shipped. Open rings stay quiet ink.", 374, "was", 10),
  fig("c-pass", "Pass", "All met", "Shipped. <code>--accent</code> with the checkbox's tick.", 374, "was", 10),
  fig("c-fail", "Fail", "After the press", "<code>--danger</code> with ✕ in <code>--bg</code>, row text in body ink. Clears with the line on the next keystroke. Screen readers hear <i>not met</i>.", 374, "err", 10),
  fig("c-breach", "Fail", "A reason with no guide", "A breach names no guide, so nothing turns red but the line.", 374, "err", 10),
 gap=28) + sub("Phone, keyboard open (C8)") +
 row(
  fig("kb-checking", "Focus", "Typing, checking", "On focus the page brings the <b>Password</b> label 12px under the top, so field, meter, slot and guides all sit above the keyboard.", kind="new"),
  fig("kb-pass", "Focus", "All met", "The press stays above the keyboard on a 390×844 phone. On a shorter phone it may sit under it; the guides never do.", kind="new"),
  fig("kb-fail", "Fail", "Refused with the keyboard up", "The line sits in the same block, so a refusal is in view without a scroll jump. The field keeps the focus edge while focused.", kind="err"),
 ) + sub("Desktop focus, 1280×800") +
 row(fig("d-checking", "Focus", "Typing, checking", "Shipped focus edge. Nothing scrolls.", 640, "new", 12), fig("d-pass", "Focus", "All met", "", 640, "new", 12)))
# ---- Main
CALLS = [
 ("C1 One reason, then what to do.", "Every refusal names why in a few words, then the next step. It takes the shipped slot under the meter with the danger edge; the meter empties, as today."),
 ("C2 The guide it names fails.", "Too short fails <i>8 or more characters</i>. Too common and has your email fail <i>Not a common word, name or date</i>. A breach and too long name no guide, so the ticks stay true and the line carries it."),
 ("C3 Has your email is our check.", "Clerk has no code for it. On the press, before Clerk, a password holding the email's name (4+ characters) or the whole address, in any case, gets the line and is not sent. That is the press answering, so the press still never locks."),
 ("C4 Too long is copy only.", "Clerk's <code>form_password_length_too_long</code> and <code>form_password_size_in_bytes_exceeded</code> get their own line instead of the failed line. Too rare for a frame."),
 ("C5 Wrong and no account stay one line.", "P3 as shipped (your 2026-11-11 cut). Forgot password and Email me a code are the next steps right under it. Any split would say whether an email has an account."),
 ("C6 Too many tries.", "A 429 and Clerk's <code>user_locked</code> read the same words, with Clerk's wait through <code>waitPhrase</code> (<i>a few minutes</i> when none comes). No danger edge, no change to the presses. Today a lock shows P3 and a 429 the failed line."),
 ("C7 Four guide marks.", "Open and pass ship. Checking (dashed ring) is the third guide while the estimator loads. Fail (danger fill, ✕) shows after a press only."),
 ("C8 Keyboard open.", "On focus, phones bring the Password label 12px under the top, so the field, meter, slot and guides clear the keyboard. A refusal lands inside that block, so nothing jumps. Desktop doesn't move."),
]
COPY = [
 ("tooShort", "Q1, K5", "Use at least 8 characters.", "That password is too short. Use 8 or more characters."),
 ("tooWeak", "Q1, K5", "That password is too easy to guess. Try a longer one, or a few words together.", "That password is too common, so it’s easy to guess. Try three or four words together."),
 ("breached", "Q1, K5", "That password has appeared in a data breach, so it can’t be used. Choose a different one.", "That password was in a data breach, so it isn’t safe. Choose one you don’t use anywhere else."),
 ("hasEmail", "Q1, K5", "(none: Clerk takes it)", "That password has your email in it. Choose one without it."),
 ("tooLong", "Q1, K5", "We couldn’t do that. Try again.", "That password is too long. Use 72 characters or fewer."),
 ("paused(wait)", "K2", "That email or password isn’t right. (lock) / We couldn’t do that. Try again. (429)", "Too many tries. Try again in 14 minutes."),
 ("pausedNoWait", "K2", "as above", "Too many tries. Try again in a few minutes."),
 ("wrong", "K2", "That email or password isn’t right.", "Unchanged."),
 ("guideChecking", "Guides, screen readers", "(none)", ", checking"),
 ("guideFailed", "Guides, screen readers", "(none)", ", not met"),
]
calls = "".join(f'<div style="display:flex;flex-direction:column;gap:4px"><p style="margin:0;font:600 15px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</p><p class="cap" style="margin:0;font-size:13.5px;line-height:1.55;color:#A3A8B8">{d}</p></div>' for t, d in CALLS)
rows = "".join(f'<tr><td><code>{k}</code></td><td>{w}</td><td style="color:#959AAD">{a}</td><td style="color:#E6E8F0">{b}</td></tr>' for k, w, a, b in COPY)
write("Main.dc.html", "Why a password fails", 1600, 1500,
 head("Sign-up and sign-in · C5 / 1.5 · R1 · 2026-12-04", "Why a password fails",
  "When Clerk refuses a password, or sign-in fails, the player gets a plain reason and what to do next. Drawn over the shipped auth parts (<code>Field</code>, <code>SignLine</code>, <code>StrengthPanel</code>) at 390 and 1280. The third guide's logic fix is engineering's and is not drawn here. Boards: SignUp-Phone, SignUp-Desktop, SignIn, Rows.") +
 f'<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 48px">{calls}</div>' +
 sub("Copy for /copy-review (US English, no em dashes, DRAFT)") +
 f'<table style="border-collapse:collapse;font-size:13px;line-height:1.5;color:#A3A8B8;width:100%"><tr><th>Key</th><th>Where</th><th>Today</th><th>Draft</th></tr>{rows}</table>')
print("ok")
