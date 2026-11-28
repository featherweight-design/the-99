# Tuning intro (Hugh 2026-11-28, design prompt 3): a how-to panel on the deck's Tuning tab, after Help me choose's intro
# (design_handoff_the99_help_me_choose/addendum-intro, choose-intro.tsx). Hand-drawn over the deck details refresh kit
# (gen_dd.py up to its boards, which execs the games tabs kit), so the landing under the panel is the shipped R2-Tuning one.
# R2 (Hugh 2026-11-28 13:18 MT): a guided path in four steps, each with a picture and where this deck is on it; the example
# is a full swap (cut -> add) across the panel; costs said plainly (Suggested changes 1-2 credits, Proposed cuts 1 credit).
# Usage: python3 gen.py <root>   writes <root>/project/*.dc.html + canvas.json (art/ beside them).
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = sys.argv[1]
P = os.path.join(ROOT, 'project')
src = open(os.path.join(HERE, 'gen_dd.py')).read()
src = src[:src.index('# ======================= boards')]
g = {'__name__': 'dd', '__file__': os.path.join(HERE, 'gen_dd.py')}
_argv = sys.argv; sys.argv = ['dd', P]
exec(src, g)
sys.argv = _argv
ns = g['ns']
for k in ['dtabs', 'desk', 'phone', 'strategy', 'TT', 'TMK', 'tmark', 'chev', 'hh', 'labelled', 'pair', 'box', 'bnd', 'ring', 'check']:
    globals()[k] = g[k]
# Hugh R2: the Suggested changes cost reads "1–2 credits" everywhere, the landing tile too.
# Hugh Q4 = B (2:23 PM): the tiles keep their shipped cost copy.

