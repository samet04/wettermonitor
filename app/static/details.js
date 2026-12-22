/* Detailansichten: Kachel wächst fließend zum Panel, beim Schließen formt sie sich zurück. */
(function () {
  const $ = (s) => document.querySelector(s);
  const stage = $('#stage'), ui = $('#ui');
  const A = () => window.WXApp;
  const EASE = 'cubic-bezier(.22,.8,.22,1)';
  const FULL = { x: 72, y: 150, w: 1776, h: 858 };
  const CLOSE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const DROP = '<svg viewBox="0 0 24 24" fill="#7cc4ff"><path d="M12 2.5C12 2.5 5 10.6 5 15.2a7 7 0 0 0 14 0C19 10.6 12 2.5 12 2.5z"/></svg>';

  /* ───────── Aufklapp-Engine (FLIP mit Web Animations API) ───────── */
  const MOB = () => document.documentElement.classList.contains('mob');
  const EX = { open: false, closing: false, panel: null, src: null, sel: '', glass: false };

  function rectIn(el) {
    const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect(), k = s.width / 1920;
    return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
  }
  const css = (r, br) => ({ left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', borderRadius: br });

  function open(src, sel, html, opts) {
    if (EX.open || !src) return;
    opts = opts || {};
    EX.open = true; EX.closing = false; EX.src = src; EX.sel = sel; EX.glass = !!opts.glass;
    if (MOB()) return openMob(html, opts);
    const from = rectIn(src);
    const panel = document.createElement('div');
    panel.className = 'expand';
    Object.assign(panel.style, css(from, '30px'));
    panel.innerHTML = '<div class="ex-clone"></div><div class="ex-body">' + html + '</div>' +
      '<button class="ex-close icon-btn" aria-label="Schließen">' + CLOSE_SVG + '</button>';
    const clone = panel.firstChild, body = panel.querySelector('.ex-body'), x = panel.querySelector('.ex-close');
    if (opts.glass) {   // Abbild der Kachel, damit der Start nahtlos aussieht
      const c = src.cloneNode(true);
      c.removeAttribute('id'); c.querySelectorAll('.lg-bg').forEach((n) => n.remove()); c.style.cssText = 'position:absolute;left:0;top:0;margin:0;visibility:visible;width:' + from.w + 'px;height:' + from.h + 'px';
      clone.appendChild(c);
      src.style.visibility = 'hidden';
    }
    ui.appendChild(panel);
    ui.classList.add('exp-open');
    EX.panel = panel;
    x.onclick = close;

    const dur = 640;
    const geo = panel.animate([css(from, '30px'), css(FULL, '40px')], { duration: dur, easing: EASE, fill: 'forwards' });
    clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'linear', fill: 'forwards' });
    if (!opts.glass) panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out', fill: 'backwards' });
    const fadeIn = { duration: 420, delay: 300, easing: 'ease-out', fill: 'both' };
    body.animate([{ opacity: 0 }, { opacity: 1 }], fadeIn);
    x.animate([{ opacity: 0 }, { opacity: .9 }], fadeIn);
    setTimeout(() => body.classList.add('in'), 340);   // startet Linien-/Balken-/Zeiger-Animationen
    geo.finished.then(() => { Object.assign(panel.style, css(FULL, '40px')); geo.cancel(); }).catch(() => {});
    if (opts.after) opts.after(panel);
  }

  /* Handy: kein Wachsen aus der Kachel (Bühnen-Koordinaten gibt es dort nicht), sondern Vollbild-Ebene, die hochgleitet */
  function openMob(html, opts) {
    EX.glass = false;
    const panel = document.createElement('div');
    panel.className = 'expand ex-mob';
    panel.innerHTML = '<div class="ex-body">' + html + '</div><button class="ex-close icon-btn" aria-label="Schließen">' + CLOSE_SVG + '</button>';
    const body = panel.querySelector('.ex-body'), x = panel.querySelector('.ex-close');
    document.body.appendChild(panel);   // außerhalb von #ui, damit Dock & Radar-Knöpfe nicht darüber liegen
    ui.classList.add('exp-open');
    EX.panel = panel;
    x.onclick = close;
    panel.animate([{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE });
    setTimeout(() => body.classList.add('in'), 200);
    if (opts.after) opts.after(panel);
  }

  function close() {
    if (!EX.open || EX.closing) return;
    EX.closing = true;
    if (EX.panel && EX.panel.classList.contains('ex-mob')) {
      const panel = EX.panel;
      ui.classList.remove('exp-open');
      const done = () => { panel.remove(); EX.open = EX.closing = false; EX.panel = EX.src = null; };
      panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(40px)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' }).finished.then(done).catch(done);
      return;
    }
    const panel = EX.panel;
    let src = EX.src;
    if (!document.body.contains(src) && EX.sel) src = document.querySelector(EX.sel) || src;   // Kachel wurde neu gezeichnet
    const to = document.body.contains(src) ? rectIn(src) : FULL;
    const body = panel.querySelector('.ex-body'), clone = panel.firstChild, x = panel.querySelector('.ex-close');
    ui.classList.remove('exp-open');
    const dur = 560;
    body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear', fill: 'both' });
    x.animate([{ opacity: .9 }, { opacity: 0 }], { duration: 160, fill: 'both' });
    clone.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: dur - 300, easing: 'linear', fill: 'both' });
    if (!EX.glass) panel.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: dur - 240, fill: 'both' });
    const geo = panel.animate([css(FULL, '40px'), css(to, '30px')], { duration: dur, easing: EASE, fill: 'forwards' });
    const done = () => {
      if (EX.glass) src.style.visibility = '';
      panel.remove();
      EX.open = EX.closing = false; EX.panel = EX.src = null;
    };
    geo.finished.then(done).catch(done);
  }

  /* ───────── Hilfen ───────── */
  const esc = (s) => A().esc(s);
  const pad2 = (n) => String(n).padStart(2, '0');
  const num = (v, d) => (v === null || v === undefined || isNaN(v) ? null : +v);
  const f1 = (v) => (v === null ? '–' : (Math.round(v * 10) / 10).toFixed(1).replace('.', (window.WM_DEC || ',')));
  const embed = (kind, night, x, y, s) => {
    const inner = window.WX.icon(kind, night).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    return '<g class="ic"><svg x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '" viewBox="0 0 120 120">' + inner + '</svg></g>';
  };
  const smoothPath = (pts) => {
    if (pts.length < 2) return '';
    let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ',' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ',' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  };
  const PREC_PRIO = (c) => (c >= 95 ? 6 : [71, 73, 75, 77, 85, 86].includes(c) ? 5 : [65, 67, 82].includes(c) ? 4 : [61, 63, 66, 80, 81].includes(c) ? 3 : c >= 51 && c <= 57 ? 2 : 0);
  function repCode(sub) {
    let best = null, p = 0;
    sub.forEach((h) => { const q = PREC_PRIO(h.code); if (q > p) { p = q; best = h.code; } });
    if (best !== null) return best;
    const fog = sub.find((h) => h.code === 45 || h.code === 48);
    if (fog && sub.filter((h) => h.code === 45 || h.code === 48).length > sub.length / 2) return fog.code;
    const sorted = sub.map((h) => (h.code > 3 ? 3 : h.code)).sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }

  /* ───────── Diagramm ───────── */
  function chart(hrs, o) {
    if (MOB()) o = Object.assign({}, o, { w: 760, h: o.icons ? 360 : 420 });   // Handy: schmaler zeichnen, Schrift wird per CSS größer
    const W = o.w, H = o.h, pl = o.pl == null ? 54 : o.pl, pr = 24, labelH = 30;
    const n = hrs.length, step = (W - pl - pr) / (n - 1);
    const xs = (i) => pl + i * step;
    const hasL = !!(o.lines && o.lines.length), hasB = !!(o.bars && o.bars.length);
    const bandH = hasL && hasB ? (o.bandH || 70) : 0;
    const topT = 10 + (o.icons ? 66 : 0) + (hasL && o.labels ? 26 : 8);
    const lineB = H - labelH - (bandH ? bandH + 16 : 6);
    const barT = hasL ? H - labelH - bandH : topT, barB = H - labelH;
    let lo = o.yMin, hi = o.yMax;
    if (hasL && (lo === undefined || hi === undefined)) {
      const vals = o.lines.flatMap((l) => hrs.map((h) => l.get(h)).filter((v) => v !== null));
      lo = lo === undefined ? Math.floor(Math.min(...vals) - 1) : lo;
      hi = hi === undefined ? Math.ceil(Math.max(...vals) + 1) : hi;
      if (hi - lo < 4) { hi += 2; lo -= 2; }
    }
    const ys = (v) => lineB - ((v - lo) / (hi - lo)) * (lineB - topT);
    const id = 'g' + Math.random().toString(36).slice(2, 7);
    let s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><defs>';
    (o.lines || []).forEach((l, k) => {
      if (l.fill) s += '<linearGradient id="' + id + k + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + l.color + '" stop-opacity=".38"/><stop offset="1" stop-color="' + l.color + '" stop-opacity="0"/></linearGradient>';
    });
    s += '<linearGradient id="' + id + 'b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fdcff"/><stop offset="1" stop-color="#2f7dff"/></linearGradient></defs>';
    // Gitter
    if (hasL) {
      for (let k = 0; k <= 2; k++) {
        const v = lo + ((hi - lo) * k) / 2, y = ys(v);
        s += '<line class="gl" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '"/><text class="ax" x="' + (pl - 12) + '" y="' + (y + 6) + '" text-anchor="end">' + (o.fmtY ? o.fmtY(v) : Math.round(v)) + '</text>';
      }
    }
    if (o.pre) s += o.pre({ xs, ys, lo, hi, pl, pr, W, topT, lineB });
    // Mitternacht & Beschriftung
    hrs.forEach((h, i) => {
      if (h.h === 0 && i > 0) s += '<line class="md" x1="' + xs(i) + '" x2="' + xs(i) + '" y1="' + (topT - 8) + '" y2="' + (H - labelH) + '"/><text class="ax" x="' + (xs(i) + 8) + '" y="' + (H - labelH + 2 - (hasB && !hasL ? barB - barT : 0)) + '" style="display:none"></text>';
      if (h.h % (o.xEvery || 3) === 0) s += '<text class="ax" x="' + xs(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + (h.h === 0 && o.dayLabels ? o.dayLabels(h) : pad2(h.h)) + '</text>';
    });
    // Balken
    if (hasB) {
      o.bars.forEach((b, k) => {
        const bw = Math.max(5, step * (b.w || .62));
        hrs.forEach((h, i) => {
          const v = b.get(h); if (v === null || v <= 0) return;
          const bh = Math.max(3, Math.min(1, v / b.max) * (barB - barT));
          s += '<rect class="bar" style="--i:' + i + '" x="' + (xs(i) - bw / 2) + '" y="' + (barB - bh) + '" width="' + bw + '" height="' + bh + '" rx="' + Math.min(6, bw / 2) + '" fill="' + (b.grad ? 'url(#' + id + 'b)' : b.color) + '" opacity="' + (b.op || 1) + '"/>';
        });
      });
      if (o.barLabel) s += '<text class="ax" x="' + (pl - 12) + '" y="' + (barT + 14) + '" text-anchor="end" style="font-size:14px">' + o.barLabel + '</text>';
    }
    // Linien
    (o.lines || []).forEach((l, k) => {
      const pts = hrs.map((h, i) => [xs(i), ys(l.get(h) === null ? lo : l.get(h))]);
      const d = smoothPath(pts);
      if (l.fill) s += '<path class="area" d="' + d + ' L' + xs(n - 1) + ',' + lineB + ' L' + xs(0) + ',' + lineB + 'Z" fill="url(#' + id + k + ')"/>';
      s += '<path class="ln" pathLength="1" d="' + d + '" stroke="' + l.color + '"' + (l.dash ? ' style="stroke-dasharray:1;opacity:.7"' : '') + '/>';
    });
    if (hasL && o.labels) {
      const l = o.lines[0];
      hrs.forEach((h, i) => {
        if (h.h % 3 === 0 && l.get(h) !== null) s += '<text class="lbl fadein" style="--d:' + (i / 3) + '" x="' + xs(i) + '" y="' + (ys(l.get(h)) - 14) + '" text-anchor="middle">' + o.labels(h) + '</text>';
      });
    }
    if (o.icons) {
      hrs.forEach((h, i) => {
        if (h.h % 3 === 0) s += '<g class="fadein" style="--d:' + (i / 3) + '">' + embed(A().kindOf(h.code), !h.day, xs(i) - 29, 8, 58) + '</g>';
      });
    }
    if (o.post) s += o.post({ xs, ys, lo, hi, pl, pr, W, topT, lineB });
    // „Jetzt“
    hrs.forEach((h, i) => { if (h.now) s += '<line class="nowl" x1="' + xs(i) + '" x2="' + xs(i) + '" y1="' + (topT - 6) + '" y2="' + (H - labelH) + '"/>'; });
    // Cursor
    s += '<g id="' + id + 'c" style="display:none;pointer-events:none"><line class="cur" y1="' + (topT - 8) + '" y2="' + (H - labelH) + '"/>';
    (o.lines || []).forEach((l) => { s += '<circle r="7" fill="' + l.color + '" stroke="#fff" stroke-width="2.5"/>'; });
    s += '</g><rect x="' + pl + '" y="0" width="' + (W - pl - pr) + '" height="' + H + '" fill="transparent" style="cursor:crosshair"/></svg>';
    return { html: s, id, xs, ys, step, pl, W, n, lines: o.lines || [] };
  }

  function bindChart(root, c, hrs, info, startIdx) {
    const svg = root.querySelector('svg'), cur = svg.querySelector('#' + c.id + 'c');
    const line = cur.querySelector('line'), dots = cur.querySelectorAll('circle');
    const set = (i) => {
      i = Math.max(0, Math.min(c.n - 1, i));
      cur.style.display = '';
      line.setAttribute('x1', c.xs(i)); line.setAttribute('x2', c.xs(i));
      dots.forEach((d, k) => { const v = c.lines[k].get(hrs[i]); d.setAttribute('cx', c.xs(i)); d.setAttribute('cy', c.ys(v === null ? 0 : v)); });
      info(hrs[i]);
    };
    const at = (e) => {
      const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * c.W;
      set(Math.round((x - c.pl) / c.step));
    };
    svg.addEventListener('pointermove', at);
    svg.addEventListener('pointerdown', at);
    set(startIdx);
  }

  /* ───────── Tages-Detail ───────── */
  function openDay(i, src) {
    const a = A(), w = a.state.weather; if (!w) return;
    const day = a.dayInfo(i); if (!day) return;
    const tz = a.tzOf();
    const hrs = a.hours().filter((h) => h.date === day.date);
    if (hrs.length < 2) return;
    const nowI = hrs.findIndex((h) => h.now);
    const dateTxt = a.F('UTC', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(day.date + 'T12:00:00Z'));
    const name = i === 0 ? 'Heute' : i === 1 ? 'Morgen' : a.F('UTC', { weekday: 'long' }).format(new Date(day.date + 'T12:00:00Z'));
    const sr = day.sunrise.slice(11, 16), ss = day.sunset.slice(11, 16);
    const mins = (+ss.slice(0, 2) * 60 + +ss.slice(3)) - (+sr.slice(0, 2) * 60 + +sr.slice(3));
    const wd = a.wind(day.wind), wg = a.wind(day.gust);
    const facts = [
      ['Regen', U.rain(day.precip) + ' <small>' + U.mmu + '</small>'],
      ['Regenwahrscheinlichkeit', Math.round(day.pop) + ' <small>%</small>'],
      ['Wind bis', wd.v + ' <small>' + wd.u + '</small>'],
      ['Böen bis', day.gust === null || day.gust === undefined ? '–' : wg.v + ' <small>' + wg.u + '</small>'],
      ['UV-Index', day.uv === null || day.uv === undefined ? '–' : f1(day.uv)],
      ['Sonne', sr + ' – ' + ss + ' <small>(' + Math.floor(mins / 60) + ' h ' + pad2(mins % 60) + ')</small>'],
    ].map((f, k) => '<div class="fact fadein" style="--d:' + k + '"><div class="k">' + f[0] + '</div><div class="v">' + f[1] + '</div></div>').join('');
    const partsDef = [['Morgens', 6, 12], ['Mittags', 12, 18], ['Abends', 18, 24], ['Nachts', 0, 6]];
    const parts = partsDef.map((p, k) => {
      const sub = hrs.filter((h) => h.h >= p[1] && h.h < p[2]); if (!sub.length) return '';
      const vals = sub.map((h) => h.temp).filter((v) => v !== null);
      const t = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 0;
      const pop = Math.max(...sub.map((h) => h.pop || 0)), mm = sub.reduce((x, h) => x + (h.precip || 0), 0);
      const mid = sub[Math.floor(sub.length / 2)];
      return '<div class="part fadein" style="--d:' + (k + 4) + '"><div class="ic">' + window.WX.icon(a.kindOf(repCode(sub)), !mid.day) + '</div>' +
        '<div><div class="nm">' + p[0] + '</div><div class="rg">' + pad2(p[1]) + '–' + pad2(p[2] % 24) + ' Uhr</div></div>' +
        '<div class="t">' + a.fmt(t) + '°<small>' + (mm >= .1 ? U.rain(mm) + ' ' + U.mmu + ' · ' : '') + Math.round(pop) + ' %</small></div></div>';
    }).join('');
    const CH = chart(hrs, {
      w: 1664, h: 292, icons: true, labels: (h) => a.fmt(h.temp) + '°', fmtY: (v) => Math.round(U.t(v)) + '°',
      lines: [{ get: (h) => h.temp, color: '#ffffff', fill: true }],
      bars: [{ get: (h) => h.precip, max: Math.max(2, ...hrs.map((h) => h.precip || 0)), grad: true, op: .95 }], bandH: 52, barLabel: U.mmu,
      dayLabels: () => '00',
    });
    const html = '<div class="ex-head"><div class="ex-ic">' + window.WX.icon(a.kindOf(day.code), false) + '</div>' +
      '<div class="ex-title"><h2>' + esc(name) + '</h2><div class="sub">' + esc(dateTxt) + '</div><div class="cond2">' + esc(a.condText(day.code, false)) + '</div></div>' +
      '<div class="ex-temps"><b>' + a.fmt(day.tmax) + '°</b><span>' + a.fmt(day.tmin) + '°</span></div>' +
      '<div class="ex-facts">' + facts + '</div></div>' +
      '<div class="parts">' + parts + '</div><div class="ex-info" id="exinfo"></div><div class="chart" id="exchart">' + CH.html + '</div>';
    open(src, '.day[data-i="' + i + '"],.mrow[data-i="' + i + '"]', html, {
      glass: !!(src.classList.contains('day') || src.classList.contains('mrow')),
      after: (panel) => {
        const info = (h) => { $('#exinfo').innerHTML = '<b>' + pad2(h.h) + ':00</b><span>' + a.fmt(h.temp) + '° <em>gefühlt ' + a.fmt(h.feels) + '°</em></span><span>' + esc(a.condText(h.code, !h.day)) + '</span><span>Regen ' + Math.round(h.pop || 0) + ' % · ' + U.rain(h.precip || 0) + ' ' + U.mmu + '</span><span>Wind ' + a.wind(h.wind).v + ' ' + a.wind(h.wind).u + '</span>'; };
        bindChart(panel.querySelector('#exchart'), CH, hrs, info, nowI >= 0 ? nowI : 13);
      },
    });
  }

  /* ───────── Stat-Details ───────── */
  const BFT = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117];
  const BFT_NAME = ['Windstill', 'Leiser Zug', 'Leichte Brise', 'Schwache Brise', 'Mäßige Brise', 'Frische Brise', 'Starker Wind', 'Steifer Wind', 'Stürmischer Wind', 'Sturm', 'Schwerer Sturm', 'Orkanartiger Sturm', 'Orkan'];
  const bft = (kmh) => { let b = 0; while (b < 12 && kmh >= BFT[b]) b++; return b; };
  const DIRS = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
  const dirName = (d) => DIRS[Math.round(((d % 360) + 360) % 360 / 45) % 8];
  const dewpoint = (t, rh) => { const g = Math.log(Math.max(rh, 1) / 100) + (17.62 * t) / (243.12 + t); return (243.12 * g) / (17.62 - g); };
  const comfort = (td) => (td < 10 ? 'Trocken & angenehm' : td < 13 ? 'Sehr angenehm' : td < 16 ? 'Angenehm' : td < 18 ? 'Leicht schwül' : td < 21 ? 'Schwül' : 'Drückend schwül');

  function next24(a) {
    const all = a.hours(), ni = Math.max(0, a.nowIndex());
    return all.slice(ni, ni + 25);
  }

  function openStat(kind, src) {
    const a = A(), w = a.state.weather; if (!w) return;
    const v = a.view(), cur = v.cur, hrs = next24(a);
    if (hrs.length < 3) return;
    const hm = (h) => pad2(h.h) + ':00';
    const dayLbl = (h) => a.F('UTC', { weekday: 'short' }).format(new Date(h.date + 'T12:00:00Z')).replace('.', '');
    let left = '', right = '', ch, info;
    if (kind === 'wind') {
      const dirTo = (cur.dir + 180) % 360, u = a.wind(cur.wind), g = a.wind(cur.gusts || cur.wind), b = bft(cur.wind);
      let ticks = '';
      for (let d = 0; d < 360; d += 10) {
        const L = d % 90 === 0 ? 18 : d % 30 === 0 ? 12 : 7;
        ticks += '<line x1="170" y1="14" x2="170" y2="' + (14 + L) + '" transform="rotate(' + d + ' 170 170)" stroke="#fff" stroke-opacity="' + (d % 90 === 0 ? .8 : .32) + '" stroke-width="2" stroke-linecap="round"/>';
      }
      const lab = [['N', 170, 56], ['O', 284, 177], ['S', 170, 298], ['W', 56, 177]].map((l) => '<text x="' + l[1] + '" y="' + l[2] + '" text-anchor="middle" fill="#fff" fill-opacity=".75" font-size="22" font-weight="600">' + l[0] + '</text>').join('');
      left = '<h2>Wind</h2><div class="sub">aus ' + esc(dirName(cur.dir)) + ' · ' + Math.round(cur.dir) + '°</div>' +
        '<div class="viz"><svg viewBox="0 0 340 340"><circle cx="170" cy="170" r="152" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.18)" stroke-width="1.5"/>' + ticks + lab +
        '<g class="needle" style="--rot:' + dirTo + 'deg"><path d="M170 36L184 82L170 73L156 82Z" fill="#7fd0ff"/></g></svg>' +
        '<div class="big" style="padding-top:34px"><b>' + u.v + '</b><small>' + u.u + '</small></div></div>' +
        '<div class="kv fadein" style="--d:3"><div>Böen</div><div>' + g.v + ' ' + g.u + '</div><div>Windstärke</div><div>' + b + ' Bft · ' + BFT_NAME[b] + '</div><div>Höchstwert heute</div><div>' + a.wind(v.today.wind).v + ' ' + a.wind(v.today.wind).u + '</div></div>';
      const mx = Math.max(10, ...hrs.map((h) => h.gust || h.wind || 0));
      ch = chart(hrs, {
        w: 1160, h: 500, pl: 62, yMin: 0, yMax: Math.ceil(mx / 10) * 10 + 5, fmtY: (y) => Math.round(a.wind(y).num),
        lines: [{ get: (h) => (h.gust === null ? null : h.gust), color: '#ffd68a', dash: true }, { get: (h) => h.wind, color: '#ffffff', fill: true }],
        labels: null, dayLabels: dayLbl,
        post: (c) => hrs.map((h, i) => (h.h % 3 === 0 ? '<g transform="translate(' + c.xs(i) + ' ' + (c.topT - 4) + ') rotate(' + ((h.dir + 180) % 360) + ')"><g class="fadein" style="--d:' + (i / 3) + '"><path d="M0-14L8 8L0 3L-8 8Z" fill="#7fd0ff"/></g></g>' : '')).join(''),
      });
      right = '<div class="ttl">Wind in den nächsten 24 Stunden · <span style="color:#ffd68a">Böen</span></div>';
      info = (h) => '<b>' + hm(h) + '</b><span>' + a.wind(h.wind).v + ' ' + a.wind(h.wind).u + '</span><span>Böen ' + a.wind(h.gust || h.wind).v + ' ' + a.wind(h.gust || h.wind).u + '</span><span>aus ' + esc(dirName(h.dir)) + '</span><span><em>' + bft(h.wind) + ' Bft</em></span>';
    } else if (kind === 'hum') {
      const td = dewpoint(cur.temp, cur.hum), y = 340 - (340 * Math.max(4, cur.hum)) / 100;
      const wave = 'M0 0q50-14 100 0t100 0t100 0t100 0t100 0t100 0V400H0Z';
      left = '<h2>Luftfeuchtigkeit</h2><div class="sub">' + comfort(td) + '</div>' +
        '<div class="viz"><svg viewBox="0 0 340 340"><defs><clipPath id="hc"><circle cx="170" cy="170" r="150"/></clipPath><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd2ff"/><stop offset="1" stop-color="#2f7dff"/></linearGradient></defs>' +
        '<circle cx="170" cy="170" r="152" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.2)" stroke-width="1.5"/>' +
        '<g clip-path="url(#hc)"><g class="water" style="--y:' + y + 'px"><g class="wv2"><path d="' + wave + '" transform="translate(-60 -6)" fill="url(#hg)"/></g><g class="wv"><path d="' + wave + '" fill="url(#hg)" opacity=".85"/></g></g></g></svg>' +
        '<div class="big"><b>' + Math.round(cur.hum) + '<span style="font-size:.4em">%</span></b></div></div>' +
        '<div class="kv fadein" style="--d:3"><div>Taupunkt</div><div>' + a.fmt(td) + '°</div><div>Gefühlte Temperatur</div><div>' + a.fmt(cur.feels) + '°</div><div>Temperatur</div><div>' + a.fmt(cur.temp) + '°</div></div>';
      ch = chart(hrs, {
        w: 1160, h: 500, pl: 62, yMin: 0, yMax: 100, fmtY: (y2) => Math.round(y2) + '%', dayLabels: dayLbl,
        lines: [{ get: (h) => h.hum, color: '#8fd2ff', fill: true }],
        pre: (c) => '<rect x="' + c.pl + '" y="' + c.ys(60) + '" width="' + (c.W - c.pl - c.pr) + '" height="' + (c.ys(40) - c.ys(60)) + '" fill="rgba(120,230,170,.10)" rx="8"/><text class="ax" x="' + (c.W - c.pr - 8) + '" y="' + (c.ys(60) + 22) + '" text-anchor="end" style="font-size:15px">angenehm (40–60 %)</text>',
      });
      right = '<div class="ttl">Luftfeuchtigkeit in den nächsten 24 Stunden</div>';
      info = (h) => '<b>' + hm(h) + '</b><span>' + Math.round(h.hum) + ' %</span><span>Taupunkt ' + a.fmt(dewpoint(h.temp, h.hum)) + '°</span><span><em>' + a.fmt(h.temp) + '°</em></span>';
    } else {
      const first = hrs.findIndex((h, i) => (h.precip || 0) >= .1 || ((h.pop || 0) >= 60 && PREC_PRIO(h.code) > 0));
      let note;
      if (first === -1) note = 'In den nächsten 24 Stunden ist kein Regen zu erwarten.';
      else if (first === 0) {
        const end = hrs.findIndex((h, i) => i > 0 && (h.precip || 0) < .1 && PREC_PRIO(h.code) === 0);
        note = end === -1 ? 'Es regnet jetzt – der Regen hält die nächsten Stunden an.' : 'Es regnet jetzt – voraussichtlich bis ' + pad2(hrs[end].h) + ' Uhr.';
      } else note = 'Nächster Regen voraussichtlich ab ' + pad2(hrs[first].h) + ' Uhr' + (first === 1 ? ' (in rund einer Stunde)' : ' (in ' + first + ' Stunden)') + '.';
      const sum = hrs.reduce((x, h) => x + (h.precip || 0), 0), mxp = Math.max(...hrs.map((h) => h.pop || 0));
      const C = 2 * Math.PI * 140, pop = Math.round(cur.pop || 0);
      left = '<h2>Regen</h2><div class="sub">Wahrscheinlichkeit jetzt</div>' +
        '<div class="viz"><svg viewBox="0 0 340 340"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fdcff"/><stop offset="1" stop-color="#2f7dff"/></linearGradient></defs>' +
        '<circle cx="170" cy="170" r="140" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.14)" stroke-width="16"/>' +
        '<circle class="ringp" cx="170" cy="170" r="140" fill="none" stroke="url(#rg)" stroke-width="16" stroke-linecap="round" transform="rotate(-90 170 170)" style="--c:' + C + ';--o:' + (C * (1 - pop / 100)) + '"/></svg>' +
        '<div class="big"><b>' + pop + '<span style="font-size:.4em">%</span></b></div></div>' +
        '<div class="kv fadein" style="--d:3"><div>Menge, nächste 24 h</div><div>' + U.rain(sum) + ' ' + U.mmu + '</div><div>Menge heute</div><div>' + U.rain(v.today.precip) + ' ' + U.mmu + '</div><div>Höchstwahrscheinlichkeit</div><div>' + Math.round(mxp) + ' %</div></div>' +
        '<div class="note fadein" style="--d:5">' + esc(note) + '</div>';
      ch = chart(hrs, {
        w: 1160, h: 500, pl: 62, dayLabels: dayLbl, barLabel: '',
        bars: [{ get: (h) => (h.pop === null ? null : h.pop), max: 100, grad: true, op: .5, w: .66 }, { get: (h) => h.precip, max: Math.max(2, ...hrs.map((h) => h.precip || 0)), color: '#ffffff', w: .26, op: .95 }],
        pre: (c) => [0, 50, 100].map((p) => { const y = 10 + 8 + (1 - p / 100) * (500 - 30 - 18); return '<line class="gl" x1="' + c.pl + '" x2="' + (c.W - c.pr) + '" y1="' + y + '" y2="' + y + '"/><text class="ax" x="' + (c.pl - 12) + '" y="' + (y + 6) + '" text-anchor="end">' + p + '%</text>'; }).join(''),
      });
      right = '<div class="ttl">Regenwahrscheinlichkeit <span style="opacity:.8">(Balken)</span> &amp; Menge <span style="opacity:.8">(weiß)</span></div>';
      info = (h) => '<b>' + hm(h) + '</b><span>' + Math.round(h.pop || 0) + ' % Wahrscheinlichkeit</span><span>' + U.rain(h.precip || 0) + ' ' + U.mmu + '</span><span><em>' + esc(a.condText(h.code, !h.day)) + '</em></span>';
    }
    const html = '<div class="ex-stat"><div class="ex-left">' + left + '</div><div class="ex-right">' + right +
      '<div class="ex-info" id="exinfo" style="margin-top:0"></div><div class="chart" id="exchart">' + ch.html + '</div></div></div>';
    open(src, '.stat[data-stat="' + kind + '"]', html, {
      glass: false,
      after: (panel) => bindChart(panel.querySelector('#exchart'), ch, hrs, info, 0),
    });
  }

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && EX.open) close(); });
  window.Details = { openDay, openStat, close, isOpen: () => EX.open };
})();
