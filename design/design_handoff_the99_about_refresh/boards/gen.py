# About refresh R1 (2026-12-17). python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
ROOT = os.path.join(HERE, "..")
BLOB = json.load(open(os.path.join(ROOT, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ROOT, "art", "sizes.json"))).items()}
def src(k): return BLOB[k]
def f(key, label, cap="", t=None, show=None):
    k = "a1-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)
MUTE = "#959AAD"
def labels(items):
    # items: (n, lead, rest, state) state: new / changed / same
    tone = {"new": ("NEW", A), "changed": ("CHANGED", "#8FB3E8"), "same": ("SAME", "#8A8FA0"), "gone": ("MOVES", "#C98AE8")}
    rows = []
    for n, lead, rest, st in items:
        lab, col = tone[st]
        pin = f'<span style="flex:none;width:26px;height:26px;border-radius:13px;background:{A};color:#14110E;font:700 13px \'IBM Plex Sans\',sans-serif;display:flex;align-items:center;justify-content:center">{n}</span>' if n else '<span style="flex:none;width:26px"></span>'
        rows.append(f'''<div style="display:flex;gap:12px;align-items:flex-start">{pin}
<p style="margin:0;font-size:14.5px;line-height:1.6;color:#C9CDDA;flex:1"><b style="color:#E6E8F0">{lead}</b>{rest}</p>
<span style="flex:none;font:600 10.5px 'IBM Plex Mono',monospace;letter-spacing:.08em;color:{col};border:1px solid {col};border-radius:5px;padding:2px 6px">{lab}</span></div>''')
    return "\n".join(rows)
def section(name, sub, items, w=None, sub_state=None):
    s = f' <span style="font:600 10.5px \'IBM Plex Mono\',monospace;color:{A}">{sub_state}</span>' if sub_state else ""
    return panel(name, f'<p style="margin:0;font-size:14px;line-height:1.6;color:{MUTE}">{sub}{s}</p>' + labels(items), w=w)
def table(rows):
    tr = "".join(f'<tr><td style="padding:10px 14px;border-top:1px solid #262A35;color:#959AAD;vertical-align:top;width:200px;font:500 12.5px \'IBM Plex Mono\',monospace">{a}</td><td style="padding:10px 14px;border-top:1px solid #262A35;color:#7C8194;vertical-align:top;text-decoration:line-through;text-decoration-color:#5B6070">{b}</td><td style="padding:10px 14px;border-top:1px solid #262A35;color:#E6E8F0;vertical-align:top">{c}</td></tr>' for a, b, c in rows)
    return f'<table style="border-collapse:collapse;width:100%;font-size:14px;line-height:1.55"><tr><th style="text-align:left;padding:8px 14px;color:{MUTE};font:600 12px \'IBM Plex Mono\',monospace">WHERE</th><th style="text-align:left;padding:8px 14px;color:{MUTE};font:600 12px \'IBM Plex Mono\',monospace">TODAY</th><th style="text-align:left;padding:8px 14px;color:{MUTE};font:600 12px \'IBM Plex Mono\',monospace">PROPOSED</th></tr>{tr}</table>'

CALLS = [
 ("A1", "<b>A seventh page, Play,</b> for the life tracker: <i>Track life at the table, then log the game to your deck.</i> It comes last on the index, so the six pages people know keep their places. Three screens (the table, Who’s playing, After the game) and one Good to know."),
 ("A2", "<b>Everything else folds into the page it lives on.</b> Trades go on Friends, tokens and Export on Collection, the Home tracker card on Home, the Maybeboard on Decks. No other new pages, so About stays as short as it is today."),
 ("A3", "<b>Friends gets a second screen, A friend’s page,</b> because trading happens there: its three tabs, the Your spares call-out with Trade, and the trade itself. The existing <i>A friend’s page</i> label moves to it."),
 ("A4", "<b>Collection’s labels follow the head as it is now:</b> <i>The +</i> becomes <i>Add cards</i>, a new label covers Update and Export (under File on a phone), and two cover tokens (the Tokens chip and the TOKEN tag). The Upload a file screen is renamed <i>Update collection</i>, the name it has in the app."),
 ("A5", "<b>Small fixes on pages that stay:</b> Shopping says you can offer a trade as well as ask; the credits Good to know says <i>1–2 credits</i>; Home’s sub-line mentions the game card."),
 ("A6", "<b>Decks is written now and released later.</b> Its copy is on the Changed board (Maybeboard label, Track a game, the new Stats page, the new bracket names), but it ships and gets reshot only after brackets (#3893) and the card ⋮ menu (#3895) are built, so its pictures are right the first time."),
 ("A7", "<b>Every new or changed label is announced once</b> through the usual New in the app banner (their <i>since</i> moves to the next About version). Labels that only moved, or whose picture changed but words didn’t, aren’t announced."),
]
QS = [
 ("Q1", "<b>Seven tiles leave Play alone on the last row</b> (two across on a phone, three on desktop; see the index frames). <b>My recommendation:</b> keep it. It reads as the newest page, and squeezing it into another row means shrinking every tile."),
 ("Q2", "<b>Where Play sits.</b> <b>My recommendation:</b> last, as drawn. The alternative is right after Decks, since games log to decks, but that moves Shopping and Friends from where readers have learned them."),
]

