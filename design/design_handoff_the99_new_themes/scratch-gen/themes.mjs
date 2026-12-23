import { readFileSync, writeFileSync } from "node:fs";
import { contrast, chroma, deltaEOk, hueGap } from "./base/src/lib/theme/color.ts";
const lin=c=>c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055;
function raw(L,C,h){const a=C*Math.cos(h*Math.PI/180),b=C*Math.sin(h*Math.PI/180);const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
 return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];}
export function lch(L,C,h){ for(;C>=0;C-=.002){const r=raw(L,Math.max(C,0),h);if(r.every(x=>x>=-.0005&&x<=1.0005)||C<.002)return "#"+r.map(x=>Math.round(255*lin(Math.min(1,Math.max(0,x)))).toString(16).padStart(2,"0")).join("").toUpperCase();}}
const GR=["bg","surface","surface-raised","surface-sunken","surface-rail","elevated"];
const solve=(C,h,grounds,min,from)=>{for(let L=from;L<1;L+=.002){const x=lch(L,C,h);if(grounds.every(g=>contrast(x,g)>=min))return x;}};
// ground: ladder of L; gh/gc hue+chroma of grounds; th/tc text; a accent
const LAD={std:[.178,.218,.231,.198,.186,.207,.262,.225,.258,.312,.366], black:[0,.155,.175,.125,.105,.14,.215,.165,.225,.29,.345], lift:[.192,.236,.250,.217,.203,.226,.280,.244,.275,.332,.39]};
const hx=(r,g,b)=>{const f=[r,g,b].map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});const l=Math.cbrt(.4122214708*f[0]+.5363325363*f[1]+.0514459929*f[2]),m=Math.cbrt(.2119034982*f[0]+.6806995451*f[1]+.1073969566*f[2]),s=Math.cbrt(.0883024619*f[0]+.2817188376*f[1]+.6299787005*f[2]);
 const L=.2104542553*l+.793617785*m-.0040720468*s,a=1.9779984951*l-2.428592205*m+.4505937099*s,b2=.0259040371*l+.7827717662*m-.808675766*s;return [L,Math.hypot(a,b2),(Math.atan2(b2,a)*180/Math.PI+360)%360]};
