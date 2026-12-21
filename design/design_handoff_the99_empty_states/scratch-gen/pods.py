import math
from marks import B,F,A,L,R,svg
def pt(cx,cy,r,a): return cx+r*math.cos(math.radians(a)),cy+r*math.sin(math.radians(a))
def seats(cx,cy,r,n,st,rad,off=-90):
    return ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rad}" {st}/>' for x,y in (pt(cx,cy,r,off+360*i/n) for i in range(n)))
PODS=[
('Table for four','A play table from above, in accent, with four seats round it.',f'''
{seats(60,50,38,4,B,9,-45)}<circle cx="60" cy="50" r="26" {F}/><circle cx="60" cy="50" r="19" {A(1.5,';stroke-dasharray:4 3')}/>'''),
('Ring of seats','An accent ring holding the pod together, four seats inside it.',f'''
<circle cx="60" cy="50" r="40" {A(3)}/>{seats(60,50,22,4,B,10,-90)}<circle cx="60" cy="50" r="5" style="fill:var(--accent)"/>'''),
('Pod banner','A pennant on its pole, in accent, the group’s crest on it.',f'''
<rect x="26" y="8" width="5" height="86" rx="2.5" {B}/><circle cx="28.5" cy="8" r="5" {B}/>
<path d="M31 16 H96 L86 34 L96 52 H31 Z" {F}/>
{seats(56,34,0,1,'style="fill:var(--accent)"',0)}<circle cx="50" cy="34" r="5" style="fill:var(--accent)"/><circle cx="64" cy="34" r="5" style="fill:var(--accent)"/><circle cx="57" cy="25" r="4" style="fill:var(--accent)"/><circle cx="57" cy="43" r="4" style="fill:var(--accent)"/>'''),
]
SEAT='style="fill:var(--elevated);stroke:var(--fg-faint);stroke-width:2"'
def chair(a):
    x,y=pt(60,50,37,a)
    return f'<g transform="rotate({a+90:.0f} {x:.1f} {y:.1f})"><rect x="{x-10:.1f}" y="{y-8:.1f}" width="20" height="16" rx="5" {SEAT}/><path d="M{x-7:.1f} {y+3:.1f} H{x+7:.1f}" style="fill:none;stroke:var(--fg-faint);stroke-width:2;stroke-linecap:round"/></g>'
PODS_A2=[
('Table for four, round seats','Seats drawn in the faint ink at 2px so they read on the surface.',f'''
{seats(60,50,38,4,SEAT,9,-45)}<circle cx="60" cy="50" r="26" {F}/><circle cx="60" cy="50" r="19" {A(1.5,';stroke-dasharray:4 3')}/>'''),
('Table for four, chairs','Chairs with a back, in the faint ink, facing the table.',f'''
{''.join(chair(a) for a in (-45,45,135,225))}<circle cx="60" cy="50" r="25" {F}/><circle cx="60" cy="50" r="18" {A(1.5,';stroke-dasharray:4 3')}/>'''),
]
