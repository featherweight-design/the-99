# Collection update home R1 (2026-12-10): Update collection's one home on the phone, its new mark, its tour stop.
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

OLD = '<svg width="{s}" height="{s}" viewBox="0 0 16 16" fill="none" stroke="{c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.9-4.16"></path><path d="M13.5 1.5v3.2h-3.2"></path></svg>'
NEW = '<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="{c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><path d="M14 2v6h6"></path><path d="M12 18v-6"></path><path d="m9 15 3-3 3 3"></path></svg>'
EXP = '<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="{c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>'
def ic(t, s, c=A): return t.format(s=s, c=c)
def p(t): return f'<p style="margin:0;font-size:14px;line-height:1.65;color:#C9CDDA">{t}</p>'

files = {}
CALLS = [
 ("M4", "<b>R2: the ⋯ becomes a labeled File menu.</b> Same slot at the end of row B, drawn as Sort&#39;s chip beside it (44px, rounded, 12.5px medium, ▾), so it reads as the row&#39;s other dropdown and says what it holds. &#34;File&#34;: both rows are about your collection&#39;s file, one in and one out. 63px, so the count keeps 58px at 360. Same sheet, same two rows."),
 ("M1", "<b>Add + loses Update collection.</b> With cards in, the phone Add cards sheet is only about adding cards: search, Scan, and the precon row, the same rows desktop&#39;s Add cards shows. The File menu is Update collection&#39;s one phone home. At zero cards the sheet keeps its &#34;Have a file? Upload it instead&#34; row, because Cards draws no File menu then."),
 ("M2", "<b>The File menu&#39;s rows take a mark.</b> Update collection and Export collection each get a 16px leading mark in --accent-text, the Add cards sheet rows&#39; size and colour. Row height, type and order are unchanged. The deck ⋯ is untouched."),
 ("M3", "<b>Desktop is unchanged in place.</b> It has no File menu: the head&#39;s Update · Export · Add cards is its menu (R5). Update takes the new mark."),
 ("I1", "<b>New mark: a page with an arrow leaving it upward.</b> It says &#34;send a file in&#34;, which is what Update collection does. Drawn on Export&#39;s 24 grid at its 2px stroke, so the pair reads as in and out. It replaces ↻ everywhere the shared mark draws: the head&#39;s Update, the File menu row, and the empty page&#39;s Upload a file tile."),
 ("T1", "<b>A seventh tour stop, last, after Add cards.</b> The shipped slot stop, lit under the control. On a phone it lights File; from md it lights Update in the head. No new motion."),
 ("T2", "<b>Accounts that already took the tour get it once, alone.</b> The shipped catch-up lone card (New · Update collection, Finish only), the Pods pattern. A full run that shows the stop stamps it, so nobody sees it twice."),
]
main = head("Update collection: a File menu, a clearer mark, a tour stop · R2",
  "R2 takes your note on R1: the bare ⋯ is gone; the menu is a labeled File chip that matches Sort beside it (M4). Addendum to the collection export handoff (R5). Every frame is the real Collection page rendered from main f28a9cd7 with scratch-gen/proposal.diff: 14 cards and 10 tokens, real art. Tour copy is DRAFT for copy-review. What Update collection does is unchanged.")
main += row(panel("Calls", "\n".join(rule(c, t) for c, t in CALLS), 760),
  panel("At a glance", col(
    row(fig("uh2-rest-390", 390, 844, "Cards, phone", "File at the end of row B.", show_w=230),
        fig("uh2-menu-390", 390, 844, "File pressed", "Update collection&#39;s only phone door.", show_w=230),
        fig("uh2-tour-390", 390, 844, "Tour stop 7", "Lit on File.", show_w=230), gap=16),
    fig("uh-tour-1300", 1300, 860, "Tour stop 7, desktop", "Lit on Update in the head.", show_w=730), gap=24)), gap=32)
