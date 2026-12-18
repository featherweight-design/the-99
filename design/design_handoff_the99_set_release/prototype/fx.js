// Release reveal options on the shipped hero and Home card, themed per 2027 release.
// Hash / message: "{opt}-{set}[-still]", opt a b c d e, set nau mdd kmt zhl. "still" = reduced motion.
{
  const THEMES = {
    nau: { name: "Nauctis: The Sunken Realm", line: "271 new cards, and some in the colours of 4 of your decks.", date: "Released Feb 5, 2027",
      cards: ["salinae-the-ocean-mother", "abyssal-lotus", "tecton-malignant-ruin"], art: "abyssal-lotus",
      ring: ["rgba(70,170,205,.18)", "rgba(130,228,240,.95)", "#f4ffff", "rgba(70,170,215,.85)"], glow: "rgba(120,225,240,.6)",
      light: [150, 225, 255], k: 9, speed: 0.00035, parts: "bubble", deep: ["rgba(6,30,52,.96)", "rgba(8,40,66,.82)", "rgba(10,48,76,.6)"] },
    mdd: { name: "Marvel: Darkhold Destiny", line: "New cards, and some in the colours of 3 of your decks.", date: "Released Apr 9, 2027",
      cards: ["hela", "the-darkhold", "magik"], art: "the-darkhold",
      ring: ["rgba(150,20,40,.22)", "rgba(230,40,70,.95)", "#ffd0d6", "rgba(160,10,40,.85)"], glow: "rgba(240,40,70,.6)",
      light: [255, 60, 90], k: 4, speed: 0.00022, parts: "ember", deep: ["rgba(20,2,8,.97)", "rgba(40,4,14,.85)", "rgba(60,6,20,.6)"] },
    kmt: { name: "Kamigawa: Titanbreach", line: "New cards, and some in the colours of 5 of your decks.", date: "Released Jun 4, 2027",
      cards: ["kodama", "wandering-emperor", "lurrus"], art: "wandering-emperor",
      ring: ["rgba(255,40,200,.2)", "rgba(255,60,220,.95)", "#e6fbff", "rgba(40,230,255,.9)"], glow: "rgba(255,60,220,.6)",
      light: [80, 230, 255], k: 0, speed: 0, parts: "spark", deep: ["rgba(10,6,24,.97)", "rgba(20,8,40,.85)", "rgba(30,10,60,.6)"] },
    zhl: { name: "Zhalfir", line: "New cards, and some in the colours of 4 of your decks.", date: "Released Oct 1, 2027",
      cards: ["teferi-mage", "phasing", "sidar"], art: "phasing",
      ring: ["rgba(220,170,60,.2)", "rgba(250,200,90,.95)", "#fff8e0", "rgba(60,190,170,.85)"], glow: "rgba(250,200,90,.6)",
      light: [255, 215, 130], k: 3, speed: 0.00018, parts: "mote", deep: ["rgba(30,22,6,.95)", "rgba(40,30,8,.8)", "rgba(50,38,10,.55)"] },
  };
  const boxes = () => [...document.querySelectorAll("[data-release-hero], [data-lead-story='release']")];
  const fanOf = (box) => [...box.children].find((d) => d.hasAttribute("aria-hidden") && d.querySelector("img") && !/\babsolute\b/.test(d.className));
  const textOf = (box) => [...box.children].find((d) => !d.hasAttribute("aria-hidden") && d.tagName === "DIV");
  const cardsOf = (box) => [...(fanOf(box)?.children ?? [])];
  let raf = 0, timers = [], T = THEMES.nau, setId = "nau";
  const el = (box, cls, css = "", html = "") => {
    const e = document.createElement("div");
    e.className = "fx-l " + cls;
    e.style.cssText = css;
    e.innerHTML = html;
    box.appendChild(e);
    return e;
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const later = (ms, f) => timers.push(setTimeout(f, ms));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  // Put the set's name, line, date and cards into the shipped hero and Home card.
  function dress() {
    const hero = document.querySelector("[data-release-hero]");
    if (hero) {
      hero.querySelector("#release-title").textContent = T.name;
      const ps = hero.querySelectorAll("#release-title ~ p");
      if (ps[0]) ps[0].textContent = T.line;
      if (ps[1]) ps[1].textContent = T.date;
      hero.querySelectorAll("[data-hero-card]").forEach((s) => { const im = s.querySelector("img"); if (im) im.src = `art/c-${T.cards[+s.dataset.heroCard]}.jpg`; });
    }
    const lead = document.querySelector("[data-lead-story='release']");
    if (lead) {
      const t = lead.querySelector("#home-lead-title");
      if (t) t.textContent = `${T.name} is out`;
      [...(fanOf(lead)?.querySelectorAll("img") ?? [])].forEach((im, i) => (im.src = `art/c-${T.cards[i]}.jpg`));
    }
    for (const b of boxes()) b.querySelectorAll("[style*='background-image']").forEach((e) => (e.style.backgroundImage = `url("art/a-${T.art}.jpg")`));
  }

  function reset() {
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    timers = [];
    for (const box of boxes()) {
      box.querySelectorAll(".fx-l").forEach((e) => e.remove());
      box.classList.remove("fx-box");
      for (const e of [box, ...box.querySelectorAll("*")]) {
        e.getAnimations?.().forEach((a) => a.cancel());
        e.classList.remove("fx-float");
        if (e.dataset.fxf) { e.style.filter = ""; delete e.dataset.fxf; }
      }
    }
    document.getElementById("fx-svg")?.remove();
  }

  function wave(color, foam, amp, len) {
    let d = "M0 30 L0 15";
    for (let x = 0; x <= 2000; x += 10) d += ` L${x} ${15 + Math.sin((x / len) * Math.PI * 2) * amp}`;
    d += " L2000 30 Z";
    let f = "";
    for (let x = 0; x <= 2000; x += 10) f += `${x ? "L" : "M"}${x} ${15 + Math.sin((x / len) * Math.PI * 2) * amp}`;
    return `<svg viewBox="0 0 2000 30" preserveAspectRatio="none"><path d="${d}" fill="${color}"/><path d="${f}" fill="none" stroke="${foam}" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>`;
  }
  // The card's foot: a swell (Nauctis), a red smoke glow, a neon glow, a sunlit edge.
  function foot(box, still) {
    if (setId === "nau") {
      const s = el(box, "fx-swell", "", wave("rgba(70,180,210,.22)", "rgba(220,250,255,.55)", 5, 500) + wave("rgba(40,120,170,.28)", "rgba(200,240,255,.25)", 4, 1000).replace("<svg", '<svg class="b"'));
      if (still) s.querySelectorAll("svg").forEach((v) => (v.style.animation = "none"));
      return;
    }
    const g = setId === "mdd" ? "linear-gradient(to top, rgba(150,10,35,.45), transparent)" : setId === "kmt" ? "linear-gradient(to top, rgba(255,50,210,.35), transparent)" : "linear-gradient(to top, rgba(240,190,80,.3), transparent)";
    const f = el(box, "fx-glowfoot", `background:${g}`);
    if (!still) f.animate([{ opacity: 0.55 }, { opacity: 1 }, { opacity: 0.55 }], { duration: setId === "kmt" ? 1800 : 4200, iterations: Infinity, easing: "ease-in-out" });
  }
  function particles(box, n, still, edges) {
    if (still) return;
    const h = box.clientHeight;
    for (let i = 0; i < n; i++) {
      const left = edges ? (i % 2 ? rnd(2, 9) : rnd(91, 98)) : rnd(3, 97);
      const cls = T.parts === "bubble" ? "fx-bub" : "fx-mote " + T.parts;
      el(box, cls, `left:${left}%;--s:${rnd(3, 8).toFixed(1)}px;--d:${rnd(5, 10).toFixed(1)}s;--w:${rnd(-8, 4).toFixed(1)}s;--sx:${rnd(-10, 10).toFixed(0)}px;--h:${h + 20}px`);
    }
  }

  // A · the frame
  function ring(box, still) {
    const css = `--r0:${T.ring[0]};--r1:${T.ring[1]};--r2:${T.ring[2]};--r3:${T.ring[3]};--rg:${T.glow}`;
    // The light is a static conic layer that rotates under a ring mask: a compositor transform, never a repaint.
    const D = Math.ceil(Math.hypot(box.clientWidth, box.clientHeight)) + 4;
    const a = el(box, "fx-ring", css + `;--D:${D}px`);
    const b = el(box, "fx-ring b", css + `;--D:${D}px`);
    if (setId === "kmt" && !still) a.animate([{ opacity: 1 }, { opacity: 1, offset: 0.9 }, { opacity: 0.35, offset: 0.92 }, { opacity: 1, offset: 0.94 }, { opacity: 0.5, offset: 0.96 }, { opacity: 1 }], { duration: 3100, iterations: Infinity });
    if (still) { a.classList.add("still"); b.style.display = "none"; }
  }
  function frame(box, still) {
    ring(box, still);
    foot(box, still);
    particles(box, box.clientHeight > 300 ? 10 : 6, still, true);
  }

  // B · ambient light
  // Nauctis caustics: one tileable caustic texture drawn once, then two copies drift across each other on the
  // compositor. No per-frame drawing.
  let causticURL = null;
  function causticTile() {
    if (causticURL) return causticURL;
    const N = 220, cv = document.createElement("canvas");
    cv.width = cv.height = N;
    const g = cv.getContext("2d"), img = g.createImageData(N, N), px = img.data, TAU = Math.PI * 2, L = THEMES.nau.light;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const px0 = (x / N) * TAU - 250, py0 = (y / N) * TAU - 250;
      let ix = px0, iy = py0, c = 1;
      for (let n = 0; n < 5; n++) {
        const t = 24.4 * (1 - 3.5 / (n + 1));
        const nx = px0 + Math.cos(t - ix) + Math.sin(t + iy), ny = py0 + Math.sin(t - iy) + Math.cos(t + ix);
        ix = nx; iy = ny;
        c += 1 / Math.hypot(px0 / (Math.sin(ix + t) / 0.005), py0 / (Math.cos(iy + t) / 0.005));
      }
      c /= 5;
      c = 1.17 - Math.pow(c, 1.4);
      const k = Math.min(1, Math.pow(Math.abs(c), 10) * 1.3), o = (y * N + x) * 4;
      px[o] = L[0] + (255 - L[0]) * k * 0.6; px[o + 1] = L[1] + (255 - L[1]) * k * 0.4; px[o + 2] = L[2]; px[o + 3] = 255 * k;
    }
    g.putImageData(img, 0, 0);
    return (causticURL = cv.toDataURL());
  }
  function lightField(box, still) {
    const url = causticTile(), T1 = 340, T2 = 460;
    const mk = (tile, dur, dir, op) => {
      const l = el(box, "fx-caus", `--t:${tile}px;opacity:${op};animation-duration:${dur}s;animation-direction:${dir};background-image:url(${url});background-size:${tile}px ${tile}px`);
      if (still) l.style.animation = "none";
    };
    mk(T1, 26, "normal", 0.26);
    mk(T2, 38, "reverse", 0.18);
  }
  function rain(box, still) {
    // Kamigawa: neon rain and a scan line; the city glow pulses.
    el(box, "fx-scan");
    const glow = el(box, "fx-neon");
    if (still) return;
    glow.animate([{ opacity: 0.5 }, { opacity: 1 }, { opacity: 0.65 }, { opacity: 1 }, { opacity: 0.5 }], { duration: 5200, iterations: Infinity });
    for (let i = 0; i < 26; i++) {
      const c = i % 3 ? "rgba(90,235,255,.55)" : "rgba(255,80,220,.55)";
      el(box, "fx-drop-line", `left:${rnd(0, 100)}%;height:${rnd(18, 46)}px;background:linear-gradient(${c},transparent);--d:${rnd(0.7, 1.4).toFixed(2)}s;--w:${rnd(-1.4, 0).toFixed(2)}s;--h:${box.clientHeight + 60}px`);
    }
  }
  function runes(box, still) {
    // Darkhold: glyphs drift up through red mist.
    const G = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ";
    for (let i = 0; i < 9; i++) {
      const r = el(box, "fx-rune", `left:${rnd(5, 92)}%;font-size:${rnd(12, 22).toFixed(0)}px;--d:${rnd(9, 15).toFixed(1)}s;--w:${rnd(-14, 0).toFixed(1)}s;--sx:${rnd(-20, 20).toFixed(0)}px;--h:${box.clientHeight + 30}px`, G[Math.floor(rnd(0, G.length))]);
      if (still) { r.style.animation = "none"; r.style.opacity = ".5"; r.style.bottom = rnd(10, 70) + "%"; }
    }
  }
  function smoke(box, still) {
    // Darkhold: slow red smoke curls over the card.
    for (let i = 0; i < 6; i++) {
      const w = rnd(0.35, 0.6) * box.clientWidth;
      const sm = el(box, "fx-smoke", `left:${rnd(-10, 80)}%;top:${rnd(-30, 50)}%;width:${w}px;height:${w * 0.6}px;--dx:${rnd(-80, 80).toFixed(0)}px;--dy:${rnd(-30, 30).toFixed(0)}px;--d:${rnd(12, 20).toFixed(1)}s;--w:${rnd(-20, 0).toFixed(1)}s;background:radial-gradient(closest-side, ${i % 2 ? "rgba(210,25,55,.32)" : "rgba(90,0,30,.45)"}, transparent)`);
      if (still) sm.style.animation = "none";
    }
  }
  function clock(box, still) {
    // Zhalfir: a slow sun-dial behind the fan, and rings of time widening from it.
    const fan = fanOf(box);
    if (!fan) return;
    const bb = box.getBoundingClientRect(), fb = fan.getBoundingClientRect();
    const cx = fb.left - bb.left + fb.width / 2, cy = fb.top - bb.top + fb.height / 2, r = Math.max(fb.width, fb.height) * 0.75;
    let ticks = "";
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, l = i % 5 ? 4 : 10; ticks += `<line x1="${100 + Math.cos(a) * 96}" y1="${100 + Math.sin(a) * 96}" x2="${100 + Math.cos(a) * (96 - l)}" y2="${100 + Math.sin(a) * (96 - l)}"/>`; }
    const dial = el(box, "fx-dial", `left:${cx - r}px;top:${cy - r}px;width:${2 * r}px;height:${2 * r}px`, `<svg viewBox="0 0 200 200" width="100%" height="100%"><g stroke="rgba(255,215,130,.55)" stroke-width="1" fill="none"><circle cx="100" cy="100" r="97"/><circle cx="100" cy="100" r="70" stroke-dasharray="2 6"/>${ticks}</g></svg>`);
    if (still) { dial.style.animation = "none"; return; }
    [0, -2.4, -4.8].forEach((w) => el(box, "fx-tring", `left:${cx - 60}px;top:${cy - 60}px;width:120px;height:120px;--w:${w}s`));
  }
  function ambient(box, still) {
    if (setId === "kmt") rain(box, still);
    else if (setId === "mdd") smoke(box, still);
    else if (setId === "zhl") clock(box, still);
    else lightField(box, still);
    if (setId === "mdd") runes(box, still);
    if (still) return;
    if (setId === "nau" || setId === "zhl") [12, 38, 64].forEach((l, i) => el(box, "fx-ray", `left:${l}%;--d:${7 + i * 1.7}s;--w:${-i * 2}s;background:linear-gradient(to bottom, ${rgba(T.light, 0.16)}, ${rgba(T.light, 0.05)} 55%, transparent)`));
    if (setId !== "kmt") for (let i = 0; i < 10; i++) el(box, "fx-mote " + T.parts, `left:${rnd(4, 96)}%;--d:${rnd(11, 18).toFixed(1)}s;--w:${rnd(-15, 0).toFixed(1)}s;--sx:${rnd(-14, 14).toFixed(0)}px;--h:${box.clientHeight + 20}px`);
    // Positive delays: each card starts its float from rest, so nothing jumps when the layer starts.
    cardsOf(box).forEach((c, i) => { c.classList.add("fx-float"); c.style.setProperty("--w", `${0.5 + i * 0.4}s`); });
  }
  // E · B with A's border
  function both(box, still) { ambient(box, still); ring(box, still); }

  // C · the entrance, once
  function ensureSvg() {
    if (document.getElementById("fx-svg")) return;
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.id = "fx-svg"; s.setAttribute("width", "0"); s.setAttribute("height", "0"); s.style.position = "absolute";
    s.innerHTML = `<filter id="fx-ripple" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.05" numOctaves="2" seed="7" result="n"><animate attributeName="baseFrequency" dur="2.4s" values="0.012 0.05;0.016 0.06;0.012 0.05" repeatCount="indefinite"/></feTurbulence><feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter>`;
    document.body.appendChild(s);
  }
  const geo = (box) => {
    const fan = fanOf(box), bb = box.getBoundingClientRect(), fb = fan.getBoundingClientRect();
    return { fan, fb, fx: fb.left - bb.left + fb.width / 2, fy: fb.top - bb.top + fb.height * 0.86, cy: fb.top - bb.top + fb.height / 2 };
  };
  function textIn(box, at) {
    const text = textOf(box);
    if (text) text.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: at, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" });
  }
  function ringPulse(box, x, y, w, h, color, delay, scale = 2.6) {
    later(delay, () => {
      const r = el(box, "fx-ring2", `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px;border-color:${color}`);
      r.animate([{ transform: "scale(.2)", opacity: 0.9 }, { transform: `scale(${scale})`, opacity: 0 }], { duration: 1000, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" });
    });
  }
  function burst(box, x, y, spread, n, cls, up = true) {
    for (let i = 0; i < n; i++) {
      const s = rnd(3, 8);
      const b = el(box, cls, `left:${x + rnd(-spread, spread)}px;top:${y}px;bottom:auto;width:${s}px;height:${s}px;--s:${s}px;animation:none;opacity:1`);
      b.animate([{ transform: "translate(0,0)", opacity: 0 }, { opacity: 0.95, offset: 0.2 }, { transform: `translate(${rnd(-40, 40)}px,${up ? -rnd(90, 200) : rnd(-80, 80)}px)`, opacity: 0 }],
        { duration: rnd(900, 1500), delay: rnd(150, 800), easing: "cubic-bezier(.3,.6,.4,1)", fill: "both" });
    }
  }
  function entrance(box, still) {
    if (still || !fanOf(box)) return;
    const { fan, fb, fx, fy, cy } = geo(box), cards = cardsOf(box), order = [1, 0, 2];
    const deep = el(box, "fx-deep", `background:linear-gradient(to top, ${T.deep[0]}, ${T.deep[1]} 55%, ${T.deep[2]})`);
    deep.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 1700, easing: "ease-in-out", fill: "both" });
    if (setId === "nau") {
      ensureSvg();
      const line = el(box, "fx-line", `left:${fx - fb.width * 0.8}px;width:${fb.width * 1.6}px;top:${fy}px`);
      line.animate([{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], { duration: 1500, fill: "both" });
      const disp = document.querySelector("#fx-ripple feDisplacementMap");
      fan.style.filter = "url(#fx-ripple)"; fan.dataset.fxf = "1";
      const t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 1500); disp.setAttribute("scale", (34 * Math.pow(1 - k, 2)).toFixed(2)); if (k < 1) raf = requestAnimationFrame(step); else fan.style.filter = ""; };
      raf = requestAnimationFrame(step);
      cards.forEach((c, i) => c.animate([{ transform: "translateY(170px) scale(.94)", opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: "translateY(-6px) scale(1)", offset: 0.82 }, { transform: "none", opacity: 1 }],
        { duration: 1250, delay: 150 + order.indexOf(i) * 130, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" }));
      ringPulse(box, fx, fy, 120, 24, "rgba(220,250,255,.75)", 780);
      ringPulse(box, fx, fy, 120, 24, "rgba(220,250,255,.5)", 980, 1.8);
      burst(box, fx, fy + 30, fb.width * 0.55, 16, "fx-bub");
    } else if (setId === "mdd") {
      // A sigil opens under the fan; the cards rise out of it in red light.
      const size = fb.width * 1.3;
      const sig = el(box, "fx-sigil", `left:${fx - size / 2}px;top:${fy - size * 0.2}px;width:${size}px;height:${size * 0.4}px`, `<svg viewBox="0 0 200 200" width="100%" height="100%" preserveAspectRatio="none"><g fill="none" stroke="#ff3355" stroke-width="2.5" vector-effect="non-scaling-stroke"><animateTransform attributeName="transform" type="rotate" from="0 100 100" to="120 100 100" dur="1.9s" fill="freeze"/><circle cx="100" cy="100" r="92"/><circle cx="100" cy="100" r="74" stroke-dasharray="6 5"/><path d="M100 20 L169 140 L31 140 Z M100 180 L31 60 L169 60 Z"/></g></svg>`);
      sig.animate([{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "scale(1)", offset: 0.35 }, { opacity: 1, offset: 0.7 }, { opacity: 0, transform: "scale(1.2)" }], { duration: 1900, easing: "ease-out", fill: "both" });
      cards.forEach((c, i) => c.animate([{ transform: "translateY(120px) scale(.9)", opacity: 0, filter: "brightness(2) sepia(1) hue-rotate(-50deg) saturate(4)" }, { opacity: 1, offset: 0.3 }, { transform: "none", opacity: 1, filter: "none" }],
        { duration: 1300, delay: 350 + order.indexOf(i) * 140, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" }));
      burst(box, fx, fy, fb.width * 0.5, 18, "fx-mote ember");
    } else if (setId === "kmt") {
      // An Omenpath tears open; the cards burst through and the card shakes.
      const rift = el(box, "fx-rift", `left:${fx - 30}px;top:${cy - fb.height * 0.55}px;width:60px;height:${fb.height * 1.1}px`);
      rift.animate([{ transform: "scaleX(0) scaleY(.2)", opacity: 0 }, { transform: "scaleX(.15) scaleY(1)", opacity: 1, offset: 0.25 }, { transform: "scaleX(2.6) scaleY(1.05)", opacity: 1, offset: 0.5 }, { transform: "scaleX(3.2)", opacity: 0 }], { duration: 1200, easing: "ease-out", fill: "both" });
      cards.forEach((c, i) => c.animate([{ transform: "scale(.2)", opacity: 0 }, { transform: "scale(1.08)", opacity: 1, offset: 0.6 }, { transform: "none", opacity: 1 }],
        { duration: 650, delay: 450 + order.indexOf(i) * 90, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" }));
      later(560, () => box.animate([{ transform: "translate(0,0)" }, { transform: "translate(-6px,3px)" }, { transform: "translate(5px,-4px)" }, { transform: "translate(-3px,2px)" }, { transform: "none" }], { duration: 320 }));
      burst(box, fx, cy, 20, 22, "fx-mote spark", false);
    } else {
      // Zhalfir phases back in: the cards shimmer out of nothing inside widening rings of light.
      cards.forEach((c, i) => c.animate([{ opacity: 0, filter: "blur(6px) brightness(1.8)" }, { opacity: 0.4, filter: "blur(3px) brightness(1.5)", offset: 0.3 }, { opacity: 0.15, offset: 0.45 }, { opacity: 0.8, offset: 0.7 }, { opacity: 1, filter: "none" }],
        { duration: 1500, delay: 200 + order.indexOf(i) * 160, easing: "ease-out", fill: "both" }));
      [0, 250, 500].forEach((d, i) => ringPulse(box, fx, cy, 110, 110, "rgba(255,215,130,.7)", 300 + d, 2.2 + i * 0.3));
      burst(box, fx, cy, fb.width * 0.5, 16, "fx-mote mote");
    }
    textIn(box, 1050);
  }

  // D · the big one, once
  function sweep(box, kind) {
    const W = box.clientWidth, H = box.clientHeight, dur = 1500;
    const cover = el(box, "fx-cover", `background:linear-gradient(160deg, ${T.deep[1]}, ${T.deep[0]})`);
    const crest = kind === "wave"
      ? `<svg viewBox="0 0 240 100" preserveAspectRatio="none" width="100%" height="100%"><defs><linearGradient id="fxw" x1="0" x2="1"><stop offset="0" stop-color="rgba(30,110,150,0)"/><stop offset=".55" stop-color="rgba(40,140,180,.75)"/><stop offset=".9" stop-color="rgba(150,225,240,.95)"/><stop offset="1" stop-color="#f4ffff"/></linearGradient></defs><path d="M0 0 L180 0 C215 10 232 22 222 36 C210 50 238 62 230 78 C224 90 236 96 232 100 L0 100 Z" fill="url(#fxw)"/><path d="M180 0 C215 10 232 22 222 36 C210 50 238 62 230 78 C224 90 236 96 232 100" fill="none" stroke="#fff" stroke-width="2.5" stroke-opacity=".85" vector-effect="non-scaling-stroke"/></svg>`
      : `<div style="width:100%;height:100%;background:linear-gradient(90deg, transparent, rgba(255,210,120,.25) 45%, rgba(255,235,180,.9) 82%, #fffbe8 90%, transparent)"></div>`;
    const wv = el(box, "fx-wave", "", crest);
    const from = -260, to = W + 40;
    wv.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: dur, easing: "cubic-bezier(.45,0,.35,1)", fill: "both" });
    cover.animate([{ clipPath: "inset(0 0 0 0px)" }, { clipPath: `inset(0 0 0 ${to + 215}px)` }], { duration: dur, easing: "cubic-bezier(.45,0,.35,1)", fill: "both" });
    later(dur + 60, () => { cover.remove(); wv.remove(); });
    for (let i = 0; i < 34; i++) {
      const p = rnd(0.08, 0.95), x = from + 225 + (to - from) * p, y = rnd(0.05, 0.95) * H, s = rnd(2, 5);
      const d = el(box, "fx-drop", `left:${x}px;top:${y}px;width:${s}px;height:${s}px;opacity:0;${kind === "wave" ? "" : "background:#ffe7a8;box-shadow:0 0 6px #ffcc66"}`);
      d.animate([{ transform: "translate(0,0)", opacity: 0.95 }, { transform: `translate(${rnd(10, 46)}px,${-rnd(14, 40)}px)`, opacity: 0.9, offset: 0.45 }, { transform: `translate(${rnd(40, 70)}px,${rnd(10, 30)}px)`, opacity: 0 }],
        { duration: rnd(450, 750), delay: dur * p, easing: "ease-out", fill: "both" });
    }
    const fan = fanOf(box);
    if (fan) {
      const fb = fan.getBoundingClientRect(), bb = box.getBoundingClientRect();
      const p = Math.max(0.05, (fb.left - bb.left + fb.width / 2 - from - 225) / (to - from));
      // No bounce: a sheen of water or sunlight crosses each card as the sweep passes it.
      const tint = kind === "wave" ? "rgba(200,248,255,.7)" : "rgba(255,236,175,.75)";
      const cs = cardsOf(box);
      cs.forEach((c) => {
        const cb = c.getBoundingClientRect();
        const pc = Math.max(0.02, (cb.left - bb.left + cb.width / 2 - from - 225) / (to - from));
        const sh = document.createElement("div");
        sh.className = "fx-l fx-sheen";
        sh.style.background = `linear-gradient(105deg, transparent 38%, ${tint} 50%, transparent 62%) no-repeat`;
        sh.style.backgroundSize = "300% 100%";
        c.appendChild(sh);
        sh.animate([{ backgroundPosition: "100% 0", opacity: 1 }, { backgroundPosition: "0% 0", opacity: 1, offset: 0.85 }, { backgroundPosition: "0% 0", opacity: 0 }], { duration: 760, delay: dur * pc - 120, easing: "cubic-bezier(.45,0,.55,1)", fill: "both" });
      });
    }
  }
  function big(box, still) {
    // The takeover's Nauctis wash stands alone (Hugh 12-18): no swell at the foot.
    if (!(setId === "nau" && box.classList.contains("fx-take"))) foot(box, still);
    if (still || !fanOf(box)) return;
    if (setId === "nau") return sweep(box, "wave");
    if (setId === "zhl") return sweep(box, "sun");
    const { fb, fx, cy } = geo(box), W = box.clientWidth, H = box.clientHeight;
    if (setId === "mdd") {
      // The card starts drowned in ink; the book drinks it back, red at the edge, then embers fly out.
      const R = Math.hypot(Math.max(fx, W - fx), Math.max(cy, H - cy)) + 40;
      const cover = el(box, "fx-cover", "background:#060103");
      cover.animate([{ clipPath: `circle(${R}px at ${fx}px ${cy}px)` }, { clipPath: `circle(${R}px at ${fx}px ${cy}px)`, offset: 0.2 }, { clipPath: `circle(0px at ${fx}px ${cy}px)` }], { duration: 1600, easing: "cubic-bezier(.6,0,.3,1)", fill: "both" });
      const edge = el(box, "fx-inkedge", `left:${fx}px;top:${cy}px`);
      edge.animate([{ width: `${2 * R}px`, height: `${2 * R}px`, opacity: 0 }, { width: `${2 * R}px`, height: `${2 * R}px`, opacity: 1, offset: 0.2 }, { width: "0px", height: "0px", opacity: 1, offset: 0.97 }, { width: "0px", height: "0px", opacity: 0 }], { duration: 1600, easing: "cubic-bezier(.6,0,.3,1)", fill: "both" });
      later(1700, () => { cover.remove(); edge.remove(); });
      burst(box, fx, cy, fb.width * 0.3, 26, "fx-mote ember", false);
      return;
    }
    // Kamigawa: a titan's footfall. Dark, the card drops, a shockwave, debris, then the neon flickers on.
    const cover = el(box, "fx-cover", "background:#05030c");
    cover.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0.6, offset: 0.4 }, { opacity: 1, offset: 0.45 }, { opacity: 0.2, offset: 0.55 }, { opacity: 0.8, offset: 0.6 }, { opacity: 0 }], { duration: 1500, fill: "both" });
    later(1550, () => cover.remove());
    later(380, () => {
      box.animate([{ transform: "translateY(0)" }, { transform: "translateY(10px)" }, { transform: "translate(-6px,-4px)" }, { transform: "translate(5px,3px)" }, { transform: "translate(-3px,-2px)" }, { transform: "none" }], { duration: 520, easing: "ease-out" });
      const sw = el(box, "fx-ring2", `left:${fx - 80}px;top:${H - 40}px;width:160px;height:40px;border-color:rgba(255,80,220,.9);z-index:5`);
      sw.animate([{ transform: "scale(.2)", opacity: 1 }, { transform: "scale(9,3)", opacity: 0 }], { duration: 900, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" });
      for (let i = 0; i < 24; i++) {
        const d = el(box, "fx-drop", `left:${rnd(0, W)}px;top:${H - 10}px;width:${rnd(3, 7)}px;height:${rnd(3, 7)}px;border-radius:1px;background:${i % 2 ? "#5ae8ff" : "#ff5adc"};z-index:5`);
        d.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: `translate(${rnd(-40, 40)}px,${-rnd(60, H * 0.7)}px) rotate(${rnd(90, 360)}deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(${rnd(-60, 60)}px,0) rotate(${rnd(360, 720)}deg)`, opacity: 0 }], { duration: rnd(800, 1200), easing: "cubic-bezier(.2,.6,.6,1)", fill: "both" });
      }
    });
  }

  // T · release-day takeover: once per release, on the first app open on release day. D plays, then it settles into E's resting
  // state and waits. "See the release" opens the release page; ✕ (or Esc) lands where the reader was going.
  function takeover(still) {
    const o = document.createElement("div");
    o.className = "fx-take";
    o.setAttribute("role", "dialog");
    o.setAttribute("aria-modal", "true");
    o.setAttribute("aria-labelledby", "fx-take-title");
    o.innerHTML = `<div aria-hidden="true" class="fx-take-art" style="background-image:url('art/a-${T.art}.jpg')"></div>
      <div aria-hidden="true" class="fx-take-fan">${[0, 2, 1].map((i) => `<span data-i="${i}"><img src="art/c-${T.cards[i]}.jpg" alt=""></span>`).join("")}</div>
      <div class="fx-take-text"><p>Release · Out today</p><h2 id="fx-take-title">${T.name}</h2><p class="ln">${T.line}</p><a class="fx-cta" href="#">See the release ›</a></div>
      <button type="button" class="fx-skip" data-lead-x aria-label="Close">✕</button>`;
    document.body.appendChild(o);
    o.classList.add("fx-box");
    const leave = (then) => { if (!o.isConnected) return; removeEventListener("keydown", esc); o.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: "cubic-bezier(.45,0,.55,1)", fill: "both" }).onfinish = () => { o.remove(); then?.(); }; };
    const esc = (e) => { if (e.key === "Escape") leave(); };
    addEventListener("keydown", esc);
    o.querySelector(".fx-skip").addEventListener("click", () => leave());
    o.querySelector(".fx-cta").addEventListener("click", (e) => { e.preventDefault(); leave(() => { location.href = (innerWidth < 700 ? "page-390.html" : "page-1300.html") + "#e-" + setId; }); });
    const cta = o.querySelector(".fx-cta"), ln = o.querySelector(".ln");
    const settle = () => {
      const before = new Set(o.children);
      // D's foot hands over to E's light instead of vanishing.
      if (!still) o.querySelectorAll(".fx-swell, .fx-glowfoot").forEach((e) => {
        const op = getComputedStyle(e).opacity;
        e.getAnimations().forEach((x) => x.cancel());
        e.animate([{ opacity: op }, { opacity: 0 }], { duration: 900, easing: "cubic-bezier(.45,0,.55,1)", fill: "both" }).onfinish = () => e.remove();
      });
      both(o, still);
      // All of E's layers go into one container that fades once (a single compositor opacity, not fifty filters).
      const wrap = document.createElement("div");
      wrap.className = "fx-l fx-e";
      [...o.children].filter((e) => !before.has(e) && e.classList.contains("fx-l")).forEach((e) => wrap.appendChild(e));
      o.insertBefore(wrap, o.querySelector(".fx-take-text"));
      if (!still) wrap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1100, easing: "cubic-bezier(.45,0,.55,1)", fill: "both" });
      [ln, cta].forEach((e, i) => e.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: still ? 0 : 420, delay: still ? 0 : 250 + i * 80, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" }));
    };
    [ln, cta].forEach((e) => (e.style.opacity = "0"));
    if (still) { later(40, settle); return; }
    later(40, () => big(o, false));
    // E starts under the end of D (the cover is still lifting above it), so the two cross-fade.
    later(setId === "mdd" ? 1450 : 1250, settle);
  }

  const RUN = { a: frame, b: ambient, c: entrance, d: big, e: both };
  let cur = location.hash.slice(1) || "a-nau";
  function run() {
    reset();
    const [opt, set, mode] = cur.split("-");
    setId = THEMES[set] ? set : "nau";
    T = THEMES[setId];
    dress();
    document.querySelectorAll(".fx-take").forEach((e) => e.remove());
    if (opt === "t") { later(60, () => takeover(mode === "still")); return; }
    const f = RUN[opt];
    if (!f) return;
    // Let the swapped images lay out before measuring.
    later(60, () => { for (const box of boxes()) { box.classList.add("fx-box"); f(box, mode === "still"); } });
  }
  addEventListener("hashchange", () => { cur = location.hash.slice(1) || "a-nau"; run(); });
  addEventListener("message", (e) => {
    if (typeof e.data !== "string") return;
    if (e.data.startsWith("fx:")) cur = e.data.slice(3);
    if (e.data.startsWith("fx")) run();
  });
  if (document.readyState === "complete") run(); else addEventListener("load", run);
}
