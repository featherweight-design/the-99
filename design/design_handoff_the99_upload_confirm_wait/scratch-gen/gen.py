import json, os, html
D=os.path.dirname(os.path.abspath(__file__)); P=os.path.join(D,'project')
S=json.load(open(os.path.join(D,'sizes.json')))
CSS='''body{margin:0}
.b{padding:48px;background:#0F0D0B;font-family:'IBM Plex Sans',sans-serif;color:#EDE6D8;box-sizing:border-box}
.t{font:700 30px/1.2 'IBM Plex Sans',sans-serif;margin:0 0 10px}.n{font-size:17px;color:#CFC7B8;max-width:1700px;line-height:1.55;margin:0 0 30px}
.sec{font:600 15px 'IBM Plex Mono',monospace;letter-spacing:.1em;color:#E0A15E;margin:40px 0 14px}
.row{display:flex;gap:60px;align-items:flex-start}.f{display:flex;flex-direction:column;gap:8px}.f span{font:13px 'IBM Plex Mono',monospace;color:#A39A86}.f span.a{color:#E0A15E}
.f img{display:block;border:1px solid #2B241B}'''
HEAD='''<!doctype html>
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
TAIL='''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
def board(name,title,note,sections):
    body=[];W=0;H=48+40+30*(len(note)//170+1)+40
    for sec,frames in sections:
        cells=[];w=0;h=0
        for fid,label in frames:
            fw,fh=S[fid]; a=' class="a"' if fid.startswith('a-') else ''
            cells.append(f'<div class="f"><span{a}>{html.escape(label)}</span><img src="art/{fid}.jpg" width="{fw}" height="{fh}" alt="{html.escape(label)}"></div>')
            w+=fw+60;h=max(h,fh+29)
        body.append(f'<p class="sec">{html.escape(sec)}</p><div class="row">{"".join(cells)}</div>')
        W=max(W,w-60);H+=h+70
    W+=96;H+=48
    src=HEAD.format(title=html.escape(title),css=CSS)+f'<div class="b" style="width:{W}px;min-height:{H}px"><p class="t">{html.escape(title)}</p><p class="n">{html.escape(note)}</p>{"".join(body)}</div>\n'+TAIL.format(w=W,h=H)
    open(os.path.join(P,name+'.dc.html'),'w').write(src)
    return W,H
B={}
B['B0-Commanders-Line']=('First-import receipt · commander count',board('B0-Commanders-Line','B0 · First-import receipt: the commander count loads in place',
 'R1–R4 (Hugh 12-04: the main fix). The receipt after a first upload draws its commanders line at once: the box at its final size with “Counting the commanders you can build…” and the card search’s 2px sweep along its foot, and See your commanders beside it, live from the start. The count lands in the same box. If the count fails or is zero the box stays, saying where the button goes, so nothing shifts or vanishes. The first import also stops reading like a replace: “Collection added”, a one-line lede, and no “1890 cards differ from the old list”.',
 [('PHONE 390 · before: the line pops in',[('b-R0-phone','BEFORE · while counting (nothing)'),('b-R47-phone','BEFORE · counted (pops in)')]),
  ('PHONE 390 · after',[('a-RC-phone','AFTER · counting'),('a-R47-phone','AFTER · counted'),('a-RN-phone','AFTER · failed or none')]),
  ('DESKTOP 1300 · before',[('b-R0-desk','BEFORE · while counting'),('b-R47-desk','BEFORE · counted')]),
  ('DESKTOP 1300 · after',[('a-RC-desk','AFTER · counting'),('a-R47-desk','AFTER · counted'),('a-RN-desk','AFTER · failed or none')])]))
B['B1-Loading']=('Loading · the step draws from the pick',board('B1-Loading','B1 · Loading: the step draws from the pick',
 'C1–C5. The moment a file is picked, the next step draws with the file’s name: a first upload’s review, a repeat upload’s choice. The 2px bar (card search’s SearchProgress) runs along the step’s top edge; the status sits in the slot its answer lands in; every figure waits as a skeleton bar in the shape that lands. Cancel works throughout, cards can be picked, Continue is held. Nothing above the fold moves when the figures arrive.',
 [('FIRST UPLOAD · DESKTOP 1300 · reading → loaded',[('a-F1-desk','AFTER · reading'),('a-F2-desk','AFTER · loaded (lands in place)')]),
  ('FIRST UPLOAD · PHONE 390 · reading → loaded',[('a-F1-phone','AFTER · reading'),('a-F2-phone','AFTER · loaded')]),
  ('REPEAT UPLOAD · DESKTOP 1300 · was the crown screen',[('b-CW-desk','BEFORE · shipped crown wait'),('a-C1-desk','AFTER · reading'),('a-C2-desk','AFTER · comparing'),('a-C3-desk','loaded (shipped)')]),
  ('REPEAT UPLOAD · PHONE 390',[('b-CW-phone','BEFORE · shipped crown wait'),('a-C1-phone','AFTER · reading'),('a-C2-phone','AFTER · comparing'),('a-C3-phone','loaded (shipped)')])]))
B['B2-First-vs-Repeat']=('First upload vs repeat upload',board('B2-First-vs-Repeat','B2 · First upload vs repeat upload',
 'C6–C7. A first upload has nothing to replace, so its review stops saying so: “Review your collection” (the page above it is “Add your collection”), STEP 2 OF 2, and the R2 Replace summary’s top half: the cards it starts with, then the file line. The issue boxes, bar and Continue to import are unchanged. A repeat upload keeps the choice and “Review before you replace” as shipped (R2).',
 [('FIRST UPLOAD · DESKTOP 1300',[('b-F2-desk','BEFORE · shipped'),('a-F2-desk','AFTER · R1')]),
  ('FIRST UPLOAD · PHONE 390',[('b-F2-phone','BEFORE · shipped'),('a-F2-phone','AFTER · R1')]),
  ('REPEAT UPLOAD · unchanged, for comparison',[('a-C3-desk','Choice · desktop'),('a-V-desk','Review before you replace · desktop'),('a-C3-phone','Choice · phone'),('a-V-phone','Review · phone')])]))
B['B3-Failed']=('Failed parse',board('B3-Failed','B3 · Failed parse: fails in place',
 'C8. A file the server can’t read fails on the step it opened: the title says so (shipped “We couldn’t read this file”), and one alert box (the shipped no-column alert) gives the reason, then Choose another file and Paste a list. A failed upload (network) offers Try again. Cancel stays in the foot; Continue stays held.',
 [('FIRST UPLOAD · no Quantity column, from Moxfield',[('a-F3-desk','AFTER · desktop 1300'),('a-F3-phone','AFTER · phone 390')]),
  ('REPEAT UPLOAD · not UTF-8',[('a-C4-desk','AFTER · desktop 1300'),('a-C4-phone','AFTER · phone 390')]),
  ('THE OTHER REASONS · phone 390',[('a-X3-phone','No Name column'),('a-X1-phone','No cards in this file (new)'),('a-X2-phone','Upload didn’t finish (new)')])]))
json.dump({k:v[1] for k,v in B.items()},open(os.path.join(D,'boards.json'),'w'))
print(json.dumps({k:v[1] for k,v in B.items()}))