CSS_TI = '''
.ti{position:relative;border-radius:12px;border:1px solid color-mix(in srgb,var(--accent) 55%,var(--border));background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 10%,var(--surface)),var(--surface) 60%);padding:22px 24px 24px}
.P .ti{padding:16px}
.ti .hide{position:absolute;top:0;right:0;height:44px;min-width:44px;padding:0 14px;display:flex;align-items:center;justify-content:center;font:500 10.5px "IBM Plex Mono",monospace;color:var(--fg-muted);background:transparent;border:0}
.ti .kick{font:500 11px "IBM Plex Mono",monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);padding-right:48px}
.ti h2{font-family:"Cinzel",serif;font-weight:700;font-size:23px;line-height:1.2;color:var(--fg);margin-top:6px}
.P .ti h2{font-size:19px}
.ti .lead{margin-top:8px;font-size:14.5px;line-height:1.55;color:var(--fg-muted);max-width:720px}
.P .ti .lead{font-size:15px}
/* the path */
.path{list-style:none;margin:20px 0 0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;position:relative}
.P .path{grid-template-columns:1fr;gap:10px;margin-top:16px}
.stp{position:relative;display:flex;flex-direction:column;border:1px solid var(--border);border-radius:12px;background:var(--bg);overflow:hidden}
.stp.s-next{border-color:var(--accent);box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 35%,transparent)}
.P .stp{display:grid;grid-template-columns:88px minmax(0,1fr)}
.pic{height:120px;position:relative;overflow:hidden;background:var(--surface-sunken);border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:center}
.P .pic{height:auto;min-height:100%;border-bottom:0;border-right:1px solid var(--border)}
.sb{padding:12px 14px 4px;display:flex;flex-direction:column;gap:4px;flex:1}
.P .sb{padding:10px 12px 2px}
.sh{display:flex;align-items:center;gap:9px}
.stop{display:flex;align-items:center;gap:9px;min-height:40px;padding:0 12px;border-bottom:1px solid var(--border);background:var(--surface-sunken)}
.stp.s-done .stop{background:color-mix(in srgb,var(--success) 9%,var(--bg))}
.stp.s-next .stop{background:color-mix(in srgb,var(--accent) 14%,var(--bg));border-bottom-color:color-mix(in srgb,var(--accent) 40%,var(--border))}
.P .stop{grid-column:1/-1}
.snum{flex:none;width:22px;height:22px;border-radius:50%;border:1px solid var(--accent);display:flex;align-items:center;justify-content:center;font:500 11px "IBM Plex Mono",monospace;color:var(--accent)}
.snum.s-done{background:var(--success);border-color:transparent;color:var(--bg)}
.snum.s-opt{border-style:dashed;border-color:var(--fg-faint);color:var(--fg-muted)}
.snum.s-later{border-color:var(--border-strong);color:var(--fg-faint)}
.stop .sl{font:500 10.5px "IBM Plex Mono",monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--fg-muted)}
.sst{margin-left:auto;font:500 9.5px "IBM Plex Mono",monospace;letter-spacing:.12em;text-transform:uppercase;border-radius:999px;padding:2px 8px;flex:none}
.sst.s-done{color:var(--success);border:1px solid color-mix(in srgb,var(--success) 50%,transparent)}
.sst.s-next{color:var(--bg);background:var(--accent)}
.sst.s-opt{color:var(--fg-muted);border:1px dashed var(--border-dashed)}
.sst.s-later{color:var(--fg-faint)}
.sb > b{font-size:15px;font-weight:600;color:var(--fg);line-height:1.3}
.prog{margin-top:14px;display:flex;align-items:center;gap:12px;font:500 11px "IBM Plex Mono",monospace;color:var(--fg-muted)}
.prog .bar{display:flex;gap:4px;width:180px}
.prog .bar i{flex:1;height:5px;border-radius:3px;background:var(--border-strong)}
.prog .bar i.d{background:var(--success)}.prog .bar i.o{background:transparent;border:1px dashed var(--fg-faint);height:5px}.prog .bar i.n{background:var(--accent)}
.P .prog .bar{width:120px}
.sb .l{font-size:13.5px;line-height:1.5;color:var(--fg-muted)}
.sft{justify-content:flex-end;display:flex;flex-wrap:wrap;align-items:center;gap:0 10px;min-height:44px;margin-top:auto;padding:0 14px;border-top:1px solid var(--border);font:500 11px "IBM Plex Mono",monospace;color:var(--fg-faint)}
.P .sft{justify-content:flex-end;grid-column:1/-1;padding:0 12px}
.sft b{font-weight:500;color:var(--fg-body)}
.sft a{margin-left:auto;color:var(--accent);text-decoration:none;white-space:nowrap}
/* pictures */
.fan{position:relative;width:150px;height:100px}
.fan img{position:absolute;bottom:-28px;width:66px;height:92px;border-radius:5px;object-fit:cover;box-shadow:0 4px 12px rgba(0,0,0,.5)}
.P .fan{width:80px;height:84px}.P .fan img{width:44px;height:62px;bottom:6px}
.P .fan{width:72px}.P .fan img:nth-child(1){left:0!important}.P .fan img:nth-child(2){left:28px!important}.P .fan img:nth-child(3){left:14px!important;bottom:2px!important}
.cnt{position:absolute;right:8px;top:8px;font:500 10.5px "IBM Plex Mono",monospace;color:var(--fg-body);background:var(--elevated);border:1px solid var(--border-strong);border-radius:999px;padding:2px 8px}
.P .cnt{display:none}
.P .rg{transform:scale(.3)!important;width:70px!important;height:70px!important}
.glog{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px}
.glog .r{display:flex;align-items:center;justify-content:center;gap:6px;font:500 10px "IBM Plex Mono",monospace;color:var(--fg-body)}
.glog .w{color:var(--success)}
.gmk{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:2px 7px;font:500 9.5px "IBM Plex Mono",monospace;background:var(--elevated);color:var(--fg-body)}
.gmk i{width:6px;height:6px;border-radius:50%;display:inline-block}
.glog .q{font-size:11.5px;color:var(--fg-muted);font-style:italic}
.P .glog{width:80px;padding:0 6px;align-items:center}.P .glog .dt{display:none}.P .glog .q{display:none}.P .glog .r{flex-direction:column;align-items:center;gap:4px}
.swp{display:flex;align-items:center;gap:10px}
.swp img{width:52px;height:72px;border-radius:4px;object-fit:cover;box-shadow:0 4px 10px rgba(0,0,0,.5)}
.swp img.out{opacity:.45;filter:grayscale(.6)}
.swp .ar{font:500 14px "IBM Plex Mono",monospace;color:var(--accent)}
.P .swp{gap:3px}.P .swp img{width:32px;height:45px}.P .swp .ar{font-size:10px}
/* the example */
.exw{margin-top:18px;display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:14px}
.P .exw{grid-template-columns:1fr;gap:10px;margin-top:14px}
.exs{border:1px solid var(--border-strong);border-radius:12px;background:var(--surface);padding:16px 18px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 20px;align-items:center}
.P .exs{grid-template-columns:1fr;padding:14px;gap:12px}
.exs .cap{grid-column:1/-1;font:500 11px "IBM Plex Mono",monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--fg-muted);margin-bottom:12px}
.P .exs .cap{margin-bottom:0}
.pair2{display:flex;align-items:center;gap:12px}
.P .pair2{justify-content:center}
.cardx{display:flex;flex-direction:column;gap:6px;align-items:center}
.cardx img{width:88px;height:123px;border-radius:6px;object-fit:cover;box-shadow:0 6px 16px rgba(0,0,0,.55)}
.P .cardx img{width:72px;height:100px}
.cardx span{font:500 10px "IBM Plex Mono",monospace;letter-spacing:.1em;text-transform:uppercase}
.cardx.out img{opacity:.5;filter:grayscale(.5)}
.cardx.out span{color:var(--danger)}.cardx.in span{color:var(--success)}
.pair2 .ar{font:500 18px "IBM Plex Mono",monospace;color:var(--accent);margin-bottom:20px}
.exr{display:flex;flex-direction:column;gap:8px}
.exr .hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:15px;font-weight:600}
.exr .hd s{color:var(--fg-muted);font-weight:500}
.sug{font:500 10px "IBM Plex Mono",monospace;letter-spacing:.06em;color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 55%,transparent);border-radius:999px;padding:2px 8px}
.exr .why{font-size:14px;line-height:1.5;color:var(--fg-body)}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.cch{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border-strong);border-radius:6px;padding:3px 8px;font-size:12px;color:var(--fg-body);background:var(--surface-inset)}
.cch i{font:500 9.5px "IBM Plex Mono",monospace;font-style:normal;letter-spacing:.08em;color:var(--fg-faint)}
.exr .ft{font:500 11px "IBM Plex Mono",monospace;color:var(--fg-faint);line-height:1.5}
.cost{border:1px solid var(--border);border-radius:12px;background:var(--bg);display:flex;flex-direction:column}
.cost .ch em{font-style:normal;letter-spacing:0;text-transform:none;color:var(--fg-faint)}
.cost .ch{display:flex;justify-content:space-between;gap:10px;padding:12px 16px 6px;font:500 11px "IBM Plex Mono",monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--fg-muted)}
.cr{display:grid;grid-template-columns:18px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:44px;padding:6px 16px;border-top:1px solid var(--border)}
.cost .ch + .cr{border-top:0}
.cr .tn{font-size:14px;font-weight:500;color:var(--fg)}
.P .cr .tn small{display:none}
.cr .tn small{display:block;font-size:12px;font-weight:400;color:var(--fg-muted);line-height:1.4}
.pill{font:500 11px "IBM Plex Mono",monospace;border-radius:999px;padding:2px 9px;white-space:nowrap}
.pill.paid{border:1px solid var(--accent);color:var(--accent)}
.pill.free{border:1px solid var(--border-strong);color:var(--fg-muted)}
.cost .cf{padding:10px 16px 12px;border-top:1px solid var(--border);font:500 11px "IBM Plex Mono",monospace;color:var(--fg-faint);line-height:1.5}
/* folded */
.tif{border-radius:12px;border:1px solid color-mix(in srgb,var(--accent) 55%,var(--border));background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 10%,var(--surface)),var(--surface) 60%);display:flex;align-items:center;gap:12px;min-height:44px;padding:10px 18px;width:100%;text-align:left;font-family:inherit;color:inherit}
.P .tif{padding:10px 14px}
.tif .q{flex:none;width:24px;height:24px;border-radius:50%;border:1px solid var(--accent);display:flex;align-items:center;justify-content:center;font:500 12px "IBM Plex Mono",monospace;color:var(--accent)}
.tif .tx{flex:1;min-width:0;display:flex;align-items:baseline;gap:12px}
.P .tif .tx,.loop .tif .tx{flex-direction:column;gap:2px}
.tif b{font-size:15px;font-weight:600}
.tif small{font:500 11.5px "IBM Plex Mono",monospace;color:var(--fg-muted)}
.tif small em{font-style:normal;color:var(--accent)}
.tif .dots{display:flex;gap:4px;flex:none}
.tif .dots i{width:7px;height:7px;border-radius:50%;background:var(--success)}
.tif .dots i.nx{background:var(--accent);padding:0}
.tif .dots i.l{background:transparent;border:1px solid var(--border-dashed)}
.tif .cv{flex:none;font-size:16px;color:var(--fg-muted)}
/* main board */
.mb{width:1600px;padding:56px 64px 64px;box-sizing:border-box;background:var(--bg);font-family:"IBM Plex Sans",sans-serif;color:var(--fg);display:flex;flex-direction:column;gap:28px}
.mb .kk{font:500 10.5px "IBM Plex Mono",monospace;letter-spacing:.16em;text-transform:uppercase;color:var(--fg-faint)}
.mb h1{font-family:"Cinzel",serif;font-weight:700;font-size:34px}
.mb .lede{font-size:15px;line-height:1.6;color:var(--fg-body);max-width:1200px}
.mb .lede b{color:var(--fg)}
.calls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 36px}
.calls > div{border-top:1px solid var(--border);padding-top:12px;display:flex;flex-direction:column;gap:5px}
.calls b{font-size:14.5px}
.calls span{font-size:13.5px;line-height:1.55;color:var(--fg-body)}
.calls code,.qs code{font:500 12px "IBM Plex Mono",monospace;color:var(--fg)}
.qs{display:flex;flex-direction:column;gap:12px}
.qs > div{display:grid;grid-template-columns:56px minmax(0,1fr);gap:4px 16px;border:1px solid var(--border);border-radius:10px;padding:14px 18px;background:var(--surface)}
.qs .qn{font:500 15px "IBM Plex Mono",monospace;color:var(--accent);grid-row:1/3}
.qs b{font-size:14.5px}
.qs span{font-size:13.5px;line-height:1.55;color:var(--fg-body)}
.loop{display:grid;grid-template-columns:minmax(0,1fr) 60px minmax(0,1fr);align-items:center;gap:0}
.loop .ar{text-align:center;color:var(--fg-faint);font:500 12px "IBM Plex Mono",monospace;line-height:1.6}
.copyt{width:100%;border-collapse:collapse;font-size:13px}
.copyt td{border-top:1px solid var(--border);padding:8px 10px;vertical-align:top;color:var(--fg-body);line-height:1.5}
.copyt td:first-child{font:500 11.5px "IBM Plex Mono",monospace;color:var(--fg-faint);width:170px;white-space:nowrap}
.r2{border:1px solid var(--border);border-radius:10px;padding:14px 18px;background:var(--surface);display:flex;flex-direction:column;gap:6px}
.r2 span{font-size:13.5px;line-height:1.55;color:var(--fg-body)}
'''
ns['CSS'] = ns['CSS'] + CSS_TI

