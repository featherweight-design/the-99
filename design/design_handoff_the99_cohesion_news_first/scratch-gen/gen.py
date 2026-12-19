# Cohesion pass: news, buying and first run. R1 2026-12-19. python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, ".."); out = sys.argv[1]
BLOB = None  # repo copy: frames load from art/
SZ = json.load(open(os.path.join(ROOT, "art", "sizes.json")))
BG, FG, BODY, MUTE, LINE, PANEL, A = "#0F0D0B", "#EDE6D8", "#CFC7B8", "#A39A86", "#2E271E", "#16130F", "#E0A15E"
FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;display=swap" rel="stylesheet">'
def page(title, w, h, body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>
body{{margin:0}}
a{{color:{A}}}a:hover{{color:#F0B370}}
</style>
</helmet>
<div style="width: {w}px; min-height: {h}px; box-sizing: border-box; padding: 52px 64px 72px; background: {BG}; font-family: 'IBM Plex Sans', sans-serif; color: {FG}; display: flex; flex-direction: column; gap: 30px">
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
def kicker(t): return f'<p style="margin: 0; font: 500 12px/1 \'IBM Plex Mono\', monospace; letter-spacing: .12em; color: {A}">{t}</p>'
def head(t, sub, k="COHESION PASS · NEWS, BUYING, FIRST RUN · R1 · 2026-12-19"):
    return f'''<div style="display: flex; flex-direction: column; gap: 12px">{kicker(k)}
<h1 style="margin: 0; font: 700 36px/1.15 'IBM Plex Sans', sans-serif">{t}</h1>
<p style="margin: 0; font-size: 16px; line-height: 1.6; color: {BODY}; max-width: 1500px">{sub}</p></div>'''
def tag(t): return f'<span style="flex: none; font: 600 11px \'IBM Plex Mono\', monospace; letter-spacing: .06em; color: {BG}; background: {A}; border-radius: 5px; padding: 3px 7px">{t}</span>'
def rule(code, t):
    return f'<div style="display: flex; gap: 14px; align-items: flex-start">{tag(code)}<p style="margin: 0; font-size: 14.5px; line-height: 1.6; color: {BODY}">{t}</p></div>'
def panel(title, items, tone=LINE):
    inner = "\n".join(rule(c, t) for c, t in items)
    return f'''<section style="display: flex; flex-direction: column; gap: 12px; padding: 24px 28px; border: 1px solid {tone}; border-radius: 14px; background: {PANEL}">
<p style="margin: 0; font: 600 13px/1 'IBM Plex Mono', monospace; letter-spacing: .1em; color: {MUTE}">{title}</p>
{inner}</section>'''
def para(t): return f'<p style="margin: 0; font-size: 14.5px; line-height: 1.6; color: {BODY}">{t}</p>'
def img(k, sw, label):
    w, h = SZ[k]; sh = round(h * sw / w)
    return f'<img src="art/{k}.webp" alt="{label}" style="width: {sw}px; height: {sh}px; display: block; border-radius: 10px; border: 1px solid {LINE}">', sh
def fig(k, sw, label):
    i, sh = img(k, sw, label)
    lab = f'<p style="margin: 0; font: 600 12px \'IBM Plex Mono\', monospace; letter-spacing: .06em; color: {A if label.startswith("After") else MUTE}">{label}</p>'
    return f'<figure style="margin: 0; display: flex; flex-direction: column; gap: 8px; width: {sw}px; flex: none">{lab}{i}</figure>', sh + 28
DW, PW = 600, 280
def item(key, title, cap, calls="", desk=True, phone=True, before=True):
    figs, hs = [], []
    for dev, sw, on in (("desk", DW, desk), ("phone", PW, phone)):
        if not on: continue
        if before:
            f, h = fig(f"c1-b-{key}-{dev}", sw, f"Before · main · {'1300' if dev=='desk' else '390'}"); figs.append(f); hs.append(h)
        f, h = fig(f"c1-a-{key}-{dev}", sw, f"After · {'1300' if dev=='desk' else '390'}"); figs.append(f); hs.append(h)
    tags = "".join(tag(c) for c in calls.split()) if calls else ""
    hd = f'''<div style="display: flex; flex-direction: column; gap: 6px; border-top: 1px solid {LINE}; padding-top: 22px">
<div style="display: flex; gap: 10px; align-items: center">{tags}<h2 style="margin: 0; font: 600 20px 'IBM Plex Sans', sans-serif">{title}</h2></div>
<p style="margin: 0; font-size: 14px; line-height: 1.6; color: {MUTE}; max-width: 1600px">{cap}</p></div>'''
    row = f'<div style="display: flex; gap: 26px; align-items: flex-start">{"".join(figs)}</div>'
    return hd + row, max(hs) + 110
def board(title, sub, items, w=1960):
    body = head(title, sub); h = 260
    for html, ih in items: body += html; h += ih + 30
    return page(title, w, h, body), w, h

# ---------------- Main ----------------
NEWS = [
 ("N1", "<b>Announcements title takes the flow title</b> (22, 28 from desktop, bold), like Settings and the Collection screens. Was 23/28."),
 ("N2", "<b>One box per month on Announcements.</b> Each month is a deck box: ◆ band “December 2026 · 3”, still sticky, posts on hairlines inside. <i>6 of 15 · Show older</i> moves into the last box’s foot band. Was one long box with tiny mono month labels."),
 ("N3", "<b>What’s new and its sheet: day labels at the app’s label tracking</b> (Upcoming, Today, Earlier and the sheet’s count). Was .14em."),
 ("N4", "<b>Offer errors use the one error line</b> (MutationError, warning ink) in What’s new and the feed offer. Were red text."),
 ("N5", "<b>Announcements’ failed read</b> uses the shared failed line with its Try again. Was plain body ink with an underlined accent link."),
 ("P1", "<b>Precons title takes the flow title.</b> Was 24px regular."),
 ("P3", "<b>Precons with no results use ZeroState</b> (three diamonds, same words) with a ghost Clear the search. Was a hand-made block with an underlined link."),
 ("U1", "<b>Upgrade’s main press is bone</b> (PRIMARY), not accent-filled. When it can’t be pressed it dims to 0.5 like every other unavailable button."),
 ("U2", "<b>Back and Try another strategy</b> use the shared ghost button."),
 ("U3", "<b>Upgrade this precon / Upgrade this deck</b> become the shared hairline ghost button. Was an accent border with an accent wash, which the theme-accents ruling keeps for nav and switches only."),
 ("U4", "<b>While a run is out</b> the entry keeps its live status (“Upgrading toward Spells · 0:12”) and gains the busy edge, so it reads as waiting. It stays pressable: it opens the wait."),
 ("U5", "<b>Wait and Undo never dim.</b> The wait-stage press keeps its bone look with the busy edge (was a grey elevated block); the deck’s Undo keeps its ink while it works."),
 ("U6", "<b>Upgrade failed</b> uses the one error line in warning ink. Was red."),
 ("U7", "<b>Upgrade dialog title</b> matches the modal it sits in (18, 19 from desktop, bold); phone sheet gutter 18 → 16; the scrim uses the shared modal scrim."),
 ("U8", "<b>Upgrade labels</b> (step tracker, run kicker, picks, result facts, scroll hint) at the app’s label tracking; the result’s run title takes the bare band head. The strategy picks already match the guided build’s and stay."),
]
FIRST = [
 ("L1", "<b>Landing labels at the app’s label tracking</b>: section eyebrows (HOW IT WORKS…), demo tabs and steps, credits and theme-switch labels. Was .1 to .16em. The 99 wordmark keeps its wide lockup."),
 ("L2", "<b>Landing phone gutter 20 → 16</b>, the app’s."),
 ("L3", "<b>Tell me at launch follows the pending pattern:</b> bone primary, the label never changes to “Sending…”, the busy edge shows it working. A refusal uses the one error line and the warning edge on the field. Was accent-filled, swapped its label and used red."),
 ("I1", "<b>iPhone install sheet:</b> eyebrow at the app’s label tracking (11px regular, was 10px bold .14em), gutter 20 → 16."),
 ("I2", "<b>Route loading screens</b> take the notice title size (21/24, as 404 and Offline) and the 16 phone gutter. One shared component, so every route loader changes."),
 ("E1", "<b>Emails use the app’s colours.</b> Brass #C9A24B becomes the Low Sun accent; the button is bone with dark ink, like the app’s primary; body, fine print and box greys match their tokens. Georgia stays for headings because mail clients can’t load Cinzel."),
 ("E2", "<b>Email kickers at the app’s label tracking</b> (was .22em). The sign-in code keeps its wide spacing so the digits read apart."),
 ("A1", "<b>Sign-in, sign-up, join and the copy editor keep their words while they wait</b> (Send code, Email me a code instead, Forgot password?, Make my account, Continue with Google, Open pull request…): busy edge, the waiting word moves into the spoken name, as the landing panel already does. Continue with Google no longer dims to 0.5 while it checks. Countdowns (Send a new code in 0:42), Reset password and Try again are other actions and stay."),
 ("E3", "<b>Launch email credits copy matches the landing:</b> “nearly every writing tool at least twice before you pay anything”. Was “every writing tool at least twice (Suggested changes, up to 10 changes)”, which stopped being true when Suggested changes went to 1–2 credits."),
]
K8 = [
 ("O1", "<b>Out of a list</b> (a trade card taken out or gone, a picker card already promised): never see-through. The art turns grey inside a dashed edge and the name is struck through in muted ink. The reason (Taken out, No longer available, Promised, ⊘) stays at full strength."),
 ("O2", "<b>Expired</b>: nothing usable is drawn. The invite QR becomes an empty dashed slot holding its EXPIRED word; an expired friend card turns grey inside a dashed edge."),
 ("O3", "<b>Nothing there</b> (a zero finding, a used-up welcome lot): no strike, no dash. Words and marks drop to the muted grey instead of their colour."),
 ("O4", "<b>Waiting is not out.</b> Help me choose’s list while it re-reads stays at full strength with the busy edge (it was dimmed, which the pending pattern already forbids)."),
 ("Stays", "Card art you don’t own or a set is missing (set cells, dormant printings, sold-out wishlist, add-cards thumbnails) is ownership, already approved with the ! marks. Seat art for a player who is out keeps the tracker’s dims (#3795). Bracket neighbour dims and decorative illustrations are not content states."),
]
MEAN = [
 ("M1", "The expired invite QR no longer shows a code at all (O2). It couldn’t be scanned anyway."),
 ("M2", "Email buttons change from brass to bone, and the brass in the email’s pictures (mark tile, invite hand, launch fan) has to be regenerated with the new accent. Clerk’s sign-in mail templates are regenerated and re-pasted into Clerk."),
 ("M3", "The launch email’s credits line changes (E3)."),
 ("M4", "Upgrade’s wait press and entry stay focusable while busy (aria-busy, not disabled), as the pending pattern asks."),
]
QS = [
 ("Q1", "<b>Search rows “already in this deck” and applied suggestions</b> still draw at 0.5 + grey. They read as used content, so O1 would fit (grey art, dashed edge, no dim). They sit in the deck builder, which the other thread covers. <b>Recommend:</b> include them in this build under O1."),
 ("Q3", "<b>Sign-up’s first moment.</b> Before anything is pressed, Continue with Google reads “Checking your invitation…”, disabled, while the invite is read. <b>Recommend:</b> treat it as waiting too: it keeps “Continue with Google” with the busy edge until the check ends."),
 ("Q2", "<b>Landing field vs sign-in fields.</b> The launch field now errors in warning ink; sign-in and sign-up keep red, which the error ruling exempts for auth. <b>Recommend:</b> keep both as they are."),
]
LEFT = ("Left alone on purpose: the jump-to-month sheet, the archive skeleton rows, the feed kind chips, the launch loader and the install header slot (no drift), the Sign in button on the landing (no shared button matches, and the signed-out block draws the same one), Precons’ 22px desktop gutter (Decks uses 22 too). "
        "Noticed outside this pass and passed on: Make a new QR and Start the deck are accent-filled, deck Apply still swaps to “Applying…”, and the landing’s desktop credits line still says “(Suggested changes, up to 10 changes)”.")
b = head("News, buying and first run in today’s language",
  "A cohesion pass on the areas due a look in the news, buying and first-run flows, plus the one design call left from the pending pattern: how content that is out looks. Every frame is the shipped component rendered from current main (86d3a404) with the shipped CSS. <b>Before</b> = main, <b>After</b> = main with the proposal applied in source, so anything not named here is exactly as shipped. Copy is unchanged except E3. Deck building, playing and friends screens are in the other thread.")
b += f'<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 26px">{panel("NEWS AND BUYING · ANNOUNCEMENTS, WHAT’S NEW, PRECONS, PRECON UPGRADE", NEWS)}<div style="display: flex; flex-direction: column; gap: 26px">{panel("FIRST RUN · LANDING, INSTALL, LOADERS, EMAILS", FIRST)}{panel("CONTENT THAT IS OUT (K8) · THE DESIGN CALL", K8, "#5A3E1E")}</div></div>'
b += f'<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 26px">{panel("WHAT CHANGES MEANING, NOT JUST LOOK", MEAN, "#5A3E1E")}{panel("QUESTIONS", QS)}</div>'
b += para(LEFT)
b += para("Boards: News · Precons · Upgrade · Landing · Install and loaders · Sign-in and join · Emails · Content out. Each surface at 1300 and 390, Before beside After.")
MAIN_H = 1800
files = {"Main.dc.html": (page("Cohesion pass · calls", 1960, MAIN_H, b), "The calls", 1960, MAIN_H)}

def add(name, title, sub, items):
    html, w, h = board(title, sub, items); files[name] = (html, title, w, h)
add("News.dc.html", "News: Announcements and What’s new", "Announcements archive and Home’s What’s new section with its sheet.", [
 item("N-archive", "Announcements", "Two months of posts. Each month becomes its own box with the ◆ band; the count and Show older sit in the last box’s foot.", "N1 N2"),
 item("N-foot", "Announcements, the read fails", "The foot after a failed read of older posts: the one error line and Try again.", "N5"),
 item("N-whatsnew", "What’s new on Home", "Upcoming, Today and Earlier labels at the label tracking. The section head was already current.", "N3"),
 item("N-sheet", "What’s new sheet", "Day labels and the count in the sheet’s head.", "N3"),
])
add("Precons.dc.html", "Buying: Upcoming precons", "The Precons page with Announced open, and the no-results state.", [
 item("P-list", "Precons with Announced open", "Only the title changes. The Announced group and year boxes were already deck boxes.", "P1"),
 item("P-none", "No precons match", "ZeroState with the same words.", "P1 P3"),
])
add("Upgrade.dc.html", "Buying: Precon upgrade", "The upgrade entry on a precon and on a deck, the flow at a pick, while it runs, when it fails, and the result.", [
 item("U-entry", "Upgrade this precon, idle and running", "Accent outline and wash become the hairline ghost button; running keeps its status and gains the busy edge.", "U3 U4"),
 item("U-deck", "Upgrade this deck, idle and running", "Same change on the deck page’s band.", "U3 U4"),
 item("U-pick", "Upgrade at the Strategy pick", "Bone primary, ghost Back, title at the modal’s size, 16 gutter.", "U1 U2 U7 U8"),
 item("U-wait", "Upgrade running", "The press keeps its bone look with the busy edge instead of a grey disabled block.", "U5"),
 item("U-failed", "Upgrade failed", "The one error line in warning ink; bone Try again, ghost Back.", "U1 U2 U6"),
 item("U-result", "Upgrade result", "Run title takes the bare band head; fact labels at the label tracking; ghost Try another strategy.", "U2 U8"),
])
add("Landing.dc.html", "First run: Public landing", "The signed-out landing, and Tell me at launch while it sends and when it is refused.", [
 item("LF", "Landing, full page", "Labels at the label tracking and the 16 phone gutter. Everything else is as shipped.", "L1 L2"),
 item("LW", "Tell me at launch, sending", "Bone primary, label unchanged, busy edge.", "L3"),
 item("LE", "Tell me at launch, refused", "One error line and the warning edge on the field.", "L3"),
])
add("Install.dc.html", "First run: Install and loaders", "The iPhone install sheet and the shared route loading screen. The launch loader and the header Install slot have no drift and are not redrawn.", [
 item("IS", "Add to Home Screen sheet (Safari)", "Eyebrow at the label tracking, 16 gutter.", "I1"),
 item("RL", "Route loading screen", "Notice title size and the 16 phone gutter.", "I2"),
])
add("Auth.dc.html", "First run: Sign-in, sign-up, join and copy editor", "Presses that still swapped their word while waiting, each drawn mid-wait.", [
 item("JN", "Join, Send code", "Keeps Send code with the busy edge. Was Sending code…", "A1"),
 item("SI", "Sign in, Email me a code instead", "Keeps its word with the edge under it. Was Sending code…", "A1"),
 item("SU", "Sign up, Make my account", "Keeps its word. Was Making your account…", "A1"),
 item("SG", "Sign up, Continue with Google", "Full ink with the edge; was dimmed and read Checking your invitation…", "A1 Q3"),
 item("CE", "Copy editor tray, Open pull request", "Keeps its word. Was Opening pull request…", "A1"),
])
add("Emails.dc.html", "First run: Emails", "Sign-in code, friend invite and launch emails as their builders make them. The pictures inside still carry brass until they are regenerated (M2).", [
 item("EM-code", "Sign-in code", "Accent and kicker; the code keeps its wide spacing.", "E1 E2"),
 item("EM-invite", "Friend invite", "Bone button, accent kicker and diamonds.", "E1 E2"),
 item("EM-launch", "Launch email", "Bone buttons, token greys, and the credits line (E3).", "E1 E2 E3"),
])
add("Out.dc.html", "Content that is out (K8)", "The rule drawn on every surface that still dims content. Real components, Before = main, After = the rule.", [
 item("rule", "The rule on a trade tile and row", "In, taken out, gone and out with no art, from the real trade Card and side list.", "O1", phone=False),
 item("trade", "A friend’s offer with a card taken out and one gone", "Grey art in a dashed edge, struck names; Taken out and No longer available stay full strength.", "O1"),
 item("picker", "Trade picker, every copy promised", "Ghalta is grey in a dashed edge beside live tiles; Promised stays.", "O1"),
 item("qr", "Invite QR, expired", "An empty dashed slot with EXPIRED; the line and Make a new QR are unchanged.", "O2"),
 item("friend", "Friend link, expired", "The card back turns grey inside a dashed edge, word in muted ink. No see-through.", "O2"),
 item("findings", "What is in this deck with two zeros", "Zero rows keep full strength; their marks and figures drop to muted grey.", "O3"),
 item("welcome", "Welcome strip, lot used up", "The lot’s mark draws in muted grey on the surface, no dim.", "O3"),
 item("choose", "Help me choose while it re-reads", "Full strength with the busy edge at the foot of each list.", "O4"),
])
os.makedirs(out, exist_ok=True); x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html); boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-19T06:30:00Z"}, "title": "Cohesion pass: news, buying and first run", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"))
print({k: (v[2], v[3]) for k, v in files.items()})
