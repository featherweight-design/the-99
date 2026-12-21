import math
B='style="fill:var(--elevated);stroke:var(--border-strong);stroke-width:1.5"'
F='style="fill:color-mix(in srgb,var(--accent) 12%,var(--bg));stroke:var(--accent);stroke-width:1.5"'
def A(w=2.5,extra=''): return f'style="fill:none;stroke:var(--accent);stroke-width:{w};stroke-linecap:round;stroke-linejoin:round{extra}"'
def L(w=2,extra=''): return f'style="fill:none;stroke:var(--border-strong);stroke-width:{w};stroke-linecap:round;stroke-linejoin:round{extra}"'
def R(x,y,w): return f'<rect x="{x}" y="{y}" width="{w}" height="3" rx="1.5" style="fill:var(--fg-faint)"/>'
DASH=';stroke-dasharray:4 3'
def arc(cx,cy,r,a0,a1):
    p=lambda a:(cx+r*math.cos(math.radians(a)),cy+r*math.sin(math.radians(a)))
    x0,y0=p(a0);x1,y1=p(a1);large=1 if abs(a1-a0)>180 else 0;sweep=1 if a1>a0 else 0
    return f'M{x0:.1f} {y0:.1f} A{r} {r} 0 {large} {sweep} {x1:.1f} {y1:.1f}'
M={}
# Shopping
M['shopping']=[
('Bag, checked','A shopping bag behind a second, the front one carrying the check.',f'''
<rect x="56" y="28" width="48" height="56" rx="6" {B}/><path d="M68 28 C68 14,92 14,92 28" {L(2)}/>
<rect x="16" y="38" width="58" height="54" rx="6" {F}/><path d="M31 38 C31 20,59 20,59 38" {A(2.5)}/>
<path d="M33 66 L42 75 L58 56" {A(3.5)}/>'''),
('Receipt, settled','A long receipt with its total line, stamped with an accent check.',f'''
<path d="M28 8 H86 V84 L80 90 L74 84 L68 90 L62 84 L56 90 L50 84 L44 90 L38 84 L32 90 L28 86 Z" {B}/>
{R(38,20,36)}{R(38,30,26)}{R(38,40,32)}<path d="M38 54 H76" {L(1.5)}/>{R(38,62,18)}
<g transform="rotate(-14 82 66)"><circle cx="82" cy="66" r="17" {F}/><circle cx="82" cy="66" r="12.5" {A(1.2,DASH)}/><path d="M75 66 L80 71 L89 60" {A(3)}/></g>'''),
('Empty cart','A cart with nothing in it and an accent check in the basket.',f'''
<path d="M10 20 H22 L27 32" {L(3)}/><path d="M27 32 H102 L93 68 H36 Z" {B}/>
<path d="M36 68 L32 78 H92" {L(2.5)}/><circle cx="42" cy="86" r="6" {B}/><circle cx="86" cy="86" r="6" {B}/>
<path d="M50 49 L59 58 L77 40" {A(3.5)}/>'''),
]
M['runs']=[
('Hourglass','Sand runs into the lower bulb: time spent, runs kept.',f'''
<rect x="30" y="8" width="60" height="7" rx="3" {B}/><rect x="30" y="85" width="60" height="7" rx="3" {B}/>
<path d="M38 15 C38 38,55 42,55 50 C55 58,38 62,38 85 H82 C82 62,65 58,65 50 C65 42,82 38,82 15 Z" {B}/>
<path d="M45 26 H75 C73 35,65 40,60 45 C55 40,47 35,45 26 Z" {F}/>
<path d="M60 47 V72" {A(1.5,DASH)}/><path d="M43 85 C48 72,72 72,77 85 Z" {F}/>'''),
('Timeline','A run line with two past runs and a dashed accent slot where the next one lands.',f'''
<path d="M24 14 V88" {L(2)}/>
<circle cx="24" cy="24" r="7" style="fill:var(--bg);stroke:var(--accent);stroke-width:2;stroke-dasharray:3 2.5"/>
<rect x="38" y="13" width="70" height="22" rx="5" {A(1.5,DASH)}/>
<circle cx="24" cy="51" r="5.5" {B}/><rect x="38" y="40" width="70" height="22" rx="5" {B}/>{R(46,49,34)}
<circle cx="24" cy="78" r="5.5" {B}/><rect x="38" y="67" width="70" height="22" rx="5" {B}/>{R(46,76,24)}'''),
('Rewind clock','A dial with the history arrow turning back round it.',f'''
<circle cx="62" cy="52" r="28" {B}/>
{''.join(f'<path d="M{62+22*math.cos(math.radians(a)):.1f} {52+22*math.sin(math.radians(a)):.1f} L{62+25*math.cos(math.radians(a)):.1f} {52+25*math.sin(math.radians(a)):.1f}" {L(2)}/>' for a in range(0,360,30))}
<path d="M62 52 V36 M62 52 L73 59" {A(3)}/><circle cx="62" cy="52" r="3" style="fill:var(--accent)"/>
<path d="{arc(62,52,38,-150,170)}" {A(3)}/><path d="M37.7 29.9 L29.1 33 L27.3 23.9" {A(3)}/>'''),
]
def sword(rot,st):
    return f'''<g transform="rotate({rot} 60 52)"><path d="M56 66 H64 V18 L60 8 L56 18 Z" {st}/><rect x="46" y="66" width="28" height="6" rx="3" {st}/><rect x="57" y="72" width="6" height="14" rx="2" {st}/><circle cx="60" cy="90" r="4" {st}/></g>'''