# ---------------- copy (mirrors tuning-intro.ts) ----------------
C = {
    'kicker': 'How to tune a deck',
    'title': 'Build it, play it, then tune it.',
    'lead': 'Tuning works best on a finished list with a few games behind it. Take the steps in order: each one says where this deck is.',
    'steps': [
        ('Finalize your deck list', 'Get the 99 the way you mean to play it. Tuning reads the list as it is.'),
        ('Play some games and take notes', 'Optional, and it helps most. Log games from the Games tab, mark what worked and what didn’t, and add a note.'),
        ('Choose a strategy', 'Pick the theme to lean into in The deck’s strategy, below. The tools build toward it.'),
        ('Use the tools to refine it', 'Suggested changes and Proposed cuts name swaps from your games, notes and strategy.'),
    ],
    'status': {
        'list': ('99 of 99 cards', 'Your deck ›'),
        'games': ('5 games logged', 'Log a game ›'),
        'gamesNone': ('no games yet', 'Log a game ›'),
        'strategy': ('no focus yet', 'Choose ↓'),
        'tools': ('5 tools below', 'Tools ↓'),
        'strategyDone': ('focus · Artifacts', 'Change ↓'),
        'toolsRun': ('Nov 26 · 3 of 5 applied', 'History ›'),
    },
    'next': 'Next',
    'stepLabel': 'Step {n}',
    'state': {'done': 'Done', 'next': 'Next', 'opt': 'Optional', 'later': 'Then'},
    'progress': '{d} of 4 done',
    'exCap': 'What a suggested swap looks like',
    'exCut': 'Bloodline Keeper', 'exAdd': 'Heartless Act',
    'exWhy': 'Cheap removal for the creatures that keep beating this deck, in place of a slow threat that hasn’t landed.',
    'exChips': [('GAMES', 'Answers hurt in 3 of 5'), ('NOTE', '“nothing for their flyers”'), ('STRATEGY', 'not on Artifacts')],
    'exFoot': 'Every swap cites the games, notes or strategy behind it.',
    'costHead': 'The tools in step 4',
    'costs': [('S', 'Suggested changes', 'Names swaps from your games and notes', 'paid', '1–2 credits'),
              ('C', 'Proposed cuts', 'Counts free; naming the cuts costs', 'paid', '1 credit'),
              ('CO', 'Consider', 'Cards the deck is short of', 'free', 'free'),
              ('M', 'Mana Balance', 'Sources against what spells ask for', 'free', 'free')],
    'costFoot': '1 free credit a day',
    'hide': 'Hide',
    'folded': 'How to tune a deck',
    'foldedTail': 'Step 3 of 4: <em>choose a strategy</em>',
    'foldedTailNone': 'Step 3 of 4: <em>choose a strategy</em> · no games logged yet',
    'foldedTailFocus': 'Step 4 of 4: <em>use the tools to refine it</em>',
    'foldedTailRun': 'All 4 steps done · <em>log games and tune again</em>',
    'foldedAria': 'How to tune a deck. Show the steps.',
}


