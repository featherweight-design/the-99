# Set release R1 (2026-12-18): canvas boards. python3 gen.py <outdir>
import json, os, sys
out = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json")))
SUPPORT = "./support.js"
def src(k): return f"art/{k}.webp" if os.environ.get("REPO") else BLOB[k]
FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
A = "#E8A25C"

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
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1300px">{sub}</p>
</div>'''

def tag(t):
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:#0A0B0F;background:{A};border-radius:5px;padding:2px 7px">{t}</span>'

def fig(key, w, h, label, cap, show_w=None, t=None):
    sw = show_w or w
    sh = round(h * sw / w)
    lab = (tag(t) if t else "") + f'<p style="margin:0;font:600 14px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{label}</p>'
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:10px;width:{sw}px;flex:none">
<div style="display:flex;gap:8px;align-items:center">{lab}</div>
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:14px;border:1px solid #262A35">
<figcaption style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</figcaption>
</figure>'''

def row(*figs, gap=40):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"

def h2(t, sub=""):
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1300px">{sub}</p>' if sub else ""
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
    return f'<p style="margin:0;font-size:14px;line-height:1.65;color:#C9CDDA;max-width:1400px">{t}</p>'

def fig2(key, label, cap, t=None, show=None):
    w, h = SZ[key]
    return fig(key, w, h, label, cap, show_w=show, t=t)

SZ = {k: tuple(x) for k, x in json.load(open(os.path.join(HERE, 'sizes.json'))).items()}
files = {}
def rules(items): return "\n".join(rule(c, t) for c, t in items)

ANSWER = ("<b>One release page per set, for signed-in readers, opened from a Home card on release day.</b> "
 "Fixture: <i>Nauctis: The Sunken Realm</i> (NAU + NAC as one release), out Thu Feb 5 2027, with the cards Scryfall has revealed as of Dec 18. "
 "The page stacks the app's own blocks under a hero: <b>For your decks</b> (the set page's DeckBox + card cells), <b>New commanders</b>, "
 "<b>The Commander decks</b> (precon tiles with <i>you own N of 100</i>), <b>The story</b>, <b>Your set</b>, <b>Friends</b>. "
 "Release day fits by colour; from about day 14 EDHREC's picks take over and new commanders gain <i>Build around</i>.")