main += h2("Questions for Design, answered")
main += col(
 rule("Q1", "<b>Does any other Collection tour step point at Add + for updating?</b> No. Stop 6 (Add cards) says &#34;Add any card to your collection by searching for it manually or using our handy-dandy card scanner&#34;: search and Scan, no upload, so it stays as written. Stop 4 (History) says &#34;Every upload, addition, and edit&#34;, which names uploads but no place to make one, so it stays too. The ⋯ stop is the only one that names where Update collection lives. Outside the tour, About › Collection&#39;s upload text names no button either."),
 rule("Q2", "<b>Anchor to the menu button, or to the first time the menu opens?</b> The button. A stop on first open only teaches people who already found the menu, which is the people who don&#39;t need it; the stop exists for the ones who never press it. It also keeps the shipped pattern: every tour stop lights a control on the page, and none opens a sheet. Anyone who finished the tour before this ships gets the same stop once as the catch-up lone card (T2), on their next Cards visit."),
 rule("Q3", "<b>For you:</b> should the catch-up play on desktop too, where Update hasn&#39;t moved (only its mark changed)? I recommend yes, once per account, as Pods does: the stop is per account, and a desktop reader who later opens the app on a phone has no other way to learn the File menu. Say no and it plays on phones only."), gap=16)
files["Main.dc.html"] = page("Update collection home", 1720, 2200, main)

mn = head("The menu, phone and desktop", "Phone first: the File menu in place of the ⋯, Add + without Update collection, the File sheet as its only home. Desktop keeps its head buttons; Add cards never had the row.")
mn += h2("Phone, row B")
mn += row(fig("uh2-rowb-today", 780, 140, "Today", "A bare ⋯ after the count.", t="TODAY", after=False, show_w=600),
          fig("uh2-rowb", 780, 140, "R2", "File ▾, Sort&#39;s chip look.", show_w=600), gap=28)
mn += h2("Phone, 390")
mn += row(fig("uh2-rest-390", 390, 844, "Cards", "File at the end of row B.", show_w=320),
          fig("uh2-menu-390", 390, 844, "File pressed", "16px marks: upload in, export out.", show_w=320),
          fig("uh-today-add-390", 390, 844, "Add + today", "Update collection is the first row.", t="TODAY", after=False, show_w=320),
          fig("uh-add-390", 390, 844, "Add + after", "Search, Scan, precons. Same rows as desktop.", show_w=320), gap=28)
mn += h2("Phone, 360")
mn += row(fig("uh2-rest-360", 360, 780, "Cards at 360", "File fits; the count keeps 58px.", show_w=320), fig("uh2-menu-360", 360, 780, "File at 360", "", show_w=320), fig("uh-add-360", 360, 780, "Add + at 360", "", show_w=320),
          fig("uh-empty-add-390", 390, 844, "Zero cards", "No File menu, so the empty page&#39;s Upload a file (new mark) and the sheet&#39;s upload lead stay the doors.", show_w=320), gap=28)
mn += h2("Desktop, 1300")
mn += row(fig("uh-rest-1300", 1300, 860, "Head", "Update · Export · Add cards, Update with the new mark.", show_w=640),
          fig("uh-add-1300", 1300, 860, "Add cards", "Unchanged: it never had the Update row.", show_w=640), gap=28)
files["Menu.dc.html"] = page("Menu", 1500, 3150, mn)

def swatch(label, mark, sizes):
    cells = "".join(f'<div style="display:flex;flex-direction:column;align-items:center;gap:8px"><div style="width:72px;height:72px;display:flex;align-items:center;justify-content:center;border:1px solid #262A35;border-radius:10px;background:#16120E">{ic(mark, s)}</div><span style="font:500 11px \'IBM Plex Mono\',monospace;color:#959AAD">{s}px</span></div>' for s in sizes)
    return f'<div style="display:flex;flex-direction:column;gap:10px"><p style="margin:0;font:600 13px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{label}</p><div style="display:flex;gap:14px">{cells}</div></div>'