# ---- Main
b = head("About refresh, R1: copy and structure",
  "About is still six pages built from the app, but most pictures date from Nov 11 and a few features have arrived since. This round settles the words and the shape: a new Play page, the labels that change on Home, Collection, Friends and Shopping, and the Decks copy to release later. "
  "Every frame here is a real screen from current main (92558d4) rendered in the Amonkhet theme, with numbered pins where a label points. The final pictures are taken by <i>pnpm capture:about</i> after you approve, on your machine.")
b += row(panel("The calls", calls(CALLS)), panel("Open questions", calls(QS), w=480), gap=32)
b += h2("The About index with Play", "The other six tiles still show today's pictures; they are replaced in the reshoot.")
b += row(f("ix-390", "Phone 390", "Play last, alone on its row.", "A1 Q1", show=390), f("ix-1300", "Desktop 1300", "", "A1 Q1", show=1000), gap=40)
b += h2("What the reshoot needs (after approval)")
b += para("1. Copy and regions: the new <i>play</i> area and sections in <i>about-pages.ts</i>, regions in <i>about-locators.mjs</i>, frames <i>p-play-*</i> / <i>d-play-*</i> and <i>p-friend</i> / <i>d-friend</i> in <i>about-page-frames.mjs</i>. "
  "2. Fixture: the about fixture gains a trade with Colin, tokens, a Maybeboard and a saved tracker game, so every frame has something to show. "
  "3. Reshoot Home, Collection, Commanders, Shopping, Friends and Play now (needs your computer: a scratch Neon branch and a local <i>next start</i>). 4. Decks after #3893 and #3895 are built.")
MAIN_H = 2760
MAIN = page("About refresh", 1600, MAIN_H, b)

# ---- Play
b = head("The Play page (new)", "Three screens, in the order a game happens. Pins are the labels; the desktop frames are the tablet-size table the same game draws on a wide screen.")
b += h2("1. The table", "")
b += row(f("play-game-390", "Phone 390", "", "A1", show=390),
  section("The table", "One phone or tablet in the middle of the table keeps everyone’s life, damage and counters.", [
   (1, "Life", ": tap − or + for 1, hold for 10 at a time. It settles after 2 seconds.", "new"),
   (2, "The middle strip", " counts rounds, and holds the monarch, the initiative, day and night, and the dice.", "new"),
   (3, "The arrow on a seat", " opens that player’s sheet: commander damage, counters, tax and mana.", "new"),
   (4, "Undo", " takes back the last change, one at a time.", "new"),
   (5, "The ⋯ menu", " holds What’s what, which names every button and badge on screen, and turns on turn tracking.", "new"),
   (6, "End turn", " sits on the player whose turn it is and passes play on.", "new")]), gap=40)
b += f("play-game-1300", "Desktop 1300", "", show=1000)
b += h2("2. Who’s playing", "")
b += row(f("play-who-390", "Phone 390", "Opened from Home’s Play a game, or Track a game on a deck.", show=390),
  section("Who’s playing", "Seat your friends and anyone else at the table, 2 to 6 players, then pick decks.", [
   (1, "A friend’s tile", " seats them. You pick your deck next, and the game logs to it.", "new"),
   (2, "Play as a pod", " seats the whole pod and plays at its Rule 0 table, so the pod picks decks there.", "new"),
   (3, "Playing with someone not on The 99?", " Seat them by name. Guests play without a deck.", "new")]), gap=40)
b += f("play-who-1300", "Desktop 1300", "", show=1000)
b += h2("3. After the game", "")
b += row(f("play-over-390", "Phone 390", "", show=390),
  section("After the game", "Who went out when, and the game ready to log.", [
   (1, "Undo the last change", " if the game ended by mistake, and play picks up where it was.", "new"),
   (2, "Log this game", " opens your deck’s Games tab with the game filled in. Everyone seated finds your win filled in when they log.", "new"),
   (3, "Rematch, same seats", " starts again with the same players and decks.", "new")]), gap=40)
b += f("play-over-1300", "Desktop 1300", "", show=1000)
b += h2("Good to know (one rule)")
b += panel("A game stays on its device", para("A game lives on the phone or tablet it started on. Leave it and <b>Back to the game</b> picks it up; a game you haven’t logged waits on Home under <b>Game to log</b>.") +
  para('<span style="color:#959AAD">Diagram: two rows in the rules’ row style, <i>Game in progress · this phone</i> and <i>Game to log · Home</i>.</span>'), w=900)
PLAY_H = 5700
PLAY = page("Play page", 1500, PLAY_H, b)

