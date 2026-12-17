import json
MENU="button[aria-expanded][aria-label*='Prime Time'] >> visible=true"
ROW="[data-share-row] >> visible=true"
TOG="[data-share-toggle] >> visible=true"
COPY="[data-share-link] button:has-text('Copy') >> visible=true"
S=[]
def both(id, fix, click, ws=((1300,900),(390,844)), **kw):
    for w,h in ws:
        S.append({"id":f"{id}-{w}","w":w,"h":h,"fix":{"path":"/decks/d1",**fix},"click":click,**kw})
both("rest",{"token":None},[])
both("menu",{"token":None},[MENU])
both("menuon",{"token":"k7Qx2mPa9vRt"},[MENU])
both("off",{"token":None},[MENU,ROW])
both("on",{"token":None},[MENU,ROW,TOG])
both("share",{"token":"k7Qx2mPa9vRt","canShare":True},[MENU,ROW],ws=((390,844),))
both("copied",{"token":"k7Qx2mPa9vRt"},[MENU,ROW,COPY])
both("refused",{"token":None,"refuse":True},[MENU,ROW,TOG])
both("refusedoff",{"token":"k7Qx2mPa9vRt","refuse":True},[MENU,ROW,TOG])
json.dump(S,open('specs_s.json','w'),indent=0)
P=[]
for w,h in ((1300,900),(390,844)):
    P.append({"id":f"page-{w}","w":w,"h":h,"fix":{}})
    P.append({"id":f"pagefull-{w}","w":w,"h":h,"fix":{},"full":True})
    P.append({"id":f"cards-{w}","w":w,"h":h,"fix":{"ls":{"the99:public:deckView":"card"},"artOnly":True}})
    P.append({"id":f"gone-{w}","w":w,"h":h,"fix":{"gone":True}})
json.dump(P,open('specs_p.json','w'),indent=0)