icn = head("The new mark", "Update collection&#39;s mark at menu size (16px on the File menu row), head size (14px) and tile size (18px), with 48px to show the drawing.")
icn += row(panel("Today and after", col(
    swatch("Today: ↻", OLD, [14, 16, 18, 48]),
    swatch("After: a page sending a file up", NEW, [14, 16, 18, 48]),
    swatch("Its pair, Export (unchanged)", EXP, [14, 16, 18, 48]), gap=22), 560),
  panel("Why it reads better", col(
    p("<b>↻ says refresh.</b> Beside Export&#39;s download tray it reads as &#34;reload this page&#34; or &#34;sync now&#34;, and Collection has a Sync upload mode, so it promised something the button doesn&#39;t do on its own."),
    p("<b>The page says file.</b> Update collection asks for a file from another app. A page with its corner turned is the plainest picture of that, and the arrow leaving it says it goes in."),
    p("<b>It pairs with Export.</b> Same 24 grid, same 2px stroke, same arrowhead: one arrow goes up out of a page, the other comes down into a tray. In the File menu they read as in and out."),
    p("<b>It stays clear of the tutor key.</b> An upload tray (↑ into a tray) would be the obvious mirror of Export, but the Cards key already draws tutor as an arrow rising off a baseline, two rows above the list. The page outline keeps the two apart."),
    p("Used wherever the shared mark draws today (`ReplaceIcon`): the head&#39;s Update, the File menu row, the empty page&#39;s Upload a file tile, and the read-only head&#39;s Replace link."), gap=14)), gap=32)
icn += h2("In place")
icn += row(fig("uh-menurows", 780, 468, "File menu rows, 16px", "Rendered at 390, 2x.", show_w=520),
           col(fig("uh-head-today", 1080, 110, "Desktop head today", "", t="TODAY", after=False, show_w=760),
               fig("uh-head", 1080, 110, "Desktop head after", "", show_w=760), gap=20), gap=40)
files["Icon.dc.html"] = page("Icon", 1500, 1500, icn)

tr = head("The tour stop", "Phone first. The shipped TourCard, slot stop, card docked under the lit control on a phone and under it at desktop. Copy is DRAFT for copy-review.")
tr += row(panel("Tour copy", col(
    rule("Kicker", "7 of 7 · Update collection (catch-up: New · Update collection)"),
    rule("Title", "Bring in a newer file"),
    rule("Body", "Have a newer list from another app? Upload it here to bring your collection up to date. Export is here too."),
    rule("Lit", "Update collection (the dialog reads: Pointing at Update collection.)"),
    rule("Stop 6", "Kicker becomes 6 of 7 · Add cards; its title and body stay as written (Q1)."),
    p("One body for both widths, both runs: &#34;here&#34; is File on a phone and the Update button on desktop, and Export sits beside it in both."), gap=12), 1300), gap=32)
tr += h2("Phone, 390")
tr += row(fig("uh2-tour6-390", 390, 844, "Stop 6 of 7", "Add +, now Next instead of Finish.", show_w=320),
          fig("uh2-tour-390", 390, 844, "Stop 7 of 7", "File lit. Finish ends the tour.", show_w=320),
          fig("uh2-lone-390", 390, 844, "Catch-up, already toured", "Lone card: New · Update collection, Finish only.", show_w=320),
          fig("uh2-tour-360", 360, 780, "Stop 7 at 360", "", show_w=320), gap=28)
tr += h2("Desktop, 1300")
tr += row(fig("uh-tour-1300", 1300, 860, "Stop 7 of 7", "Update lit in the head.", show_w=640),
          fig("uh-lone-1300", 1300, 860, "Catch-up, already toured", "Lone card on Update (Q3).", show_w=640), gap=28)
files["Tour.dc.html"] = page("Tour", 1500, 2350, tr)

boards = {
 "Main.dc.html": {"x": 0, "y": 0, "w": 1720, "h": 2200, "title": "Main · calls and answers"},
 "Menu.dc.html": {"x": 1800, "y": 0, "w": 1500, "h": 3150, "title": "Menu · phone and desktop"},
 "Icon.dc.html": {"x": 0, "y": 2320, "w": 1500, "h": 1500, "title": "The new mark"},
 "Tour.dc.html": {"x": 3380, "y": 0, "w": 1500, "h": 2350, "title": "Tour stop · phone and desktop"},
}
os.makedirs(out, exist_ok=True)
if mode == "canvas":
    idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-10T04:40:00Z"}, "title": "Update collection's one home", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
    json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
for k, v in files.items():
    open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