CALLS = [
 ("R1", "<b>Route and door.</b> <code>/release/{code}</code> (signed in; the set page's <code>/sets/{code}</code> stays as is). Doors: Home's release card, What's new's Release item, the push, the set page's <i>See the release</i> line. Signed out: the public set page, no personal blocks (L12; public release page later)."),
 ("R2", "<b>Hero and the three cards.</b> Kicker <i>RELEASE · OUT NOW</i>, set name in the display face, the line, the date, over the set's E look (R12). <b>Centre: the set's headliner</b>, the card Wizards names in its Collecting article (Nauctis: Abyssal Lotus) and Scryfall tags <code>is:headliner</code>; the tag can lag before release, and Universes Beyond sets can have several, so the release record holds the pick and an admin can override. <b>Sides: two precon face commanders</b> (the commander on each deck's box), admin-swappable. No headliner on file: the most expensive new mythic."),
 ("R3", "<b>For your decks, release day: In this deck’s colours.</b> The shipped new-in rule (new card, inside the deck's colour identity, not already in it), ranked by EDHREC rank then price. One DeckBox per deck with any, in Last played order, up to 6 cells at 1300 and 3 on phone, then <i>N more in the set ›</i> to the set page filtered to that deck. Caption: <i>EDHREC picks from about Feb 19</i>."),
 ("R4", "<b>For your decks, from day 14: EDHREC picks for {commander}.</b> Same box, EDHREC's new-cards list in its order; a deck with none drops out (4 decks → 3). <i>Open in Consider ›</i> on every box opens Consider's <i>New in {set}</i> shelf (shipped)."),
 ("R5", "<b>New commanders.</b> Every new legend that can lead, release day on, with price. Day 0 line: <i>Build around them from about Feb 19, once their EDHREC pages are in.</i> From day 14 each gets <i>Build around ›</i> (guided build) with <i>1–2 credits</i> under it."),
 ("R6", "<b>The Commander decks.</b> The shipped PreconTile with <i>you own N of 100</i>; Premium editions are the same deck (one tile). Tiles without box art draw the shipped <i>no art on file</i> plate (3 of 4 here: Scryfall has no NAC deck art yet)."),
 ("R7", "<b>The story.</b> <i>Read the story on Wizards ›</i> from day 0 (Magic Story, free). From the Lore launch (Feb 15) the current <i>Into Nauctis</i> piece and the next date sit under it (stand-in title)."),
 ("R8", "<b>Your set and Friends.</b> <i>You own 14 of 271 · Open the checklist ›</i> (the set page's checklist). Friends with spares from the set: Colin 3, Peter 1, each with <i>Trade ›</i> into the shipped trade picker. No friends with spares: the block is not drawn."),
 ("R9", "<b>Home's release card.</b> The lead slot on release day for 7 days (Releases outranks every kind but a trade). Fan, kicker <i>RELEASE · 6h ago</i>, <i>Nauctis: The Sunken Realm is out</i>, one line, filled <i>See the release ›</i>, ✕ dismisses as any lead. Two releases overlapping: the newest owns it."),
 ("R10", "<b>Settings › Notifications: Releases</b> first, in-app and push on by default. <i>When a set with Commander decks comes out: its page, what fits your decks, one push.</i> New sets now reads <i>When any other set comes out.</i>; a release's push stands in for its new-set and new-precon pushes."),
 ("R11", "<b>One push, release morning</b> (9am local, quiet hours kept): <i>Nauctis: The Sunken Realm is out</i> · <i>New cards in the colours of 4 of your decks, and four Commander decks.</i> Opens the release page. Readers with no fitting deck get the push without the deck clause."),
 ("R12", "<b>E: the set's look (page + Home).</b> The hero and Home's release card wear the set's E: its ambient layer (Nauctis caustics, Darkhold red smoke + glyphs, Kamigawa neon rain, Zhalfir sun-dial + time rings) plus A's light running the border, and the three cards floating. Loops while on screen; reduced motion draws the still frame. Replaces R1's card-deal Moment."),
 ("R13", "<b>Release-day takeover, once per release.</b> The first app open on release day (any page) opens a full-screen D for the set (Nauctis: wash only, no swell). It never leaves by itself: <i>See the release ›</i> opens <code>/release/{code}</code>; ✕ or Esc lands where the reader was going. About 1.3s in, D settles into E's resting state in place. Reduced motion opens already settled. Seen state per reader per release, any device."),
 ("R16", "<b>Full art on the release page.</b> Every card cell on the release page (For your decks, New commanders) shows its art at full strength, owned or not: seeing the new art is the fun of a release (Hugh 12-18). Missing keeps the set grid's other two carriers, the dashed edge and the price tag; only the 50% dim goes. The set page and its checklist keep the dim. SetCell <code>showcase</code> prop."),
 ("R17", "<b>Preview route (Hugh 12-18, approval).</b> <code>/release/{code}/preview</code>, admins only, on staging and production, from the moment a release record exists. A dashed <i>Preview · admins only</i> bar over the reader's page pins the stage (<i>Announced · Release day · Day 14</i>) and the as-of date; <i>Play the takeover</i> runs it again without touching anyone's seen state. Works with RELEASE_ENABLED off, so each 2027 release is checked before it goes out."),
 ("R18", "<b>Release records live in code.</b> Each release (set codes, street date, headliner, face commanders, story URL, theme, Lore arc) is one entry in a typed data file, changed by PR, like Lore's arcs. No admin editor this round; the preview route is how an entry is checked."),
 ("R14", "<b>Buy the precons.</b> <i>Buy the deck at {store} ↗ · Change store</i> under a precon page's meta line; <i>Buy the {set} decks at {store} ↗</i> under the release page's tiles. The reader's store (Settings › Store), its sealed product search by name, so plain and Premium editions both show. No affiliate tags. Every precon page, old or new: older decks still sell sealed."),
 ("R15", "<b>Decklists in the Announced stage.</b> Wizards posts a set's Commander decklists 2–4 weeks before release (Lorwyn Eclipsed Jan 6 for Jan 23, Strixhaven Apr 1 for Apr 24, Star Trek Oct 29 for Nov 13). The shipped <i>Commander decklists</i> kind and early list pages stay; once the post lands, the countdown door reads <i>Decklists are out ›</i> to the release's early lists."),
]
GAPS = [
 ("G1", "<b>Release record.</b> Admin-kept: set codes (main + Commander), release date, headliner card, story URL, Lore arc. Nothing in the catalog holds a headliner or a story link today."),
 ("G2", "<b>Feed kind <code>release</code>.</b> New catalog kind, default on (CATALOG_KINDS, DEFAULT_ON_KINDS, LEAD_PRIORITY after trade, PUSH_OUTBOX_KINDS + check-constraint migration). One item per release; it replaces that set's new-set and new-precon items and pushes."),
 ("G3", "<b>Counts in copy.</b> <i>Four decks</i> / <i>four Commander decks</i> and <i>Into Nauctis</i> are fixture words in the draft copy; the build counts precons and reads the arc name."),
 ("G4", "<b>Behind RELEASE_ENABLED.</b> Typed PostHog events (release_viewed, release_deck_open, release_build_around, release_dismissed). Page cached per reader for the fits block only."),
 ("G6", "<b>Per-set theme.</b> Each release's E/D/takeover is a small theme (ambient, border colours, big moment) kept with the release record; four drawn for 2027 in the prototype. A set with no theme gets a plain border light."),
 ("G7", "<b>Build rule: compositor-only motion.</b> Border = a static conic layer rotating under a ring mask; ambient tiles drawn once and translated; no blend modes or blur on moving layers; the D→E handoff fades one container's opacity. Measured at 4× CPU throttle: rest frames 17–21ms."),
 ("G8", "<b>Store sealed URLs are drafts.</b> Mana Pool's sealed search path, TCGplayer's Sealed Products filter and Card Kingdom's sealed tab need checking from a network that reaches them (this rig can't)."),
 ("G5", "<b>Fixture numbers are illustrative:</b> 271 cards, deck counts, owned counts. Three prices are stand-ins (Citadel, Serpent, Xeketh)."),
]
QS = [
 ("Q1", "<b>Settled in R2:</b> the headliner rule in R2 (Wizards headliner, admin override) replaces the admin-only pick."),
 ("Q2", "<b>Release day fit ranking.</b> Drawn: EDHREC rank then price inside the deck's colours. EDHREC rank barely exists in week one; price alone may read better. Keep?"),
 ("Q3", "<b>Card count after day 14.</b> The phone keeps 3 cells per deck either way. Enough, or 6 everywhere with a fold?"),
]
COPY = [
 ("releaseCopy.kicker / stage.out", "Release · Out now"),
 ("heroLine(271, 4)", "271 new cards, and some in the colours of 4 of your decks."),
 ("decks.colours / coloursWait", "In this deck’s colours · EDHREC picks from about Feb 19"),
 ("decks.edhrec(c)", "EDHREC picks for Ashling"),
 ("commanders.wait", "Build around them from about Feb 19, once their EDHREC pages are in."),
 ("commanders.build / cost", "Build around › · 1–2 credits"),
 ("home.title / press", "Nauctis: The Sunken Realm is out · See the release"),
 ("feed.news.kinds.release", "Releases · When a set with Commander decks comes out: its page, what fits your decks, one push."),
 ("feed.news.kinds.newSet (changed)", "When any other set comes out."),
 ("storeCopy.buyDeck / buyDecks", "Buy the deck at Mana Pool · Buy the Nauctis decks at Mana Pool"),
 ("release.takeover.cta", "See the release ›"),
 ("release.announced.decklists", "Decklists are out ›"),
 ("push.body(4)", "New cards in the colours of 4 of your decks, and four Commander decks."),
]
def copytab():
    rows = "".join(f'<tr><td style="padding:6px 14px 6px 0;font:500 12px \'IBM Plex Mono\',monospace;color:#959AAD;vertical-align:top;white-space:nowrap">{k}</td><td style="padding:6px 0;font-size:13.5px;color:#E6E8F0">{v}</td></tr>' for k, v in COPY)
    return f'<table style="border-collapse:collapse">{rows}</table>'

