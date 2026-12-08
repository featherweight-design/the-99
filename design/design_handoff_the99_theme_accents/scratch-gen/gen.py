# Theme accents R1 (2026-12-08): canvas boards. python3 gen.py <outdir>
import json, os, sys
REPO = sys.argv[1] == "repo"
out = sys.argv[2] if REPO else sys.argv[1]
os.makedirs(out, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "..", "art")
BLOB = json.load(open(os.path.join(ART, "..", "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ART, "sizes.json"))).items()}
FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
A = "#E8A25C"
THEMES = [("amonkhet", "Amonkhet · Low Sun"), ("kamigawa", "Kamigawa · Neon Rain"), ("ixalan", "Ixalan · Canopy"), ("phyrexia", "New Phyrexia · Oil Haze"), ("eldraine", "Eldraine · Witching Hour"), ("kaldheim", "Kaldheim · First Frost")]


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


def head(t, sub):
    return f'''<div style="display:flex;flex-direction:column;gap:10px">
<h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif;color:#E6E8F0">{t}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1500px">{sub}</p>
</div>'''


def tag(t):
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:#0A0B0F;background:{A};border-radius:5px;padding:2px 7px;white-space:nowrap">{t}</span>'


def fig(key, label, cap="", t=None, show=None, clip=None):
    """clip: CSS px height of the visible window (top of the image)."""
    w, h = SZ[key]
    sw = show or w
    sh = round(h * sw / w)
    vh = min(sh, clip) if clip else sh
    lab = (tag(t) if t else "") + f'<p style="margin:0;font:600 14px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{label}</p>'
    capp = f'<figcaption style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</figcaption>' if cap else ""
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:10px;width:{sw}px;flex:none">
<div style="display:flex;gap:8px;align-items:center">{lab}</div>
<div style="width:{sw}px;height:{vh}px;overflow:hidden;border-radius:14px;border:1px solid #262A35">
<img src="{('art/' + key + '.webp') if REPO else BLOB[key]}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block">
</div>
{capp}
</figure>'''


def row(*figs, gap=32):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"


def h2(t, sub=""):
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1500px">{sub}</p>' if sub else ""
    return f'<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid #262A35;padding-top:24px"><h2 style="margin:0;font:600 20px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</h2>{s}</div>'


def rule(code, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;min-width:30px;text-align:center;font:600 13px 'IBM Plex Mono',monospace;color:#0A0B0F;background:{A};border-radius:6px;padding:3px 7px">{code}</span>
<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">{t}</p>
</div>'''


def panel(title, inner, w=None):
    ws = f"width:{w}px;flex:none;" if w else "flex:1;min-width:0;"
    return f'''<section style="{ws}box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:24px 26px;border:1px solid #262A35;border-radius:14px;background:#11131A">
<h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{title}</h2>
{inner}
</section>'''


def para(t):
    return f'<p style="margin:0;font-size:14px;line-height:1.65;color:#C9CDDA">{t}</p>'


def th(t):
    return f'<h3 style="margin:0;font:600 16px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</h3>'


CON = json.load(open(os.path.join(HERE, "contrast.json")))
NAMES = dict(THEMES)


def table(headers, rows):
    th = "".join(f'<th style="text-align:left;padding:10px 12px;font:600 12px \'IBM Plex Mono\',monospace;letter-spacing:.04em;color:#959AAD;border-bottom:1px solid #262A35">{h}</th>' for h in headers)
    trs = "".join("<tr>" + "".join(f'<td style="padding:10px 12px;font-size:13.5px;line-height:1.5;color:#C9CDDA;border-bottom:1px solid #1C1F29">{c}</td>' for c in r) + "</tr>" for r in rows)
    return f'<table style="border-collapse:collapse;width:100%"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table>'


def sw(h):
    return f'<span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:{h};border:1px solid #3A3F4D;vertical-align:-1px;margin-right:6px"></span><code>{h}</code>'


def label_section():
    rows = [[NAMES[r["theme"]], sw(r["ground"]), sw(r["wash"]), f'<b>{r["label"]:.2f}</b> (<code>--fg</code>)', f'{r["icon"]:.2f} (<code>--accent-text</code>)', f'{r["old"]:.2f}' + (" &#10007;" if r["old"] < 4.5 else ""), f'{r["idle"]:.2f}'] for r in CON]
    x = row(panel("A5: accent on the icon, label stays --fg", "".join([
        rule("A5", "<b>The current page&#8217;s label is <code>--fg</code>; the accent stays on the icon and the wash.</b> Phone tab bar and the touch rail&#8217;s label alike (<code>[data-rail-label]</code>). Before, the 9px label took <code>--accent-text</code> with the icon and measured 4.38 on Oil Haze&#8217;s wash. No token changes: the wash keeps 16% in every theme."),
        rule("Grounds", "Both bars sit on <code>--surface-rail</code> in every theme (TabBar and NavRail <code>background</code>). The wash is <code>color-mix(in oklab, var(--accent) 16%, transparent)</code>, so the active slot&#8217;s ground is 16% accent over <code>--surface-rail</code>, given below and checked against the rendered pixels."),
        rule("Why not a stronger wash", "Lifting Phyrexia&#8217;s wash to clear 4.5 on the label needs a theme-only exception and still leaves the label near the floor; <code>--fg</code> clears 8.88:1 at worst, and the icon only needs 3:1."),
    ]), w=900), panel("Contrast on the active slot (AA: text 4.5, icon 3.0)", table(["Theme", "Ground (--surface-rail)", "Active slot (16% wash)", "Label, now", "Icon", "Label before", "Idle label (--fg-faint on ground)"], rows)))
    x += row(*[fig(f"tb-a2-{k}", n, show=600) for k, n in THEMES], gap=24)
    return x

boards, order = {}, []


def emit(name, title, w, h, body, x, y):
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": y, "w": w, "h": h, "title": title}
    order.append(name)


# ---------------- Main ----------------
if REPO:
    m = head("Theme accents: place and choice (option A, approved 2026-12-08)",
        "Hugh (2026-12-08): pull each theme&#8217;s accent into the UI more intentionally; he picked option A. Every frame is the real Collection or Decks page rendered from main (de531614) with proposal.diff applied, beside main as it ships, in all six themes.")
    m += row(panel("The rule", "".join([
        rule("A1", "<b>Where you are and what&#8217;s picked wear the accent.</b> They take the chosen look the pressed filter chip already ships: a 16% accent wash (<code>color-mix(in oklab, var(--accent) 16%, transparent)</code>) with a 1px accent ring, or accent ink on a nav slot."),
        rule("A2", "<b>Nav:</b> the rail&#8217;s and the phone tab bar&#8217;s current page take the wash and <code>--accent-text</code> on icon and label (was <code>--elevated</code> / <code>--surface-inset</code> and <code>--fg</code>)."),
        rule("A3", "<b>Switches and toggles:</b> <code>SegmentedSwitch</code>&#8217;s chosen segment (28 mounts), <code>ViewToggle</code>&#8217;s pressed view and the desktop Any/Exactly pair in <code>ColourControl</code> take the wash and a 1px accent ring; label stays <code>--fg</code>."),
        rule("A4", "<b>Unchanged:</b> buttons stay bone (refresh ruling 2), the six statuses keep their inks (ruling 3), tab underlines, chips, busy edge and focus rings as shipped. Ruling 3 now reads: colour is status, plus the accent for place and choice."),
    ]), w=900), panel("Open", "".join([
        rule("Q1", "<b>To buy beside a chosen switch</b> share a hue; shape keeps them apart. Seen on every Decks frame."),
        rule("Q2", "<b>Phyrexia murmurs:</b> Oil Haze&#8217;s low-chroma accent makes A faint there. A follow-up could lift its wash; the token is untouched."),
        rule("Q3", "<b>Tab bar label:</b> takes the accent with the icon; clears 4.5:1 on the solid ground in all six themes but sits on the wash. Icon-only accent is a one-line change."),
    ])))
    m += h2("Tab bar label (A5, 2026-12-08)", "Audit follow-up: the label in --accent-text failed AA on Oil Haze. The label is --fg now; the icon keeps the accent.")
    m += label_section()
    m += h2("Amonkhet, Decks at 1300")
    m += row(fig("d13-today-amonkhet", "Today", show=880, clip=360), fig("d13-a2-amonkhet", "A", show=880, clip=360, t="A"))
    m += h2("Kamigawa, Collection at 1300", "Green lit, so the desktop Any/Exactly pair shows its chosen segment; grid view chosen.")
    m += row(fig("c13-today-kamigawa", "Today", show=880), fig("c13-a2-kamigawa", "A", show=880, t="A"))
    emit("Main.dc.html", "Place and choice", 2000, 2540, m, 0, 0)
else:
    m = head("Theme accents: three ways to go further",
        "Hugh (2026-12-08): pull each theme&#8217;s accent into the UI more intentionally across the app. Every frame below is the real Collection or Decks page rendered from main (de531614); &#8220;Today&#8221; is main as it ships, A is a code change in the worktree, B and C are A plus one more layer. Each option is drawn in all six themes on its own board.")
    m += row(panel("Where the accent lives today", "".join([
        para("The refresh rulings hold it back on purpose: <b>colour is status only</b> (To buy is the accent) and <b>one filled button per screen, in bone</b>. Outside status it already shows in four places, and those are what read so well on the undim boards:"),
        rule("1", "The tab underline on Collection&#8217;s and the deck page&#8217;s tabs."),
        rule("2", "A pressed filter: the lit pip&#8217;s ring, a pressed quick chip, a chosen chip in the phone filter sheet (accent border, 16% accent wash, bone label)."),
        rule("3", "The busy edge on a waiting press, and every focus ring."),
        rule("4", "Counts and links in accent ink (&#215;N, Add +, the logo&#8217;s diamonds)."),
        para("Everything else that says &#8220;you are here&#8221; or &#8220;this one&#8221; is grey: the rail and tab bar&#8217;s current page, every segmented switch (28 surfaces share one component), the grid/list toggle and the desktop Any/Exactly pair."),
    ]), w=900), panel("The three options", "".join([
        rule("A", "<b>Place, choice and progress.</b> Everything that says where you are or what&#8217;s picked takes the chip&#8217;s shipped chosen look: 16% accent wash plus accent ring or ink. Rail and tab bar current page (wash, accent icon and label), every <code>SegmentedSwitch</code>, the view toggle, desktop Any/Exactly. Buttons stay bone, statuses unchanged. Five class strings in four files."),
        rule("B", "<b>A, plus the primary button.</b> The screen&#8217;s one filled button (New deck here) fills with the accent, label in <code>--bg</code>. Retires refresh ruling 2: To buy and &#8220;press me&#8221; would share a colour."),
        rule("C", "<b>A, plus headings.</b> Page titles and section heads take <code>--accent-text</code>, so every page carries its theme even with nothing selected. Collection has no primary button, so B doesn&#8217;t change it."),
        rule("Rec", "<b>A.</b> It spends the accent where the app already spends it (the chip&#8217;s chosen look), on things that change as you move, so the colour keeps meaning something. B blurs To buy; C is the loudest at rest and the Cinzel/Chakra titles carry the theme already."),
    ])))
    m += row(panel("Things to look at", "".join([
        rule("Q1", "<b>To buy beside a chosen switch.</b> On the Decks frames the &#8220;Decks&#8221; segment and the To buy pill are the same hue. Shape keeps them apart (pill vs segment), and in B the button joins them. Board B shows it in every theme."),
        rule("Q2", "<b>Phyrexia murmurs.</b> Oil Haze&#8217;s accent is low chroma (refresh gap 2), so A barely reads there. A follow-up could lift its wash to ~22%; I&#8217;ve left the token alone."),
        rule("Q3", "<b>Tab bar label ink.</b> In A the phone tab bar&#8217;s 9px label takes the accent with the icon. It clears 4.5:1 on the solid ground in every theme but sits on the 16% wash; the icon-only alternative is one line."),
    ])))
    m += h2("Amonkhet, Decks at 1300", "Same page, four ways. The current page in the rail, the Decks/Games/Stats switch, then New deck (B) and the title (C).")
    m += row(fig("d13-today-amonkhet", "Today", show=880, clip=360), fig("d13-a-amonkhet", "Option A", show=880, clip=360, t="A"))
    m += row(fig("d13-b-amonkhet", "Option B", show=880, clip=360, t="B"), fig("d13-c-amonkhet", "Option C", show=880, clip=360, t="C"))
    m += h2("Kamigawa, Collection at 1300", "Green lit, so the desktop Any/Exactly pair shows its chosen segment; grid view chosen on the right.")
    m += row(fig("c13-today-kamigawa", "Today", show=880), fig("c13-a-kamigawa", "Option A", show=880, t="A"))
    emit("Main.dc.html", "Three ways to go further", 2000, 2220, m, 0, 0)

# ---------------- A ----------------
AK = "a2" if REPO else "a"
a = head("Option A: place, choice and progress", "Collection at 1300 (rail, Any/Exactly with green lit, grid toggle) and Decks at 390 (tab bar, Decks/Games/Stats switch), today beside A, in all six themes.")
for k, n in THEMES:
    a += th(n)
    a += row(fig(f"c13-today-{k}", "Today", show=900), fig(f"c13-{AK}-{k}", "A", show=900, t="A"))
a += h2("Phones: Decks at 390", "Each theme: today, then A.")
pairs = [row(fig(f"d39-today-{k}", n, show=290), fig(f"d39-{AK}-{k}", "A", show=290, t="A"), gap=16) for k, n in THEMES]
a += row(*pairs[:3], gap=48) + row(*pairs[3:], gap=48)
a += h2("Phones: Collection at 390", "The list/grid toggle and the Collection tab in the tab bar.")
pairs = [row(fig(f"c39-today-{k}", n, show=290), fig(f"c39-{AK}-{k}", "A", show=290, t="A"), gap=16) for k, n in THEMES]
a += row(*pairs[:3], gap=48) + row(*pairs[3:], gap=48)
emit("Option-A.dc.html", "Option A in six themes", 2000, 5200, a, 2080, 0)

if not REPO:
    # ---------------- B ----------------
    b = head("Option B: A, plus the primary button", "Decks: New deck fills with the accent. The To buy pill is on every frame so the collision is visible.")
    for k, n in THEMES:
        b += th(n)
        b += row(fig(f"d13-a-{k}", "A", show=900, clip=330, t="A"), fig(f"d13-b-{k}", "B", show=900, clip=330, t="B"))
    b += h2("Phones: Decks at 390")
    pairs = [row(fig(f"d39-a-{k}", n + " · A", show=290, clip=440), fig(f"d39-b-{k}", "B", show=290, clip=440, t="B"), gap=16) for k, n in THEMES]
    b += row(*pairs[:3], gap=48) + row(*pairs[3:], gap=48)
    emit("Option-B.dc.html", "Option B in six themes", 2000, 4000, b, 4160, 0)

    # ---------------- C ----------------
    c = head("Option C: A, plus headings", "Page titles and section heads in the accent ink.")
    for k, n in THEMES:
        c += th(n)
        c += row(fig(f"c13-a-{k}", "A", show=900, t="A"), fig(f"c13-c-{k}", "C", show=900, t="C"))
    c += h2("Phones: Decks at 390")
    pairs = [row(fig(f"d39-a-{k}", n + " · A", show=290, clip=440), fig(f"d39-c-{k}", "C", show=290, clip=440, t="C"), gap=16) for k, n in THEMES]
    c += row(*pairs[:3], gap=48) + row(*pairs[3:], gap=48)
    emit("Option-C.dc.html", "Option C in six themes", 2000, 3300, c, 6240, 0)


if not REPO:
    lb = head("Tab bar label contrast (A5)", "Audit follow-up on #3797 (2026-12-08): the 9px label in --accent-text on the 16% wash measured 4.38:1 on Oil Haze. Fix: the label stays --fg, the icon keeps the accent. Rendered from main with the updated proposal diff.")
    lb += label_section()
    lb += h2("Phones: Decks at 390 with A5", "Tab bar at the foot of each frame.")
    pairs = [fig(f"d39-a2-{k}", n, show=290, t="A5") for k, n in THEMES]
    lb += row(*pairs, gap=24)
    emit("Label.dc.html", "Tab bar label (A5)", 2000, 1960, lb, 8320, 0)

json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-08T22:00:00Z"}, "title": "Theme accents across the app", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("ok", order)
