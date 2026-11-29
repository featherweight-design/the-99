// The tester note's band, B "Fresh pack", R5 (Hugh's storyboard, 2026-11-29 16:13 MT):
//  1. the pack zooms in, small to large, in the middle, showing 99 · PLAYTEST BOOSTER;
//  2. it slides down and tears open (the crimp travels with the pack until it rips); confetti flies out and five cards
//     zoom upwards one by one, each the size of the pack;
//  3. the pack slides away and the cards land one by one in a fan, smaller to fit;
//  4. the last card lands in the centre with The 99's crowned numeral; the sunburst comes up behind it and that card
//     takes the foil shine.
// One markup + one stylesheet, for the frames (r-tester.tsx) and the live board (Pack.dc.html). Every animation runs
// off `--t` (a time offset), so a paused copy with --t set draws any moment. Tokens only, except the 99 card's holo
// (a thin rainbow at 9%, like a real foil).

export const SETTLED = 5.2;

export const css = `
.tb{position:absolute;inset:0;overflow:hidden;isolation:isolate;--t:0s;
  background:radial-gradient(240px 150px at 50% 70%,color-mix(in oklab,var(--accent) 22%,transparent),transparent 70%),linear-gradient(var(--surface-inset),var(--surface-rail))}
.tb *{box-sizing:border-box}
.tb i{font-style:normal}
.tb .s{position:absolute;left:50%;top:0;width:300px;height:132px;margin-left:-150px;transform-origin:50% 0}
@media (min-width:768px){.tb .s{transform:scale(1.16)}}

/* Light: sunburst and glow come up as The 99 card lands */
.tb .rays{position:absolute;left:-110px;top:-194px;width:520px;height:520px;border-radius:50%;opacity:0;
  background:repeating-conic-gradient(from 0deg,color-mix(in oklab,var(--accent) 32%,transparent) 0 5deg,transparent 5deg 15deg);
  -webkit-mask:radial-gradient(closest-side,#000 22%,transparent);mask:radial-gradient(closest-side,#000 22%,transparent);
  --d:3.25s;animation:tbRaysIn .8s ease-out, tbSpin 40s linear infinite}
.tb .glow{position:absolute;left:95px;top:14px;width:110px;height:100px;border-radius:50%;background:radial-gradient(closest-side,color-mix(in oklab,var(--accent) 55%,transparent),transparent);opacity:0;filter:blur(6px);
  --d:3.25s;animation:tbGlow 1.4s ease-out}

/* The pack, in layers that move as one: back wall, then the cards, then the front with its crimp */
.tb .pk{position:absolute;left:111px;top:11px;width:78px;height:110px;transform-origin:50% 50%;--d:0s;animation:tbPack 2.05s cubic-bezier(.3,.7,.3,1)}
.tb .back{position:absolute;left:3px;right:3px;top:8px;height:26px;border-radius:2px 2px 0 0;
  background:linear-gradient(100deg,color-mix(in oklab,var(--accent-dim) 70%,black),var(--accent-dim) 45%,color-mix(in oklab,var(--accent-dim) 70%,black))}
.tb .inside{position:absolute;left:4px;right:4px;top:12px;height:14px;background:linear-gradient(var(--bg),color-mix(in oklab,var(--bg) 70%,var(--accent-dim)))}
.tb .front{position:absolute;left:0;right:0;top:10px;bottom:0;border-radius:0 0 3px 3px;overflow:hidden;
  background:
    repeating-linear-gradient(90deg,rgba(255,255,255,.035) 0 1px,transparent 1px 3px),
    repeating-linear-gradient(0deg,rgba(0,0,0,.06) 0 1px,transparent 1px 5px),
    linear-gradient(90deg,color-mix(in oklab,var(--accent-dim) 70%,black) 0%,var(--accent) 4%,color-mix(in oklab,var(--accent) 40%,white) 9%,var(--accent) 14%,color-mix(in oklab,var(--accent-dim) 60%,var(--accent)) 22%,var(--accent) 50%,color-mix(in oklab,var(--accent-dim) 60%,var(--accent)) 78%,color-mix(in oklab,var(--accent) 55%,white) 89%,var(--accent) 94%,color-mix(in oklab,var(--accent-dim) 70%,black) 100%);
  box-shadow:0 14px 26px rgba(0,0,0,.55)}
.tb .front::before{content:"";position:absolute;left:0;right:0;bottom:0;height:9px;background:repeating-linear-gradient(90deg,color-mix(in oklab,var(--accent) 45%,white) 0 1px,var(--accent) 1px 3px,var(--accent-dim) 3px 4px);opacity:.9}
.tb .panel{position:absolute;left:9px;right:9px;top:14px;height:66px;border-radius:5px;background:var(--bg);
  box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--accent) 55%,transparent),0 0 0 2px color-mix(in oklab,var(--accent-dim) 80%,black);
  display:flex;flex-direction:column;align-items:center;justify-content:center}
.tb .lbl{font-family:var(--font-plex-mono),'IBM Plex Mono',monospace;font-weight:600;font-size:5.5px;letter-spacing:.26em;color:var(--fg-muted);margin:5px 0 0 .26em;text-align:center;line-height:1.5}

/* The crowned numeral, in the app icon's proportions (src/app/icon.svg): Cinzel 900 numeral in --fg,
   accent diamonds .26em / .37em / .26em, the crown about as wide as the numeral, .25em clear above it */
.tb .mk{display:flex;flex-direction:column;align-items:center}
.tb .cr{display:flex;align-items:center;justify-content:center;gap:.27em}
.tb .cr i{display:block;width:.26em;height:.26em;background:var(--accent);transform:rotate(45deg)}
.tb .cr i:nth-child(2){width:.37em;height:.37em}
.tb .nn{display:block;font-family:var(--font-cinzel),'Cinzel',serif;font-weight:900;font-style:normal;font-size:1em;line-height:.74;margin-top:.34em;color:var(--fg);letter-spacing:.01em}

/* The crimp: rides with the pack, tugs, then rips off up and away */
.tb .strip{position:absolute;left:0;top:0;width:78px;height:10px;border-radius:2px 2px 0 0;transform-origin:0% 100%;
  background:repeating-linear-gradient(90deg,color-mix(in oklab,var(--accent) 50%,white) 0 1px,var(--accent) 1px 3px,var(--accent-dim) 3px 4px);
  box-shadow:0 1px 0 color-mix(in oklab,var(--accent-dim) 70%,black);
  --d:.98s;animation:tbRip .8s cubic-bezier(.45,0,.35,1)}
.tb .pop{position:absolute;left:105px;top:-6px;width:90px;height:70px;border-radius:50%;background:radial-gradient(closest-side,color-mix(in oklab,var(--accent) 35%,white),transparent);opacity:0;--d:1.05s;animation:tbPop .5s ease-out}

/* Cards: pack-sized, they zoom up out of the mouth one by one, then land in the fan */
.tb .c{position:absolute;left:113px;top:47px;width:74px;height:104px;transform-origin:50% 50%;animation:tbCard 1.75s linear}
.tb .face{position:absolute;inset:0;border-radius:5px;background:#0c0a08;padding:3.5px;box-shadow:0 6px 14px rgba(0,0,0,.5)}
.tb .face b{display:flex;flex-direction:column;width:100%;height:100%;border-radius:3px;padding:4px;gap:3px;background:var(--tint,var(--elevated));position:relative;overflow:hidden}
.tb .c .nm{height:6px;border-radius:1.5px;background:color-mix(in oklab,var(--fg) 30%,transparent);width:78%}
.tb .c .art{height:40px;border-radius:2px;background:var(--art)}
.tb .c .ty{height:5px;border-radius:1.5px;background:color-mix(in oklab,var(--fg) 22%,transparent);width:66%}
.tb .c .tx{flex:1;border-radius:2px;background:color-mix(in oklab,var(--fg) 10%,var(--bg))}
.tb .c1{--d:1.12s;z-index:1;--to:translate(-78px,-22px) rotate(-19deg) scale(0.67);--up:translate(-78px,-190px) rotate(-19deg) scale(0.67);--tint:color-mix(in oklab,var(--fg-muted) 30%,var(--surface));--art:linear-gradient(160deg,color-mix(in oklab,var(--fg) 40%,var(--surface)),var(--surface))}
.tb .c2{--d:1.24s;z-index:2;--to:translate(78px,-22px) rotate(19deg) scale(0.67);--up:translate(78px,-190px) rotate(19deg) scale(0.67);--tint:color-mix(in oklab,var(--accent) 25%,var(--surface));--art:linear-gradient(200deg,color-mix(in oklab,var(--accent) 60%,var(--surface)),var(--surface))}
.tb .c3{--d:1.36s;z-index:3;--to:translate(-40px,-32px) rotate(-9deg) scale(0.69);--up:translate(-40px,-190px) rotate(-9deg) scale(0.69);--tint:color-mix(in oklab,var(--accent-dim) 55%,var(--surface));--art:linear-gradient(160deg,color-mix(in oklab,var(--accent) 45%,var(--bg)),var(--bg))}
.tb .c4{--d:1.48s;z-index:4;--to:translate(40px,-32px) rotate(9deg) scale(0.69);--up:translate(40px,-190px) rotate(9deg) scale(0.69);--tint:color-mix(in oklab,var(--fg-faint) 35%,var(--bg));--art:linear-gradient(200deg,color-mix(in oklab,var(--fg-muted) 50%,var(--bg)),var(--bg))}
.tb .c5{--d:1.60s;z-index:5;--to:translate(0px,-38px) rotate(0deg) scale(0.78);--up:translate(0px,-190px) rotate(0deg) scale(0.78)}
.tb .c5 .face{box-shadow:0 0 0 1.5px var(--accent),0 8px 18px rgba(0,0,0,.55)}
.tb .c5 b{background:var(--surface)}
.tb .c5 .art{height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;background:radial-gradient(circle at 50% 60%,color-mix(in oklab,var(--accent) 30%,var(--bg)),var(--bg))}
.tb .c5 .art .mk{font-size:21px}
.tb .c5 .hl{position:absolute;inset:0;opacity:0;mix-blend-mode:screen;background:linear-gradient(115deg,#ff6b6b,#ffd36b,#7dff8a,#6bd8ff,#b46bff,#ff6b6b);background-size:300% 300%;
  --d:3.4s;animation:tbHoloIn .6s ease-out, tbHolo 3.6s ease-in-out infinite}
.tb .c5 .sheen{position:absolute;inset:0;background:linear-gradient(105deg,transparent 36%,rgba(255,255,255,.6) 47%,rgba(255,255,255,.18) 53%,transparent 64%);background-size:300% 100%;background-position:120% 0;mix-blend-mode:screen;
  --d:3.35s;animation:tbSheen 4.8s ease-in-out infinite}
.tb .cglow{position:absolute;inset:0;border-radius:5px;opacity:0;box-shadow:0 0 24px 5px color-mix(in oklab,var(--accent) 55%,transparent);--d:3.3s;animation:tbFade .6s ease-out}
.tb .fl{position:absolute;inset:0;--d:3.9s;animation:tbFloat 5.6s ease-in-out infinite}

/* Confetti, flung out of the mouth as it tears */
.tb .burst{position:absolute;left:150px;top:30px;width:0;height:0}
.tb .k{position:absolute;left:-3px;top:-3px;width:6px;height:6px;background:var(--k);opacity:0;--d:1.06s;animation:tbBurst 2.5s cubic-bezier(.15,.7,.3,1)}
.tb .k.dm{transform:rotate(45deg)}
.tb .k.st{width:3px;height:9px;border-radius:1px}

/* Sparkles, once it's settled */
.tb .sp{position:absolute;width:9px;height:9px;background:color-mix(in oklab,var(--accent) 60%,white);opacity:0;
  clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%);animation:tbTw 2.4s ease-in-out infinite}

/* Timing: every animation starts at its --d, shifted by --t */
.tb .a.a{animation-fill-mode:both;animation-delay:calc(var(--d,0s) - var(--t))}
.tb.paused .a.a{animation-play-state:paused}

/* 0 zoom in · .5 hold on PLAYTEST BOOSTER · .95 slide down as it tears · 1.6 slide away */
@keyframes tbPack{
  0%{transform:scale(.16);opacity:0}
  8%{opacity:1}
  24%{transform:scale(1.06)}
  30%{transform:scale(1)}
  46%{transform:translateY(0)}
  54%{transform:translateY(16px)}
  78%{transform:translateY(16px);opacity:1}
  100%{transform:translateY(150px);opacity:1}}
@keyframes tbRip{
  0%{transform:none;opacity:1}
  55%{transform:translateY(-3px) rotate(-42deg);opacity:1}
  100%{transform:translate(-26px,-46px) rotate(-96deg);opacity:0}}
@keyframes tbCard{
  0%{transform:translateY(0) scale(1);opacity:0;animation-timing-function:cubic-bezier(.4,0,.6,1)}
  1%{opacity:1}
  17%{transform:translateY(-210px) scale(1.08);opacity:1}
  56%{transform:var(--up);animation-timing-function:cubic-bezier(.2,.9,.3,1.12)}
  100%{transform:var(--to)}}
@keyframes tbPop{0%{opacity:0;transform:scale(.3)}25%{opacity:.95}100%{opacity:0;transform:scale(1.7)}}
@keyframes tbRaysIn{0%{opacity:0;transform:scale(.6)}100%{opacity:.8;transform:scale(1)}}
@keyframes tbSpin{to{rotate:360deg}}
@keyframes tbGlow{0%{opacity:0;transform:scale(.4)}35%{opacity:1;transform:scale(1.35)}100%{opacity:.6;transform:scale(1)}}
@keyframes tbFade{0%{opacity:0}40%{opacity:1}100%{opacity:.85}}
@keyframes tbSheen{0%{background-position:120% 0}22%,100%{background-position:-20% 0}}
@keyframes tbHoloIn{0%{opacity:0}100%{opacity:.09}}
@keyframes tbHolo{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes tbFloat{0%,100%{translate:0 0}50%{translate:0 -2.5px}}
@keyframes tbBurst{0%{opacity:0;translate:0 0;scale:.3}6%{opacity:1}62%{opacity:1}100%{opacity:0;translate:var(--x) calc(var(--y) + 70px);scale:1;rotate:var(--r)}}
@keyframes tbTw{0%,100%{opacity:0;transform:scale(.4)}50%{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.tb{--t:${SETTLED}s}.tb .a.a{animation-play-state:paused}}
`;

