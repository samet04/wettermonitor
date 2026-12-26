/* Szene: illustrierter Himmel + Hügel, Sonne/Mond, Wolken, Regen/Schnee/Nebel/Blitz. */
(function () {
  const W = 1920, H = 1080;
  const $ = (s) => document.querySelector(s);
  const stage = $('#stage');
  const NS = 'http://www.w3.org/2000/svg';
  const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ───────── Farb-Helfer ───────── */
  const rgb = (h) => { h = h.replace('#', ''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const css = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
  const mixP = (A, B, t) => {
    const o = {};
    for (const k in A) o[k] = Array.isArray(A[k][0]) ? A[k].map((c, i) => mix(c, B[k][i], t)) : mix(A[k], B[k], t);
    return o;
  };
  const mk = (o) => ({
    top: rgb(o.top), mid: rgb(o.mid), bot: rgb(o.bot), ct: rgb(o.ct), cb: rgb(o.cb), halo: rgb(o.halo),
    h: o.h.map(rgb), fog: rgb(o.fog),
  });

  /* Paletten: Tag / Dämmerung / Nacht, jeweils klar und bedeckt */
  const PAL = {
    day: {
      clear: mk({ top: '#2c78dd', mid: '#68b0f0', bot: '#cde8fb', ct: '#ffffff', cb: '#d9e6f4', halo: '#fff2bf', fog: '#eef3f8',
        h: ['#c6b6e2', '#e3a9b9', '#9d8ac8', '#58a08a', '#2f7a62'] }),
      over: mk({ top: '#64788f', mid: '#8d9fb1', bot: '#bcc7d2', ct: '#e1e7ee', cb: '#a5b0bd', halo: '#e6edf5', fog: '#dfe6ed',
        h: ['#b7c0cb', '#a3afbb', '#8b9aa6', '#6c8780', '#4d6d66'] }),
    },
    twi: {
      clear: mk({ top: '#3b4399', mid: '#c0709f', bot: '#f7ae72', ct: '#ffe1d2', cb: '#c8a0c0', halo: '#ffb27a', fog: '#f1c9b8',
        h: ['#f0a99a', '#c9759b', '#8a5a9c', '#4d4a86', '#2c3068'] }),
      over: mk({ top: '#474a6a', mid: '#87738a', bot: '#c4a090', ct: '#c4b6c2', cb: '#7e7389', halo: '#d9b3a5', fog: '#b9a5ad',
        h: ['#a79aa8', '#8c7f98', '#6f6784', '#4d4f6f', '#363c58'] }),
    },
    night: {
      clear: mk({ top: '#070c26', mid: '#121d55', bot: '#2b3a88', ct: '#8b97c4', cb: '#3f4b84', halo: '#cfd8ff', fog: '#4a5890',
        h: ['#34459a', '#2a3787', '#212c72', '#171f58', '#0f1540'] }),
      over: mk({ top: '#0a101c', mid: '#141c2e', bot: '#222c40', ct: '#566074', cb: '#2a3242', halo: '#8fa0c8', fog: '#2f394d',
        h: ['#2a3347', '#232c3f', '#1c2536', '#151d2c', '#0e1521'] }),
    },
  };
  const BLACK = rgb('#06090f');

  /* ───────── Szenen-Definitionen ───────── */
  const SCENES = {
    clear:   { cloud: 2,  over: 0,    dark: 0,   fog: 0 },
    mostly:  { cloud: 4,  over: .12,  dark: 0,   fog: 0 },
    partly:  { cloud: 7,  over: .32,  dark: 0,   fog: 0 },
    cloudy:  { cloud: 11, over: .82,  dark: 0,   fog: .05 },
    fog:     { cloud: 3,  over: .72,  dark: 0,   fog: 1 },
    drizzle: { cloud: 10, over: .86,  dark: .05, fog: .2,  rain: 'drizzle' },
    rain:    { cloud: 12, over: .93,  dark: .2,  fog: .22, rain: 'rain' },
    heavy:   { cloud: 14, over: 1,    dark: .45, fog: .3,  rain: 'heavy' },
    snow:    { cloud: 10, over: .8,   dark: 0,   fog: .18, snow: 'snow' },
    thunder: { cloud: 14, over: 1,    dark: .6,  fog: .25, rain: 'thunder', thunder: true },
  };
  const RAIN = {
    drizzle: { n: 110, speed: 640,  len: [10, 18], a: .38, w: 1.2 },
    rain:    { n: 300, speed: 1040, len: [18, 30], a: .5,  w: 1.5 },
    heavy:   { n: 520, speed: 1340, len: [24, 40], a: .55, w: 1.8 },
    thunder: { n: 430, speed: 1240, len: [22, 36], a: .55, w: 1.7 },
  };

  /* ───────── Deterministischer Zufall ───────── */
  const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ───────── Sterne ───────── */
  (function stars() {
    const r = rng(7), g = $('#stars');
    let s = '';
    for (let i = 0; i < 130; i++) {
      const x = r() * W, y = Math.pow(r(), 1.5) * 640, rad = .6 + r() * 1.5;
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(2)}" style="--d:${(2 + r() * 4).toFixed(1)}s;--dl:${(-r() * 5).toFixed(1)}s"/>`;
    }
    g.innerHTML = s;
  })();

  /* ───────── Hügellandschaft ───────── */
  const LAYERS = [
    { base: 640, amp: 34, k: [.0021, .0057, .013], p: [1.2, 4.1, 2.3] },
    { base: 712, amp: 40, k: [.0027, .0063, .015], p: [3.0, 1.4, 5.2] },
    { base: 790, amp: 46, k: [.0023, .0071, .017], p: [5.3, 2.2, .7] },
    { base: 880, amp: 44, k: [.0031, .0083, .019], p: [.4, 3.6, 1.9] },
    { base: 972, amp: 38, k: [.0026, .0091, .021], p: [2.1, 5.0, 4.4] },
  ];
  const hillY = (L, x) => L.base + L.amp * (Math.sin(x * L.k[0] + L.p[0]) + .55 * Math.sin(x * L.k[1] + L.p[1]) + .25 * Math.sin(x * L.k[2] + L.p[2]));
  (function land() {
    const svg = $('#land'), r = rng(7);
    let out = `<defs><filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4"/><feColorMatrix type="saturate" values="0"/></filter>` +
      `<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--fogc)" stop-opacity=".55"/><stop offset=".38" style="stop-color:var(--fogc)" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="shade2" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>`;
    const cypress = (x, y, s, o) => `<path class="tree" opacity="${o}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})" d="M0 2C-4.5-2-6.5-16-3.2-32C-2-40-.8-46 0-52C.8-46 2-40 3.2-32C6.5-16 4.5-2 0 2Z"/>`;
    const bush = (x, y, s, o) => `<g class="tree" opacity="${o}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"><ellipse cx="0" cy="-7" rx="14" ry="9"/><ellipse cx="-9" cy="-4" rx="9" ry="6"/><ellipse cx="9" cy="-4" rx="10" ry="6.5"/></g>`;
    const house = (x, y, s) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"><rect class="house" x="-11" y="-14" width="22" height="14"/>` +
      `<path class="roof" d="M-14 -14L0 -25L14 -14Z"/><rect class="win" x="-6" y="-10" width="4" height="5"/><rect class="win" x="2" y="-10" width="4" height="5"/></g>`;
    const fade = [.35, .55, .75, .9, 1];
    LAYERS.forEach((L, i) => {
      const top = [];
      for (let x = -16; x <= W + 16; x += 12) top.push(`${x} ${hillY(L, x).toFixed(1)}`);
      const ridge = 'M' + top.join(' L');
      out += `<path class="hill h${i + 1}" d="${ridge} L${W + 16} ${H} L-16 ${H} Z"/>`;
      out += `<path d="${ridge} L${W + 16} ${H} L-16 ${H} Z" fill="url(#haze)" opacity="${(1 - i * .2).toFixed(2)}"/>`;
      out += `<path d="${ridge}" fill="none" stroke="var(--fogc)" stroke-opacity="${(.34 - i * .05).toFixed(2)}" stroke-width="2.2"/>`;
      // Felder: feine Konturlinien, die dem Hang folgen
      if (i >= 1 && i <= 3) {
        for (let k = 1; k <= 3; k++) {
          const off = (10 + k * 15 + i * 4);
          let d = '';
          for (let x = -16; x <= W + 16; x += 24) d += (d ? ' L' : 'M') + x + ' ' + (hillY(L, x) + off).toFixed(1);
          out += `<path d="${d}" fill="none" stroke="#000" stroke-opacity="${(.045 + i * .008).toFixed(3)}" stroke-width="${(1.6 + i * .5).toFixed(1)}"/>`;
        }
      }
      // Bäume, Büsche und Häuser – immer auf dem Kamm der Ebene, nie von der nächsten Ebene verdeckt
      if (i >= 1 && i <= 3) {
        const nxt = LAYERS[i + 1], o = fade[i] * .9, sc = .8 + i * .22;
        const free = (x, h) => !nxt || hillY(nxt, x) > hillY(L, x) + 6;
        const groups = i === 1 ? 4 : i === 2 ? 5 : 3;
        for (let g = 0; g < groups; g++) {
          const gx = 140 + r() * (W - 280);
          if (!free(gx, 0)) continue;
          const n = 2 + Math.floor(r() * 3), dir = r() < .5 ? -1 : 1;
          for (let t = 0; t < n; t++) {
            const x = gx + dir * t * 15 * sc, y = hillY(L, x) + 3;
            if (!free(x, 0)) continue;
            out += cypress(x, y, sc * (.85 + r() * .4), o.toFixed(2));
          }
        }
        for (let t = 0; t < (i === 3 ? 3 : 4); t++) { const x = 80 + r() * (W - 160); if (free(x, 0)) out += bush(x, hillY(L, x) + 4, sc * (.8 + r() * .5), o.toFixed(2)); }
        if (i <= 2) for (let t = 0; t < 2; t++) {
          const x = 260 + r() * (W - 520); if (!free(x, 0)) continue;
          const y = hillY(L, x) + 2;
          out += house(x, y, sc * 1.05) + cypress(x + 26 * sc, y + 1, sc * .9, o.toFixed(2)) + cypress(x - 24 * sc, y + 1, sc * .75, o.toFixed(2));
        }
      }
    });
    out += `<rect x="0" y="780" width="${W}" height="300" fill="url(#shade2)"/>`;
    out += `<rect class="grain" x="0" y="600" width="${W}" height="480" filter="url(#grain)"/>`;
    svg.innerHTML = out;
  })();

  /* ───────── Sonne & Mond ───────── */
  const sunEl = $('#sun'), moonEl = $('#moon');
  (function buildSun() {
    let rays = '';
    for (let i = 0; i < 16; i++) {
      const a = i * 22.5, len = i % 2 ? 150 : 210;
      rays += `<path d="M-9 -66L0 ${-len}L9 -66Z" transform="rotate(${a})" fill="url(#sunray)" opacity="${i % 2 ? .22 : .32}"/>`;
    }
    sunEl.innerHTML = `<svg viewBox="0 0 360 360"><defs>
      <radialGradient id="sunhalo"><stop offset="0" style="stop-color:var(--halo);stop-opacity:.95"/><stop offset=".35" style="stop-color:var(--halo);stop-opacity:.4"/><stop offset="1" style="stop-color:var(--halo);stop-opacity:0"/></radialGradient>
      <linearGradient id="sunray" x1="0" y1="0" x2="0" y2="-1"><stop offset="0" style="stop-color:var(--halo);stop-opacity:.8"/><stop offset="1" style="stop-color:var(--halo);stop-opacity:0"/></linearGradient>
      <radialGradient id="sundisc" cx="38%" cy="34%" r="80%"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" style="stop-color:var(--sun-core)"/><stop offset="1" stop-color="#ff9a2a"/></radialGradient>
    </defs>
    <circle class="sun-halo" cx="180" cy="180" r="180" fill="url(#sunhalo)"/>
    <g class="sun-rays" transform="translate(180 180)">${rays}</g>
    <circle class="sun-disc" cx="180" cy="180" r="62" fill="url(#sundisc)"/></svg>`;
  })();

  function moonSVG(phase) {
    // phase 0..1 (0 = Neumond, .5 = Vollmond); Nordhalbkugel: zunehmend = rechts beleuchtet
    const r = 56, cx = 180, cy = 180, c = Math.cos(2 * Math.PI * phase), rx = Math.abs(c) * r;
    let lit;
    if (phase < .5) lit = `M${cx} ${cy - r}A${r} ${r} 0 0 1 ${cx} ${cy + r}A${rx.toFixed(2)} ${r} 0 0 ${c > 0 ? 0 : 1} ${cx} ${cy - r}Z`;
    else lit = `M${cx} ${cy - r}A${r} ${r} 0 0 0 ${cx} ${cy + r}A${rx.toFixed(2)} ${r} 0 0 ${c > 0 ? 1 : 0} ${cx} ${cy - r}Z`;
    return `<svg viewBox="0 0 360 360"><defs>
      <radialGradient id="moonhalo"><stop offset="0" style="stop-color:var(--halo);stop-opacity:.55"/><stop offset=".4" style="stop-color:var(--halo);stop-opacity:.16"/><stop offset="1" style="stop-color:var(--halo);stop-opacity:0"/></radialGradient>
      <radialGradient id="moonlit" cx="40%" cy="35%" r="85%"><stop offset="0" stop-color="#fffef2"/><stop offset="1" stop-color="#d6daf0"/></radialGradient>
    </defs>
    <circle class="moon-halo" cx="180" cy="180" r="180" fill="url(#moonhalo)"/>
    <g class="moon-body"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#2a3470" opacity=".7"/>
    <path d="${lit}" fill="url(#moonlit)"/>
    <g fill="#aab0d0" opacity=".28"><circle cx="165" cy="165" r="9"/><circle cx="196" cy="198" r="6"/><circle cx="178" cy="214" r="4.5"/></g></g></svg>`;
  }
  let moonPhaseShown = -1;

  const arc = (p) => [140 + p * 1640, 690 - Math.sin(Math.PI * p) * 520];
  const placed = {};
  // Erste Platzierung ohne Übergang; große Sprünge (Vorschau) gleiten in ~3 s, die normale Tagesbewegung läuft linear.
  function place(el, x, y) {
    const prev = placed[el.id];
    const tf = `translate(${(x - 180).toFixed(0)}px,${(y - 180).toFixed(0)}px)`;
    if (!prev) {
      el.style.transition = 'none'; el.style.transform = tf; void el.offsetWidth; el.style.transition = '';
    } else {
      el.style.transition = Math.hypot(prev[0] - x, prev[1] - y) > 200 ? 'opacity 4s, transform 3.2s ease-in-out' : '';
      el.style.transform = tf;
    }
    placed[el.id] = [x, y];
  }

  /* ───────── Wolken ───────── */
  const cloudsEl = $('#clouds');
  let cloudKey = '';
  function cloudSVG(r) {
    // Wolke aus überlappenden Kreisen auf flacher Basis – ein durchgehender Verlauf (userSpaceOnUse)
    const circles = [];
    const n = 5 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n, x = 26 + t * 148 + (r() - .5) * 10;
      const rad = 17 + Math.sin(t * Math.PI) * (16 + r() * 9);
      circles.push(`<circle cx="${x.toFixed(1)}" cy="${(66 - rad * .55).toFixed(1)}" r="${rad.toFixed(1)}"/>`);
    }
    return `<svg viewBox="0 0 200 100"><g fill="url(#cg)"><rect x="18" y="56" width="164" height="26" rx="13"/>${circles.join('')}</g></svg>`;
  }
  function buildClouds(sceneId, windKmh) {
    const sc = SCENES[sceneId] || SCENES.clear;
    const r = rng(11 + sceneId.length * 13);
    const wind = .6 + clamp(windKmh / 30, 0, 2);
    let html = '';
    for (let i = 0; i < sc.cloud; i++) {
      const big = sceneId === 'clear' ? 300 + r() * 120 : 420 + r() * 520;
      const y = (sceneId === 'clear' ? 80 + r() * 260 : -10 + r() * 440) | 0;
      const dur = (170 + r() * 170) / wind * (700 / big) * 1.2;
      const dl = -r() * dur;
      const op = (.82 + r() * .18) * (sceneId === 'clear' ? .9 : 1);
      html += `<div class="cloud" style="width:${big | 0}px;--w:${big | 0}px;--dur:${dur.toFixed(0)}s;--dl:${dl.toFixed(0)}s;top:${y}px;opacity:${op.toFixed(2)}">${cloudSVG(r)}</div>`;
    }
    return html;
  }
  function setClouds(sceneId, windKmh, instant) {
    const key = sceneId + ':' + (windKmh < 12 ? 0 : windKmh < 28 ? 1 : 2);
    if (key === cloudKey) return;
    const first = !cloudKey;
    cloudKey = key;
    const apply = () => { cloudsEl.innerHTML = buildClouds(sceneId, windKmh); cloudsEl.style.opacity = 1; };
    if (first || instant) return apply();
    cloudsEl.style.opacity = 0;
    setTimeout(apply, 1200);
  }

  /* ───────── Partikel-Effekte (Canvas) ───────── */
  const cv = $('#fx'), ctx = cv.getContext('2d');
  const fx = { level: 0, forced: false, rain: null, snow: null, thunder: false, tilt: 0, night: 0, clearSky: false, lite: false, scale: 1 };
  const drops = [], flakes = [], splashes = [];
  let bolt = null, nextBolt = 3, nextStar = 6, star = null, flashEl = $('#flash');

  // Auflösung der Partikel-Fläche: nie mehr als nötig. Handys/Tablets zeichneten vorher bis 3840×2160 –
  // das kostet viel Rechenleistung und Grafikspeicher (mobile Browser beenden den Tab dann einfach).
  const RMAX = [2, 1.5, 1, .75];          // Hoch · Ausgewogen · Sparsam · Minimal
  let lastS = 1;
  function resizeCanvas(s) {
    lastS = s;
    const mob = document.documentElement.classList.contains('mob') || matchMedia('(pointer: coarse)').matches;
    const r = Math.min(clamp(s * (window.devicePixelRatio || 1), .5, 2), RMAX[fx.level] || 2, mob ? .85 : 2);
    cv.width = Math.round(W * r); cv.height = Math.round(H * r);
    ctx.setTransform(r, 0, 0, r, 0, 0);
  }

  const gy = () => 760 + Math.random() * 300;
  function newDrop(cfg, anywhere) {
    const z = .55 + Math.random() * .45;
    return {
      x: Math.random() * (W + 400) - 200, y: anywhere ? Math.random() * H : -40 - Math.random() * 200, z,
      len: (cfg.len[0] + Math.random() * (cfg.len[1] - cfg.len[0])) * z, g: gy(),
      v: cfg.speed * (.8 + z * .3),
    };
  }
  function newFlake(anywhere, big) {
    const z = Math.random();
    return {
      x: Math.random() * (W + 200) - 100, y: anywhere ? Math.random() * H : -20, r: 1.3 + z * z * (big ? 4.6 : 3.6),
      v: 40 + z * 90, ph: Math.random() * 6.28, sw: 12 + Math.random() * 28, z,
    };
  }

  function drawBolt(b, a) {
    const stroke = (lw, col) => {
      ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const p of b.paths) { ctx.beginPath(); p.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]))); ctx.stroke(); }
    };
    stroke(14, `rgba(150,170,255,${.18 * a})`);
    stroke(6, `rgba(200,215,255,${.45 * a})`);
    stroke(2.4, `rgba(255,255,255,${.95 * a})`);
  }
  function makeBolt() {
    const x0 = 200 + Math.random() * (W - 400);
    const gen = (x, y, yEnd, spread) => {
      const pts = [[x, y]];
      while (y < yEnd) { y += 26 + Math.random() * 40; x += (Math.random() - .5) * spread; pts.push([x, y]); }
      return pts;
    };
    const main = gen(x0, 40, 700 + Math.random() * 200, 90);
    const paths = [main];
    for (let i = 0; i < 2; i++) {
      const s = main[2 + Math.floor(Math.random() * (main.length - 4))];
      paths.push(gen(s[0], s[1], s[1] + 150 + Math.random() * 150, 110));
    }
    return { paths, life: .32, t: 0 };
  }

  let last = 0, frames = 0, acc = 0, liteChecked = false;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }      // Tab im Hintergrund: nichts zeichnen
    if (fx.level >= 3) { if (!fx.cleared) { ctx.clearRect(0, 0, W, H); fx.cleared = true; } last = ts; return; }   // Minimal: keine Partikel
    fx.cleared = false;
    if (fx.level === 2 && ts - last < 30) return;                                                              // Sparsam: ca. 30 Bilder/s
    const dt = Math.min(.05, (ts - last) / 1000 || .016); last = ts;
    // Leistungs-Fallback für schwache Geräte
    if (!liteChecked && ts > 3000) {
      acc += dt; frames++;
      if (frames > 150) {
        liteChecked = true;
        if (acc / frames > .034) { fx.lite = true; document.documentElement.classList.add('lite'); }
      }
    }
    ctx.clearRect(0, 0, W, H);
    const k = fx.level === 2 ? .3 : fx.lite || fx.forced || fx.level === 1 || REDUCED ? .5 : 1;

    // Regen
    const rc = fx.rain ? RAIN[fx.rain] : null;
    const target = rc ? Math.round(rc.n * k) : 0;
    while (drops.length < target) drops.push(newDrop(rc, drops.length < target * .9 ? true : false));
    if (drops.length > target) drops.length = Math.max(target, drops.length - 12);
    if (rc && drops.length) {
      ctx.lineCap = 'round';
      const tilt = fx.tilt;
      for (const d of drops) {
        d.y += d.v * dt; d.x += d.v * tilt * dt;
        if (d.y > d.g) {
          if (splashes.length < 70 && Math.random() < .35) splashes.push({ x: d.x, y: d.g, t: 0, z: d.z });
          Object.assign(d, newDrop(rc, false));
        }
        ctx.strokeStyle = `rgba(200,222,255,${(rc.a * d.z).toFixed(2)})`;
        ctx.lineWidth = rc.w * d.z;
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.len * tilt, d.y - d.len); ctx.stroke();
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i]; s.t += dt * 2.6;
        if (s.t >= 1) { splashes.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(215,232,255,${(.45 * (1 - s.t) * s.z).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, 3 + s.t * 11, 1 + s.t * 3.4, 0, 0, 6.283); ctx.stroke();
      }
    } else if (!rc) splashes.length = 0;

    // Schnee
    const sn = fx.snow ? Math.round((fx.snow === 'heavy' ? 420 : 240) * k) : 0;
    while (flakes.length < sn) flakes.push(newFlake(flakes.length < sn * .9, fx.snow === 'heavy'));
    if (flakes.length > sn) flakes.length = Math.max(sn, flakes.length - 6);
    if (flakes.length) {
      for (const f of flakes) {
        f.y += f.v * dt; f.ph += dt * (.6 + f.z);
        f.x += (Math.sin(f.ph) * f.sw + fx.tilt * 260) * dt;
        if (f.y > H + 10 || f.x > W + 100 || f.x < -100) Object.assign(f, newFlake(false, fx.snow === 'heavy'));
        ctx.fillStyle = `rgba(255,255,255,${(.5 + f.z * .45).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
      }
    }

    // Gewitter
    if (fx.thunder && !REDUCED) {
      nextBolt -= dt;
      if (nextBolt <= 0) {
        bolt = makeBolt(); nextBolt = 4 + Math.random() * 8;
        flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go');
      }
    }
    if (bolt) {
      bolt.t += dt;
      const a = bolt.t < .08 ? 1 : bolt.t < .14 ? .2 : bolt.t < .2 ? .9 : 1 - (bolt.t - .2) / .12;
      if (bolt.t > bolt.life) bolt = null; else drawBolt(bolt, clamp(a));
    }

    // Sternschnuppe (klare Nacht)
    if (fx.night > .6 && fx.clearSky && !REDUCED) {
      nextStar -= dt;
      if (nextStar <= 0 && !star) { star = { x: 300 + Math.random() * 1000, y: 40 + Math.random() * 220, t: 0 }; nextStar = 14 + Math.random() * 25; }
    }
    if (star) {
      star.t += dt / .9;
      if (star.t >= 1) star = null;
      else {
        const x = star.x + star.t * 380, y = star.y + star.t * 170, a = Math.sin(star.t * Math.PI);
        const g = ctx.createLinearGradient(x, y, x - 140, y - 62);
        g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 140, y - 62); ctx.stroke();
      }
    }
  }
  requestAnimationFrame(loop);

  /* ───────── Skalierung auf das Fenster (immer 16:9) ───────── */
  // Am PC/Fernseher passt die Bedienoberfläche ganz ins Fenster (16:9, „contain“). Der Himmel samt Landschaft
  // wird zusätzlich so weit vergrößert, dass er das ganze Fenster füllt – keine schwarzen Ränder,
  // z. B. in einem iframe oder auf 4:3- und 21:9-Bildschirmen.
  const SCENE_IDS = ['sky', 'stars', 'celestial', 'ceiling', 'clouds', 'land', 'fog', 'fx', 'flash', 'shade'];
  function sceneWrap() {
    let bg = document.getElementById('scene-bg');
    if (bg) return bg;
    bg = document.createElement('div'); bg.id = 'scene-bg';
    stage.insertBefore(bg, stage.firstChild);
    SCENE_IDS.forEach((id) => { const e = document.getElementById(id); if (e && e.parentNode === stage) bg.appendChild(e); });
    return bg;
  }
  function fit() {
    const mob = document.documentElement.classList.contains('mob');
    const w = document.documentElement.clientWidth || window.innerWidth, h = document.documentElement.clientHeight || window.innerHeight;
    const contain = Math.min(w / W, h / H), cover = Math.max(w / W, h / H);
    const s = mob ? cover : contain;
    stage.style.setProperty('--s', s);
    if (!mob) { sceneWrap(); stage.style.setProperty('--k', (cover / contain).toFixed(4)); }
    resizeCanvas(mob ? s : cover);
  }
  window.addEventListener('resize', fit);
  fit();

  /* ───────── Haupt-Update ───────── */
  function update(o) {
    const sc = SCENES[o.sceneId] || SCENES.clear;
    const t = o.minutes, sr = o.sunrise, ss = o.sunset;

    // Tageslicht (0 = Nacht, 1 = Tag) und Dämmerungsanteil
    const d = smooth(sr - 25, sr + 50, t) * (1 - smooth(ss - 50, ss + 25, t));
    const bell = (c, w) => { const x = clamp(1 - Math.abs(t - c) / w); return x * x * (3 - 2 * x); };
    const tw = Math.max(bell(sr + 12, 50), bell(ss - 12, 50));

    // Palette zusammenmischen
    const over = sc.over;
    const dayP = mixP(PAL.day.clear, PAL.day.over, over);
    const twiP = mixP(PAL.twi.clear, PAL.twi.over, over);
    const nightP = mixP(PAL.night.clear, PAL.night.over, over);
    let p = mixP(nightP, dayP, d);
    p = mixP(p, twiP, tw * .92);

    const dark = sc.dark;
    let hills = p.h.map((c, i) => mix(c, BLACK, dark * .16 * (i * .3 + .5)));
    if (sc.snow) {
      const snowCol = mix(rgb('#5b6a88'), rgb('#f3f6fb'), clamp(d + tw * .4));
      hills = hills.map((c, i) => mix(c, mix(snowCol, c, i * .06), .82));
    }
    const st = stage.style;
    st.setProperty('--sky-top', css(mix(p.top, BLACK, dark * .5)));
    st.setProperty('--sky-mid', css(mix(p.mid, BLACK, dark * .42)));
    st.setProperty('--sky-bot', css(mix(p.bot, BLACK, dark * .34)));
    st.setProperty('--cloud-top', css(mix(p.ct, BLACK, dark * .5)));
    st.setProperty('--cloud-bot', css(mix(p.cb, BLACK, dark * .55)));
    hills.forEach((c, i) => st.setProperty('--h' + (i + 1), css(c)));
    st.setProperty('--halo', css(p.halo));
    st.setProperty('--sun-core', css(mix(rgb('#ffd84a'), rgb('#ff8a3c'), tw)));
    st.setProperty('--fogc', css(p.fog));
    st.setProperty('--tree', css(mix(hills[4], BLACK, .22)));
    st.setProperty('--night', (1 - d).toFixed(2));
    st.setProperty('--star-o', ((1 - d) * (1 - over * .95)).toFixed(2));
    st.setProperty('--fog-o', clamp(sc.fog).toFixed(2));
    $('#ceiling').style.opacity = clamp(dark * 1.25).toFixed(2);

    // Sonne / Mond
    const pSun = (t - sr) / (ss - sr);
    const [sx, sy] = arc(clamp(pSun, -.05, 1.05));
    place(sunEl, sx, sy);
    sunEl.style.opacity = clamp(d * 1.2 + tw * .7).toFixed(2);
    st.setProperty('--disc-o', Math.pow(1 - over, 2).toFixed(2));
    st.setProperty('--rays-o', Math.pow(1 - over, 1.5).toFixed(2));
    st.setProperty('--halo-o', (1 - .5 * over).toFixed(2));
    st.setProperty('--mdisc-o', Math.pow(1 - over, 2).toFixed(2));
    st.setProperty('--mhalo-o', (1 - .75 * over).toFixed(2));
    const nightLen = 1440 - (ss - sr);
    const tn = t >= ss ? t - ss : t + 1440 - ss;
    const [mx, my] = arc(clamp(tn / nightLen, -.05, 1.05));
    place(moonEl, mx, my);
    moonEl.style.opacity = Math.pow(1 - d, 1.3).toFixed(2);
    const mp = Math.round((o.moonPhase || 0) * 40) / 40;
    if (mp !== moonPhaseShown) { moonPhaseShown = mp; moonEl.innerHTML = moonSVG(mp); }

    // Wolken
    setClouds(o.sceneId, o.windKmh || 0, o.instant);

    // Effekte
    fx.rain = sc.rain || null;
    fx.snow = sc.snow ? (o.heavy ? 'heavy' : 'snow') : null;
    fx.thunder = !!sc.thunder;
    fx.night = 1 - d;
    fx.clearSky = over < .4;
    const dir = ((o.windDir || 0) * Math.PI) / 180;
    fx.tilt = clamp(-Math.sin(dir) * clamp((o.windKmh || 0) / 55, 0, 1) * .55, -.5, .5);
  }

  function strike() {   // löst sofort einen Blitz aus (zum Testen / Vorführen)
    bolt = makeBolt(); flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go');
  }
  function setReduced(b) {   // manuell reduzierte Animationen (weniger Partikel, keine Unschärfe)
    fx.forced = !!b;
    document.documentElement.classList.toggle('lite', fx.forced || fx.lite);
  }
  function setPerf(level) {   // 0 Hoch · 1 Ausgewogen · 2 Sparsam · 3 Minimal
    fx.level = level = Math.max(0, Math.min(3, level | 0));
    const h = document.documentElement.classList;
    [1, 2, 3].forEach((n) => h.toggle('perf-' + n, level >= n));
    h.toggle('lite', level >= 1 || fx.lite);
    fx.forced = level >= 1;
    resizeCanvas(lastS);
  }
  /* Letzten Himmel merken und beim Seitenwechsel sofort wieder zeigen (kein Aufblitzen von „sonnig“) */
  const SKY_KEY = 'wm-sky', nowMin = () => Date.now() / 60000;
  function remember(o) {
    try { localStorage.setItem(SKY_KEY, JSON.stringify({ o: { ...o, instant: false }, d: o.minutes - nowMin(), at: Date.now() })); } catch (e) {}
  }
  let restored = false;
  function restore() {
    try {
      const v = JSON.parse(localStorage.getItem(SKY_KEY) || 'null');
      if (!v || !v.o || Date.now() - v.at > 6 * 3600e3) return;
      const o = { ...v.o, instant: true, minutes: (((nowMin() + v.d) % 1440) + 1440) % 1440 };
      const tr = stage.style.transition; stage.style.transition = 'none';
      update(o); restored = true; void stage.offsetWidth;
      requestAnimationFrame(() => requestAnimationFrame(() => { stage.style.transition = tr; }));
    } catch (e) {}
  }
  const updateRemember = (o) => { if (o.boot) { if (!restored) update(o); return; } update(o); remember(o); };
  restore();
  window.Scene = { update: updateRemember, SCENES, strike, setReduced, setPerf };
})();
