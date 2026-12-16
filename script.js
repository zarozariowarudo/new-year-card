(() => {
  "use strict";

  // Tuning values
  const CLEAR_THRESHOLD = 0.52;
  const SAMPLE_SIZE = 48;
  const AMBIENT_PARTICLE_COUNT = 160;
  const BRUSH_STAMP_SIZE = 192;

  // Canvas elements and drawing contexts
  const maskCanvas = document.getElementById("frost-mask-canvas");
  const liveCanvas = document.getElementById("frost-live-canvas");
  const hint = document.getElementById("gesture-hint");
  const mask = maskCanvas.getContext("2d", { alpha: true });
  const live = liveCanvas.getContext("2d", { alpha: true });
  const sampleCanvas = document.createElement("canvas");
  const sample = sampleCanvas.getContext("2d", { willReadFrequently: true });
  const particles = [];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastPointer = null;
  let pointer = null;
  let lastMeasure = 0;
  let lastFrame = 0;
  let progress = 0;
  let cleared = false;
  let hintDismissed = false;
  let clearMap = new Uint8Array(SAMPLE_SIZE * SAMPLE_SIZE);
  let shimmerCanvas;
  let shimmer;
  let stampCanvas;
  let rimCanvas;
  let lastDustAt = 0;
  let resizeFrame = 0;

  sampleCanvas.width = SAMPLE_SIZE;
  sampleCanvas.height = SAMPLE_SIZE;

  const random = (min, max) => min + Math.random() * (max - min);
  const lerp = (a, b, amount) => a + (b - a) * amount;

  // Procedural brush stamps and glass grain
  function makeBrushes() {
    stampCanvas = document.createElement("canvas");
    rimCanvas = document.createElement("canvas");
    stampCanvas.width = stampCanvas.height = BRUSH_STAMP_SIZE;
    rimCanvas.width = rimCanvas.height = BRUSH_STAMP_SIZE;

    const stampContext = stampCanvas.getContext("2d");
    const rimContext = rimCanvas.getContext("2d");
    const center = BRUSH_STAMP_SIZE / 2;
    const radius = BRUSH_STAMP_SIZE * .45;
    const frost = stampContext.createRadialGradient(center, center, 2, center, center, radius);
    frost.addColorStop(0, "rgba(255,255,255,.98)");
    frost.addColorStop(.46, "rgba(255,255,255,.93)");
    frost.addColorStop(.72, "rgba(255,255,255,.7)");
    frost.addColorStop(.86, "rgba(255,255,255,.3)");
    frost.addColorStop(.96, "rgba(255,255,255,0)");
    stampContext.fillStyle = frost;
    stampContext.fillRect(0, 0, BRUSH_STAMP_SIZE, BRUSH_STAMP_SIZE);

    stampContext.globalCompositeOperation = "destination-in";
    stampContext.beginPath();
    const points = 72;
    for (let i = 0; i <= points; i++) {
      const angle = (i / points) * Math.PI * 2;
      const roughness = 1 + Math.sin(angle * 7 + .4) * .035 + Math.sin(angle * 13 + 1.2) * .018 + random(-.025, .025);
      const r = radius * roughness;
      const x = center + Math.cos(angle) * r;
      const y = center + Math.sin(angle) * r;
      if (i === 0) stampContext.moveTo(x, y);
      else stampContext.lineTo(x, y);
    }
    stampContext.closePath();
    stampContext.fill();

    const rim = rimContext.createRadialGradient(center, center, radius * .72, center, center, radius);
    rim.addColorStop(0, "rgba(255,255,255,0)");
    rim.addColorStop(.53, "rgba(255,255,255,0)");
    rim.addColorStop(.72, "rgba(255,255,255,.08)");
    rim.addColorStop(.88, "rgba(255,255,255,.06)");
    rim.addColorStop(1, "rgba(255,255,255,0)");
    rimContext.fillStyle = rim;
    rimContext.fillRect(0, 0, BRUSH_STAMP_SIZE, BRUSH_STAMP_SIZE);
  }

  function makeNoisePattern(ctx) {
    const noise = document.createElement("canvas");
    noise.width = noise.height = 192;
    const noiseContext = noise.getContext("2d");
    const image = noiseContext.createImageData(noise.width, noise.height);
    for (let i = 0; i < image.data.length; i += 4) {
      const icy = Math.random() > .5;
      image.data[i] = icy ? 226 : 119;
      image.data[i + 1] = icy ? 240 : 166;
      image.data[i + 2] = icy ? 251 : 211;
      image.data[i + 3] = random(7, 37);
    }
    noiseContext.putImageData(image, 0, 0);
    return ctx.createPattern(noise, "repeat");
  }

  // Branching crystals and the initial frost layer
  function drawBranch(ctx, x, y, angle, length, depth, lineWidth) {
    if (depth <= 0 || length < 7) return;
    const segments = Math.max(3, Math.round(length / 11));
    let px = x;
    let py = y;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let i = 1; i <= segments; i++) {
      const distance = length / segments;
      const jitter = random(-.12, .12);
      px += Math.cos(angle + jitter) * distance;
      py += Math.sin(angle + jitter) * distance;
      ctx.lineTo(px, py);
    }
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    if (depth > 1) {
      const split = random(.48, .72);
      const bx = lerp(x, px, split);
      const by = lerp(y, py, split);
      const childLength = length * random(.43, .59);
      drawBranch(ctx, bx, by, angle - random(.38, .68), childLength, depth - 1, lineWidth * .66);
      drawBranch(ctx, bx, by, angle + random(.38, .68), childLength, depth - 1, lineWidth * .66);
    } else {
      for (let i = 0; i < 3; i++) {
        const t = random(.48, .98);
        const ex = lerp(x, px, t);
        const ey = lerp(y, py, t);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex + Math.cos(angle + random(-1, 1)) * random(4, 12), ey + Math.sin(angle + random(-1, 1)) * random(4, 12));
        ctx.lineWidth = Math.max(.35, lineWidth * .42);
        ctx.stroke();
      }
    }
  }

  function drawFrost() {
    mask.save();
    mask.setTransform(dpr, 0, 0, dpr, 0, 0);
    mask.clearRect(0, 0, width, height);

    const base = mask.createLinearGradient(0, 0, width, height);
    base.addColorStop(0, "rgba(8,17,30,.28)");
    base.addColorStop(.48, "rgba(8,17,30,.09)");
    base.addColorStop(1, "rgba(8,17,30,.32)");
    mask.fillStyle = base;
    mask.fillRect(0, 0, width, height);

    const edge = mask.createRadialGradient(width * .5, height * .48, Math.min(width, height) * .12, width * .5, height * .48, Math.max(width, height) * .76);
    edge.addColorStop(0, "rgba(215,231,247,.47)");
    edge.addColorStop(.48, "rgba(215,231,247,.6)");
    edge.addColorStop(.82, "rgba(215,231,247,.81)");
    edge.addColorStop(1, "rgba(215,231,247,.94)");
    mask.fillStyle = edge;
    mask.fillRect(0, 0, width, height);

    const tint = mask.createLinearGradient(0, height, width, 0);
    tint.addColorStop(0, "rgba(137,174,211,.26)");
    tint.addColorStop(.38, "rgba(247,251,255,.04)");
    tint.addColorStop(1, "rgba(137,174,211,.23)");
    mask.fillStyle = tint;
    mask.fillRect(0, 0, width, height);

    const warmSpots = [
      [width * .14, height * .46, 86],
      [width * .74, height * .34, 72],
      [width * .88, height * .58, 105],
      [width * .46, height * .7, 54],
      [width * .62, height * .5, 76]
    ];
    for (const [x, y, size] of warmSpots) {
      const bleed = mask.createRadialGradient(x, y, 0, x, y, size);
      bleed.addColorStop(0, "rgba(246,197,110,.105)");
      bleed.addColorStop(1, "rgba(246,197,110,0)");
      mask.fillStyle = bleed;
      mask.fillRect(x - size, y - size, size * 2, size * 2);
    }

    mask.globalAlpha = .42;
    mask.fillStyle = makeNoisePattern(mask);
    mask.fillRect(0, 0, width, height);
    mask.globalAlpha = 1;

    mask.save();
    mask.strokeStyle = "rgba(247,251,255,.28)";
    for (let i = 0; i < 11; i++) {
      const side = i % 4;
      const x = side === 0 ? random(0, width) : side === 1 ? 0 : side === 2 ? width : random(0, width);
      const y = side === 0 ? 0 : side === 1 ? random(0, height) : side === 2 ? random(0, height) : height;
      const angle = side === 0 ? Math.PI / 2 : side === 1 ? 0 : side === 2 ? Math.PI : -Math.PI / 2;
      mask.strokeStyle = `rgba(137,174,211,${random(.15, .34)})`;
      drawBranch(mask, x, y, angle + random(-.35, .35), random(Math.min(width, height) * .12, Math.min(width, height) * .25), 3, random(.7, 1.45));
    }
    mask.restore();

    mask.restore();
  }

  // Retina-aware setup and wipe preservation during resize
  function resize(preserve) {
    const oldMask = preserve && maskCanvas.width ? document.createElement("canvas") : null;
    if (oldMask) {
      oldMask.width = maskCanvas.width;
      oldMask.height = maskCanvas.height;
      oldMask.getContext("2d").drawImage(maskCanvas, 0, 0);
    }

    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const canvas of [maskCanvas, liveCanvas]) {
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
    }
    mask.setTransform(dpr, 0, 0, dpr, 0, 0);
    live.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (oldMask) {
      mask.clearRect(0, 0, width, height);
      mask.drawImage(oldMask, 0, 0, oldMask.width, oldMask.height, 0, 0, width, height);
    } else {
      drawFrost();
    }
    shimmerCanvas = document.createElement("canvas");
    shimmerCanvas.width = Math.max(1, Math.ceil(width * dpr * .5));
    shimmerCanvas.height = Math.max(1, Math.ceil(height * dpr * .5));
    shimmer = shimmerCanvas.getContext("2d");
    shimmer.setTransform(dpr * .5, 0, 0, dpr * .5, 0, 0);
    initializeAmbient();
  }

  // Ambient motes, wipe shavings, and the completion burst
  function initializeAmbient() {
    for (let i = particles.length - 1; i >= 0; i--) {
      if (particles[i].kind === "ambient") particles.splice(i, 1);
    }
    for (let i = 0; i < AMBIENT_PARTICLE_COUNT; i++) {
      particles.push({
        kind: "ambient",
        x: random(0, width),
        y: random(0, height),
        vx: random(-3, 3),
        vy: random(-5, 2),
        size: random(.45, 1.65),
        phase: random(0, Math.PI * 2),
        speed: random(.4, 1.2),
        alpha: random(.2, .75),
        age: 0,
        life: Infinity
      });
    }
  }

  function spawnDust(x, y, amount, inheritedX, inheritedY) {
    for (let i = 0; i < amount; i++) {
      const angle = random(0, Math.PI * 2);
      const speed = random(14, 86);
      particles.push({
        kind: "dust",
        x: x + random(-12, 12),
        y: y + random(-12, 12),
        vx: Math.cos(angle) * speed + inheritedX * random(.12, .32),
        vy: Math.sin(angle) * speed + inheritedY * random(.12, .32) - random(2, 16),
        size: random(.65, 2.3),
        phase: random(0, Math.PI * 2),
        speed: random(2, 7),
        alpha: random(.5, 1),
        age: 0,
        life: random(.7, 1.7)
      });
    }
    trimParticles();
  }

  function trimParticles() {
    if (particles.length <= 560) return;
    for (let i = 0; i < particles.length && particles.length > 500; i++) {
      if (particles[i].kind !== "ambient") {
        particles.splice(i--, 1);
      }
    }
  }

  function spawnCelebration() {
    for (let i = 0; i < 120; i++) {
      const x = random(width * .08, width * .92);
      const y = random(height * .42, height * .96);
      particles.push({
        kind: "celebration",
        x,
        y,
        vx: random(-24, 24),
        vy: random(-105, -38),
        size: random(.8, 2.8),
        phase: random(0, Math.PI * 2),
        speed: random(3, 8),
        alpha: random(.5, 1),
        age: 0,
        life: random(1.6, 3.2)
      });
    }
  }

  // Organic eraser strokes and low-resolution progress sampling
  function drawStamp(x, y, radius) {
    const size = radius * 2.12;
    const x0 = x - size / 2;
    const y0 = y - size / 2;
    mask.globalCompositeOperation = "destination-out";
    mask.drawImage(stampCanvas, x0, y0, size, size);
    mask.globalCompositeOperation = "source-over";
    mask.drawImage(rimCanvas, x0, y0, size, size);
  }

  function eraseTo(x, y) {
    if (!lastPointer) {
      drawStamp(x, y, random(35, 48));
      lastPointer = { x, y };
      return;
    }
    const dx = x - lastPointer.x;
    const dy = y - lastPointer.y;
    const distance = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(distance / 4));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const px = lerp(lastPointer.x, x, t);
      const py = lerp(lastPointer.y, y, t);
      drawStamp(px, py, 37 + Math.sin((px + py) * .035) * 4 + random(-2, 2));
    }
    lastPointer = { x, y };
  }

  function updateClearedMap() {
    sample.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    sample.drawImage(maskCanvas, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const data = sample.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
    let transparent = 0;
    for (let i = 3, pixel = 0; i < data.length; i += 4, pixel++) {
      const isClear = data[i] < 40;
      clearMap[pixel] = isClear ? 1 : 0;
      if (isClear) transparent++;
    }
    progress = transparent / (SAMPLE_SIZE * SAMPLE_SIZE);
    window.onFrostProgress?.(progress);
    if (!cleared && progress >= CLEAR_THRESHOLD) completeFrost();
  }

  function completeFrost() {
    if (cleared) return;
    cleared = true;
    maskCanvas.style.opacity = "0";
    maskCanvas.style.pointerEvents = "none";
    spawnCelebration();
    window.onFrostCleared?.();
  }

  // Pointer lifecycle and reactive wake
  function dismissHint() {
    if (hintDismissed) return;
    hintDismissed = true;
    hint.classList.add("is-hidden");
  }

  function beginWipe(event) {
    if (cleared || event.button > 0) return;
    event.preventDefault();
    dismissHint();
    maskCanvas.setPointerCapture?.(event.pointerId);
    const now = performance.now();
    const point = { x: event.clientX, y: event.clientY, time: now };
    pointer = { x: point.x, y: point.y, vx: 0, vy: 0, time: now };
    lastPointer = null;
    eraseTo(point.x, point.y);
    spawnDust(point.x, point.y, Math.round(random(20, 35)), 0, 0);
    lastDustAt = now;
    updateClearedMap();
    lastMeasure = now;
  }

  function moveWipe(event) {
    if (cleared) return;
    if (pointer) {
      event.preventDefault();
      const now = performance.now();
      const dt = Math.max(8, now - pointer.time);
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      pointer.vx = lerp(pointer.vx, (dx / dt) * 1000, .45);
      pointer.vy = lerp(pointer.vy, (dy / dt) * 1000, .45);
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.time = now;
      eraseTo(pointer.x, pointer.y);
      if (now - lastDustAt > 42) {
        spawnDust(pointer.x, pointer.y, Math.random() < .32 ? 3 : 2, pointer.vx, pointer.vy);
        lastDustAt = now;
      }
      if (now - lastMeasure >= 180) {
        updateClearedMap();
        lastMeasure = now;
      }
    }
  }

  function endWipe(event) {
    if (!pointer) return;
    if (maskCanvas.hasPointerCapture?.(event.pointerId)) maskCanvas.releasePointerCapture(event.pointerId);
    pointer = null;
    lastPointer = null;
    updateClearedMap();
  }

  function isClearedAt(x, y) {
    if (progress === 0 || x < 0 || y < 0 || x >= width || y >= height) return false;
    const sx = Math.min(SAMPLE_SIZE - 1, Math.floor((x / width) * SAMPLE_SIZE));
    const sy = Math.min(SAMPLE_SIZE - 1, Math.floor((y / height) * SAMPLE_SIZE));
    return clearMap[sy * SAMPLE_SIZE + sx] === 1;
  }

  // Lightweight specular sweep and particle rendering
  function drawShimmer(time) {
    if (reduceMotion || cleared) return;
    const phase = (time % 5000) / 5000;
    const center = lerp(-width * .45, width * 1.45, phase);
    const band = width * .42;
    shimmer.clearRect(0, 0, width, height);
    const gradient = shimmer.createLinearGradient(center - band, 0, center + band, height);
    gradient.addColorStop(0, "rgba(247,251,255,0)");
    gradient.addColorStop(.46, "rgba(247,251,255,0)");
    gradient.addColorStop(.5, "rgba(247,251,255,.10)");
    gradient.addColorStop(.54, "rgba(247,251,255,0)");
    gradient.addColorStop(1, "rgba(247,251,255,0)");
    shimmer.fillStyle = gradient;
    shimmer.fillRect(0, 0, width, height);
    shimmer.globalCompositeOperation = "destination-in";
    shimmer.drawImage(maskCanvas, 0, 0, width, height);
    shimmer.globalCompositeOperation = "source-over";
    live.drawImage(shimmerCanvas, 0, 0, width, height);
  }

  function drawParticles(time, dt) {
    const seconds = Math.min(dt / 1000, .04);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += seconds;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }

      if (p.kind === "ambient") {
        const wind = Math.sin(p.y * .006 + time * .00017) * 8 + Math.cos(p.x * .004 - time * .00011) * 4;
        p.vx += (wind - p.vx) * seconds * .22;
        p.vy += (Math.sin(p.x * .005 + time * .0002) * 3 - p.vy) * seconds * .12;
        if (pointer && !cleared) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 140 && distance > 1) {
            const influence = (1 - distance / 140) * seconds;
            p.vx += pointer.vx * influence * .055 + (-dy / distance) * influence * 42;
            p.vy += pointer.vy * influence * .055 + (dx / distance) * influence * 42;
          }
        }
      } else {
        const drag = p.kind === "celebration" ? .986 : .978;
        p.vx *= Math.pow(drag, seconds * 60);
        p.vy = p.vy * Math.pow(drag, seconds * 60) + (p.kind === "celebration" ? -4 : 20) * seconds;
        if (p.kind === "dust" && isClearedAt(p.x, p.y)) p.age += seconds * .9;
      }

      p.x += p.vx * seconds;
      p.y += p.vy * seconds;
      if (p.kind === "ambient") {
        if (p.x < -12) p.x = width + 10;
        else if (p.x > width + 12) p.x = -10;
        if (p.y < -12) p.y = height + 10;
        else if (p.y > height + 12) p.y = -10;
      }

      const fade = p.kind === "ambient" ? 1 : Math.min(1, (p.life - p.age) * 2.8);
      const twinkle = .45 + .55 * Math.sin(time * .001 * p.speed + p.phase) ** 2;
      const alpha = p.alpha * fade * twinkle;
      live.fillStyle = p.kind === "dust" ? `rgba(247,251,255,${alpha})` : `rgba(225,240,255,${alpha})`;
      live.beginPath();
      live.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      live.fill();
      if (p.kind !== "ambient" && p.size > 1.2 && alpha > .45) {
        live.strokeStyle = `rgba(247,251,255,${alpha * .55})`;
        live.lineWidth = .55;
        live.beginPath();
        live.moveTo(p.x - p.size * 1.8, p.y);
        live.lineTo(p.x + p.size * 1.8, p.y);
        live.moveTo(p.x, p.y - p.size * 1.8);
        live.lineTo(p.x, p.y + p.size * 1.8);
        live.stroke();
      }
    }
  }

  // Main animation loop
  function animate(time) {
    const dt = lastFrame ? time - lastFrame : 16;
    lastFrame = time;
    live.clearRect(0, 0, width, height);
    drawShimmer(time);
    drawParticles(time, dt);
    if (pointer && time - pointer.time > 90) {
      pointer.vx *= .88;
      pointer.vy *= .88;
    }
    requestAnimationFrame(animate);
  }

  makeBrushes();
  resize(false);
  maskCanvas.addEventListener("pointerdown", beginWipe, { passive: false });
  maskCanvas.addEventListener("pointermove", moveWipe, { passive: false });
  maskCanvas.addEventListener("pointerup", endWipe);
  maskCanvas.addEventListener("pointercancel", endWipe);
  maskCanvas.addEventListener("lostpointercapture", () => {
    pointer = null;
    lastPointer = null;
  });
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => resize(true));
  }, { passive: true });
  requestAnimationFrame(animate);
})();
