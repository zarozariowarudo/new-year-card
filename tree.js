(() => {
  "use strict";

  const stage = document.getElementById("tree-stage");
  const art = stage.querySelector(".tree-art");
  const layer = stage.querySelector(".ornaments");
  const hint = document.getElementById("gesture-hint");
  const relight = document.getElementById("relight");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";

  // Tree geometry (viewBox units)
  const W = 400, H = 760, CX = 200, TOP = 96, BASE = 700;
  const halfAt = y => 178 * (y - TOP) / (BASE - TOP);
  const SPOTS = [[176, 240], [238, 340], [142, 442], [262, 536], [196, 612]];

  let seed = 11;
  const rnd = (a, b) => { seed = seed * 16807 % 2147483647; return a + seed / 2147483647 * (b - a); };
  const mk = (tag, attrs, parent) => {
    const node = document.createElementNS(NS, tag);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(node);
    return node;
  };

  // Closed organic outline: quadratic curves through midpoints of a rough polygon
  function smooth(p) {
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const f = n => n.toFixed(1);
    const s = mid(p[p.length - 1], p[0]);
    let d = `M${f(s[0])} ${f(s[1])}`;
    p.forEach((q, i) => {
      const e = mid(q, p[(i + 1) % p.length]);
      d += `Q${f(q[0])} ${f(q[1])} ${f(e[0])} ${f(e[1])}`;
    });
    return d + "Z";
  }

  function tierPath(top, bottom) {
    const w = halfAt(bottom) * 1.06, h = bottom - top;
    const side = s => {
      const a = [];
      for (let i = 1; i <= 5; i++) {
        const t = i / 5, y = top + h * (.1 + .84 * t), x = CX + s * w * t ** .9;
        a.push([x + s * rnd(-4, 3), y - rnd(0, 6)], [x + s * rnd(9, 18), y + rnd(8, 16)]);
      }
      return a;
    };
    const low = [];
    for (let i = 0; i < 6; i++) low.push([CX + w * (.72 - i * .288), bottom + (i % 2 ? -rnd(5, 9) : rnd(3, 11))]);
    return smooth([[CX, top], ...side(1), ...low, ...side(-1).reverse()]);
  }

  // Build the tree: snow-dusted boughs, warm bounce light, garlands, star
  const svg = mk("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMax meet" }, art);
  svg.innerHTML = `<defs>
    <linearGradient id="t-fol" x2="0" y2="1"><stop offset="0" stop-color="#1E333B"/><stop offset="1" stop-color="#132229"/></linearGradient>
    <linearGradient id="t-snow" x2="0" y2="1"><stop offset="0" stop-color="#C8D8E6"/><stop offset="1" stop-color="#8FA8BE"/></linearGradient>
    <linearGradient id="t-warm" x2="0" y2="1"><stop offset=".4" stop-color="#FFAE42" stop-opacity="0"/><stop offset="1" stop-color="#FFAE42" stop-opacity=".3"/></linearGradient>
    <radialGradient id="t-halo"><stop offset="0" stop-color="#FFD175" stop-opacity=".6"/><stop offset="1" stop-color="#FFAE42" stop-opacity="0"/></radialGradient>
    <radialGradient id="t-star"><stop offset="0" stop-color="#FFE29A" stop-opacity=".7"/><stop offset="1" stop-color="#FFE29A" stop-opacity="0"/></radialGradient>
    <radialGradient id="t-mound"><stop offset="0" stop-color="#C8D8E6" stop-opacity=".45"/><stop offset="1" stop-color="#C8D8E6" stop-opacity="0"/></radialGradient>
  </defs>`;
  const defs = svg.querySelector("defs");

  mk("rect", { x: 190, y: 690, width: 20, height: 34, fill: "#0c1920" }, svg);
  [[580, 706], [510, 672], [420, 590], [330, 500], [250, 412], [170, 320], [104, 232]].forEach(([t, b], i) => {
    const d = tierPath(t, b), id = `t-c${i}`;
    mk("path", { d }, mk("clipPath", { id }, defs));
    const g = mk("g", { "clip-path": `url(#${id})` }, svg);
    mk("path", { d, fill: "url(#t-snow)" }, g);
    mk("path", { d, fill: "url(#t-fol)", transform: `translate(0 ${8 + (b - t) * .05})` }, g);
    mk("path", { d, fill: "url(#t-warm)" }, g);
  });
  mk("ellipse", { cx: CX, cy: 712, rx: 210, ry: 34, fill: "url(#t-mound)" }, svg);

  // Five spiral garland strands with fairy lights (six twinkle groups, asynchronous)
  const wires = mk("g", { fill: "none", stroke: "#7A5A2A", "stroke-width": 1.3, "stroke-linecap": "round", opacity: ".75" }, svg);
  const lights = mk("g", {}, svg);
  let n = 0;
  for (let j = 0; j < 5; j++) {
    const ys = 138 + j * 92, ye = ys + 200, ph = j * 1.9;
    let d = "", pen = false;
    for (let s = 0; s <= 90; s++) {
      const u = s / 90, th = ph + u * 4 * Math.PI, depth = Math.cos(th);
      if (depth < .08) { pen = false; continue; }
      const y = ys + (ye - ys) * u + 11 * depth;
      const x = CX + halfAt(Math.min(y, BASE)) * .9 * Math.sin(th);
      d += `${pen ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
      pen = true;
      if (s % 3 === 0) {
        const g = mk("g", { class: `lt k${n++ % 6}`, style: `--d:${(1 - y / H).toFixed(2)}` }, lights);
        mk("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 7, fill: "url(#t-halo)" }, g);
        mk("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: rnd(1.5, 2.5).toFixed(1), fill: n % 3 ? "#FFD175" : "#FFAE42" }, g);
      }
    }
    mk("path", { d }, wires);
  }

  const star = mk("g", {}, svg);
  mk("circle", { cx: CX, cy: 86, r: 56, fill: "url(#t-star)", class: "star-halo" }, star);
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 7.5 : 18, a = -Math.PI / 2 + i * Math.PI / 5;
    return `${(CX + r * Math.cos(a)).toFixed(1)},${(86 + r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  mk("polygon", { points: pts, fill: "#FFE29A", stroke: "#FFE29A", "stroke-width": 2.5, "stroke-linejoin": "round" }, star);

  // Five lantern ornaments
  const orbs = SPOTS.map(([x, y], i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "orn";
    b.style.cssText = `left:${x / W * 100}%;top:${y / H * 100}%;--i:${i}`;
    b.setAttribute("aria-label", `Огонёк ${i + 1} из 5: отпустить`);
    b.innerHTML = '<i class="orn-halo"></i><i class="orn-body"></i>';
    b.addEventListener("click", () => release(b));
    layer.appendChild(b);
    return b;
  });

  function release(b) {
    if (b.dataset.state) return;
    b.dataset.state = "flare";
    hint.classList.add("is-hidden");
    hintShown = false;

    const [flare, fade] = reduce ? [150, 450] : [350, 1600];
    const total = flare + fade, k = flare / total, drift = reduce ? 0 : 12;
    const c = "translate(-50%,-50%)";
    b.animate([
      { opacity: 1, transform: `${c} scale(1)`, filter: "blur(0px)" },
      { offset: k, opacity: 1, transform: `${c} scale(1.22)`, filter: "blur(0px)" },
      { opacity: 0, transform: `translate(-50%,calc(-50% - ${drift}px)) scale(1.05)`, filter: `blur(${reduce ? 0 : 3}px)` }
    ], { duration: total, easing: "ease-out", fill: "forwards" });
    b.firstChild.animate([
      { transform: "scale(1)", opacity: .8 },
      { offset: k, transform: "scale(3.2)", opacity: 1 },
      { transform: "scale(4.6)", opacity: 0 }
    ], { duration: total, fill: "forwards" });

    // Warm wash on the nearby boughs
    const wash = document.createElement("div");
    wash.className = "wash";
    wash.style.cssText = `left:${b.offsetLeft}px;top:${b.offsetTop}px`;
    layer.appendChild(wash);
    wash.animate([
      { opacity: 0, transform: "scale(.3)" },
      { offset: k, opacity: 1, transform: "scale(1)" },
      { opacity: 0, transform: "scale(1.15)" }
    ], { duration: total, fill: "forwards" });

    // Rising sparks
    if (!reduce) {
      for (let m = 0; m < 9; m++) {
        const mote = document.createElement("i");
        mote.className = "mote";
        mote.style.cssText = `left:${b.offsetLeft}px;top:${b.offsetTop}px`;
        layer.appendChild(mote);
        const dx = rnd(-26, 26), dy = rnd(40, 110);
        mote.animate([
          { opacity: 0, transform: "translate(0,0) scale(1)" },
          { offset: .15, opacity: 1 },
          { opacity: 0, transform: `translate(${dx}px,${-dy}px) scale(.4)` }
        ], { duration: rnd(900, 1600), delay: rnd(0, 350), easing: "ease-out", fill: "both" })
          .onfinish = () => mote.remove();
      }
    }
    setTimeout(() => finish(b, wash), total);
  }

  function finish(b, wash) {
    b.dataset.state = "gone";
    wash.remove();
    if (document.activeElement === b) orbs.find(o => !o.dataset.state)?.focus();
    if (orbs.every(o => o.dataset.state === "gone")) celebrate();
  }

  function celebrate() {
    stage.classList.add("is-celebrating");
    setTimeout(() => stage.classList.remove("is-celebrating"), reduce ? 0 : 3600);
    document.dispatchEvent(new Event("tree:lit"));
  }

  relight.addEventListener("click", () => {
    relight.hidden = true;
    document.dispatchEvent(new Event("tree:relight"));
    layer.querySelectorAll(".wash,.mote").forEach(node => node.remove());
    orbs.forEach((b, i) => {
      b.getAnimations({ subtree: true })
        .filter(a => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition))
        .forEach(a => a.cancel());
      delete b.dataset.state;
      b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: i * 160, fill: "backwards" });
    });
    orbs[0].focus();
  });

  // The glass sits on top until it is wiped: ornaments wake up once the frost is gone
  let hintShown = false;
  const previous = window.onFrostCleared;
  window.onFrostCleared = () => {
    previous?.();
    layer.inert = false;
    setTimeout(() => {
      if (orbs.some(o => o.dataset.state)) return;
      hint.textContent = "Коснись огоньков на ёлке";
      hint.classList.add("is-tree-hint");
      hint.classList.remove("is-hidden");
      hintShown = true;
    }, 1200);
  };
})();
