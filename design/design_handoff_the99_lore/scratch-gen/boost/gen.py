# Lore boost R1 (2026-12-19): one board on the Card of the week canvas. python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1]
mode = sys.argv[2] if len(sys.argv) > 2 else "canvas"
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
BLOB = json.load(open(os.path.join(HERE, "..", "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "..", "art", "sizes.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or min(w, 1300), t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

PUSH = [
 ("P7", "<b>The Monday push is already on by default.</b> Card of the week shipped as a default-on kind (PR #3947), and default-on covers both columns: <i>In app</i> and <i>Push</i> start selected for every reader who never chose. Nothing to build; the Settings line now says <i>Every Monday morning</i>."),
 ("P8", "<b>When it lands.</b> A piece goes up Monday at 8 AM Central (shipped). <span style=\"color:#E8A25C\">Updated:</span> the push is delivered at 10 AM in the phone’s own time zone, the slot Hugh picked for Card of the week in the notification-timing audit."),
 ("P9", "<b>The push itself</b> is the shipped one: <i>Card of the week: {title}</i>, the hook, the card’s picture. Pressing it opens the piece. One a week; a run that waited sends only the newest."),
 ("P10", "<b>Push only reaches readers who turned a device on.</b> The release page’s story line is the door for everyone else (B5)."),
]
REL = [
 ("B1", "<b>The story moves up to second</b>, right under the hero and above <i>For your decks</i>, full width. <i>Your set</i> and <i>Friends</i> stay as the pair at the foot."),
 ("B2", "<b>The lead is /lore’s own Latest panel</b> (accent edge, art on the left, kicker, title, one filled press). Before the arc’s first Monday it introduces the arc: <i>Card of the week · from Monday, Feb 15</i>, <i>The story of Nauctis, every Monday</i>, the arc’s line and what each Monday holds, press <i>Read the story so far on Wizards ↗</i> (Wizards’ story is out Jan 4). The art is one printing picked on the release record (Q3)."),
 ("B3", "<b>From the first Monday the lead is the newest piece</b>: <i>This week · Into Nauctis, week 1 of 5</i>, its title and hook, <i>By Colin Griffith · Art by …</i>, press <i>Read the story</i>, and <i>The full story on Wizards ↗</i> beside it."),
 ("B4", "<b>Under the lead, the shipped arc strip</b>: every Monday with its date, out weeks with their card and a link. The reason to come back is on the page."),
 ("B5", "<b>One mono line says how the next piece reaches you.</b> Push on: <i>Push is on, so the next piece comes to your phone on Monday, Feb 15.</i> Push off or no device: <i>Next piece Monday, Feb 15 · Get it as a push</i>, the store door’s underlined link into Settings › Notifications."),
 ("B6", "<b>Lore off, or a release with no arc:</b> the block is left out and the shipped Wizards row stays at the foot, as today."),
]
HOME = [
 ("H4", "<b>The release card gains a teaser row</b> under its line, drawn as the arc strip’s week box: the plane art, <i>The story · from Mon Feb 15</i>, <i>Into Nauctis: five Mondays of Card of the week.</i>, ›. It opens the release page at its story. The filled press stays <i>See the release</i>."),
 ("H5", "<b>The card’s line stops saying “and the story”</b> while the teaser shows, so it isn’t said twice."),
 ("H6", "<b>It shows only while the arc’s first Monday is ahead</b> and Lore is on: Feb 5 to 12 for Nauctis, the whole run of the card. From Feb 15 the piece itself leads Home on a quiet day (shipped H2)."),
]
QS = [
 ("Q1", "<span style=\"color:#E8A25C\">Answered:</span> Colin names each upcoming week a theme before launch, as Strixhaven’s weeks name colleges, never the card. Until he does, the strip reads <i>Week 2 · Feb 22 / Week 2</i>."),
 ("Q2", "<span style=\"color:#E8A25C\">Answered:</span> no 8 AM Central push. The notification-timing audit set the slot: 10 AM local (P8)."),
 ("Q3", "<span style=\"color:#E8A25C\">Answered:</span> one printing picked per release on the record for the story lead (Nauctis: Shimmering Citadel, the sunken city), not the headliner the hero already shows."),
]
b = head("Lore boost, R1",
  "Make Card of the week the reason to come back after a release. Rendered from current main (3d2d2d1f) with the proposal applied: the Nauctis release page on release day (Feb 5) and day 14 (Feb 19, week 1 out), Home’s release card, Settings and the Monday push. Week 1’s title, hook and card are stand-ins until Colin writes it.")
b += row(panel("Release page: The story", calls(REL)), panel("Home’s release card", calls(HOME)), gap=28)
b += row(panel("The Monday push", calls(PUSH)), panel("Questions, all answered 2026-12-19", calls(QS)), gap=28)
b += h2("Release page, today and proposed", "Today the story is one small box at the foot, and on release day it holds only the Wizards link: the arc isn’t mentioned until week 1 is out.")
b += row(f("lb-base-day0-1300", "Today, release day", "The story at the foot, under Your set.", show=560), f("lb-prop-day0-1300", "Proposed, release day", "Second on the page, under the hero.", "B1", show=560), f("lb-prop-day0-390", "Proposed, phone", "", "B1 B2", show=390), gap=50)
b += row(f("lb-base-story0-1300", "Today’s box, release day", "", show=582), f("lb-base-story14-1300", "Today’s box, day 14", "", show=582), gap=50)
b += row(f("lb-prop-story0-1300", "Release day: the arc leads", "Before Feb 15. Push on.", "B2 B4 B5", show=900), f("lb-prop-off-390", "Push off, phone", "Get it as a push opens Settings › Notifications.", "B5", show=390), gap=50)
b += row(f("lb-prop-story14-1300", "Day 14: this week’s piece leads", "Week 1 out, byline Colin Griffith.", "B3 B4", show=900), f("lb-prop-day14-390", "Day 14, phone", "", "B3", show=390), gap=50)
b += h2("Home’s release card (Feb 5 to 12)")
b += row(f("lb-base-home-1300", "Today", "", show=900), f("lb-base-home-390", "Today, phone", "", show=390), gap=50)
b += row(f("lb-prop-home-1300", "Proposed", "Teaser row under the line.", "H4 H5", show=900), f("lb-prop-home-390", "Proposed, phone", "", "H4", show=390), gap=50)
b += h2("Monday morning")
b += row(f("lb-push-390", "The push, Mon Feb 15", "Shipped message, delivered 10 AM local.", "P8 P9", show=390), f("lb-settings-1300", "Settings › Notifications", "Card of the week: In app and Push selected by default.", "P7", show=640), gap=60)
open(os.path.join(out, "Boost.dc.html"), "w").write(page("Lore boost R1", 2060, 9200, b))