m = head("Set release (R2)", "R2 (+R16 full art, R17 preview route, R18 records in code) folds in the picked reveal (E look, release-day takeover), the headliner rule, precon buy links and the decklists door: R2, R12–R15, G6–G8. Hugh 12-18: a splashy release for each main set with Commander decks. Decisions from the concept doc's seven cards. Drawn with the app's own components from the proposal on main ea1d35e: phone 390 and desktop 1300.")
m += panel("The answer", para(ANSWER))
m += f'<div style="display:flex;gap:32px;align-items:flex-start">{panel("The calls", rules(CALLS))}<div style="width:760px;flex:none;display:flex;flex-direction:column;gap:32px">{panel("Open questions", rules(QS))}{panel("Gaps for engineering", rules(GAPS))}{panel("Copy (new, for /copy-review)", copytab())}</div></div>'
files["Main.dc.html"] = page("The calls", 1900, 1880, m)

D = 860
def pg(day, title, sub, c13, c39, t13, t39):
    b = head(title, sub)
    b += row(fig2(f"sr-{day}-1300", "Desktop · 1300 (shown at 860)", c13, t=t13, show=D), fig2(f"sr-{day}-390", "Phone · 390", c39, t=t39))
    return b
files["Day0.dc.html"] = page("Release day", 1440, 4160, pg("day0", "Release day (Thu Feb 5)", "The whole page, top to bottom. Fits by colour; four decks have some.",
  "Every cell at full art (R16). Hero, then four deck boxes (5, 5, 3, 3 fits) each ending N more in the set ›, New commanders with the wait line, the four precons, story (Read on Wizards, next piece Mon Feb 15), You own 0 of 271. No Friends block: no friend has spares yet.",
  "Three cells per deck, the rest behind N more in the set ›.", "R2 R3 R5 R6", "R3"))