# ---- The deck's strategy, as shipped (strategy-block.tsx, strategy-ring.ts, strategy-icon.tsx) ----
import math
GLY = {
 'artifacts': '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5M5.3 5.3l2.4 2.4M16.3 16.3l2.4 2.4M18.7 5.3l-2.4 2.4M7.7 16.3l-2.4 2.4"/>',
 'typal': '<path d="M7 4l-2.5 15M12 3v17M17 4l2.5 15"/>',
 'voltron': '<path d="M20 4l-1 4-8.5 8.5-3-3L16 5z"/><path d="M5.5 12.5l6 6M8.5 15.5L4.5 19.5"/>',
 'treasure': '<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18M9.5 4L12 9l2.5-5"/>',
 'castFree': '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="3" ry="4.5"/>',
}
SROWS = [('artifacts', 'Artifacts', 26), ('typal', 'Elementals', 10), ('voltron', 'Equipment and Auras', 6), ('treasure', 'Treasure', 5), ('castFree', 'Free casts', 5)]
RANK_MIX = [61, 48, 37, 28, 21]
RINGS = {'d': dict(box=230, radius=101, stroke=20, fr=105, fs=24, centre=138, med=118), 'p': dict(box=200, radius=86, stroke=20, fr=90, fs=24, centre=108, med=92)}
def sicon(k, size=16, cls='', style=''):
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="{cls}" style="{style}">{GLY[k]}</svg>'
def arcp(box, r, f, t):
    c = box / 2
    def pt(d):
        rad = math.radians(d - 90); return f'{c + r*math.cos(rad):.2f} {c + r*math.sin(rad):.2f}'
    return f'M {pt(f)} A {r} {r} 0 {1 if t - f > 180 else 0} 1 {pt(t)}'
def sring(focus=None, sz='d'):
    z = RINGS[sz]; tot = sum(n for _, _, n in SROWS); at = 0; paths = ''
    for rank, (k, _, n) in enumerate(SROWS):
        span = n / tot * 360; f = at + 1.1; t = max(f, at + span - 1.1); at += span
        if k == focus: paths += f'<path d="{arcp(z["box"], z["fr"], f, t)}" stroke="var(--accent)" stroke-width="{z["fs"]}"/>'
        else: paths += f'<path d="{arcp(z["box"], z["radius"], f, t)}" stroke="color-mix(in oklab, var(--fg-muted) {RANK_MIX[rank]}%, var(--surface-rail))" stroke-width="{z["stroke"]}"/>'
    inset = (z['box'] - z['centre']) / 2
    if focus:
        m = z['med']; icon = round(z['centre'] * 0.56)
        dias = ''.join(f'<span style="position:absolute;left:50%;top:50%;width:7px;height:7px;background:var(--accent);transform:translate(-50%,-50%) rotate({k*90}deg) translateY({-m/2}px) rotate(45deg)"></span>' for k in range(4))
        centre = (f'<span style="position:relative;display:flex;align-items:center;justify-content:center;border-radius:50%;color:var(--accent);width:{m}px;height:{m}px;'
                  f'background:radial-gradient(circle, color-mix(in oklab, var(--accent) 22%, transparent) 0%, color-mix(in oklab, var(--accent) 6%, transparent) 62%, transparent 72%);'
                  f'border:1.5px solid color-mix(in oklab, var(--accent) 55%, transparent);box-shadow:inset 0 0 0 5px var(--surface), inset 0 0 0 6px color-mix(in oklab, var(--accent) 30%, transparent)">'
                  f'{dias}{sicon(focus, icon, style="filter:drop-shadow(0 0 6px color-mix(in oklab, var(--accent) 45%, transparent))")}</span>')
    else:
        d = z['centre'] * 0.52
        centre = f'<span style="display:block;border-radius:50%;border:1.5px dashed var(--border-strong);width:{d}px;height:{d}px"></span>'
    return (f'<div style="position:relative;width:{z["box"]}px;height:{z["box"]}px"><svg width="{z["box"]}" height="{z["box"]}" viewBox="0 0 {z["box"]} {z["box"]}" fill="none" overflow="visible" aria-hidden="true">{paths}</svg>'
            f'<div style="position:absolute;inset:{inset}px;display:flex;align-items:center;justify-content:center">{centre}</div></div>')
