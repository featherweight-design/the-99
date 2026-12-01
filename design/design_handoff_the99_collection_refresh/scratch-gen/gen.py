# Collection refresh R1 boards. python3 gen.py  (reads sizes.json, writes project/*.dc.html + project/canvas.json)
import json, os, html
D = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(D, 'project')
S = json.load(open(os.path.join(D, 'sizes.json')))
CSS = '''body{margin:0}
.b{padding:48px;background:#0F0D0B;font-family:'IBM Plex Sans',sans-serif;color:#EDE6D8;box-sizing:border-box}
.t{font:700 30px/1.2 'IBM Plex Sans',sans-serif;margin:0 0 10px}.n{font-size:17px;color:#CFC7B8;max-width:1700px;line-height:1.55;margin:0 0 30px}
.sec{font:600 15px 'IBM Plex Mono',monospace;letter-spacing:.1em;color:#E0A15E;margin:40px 0 14px}
.cols{display:flex;gap:120px;align-items:flex-start}.col{display:flex;flex-direction:column}
.lab{font:600 15px 'IBM Plex Mono',monospace;letter-spacing:.12em;margin:0 0 12px;color:#A39A86}.lab.a{color:#E0A15E}
.row{display:flex;gap:60px;align-items:flex-start}.f{display:flex;flex-direction:column;gap:8px}.f span{font:13px 'IBM Plex Mono',monospace;color:#A39A86}
.f img{display:block;border:1px solid #2B241B}'''
HEAD = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&amp;family=IBM+Plex+Mono:wght@400;600&amp;display=swap" rel="stylesheet">
<style>{css}</style>
</helmet>
'''
TAIL = '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
def fr(pfx, fid, label):
    w, h = S[f'{pfx}-{fid}']
    return f'<div class="f"><span>{label}</span><img src="art/{pfx}-{fid}.jpg" width="{w}" height="{h}" alt="{html.escape(label)}"></div>', w, h
def pair(frames, after='AFTER · R1'):
    """frames: [(id, label)] -> BEFORE col | AFTER col, each a row of frames. returns html, w, h"""
    out = []; W = 0; H = 0
    for pfx, lab, cls in (('b', 'BEFORE · SHIPPED (main 2758827)', ''), ('a', after, 'a')):
        cells = [fr(pfx, i, l) for i, l in frames]
        w = sum(c[1] for c in cells) + 60 * (len(cells) - 1); h = max(c[2] for c in cells)
        out.append(f'<div class="col"><p class="lab {cls}">{lab}</p><div class="row">{"".join(c[0] for c in cells)}</div></div>')
        W += w; H = max(H, h)
    return f'<div class="cols">{"".join(out)}</div>', W + 120, H + 27 + 21
boards = {}
def board(name, title, note, sections, after='AFTER · R1'):
    body = []; W = 0; H = 48 + 40 + 30 + 30 * (len(note) // 170 + 1) + 30
    for sec, frames in sections:
        h_, w, h = pair(frames, after)
        if sec: body.append(f'<p class="sec">{html.escape(sec)}</p>'); H += 60
        body.append(h_); W = max(W, w); H += h + 10
    W += 96; H += 48
    src = HEAD.format(title=html.escape(title), css=CSS) + f'<div class="b" style="width:{W}px;min-height:{H}px"><p class="t">{html.escape(title)}</p><p class="n">{note}</p>{"".join(body)}</div>\n' + TAIL.format(w=W, h=H)
    open(os.path.join(P, name + '.dc.html'), 'w').write(src)
    boards[name] = (W, H, title)

board('P1-Receipt', 'P1 · Import receipt › full',
  'Each section (No longer to buy, Still to buy, Still short) becomes a deck box: ◆ band with the mono count, rows on hairlines inside, and the section’s note and Show all in the foot band, as the deck tabs put a box’s “why”. Title at the swept page scale (22, 28 from md); the step line above it at the flow’s 0.06em tracking; 16px phone gutter. The issues line is not drawn: owner ruling 11-30 removes it. Copy unchanged.',
  [(None, [('R-desk', 'Desktop 1300'), ('R-phone', 'Phone 390')])])
board('P1-Receipt-States', 'P1 · Import receipt › empty and lost receipt',
  'Nothing to report (no section to draw) and a lost receipt (summary not saved). Only the title scale, the step line and the gutter change; both keep their shipped sentences.',
  [('NOTHING TO REPORT', [('R0-desk', 'Desktop 1300'), ('R0-phone', 'Phone 390')]),
   ('LOST RECEIPT (ERROR)', [('RX-desk', 'Desktop 1300'), ('RX-phone', 'Phone 390')])])
board('P1-History', 'P1 · Collection › History',
  'Each day group becomes a deck box (the deck History’s month boxes, R2): ◆ Today with the date in the mono slot. Entries are rows on hairlines inside it, no card each. Phone: the tag and its time share line 1, Revert moves to the end of the figures line (30px button, 44px hit), so the title and the figures run the full width; the Went to and From lines start under the title. Desktop keeps its three columns. Show older changes and the 90-day line close the last box. The tab’s own head is Home’s ◆ section head. Gutters: 16 phone, 34 desktop (the place’s).',
  [(None, [('H-desk', 'Desktop 1300'), ('H-phone', 'Phone 390')])])
board('P1-History-Empty', 'P1 · Collection › History, empty',
  'The hand-built dashed circle becomes the app’s ZeroState (three hairline diamonds, display heading, one sentence). Same words. The 90-day line stays under it.',
  [(None, [('HE-desk', 'Desktop 1300'), ('HE-phone', 'Phone 390')])])
board('P1-Upload', 'P1 · Upload a file and the choice step',
  'Upload: the phone bar becomes the flow’s one header (56px, 16px gutter, ‹ in its own 44px slot, title 19px). Desktop title 30 → 28 (the swept scale). Choice: title 18 semibold → 22 bold on the phone, 29 → 28 on desktop; gutters 18 → 16 in the body and the foot. R1b: on the phone the cards’ warning and ⓘ callouts (and the dashed not-available note) run the card’s full inner width instead of starting under the title; desktop already did. Choice is drawn at its full scroll so every callout shows. Drop zone, cards and copy unchanged.',
  [('STEP 1 · UPLOAD', [('U-desk', 'Desktop 1300'), ('U-phone', 'Phone 390')]),
   ('STEP 2 · CHOICE', [('C-desk', 'Desktop 1300'), ('CL-phone', 'Phone 390 · whole scroll')])])
board('P1-Review', 'P1 · Review before you replace · R2 redesign',
  'R2 (Hugh 12-01: redraw this step). The review leads with ONE summary: what the collection becomes (2,733 → 2,790 cards, the choice card’s own figure), what the file gave (matched, rows read, and the rows that will be skipped in warning ink), then the four figures in one row of cells, leaving first. That replaces the matched banner, the three mini stats (desktop: the issue tally panel) and the four tiles: eight boxes become one. Then, in order of consequence: the overwrite warning, the decks that will read short, Leaving, Going down, Going up or new. Skipped rows are listed once: the two issue boxes, with “4 rows were skipped… · View 4 issues” in the last box’s foot (the Show all pattern) instead of a separate Some rows were left out panel. Every string is a shipped one; the issue inspector, the confirm bar and the failed-write alert are unchanged. Add, Sync and a first import keep their shipped summary. Carried over from R1: every list and issue list is a deck box (issue rows keep their warning and danger rule), the flow’s one phone header, desktop title 29 → 28, 16px phone gutters.',
  [('FULL SCROLL', [('V-desk', 'Desktop 1300'), ('VL-phone', 'Phone 390 · whole scroll')]),
   ('AS FIRST SEEN AND FAILED WRITE (ERROR)', [('V-phone', 'Phone 390 · first screen'), ('VE-phone', 'Phone 390 · write failed')])], after='AFTER · R2')
board('P2-Notices', 'P2 · Error, 404, Offline and Unsubscribe',
  'One notice shape for the four, taken from the shipped 404 (centred, 21px title, 24 from md, one sentence at 13.5 and 15, the button 24px below). Error gains ZeroState’s three hairline diamonds over its title. Offline and Unsubscribe were left-aligned at their own sizes; they take the same centred shape and diamonds, their mono kicker stays (in the accent, 0.06em). 404 is unchanged and drawn as the reference. Every string unchanged.',
  [('ERROR (ROUTE ERROR BOUNDARY)', [('E-desk', 'Desktop 1300'), ('E-phone', 'Phone 390')]),
   ('404 · UNCHANGED, THE REFERENCE', [('N-desk', 'Desktop 1300'), ('N-phone', 'Phone 390')]),
   ('OFFLINE', [('O-desk', 'Desktop 1300'), ('O-phone', 'Phone 390')]),
   ('UNSUBSCRIBE · BROKEN LINK', [('X-desk', 'Desktop 1300'), ('X-phone', 'Phone 390')])])
board('P2-Credits', 'P2 · Credits',
  'Title at the swept page scale (22, 28 from md). Get more credits takes Home’s ◆ section head. Purchase history becomes a deck box: ◆ band, rows on hairlines with 16px insets, and the refunds line with Terms and Privacy in its foot band. Balance cells, offer cards, buttons and copy unchanged. The read-failed state changes only by the title.',
  [('A PACK HOLDER WITH TWO PURCHASES', [('K-desk', 'Desktop 1300'), ('K-phone', 'Phone 390')]),
   ('READ FAILED (ERROR)', [('KX-desk', 'Desktop 1300'), ('KX-phone', 'Phone 390')])])
board('P2-Rule0', 'P2 · Rule 0 table, live and closed',
  'Already in the current language: the read card, the seats and the foot are unchanged. Only the titles move: the live table’s 24/30 → 22/28 (the swept page scale), and the closed table’s 22 → 21, 24 from md, the notice size it shares with 404 and Offline.',
  [('LIVE · ONE SEAT ABOVE THE TABLE', [('T-desk', 'Desktop 1300'), ('T-phone', 'Phone 390')]),
   ('CLOSED BY THE HOST', [('TC-desk', 'Desktop 1300'), ('TC-phone', 'Phone 390')])])
board('P2-DeckImport', 'P2 · Deck import',
  'Title 20/28 → 22/28 (the swept page scale, leading 1.2). Phone gutter 18 → 16, in the entry and the parsing state. The desktop footnotes’ mono labels go from 0.16em to the flow’s 0.06em tracking. Tabs, fields, the own-these-cards tick, the button, the commander step and the failure banner are unchanged.',
  [(None, [('D-desk', 'Desktop 1300'), ('D-phone', 'Phone 390')])])
json.dump({k: v[:2] for k, v in boards.items()}, open(os.path.join(D, 'boards.json'), 'w'))
print({k: v[:2] for k, v in boards.items()})
