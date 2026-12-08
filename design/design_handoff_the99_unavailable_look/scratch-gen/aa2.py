exec(open('/tmp/aa.py').read().split("import sys")[0])
body={'amonkhet':'C0B8A6','kamigawa':'B1B6C7','ixalan':'B6C2B3','phyrexia':'B5B2BB','eldraine':'B9B2C5','kaldheim':'B3C0C2'}
dash={'amonkhet':'494037','kamigawa':'343843','ixalan':'3B4A3F','phyrexia':'332F36','eldraine':'443C52','kaldheim':'424755'}
locked={'amonkhet':'6E6654','kamigawa':'606476','ixalan':'626E5E','phyrexia':'64616A','eldraine':'6A6475','kaldheim':'5F6D6E'}
G=('bg','surface','elevated')
def worst(col,a,t): return min(cr(mix(a,rgb(col),rgb(t[g])),rgb(t[g])) for g in G)
print("theme | fg label .42 | .50 | fg-body .42 | .50 | box edge .42 | .50 | primary label on fill .42 | .50 | reason line fg-muted full | shipped panel Clear (border-dashed) | Clear all (fg-locked)")
for n,t in T.items():
  pl=lambda a: min(cr(mix(a,rgb(t['bg']),rgb(t[g])),mix(a,rgb(t['fg']),rgb(t[g]))) for g in G)
  print(n, *(f"{x:.2f}" for x in [worst(t['fg'],.42,t),worst(t['fg'],.5,t),worst(body[n],.42,t),worst(body[n],.5,t),worst(t['faint'],.42,t),worst(t['faint'],.5,t),pl(.42),pl(.5),worst(t['muted'],1,t),worst(dash[n],1,t),worst(locked[n],1,t)]))
