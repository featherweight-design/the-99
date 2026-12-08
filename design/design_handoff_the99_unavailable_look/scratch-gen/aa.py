T={'amonkhet':dict(bg='14110E',surface='1E1A15',elevated='29241F',bs='3A3229',fg='EDE6D8',muted='A59C89',faint='948B78',accent='CF8745'),
'kamigawa':dict(bg='0E0F14',surface='16181F',elevated='20222A',bs='262A35',fg='E6E8F0',muted='959AAD',faint='84899B',accent='FF4D9A'),
'ixalan':dict(bg='0E1310',surface='171E19',elevated='212A23',bs='2C3830',fg='E0E7DE',muted='98A695',faint='879383',accent='A3C445'),
'phyrexia':dict(bg='0D0B0E',surface='151317',elevated='1E1C20',bs='262329',fg='E4E2E6',muted='9A96A0',faint='87838D',accent='52827A'),
'eldraine':dict(bg='120E17',surface='1B1821',elevated='26232C',bs='342C41',fg='E4DEEE',muted='9C95A8',faint='8F899B',accent='AE88E6'),
'kaldheim':dict(bg='121217',surface='1E1F26',elevated='2D2E35',bs='2E3340',fg='C6D2D3',muted='95A4A6',faint='8A999B',accent='6C97DB')}
def rgb(h): return [int(h[i:i+2],16)/255 for i in (0,2,4)]
def mix(a,x,y): return [a*p+(1-a)*q for p,q in zip(x,y)]
def lum(c): 
  f=lambda v: v/12.92 if v<=0.03928 else ((v+0.055)/1.055)**2.4
  r,g,b=map(f,c); return .2126*r+.7152*g+.0722*b
def cr(x,y): a,b=sorted([lum(x),lum(y)],reverse=True); return (a+.05)/(b+.05)
import sys
for a in (0.42,0.5,0.55,0.6):
  out=[]
  for n,t in T.items():
    for gname in ('bg','surface','elevated'):
      G=rgb(t[gname])
      fill=mix(a,rgb(t['fg']),G); lab=mix(a,rgb(t['bg']),G)
      p=cr(lab,fill)  # primary label on its dimmed fill
      pf=cr(fill,G)   # dimmed fill vs ground
      g=cr(mix(a,rgb(t['fg']),G),G)  # ghost label vs ground
      ck=cr(mix(a,rgb(t['faint']),G),G) # checkbox border
      ac=cr(mix(a,rgb(t['accent']),G),G)
      out.append((n,gname,p,pf,g,ck,ac))
  print(f"a={a}: primary label min {min(o[2] for o in out):.2f}, primary fill vs ground min {min(o[3] for o in out):.2f}, ghost label min {min(o[4] for o in out):.2f} max {max(o[4] for o in out):.2f}, checkbox edge min {min(o[5] for o in out):.2f}, accent-fill vs ground min {min(o[6] for o in out):.2f}")
# fg-muted reference
print("fg-muted on grounds", min(cr(rgb(t['muted']),rgb(t[g])) for t in T.values() for g in ('bg','surface','elevated')))
print('---')
for a in (0.5,):
  for n,t in T.items():
    r=[]
    for gname in ('bg','surface','elevated'):
      G=rgb(t[gname])
      r.append((cr(mix(a,rgb(t['bg']),G),mix(a,rgb(t['accent']),G)), cr(mix(a,rgb(t['accent']),G),G), cr(mix(a,rgb('C6533F'),G),G), cr(mix(a,rgb(t['muted']),G),G)))
    full=cr(rgb(t['bg']),rgb(t['accent']))
    print(n, 'accent-fill label', f"{min(x[0] for x in r):.2f} (full {full:.2f})", 'accent text', f"{min(x[1] for x in r):.2f}", 'danger text', f"{min(x[2] for x in r):.2f}", 'muted text', f"{min(x[3] for x in r):.2f}")