def strategy(phone=False, on=None):
    focus = 'artifacts' if on else None
    name = 'Artifacts' if on else None
    rows = ''
    for i, (k, nm, n) in enumerate(SROWS):
        picked = k == focus; after = i > 0 and SROWS[i-1][0] == focus
        bt = '' if i == 0 else ('border-top:1px solid transparent' if (picked or after) else 'border-top:1px solid var(--border)')
        pk = 'border-radius:7px;background:color-mix(in oklab, var(--accent) 9%, transparent);font-weight:600;color:var(--accent)' if picked else 'color:var(--fg)'
        dot = '<span style="display:block;width:8px;height:8px;border-radius:50%;background:var(--accent)"></span>' if picked else ''
        rows += (f'<button type="button" role="radio" aria-checked="{"true" if picked else "false"}" style="display:flex;align-items:center;gap:10px;min-height:{44 if phone else 40}px;padding:0 6px;text-align:left;font:inherit;font-size:13px;background:transparent;border:0;{bt};{pk}">'
                 f'{sicon(k, 16, style="flex:none;color:" + ("var(--accent)" if picked else "var(--fg-muted)"))}<span>{nm}</span>'
                 f'<span style="margin-left:auto;font:400 11px IBM Plex Mono,monospace;color:var(--fg-muted)">{n} cards</span>'
                 f'<span style="margin-left:12px;flex:none;width:16px;height:16px;border-radius:50%;border:1.5px solid {"var(--accent)" if picked else "var(--border-strong)"};display:flex;align-items:center;justify-content:center">{dot}</span></button>')
    legend = (f'<div style="display:flex;flex-direction:column;gap:6px;width:100%;max-width:440px"><span style="padding:0 6px;font:500 9.5px IBM Plex Mono,monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--fg-faint)">Pick a focus</span>'
              f'<div role="radiogroup" style="display:flex;flex-direction:column">{rows}</div></div>')
    grid = ('display:grid;grid-template-columns:1fr;justify-items:center;gap:14px;padding:14px' if phone else
            'display:grid;grid-template-columns:auto minmax(0,380px);align-items:center;justify-content:center;gap:40px;padding:18px 16px')
    end = '' if phone else f'<span>{"Focus · " + name if name else "no focus yet"}</span>'
    foot = (f'Suggested changes builds toward {name}.<a style="text-decoration:underline;text-underline-offset:4px;font:500 11.5px IBM Plex Mono,monospace">Clear focus</a>' if name else
            'Pick a focus and Suggested changes builds toward it.<a style="text-decoration:underline;text-underline-offset:4px;font:500 11.5px IBM Plex Mono,monospace">Open Suggested changes ›</a>')
    return box(bnd('The deck’s strategy', '5 themes', end) + f'<div style="{grid}">{sring(focus, "p" if phone else "d")}{legend}</div><div class="foot">{foot}</div>')

def fan():
    return ('<div class="fan"><img src="art/c-swords.jpg" alt="" style="left:6px;transform:rotate(-12deg)"><img src="art/c-arlinn.jpg" alt="" style="left:76px;transform:rotate(12deg)">'
            '<img src="art/c-ashling.jpg" alt="" style="left:42px;bottom:-20px;z-index:1"></div>')
def glog():
    return ('<div class="glog"><p class="r"><span class="w">Won</span><span class="dt">· 4 players · Nov 24</span></p>'
            '<p class="r"><span class="gmk"><i style="background:var(--success)"></i>Mana</span><span class="gmk"><i style="background:var(--warning)"></i>Answers</span></p>'
            '<p class="q">“nothing for their flyers”</p></div>')
def miniring(on=None):
    return f'<div class="rg" style="transform:scale(.46);transform-origin:center;width:106px;height:106px;display:flex;align-items:center;justify-content:center"><div>{sring("artifacts" if on else None)}</div></div>'
def swp():
    return '<div class="swp"><img class="out" src="art/c-bloodline-keeper.jpg" alt=""><span class="ar">→</span><img src="art/c-heartless-act.jpg" alt=""></div>'

# mode: False (5 games, no focus), True (no games), 'focus' (5 games, focus picked), 'run' (all four: a Suggested changes run done)
def states(none):
    return {False: ['done', 'done', 'next', 'later'], True: ['done', 'opt', 'next', 'later'],
            'focus': ['done', 'done', 'done', 'next'], 'run': ['done', 'done', 'done', 'done']}[none]

LINKS = {'list': 'Your deck ›', 'games': 'Log a game ›', 'strategy': 'Choose ↓', 'strategyDone': 'Change ↓', 'tools': 'Tools ↓', 'toolsRun': 'History ›'}
def stepcard(i, sv, focus=False, run=False):
    t, l = C['steps'][i]
    pic = [fan, glog, lambda: miniring('Artifacts' if focus else None), swp][i]()
    key = ['list', 'games', 'strategyDone' if focus else 'strategy', 'toolsRun' if run else 'tools'][i]
    mark = check(12) if sv == 'done' else str(i + 1)
    return (f'<li class="stp s-{sv}"><p class="stop"><span class="snum s-{sv}" aria-hidden="true">{mark}</span>'
            f'<span class="sl">{C["stepLabel"].format(n=i+1)}</span><span class="sst s-{sv}">{C["state"][sv]}</span></p>'
            f'<div class="pic" aria-hidden="true">{pic}</div>'
            f'<div class="sb"><b>{t}</b><p class="l">{l}</p></div>'
            f'<p class="sft"><a href="#">{LINKS[key]}</a></p></li>')

def steps(none=False, phone=False):
    focus = none in ('focus', 'run'); run = none == 'run'
    return '<ol class="path">' + ''.join(stepcard(i, sv, focus, run) for i, sv in enumerate(states(none))) + '</ol>'