# ---- Changed pages
b = head("Changes on the other pages", "Home, Collection and Friends with their new pins; Shopping and Decks as copy only. Tags say whether a label is new, has new words, or stays.")
b += h2("Home · Home", "")
b += row(f("home-390", "Phone 390", "", show=390), section("Home", "Where every visit starts: your latest decks, how far along each one is, and a game to start.", [
   (1, "Play a game", " starts the life tracker. A game you haven’t logged yet waits on Home until you do.", "new"),
   (None, "The ?", " opens help for the screen you’re on.", "same"),
   (None, "Cards in use", " counts only committed decks. …", "same")], sub_state="CHANGED"), gap=40)
b += f("home-1300", "Desktop 1300", "", show=1000)
b += h2("Collection · Cards", "")
b += row(f("coll-390", "Phone 390", "", "A4", show=390), f("collmenu-390", "Phone 390, File ▾", "", "A4", show=390),
  section("Cards", "Everything you own, card by card, and which copies your decks are holding. Add cards by name or scan them in.", [
   (1, "Add cards", " adds cards by name. You can scan them in too.", "changed"),
   (2, "Update and Export", " bring a fresh export in from another app, or save your cards and tokens as one CSV. On a phone both are under File.", "new"),
   (3, "Tokens", " shows only your tokens. They live with your cards, in every count.", "new"),
   (4, "TOKEN", " marks a token wherever it’s listed.", "new"),
   (None, "Cards, Sets and Proxies", ", The key and In use", "same")]), gap=32)
b += f("coll-1300", "Desktop 1300", "", "A4", show=1000)
b += row(section("Update collection (was Upload a file)", "Bring in a fresh export from another app or paste a list, and look over the changes before you confirm.", [
   (None, "Drop in a CSV", " from ManaBox, Moxfield, Archidekt or Deckbox, or paste a list. Nothing changes until you confirm.", "same")], sub_state="RENAMED"), gap=0)
b += h2("Friends · A friend’s page (new screen)", "")
b += row(f("fr-wl-390", "Phone 390, Wishlist tab", "", "A3", show=390), f("fr-trade-390", "Phone 390, Trade", "", "A3", show=390),
  section("A friend’s page", "What a friend shares, and the trades you make with them.", [
   (1, "Decks, Spares and Wishlist", " are their page’s tabs: the decks they let you open, their spares and their wishlist.", "gone"),
   (2, "Your spares", " on their Wishlist counts the cards they want that you can spare. Offer one from its tile, or Trade.", "new"),
   (3, "A trade", " puts their cards and yours side by side. They have 14 days to answer, on their Spares tab and in Friends › Trades. Once you’ve swapped, mark it traded and your collection updates.", "new")]), gap=32)
b += row(f("fr-wl-1300", "Desktop 1300, Wishlist tab", "", show=640), f("fr-trade-1300", "Desktop 1300, Trade", "", show=640), gap=40)
b += para("Friends area line: <s style='color:#7C8194'>The people you play with, your pods, and what they can see.</s> → <b>The people you play with, your pods, your trades, and what they can see.</b> Friends section sub adds <i>trade</i>: “See their spares, trade, and pick which pods see yours.”")
b += h2("Copy only: Shopping and the credits rule", "")
b += table([
 ("shopping / friends mark", "…Ask them for one, and an ask with no answer lapses after 14 days.", "…Ask them for one or offer a trade, and an ask with no answer lapses after 14 days."),
 ("shopping / all decks / Ask", "Ask sends that friend a request for their spare.", "Ask sends that friend a request for their spare. Trade offers one of yours for it."),
 ("rule credits (diagram)", "Suggested changes run · 1 or 2 credits", "Suggested changes run · 1–2 credits (and the same on the Short by your price cap row)"),
])
b += h2("Decks: written now, released after #3893 and #3895", "Held so the Decks pictures are taken once, with the new bracket names and the card ⋮ in them.")
b += table([
 ("your deck / Maybeboard (new)", "—", "<b>Maybeboard</b> at the foot of the list holds cards you’re weighing: not in the 99, not counted. Send a card there from its ⋮, from search, card details or Tuning."),
 ("your deck / marks after a name", "…Exhibition and Core allow no Game Changers, so count them before the rule zero chat.", "…Exhibition and Battlecruiser allow no Game Changers, so count them before the rule zero chat. (new names ship with #3893)"),
 ("your decks / Stats", "Stats puts every deck side by side: when each was last played, and how it went.", "Stats puts every deck side by side: its bracket, how its games went, and the ones you haven’t played longest first."),
 ("games / Log a game", "Log a game after you play. It takes about fifteen seconds. …", "…It takes about fifteen seconds. Track a game starts the life tracker with this deck in your seat."),
 ("your deck / Lock cards", "—", "Same words. Only its picture is retaken."),
])
CH_H = 5000
CH = page("Changed pages", 1500, CH_H, b)

files = {"Main.dc.html": (MAIN, "The calls", 1600, MAIN_H), "Play.dc.html": (PLAY, "The Play page", 1500, PLAY_H), "Changed.dc.html": (CH, "Other pages", 1500, CH_H)}
os.makedirs(out, exist_ok=True)
x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html)
    boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-17T16:00:00Z"}, "title": "About refresh", "launch": {"view": "canvas"}, "pages": [],
       "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"))
print("wrote", list(files))