const T=[
 {k:"edge",name:"Long Night",plane:"The Edge",lad:"black",gh:270,gc:.004,th:265,tc:.006,fgL:.93,a:[.83,.018,262],font:"antonio"},
 {k:"theros",name:"Starfall",plane:"Theros",lad:"std",gh:274,gc:.0185,th:268,tc:.022,fgL:.93,a:[.875,.16,98],font:"philosopher"},
 {k:"avishkar",name:"Updraft",plane:"Avishkar",lad:"std",gh:48,gc:.015,th:70,tc:.02,fgL:.925,a:[.80,.125,190],font:"rozhaone"},
 {k:"bloomburrow",name:"Blossom Fall",plane:"Bloomburrow",lad:"lift",gh:150,gc:.017,th:110,tc:.018,fgL:.93,a:[.82,.095,12],font:"bellota"},
 {k:"tarkir",name:"Thunderhead",plane:"Tarkir",lad:"lift",gh:245,gc:.012,th:230,tc:.012,fgL:.94,a:[.79,.13,226],font:"grenzegotisch"},
 {k:"lorwyn",name:"Eclipse",plane:"Lorwyn",lad:"std",gh:335,gc:.017,th:320,tc:.016,fgL:.92,a:[.76,.16,330],font:"uncialantiqua"},
 {k:"nauctis",name:"Undertow",plane:"Nauctis",lad:"std",gh:256,gc:.0193,th:225,tc:.02,fgL:.935,a:hx(130,228,240),font:"federo"},
 {k:"titanbreach",name:"Aftershock",plane:"Kamigawa: Titanbreach",lad:"std",gh:312,gc:.0185,th:212,tc:.024,fgL:.935,a:hx(255,60,220),hover:hx(40,230,255),dim:[.46,.085,212],mid:[.60,.17,305],font:"delagothicone"},
 {k:"zhalfir",name:"Daybreak",plane:"Zhalfir",lad:"std",gh:58,gc:.0185,th:88,tc:.0243,fgL:.94,a:hx(250,200,90),dim:[.45,.075,178],font:"righteous"},
];
const K=["bg","surface","surface-raised","surface-rail","surface-sunken","surface-inset","elevated","elevated-hover","border","border-strong","border-dashed"];
let css="",sum=[];
for(const t of T){const v={};K.forEach((k,i)=>{v[k]=lch(LAD[t.lad][i],Math.min(i>7?t.gc*1.5:t.gc,i>7?.038:.0193),t.gh)});
 const G=GR.map(k=>v[k]);const [aL,aC,aH]=t.a;
 v.fg=lch(t.fgL,t.tc,t.th);v["fg-body"]=lch(t.fgL-.155,t.tc*1.2,t.th);v["fg-muted"]=lch(t.fgL-(t.lad=="lift"?.215:.245),t.tc*1.2,t.th);
 v["fg-faint"]=solve(t.tc*1.1,t.th,G,4.62,.55);v["fg-placeholder"]=solve(t.tc*1.1,t.th,[v["surface-sunken"]],4.6,.5);
 v["fg-locked"]=solve(t.tc,t.th,[v.surface],3.06,.4);v["fg-disabled"]=lch(.385,t.tc,t.th);
 if(contrast(v["fg-muted"],v.surface)<contrast(v["fg-faint"],v.surface)*1.12)console.log("muted close",t.k);
 v.accent=lch(aL,aC,aH);v["accent-hover"]=lch(aL+.05,aC,aH);v["accent-text"]="var(--accent)";v["accent-strong"]=lch(aL-.13,aC*.88,aH);v["accent-shadow"]=lch(.40,Math.min(aC*.6,.09),aH);if(t.hover)v["accent-hover"]=lch(...t.hover);if(t.mid)v["accent-strong"]=lch(...t.mid);if(t.dim)v["accent-shadow"]=lch(...t.dim);v["accent-dim"]=v["accent-shadow"];v["accent-mid"]=v["accent-strong"];
 Object.assign(v,{success:"#6FA368",warning:"#E0913C",fact:"#8FA6BE","foil-glint-a":"#FF8CC6","foil-glint-b":"#FFD66E","foil-glint-c":"#8FEBD2","foil-glint-d":"#8CB4FF","foil-glint-e":"#C79BFF","bracket-1":"#8A857C","bracket-2":"#A89A74","bracket-3":"#C9AC62","bracket-4":"#E6D08A","bracket-5":"#FBEFC6",danger:"#C6533F","critical-fg":"#E07A65","avail-soft":"var(--fg-muted)","avail-hard":"var(--accent)","avail-hard-fg":lch(Math.max(aL+.025,.78),aC*.9,aH),"avail-over-fg":"#C86D5B","avail-over-border":"#752619",w:"#F4E9C4",u:"#3A6AA5",b:"#98748F",r:"#C05A3E",g:"#4B7A46","font-display-face":`var(--font-${t.font})`});
 for(const k of ["fg-faint","accent","accent-hover","critical-fg"])for(const g of GR)if(contrast(v[k],v[g])<4.5)console.log("LOW",t.k,k,g,contrast(v[k],v[g]).toFixed(2));
 const d=Object.fromEntries(["w","u","b","r","g","success","warning","danger","bracket-4","fact","critical-fg","fg","fg-body"].map(k=>[k,+deltaEOk(v[k],v.accent).toFixed(3)]));
 sum.push({...t,v,min:Math.min(...G.map(g=>contrast(v.accent,g))),faint:Math.min(...G.map(g=>contrast(v["fg-faint"],g))),crit:Math.min(...G.map(g=>contrast(v["critical-fg"],g)))});
 console.log(t.k,v.accent,v.bg,v.surface,v.elevated,JSON.stringify(d),sum.at(-1).crit.toFixed(2));
 css+=`\n[data-theme="${t.k}"] {\n`+Object.entries(v).map(([k,x])=>`  --${k}: ${x};`).join("\n")+"\n}\n";}
writeFileSync("new-themes.css",css);writeFileSync("themes.json",JSON.stringify(sum,null,1));