def prog(none=False):
    sv = states(none); d = sv.count('done')
    cls = {'done': 'd', 'opt': 'o', 'next': 'n', 'later': ''}
    return f'<p class="prog"><span class="bar" aria-hidden="true">' + ''.join(f'<i class="{cls[x]}"></i>' for x in sv) + f'</span>{C["progress"].format(d=d)}</p>'

def example():
    chips = ''.join(f'<span class="cch"><i>{k}</i>{v}</span>' for k, v in C['exChips'])
    ex = (f'<div class="exs"><p class="cap">{C["exCap"]}</p>'
          f'<div class="pair2"><div class="cardx out"><img src="art/c-bloodline-keeper.jpg" alt=""><span>cut</span></div><span class="ar" aria-hidden="true">→</span>'
          f'<div class="cardx in"><img src="art/c-heartless-act.jpg" alt=""><span>add</span></div></div>'
          f'<div class="exr"><p class="hd"><s>{C["exCut"]}</s><span style="color:var(--accent)">→</span><span>{C["exAdd"]}</span><span class="sug">Suggestion</span></p>'
          f'<p class="why">{C["exWhy"]}</p><p class="chips">{chips}</p><p class="ft">{C["exFoot"]}</p></div></div>')
    rows = ''.join(f'<div class="cr"><span style="color:var(--fg-body)">{tmark(m)}</span><span class="tn">{n}<small>{s}</small></span><span class="pill {k}">{p}</span></div>' for m, n, s, k, p in C['costs'])
    cost = f'<div class="cost"><p class="ch"><span>{C["costHead"]}</span><em>{C["costFoot"]}</em></p>{rows}</div>'
    return f'<div class="exw">{ex}{cost}</div>'

def intro(phone=False, none=False):
    head = f'<p class="kick">{C["kicker"]}</p><h2 id="tuning-intro-title">{C["title"]}</h2><p class="lead">{C["lead"]}</p>'
    hide = f'<button type="button" class="hide">{C["hide"]}</button>'
    return f'<section class="ti" aria-labelledby="tuning-intro-title">{hide}{head}{prog(none)}{steps(none, phone)}</section>'

def folded(none=False):
    tail = {True: C['foldedTailNone'], False: C['foldedTail'], 'focus': C['foldedTailFocus'], 'run': C['foldedTailRun']}[none]
    m = {'done': '', 'opt': 'l', 'next': 'nx', 'later': 'l'}
    dots = ''.join(f'<i class="{m[x]}"></i>' for x in states(none))
    return (f'<button type="button" class="tif" aria-expanded="false" aria-label="{C["foldedAria"]}"><span class="q" aria-hidden="true">?</span>'
            f'<span class="tx"><b>{C["folded"]}</b><small>{tail}</small></span><span class="dots" aria-hidden="true">{dots}</span><span class="cv" aria-hidden="true">›</span></button>')

def tools_grid():
    tiles_ = ''.join(f'<div class="ttile{" dash" if d else ""}"><span class="h">{tmark(TMK[n])}{n}{"" if d else chev(14)}</span><p>{p}</p>{f"<span class=pill2>{c}</span>" if c else ""}</div>' for n, p, c, d in TT)
    return f'<div style="display:flex;flex-direction:column;gap:12px;padding-top:6px">{hh("Tools", "5")}<div class="tgrid">{tiles_}</div></div>'

def landing(top, phone=False, counts=None, on=None):
    return dtabs('Tuning', counts) + '<div style="height:6px"></div>' + top + strategy(phone, on) + tools_grid()

NOGAMES = {'Your deck': 99, 'Games': 0, 'Versions': 3}

BOARDS = {}
def add(name, title, w, h, body):
    BOARDS[name] = (title, w, h, body)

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
<style>
{ns["FONTS"]}
{ns["CSS"]}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''

DW, PW = 1300, 390
GAP = 60
def row(*frames): return f'<div style="display:flex;gap:{GAP}px;align-items:flex-start;padding:0;background:#0f0d0a">' + ''.join(frames) + '</div>'

H = {'Main.dc.html': 1570, 'Desktop.dc.html': 1550, 'Phone.dc.html': 2750, 'Step-3-4.dc.html': 3160, 'States.dc.html': 1450}
d1 = labelled('D1 · FIRST VISIT · 5 GAMES LOGGED, NO STRATEGY YET', desk(landing(intro())))
d2 = labelled('D2 · FIRST VISIT · NO GAMES LOGGED', desk(landing(intro(none=True), counts=NOGAMES)))
d3 = labelled('D3 · FOLDED (AFTER HIDE OR A FIRST SUGGESTED CHANGES RUN)', desk(landing(folded())))
add('Desktop.dc.html', 'Desktop · first visit, no games, folded', DW * 3 + GAP * 2, H['Desktop.dc.html'], row(d1, d2, d3))

