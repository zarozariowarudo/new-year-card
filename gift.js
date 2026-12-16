(() => {
  "use strict";

  // States: TREE_LIGHTS → GIFT_UNDER_TREE → GIFT_CENTER_TAPS → GIFT_OPEN_AND_DISSOLVE → ENVELOPE_READY → LETTER_OPEN (→ LETTER_CLOSED)
  const R = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stage = document.getElementById("tree-stage");
  const hint = document.getElementById("gesture-hint");
  const reopen = document.getElementById("reopen");
  const relight = document.getElementById("relight");
  const rnd = (a, b) => a + Math.random() * (b - a);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let state = "TREE_LIGHTS", taps = 0, wig = null;

  // ---------- Shared SVG defs ----------
  const arms = [0, 60, 120, 180, 240, 300].map(a => `<path transform="rotate(${a})" d="M0 0V-9M0-5-2.6-7.6M0-5 2.6-7.6"/>`).join("");
  document.body.insertAdjacentHTML("beforeend", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="g-cr" x2="1"><stop offset="0" stop-color="#A31E2E"/><stop offset="1" stop-color="#7D1622"/></linearGradient>
    <linearGradient id="g-au" x2="1" y2="1"><stop offset="0" stop-color="#FFF0C2"/><stop offset=".5" stop-color="#E6BE74"/><stop offset="1" stop-color="#B98C3F"/></linearGradient>
    <radialGradient id="g-gl"><stop offset="0" stop-color="#FFF6D6"/><stop offset="1" stop-color="#FFB84D" stop-opacity="0"/></radialGradient>
    <linearGradient id="e-rib" y2="1"><stop offset="0" stop-color="#8a1c2b"/><stop offset=".5" stop-color="#6E141E"/><stop offset="1" stop-color="#561019"/></linearGradient>
    <radialGradient id="e-seal" cx=".4" cy=".35"><stop offset="0" stop-color="#B02438"/><stop offset="1" stop-color="#7a1421"/></radialGradient>
    <linearGradient id="e-fl" y2="1"><stop offset="0" stop-color="#F5EBD9"/><stop offset="1" stop-color="#E6D5B8"/></linearGradient>
    <linearGradient id="e-fr" y2="1"><stop offset="0" stop-color="#EADBC3"/><stop offset="1" stop-color="#F5EBD9"/></linearGradient>
    <clipPath id="e-rr"><rect width="300" height="200" rx="8"/></clipPath>
    <clipPath id="k-l"><rect width="150" height="200"/></clipPath><clipPath id="k-r"><rect x="150" width="150" height="200"/></clipPath>
    <symbol id="g-sf" viewBox="-10 -10 20 20"><g fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round">${arms}</g></symbol>
    <symbol id="bowsm" viewBox="0 0 30 20"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 10C8 0 1 2 4 9C6 14 12 12 15 10ZM15 10C22 0 29 2 26 9C24 14 18 12 15 10ZM15 10L11 19M15 10L19 19"/></g></symbol>
    <g id="knot">
      <path d="M0 98H300V120H0Z" fill="url(#e-rib)"/><path d="M0 101H300" stroke="#b5495a" stroke-width="1" opacity=".45"/>
      <g fill="#6E141E" stroke="#9a2a3a" stroke-width="1"><path d="M210 110C190 82 166 90 178 106C184 116 202 114 210 110Z"/><path d="M210 110C230 82 254 90 242 106C236 116 218 114 210 110Z"/>
      <path d="M207 114C198 140 186 160 170 176L186 180C198 166 210 140 214 116Z"/><path d="M213 114C224 144 236 166 252 182L238 186C222 170 208 146 206 116Z"/><circle cx="210" cy="111" r="7"/></g>
      <circle cx="150" cy="110" r="23" fill="url(#e-seal)"/><circle cx="150" cy="110" r="17" fill="none" stroke="#C0394b" stroke-width="1.2" opacity=".7"/>
      <use href="#bowsm" x="136" y="101" width="28" height="19" style="color:#5e0d18"/><ellipse cx="142" cy="100" rx="9" ry="4" fill="#fff" opacity=".22"/>
    </g></defs></svg>`);

  // ---------- Gift artwork ----------
  const flakes = [[40, 118, 26, .9], [122, 110, 24, .8], [46, 160, 30, .85], [124, 158, 32, .9], [62, 196, 20, .7], [142, 194, 20, .7], [70, 130, 12, .7], [150, 140, 12, .7]]
    .map(([x, y, s, o]) => `<use href="#g-sf" x="${x}" y="${y}" width="${s}" height="${s}" opacity="${o}" style="color:#E6BE74"/>`).join("");
  const GIFT = `<svg class="gsvg" viewBox="0 0 200 230" aria-hidden="true">
    <ellipse cx="100" cy="222" rx="84" ry="7" fill="#000" opacity=".28"/>
    <rect x="30" y="98" width="140" height="122" rx="3" fill="url(#g-cr)"/>
    <rect x="91" y="98" width="18" height="122" fill="url(#g-au)"/><rect x="86" y="98" width="1.6" height="122" fill="#E6BE74" opacity=".6"/><rect x="112.4" y="98" width="1.6" height="122" fill="#E6BE74" opacity=".6"/>
    ${flakes}
    <ellipse class="g-in" cx="100" cy="98" rx="70" ry="16" fill="url(#g-gl)"/>
    <rect class="g-seam" x="30" y="96" width="140" height="4" fill="#FFD584"/>
    <g class="g-lid"><rect x="22" y="72" width="156" height="28" rx="3" fill="url(#g-cr)"/><rect x="91" y="72" width="18" height="28" fill="url(#g-au)"/>
      <path d="M22 75Q40 67 62 73T104 72T146 73T178 75V79H22Z" fill="#E8F1FA" opacity=".85"/>
      <use href="#g-sf" x="36" y="80" width="16" height="16" style="color:#E6BE74"/><use href="#g-sf" x="146" y="80" width="16" height="16" style="color:#FFF0C2"/></g>
    <g class="g-bow">
      <path d="M97 70C86 82 76 92 66 108L78 110C84 96 92 86 102 78Z" fill="url(#g-au)"/><path d="M103 70C114 82 124 92 134 108L122 110C116 96 108 86 98 78Z" fill="url(#g-au)"/>
      <g fill="url(#g-au)" stroke="#B98C3F" stroke-width=".8"><path d="M100 68C74 34 46 44 58 64C68 80 92 74 100 68Z"/><path d="M100 68C126 34 154 44 142 64C132 80 108 74 100 68Z"/></g>
      <g fill="#A31E2E" stroke="#E6BE74" stroke-width=".8"><path d="M100 66C88 28 66 22 70 44C73 58 92 64 100 66Z"/><path d="M100 66C112 28 134 22 130 44C127 58 108 64 100 66Z"/></g>
      <ellipse cx="100" cy="69" rx="9" ry="8" fill="url(#g-au)" stroke="#B98C3F" stroke-width=".8"/></g></svg>`;

  // ---------- DOM ----------
  document.body.insertAdjacentHTML("beforeend", `
    <div class="veil" id="veil"></div>
    <canvas id="gift-fx" aria-hidden="true"></canvas>
    <button class="gm" id="gift-main" type="button" aria-label="Подарок: нажми пять раз, чтобы открыть"></button>
    <p class="say" id="say" aria-live="polite"></p>
    <div class="env" id="env"></div>
    <div class="letter" id="letter" role="dialog" aria-modal="true" aria-labelledby="l-title" hidden></div>`);
  const $ = id => document.getElementById(id);
  const veil = $("veil"), fxc = $("gift-fx"), main = $("gift-main"), say = $("say"), env = $("env"), letter = $("letter");

  const gift = document.createElement("button");
  gift.type = "button";
  gift.className = "gift";
  gift.setAttribute("aria-label", "Подарок под ёлкой: открыть");
  gift.innerHTML = `<i class="gift-halo"></i>${GIFT}`;
  stage.appendChild(gift);

  const ENV = `<div class="env-in">
    <svg viewBox="0 0 300 200"><rect width="300" height="200" rx="8" fill="#D8C5A4"/></svg>
    <div class="leaf"><b>Новогодняя открытка<br>2027</b></div>
    <svg viewBox="0 0 300 200"><g clip-path="url(#e-rr)"><path d="M0 0L150 106L0 200Z" fill="#EEDFC6"/><path d="M300 0L150 106L300 200Z" fill="#EADBC3"/><path d="M0 200L150 106L300 200Z" fill="url(#e-fr)"/>
      <path d="M0 0L150 106L300 0M0 200L150 106L300 200" fill="none" stroke="#8a6a3a" stroke-opacity=".25"/></g></svg>
    <div class="flap"><svg viewBox="0 0 300 112" preserveAspectRatio="none"><path d="M0 0H300L150 112Z" fill="url(#e-fl)"/><path d="M0 0L150 112L300 0" fill="none" stroke="#8a6a3a" stroke-opacity=".3"/></svg></div>
    <svg class="knot" viewBox="0 0 300 200"><g class="kl" clip-path="url(#k-l)"><use href="#knot"/></g><g class="kr" clip-path="url(#k-r)"><use href="#knot"/></g></svg></div>`;

  function build() {
    main.innerHTML = `<i class="beam"></i><span class="gw"><span class="gift-vis">${GIFT}<span class="frost-over"></span></span></span><span class="pips" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>`;
    env.innerHTML = ENV;
  }
  build();

  // ---------- Particles: snow dust, crystal flakes, gold sparks (one pooled canvas) ----------
  const ctx = fxc.getContext("2d");
  let dpr = 1, fw = 0, fh = 0, raf = 0, last = 0;
  const P = [];
  const fit = () => { dpr = Math.min(devicePixelRatio || 1, 2); fw = innerWidth; fh = innerHeight; fxc.width = fw * dpr; fxc.height = fh * dpr; };
  addEventListener("resize", fit);
  fit();
  const sprite = color => {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = c.height = 48;
    g.translate(24, 24);
    g.strokeStyle = color; g.lineWidth = 2; g.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3); g.beginPath();
      g.moveTo(0, 0); g.lineTo(0, -20); g.moveTo(0, -11); g.lineTo(-5.5, -16.5); g.moveTo(0, -11); g.lineTo(5.5, -16.5);
      g.stroke();
    }
    return c;
  };
  const SPR = { 1: sprite("#E8F1FA"), 2: sprite("#FFE3A0") };

  // kind: 0 snow dust, 1 snow flake, 2 gold flake, 3 gold spark
  function add(x, y, vx, vy, k, s, life) {
    if (P.length > 320) P.shift();
    P.push({ x, y, vx, vy, k, s, life, age: 0, r: rnd(0, 6.28), vr: rnd(-2, 2), sw: rnd(1.5, 3) });
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  function puff(x, y, n, o = {}) {
    const { up = 1, spread = 1, gold = 0 } = o;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.28), sp = rnd(30, 170) * spread, dust = Math.random() < .55;
      const k = dust ? (gold && Math.random() < .5 ? 3 : 0) : (gold && Math.random() < .6 ? 2 : 1);
      add(x, y, Math.cos(a) * sp, Math.sin(a) * sp * .7 - 90 * up, k, dust ? rnd(1.2, 2.6) : rnd(7, 15), rnd(1.3, 2.6));
    }
  }
  function tick(t) {
    const dt = Math.min((t - last) / 1000 || .016, .04);
    last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, fw, fh);
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.age += dt;
      if (p.age >= p.life) { P.splice(i, 1); continue; }
      p.vy += 110 * dt;
      p.vx += Math.sin(p.age * p.sw + p.r) * 40 * dt;
      p.vx *= 1 - 1.8 * dt; p.vy *= 1 - 1.1 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      const u = p.age / p.life;
      ctx.globalAlpha = Math.min(1, p.age * 8) * (1 - u * u);
      if (p.k === 0 || p.k === 3) {
        ctx.fillStyle = p.k ? "#FFE3A0" : "#EAF3FF";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s * .5, 0, 6.283); ctx.fill();
      } else {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.drawImage(SPR[p.k], -p.s, -p.s, p.s * 2, p.s * 2);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    raf = P.length ? requestAnimationFrame(tick) : 0;
    if (!raf) ctx.clearRect(0, 0, fw, fh);
  }

  // ---------- Stage 1: gift under the tree ----------
  async function showGift() {
    state = "GIFT_UNDER_TREE";
    await wait(R ? 300 : 1500);
    if (state !== "GIFT_UNDER_TREE") return;
    gift.classList.add("is-on");
    const r = gift.getBoundingClientRect();
    if (!R) puff(r.left + r.width / 2, r.top + r.height * .5, 22, { gold: 1, spread: .45, up: .3 });
    hint.textContent = "Под ёлкой появился подарок";
    hint.classList.add("is-tree-hint");
    hint.classList.remove("is-hidden");
  }

  function launch() {
    if (state !== "GIFT_UNDER_TREE") return;
    state = "GIFT_CENTER_TAPS";
    taps = 0;
    hint.classList.add("is-hidden");
    const r = gift.getBoundingClientRect();
    gift.style.visibility = "hidden";
    main.classList.add("is-on");
    veil.classList.add("is-on");
    const m = main.getBoundingClientRect();
    const dx = r.left + r.width / 2 - (m.left + m.width / 2), dy = r.top + r.height / 2 - (m.top + m.height / 2), k = r.width / m.width;
    main.animate([
      { transform: `translate(${dx}px,${dy}px) scale(${k})` },
      { offset: .5, transform: `translate(${dx * .35}px,${dy * .35 - 110}px) scale(${(1 + k) / 2})` },
      { transform: "none" }
    ], { duration: R ? 200 : 950, easing: "cubic-bezier(.3,.6,.25,1)" });
    main.focus({ preventScroll: true });
    setTimeout(() => { if (state === "GIFT_CENTER_TAPS" && !taps) { say.textContent = "Нажми на подарок: пять раз"; say.classList.add("on"); } }, R ? 250 : 1000);
  }

  // ---------- Stage 2: five taps ----------
  function wiggle(e) {
    wig?.cancel();
    const a = R ? 2 : 6 + 4 * e, h = R ? 0 : 8 + 6 * e;
    wig = main.querySelector(".gw").animate([
      { transform: "none" },
      { offset: .16, transform: `translateY(${-h}px) rotate(${-a}deg) scale(${1.06 + .02 * e},${1.06 - .01 * e})` },
      { offset: .36, transform: `rotate(${a * .8}deg) scale(.98,1.02)` },
      { offset: .56, transform: `translateY(${-h * .3}px) rotate(${-a * .5}deg) scale(1.01)` },
      { offset: .78, transform: `rotate(${a * .25}deg)` },
      { transform: "none" }
    ], { duration: 360 + 200 * e + 100, easing: "ease-out" });
  }

  function tap() {
    if (state !== "GIFT_CENTER_TAPS") return;
    taps++;
    say.classList.remove("on");
    main.style.setProperty("--p", taps / 5);
    main.querySelectorAll(".pips i")[taps - 1].classList.add("on");
    const m = main.getBoundingClientRect(), e = Math.min(1, (taps - 1) / 3);
    if (taps < 5) {
      wiggle(e);
      puff(m.left + m.width / 2, m.top + m.height * .36, Math.round(R ? 6 : 14 + e * 12), { up: 1 });
    } else open();
  }

  // ---------- Stage 3: open, envelope emerges, gift dissolves from the edges ----------
  async function open() {
    state = "GIFT_OPEN_AND_DISSOLVE";
    wiggle(1);
    await wait(R ? 80 : 420);
    main.querySelector(".gsvg").classList.add("opened");
    main.querySelector(".beam").classList.add("on");
    const m = main.getBoundingClientRect();
    puff(m.left + m.width / 2, m.top + m.height * .3, 30, { gold: 1, spread: 1.4, up: 1.6 });
    env.classList.add("is-on");
    const e = env.getBoundingClientRect();
    const dy = m.top + m.height * .42 - (e.top + e.height / 2);
    const rise = env.animate([
      { opacity: 0, transform: `translateY(${dy}px) scale(.5)` },
      { offset: .2, opacity: 1 },
      { opacity: 1, transform: "none" }
    ], { duration: R ? 250 : 1100, easing: "cubic-bezier(.2,.8,.2,1)" });
    rise.onfinish = () => {
      state = "ENVELOPE_READY";
      env.tabIndex = 0;
      env.setAttribute("role", "button");
      env.setAttribute("aria-label", "Конверт: открыть");
      env.focus({ preventScroll: true });
      say.textContent = "Нажми на конверт";
      say.classList.add("on");
    };
    await wait(R ? 200 : 1000);
    dissolve();
  }

  function dissolve() {
    const vis = main.querySelector(".gift-vis"), over = main.querySelector(".frost-over");
    if (R) {
      vis.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: "forwards" });
      return setTimeout(endDissolve, 650);
    }
    over.innerHTML = main.querySelector(".gsvg").outerHTML;
    over.animate([{ "--r": 0 }, { "--r": 1 }], { duration: 1300, easing: "ease-in-out", fill: "forwards" });
    vis.animate([{ "--k": 1 }, { "--k": 0 }], { duration: 1500, delay: 700, easing: "ease-in", fill: "forwards" });
    const b = vis.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height * .55;
    const far = Math.hypot(b.width * .5, b.height * .55), t0 = performance.now() + 700;
    (function ring(now) {
      const u = Math.max(0, Math.min(1, (now - t0) / 1500));
      if (now >= t0) {
        const k = 1 - u * u * u, rad = (k * 1.16 - .08) * far;
        for (let n = 0; n < 3; n++) for (let tries = 0; tries < 3; tries++) {
          const a = rnd(0, 6.28), x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
          if (Math.abs(x - cx) < b.width * .46 && y > b.top + b.height * .08 && y < b.bottom - b.height * .05) {
            add(x, y, rnd(-25, 25), rnd(-30, 10), Math.random() < .7 ? 1 : 0, Math.random() < .7 ? rnd(6, 13) : rnd(1.2, 2.4), rnd(1.4, 2.4));
            break;
          }
        }
      }
      if (u < 1) requestAnimationFrame(ring);
    })(performance.now());
    setTimeout(endDissolve, 2300);
  }

  function endDissolve() {
    main.classList.remove("is-on");
    main.querySelector(".beam")?.classList.remove("on");
  }

  // ---------- Stage 4: envelope ----------
  async function openEnv() {
    if (state !== "ENVELOPE_READY") return;
    state = "LETTER_OPEN";
    env.removeAttribute("role");
    env.tabIndex = -1;
    say.classList.remove("on");
    const q = s => env.querySelector(s), e = env.getBoundingClientRect();
    const half = (el, dir) => el.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${dir * 34}px,10px) rotate(${dir * 10}deg)`, opacity: 0 }], { duration: R ? 200 : 600, easing: "ease-in", fill: "forwards" });
    half(q(".kl"), -1); half(q(".kr"), 1);
    if (!R) puff(e.left + e.width / 2, e.top + e.height * .55, 16, { gold: 1, spread: .6, up: .5 });
    await wait(R ? 150 : 320);
    q(".flap").animate([
      { transform: "rotateX(0)", zIndex: 4, filter: "brightness(1)" },
      { offset: .45, zIndex: 1 },
      { transform: "rotateX(-176deg)", zIndex: 1, filter: "brightness(.86)" }
    ], { duration: R ? 200 : 750, easing: "ease-in-out", fill: "forwards" });
    await wait(R ? 250 : 800);
    const leaf = q(".leaf");
    leaf.animate([{ transform: "none" }, { transform: "translateY(-58%)" }], { duration: R ? 200 : 800, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" });
    await wait(R ? 250 : 900);
    showLetter(leaf.getBoundingClientRect());
  }

  // ---------- Stage 5: letter ----------
  const bowSvg = `<svg class="l-bow" viewBox="0 0 80 62" fill="none" stroke="#B81D2B" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M40 30C28 6 6 8 14 24C20 34 34 32 40 30ZM40 30C52 6 74 8 66 24C60 34 46 32 40 30ZM38 34C34 44 28 52 20 58M42 34C46 44 52 52 60 58"/><circle cx="40" cy="31" r="3.4" fill="#B81D2B"/></svg>`;
  const treeSvg = `<svg class="l-tree" viewBox="0 0 100 130" aria-hidden="true"><path fill="#B81D2B" d="M50 4L68 40L58 38L80 76L68 74L94 118H6L32 74L20 76L42 38L32 40Z"/><rect x="46" y="116" width="8" height="12" fill="#B81D2B"/>
    <g style="color:#F6C9CC"><use href="#bowsm" x="46" y="30" width="16" height="11"/><use href="#bowsm" x="30" y="62" width="20" height="14"/><use href="#bowsm" x="58" y="76" width="20" height="14"/><use href="#bowsm" x="34" y="98" width="22" height="15"/><use href="#bowsm" x="66" y="104" width="18" height="12"/></g></svg>`;

  function borderPath() {
    const pts = [], side = (x0, y0, x1, y1, nx, ny) => {
      for (let i = 0; i < 9; i++) {
        const t = i / 9, o = (i % 2 ? 1 : -1) * rnd(.5, 1.5);
        pts.push([x0 + (x1 - x0) * t + nx * o, y0 + (y1 - y0) * t + ny * o]);
      }
    };
    side(4, 4, 96, 4, 0, 1); side(96, 4, 96, 96, 1, 0); side(96, 96, 4, 96, 0, 1); side(4, 96, 4, 4, 1, 0);
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = mid(pts[pts.length - 1], pts[0]);
    let d = `M${s[0].toFixed(1)} ${s[1].toFixed(1)}`;
    pts.forEach((q, i) => { const e = mid(q, pts[(i + 1) % pts.length]); d += `Q${q[0].toFixed(1)} ${q[1].toFixed(1)} ${e[0].toFixed(1)} ${e[1].toFixed(1)}`; });
    return d + "Z";
  }

  letter.innerHTML = `<button class="lx" id="lx" type="button" aria-label="Свернуть к ёлке">×</button>
    <div class="scroll"><div class="sheet">
      <svg class="l-frame" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${borderPath()}" fill="none" stroke="#B81D2B" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>
      ${bowSvg}${treeSvg}
      <h2 id="l-title">НОВОГОДНЯЯ ОТКРЫТКА<br>2027</h2>
      <p>...</p>
    </div></div>`;

  function showLetter(from) {
    letter.hidden = false;
    letter.classList.add("on");
    veil.classList.add("is-on");
    const to = letter.getBoundingClientRect();
    letter.animate(from ? [
      { opacity: 0, transform: `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px,${from.top + from.height / 2 - (to.top + to.height / 2)}px) scale(${from.width / to.width},${from.height / to.height})` },
      { offset: .35, opacity: 1 },
      { opacity: 1, transform: "none" }
    ] : [{ opacity: 0, transform: "translateY(24px) scale(.96)" }, { opacity: 1, transform: "none" }],
    { duration: R ? 200 : 900, easing: "cubic-bezier(.25,.8,.25,1)", fill: "backwards" });
    if (from) env.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: "forwards" }).onfinish = () => env.classList.remove("is-on");
    $("lx").focus({ preventScroll: true });
  }

  function closeLetter() {
    if (!letter.classList.contains("on")) return;
    letter.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(18px) scale(.94)" }], { duration: R ? 100 : 260, easing: "ease-in" })
      .onfinish = () => {
        letter.classList.remove("on");
        letter.hidden = true;
      };
    veil.classList.remove("is-on");
    state = "LETTER_CLOSED";
    setTimeout(() => { reopen.hidden = false; relight.hidden = false; reopen.focus({ preventScroll: true }); }, R ? 100 : 300);
  }

  // ---------- Wiring ----------
  const press = (el, fn) => { el.addEventListener("click", fn); };
  press(gift, launch);
  press(main, tap);
  press(env, openEnv);
  env.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target === env) { e.preventDefault(); openEnv(); } });
  press($("lx"), closeLetter);
  addEventListener("keydown", e => { if (e.key === "Escape") closeLetter(); });
  press(reopen, () => {
    reopen.hidden = true; relight.hidden = true;
    state = "LETTER_OPEN";
    showLetter(null);
  });

  document.addEventListener("tree:lit", showGift);
  document.addEventListener("tree:relight", () => {
    state = "TREE_LIGHTS"; taps = 0;
    [main, env, letter, gift].forEach(n => n.getAnimations?.({ subtree: true }).filter(a => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition)).forEach(a => a.cancel()));
    P.length = 0;
    main.classList.remove("is-on"); main.style.removeProperty("--p");
    env.classList.remove("is-on"); env.removeAttribute("role"); env.tabIndex = -1;
    letter.classList.remove("on"); veil.classList.remove("is-on"); say.classList.remove("on");
    gift.classList.remove("is-on"); gift.style.visibility = "";
    reopen.hidden = true;
    build();
  });
})();