def hexpts(cx,cy,r,off=-90): return [(cx+r*math.cos(math.radians(off+60*i)),cy+r*math.sin(math.radians(off+60*i))) for i in range(6)]
hx=hexpts(60,50,40); P=lambda ps:' '.join(f'{x:.1f},{y:.1f}' for x,y in ps)
t=[(60,24),(83,62),(37,62)]
M['matchups']=[
('Crossed swords','Your blade (accent) crossed with an opponent’s.',sword(-38,B)+sword(38,F)),
('Twenty-sided die','The table’s d20, its top face lit.',f'''
<polygon points="{P(hx)}" {B}/><polygon points="{P(t)}" {F}/>
{''.join(f'<path d="M{a[0]:.1f} {a[1]:.1f} L{b[0]:.1f} {b[1]:.1f}" {L(1.5)}/>' for a,b in [(hx[0],t[0]),(hx[1],t[0]),(hx[1],t[1]),(hx[2],t[1]),(hx[3],t[1]),(hx[3],t[2]),(hx[4],t[2]),(hx[5],t[2]),(hx[5],t[0])])}
<text x="60" y="54" text-anchor="middle" style="font:700 13px Cinzel,serif;fill:var(--accent)">20</text>'''),
('Shields face off','Your shield (accent) and an opponent’s, a vs between them.',f'''
<path d="M66 20 H104 V48 C104 68,92 80,85 86 C78 80,66 68,66 48 Z" {B}/><path d="M76 34 H94" {L(2)}/>
<path d="M14 20 H52 V48 C52 68,40 80,33 86 C26 80,14 68,14 48 Z" {F}/><path d="M33 32 V64 M23 44 H43" {A(2.5)}/>
<circle cx="59" cy="52" r="10" style="fill:var(--bg);stroke:var(--border-strong);stroke-width:1.5"/>
<text x="59" y="56" text-anchor="middle" style="font:600 10px 'IBM Plex Mono',monospace;fill:var(--fg-faint)">VS</text>'''),
]
M['combos']=[
('Linked rings','Two rings that hold each other: one of yours, its partner in accent.',f'''
<circle cx="74" cy="50" r="24" {A(6)}/><circle cx="46" cy="50" r="24" {L(6)}/>
<path d="{arc(74,50,24,-160,-130)}" {A(6)}/>'''),
('Puzzle pieces','Two pieces that fit, the accent one sliding in.',f'''
<path d="M16 26 H58 V40 C66 34,74 42,74 50 C74 58,66 66,58 60 V76 H16 Z" {B}/>
<g transform="rotate(8 84 50) translate(6 -2)"><path d="M62 26 H104 V76 H62 V60 C70 66,78 58,78 50 C78 42,70 34,62 40 Z" {F}/></g>'''),
('Infinite loop','The combo loop with a piece at each end.',f'''
<path d="M60 50 C48 30,24 30,24 50 C24 70,48 70,60 50" {L(5)}/><path d="M60 50 C72 30,96 30,96 50 C96 70,72 70,60 50" {A(5)}/>
<circle cx="24" cy="50" r="9" {B}/><circle cx="96" cy="50" r="9" {F}/>'''),
]
M['upload']=[
('Box and arrow','Your collection box, an upload rising out of it.',f'''
<path d="M24 50 L14 36 H54 L60 50 Z" {B}/><path d="M96 50 L106 36 H66 L60 50 Z" {B}/>
<path d="M60 70 V14 M47 28 L60 14 L73 28" {A(4)}/>
<rect x="24" y="50" width="72" height="40" rx="3" {B}/>{R(50,66,20)}'''),
('Cloud up','A cloud, the upload arrow riding an accent disc into it.',f'''
<path d="M32 74 H88 C100 74,106 64,102 55 C98 46,88 44,82 46 C78 32,60 26,50 36 C44 32,34 34,31 42 C21 42,14 52,18 62 C21 70,26 74,32 74 Z" {B}/>
<circle cx="60" cy="74" r="16" {F}/><path d="M60 83 V64 M52 71 L60 63 L68 71" {A(3.5)}/>'''),
('Stacked layers','Layers of your collection, the newest one lit.',f'''
<path d="M60 64 L104 78 L60 92 L16 78 Z" {B}/><path d="M60 50 L104 64 L60 78 L16 64 Z" {B}/>
<path d="M60 36 L104 50 L60 64 L16 50 Z" {F}/><path d="M60 40 V8 M50 18 L60 8 L70 18" {A(3.5)}/>'''),
]
seat=lambda a,r,st,rad=7: f'<circle cx="{60+36*math.cos(math.radians(a)):.1f}" cy="{50+36*math.sin(math.radians(a)):.1f}" r="{rad}" {st}/>'
M['people']=[
('Talk bubbles','Two speech bubbles, the accent one adding someone.',f'''
<path d="M20 14 H66 C72 14,76 18,76 24 V46 C76 52,72 56,66 56 H34 L24 66 V56 H20 C14 56,10 52,10 46 V24 C10 18,14 14,20 14 Z" {B}/>{R(20,28,38)}{R(20,38,26)}
<path d="M54 40 H100 C106 40,110 44,110 50 V74 C110 80,106 84,100 84 H96 V94 L86 84 H54 C48 84,44 80,44 74 V50 C44 44,48 40,54 40 Z" {F}/>
<path d="M77 52 V72 M67 62 H87" {A(3)}/>'''),
('Seats at a table','A table from above: your seat lit, two taken, two open.',f'''
<circle cx="60" cy="50" r="24" {B}/>{seat(90,36,'style="fill:var(--accent)"',8)}{seat(162,36,B)}{seat(18,36,B)}
{seat(234,36,A(1.5,DASH))}{seat(306,36,A(1.5,DASH))}'''),
('Invite code','The invite QR with the link that brings a friend in.',f'''
<rect x="18" y="10" width="62" height="62" rx="6" {B}/>
<rect x="26" y="18" width="16" height="16" rx="3" {L(2.5)}/><rect x="56" y="18" width="16" height="16" rx="3" {L(2.5)}/><rect x="26" y="48" width="16" height="16" rx="3" {L(2.5)}/>
{''.join(f'<rect x="{x}" y="{y}" width="5" height="5" rx="1" style="fill:var(--fg-faint)"/>' for x,y in [(48,20),(48,30),(50,42),(58,42),(66,46),(56,52),(48,58)])}
<g transform="rotate(-40 86 72)"><rect x="62" y="64" width="30" height="16" rx="8" {F}/><rect x="80" y="64" width="30" height="16" rx="8" {A(3)}/><rect x="62" y="64" width="30" height="16" rx="8" {A(3)}/></g>'''),
]
M['lore']=[
('Open book','A book lying open, its accent ribbon marking the page.',f'''
<path d="M60 28 C48 20,28 20,12 24 V82 C28 78,48 78,60 86 Z" {B}/><path d="M60 28 C72 20,92 20,108 24 V82 C92 78,72 78,60 86 Z" {B}/>
{R(20,34,30)}{R(20,43,26)}{R(20,52,30)}{R(70,34,30)}{R(70,43,22)}
<path d="M84 22 V62 L90 56 L96 62 V22" {F}/>'''),
('Quill and ink','An ink pot and an accent quill, a line already written.',f'''
<rect x="14" y="60" width="36" height="30" rx="7" {B}/><rect x="22" y="52" width="20" height="10" rx="2" {B}/>
<path d="M46 86 C54 60,78 28,106 10 C98 36,74 66,46 86 Z" {F}/><path d="M42 92 L96 22" {A(1.8)}/>
{R(62,84,40)}'''),
('Scroll','A scroll unrolled to a quote.',f'''
<rect x="22" y="22" width="76" height="58" {B}/>
<rect x="12" y="16" width="12" height="70" rx="6" {F}/><rect x="96" y="16" width="12" height="70" rx="6" {F}/>
<text x="34" y="52" style="font:700 30px Georgia,serif;fill:var(--accent)">“</text>{R(52,38,34)}{R(52,48,28)}{R(34,60,52)}{R(34,69,36)}'''),
]
M['shelves']=[
('Bookshelf','A shelf with deck boxes on it and a dashed accent gap where a deck goes.',f'''
<rect x="8" y="84" width="104" height="6" rx="2" {B}/><rect x="8" y="10" width="6" height="80" rx="2" {B}/><rect x="106" y="10" width="6" height="80" rx="2" {B}/>
<rect x="20" y="40" width="20" height="44" rx="3" {B}/><rect x="42" y="34" width="20" height="50" rx="3" {B}/>
<rect x="66" y="38" width="20" height="44" rx="3" {A(2,DASH)}/><g transform="rotate(10 96 84)"><rect x="86" y="44" width="16" height="40" rx="3" {B}/></g>'''),
('Open deck box','A deck box with its lid up and nothing inside.',f'''
<g transform="rotate(-16 30 40)"><rect x="30" y="14" width="64" height="26" rx="4" {F}/></g>
<rect x="28" y="40" width="64" height="50" rx="4" {B}/><path d="M34 46 H86" {L(1.5)}/><rect x="48" y="64" width="24" height="10" rx="2" {A(1.5)}/>'''),
('Folders','Two shelf folders, the front one’s tab in accent.',f'''
<path d="M14 24 H44 L50 32 H100 C104 32,106 34,106 38 V80 C106 84,104 86,100 86 H20 C16 86,14 84,14 80 Z" {B}/>
<path d="M14 42 H66 L72 34 H100 C104 34,106 36,106 40 V84 C106 88,104 90,100 90 H20 C16 90,14 88,14 84 Z" {F}/>
{R(26,58,40)}{R(26,68,28)}'''),
]
M['sets']=[
('Gem','A cut gem for a set’s symbol, one facet lit.',f'''
<polygon points="30,34 46,16 74,16 90,34 60,88" {B}/><polygon points="46,16 60,34 74,16" {F}/>
<path d="M30 34 H90 M46 16 L40 34 L60 88 L80 34 L74 16 M60 34 L60 88" {L(1.5)}/>
<path d="M98 8 C99 15,100 16,106 17 C100 18,99 19,98 26 C97 19,96 18,90 17 C96 16,97 15,98 8 Z" style="fill:var(--accent)"/>'''),
('Booster pack','A sealed pack, crimped at both ends.',f'''
<g transform="rotate(-10 52 52)"><rect x="22" y="16" width="48" height="72" rx="2" {B}/></g>
<path d="M40 12 L44 18 L48 12 L52 18 L56 12 L60 18 L64 12 L68 18 L72 12 L76 18 L80 12 L84 18 L88 12 V90 L84 84 L80 90 L76 84 L72 90 L68 84 L64 90 L60 84 L56 90 L52 84 L48 90 L44 84 L40 90 Z" {F}/>
<circle cx="64" cy="48" r="10" {A(2.5)}/><path d="M64 42 L67 48 L64 54 L61 48 Z" style="fill:var(--accent)"/>'''),
('Release line','Sets along a release line, the newest one lit.',f'''
<path d="M10 56 H110" {L(2)}/>
<path d="M22 46 L32 56 L22 66 L12 56 Z" {B}/><path d="M48 46 L58 56 L48 66 L38 56 Z" {B}/><path d="M74 46 L84 56 L74 66 L64 56 Z" {B}/>
<path d="M98 38 L116 56 L98 74 L80 56 Z" {F}/><path d="M98 48 L104 56 L98 64 L92 56 Z" style="fill:var(--accent)"/>
{R(14,78,16)}{R(40,78,16)}{R(66,78,16)}'''),
]
def svg(body,size):
    k=size/100
    return f'<svg width="{120*k:.0f}" height="{100*k:.0f}" viewBox="0 0 120 100" aria-hidden="true" style="display:block;overflow:visible">{body}</svg>'