files["Day14.dc.html"] = page("Day 14", 1440, 3860, pg("day14", "Day 14 (about Feb 19)", "EDHREC has the set: picks per commander, Build around on new legends, the first Lore piece, friends' spares.",
  "Full art (R16). Three decks have EDHREC picks (Counting Lands has none, its box leaves). Build around + 1–2 credits under every new commander. Story gains Into Nauctis 1 of 5. Colin and Peter have spares.",
  "Same order on phone.", "R4 R5 R7 R8", "R4"))

hs = head("Home card, Settings, push", "Home on release day; Settings › Notifications with the new Releases kind.")
hs += h2("Home")
hs += row(fig2("sr-home-1300", "Desktop · 1300 (shown at 860)", "The release card takes the lead slot, above What's new.", t="R9", show=D), fig2("sr-home-390", "Phone · 390", "Under the search card, before What's new.", t="R9"))
hs += h2("Settings › Notifications")
hs += row(fig2("sr-settings-1300", "Desktop · 1300 (shown at 860)", "Releases first: In app and Push on, On by default. New sets: When any other set comes out.", t="R10", show=D),
          fig2("sr-settings-390", "Phone · 390", "Same rows. (The push-devices box above the table is cut: it is empty in this rig.)", t="R10"),
          panel("The push (R11)", para("<b>Nauctis: The Sunken Realm is out</b><br>New cards in the colours of 4 of your decks, and four Commander decks.") + para("Release morning, 9am in the reader's time, quiet hours kept. One per release; it replaces the set's New sets and New precons pushes. No fitting deck: <i>Four new Commander decks, and the story.</i> Opens <code>/release/nau</code>."), w=420))
files["Home.dc.html"] = page("Home and Settings", 1900, 2700, hs)