p1 = labelled('P1 · FIRST VISIT · 5 GAMES', phone(landing(intro(True), True)))
p2 = labelled('P2 · FIRST VISIT · NO GAMES', phone(landing(intro(True, none=True), True, NOGAMES)))
p3 = labelled('P3 · FOLDED · 5 GAMES', phone(landing(folded(), True)))
p4 = labelled('P4 · FOLDED · NO GAMES', phone(landing(folded(True), True, NOGAMES)))
add('Phone.dc.html', 'Phone · first visit, no games, folded', PW * 4 + GAP * 3, H['Phone.dc.html'], row(p1, p2, p3, p4))
d4 = labelled('D4 · STRATEGY CHOSEN · STEP 4 NEXT', desk(landing(intro(none='focus'), on='Artifacts')))
d5 = labelled('D5 · AFTER A FIRST RUN · REOPENED FROM THE FOLDED LINE', desk(landing(intro(none='run'), on='Artifacts')))
p5 = labelled('P5 · STRATEGY CHOSEN', phone(landing(intro(True, none='focus'), True, on='Artifacts')))
p6 = labelled('P6 · AFTER A FIRST RUN, REOPENED', phone(landing(intro(True, none='run'), True, on='Artifacts')))
fl = labelled('FOLDED LINE · EACH STATE', '<div class="D" style="display:flex;flex-direction:column;gap:14px;padding:24px;width:900px">' + ''.join(f'<div style="display:flex;flex-direction:column;gap:6px"><span class="mono faint" style="font-size:11px">{t}</span>{folded(m)}</div>' for t, m in [('5 games, no focus', False), ('no games, no focus', True), ('focus chosen', 'focus'), ('after a first run', 'run')]) + '</div>')
MATRIX = [
    (0, [('next', 'Next · the list isn’t at 99 yet', {}), ('done', 'Done · 99 of 99', {})]),
    (1, [('opt', 'Optional · no games logged', {}), ('done', 'Done · a game logged', {})]),
    (2, [('later', 'Then · step 1 not done', {}), ('next', 'Next', {}), ('done', 'Done · a focus picked', {'focus': True})]),
    (3, [('later', 'Then · step 1 or 3 not done', {}), ('next', 'Next · steps 1 and 3 done', {}), ('done', 'Done · after a first run', {'focus': True, 'run': True})]),
]
def mrow(phone):
    out = ''
    for i, sts in MATRIX:
        cells = ''.join(f'<div style="display:flex;flex-direction:column;gap:8px;width:{358 if phone else 290}px"><span class="mono faint" style="font-size:11px">{lab}</span>'
                        f'<ol class="path" style="margin:0;display:{"flex" if phone else "grid"};grid-template-columns:1fr">{stepcard(i, sv, **kw)}</ol></div>' for sv, lab, kw in sts)
        out += (f'<div style="display:flex;gap:28px;align-items:flex-start"><span style="width:150px;flex:none;font:600 15px IBM Plex Sans;color:var(--fg);padding-top:20px">Step {i+1}<br>'
                f'<span style="font:400 13px IBM Plex Sans;color:var(--fg-muted)">{C["steps"][i][0]}</span></span>{cells}</div>')
    cls = 'P' if phone else 'D'
    return f'<div class="{cls}" style="display:flex;flex-direction:column;gap:28px;width:auto;padding:28px;background:var(--bg)">{out}</div>'
add('States.dc.html', 'Each step in each state · desktop + phone', 2600, H['States.dc.html'],
    '<div style="display:flex;gap:60px;align-items:flex-start;background:#0f0d0a">' + labelled('DESKTOP CARDS (290 WIDE IN THE 4-UP ROW)', mrow(False)) + labelled('PHONE CARDS (358 WIDE)', mrow(True)) + '</div>')
add('Step-3-4.dc.html', 'Strategy chosen, then step 4 · desktop + phone', DW * 2 + PW * 2 + GAP * 3, H['Step-3-4.dc.html'], row(d4, d5, p5, p6) + '<div style="height:60px;background:#0f0d0a"></div>' + fl)

calls = [
    ('A guided path', 'Your four steps, in order, as four cards across the panel (stacked on phone, picture on the left): <b>finalize the list</b>, <b>play and take notes</b>, <b>choose a strategy</b>, <b>use the tools</b>. Each has a picture, one line, and a foot that says where this deck is, with the press that does the step.'),
    ('Where this deck is, like a wizard', 'Each card opens with its state band: a ring (green tick when met), <code>Step N</code> and a tag: <b>Done</b>, <b>Next</b> (accent band and edge), <b>Optional</b> (dashed) or <b>Then</b>. A progress bar under the lead counts them. Step 1: the list at 99 of 99. Step 2: any game logged. Step 3: a focus picked. Step 4: a first Suggested changes run. The foot is the press alone, right-aligned, 44px. Every step in every state: board <b>States</b>.'),
    ('Step 2 is optional', 'With no games logged, step 2 reads <b>Optional</b> and <b>Next</b> moves on to step 3: nothing waits on a game. Its line says it’s optional and helps most; the progress bar draws it dashed.'),
    ('The pictures', 'Built from the app’s own parts, no new art: the commander over two cards with the count (1), a game log row with its marks and note (2), The deck’s strategy ring with a theme picked (3), a cut → add pair (4).'),
    ('Steps 3 and 4 as they finish', 'A focus picked: step 3 is Done, its picture is the strategy ring with the medallion and the theme’s icon (as shipped), its press becomes <code>Change ↓</code>, and step 4 becomes Next. After a first Suggested changes run the panel folds (Q1); opened again, step 4 is Done with <code>History ›</code>, and the bar reads 4 of 4. Board <b>Step-3-4</b>, with the folded line in each state.'),
    ('Costs', 'No cost list in the panel: the tool tiles right below carry each tool’s cost. This addendum changes no tile copy: the tiles keep their shipped cost lines (Q4: B).'),
    ('Where it sits, Hide, folded', 'Top of the Tuning landing, above The deck’s strategy, landing only. Help me choose’s look. <code>Hide</code> folds it to one 44px line that names the next step (<code>Step 3 of 4: choose a strategy</code>) with four progress dots (Optional draws hollow). Pressing the line opens it again.'),
]
qs = [
    ('Q1', 'When does it fold? Decided: A', 'After Hide or the reader’s first Suggested changes run, on any deck, one per-account mark. Folded, the line still names this deck’s next step.'),
    ('Q2', 'What counts as a finished list? Decided: A', '99 of 99, the count the deck header already shows. Under, the press stays <code>Your deck ›</code>; over, it becomes <code>Proposed cuts ›</code>. No count line (R5: presses only).'),
    ('Q3', 'Does the How it’s playing footer change? Decided: A', 'No: it keeps opening Suggested changes. Step 2’s press goes to the Games tab.'),
    ('Q4', '“1–2 credits” everywhere? Decided: B, a note for engineering', 'Out of scope here. The panel draws no cost line, so this addendum changes no cost copy and the tiles are drawn as shipped. Whether the tile and picker should read <code>1–2 credits</code> is left as a note for engineering.'),
]
loop = ('<div class="loop">'
        + box(bnd('How it’s playing', '') + '<div style="padding:14px 16px;color:var(--fg-faint);font:500 11px IBM Plex Mono,monospace">Games tab · the tiles, as shipped</div>'
              + '<div class="foot" style="background:transparent">Suggested changes uses these games to pick what to cut and add. <a class="l">Open Tuning ›</a></div>')
        + '<div class="ar">→<br>←</div>'
        + f'<div style="display:flex;flex-direction:column;gap:10px">{folded()}<p class="mono faint" style="font-size:11px;line-height:1.6">Step 2’s press, <span style="color:var(--accent)">Log a game ›</span>, goes the other way, to the Games tab’s log form.</p></div>'
        + '</div>')
