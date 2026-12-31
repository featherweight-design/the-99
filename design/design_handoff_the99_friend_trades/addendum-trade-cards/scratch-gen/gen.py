import json,sys
R=sys.argv[1]
B={"accept-1300": "3cc417f72cce691c6cb7d797047cfc1b", "tab-1300": "547da78589419b4b708391e97fbd84fa", "accept-390": "36a09839f77ed8cb79fa1b098449e093", "tab-390": "bf92e664095004cebae6ac626a02c033", "pick-1300": "1a1fb6b9146b1eaa9a385d96e00b7666", "pick-390": "75750eab4a5d4d28a3660d429ee2d7a6", "picked-1300": "22f30f7be49b703376a2c930d5de2f93", "picked-390": "24bdc807c9c56a49968c65634a9e7d9a", "look-1300": "2e4cdde66a782f46de291a8229a5ab70", "look-390": "ccaae4ade5ef4cef1fa811a701ae11c0", "confr-1300": "d42fa8b2d152e4ab9836b08bee7474ae", "confs-1300": "e305cc46b5c4c1390e60d70d8a19daf0", "confa-1300": "17a143a03c4300e076fe29e7054365b6", "confa-390": "e396e72316f2697517df0e47fa7facbe", "confs-390": "64203b39079a5548ff7a226515e03a55", "hover-1300": "f22e9b515de4fc3d572b1186c1ed20e8", "rows-1300": "4f2195d6c3ccae8ca288f1f10be946cc", "conf-1300": "b1e5838d7d9cc02cdb293d1a8862ccb3", "small-1300": "7fe2955866157367ad5a9c62a9224df5", "offer-1300": "c0f7e1d734d14a0b430e789cbc289f4d", "offer-390": "af4a049f1baf1b75f1439d89c910b603", "draftlist-1300": "b786d303fb52f2f48ec12b02ef8b0662", "draftlist-390": "9ca01235150997868e45f42de2a3142e", "draftend-1300": "d4dd85b938524e905aa5017c2d7ee67f", "draftend-390": "5a1e75b4eb37f3208794ea96390991b8", "load-1300": "2b02cebfdead341326197a8cbc5d9bbc", "load-390": "d0b88a03a949b45ae67a986a05855156", "pre-1300": "8959bb10a31b753c83b2e2f259dec0f5"}
B.update({'looka-1300': 'd92c6490d6dc51d2dad007c9347d1ae7', 'lookac-1300': '403683178bf5c63c6896534840c55d40', 'looka-390': '7d31b480da0acab27b2e1b34d8b25fce', 'look-390': 'bf794ac51bec00e64969c7306effbf96', 'lookmine-390': 'c36570d4ffa24bdb5a33350c9f42184f'})
def fig(k,l):
  w,h=(780,535) if k.startswith('rows') else (680,790) if k.endswith("1300") else (390,844)
  return w,f'<figure style="margin:0;display:flex;flex-direction:column;gap:12px;width:{w}px"><figcaption style="font-size:18px;font-weight:600;color:#E6E8F0">{l}</figcaption><img src="/_blob/{B[k]}" alt="{l}" style="display:block;width:{w}px;height:{h}px;border-radius:10px"></figure>'
def page(t,sub,figs):
  f=[fig(*x) for x in figs];w=max(sum(a for a,_ in f)+40*(len(f)-1)+128,1000);h=1150
  return t,w,h,f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{t}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0}}
a{{color:#8FB4FF}}a:hover{{color:#B7CEFF}}
</style>
</helmet>
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:64px;display:flex;flex-direction:column;gap:40px;background:#14161D;color:#E6E8F0;font-family:Inter,system-ui,sans-serif">
<div style="display:flex;flex-direction:column;gap:12px"><h1 style="margin:0;font-size:40px;font-weight:600">{t}</h1><p style="margin:0;font-size:20px;line-height:1.5;color:#B4B9CA;max-width:1000px;text-wrap:pretty">{sub}</p></div>
<div style="display:flex;gap:40px;align-items:flex-start">{"".join(b for _,b in f)}</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
P={"Main":page("An accepted trade","Each side is its own tab, and yours opens first once the trade is accepted. Every card shows its set, number and price. Cards run white, blue, black, red, green, multicolor, colorless, then lands, by mana value.",[("accept-1300","What you give, desktop"),("tab-1300","What Colin gives, desktop"),("accept-390","What you give, phone"),("tab-390","What Colin gives, phone")]),
"Pick":page("Choosing a printing","Adding a card asks which printing only when its owner has more than one. A copy that isn’t in a deck is selected first. After that, the line under the card opens the choices again.",[("pre-1300","Before adding"),("pick-1300","Adding it"),("picked-1300","The foil, on the trade"),("pick-390","Adding it, phone"),("picked-390","On the trade, phone")]),
"Look":page("The printing is gone","The message says whether Colin has another printing to spare. If so, Counter opens the choices right away. Nothing is swapped in on its own.",[("looka-1300","Colin has another printing"),("lookac-1300","After pressing Counter"),("looka-390","Another printing, phone"),("look-390","None left to spare"),("lookmine-390","Your own offer, none left")]),
"Fix":page("Update your collection","If a different printing changed hands, press the line under the card before you confirm. Cards you give list the printings you own. Cards you get list every printing.",[("confs-1300","Before you confirm"),("confr-1300","A card you gave"),("confa-1300","A card you got"),("confs-390","Before you confirm, phone"),("confa-390","A card you got, phone")]),
"Offer":page("An offer to answer","The friend’s cards open first.",[("offer-1300","Desktop"),("offer-390","Phone")]),
"Hover":page("Hover previews","Resting on a card shows it at the size used in the rest of the app.",[("hover-1300","A trade"),("conf-1300","Update your collection"),("rows-1300","Trades on the Friends page")]),
"Propose":page("Proposing a trade","The small row stays, so the picker keeps its room. Pressing the “more” tile lists both sides, with larger pictures. A card with several printings can be changed from its row.",[("draftlist-1300","List open, desktop"),("draftend-1300","Scrolled to the other side"),("draftlist-390","List open, phone"),("draftend-390","Scrolled to the other side")]),
"Small":page("A smaller trade","Three cards for four.",[("small-1300","Desktop")]),
"Loading":page("While a trade loads","The shapes match the tabs and the new card size.",[("load-1300","Desktop"),("load-390","Phone")])}
pos={"Main":(0,0),"Pick":(0,1270),"Look":(0,2540),"Offer":(2960,2540),"Fix":(0,3810),"Hover":(0,5080),"Propose":(0,6350),"Small":(0,7620),"Loading":(1120,7620)}
bo={}
for k,(t,w,h,s) in P.items():
  open(f"{R}/project/{k}.dc.html","w").write(s);x,y=pos[k];bo[k+".dc.html"]=dict(x=x,y=y,w=w,h=h,title=t);print(k,w,h)
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-31T02:00:00Z"},"title":"Trade cards that are easier to scan","launch":{"view":"canvas"},"pages":[],"boards":bo,"order":list(bo),"notes":{},"designSystems":[]},open(f"{R}/project/canvas.json","w"))