const K = [ // confetti: x, y (end, before the fall), rotation, colour, shape
  [-126, -10, 260, "var(--accent)", "dm"], [-104, -40, -180, "var(--fg)", "st"], [-80, -58, 320, "var(--accent)", "dm"], [-52, -70, 140, "color-mix(in oklab,var(--accent) 50%,white)", "st"],
  [-24, -78, -220, "var(--accent-dim)", "dm"], [6, -82, 200, "var(--fg)", "dm"], [30, -74, -160, "var(--accent)", "st"], [56, -66, 300, "color-mix(in oklab,var(--accent) 50%,white)", "dm"],
  [82, -52, -240, "var(--accent)", "dm"], [108, -32, 180, "var(--fg)", "st"], [130, -6, -300, "var(--accent-dim)", "dm"], [-140, 14, 220, "var(--accent)", "st"],
  [-64, -30, -120, "var(--fg-muted)", "dm"], [70, -26, 140, "var(--fg-muted)", "st"], [-10, -48, 90, "var(--accent)", "st"], [100, -70, -90, "var(--accent)", "dm"],
  [-112, -66, 160, "color-mix(in oklab,var(--accent) 50%,white)", "dm"], [22, -40, -60, "var(--fg)", "st"], [142, 20, 60, "var(--accent)", "dm"], [-38, -84, -30, "var(--fg)", "st"],
  [46, -88, 110, "var(--accent-dim)", "st"], [-92, -20, 70, "color-mix(in oklab,var(--accent) 50%,white)", "dm"], [118, -48, -150, "var(--fg-muted)", "dm"], [-150, -36, 200, "var(--accent)", "st"],
];
const SP = [[34, 20, 4.0], [262, 14, 4.4], [62, 98, 4.9], [240, 92, 4.2], [208, 6, 5.2], [88, 8, 4.7]];