copyrows = [('kicker', C['kicker']), ('title', C['title']), ('lead', C['lead'])] \
    + [(f'steps[{i}]', f'<b>{t}</b> · {l}') for i, (t, l) in enumerate(C['steps'])] \
    + [('status', ' · '.join(f'{a} / {b}' for a, b in C['status'].values())),
       ('hide / folded', f'{C["hide"]} · {C["folded"]} · {C["foldedTail"]} · {C["foldedTailNone"]}'.replace('<em>', '').replace('</em>', ''))]
r2 = ('<div class="r2"><span class="kk">R5c · APPROVED (Hugh, 2:24 PM): Q1 A, Q2 A, Q3 A, Q4 B as a note for engineering. R5 · what changed from R4 (Hugh, 2:01 PM), and R5b (2:09 PM): no 99 badge on step 1, step 2’s picture centered</span>'
      '<span>The strategy box is redrawn from the shipped StrategyBlock: rank-shaded arcs, the pulled-out accent focus arc, the medallion with the theme’s icon and four diamonds, the Pick a focus legend with the picked row tinted and its radio filled, the foot’s underlined press. The fixture’s second theme is Elementals (a creature type, drawn with the spears). Step feet drop their facts and keep only the press. New board <b>States</b>: each step in each state it can be in, desktop and phone.</span></div>')
main = ('<div class="mb" style="' + ns['TOK'] + '">'
        '<div style="display:flex;flex-direction:column;gap:10px"><span class="kk">The 99 · Tuning hub · addendum · Tuning intro · R5c · 2026-11-28</span>'
        '<h1>A guided how-to on the Tuning tab</h1>'
        '<p class="lede">One <b>Tuning intro</b> panel at the top of the landing, in Help me choose’s look: four steps from a list to a tuned deck, where this deck is on them, '
        'and a press for each. Everything under it (The deck’s strategy, the tool tiles) is as shipped. Boards: <b>States</b> (every step in every state), <b>Desktop</b> (D1–D3), <b>Phone</b> (P1–P4) and <b>Step-3-4</b> (D4–D5, P5–P6).</p></div>'
        + r2 +
        '<div class="calls">' + ''.join(f'<div><b>{t}</b><span>{d}</span></div>' for t, d in calls) + '</div>'
        '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:36px;align-items:start">'
        '<div style="display:flex;flex-direction:column;gap:12px"><span class="kk">Decided (Hugh, 2:23 PM)</span><div class="qs">' + ''.join(f'<div><span class="qn">{n}</span><b>{t}</b><span>{d}</span></div>' for n, t, d in qs) + '</div>'
        f'<span class="kk" style="margin-top:14px">The footer and the intro</span>{loop}</div>'
        '<div style="display:flex;flex-direction:column;gap:12px"><span class="kk">Copy (tuning-intro.ts, for /copy-review)</span><table class="copyt">' + ''.join(f'<tr><td>{k}</td><td>{v}</td></tr>' for k, v in copyrows) + '</table></div>'
        '</div></div>')
add('Main.dc.html', 'Main · the calls, questions and copy · R5', 1600, H['Main.dc.html'], main)

layout = [('Main.dc.html', 0, 0), ('Desktop.dc.html', 0, H['Main.dc.html'] + 120), ('Phone.dc.html', 0, H['Main.dc.html'] + H['Desktop.dc.html'] + 240), ('Step-3-4.dc.html', 0, H['Main.dc.html'] + H['Desktop.dc.html'] + H['Phone.dc.html'] + 360), ('States.dc.html', 1720, 0)]
os.makedirs(P, exist_ok=True)
boards, order = {}, []
for name, x, y in layout:
    title, w, h, body = BOARDS[name]
    open(os.path.join(P, name), 'w').write(page(title, w, h, body))
    boards[name] = {'x': x, 'y': y, 'w': w, 'h': h, 'title': title}; order.append(name)
canvas = {'v': 3, 'createdOnFiles': {'v': 1, 'at': '2026-11-28T20:30:00Z'}, 'title': 'Tuning intro', 'launch': {'view': 'canvas'},
          'pages': [], 'boards': boards, 'order': order, 'notes': {}, 'designSystems': []}
json.dump(canvas, open(os.path.join(P, 'canvas.json'), 'w'), indent=1, ensure_ascii=False)
json.dump(C, open(os.path.join(ROOT, 'copy.json'), 'w'), indent=1, ensure_ascii=False)
print('wrote', order)
