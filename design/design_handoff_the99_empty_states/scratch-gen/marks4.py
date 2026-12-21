from marks import B,F,A,L,R,svg
INF='M60 50 C48 30,24 30,24 50 C24 70,48 70,60 50 C72 30,96 30,96 50 C96 70,72 70,60 50'
T=lambda p: f'style="fill:color-mix(in srgb,var(--accent) {p}%,var(--bg));stroke:var(--accent);stroke-width:1.2;stroke-linejoin:round"'
SP=lambda x,y,s: f'<polygon points="{x},{y-s} {x+s*.22},{y-s*.22} {x+s},{y} {x+s*.22},{y+s*.22} {x},{y+s} {x-s*.22},{y+s*.22} {x-s},{y} {x-s*.22},{y-s*.22}" style="fill:var(--accent);stroke:var(--bg);stroke-width:2;paint-order:stroke"/>'
N={}
N['combos']=[
('Loop, raised','The whole loop in accent, sitting on a raised outlined loop like the Notes slips, a piece at each end.',f'''
<g transform="translate(5 6)"><path d="{INF}" {L(9)}/></g><path d="{INF}" {A(5)}/>
<circle cx="24" cy="50" r="9" {F}/><circle cx="96" cy="50" r="9" {F}/>'''),
('Loop ribbon','The loop as a flat accent ribbon that crosses over itself.',f'''
<path d="{INF}" style="fill:none;stroke:var(--accent);stroke-width:13;stroke-linecap:round"/>
<path d="{INF}" style="fill:none;stroke:color-mix(in srgb,var(--accent) 22%,var(--bg));stroke-width:9;stroke-linecap:round"/>
<path d="M52 38 C56 43,58 46,60 50 C62 54,64 57,68 62" style="fill:none;stroke:var(--accent);stroke-width:13;stroke-linecap:butt"/>
<path d="M51 37 C55.5 42.5,58 46,60 50 C62 54,64.5 57.5,69 63" style="fill:none;stroke:color-mix(in srgb,var(--accent) 22%,var(--bg));stroke-width:9;stroke-linecap:butt"/>'''),
('Loop in motion','The accent loop with arrows running round it and a spark where it crosses: it keeps going.',f'''
<path d="{INF}" {A(4)}/>
<path d="M33 32 L40 34 L35 40" {A(3)}/><path d="M87 68 L80 66 L85 60" {A(3)}/>
{SP(60,50,12)}'''),
]
gem_pts='30,34 46,16 74,16 90,34 60,88'
N['sets']=[
('Accent gem','The cut gem all in accent, its top facet brightest, a spark beside it.',f'''
<polygon points="{gem_pts}" {T(12)}/><polygon points="46,16 60,34 74,16" {T(40)}/>
<path d="M30 34 H90 M46 16 L40 34 L60 88 L80 34 L74 16 M60 34 L60 88" {A(1.4)}/><polygon points="{gem_pts}" {A(1.8)}/>
{SP(100,16,8)}'''),
('Gem on a plate','The accent gem set in a raised outlined plate, like a set symbol on its tile.',f'''
<rect x="22" y="12" width="76" height="80" rx="12" {B}/>
<g transform="translate(60 52) scale(.72) translate(-60 -52)"><polygon points="{gem_pts}" {T(12)}/><polygon points="46,16 60,34 74,16" {T(40)}/>
<path d="M30 34 H90 M46 16 L40 34 L60 88 L80 34 L74 16 M60 34 L60 88" {A(1.8)}/><polygon points="{gem_pts}" {A(2.2)}/></g>'''),
('Shaded gem','The accent gem with every facet shaded a step lighter toward the light.',f'''
<polygon points="30,34 40,34 60,88" {T(10)}/><polygon points="40,34 60,34 60,88" {T(22)}/><polygon points="60,34 80,34 60,88" {T(32)}/><polygon points="80,34 90,34 60,88" {T(16)}/>
<polygon points="30,34 46,16 40,34" {T(22)}/><polygon points="46,16 60,34 40,34" {T(32)}/><polygon points="46,16 74,16 60,34" {T(48)}/><polygon points="74,16 80,34 60,34" {T(32)}/><polygon points="74,16 90,34 80,34" {T(22)}/>
<polygon points="{gem_pts}" {A(1.8)}/>'''),
]
