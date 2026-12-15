/* Wettermonitor – Panel „Alltag & Zuhause“: Trockenindex, Schwüle, Sternenhimmel, Heizungs-Tipp, Chronik/Rekorde und frei wählbare
   Home-Assistant-Kacheln (z. B. Strom, Solar). Alle Berechnungen laufen aus den vorhandenen Wetterdaten (WXApp). */
(function () {
  const A = window.WXApp, $ = (s) => document.querySelector(s);
  const esc = A.esc, sh = A.shared;
  let chron = null, tilesData = null, key = '', first = true;
  const n1 = (v) => (v === null || v === undefined || isNaN(v) ? '–' : (Math.round(v * 10) / 10).toFixed(1).replace('.', (window.WM_DEC || ',')).replace('-', '−'));
  const dFmt = (iso) => A.F('UTC', { day: 'numeric', month: 'numeric' }).format(new Date(iso + 'T12:00:00Z'));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ───────── Trockenindex für Wäsche draußen (0–100) ───────── */
  function dryIdx(h) {
    const T = h.temp ?? 10, RH = h.hum ?? 70, es = 0.6108 * Math.exp((17.27 * T) / (T + 237.3)), vpd = es * (1 - RH / 100);
    let s = Math.min(60, (vpd / 1.2) * 60) + Math.min(25, h.wind || 0) + (1 - (h.cloud ?? 50) / 100) * 15;
    if (T < 3) s = Math.min(s, 12); else if (T < 8) s *= 0.6;
    if ((h.precip || 0) >= 0.1 || (h.pop || 0) >= 50) s *= 0.25; else if ((h.pop || 0) >= 30) s *= 0.7;
    return clamp(Math.round(s), 0, 100);
  }
  const DRY_L = [[25, 'Trocknet kaum', '#ff453a'], [50, 'Mäßig', '#ff9f1c'], [75, 'Gut', '#8be28b'], [101, 'Sehr gut', '#5ee2c4']];
  const dryLv = (i) => DRY_L.find((x) => i < x[0]);
  function dryCard() {
    const v = A.view(), hs = A.hours(), ni = A.nowIndex(); if (!v || ni < 0) return '';
    const cur = hs[ni], idx = dryIdx(cur), l = dryLv(idx), hour = hs[ni].h;
    const day = hour < 19 ? cur.date : (hs[ni + 24] || {}).date, seq = hs.filter((h, i) => h.date === day && h.h >= 8 && h.h <= 19 && i >= ni);
    let best = null, run = null;
    seq.forEach((h, i) => { if (dryIdx(h) >= 50) { run = run ? { s: run.s, e: i } : { s: i, e: i }; if (!best || run.e - run.s > best.e - best.s) best = { ...run }; } else run = null; });
    const when = hour < 19 ? 'Heute' : 'Morgen';
    const sub = best && best.e - best.s >= 1 ? `${when} am besten ${seq[best.s].h}–${seq[best.e].h + 1} Uhr` : `${when} besser drinnen trocknen`;
    return `<div class="sk-card"><h4>Wäsche draußen</h4><div class="sk-big" style="color:${l[2]}">${idx}<small>/100</small></div><div class="sk-sub" style="color:${l[2]}">${l[1]}</div><div class="mt" style="--c:${l[2]}"><i style="width:${Math.max(4, idx)}%"></i></div><div class="sk-sub" style="font-size:16px;line-height:1.25">${esc(sub)}</div></div>`;
  }

  /* ───────── Schwüle / Taupunkt ───────── */
  const MUG = [[5, 'Trockene Luft', '#9fd8ff'], [10, 'Angenehm', '#5ee2c4'], [13, 'Etwas feucht', '#8be28b'], [16, 'Leicht schwül', '#ffd23f'], [18, 'Schwül', '#ff9f1c'], [21, 'Sehr schwül', '#ff453a'], [99, 'Drückend', '#bf5af2']];
  const dew = (T, RH) => { const g = Math.log(Math.max(1, RH) / 100) + (17.62 * T) / (243.12 + T); return (243.12 * g) / (17.62 - g); };
  function muggyCard() {
    const v = A.view(); if (!v) return '';
    const T = v.cur.temp, RH = v.cur.hum ?? 60, td = dew(T, RH), l = MUG.find((x) => td < x[0]);
    const tip = td >= 16 ? 'Kreislauf schonen, viel trinken' : RH < 35 && T < 12 ? 'Heizungsluft trocken – Wasser aufstellen' : RH >= 75 && T > 5 ? 'Feuchte Luft – Wäsche trocknet langsam' : 'Gut für Aufenthalt draußen';
    return `<div class="sk-card"><h4>Luftgefühl</h4><div class="sk-big" style="color:${l[2]};font-size:34px">${l[1]}</div><div class="sk-sub">Taupunkt ${U.t1(td)}° · gefühlt ${U.t1(v.cur.feels)}°</div><div class="sk-sub" style="font-size:16px;line-height:1.25">${esc(tip)} · ${Math.round(RH)} % Luftfeuchte</div></div>`;
  }

  /* ───────── Sternenhimmel heute Nacht ───────── */
  function starsCard() {
    const v = A.view(), hs = A.hours(), ni = A.nowIndex(); if (!v || ni < 0) return '';
    const seq = []; for (let i = ni; i < Math.min(hs.length, ni + 30) && seq.length < 6; i++) { const h = hs[i]; if (h.h >= 22 || h.h <= 3) seq.push(h); else if (seq.length) break; }
    const ph = A.moonPhase(), lit = Math.round(((1 - Math.cos(ph * 2 * Math.PI)) / 2) * 100);
    if (seq.length < 2) return `<div class="sk-card"><h4>Sternenhimmel</h4><div class="sk-big" style="font-size:30px">–</div><div class="sk-sub">Für die Nacht noch keine Vorhersage</div></div>`;
    const cl = Math.round(seq.reduce((a, h) => a + (h.cloud ?? 50), 0) / seq.length), wet = seq.some((h) => (h.precip || 0) >= 0.1 || (h.pop || 0) >= 50);
    const [t, c] = wet ? ['Regen möglich', '#7d8ba8'] : cl <= 20 && lit < 50 ? ['Sehr gute Sicht', '#5ee2c4'] : cl <= 20 ? ['Klar, heller Mond', '#8be28b'] : cl <= 40 ? ['Gute Sicht', '#8be28b'] : cl <= 70 ? ['Teils bewölkt', '#ffd23f'] : ['Bedeckt', '#7d8ba8'];
    const a = seq[0].h, b = seq[seq.length - 1].h;
    return `<div class="sk-card"><h4>Sternenhimmel</h4><div class="sk-big" style="color:${c};font-size:34px">${t}</div><div class="sk-sub">Wolken Ø ${cl} % · Mond ${lit} % hell</div><div class="sk-sub" style="font-size:16px;line-height:1.25">${String(a).padStart(2, '0')}–${String((b + 1) % 24).padStart(2, '0')} Uhr${lit >= 70 && !wet ? ' · Vollmond-Nächte sind hell' : ''}</div></div>`;
  }

  /* ───────── Heizungs-Tipp ───────── */
  function heat() {
    const v = A.view(); if (!v || !v.all[1]) return null;
    const a = v.all[0], b = v.all[1], d = b.tmax - a.tmax;
    if (d >= 5) return { kind: 'warm', c: '#ffb36b', d, t: `Morgen ${U.dt1(d)}° wärmer (bis ${U.tr(b.tmax)}°) – Heizung heute Abend runterdrehen`, head: 'Wärmer' };
    if (d <= -5) return { kind: 'cold', c: '#9fd8ff', d, t: `Morgen ${U.dt1(-d)}° kälter (nur ${U.tr(b.tmax)}°) – Heizung rechtzeitig hochdrehen`, head: 'Kälter' };
    if (a.tmax >= 20) return { kind: 'off', c: '#8be28b', d, t: `Heute bis ${U.tr(a.tmax)}° – Heizung kann aus bleiben`, head: 'Heizung aus', soft: true };
    if (a.tmax <= 3) return { kind: 'frost', c: '#9fd8ff', d, t: `Frosttag (bis ${U.tr(a.tmax)}°) – Heizung nicht zu weit runterdrehen`, head: 'Frosttag', soft: true };
    return { kind: 'norm', c: '#7cc4ff', d, t: `Heute ${U.tr(a.tmax)}°, morgen ${U.tr(b.tmax)}° – normale Heizleistung`, head: 'Normal', soft: true };
  }
  function heatCard() {
    const h = heat(), v = A.view(); if (!h || !v) return '';
    return `<div class="sk-card"><h4>Heizung</h4><div class="sk-big" style="color:${h.c};font-size:34px">${h.head}</div><div class="sk-sub">Heute ${U.tr(v.all[0].tmax)}° → morgen ${U.tr(v.all[1].tmax)}°</div><div class="sk-sub" style="font-size:16px;line-height:1.25">${esc(h.t)}</div></div>`;
  }

  /* ───────── Chronik & Rekorde ───────── */
  function chronCard() {
    const v = A.view();
    if (!chron) return `<div class="sk-card w2"><h4>Chronik &amp; Rekorde</h4><div class="sk-empty">Lade Langzeitdaten …</div></div>`;
    const rows = [];
    if (chron.today) {
      const t = chron.today, d = v ? v.today.tmax - t.avgmax : null;
      rows.push(['#ffb36b', 'Dieser Tag', `Mittel seit ${chron.since}: ↑${U.t1(t.avgmax)}° ↓${U.t1(t.avgmin)}°${d !== null ? ` · heute ${d >= 0 ? U.dt1(d) + '° wärmer' : U.dt1(-d) + '° kälter'}` : ''}`]);
      rows.push(['#ff9f1c', 'Tagesrekord', `↑${U.t1(t.recmax.v)}° (${t.recmax.y}) · ↓${U.t1(t.recmin.v)}° (${t.recmin.y}) · nass ${U.rain(t.recrain.v)} ${U.mmu} (${t.recrain.y})`]);
    }
    if (chron.last30) {
      const l = chron.last30, dt = l.avg - l.clim;
      rows.push(['#7cc4ff', 'Letzte 30 Tage', `Ø ${U.t1(l.avg)}° (${dt >= 0 ? '+' : ''}${U.dt1(dt)}° zum Mittel) · Regen ${U.imp ? U.rain(l.rain) : Math.round(l.rain)} ${U.mmu} (Mittel ${U.imp ? U.rain(l.climRain) : Math.round(l.climRain)} ${U.mmu})`]);
    }
    if (chron.year) {
      const y = chron.year;
      rows.push(['#ffd23f', `Jahr ${chron.end.slice(0, 4)}`, `heißester ${U.t1(y.hot.v)}° (${dFmt(y.hot.d)}) · kältester ${U.t1(y.cold.v)}° (${dFmt(y.cold.d)}) · nass ${U.rain(y.wet.v)} ${U.mmu} (${dFmt(y.wet.d)})`]);
    }
    if (!rows.length) return `<div class="sk-card w2"><h4>Chronik &amp; Rekorde</h4><div class="sk-empty">Keine Langzeitdaten für diesen Ort.</div></div>`;
    return `<div class="sk-card w2"><h4>Chronik &amp; Rekorde</h4><div class="ac-list ch">${rows.map((r) => `<div class="ac"><i style="--c:${r[0]}"></i><b>${esc(r[1])}</b><span>${esc(r[2])}</span></div>`).join('')}</div></div>`;
  }

  /* ───────── Zuhause-Kacheln (Home Assistant) ───────── */
  function tileVal(t) {
    if (t.value === null || t.value === undefined) return ['–', ''];
    if (t.unit === 'W' && Math.abs(t.value) >= 1000) return [n1(t.value / 1000).replace(/,0$/, ''), 'kW'];
    const dec = Math.abs(t.value) >= 100 ? 0 : Math.abs(t.value) >= 10 ? 1 : 2;
    return [(Math.round(t.value * 10 ** dec) / 10 ** dec).toFixed(dec).replace('.', (window.WM_DEC || ',')).replace('-', '−'), t.unit];
  }
  function tilesCard() {
    if (!tilesData || !tilesData.configured) return '';
    const L = tilesData.tiles || []; if (!L.length) return '';
    return `<div class="sk-card w2"><h4>Zuhause</h4><div class="hm-tiles">${L.map((t) => { const [v, u] = tileVal(t); return `<div class="hm-t"><div class="sk-big">${v}<small>${esc(u)}</small></div><div class="sk-sub">${esc(t.label)}</div></div>`; }).join('')}</div></div>`;
  }

  /* ───────── Panel zeichnen ───────── */
  function render() {
    const box = $('#home'), v = A.view(); if (!box || !v) return;
    const e = sh.extras, cards = [];
    if (e.home) cards.push(tilesCard());
    const small = [];
    if (e.dry) small.push(dryCard()); if (e.muggy) small.push(muggyCard()); if (e.stars) small.push(starsCard()); if (e.heating) small.push(heatCard());
    const wide = e.chronik ? chronCard() : '';
    const html = cards.join('') + small.map((c, i) => (i === small.length - 1 && small.length % 2 ? c.replace('class="sk-card"', 'class="sk-card w2"') : c)).join('') + wide;
    const k = html + A.tzOf() + Math.floor(v.minutes / 5);
    if (k === key) return; key = k;
    box.innerHTML = `<div class="pn-head">Alltag &amp; Zuhause<b>${esc((A.curLoc() || {}).name || '')}</b></div>` +
      (html.trim() ? `<div class="sk-grid">${html}</div>` : '<div class="sk-empty" style="margin:40px 10px">Hier ist nichts eingeschaltet (Einstellungen → Himmel &amp; Umwelt).</div>');
    if (window.LiquidTheme) LiquidTheme.refresh();
  }
  async function loadChron() {
    if (!sh.extras.chronik) return;
    try { const j = await A.getJSON('/api/chronicle?' + A.lq()); chron = j.data || null; } catch (err) { /* alte Daten behalten */ }
    key = ''; render();
  }
  async function loadTiles() {
    if (!sh.extras.home) { tilesData = null; key = ''; render(); return; }
    try { tilesData = await A.getJSON('/api/tiles'); } catch (err) { /* alte Daten behalten */ }
    key = ''; render();
  }

  document.addEventListener('wx:render', () => { render(); if (first && A.state.weather) { first = false; loadChron(); loadTiles(); } });
  document.addEventListener('wx:reload', () => { chron = null; key = ''; loadChron(); loadTiles(); });
  document.addEventListener('wx:settings', () => { key = ''; render(); loadChron(); loadTiles(); });
  setInterval(loadTiles, 30e3); setInterval(loadChron, 6 * 3600e3); setInterval(render, 60e3);
  window.Home = { render, heat, dryIdx, dew };
})();