const card = (n) => `<span class="c c${n} a"><span class="face"><b><i class="nm"></i><i class="art"></i><i class="ty"></i><i class="tx"></i></b></span></span>`;
const crown = `<span class="cr"><i></i><i></i><i></i></span>`;
export function html({ t = null } = {}) {
  const style = t == null ? "" : ` style="--t:${t}s"`;
  const cls = t == null ? "tb" : "tb paused";
  return `<div aria-hidden="true" class="${cls}"${style}><div class="s">`
    + `<span class="rays a"></span><span class="glow a"></span>`
    + SP.map(([x, y, d]) => `<span class="sp a" style="left:${x}px;top:${y}px;--d:${d}s"></span>`).join("")
    + `<div class="pk a"><span class="back"></span><span class="inside"></span></div>`
    + card(1) + card(2) + card(3) + card(4)
    + `<span class="c c5 a"><span class="fl a"><span class="cglow a"></span><span class="face"><b><i class="nm"></i><i class="art"><i class="mk">${crown}<i class="nn">99</i></i></i><i class="ty"></i><i class="tx"></i><i class="hl a"></i><i class="sheen a"></i></b></span></span></span>`
    + `<div class="pk a" style="z-index:6"><span class="front"><span class="panel"><span class="mk" style="font-size:24px">${crown}<span class="nn">99</span></span><span class="lbl">PLAYTEST<br>BOOSTER</span></span></span><span class="strip a"></span></div>`
    + `<span class="pop a" style="z-index:7"></span>`
    + `<div class="burst" style="z-index:7">` + K.map(([x, y, r, c, s]) => `<span class="k ${s} a" style="--x:${x}px;--y:${y}px;--r:${r}deg;--k:${c}"></span>`).join("") + `</div>`
    + `</div></div>`;
}
