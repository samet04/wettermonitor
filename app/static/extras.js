/* Wettermonitor – Zusatzanzeigen: Hinweise (Regen, Kleidung, Aktivität, Messwert-Vergleich), Stundenübersicht,
   Himmel & Umwelt (Sonne, Mond, UV, Luft, Pollen, Pegel) und Nachtmodus. Daten kommen aus WXApp (app.js). */
(function () {
  const A = window.WXApp, $ = (s) => document.querySelector(s);
  const esc = A.esc, sh = A.shared;
  let extras = null, extrasKey = '', ha = null, hist = null;
  const n1 = (v) => (v === null || v === undefined ? '–' : (Math.round(v * 10) / 10).toFixed(1).replace('.', (window.WM_DEC || ',')).replace('-', '−'));
  const hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const dur = (min) => { min = Math.max(0, Math.round(min)); return min >= 60 ? `${Math.floor(min / 60)} Std. ${String(min % 60).padStart(2, '0')} Min.` : `${min} Min.`; };
  const r5 = (m) => Math.max(5, Math.round(m / 5) * 5);

  /* ───────── Lokale Zeit des Ortes als „YYYY-MM-DDTHH:MM“ ───────── */
  function nowStr() {
    const p = A.F(A.tzOf(), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const g = (k) => p.find((x) => x.type === k).value;
    return `${g('year')}-${g('month')}-${g('day')}T${String(+g('hour') % 24).padStart(2, '0')}:${g('minute')}`;
  }
  const asUTC = (s) => Date.parse(s + ':00Z');

  /* ───────── Regenhinweis (15-Minuten-Niederschlag, Open-Meteo) ───────── */
  function rainHint() {
    const w = A.state.weather; if (!w) return null;
    const m = w.minutely;
    if (m && m.time && m.time.length > 4) {
      const now = nowStr(), T = m.time, P = m.precip.map((x) => x || 0);
      let i0 = 0; T.forEach((t, i) => { if (t <= now) i0 = i; });
      const wet = (i) => P[i] >= 0.1, nowMs = asUTC(now);
      if (wet(i0)) {
        let j = i0 + 1; while (j < T.length && wet(j)) j++;
        if (j >= T.length) return 'Regen hält die nächsten Stunden an';
        return `Regen hört in ca. ${r5((asUTC(T[j]) - nowMs) / 60000)} Min. auf`;
      }
      let j = i0 + 1; while (j < T.length && !wet(j)) j++;
      if (j >= T.length) return `Die nächsten ${Math.round((asUTC(T[T.length - 1]) - nowMs) / 3600000)} Stunden bleibt es trocken`;
      let k = j; while (k < T.length && wet(k)) k++;
      const start = (asUTC(T[j]) - 15 * 60000 - nowMs) / 60000, len = (k - j) * 15;
      const head = start <= 6 ? 'Regen beginnt gleich' : `Regen in ca. ${r5(start)} Min.`;
      return k >= T.length ? `${head} · hält länger an` : `${head} · dauert ca. ${r5(len)} Min.`;
    }
    const hs = A.hours(), ni = A.nowIndex(); if (ni < 0) return null;
    const nx = hs.slice(ni, ni + 12), f = nx.findIndex((h) => (h.precip || 0) >= 0.1 && (h.pop || 0) >= 40);
    if (f < 0) return 'Die nächsten 12 Stunden bleibt es trocken';
    return f === 0 ? 'Es regnet derzeit' : `Regen in ca. ${f} Std.`;
  }

  /* ───────── Kleidungs- und Aktivitätstipps ───────── */
  function tips() {
    const v = A.view(), hs = A.hours(), ni = A.nowIndex(); if (!v || ni < 0) return [];
    const nx = hs.slice(ni, ni + 7), cur = v.cur, night = v.night;
    const max = (k) => Math.max(...nx.map((h) => h[k] ?? 0)), sum = (k) => nx.reduce((a, h) => a + (h[k] || 0), 0);
    const pop = max('pop'), rain = sum('precip'), gust = max('gust'), feels = cur.feels, temp = cur.temp, hum = cur.hum ?? 60, uv = v.today.uv || 0;
    const hour = Math.floor(v.minutes / 60), out = [];
    let cloth;
    if (rain >= 0.3 || pop >= 60) cloth = feels <= 8 ? 'Regenjacke und warme Schicht mitnehmen' : 'Regenschirm oder Regenjacke mitnehmen';
    else if (feels <= -5) cloth = 'Sehr kalt – dicke Jacke, Mütze, Handschuhe';
    else if (feels <= 3) cloth = 'Kalt – Winterjacke und Mütze';
    else if (feels <= 10) cloth = 'Frisch – warme Jacke einpacken';
    else if (feels <= 16) cloth = 'Eine Jacke mitnehmen';
    else if (feels <= 22) cloth = 'Pullover oder leichte Jacke reicht';
    else if (feels <= 28) cloth = 'T-Shirt-Wetter';
    else cloth = 'Heiß – luftige Kleidung, viel trinken';
    out.push({ c: '#5ee2c4', t: cloth });
    if (gust >= 60) out.push({ c: '#ff9f1c', t: 'Sturmböen – lose Gegenstände sichern' });
    else if (!night && uv >= 6) out.push({ c: '#ffd23f', t: `UV-Index ${Math.round(uv)} – Sonnencreme nicht vergessen` });
    else if (!night && temp >= 8 && hum <= 80 && pop <= 25 && rain < 0.1 && (gust >= 15 || temp >= 15)) out.push({ c: '#8be28b', t: 'Gutes Wetter zum Wäschetrocknen draußen' });
    else if (temp >= 17 && pop <= 20 && gust < 35 && hour >= 11 && hour <= 21) out.push({ c: '#8be28b', t: 'Grillwetter' });
    else if (!night && temp >= 8 && temp <= 27 && pop <= 25 && gust < 35) out.push({ c: '#8be28b', t: 'Prima Wetter zum Radfahren' });
    return out;
  }

  /* ───────── Messwert-Vergleich (Home Assistant) ───────── */
  function compareHint() {
    if (!ha || !ha.sensors || A.locIdx() !== 0) return null;
    const s = ha.sensors.find((x) => x.device_class === 'temperature' && x.value !== null) || ha.sensors.find((x) => /°/.test(x.unit) && x.value !== null);
    const v = A.view(); if (!s || !v) return null;
    const sc = /F/.test(s.unit || '') ? (s.value - 32) * 5 / 9 : s.value;     // Sensor in °C umrechnen, falls Home Assistant °F liefert
    const d = sc - v.cur.temp, sign = d > 0.05 ? '+' : '';
    return `Gemessen ${U.t1(sc)}° · Vorhersage ${U.t1(v.cur.temp)}° (${sign}${U.dt1(d)}°)`;
  }
  async function loadHA() {
    if (!sh.hints.compare) { ha = null; return; }
    try { const j = await A.getJSON('/api/ha'); ha = j && j.configured !== false && !j.error ? j : null; } catch (e) { ha = null; }
    renderHints();
  }

  /* ───────── Vergleich zu gestern (gleiche Uhrzeit) ───────── */
  function yesterdayHint() {
    const v = A.view(); if (!v || !hist || !hist.hourly || !hist.hourly.time) return null;
    const y = new Date(asUTC(nowStr()) - 86400000).toISOString().slice(0, 13) + ':00', i = hist.hourly.time.indexOf(y), t = i >= 0 ? hist.hourly.temp[i] : null;
    if (t === null || t === undefined) return null;
    const d = v.cur.temp - t;
    return Math.abs(d) < 0.8 ? 'Etwa so warm wie gestern um diese Zeit' : `${U.dt1(Math.abs(d))}° ${d > 0 ? 'wärmer' : 'kälter'} als gestern um diese Zeit`;
  }

  /* ───────── Fenster-Hinweise (Fenstersensor aus Home Assistant) ───────── */
  function windowHints() {
    const d = window.Room && Room.data(), out = []; if (!d || !d.on) return out;
    Room.rooms().forEach((r) => {
      if (!Room.winOpen(r)) return;
      const m = Room.winMin(r), o = d.out && d.out.temp, c = r.co2 && r.co2.value, nm = d.room2 ? ` (${r.name})` : '';
      if (c !== null && c !== undefined && c < 700 && m >= 5) out.push({ c: '#7cc4ff', t: `Luft ist frisch (${Math.round(c)} ppm) – Fenster kann wieder zu${nm}` });
      else if (o !== null && o !== undefined && o <= d.winTemp && m >= 10) out.push({ c: '#7cc4ff', t: `Fenster seit ${m} Min. offen, draußen ${U.t1(o)} ${U.tu}${nm}` });
      else if (d.out && d.out.rain) out.push({ c: '#7cc4ff', t: `Fenster offen – es regnet${nm}` });
      else out.push({ c: '#7cc4ff', t: `Fenster offen${m ? ' seit ' + m + ' Min.' : ''}${nm}` });
    });
    return out;
  }

  /* ───────── Pflanzen: Frost- und Hitzewarnung am Abend/Tag ───────── */
  function plantHint() {
    const v = A.view(), hs = A.hours(), ni = A.nowIndex(), p = sh.plants; if (!v || ni < 0) return null;
    const hour = Math.floor(v.minutes / 60), fmtT = (x) => `${U.tr(x)} ${U.tu}`;
    // Nacht: von jetzt bis 9 Uhr des Folgetags (abends) bzw. bis 9 Uhr (nachts/früh)
    if (hour >= 15 || hour < 9) {
      const end = hour >= 15 ? 24 - hour + 9 : 9 - hour, nx = hs.slice(ni, ni + end + 1), mn = Math.min(...nx.map((h) => h.temp ?? 99));
      if (mn <= p.frost) return { c: '#9fd8ff', t: `Nachtfrost bis ${fmtT(mn)} – empfindliche Pflanzen reinholen oder abdecken` };
    }
    const tm = hour < 17 ? v.today.tmax : (v.all[1] ? v.all[1].tmax : null), when = hour < 17 ? 'Heute' : 'Morgen';
    if (tm !== null && tm >= p.heat) return { c: '#ff9f1c', t: `${when} bis ${fmtT(tm)} – Pflanzen früh oder abends gießen` };
    return null;
  }

  const hintKey = { s: '' };
  let hintTimer = null;
  const chipHTML = (x, i) => `<div class="hint-chip" style="--c:${x.c};--i:${i}"><i></i>${esc(x.t)}</div>`;
  function renderHints() {
    const box = $('#hints'); if (!box) return;
    const list = [];
    if (sh.hints.spc !== false && window.USWx) { const t = USWx.hint(); if (t) list.unshift(t); }
    if (sh.hints.rain) { const t = rainHint(); if (t) list.push({ c: '#7cc4ff', t }); }
    if (sh.hints.tips) tips().slice(0, 2).forEach((x) => list.push(x));
    if (sh.hints.compare) { const t = compareHint(); if (t) list.push({ c: '#ffb36b', t }); }
    if (sh.plants && sh.plants.on) { const t = plantHint(); if (t) list.push(t); }
    if (sh.hints.yesterday) { const t = yesterdayHint(); if (t) list.push({ c: '#ffcf8a', t }); }
    if (sh.hints.heating && window.Home) { const h = Home.heat(); if (h && !h.soft) list.push({ c: h.c, t: h.t }); }
    if (sh.hints.window) windowHints().forEach((x) => list.push(x));
    const rm = window.Room && Room.data();
    if (rm && rm.on && rm.co2 && rm.co2.value >= rm.warn) list.push({ c: Room.COL[Room.level(rm.co2.value)], t: `Raumluft ${Math.round(rm.co2.value)} ppm – bitte lüften` });
    const key = list.map((x) => x.t).join('|');
    if (key === hintKey.s) return;
    hintKey.s = key; clearInterval(hintTimer);
    if (!list.length) { box.innerHTML = ''; return; }
    // Hinweise, die nicht nebeneinander passen, wechseln seitenweise
    const m = document.createElement('div'); m.className = 'hints'; m.style.cssText = 'visibility:hidden;width:auto;overflow:visible;left:0;top:0;transition:none;position:absolute';
    m.innerHTML = list.map((x, i) => chipHTML(x, i)).join(''); box.parentNode.appendChild(m);
    const widths = [...m.children].map((c) => c.offsetWidth); m.remove();
    const pages = []; let cur = [], w = 0;
    list.forEach((x, i) => { const add = widths[i] + (cur.length ? 10 : 0); if (cur.length && w + add > 928) { pages.push(cur); cur = []; w = 0; } cur.push(x); w += widths[i] + (cur.length > 1 ? 10 : 0); });
    if (cur.length) pages.push(cur);
    let pi = 0;
    const draw = () => { box.innerHTML = pages[pi].map((x, i) => chipHTML(x, i)).join(''); };
    draw();
    if (pages.length > 1) hintTimer = setInterval(() => { box.classList.add('swap'); setTimeout(() => { pi = (pi + 1) % pages.length; draw(); box.classList.remove('swap'); }, 400); }, 8000);
  }

  /* ───────── Stundenübersicht ───────── */
  let hoursKey = '';
  function renderHours() {
    const box = $('#hours'), v = A.view(), hs = A.hours(), ni = A.nowIndex(); if (!box || !v || ni < 0) return;
    const seq = hs.slice(ni, ni + 24); if (seq.length < 24) return;
    const key = seq.map((h) => h.t + h.temp + h.pop + h.code + h.wind).join() + A.prefs.wind + A.tzOf();
    if (key === hoursKey) return; hoursKey = key;
    const W = 880, H = 330, pt = 46, pb = 62, N = 24;
    const temps = seq.map((h) => h.temp ?? 0), lo = Math.floor(Math.min(...temps) - 1), hi = Math.ceil(Math.max(...temps) + 1);
    const x = (i) => ((i + 1.5) / N) * W, y = (t) => pt + (1 - (t - lo) / Math.max(1, hi - lo)) * (H - pt - pb);
    const pts = seq.slice(0, 23).map((h, i) => [x(i), y(h.temp ?? 0)]);
    let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], e = pts[i + 2] || c;
      d += ' C' + (b[0] + (c[0] - a[0]) / 6).toFixed(1) + ',' + (b[1] + (c[1] - a[1]) / 6).toFixed(1) + ' ' + (c[0] - (e[0] - b[0]) / 6).toFixed(1) + ',' + (c[1] - (e[1] - b[1]) / 6).toFixed(1) + ' ' + c[0].toFixed(1) + ',' + c[1].toFixed(1);
    }
    const bars = seq.slice(0, 23).map((h, i) => { const mm = h.precip || 0; if (mm < 0.05) return ''; const bh = Math.min(44, 6 + mm * 22); return `<rect x="${(x(i) - 9).toFixed(1)}" y="${(H - bh).toFixed(1)}" width="20" height="${bh.toFixed(1)}" rx="5" fill="#7cc4ff" opacity="${Math.min(.9, .35 + (h.pop || 0) / 160).toFixed(2)}"/>`; }).join('');
    let labels = '';
    for (let i = 0; i < 23; i += 3) labels += `<circle cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="6" fill="#fff"/><text x="${pts[i][0].toFixed(1)}" y="${(pts[i][1] - 16).toFixed(1)}">${A.fmt(seq[i].temp)}°</text>`;
    const grid = [0, 1, 2].map((k) => { const yy = pt + ((H - pt - pb) * k) / 2; return `<line class="gl" x1="0" x2="${W}" y1="${yy}" y2="${yy}"/>`; }).join('');
    const col = (fn) => Array.from({ length: 8 }, (_, j) => fn(seq[j * 3], j)).join('');
    const icons = col((h, j) => `<div class="c${j === 0 ? ' now' : ''}"><div class="ic">${WX.icon(A.kindOf(h.code), !h.day)}</div><div class="tm">${j === 0 ? 'Jetzt' : h.h + ' Uhr'}</div></div>`);
    const popRow = col((h) => `<div>${Math.round(h.pop ?? 0)}%<small>${U.rain(h.precip || 0)} ${U.mmu}</small></div>`);
    const windRow = col((h) => { const wv = A.wind(h.wind); return `<div><svg class="arr" viewBox="0 0 24 24" style="transform:rotate(${Math.round(h.dir + 180)}deg)"><path d="M12 3l5 14-5-3-5 3z" fill="#fff"/></svg>${wv.v}<small>${wv.u}</small></div>`; });
    const feelsRow = col((h) => `<div>${A.fmt(h.feels)}°</div>`);
    const tmax = Math.max(...temps), tmin = Math.min(...temps);
    box.innerHTML = `<div class="pn-head">Nächste 24 Stunden<b>↑${A.fmt(tmax)}°  ↓${A.fmt(tmin)}°</b></div>
      <div class="hr-cols">${icons}</div>
      <div class="hr-chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${grid}${bars}<path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${labels}</svg></div>
      <div class="hr-rows"><div class="hr-row"><span class="lbl">Regen</span>${popRow}</div><div class="hr-row"><span class="lbl">Wind</span>${windRow}</div><div class="hr-row"><span class="lbl">Gefühlt</span>${feelsRow}</div></div>`;
    if (window.LiquidTheme) LiquidTheme.refresh();
  }

  /* ───────── Himmel & Umwelt ───────── */
  const MOON_NAMES = ['Neumond', 'Zunehmende Sichel', 'Erstes Viertel', 'Zunehmender Mond', 'Vollmond', 'Abnehmender Mond', 'Letztes Viertel', 'Abnehmende Sichel'];
  function moonSVG(ph) {
    const lit = (1 - Math.cos(ph * 2 * Math.PI)) / 2, waxing = ph < 0.5, k = Math.cos(ph * 2 * Math.PI);   // k: 1 → neu, −1 → voll
    const r = 40, rx = Math.abs(k) * r;
    // Hell-Seite: Halbkreis (rechts bei zunehmendem Mond) + Ellipsenhälfte als Terminator
    const side = waxing ? 1 : -1, sweepOuter = waxing ? 1 : 0, sweepInner = (k > 0) === waxing ? 0 : 1;
    const d = `M50 10 A${r} ${r} 0 0 ${sweepOuter} 50 90 A${rx.toFixed(1)} ${r} 0 0 ${sweepInner} 50 10 Z`;
    return { svg: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${r}" fill="#1a2240" stroke="rgba(255,255,255,.25)" stroke-width="1.5"/><path d="${d}" fill="#f4f1dc"/></svg>`, lit: Math.round(lit * 100), side };
  }
  function sunCard(v) {
    const sr = v.sr, ss = v.ss, now = v.minutes, W = 200, H = 110;
    const day = now >= sr && now <= ss, p = day ? (now - sr) / (ss - sr) : (now < sr ? 0 : 1);
    const ang = Math.PI * (1 - p), cx = 100, cy = 100, r = 84, sx = cx + r * Math.cos(ang), sy = cy - r * Math.sin(ang);
    const arc = `M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}`;
    const mark = day ? `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="11" fill="url(#ig-sun)" stroke="#fff" stroke-width="2"/>` : `<circle cx="${sx.toFixed(1)}" cy="${(cy + 2).toFixed(1)}" r="8" fill="#d9dcf0" opacity=".8"/>`;
    const txt = day ? `Noch ${dur(ss - now)} Sonne` : now < sr ? `Sonnenaufgang in ${dur(sr - now)}` : 'Sonne ist untergegangen';
    return `<div class="sk-card w2"><h4>Sonne</h4><div class="sk-sun"><svg viewBox="0 0 ${W} ${H}"><path d="${arc}" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"/>${day ? `<path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${sx.toFixed(1)} ${sy.toFixed(1)}" fill="none" stroke="#ffd36b" stroke-width="4" stroke-linecap="round"/>` : ''}<line x1="6" y1="${cy}" x2="194" y2="${cy}" stroke="rgba(255,255,255,.3)" stroke-width="2"/>${mark}</svg>
      <div class="txt"><div class="sk-big" style="font-size:34px">${hhmm(sr)} – ${hhmm(ss)}</div><div class="sk-sub">${esc(txt)}</div><div class="sk-sub">Tageslicht ${dur(ss - sr)}</div></div></div></div>`;
  }
  const UVL = [[3, 'Niedrig', '#8be28b'], [6, 'Mäßig', '#ffd23f'], [8, 'Hoch', '#ff9f1c'], [11, 'Sehr hoch', '#ff453a'], [99, 'Extrem', '#bf5af2']];
  const uvCard = (v) => { const u = v.today.uv ?? 0, l = UVL.find((x) => u < x[0]); return `<div class="sk-card"><h4>UV-Index heute</h4><div class="sk-big">${n1(u)}</div><div class="sk-sub" style="color:${l[2]}">${l[1]}</div><div class="sk-bar" style="--c:${l[2]}">${Array.from({ length: 11 }, (_, i) => `<i class="${i < Math.round(u) ? 'on' : ''}"></i>`).join('')}</div></div>`; };
  const moonCard = () => { const ph = A.moonPhase(), m = moonSVG(ph); return `<div class="sk-card"><h4>Mond</h4><div class="sk-moon">${m.svg}<div><div class="sk-sub" style="margin:0;font-size:22px;opacity:1">${MOON_NAMES[Math.round(ph * 8) % 8]}</div><div class="sk-sub">${m.lit} % beleuchtet</div></div></div></div>`; };
  const AQ_US = [[50, '#5fe05f'], [100, '#ffe14d'], [150, '#ff9f1c'], [200, '#ff453a'], [300, '#c86bf2'], [1e9, '#d0405e']];   // EPA-Farben, auf dunklem Grund aufgehellt
  const AQ_COL = [[20, '#5ee2c4'], [40, '#8be28b'], [60, '#ffd23f'], [80, '#ff9f1c'], [100, '#ff453a'], [1e9, '#bf5af2']];
  const airCard = () => {
    const a = extras && extras.air;
    if (!a) return `<div class="sk-card"><h4>Luftqualität</h4><div class="sk-empty">Keine Daten</div></div>`;
    const us = a.scale === 'us', c = (us ? AQ_US : AQ_COL).find((x) => a.aqi <= x[0])[1];
    return `<div class="sk-card"><h4>Luftqualität</h4><div class="sk-big" style="color:${c}">${esc(a.label)}</div><div class="sk-sub">${us ? 'AQI (EPA)' : 'Index'} ${Math.round(a.aqi)} · Feinstaub PM2,5 ${n1(a.pm25)} · PM10 ${n1(a.pm10)} µg/m³</div></div>`;
  };
  const POL_L = ['kein', 'gering', 'mäßig', 'hoch', 'sehr hoch'], POL_C = ['#7d8ba8', '#8be28b', '#ffd23f', '#ff9f1c', '#ff453a'];
  const pollenCard = () => {
    const p = (extras && extras.pollen) || [], act = p.filter((x) => x.level > 0);
    const rows = (act.length ? act : p.slice(0, 4)).slice(0, 6).map((x) => `<div class="r"><span>${esc(x.name)}</span><span style="flex:none;opacity:.7;font-size:17px">${POL_L[x.level]}</span><div class="sk-bar" style="--c:${POL_C[x.level]}">${[1, 2, 3, 4].map((k) => `<i class="${k <= x.level ? 'on' : ''}"></i>`).join('')}</div></div>`).join('');
    return `<div class="sk-card w2"><h4>Pollenflug</h4>${p.length ? `<div class="pol">${rows}</div>` : '<div class="sk-empty">Aktuell keine Pollendaten (außerhalb der Saison oder nicht verfügbar)</div>'}</div>`;
  };
  const floodCard = () => {
    const f = extras && extras.flood;
    if (!f) return `<div class="sk-card w2"><h4>Pegel</h4><div class="sk-empty">Kein Pegel im Umkreis von ${U.imp ? '20 mi' : '30 km'} gefunden</div></div>`;
    const st = { low: ['Niedrigwasser', '#ffd23f'], normal: ['Normalwasser', '#8be28b'], high: ['Hochwasser', '#ff453a'] }[f.state] || ['Stand unbekannt', '#7d8ba8'];
    const tr = f.trend > 0 ? '↑ steigend' : f.trend < 0 ? '↓ fallend' : '→ gleichbleibend';
    return `<div class="sk-card w2"><h4>Pegel · ${esc(f.water)} (${esc(f.station)}, ${n1(U.km(f.km))} ${U.kmu})</h4><div style="display:flex;align-items:baseline;gap:22px;flex-wrap:wrap"><div class="sk-big">${Math.round(f.value)}<small>${esc(f.unit)}</small></div><div class="sk-sub" style="color:${st[1]}">${st[0]} · ${tr}</div></div></div>`;
  };
  let skyKey = '';
  function renderSky() {
    const box = $('#sky-panel'), v = A.view(); if (!box || !v) return;
    const e = sh.extras, cards = [];
    if (e.sun) cards.push(sunCard(v));
    const small = [];
    if (e.moon) small.push(moonCard());
    if (e.uv) small.push(uvCard(v));
    if (e.air) small.push(airCard());
    const wide = [];
    if (e.pollen && !(extras && extras.air && extras.air.scale === 'us' && !(extras.pollen || []).length)) wide.push(pollenCard());   // USA: keine Pollendaten (CAMS nur Europa)
    if (e.flood) wide.push(floodCard());
    // Halbbreite Karten paarweise; eine einzelne übrige Karte wird breit
    const html = cards.join('') + small.map((c, i) => (i === small.length - 1 && small.length % 2 ? c.replace('class="sk-card"', 'class="sk-card w2"') : c)).join('') + wide.join('');
    const key = html + A.tzOf() + Math.floor(v.minutes / 5);
    if (key === skyKey) return; skyKey = key;
    box.innerHTML = `<div class="pn-head">Himmel &amp; Umwelt<b>${esc((A.curLoc() || {}).name || '')}</b></div>` +
      (html ? `<div class="sk-grid">${html}</div>` : '<div class="sk-empty" style="margin:40px 10px">In den Einstellungen unter „Himmel &amp; Umwelt“ lassen sich Karten einschalten.</div>');
    if (window.LiquidTheme) LiquidTheme.refresh();
  }
  async function loadExtras() {
    const e = sh.extras;
    try { hist = await A.getJSON('/api/history?' + A.lq()); } catch (err) { /* alte Daten behalten */ }
    if (!(e.air || e.pollen || e.flood)) { extras = null; skyKey = ''; tipsKey = ''; weekKey = ''; renderSky(); renderTips(); renderWeek(); return; }
    try { extras = await A.getJSON('/api/extras?' + A.lq()); } catch (err) { /* alte Daten behalten */ }
    skyKey = ''; tipsKey = ''; weekKey = ''; renderSky(); renderTips(); renderWeek();
  }

  /* ───────── Wochenübersicht ───────── */
  let weekKey = '';
  function renderWeek() {
    const box = $('#week'), v = A.view(); if (!box || !v) return;
    const days = v.w.daily.slice(0, 10); if (!days.length) return;
    const key = JSON.stringify(days) + A.tzOf() + A.prefs.wind + JSON.stringify(hist && hist.days) + Math.floor(v.minutes / 30);
    if (key === weekKey) return; weekKey = key;
    const lo = Math.floor(Math.min(...days.map((d) => d.tmin))), hi = Math.ceil(Math.max(...days.map((d) => d.tmax))), span = Math.max(1, hi - lo);
    const names = days.map((d, i) => (i === 0 ? 'Heute' : i === 1 ? 'Morgen' : A.F('UTC', { weekday: 'short' }).format(new Date(d.date + 'T12:00:00Z')).replace('.', '')));
    const dates = days.map((d) => A.F('UTC', { day: 'numeric', month: 'numeric' }).format(new Date(d.date + 'T12:00:00Z')));
    const rows = days.map((d, i) => {
      const l = ((d.tmin - lo) / span) * 100, w = Math.max(5, ((d.tmax - d.tmin) / span) * 100);
      return `<div class="wk-row"><div class="wk-d"><b>${names[i]}</b><small>${dates[i]}</small></div><div class="wk-ic">${WX.icon(A.kindOf(d.code), false)}</div>
        <div class="wk-t"><span>${A.fmt(d.tmin)}°</span><div class="wk-bar"><i style="left:${l.toFixed(1)}%;width:${w.toFixed(1)}%"></i></div><span>${A.fmt(d.tmax)}°</span></div>
        <div class="wk-r"><b>${Math.round(d.pop)}%</b><small>${U.rain(d.precip || 0)} ${U.mmu}</small></div>
        <div class="wk-s">${d.sun !== undefined ? `<b>${n1(d.sun)}</b><small>Std. Sonne</small>` : ''}</div></div>`;
    }).join('');
    const past = hist && hist.days ? hist.days.slice(0, -1).slice(-7).reduce((a, d) => a + (d.precip || 0), 0) : null;
    const next = days.slice(0, 7).reduce((a, d) => a + (d.precip || 0), 0);
    box.innerHTML = `<div class="pn-head">Wochenübersicht<b>${esc((A.curLoc() || {}).name || '')}</b></div><div class="wk-list">${rows}</div>
      <div class="wk-foot"><span>Regen letzte 7 Tage <b>${past === null ? '–' : U.rain(past) + ' ' + U.mmu}</b></span><span>nächste 7 Tage <b>${U.rain(next)} ${U.mmu}</b></span></div>`;
    if (window.LiquidTheme) LiquidTheme.refresh();
  }

  /* ───────── Tipps & Raumluft: Raumluft, Aktivitäten, Solar, Niederschlag ───────── */
  const winOf = (list, ok) => { let best = null, cur = null; list.forEach((h, i) => { if (ok(h)) { cur = cur ? { s: cur.s, e: i } : { s: i, e: i }; if (!best || cur.e - cur.s > best.e - best.s) best = { ...cur }; } else cur = null; }); return best; };
  const span = (list, w) => `${list[w.s].h}–${list[w.e].h + 1} Uhr`;
  function roomCardOne(r, d, title) {
    const win = Room.winText(r), winHtml = win ? `<div class="sk-sub win${Room.winOpen(r) ? ' win-open' : ''}">${esc(win)}</div>` : '';
    if (!r.co2 || r.co2.value === null || r.co2.value === undefined) {
      const sub = [r.temp && r.temp.value != null ? `${n1(r.temp.value)} ${r.temp.unit || '°C'}` : '', r.hum && r.hum.value != null ? `${Math.round(r.hum.value)} % Luftfeuchte` : '', win].filter(Boolean).join(' · ');
      return `<div class="sk-card w2"><h4>${esc(title)}</h4><div class="sk-empty">${esc(r.error || d.error || sub || 'Kein CO₂-Sensor gefunden – Sensor unter „Raumluft“ in den Einstellungen wählen.')}</div></div>`;
    }
    const v = r.co2.value, lv = Room.level(v), c = Room.COL[lv];
    const sub = [r.temp && r.temp.value != null ? `${n1(r.temp.value)} ${r.temp.unit || '°C'}` : '', r.hum && r.hum.value != null ? `${Math.round(r.hum.value)} % Luftfeuchte` : ''].filter(Boolean).join(' · ');
    return `<div class="sk-card w2 rm"><h4>${esc(title)}</h4><div class="rm-in"><div><div class="sk-big" style="color:${c}">${Math.round(v)}<small>ppm CO₂</small></div><div class="sk-sub" style="color:${c}">${Room.label(v, d)}</div><div class="sk-sub">${esc(sub)}</div>${winHtml}</div><div class="rm-sp">${Room.spark(r.hist, 340, 100, d)}</div></div></div>`;
  }
  function roomCard() {
    const d = window.Room && Room.data();
    if (!d || !d.on) return '';
    const l = Room.rooms();
    return l.map((r, i) => roomCardOne(r, d, i === 0 ? (d.room2 ? 'Raumluft · ' + r.name : 'Raumluft') : 'Raumluft · ' + r.name)).join('');
  }
  function activityCard() {
    const v = A.view(), hs = A.hours(), ni = A.nowIndex(); if (!v || ni < 0) return '';
    const nx = hs.slice(ni, ni + 14).filter((h) => h.h >= 7 && h.h <= 21), rows = [];
    const run = winOf(nx, (h) => h.temp >= 5 && h.temp <= 26 && (h.pop || 0) <= 30 && (h.precip || 0) < 0.2 && (h.gust || 0) < 40);
    rows.push(['#8be28b', 'Joggen · Radfahren', run && run.e - run.s >= 1 ? `${span(nx, run)} · ${A.fmt(nx[run.s].temp)}°, trocken` : 'Heute eher ungünstig']);
    const dry = winOf(nx, (h) => h.temp >= 6 && (h.pop || 0) <= 25 && (h.precip || 0) < 0.1 && (h.hum ?? 70) <= 85);
    rows.push(['#7cc4ff', 'Wäsche draußen', dry && dry.e - dry.s >= 2 ? `${span(nx, dry)} bleibt es trocken` : 'Lieber drinnen trocknen']);
    const past3 = hist && hist.days ? hist.days.slice(0, -1).slice(-3).reduce((a, d) => a + (d.precip || 0), 0) : null;
    const next24 = hs.slice(ni, ni + 24).reduce((a, h) => a + (h.precip || 0), 0);
    let g = 'Boden noch feucht genug';
    if (next24 >= 3) g = `Regen kommt (${U.rain(next24)} ${U.mmu}) – Gießen sparen`;
    else if (v.cur.temp >= 8 && (past3 === null || past3 < 3)) g = past3 === null ? 'Gießen lohnt sich, kaum Regen in Sicht' : `Gießen lohnt sich – nur ${U.rain(past3)} ${U.mmu} Regen in 3 Tagen`;
    rows.push(['#ffd23f', 'Garten · Gießen', g]);
    return `<div class="sk-card w2"><h4>Heute unterwegs &amp; im Garten</h4><div class="ac-list">${rows.map((r) => `<div class="ac"><i style="--c:${r[0]}"></i><b>${r[1]}</b><span>${esc(r[2])}</span></div>`).join('')}</div></div>`;
  }
  function solarCard() {
    const v = A.view(), hs = A.hours(), ni = A.nowIndex(); if (!v || ni < 0) return '';
    const days = v.w.daily.slice(0, 5), sun = days[0].sun ?? 0, mx = Math.max(8, ...days.map((d) => d.sun || 0));
    const nx = hs.slice(ni, ni + 18).filter((h) => h.day), best = winOf(nx, (h) => (h.cloud ?? 100) <= 55);
    const rec = sun >= 5 ? 'Heute lohnt sich Waschmaschine &amp; Spülmaschine mittags' : sun >= 2 ? 'Teils sonnig – Geräte eher um die Mittagszeit' : 'Wenig Sonne – kein Solarertrag zu erwarten';
    return `<div class="sk-card"><h4>Sonnenstunden</h4><div class="sk-big">${n1(sun)}<small>Std. heute</small></div><div class="so-bars">${days.map((d, i) => `<div><i style="height:${Math.max(4, ((d.sun || 0) / mx) * 44).toFixed(0)}px"></i><small>${i === 0 ? 'Heute' : A.F('UTC', { weekday: 'short' }).format(new Date(d.date + 'T12:00:00Z')).replace('.', '')}</small></div>`).join('')}</div>
      ${window.Room && Room.data() && Room.data().room2 ? '' : `<div class="sk-sub" style="font-size:16px;line-height:1.25">${rec}${best && best.e - best.s >= 1 ? ` · ${span(nx, best)}` : ''}</div>`}</div>`;
  }
  function rainHistCard() {
    const v = A.view(); if (!v) return '';
    const pastD = hist && hist.days ? hist.days.slice(0, -1).slice(-7) : [], nextD = v.w.daily.slice(0, 7);
    const bars = [...pastD.map((d) => ({ mm: d.precip || 0, p: 1 })), ...nextD.map((d) => ({ mm: d.precip || 0, p: 0 }))], mx = Math.max(5, ...bars.map((b) => b.mm));
    const sp = pastD.reduce((a, d) => a + d.precip, 0), sn = nextD.reduce((a, d) => a + (d.precip || 0), 0);
    let last = '';
    if (hist && hist.hourly) {
      const now = nowStr(), H = hist.hourly, idx = []; H.time.forEach((t, i) => { if (t <= now && asUTC(t) > asUTC(now) - 24 * 3600e3) idx.push(i); });
      if (idx.length > 3) { const T = idx.map((i) => H.temp[i]).filter((x) => x != null), R = idx.reduce((a, i) => a + (H.precip[i] || 0), 0); last = `Letzte 24 h: ${A.fmt(Math.min(...T))}° bis ${A.fmt(Math.max(...T))}° · ${U.rain(R)} ${U.mmu} Regen`; }
    }
    return `<div class="sk-card"><h4>Niederschlag</h4><div class="rh-bars">${bars.map((b, i) => `<i class="${b.p ? 'p' : ''}${i === pastD.length ? ' first' : ''}" style="height:${Math.max(3, (b.mm / mx) * 70).toFixed(0)}px" title="${U.rain(b.mm)} ${U.mmu}"></i>`).join('')}</div>
      <div class="sk-sub" style="font-size:16px;line-height:1.25">Zurück <b>${U.rain(sp)} ${U.mmu}</b> · voraus <b>${U.rain(sn)} ${U.mmu}</b>${last ? `<br>${last}` : ''}</div></div>`;
  }
  let tipsKey = '';
  function renderTips() {
    const box = $('#tips'), v = A.view(); if (!box || !v) return;
    const e = sh.extras, cards = [roomCard()];
    if (e.activity) cards.push(activityCard());
    const small = []; if (e.solar) small.push(solarCard()); if (e.rainhist) small.push(rainHistCard());
    const html = cards.join('') + small.map((c, i) => (i === small.length - 1 && small.length % 2 ? c.replace('class="sk-card"', 'class="sk-card w2"') : c)).join('');
    const key = html + A.tzOf() + Math.floor(v.minutes / 5);
    if (key === tipsKey) return; tipsKey = key;
    box.innerHTML = `<div class="pn-head">Tipps &amp; Raumluft<b>${esc((A.curLoc() || {}).name || '')}</b></div>` + (html.trim() ? `<div class="sk-grid">${html}</div>` : '<div class="sk-empty" style="margin:40px 10px">Hier ist nichts eingeschaltet (Einstellungen → Raumluft / Himmel &amp; Umwelt).</div>');
    if (window.LiquidTheme) LiquidTheme.refresh();
  }

  /* ───────── Nachtmodus ───────── */
  let wakeUntil = 0;
  function nightTick() {
    const el = $('#night'), n = sh.night; if (!el) return;
    let active = false;
    if (n && n.on) {
      const v = A.view();
      if (n.auto && v) { const m = A.localMinutes(A.tzOf()); active = m >= v.ss + 30 || m < v.sr - 20; }   // ab 30 Min. nach Sonnenuntergang bis 20 Min. vor Sonnenaufgang
      else { const h = Math.floor(A.localMinutes(A.tzOf()) / 60); active = n.from === n.to ? false : n.from < n.to ? (h >= n.from && h < n.to) : (h >= n.from || h < n.to); }
    }
    if (Date.now() < wakeUntil) active = false;
    el.className = active ? (n.mode === 'black' ? 'black' : 'dim') : '';
  }
  $('#night').addEventListener('click', () => { wakeUntil = Date.now() + 60e3; nightTick(); });
  ['mousedown', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => { if (Date.now() < wakeUntil) wakeUntil = Math.max(wakeUntil, Date.now() + 60e3); }, { passive: true }));
  setInterval(nightTick, 15e3);

  /* ───────── Regen-Countdown (große Einblendung kurz vor Regen) ───────── */
  let rainShown = '', rainHide = 0;
  function rainStart() {
    const w = A.state.weather, m = w && w.minutely; if (!m || !m.time || m.time.length < 5) return null;
    const now = nowStr(), T = m.time, P = m.precip.map((x) => x || 0); let i0 = 0; T.forEach((t, i) => { if (t <= now) i0 = i; });
    if (P[i0] >= 0.1) return { wet: true };
    for (let j = i0 + 1; j < T.length; j++) if (P[j] >= 0.1) {
      let k = j; while (k < T.length && P[k] >= 0.1) k++;
      return { wet: false, key: T[j], min: Math.max(0, Math.round((asUTC(T[j]) - 15 * 60000 - asUTC(now)) / 60000)), len: k >= T.length ? null : (k - j) * 15 };
    }
    return null;
  }
  function rainAlertShow(min, len) {
    const el = $('#rain-alert'); if (!el) return;
    el.innerHTML = `<div class="ra-ic">${WX.icon('rain', false)}</div><div><div class="ra-t">${min <= 2 ? 'Regen beginnt gleich' : `Regen in ca. ${r5(min)} Min.`}</div><div class="ra-s">${len ? `dauert ca. ${r5(len)} Min.` : 'hält länger an'} · Wäsche, Fenster und Auto im Blick behalten</div></div>`;
    if (sh.voice && sh.voice.on && window.Voice) Voice.say(min <= 2 ? 'Es fängt gleich an zu regnen.' : `Achtung, in etwa ${r5(min)} Minuten beginnt es zu regnen.`, 'rain-alert', 20 * 60e3);
    el.classList.add('on'); clearTimeout(rainHide); rainHide = setTimeout(() => el.classList.remove('on'), 14000);
  }
  function rainAlertTick() {
    const cfg = sh.rainAlert; if (!cfg || !cfg.on) return;
    const r = rainStart();
    if (!r) { if (!rainHide) rainShown = ''; return; }
    if (r.wet) return;
    if (r.min <= (cfg.min || 15) && r.key !== rainShown) { rainShown = r.key; rainAlertShow(r.min, r.len); }
  }
  setInterval(rainAlertTick, 30e3);

  /* ───────── Wischgesten: links/rechts wechselt die Anzeige ───────── */
  (function () {
    let st = null;
    const blocked = (t) => !!t.closest('#modal,#warn-pop,.expand,#co2-pop,button,a,input,select,textarea,.leaflet-control') || (window.Details && Details.isOpen());
    document.addEventListener('pointerdown', (e) => { st = sh.gestures && !blocked(e.target) ? { x: e.clientX, y: e.clientY, t: Date.now() } : null; }, { passive: true });
    document.addEventListener('pointerup', (e) => {
      if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y, dt = Date.now() - st.t; st = null;
      if (Math.abs(dx) < Math.max(90, innerWidth * 0.07) || Math.abs(dy) > Math.abs(dx) * 0.6 || dt > 900) return;
      const list = sh.panels; if (list.length < 2) return;
      const i = Math.max(0, list.indexOf(A.curPanel())), n = list[(i + (dx < 0 ? 1 : list.length - 1)) % list.length];
      A.setPanel(n, true);
    }, { passive: true });
    document.addEventListener('pointercancel', () => { st = null; }, { passive: true });
  })();

  /* ───────── Leerlauf-Uhr ───────── */
  let lastAct = Date.now(), idleOn = false;
  const idleEl = $('#idle');
  function idleRender() {
    const v = A.view(); if (!v || !idleEl) return;
    const t = A.F(A.tzOf(), { hour: '2-digit', minute: '2-digit' }).format(new Date()), d = A.F(A.tzOf(), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    idleEl.innerHTML = `<div class="id-t">${t}</div><div class="id-d">${esc(d)}</div><div class="id-w"><span class="id-ic">${WX.icon(A.kindOf(v.cur.code), v.night)}</span><b>${A.fmt(v.cur.temp)}°</b></div><div class="id-s">${esc(A.condText(v.cur.code))}</div>`;
  }
  function idleTick() {
    const c = sh.idle; if (!idleEl) return;
    const want = !!(c && c.on) && Date.now() - lastAct > (c.min || 5) * 60e3 && !(window.Details && Details.isOpen());
    if (want) { idleRender(); }
    if (want !== idleOn) { idleOn = want; idleEl.classList.toggle('on', want); }
  }
  ['pointerdown', 'keydown', 'wheel'].forEach((ev) => document.addEventListener(ev, () => { lastAct = Date.now(); if (idleOn) idleTick(); }, { passive: true }));
  setInterval(idleTick, 5e3);

  /* ───────── Jahreszeiten-Deko (Herbstlaub, Schnee, Blüten) ───────── */
  let seasonKey = '';
  function seasonOf() {
    const p = A.F(A.tzOf(), { month: 'numeric', day: 'numeric' }).formatToParts(new Date()), m = +p.find((x) => x.type === 'month').value, d = +p.find((x) => x.type === 'day').value;
    if ((m === 9 && d >= 22) || m === 10 || m === 11) return 'leaf';
    if (m === 12 || m === 1 || m === 2) return 'snow';
    if (m === 4) return 'blossom';
    return '';
  }
  function seasonTick() {
    const el = $('#season'); if (!el) return;
    const perf = A.prefs.perf, n = { high: 16, mid: 10, low: 6, min: 0 }[perf] ?? 10, kind = sh.season && !A.urlLock.has('season') ? seasonOf() : '';
    const key = kind + n; if (key === seasonKey) return; seasonKey = key;
    if (!kind || !n) { el.innerHTML = ''; return; }
    const cols = { leaf: ['#e8892b', '#c9501f', '#f2b134', '#a8461b'], snow: ['#ffffff'], blossom: ['#ffc7dd', '#ffe1ec', '#ffb0cf'] }[kind];
    let h = ''; for (let i = 0; i < n; i++) {
      const r = (a, b) => a + Math.random() * (b - a);
      h += `<i class="${kind}" style="left:${r(2, 98).toFixed(1)}%;--d:${r(11, 24).toFixed(1)}s;--dl:-${r(0, 22).toFixed(1)}s;--dx:${r(-160, 160).toFixed(0)}px;--rot:${r(-540, 540).toFixed(0)}deg;--sz:${kind === 'snow' ? r(6, 14).toFixed(0) : r(18, 30).toFixed(0)}px;--c:${cols[i % cols.length]}"></i>`;
    }
    el.innerHTML = h;
  }
  setInterval(seasonTick, 60e3);

  /* ───────── Verdrahtung ───────── */
  let first = true;
  const all = () => { renderHints(); renderHours(); renderWeek(); renderTips(); renderSky(); seasonTick(); rainAlertTick(); if (first && A.state.weather) { first = false; loadExtras(); loadHA(); } };
  document.addEventListener('wx:render', all);
  document.addEventListener('wx:reload', () => { hintKey.s = ''; hoursKey = ''; skyKey = ''; tipsKey = ''; weekKey = ''; extras = null; hist = null; rainShown = ''; loadExtras(); loadHA(); });
  document.addEventListener('wx:room', () => { tipsKey = ''; hintKey.s = ''; renderTips(); renderHints(); });
  document.addEventListener('wx:settings', () => { hintKey.s = ''; skyKey = ''; tipsKey = ''; weekKey = ''; seasonKey = ''; hoursKey = ''; nightTick(); all(); const k = JSON.stringify([sh.extras.air, sh.extras.pollen, sh.extras.flood]); if (k !== extrasKey) { extrasKey = k; loadExtras(); } loadHA(); });
  setInterval(loadExtras, 30 * 60e3);
  setInterval(loadHA, 60e3);
  setInterval(() => { hintKey.s = ''; renderHints(); renderSky(); renderTips(); renderWeek(); }, 60e3);
  nightTick(); extrasKey = JSON.stringify([sh.extras.air, sh.extras.pollen, sh.extras.flood]);
  window.Extras = { renderHints, renderHours, renderSky, renderTips, renderWeek, loadExtras, loadHA, nightTick, rainAlertShow, idleTick };
})();