PROTO = "https://claude.ai/artifact/7aaUa7hDQMfJN3m9jskFHC"
rv = head("The reveal: E and the release-day takeover", f'Stills from the playable prototype (<a href="{PROTO}" style="color:{A}">2027 release reveals</a>, which moves). E is the resting look on the release page and Home; the takeover is D, once, on release day, settling into E.')
rv += h2("E on the release page hero, each 2027 set", "Ambient + border light + floating cards. Centre card = headliner, sides = precon face commanders (R2).")
rv += row(*[fig2(f"sr2-e-page-1300-{k}", n, c, t="R12", show=760) for k, n, c in [("nau","Nauctis","Caustics."),("mdd","Marvel: Darkhold Destiny","Red smoke and glyphs."),("kmt","Kamigawa: Titanbreach","Neon rain."),("zhl","Zhalfir","Sun-dial and time rings.")]], gap=32)
rv += h2("E on phone and Home")
rv += row(fig2("sr2-e-page-390-nau", "Release page · 390", "Same layers, sized to the phone hero.", t="R12"),
          fig2("sr2-e-home-390-nau", "Home · 390", "The release card wears E for its 7 days.", t="R12"),
          fig2("sr2-e-home-1300-nau", "Home · 1300 (shown at 860)", "Lead slot, E look.", t="R12", show=860))
rv += h2("Release-day takeover, phone", "Each set at 0.7s (D running), 1.3s (settling) and at rest (E behind the text and CTA). Never leaves by itself.")
for k, n in [("nau","Nauctis: wash only"),("mdd","Darkhold: ink drain + embers"),("kmt","Kamigawa: footfall + shockwave"),("zhl","Zhalfir: sun sweep + sheen")]:
    rv += row(*[fig2(f"sr2-t-390-{k}-{t}", f"{n} · {lab}", "", t="R13", show=300) for t, lab in [("700","0.7s"),("1300","1.3s"),("5000","rest")]], gap=24)
rv += row(fig2("sr2-t-1300-nau", "Takeover · 1300 at rest (shown at 860)", "Same card centred over Home; ✕ top right, Esc too.", t="R13", show=860),
          panel("Takeover rules (R13)", rules([("T1","Once per release: the first app open on release day, whatever page. Not on later opens."),("T2","Never auto-dismisses. <i>See the release ›</i> opens the release page."),("T3","✕ or Esc closes it and the reader lands where they were going."),("T4","D settles in place into E's resting state: no cut, one container fades."),("T5","Reduced motion: opens already settled, no D."),("T6","Nauctis: the wash only, no swell.")]), w=520))
files["Reveal.dc.html"] = page("The reveal", 3300, 5300, rv)

by = head("Buy the precons, and the preview route", "The reader's store, its sealed search. Rendered from the proposal (BuyPrecon) on the shipped precon page and the release page.")
by += h2("Precon page")
by += row(fig2("sr2-precon-1300", "Desktop · 1300 (shown at 1000)", "Under the meta line: <i>Buy the deck at Mana Pool ↗ · Change store</i>.", t="R14", show=1000),
          fig2("sr2-precon-390", "Phone · 390", "Change store wraps under the link at 390.", t="R14"))
by += h2("Release page, The Commander decks")
by += row(fig2("sr2-relprecons-1300", "Desktop · 1300", "One link for the set under the tiles.", t="R14", show=1000),
          fig2("sr2-relprecons-390", "Phone · 390", "Same line.", t="R14"))
by += h2("Preview route (R17)", "Admins only, <code>/release/nau/preview</code>, staging or production. The page below the bar is the reader's page for the chosen stage.")
by += row(fig2("sr3-preview-1300", "Desktop · 1300 (shown at 1000)", "Bar above the hero: kicker, as-of date, stage switch (the app's SegmentedSwitch), Play the takeover.", t="R17", show=1000),
          fig2("sr3-preview-390", "Phone · 390", "Switch and button take the full width.", t="R17"))
files["Buy.dc.html"] = page("Buy the precons and preview", 1560, 2470, by)

os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
