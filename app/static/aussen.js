/* Wettermonitor – Seite /aussen: Sensordaten aus Home Assistant */
(function () {
  const go = (u) => (window.PageFx ? PageFx.go(u) : (location.href = u));
  const $ = (s) => document.querySelector(s);
  const Q = new URLSearchParams(location.search);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let tz = 'Europe/Berlin', wx = null, ha = null;
  const fc = {};
  const F = (o) => fc[JSON.stringify(o)] || (fc[JSON.stringify(o)] = new Intl.DateTimeFormat('de-DE', { timeZone: tz, ...o }));
  const n1 = (v) => (v === null || v === undefined ? '–' : (Math.round(v * 10) / 10).toFixed(1).replace('.', (window.WM_DEC || ',')).replace('-', '−'));
  const getJSON = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };

  /* Ansicht aus den gespeicherten Einstellungen (wie auf der Hauptseite) */
  { const PERF = { high: 0, mid: 1, low: 2, min: 3 }; let pf = 'high';
    try { const p = JSON.parse(localStorage.getItem('wm-prefs') || '{}'); if (p.perf in PERF) pf = p.perf; else if (p.anim === 'reduced') pf = 'mid'; } catch (e) { /* ignorieren */ }
    if (Q.get('anim') === 'reduced') pf = 'mid'; if (Q.get('perf') in PERF) pf = Q.get('perf');
    if (window.Scene && Scene.setPerf) Scene.setPerf(PERF[pf]);
    let th = 'standard'; try { th = JSON.parse(localStorage.getItem('wm-prefs') || '{}').theme || 'standard'; } catch (e) { /* ignorieren */ }
    if (Q.get('theme') === 'liquid' || Q.get('theme') === 'standard') th = Q.get('theme');
    if (window.LiquidTheme) { LiquidTheme.setLevel(PERF[pf]); if (th === 'liquid') LiquidTheme.enable(); } }

  /* Wechsel zwischen den Seiten: ?swap=45 (Sekunden) – Hauptseite und /aussen im Wechsel */
  if (+Q.get('swap') > 4) setTimeout(() => { go('/' + location.search); }, +Q.get('swap') * 1000);
  $('#back').href = '/' + location.search.replace(/[?&]swap=\d+/, '').replace(/^&/, '?');

  /* ───────── Hintergrund passend zum Wetter ───────── */
  const kindOf = (c) => (c === 0 ? 'clear' : c === 1 ? 'mostly' : c === 2 ? 'partly' : c === 3 ? 'cloudy' : c === 45 || c === 48 ? 'fog' : c >= 51 && c <= 57 ? 'drizzle' :
    [61, 63, 66, 80, 81].includes(c) ? 'rain' : [65, 67, 82].includes(c) ? 'heavy' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c >= 95 ? 'thunder' : 'cloudy');
  const minsOf = (s) => +s.slice(11, 13) * 60 + +s.slice(14, 16);
  const nowMin = () => { const p = F({ hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); return (+p.find((x) => x.type === 'hour').value % 24) * 60 + +p.find((x) => x.type === 'minute').value; };
  const moon = () => { const syn = 29.530588853, d = (Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000; return (((d % syn) + syn) % syn) / syn; };
  function scene(instant) {
    const d0 = wx ? wx.daily[0] : null;
    Scene.update({ sceneId: wx ? kindOf(wx.current.code) : 'clear', minutes: nowMin(), sunrise: d0 ? minsOf(d0.sunrise) : 450, sunset: d0 ? minsOf(d0.sunset) : 1100,
      windKmh: wx ? wx.current.wind : 8, windDir: wx ? wx.current.wind_dir : 250, moonPhase: moon(), heavy: false, instant, boot: !wx });
  }
  function clock() {
    $('#clock').textContent = F({ hour: '2-digit', minute: '2-digit' }).format(new Date());
    $('#date').textContent = F({ weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  }

  /* ───────── Diagramm ───────── */
  /* Messwerte auf ein gleichmäßiges Raster (10 Minuten) bringen: Mittelwert je Intervall, Lücken mit dem letzten Wert füllen,
     danach leicht glätten – so entstehen keine Spitzen durch Sensor-Rauschen oder unregelmäßige Meldungen. */
  function resample(raw, t0, t1, step) {
    const pts = raw.map((p) => [new Date(p[0]).getTime(), p[1]]).filter((p) => !isNaN(p[0]) && p[1] !== null).sort((a, b) => a[0] - b[0]);
    if (!pts.length) return [];
    const n = Math.round((t1 - t0) / step) + 1, out = [];
    let i = 0, last = pts[0][1];
    for (let k = 0; k < n; k++) {
      const t = t0 + k * step, hi = t + step / 2, lo = t - step / 2;
      let sum = 0, c = 0;
      while (i < pts.length && pts[i][0] <= hi) { if (pts[i][0] > lo) { sum += pts[i][1]; c++; } last = pts[i][1]; i++; }
      out.push([t, c ? sum / c : last]);
    }
    for (let pass = 0; pass < 2; pass++) {
      const v = out.map((p) => p[1]);
      for (let k = 1; k < out.length - 1; k++) out[k][1] = (v[k - 1] + 2 * v[k] + v[k + 1]) / 4;
    }
    return out;
  }
  function chart(s, color) {
    const W = 736, H = 330, pl = 52, pr = 16, pt = 16, pb = 34;
    const t1 = Date.now(), t0 = t1 - 24 * 3600e3, raw = (s.history || []).slice();
    if (s.value !== null) raw.push([new Date(t1).toISOString(), s.value]);
    const pts = resample(raw, t0, t1, 10 * 60e3);
    if (pts.length < 2) return '<div style="opacity:.6;padding:30px 0">Noch kein Verlauf verfügbar</div>';
    pts[pts.length - 1][1] = s.value !== null ? s.value : pts[pts.length - 1][1];
    let lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1]));
    const minSpan = s.unit === '%' ? 12 : 5, mid = (lo + hi) / 2;
    if (hi - lo < minSpan) { lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
    const pad = (hi - lo) * .12; lo = Math.floor(lo - pad); hi = Math.ceil(hi + pad);
    const x = (t) => pl + ((t - t0) / (t1 - t0)) * (W - pl - pr), y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    const sm = pts.map((p) => [x(p[0]), y(p[1])]);
    let path = 'M' + sm[0][0].toFixed(1) + ',' + sm[0][1].toFixed(1);
    for (let i = 0; i < sm.length - 1; i++) {
      const a = sm[i - 1] || sm[i], b = sm[i], c = sm[i + 1], e = sm[i + 2] || c;
      path += ' C' + (b[0] + (c[0] - a[0]) / 6).toFixed(1) + ',' + (b[1] + (c[1] - a[1]) / 6).toFixed(1) + ' ' + (c[0] - (e[0] - b[0]) / 6).toFixed(1) + ',' + (c[1] - (e[1] - b[1]) / 6).toFixed(1) + ' ' + c[0].toFixed(1) + ',' + c[1].toFixed(1);
    }
    const gid = 'g' + Math.abs(hash(s.id));
    let g = '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity=".42"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>';
    const steps = 4;
    for (let i = 0; i <= steps; i++) { const v = lo + ((hi - lo) * i) / steps, yy = y(v); g += '<line class="gl" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '"/><text x="' + (pl - 10) + '" y="' + (yy + 5) + '" text-anchor="end">' + Math.round(v) + '</text>'; }
    { const hs = 3600e3; let t = Math.ceil(t0 / hs) * hs;
      for (; t <= t1; t += hs) { const hh = +F({ hour: '2-digit', hour12: false }).formatToParts(new Date(t)).find((q) => q.type === 'hour').value % 24; if (hh % 6) continue;
        g += '<text x="' + x(t).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + String(hh).padStart(2, '0') + ':00</text>'; } }
    const last = sm[sm.length - 1];
    g += '<path d="' + path + ' L' + last[0].toFixed(1) + ',' + (H - pb) + ' L' + sm[0][0].toFixed(1) + ',' + (H - pb) + ' Z" fill="url(#' + gid + ')"/>';
    g += '<path d="' + path + '" fill="none" stroke="' + color + '" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>';
    g += '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="7" fill="' + color + '" stroke="#fff" stroke-width="2.5"/>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' + g + '</svg>';
  }
  const fmtV = (s) => (s.value === null ? '–' : /%|hPa/.test(s.unit) || Math.abs(s.value) >= 100 ? String(Math.round(s.value)) : n1(s.value));
  const mini = (s) => { const st = stats(s); return '<div class="ha-mini glass"><h3>' + esc(s.label) + '</h3><div class="v">' + fmtV(s) + '<small>' + esc(s.unit) + '</small></div>' + (st ? '<div class="mm">↑ ' + n1(st.max) + '  ↓ ' + n1(st.min) + '</div>' : '') + '</div>'; };
  /* mittlere Abweichung der Messwerte von der Vorhersage (heute, stündlich) */
  function maeToday(s) {
    if (!wx || !wx.hourly || !s.history) return null;
    const key = (t) => { const p = F({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(new Date(t)); const g = (k) => p.find((x) => x.type === k).value; return g('year') + '-' + g('month') + '-' + g('day') + 'T' + String(+g('hour') % 24).padStart(2, '0'); };
    const toS = (c) => (c !== null && c !== undefined && /F/.test(s.unit || '') ? c * 9 / 5 + 32 : c);   // Vorhersage in der Einheit des Sensors
    const fc = {}; wx.hourly.time.forEach((t, i) => { fc[t.slice(0, 13)] = toS(wx.hourly.temp[i]); });
    const today = key(Date.now()).slice(0, 10); let sum = 0, n = 0;
    s.history.forEach((p) => { const k = key(p[0]); if (k.slice(0, 10) === today && fc[k] !== undefined && fc[k] !== null && p[1] !== null) { sum += Math.abs(p[1] - fc[k]); n++; } });
    return n >= 6 ? sum / n : null;
  }
  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
  const COLORS = ['#ffffff', '#8fd2ff', '#ffd68a', '#9be3b0'];
  const stats = (s) => { const v = (s.history || []).map((p) => p[1]); if (s.value !== null) v.push(s.value); return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null; };
  const dew = (t, rh) => { const g = Math.log(Math.max(rh, 1) / 100) + (17.62 * t) / (243.12 + t); return (243.12 * g) / (17.62 - g); };

  /* ───────── Rendern ───────── */
  function render() {
    const msg = $('#ha-msg');
    $('#ha-title').textContent = ha && ha.title ? ha.title : 'Außen';
    if (!ha || !ha.configured || ha.error || !(ha.sensors || []).length) {
      $('#t-num').textContent = '–'; $('#cond-text').textContent = ''; $('#cond-sub').textContent = '';
      $('#ha-cards').innerHTML = ''; $('#ha-charts').style.display = 'none';
      msg.hidden = false;
      msg.innerHTML = ha && ha.configured === false ? 'Home Assistant ist noch nicht eingerichtet<small>HA_URL und HA_TOKEN in der docker-compose.yml eintragen</small>'
        : esc((ha && ha.error) || 'Keine Daten') + '<small>Es wird alle 30 Sekunden erneut versucht</small>';
      return;
    }
    msg.hidden = true; $('#ha-charts').style.display = '';
    const S = ha.sensors, main = S[0], st = stats(main);
    const isDeg = /°/.test(main.unit);
    { const n = main.value === null ? null : Math.round(main.value * 10) / 10; const a = n === null ? '–' : Math.abs(Math.round(n)); $('#t-num').innerHTML = (n !== null && n < 0 ? '<span class="neg">–</span>' : '') + a; }
    $('#t-unit').textContent = isDeg ? '°' : ' ' + main.unit;
    $('#cond-text').textContent = main.label;
    $('#cond-sub').textContent = st ? '24 h: ↑' + n1(st.max) + (isDeg ? '°' : ' ' + main.unit) + '  ↓' + n1(st.min) + (isDeg ? '°' : ' ' + main.unit) : '';

    // Vergleich Messwert ↔ Vorhersage
    { const cmp = $('#cond-cmp'); cmp.textContent = '';
      if (isDeg && wx && main.value !== null && wx.current) {
        const f = /F/.test(main.unit || '') ? wx.current.temp * 9 / 5 + 32 : wx.current.temp, d = main.value - f, mae = maeToday(main);
        cmp.textContent = 'Vorhersage ' + n1(f) + '° · Abweichung ' + (d > 0.05 ? '+' : '') + n1(d) + '°' + (mae !== null ? ' · Ø heute ' + n1(mae) + '°' : '');
      } }

    // Karten für weitere Sensoren (ab 4 Sensoren als kompakte Kacheln)
    const many = S.length > 3;
    $('#ha-cards').className = 'ha-cards' + (many ? ' many' : '');
    const cards = many ? S.slice(1, 8).map(mini).join('') : S.slice(1, 3).map((s, i) => {
      const hum = s.device_class === 'humidity' || s.unit === '%', s2 = stats(s);
      let viz = '', kv = '';
      const val = s.value === null ? '–' : Math.round(s.value);
      if (hum && s.value !== null) {
        const yy = 340 - (340 * Math.max(4, Math.min(100, s.value))) / 100, wave = 'M0 0q50-14 100 0t100 0t100 0t100 0t100 0t100 0V400H0Z';
        viz = '<svg viewBox="0 0 340 340"><defs><clipPath id="hc' + i + '"><circle cx="170" cy="170" r="150"/></clipPath><linearGradient id="hg' + i + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd2ff"/><stop offset="1" stop-color="#2f7dff"/></linearGradient></defs><circle cx="170" cy="170" r="152" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.2)" stroke-width="2"/><g clip-path="url(#hc' + i + ')"><g class="water" style="transform:translateY(' + yy + 'px)"><g class="wv2"><path d="' + wave + '" transform="translate(-60 -6)" fill="url(#hg' + i + ')"/></g><g class="wv"><path d="' + wave + '" fill="url(#hg' + i + ')" opacity=".85"/></g></g></g></svg>';
      } else viz = '<svg viewBox="0 0 340 340"><circle cx="170" cy="170" r="152" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.2)" stroke-width="2"/></svg>';
      kv = (s2 ? '<div>Tiefstwert 24 h</div><div>' + n1(s2.min) + ' ' + esc(s.unit) + '</div><div>Höchstwert 24 h</div><div>' + n1(s2.max) + ' ' + esc(s.unit) + '</div>' : '');
      if (hum && main.value !== null && isDeg && s.value !== null) kv += '<div>Taupunkt</div><div>' + n1(dew(main.value, s.value)) + '°</div>';
      return '<div class="ha-card glass"><div class="viz">' + viz + '<div class="big">' + val + '<small>' + esc(s.unit) + '</small></div></div><div><h3>' + esc(s.label) + '</h3><div class="kv">' + kv + '</div></div></div>';
    }).join('');
    $('#ha-cards').innerHTML = cards;
    $('#ha-cards').style.gridTemplateRows = many ? '' : S.length > 2 ? '1fr 1fr' : '1fr';

    window.__haCharts = 1; $('#ha-charts').innerHTML = S.slice(0, 3).map((s, i) => '<div class="ha-ch"><div class="hd"><span>' + esc(s.label) + ' · 24 Stunden</span><b>' + n1(s.value) + ' ' + esc(s.unit) + '</b></div>' + chart(s, COLORS[i % COLORS.length]) + '</div>').join('');
    if (window.LiquidTheme) LiquidTheme.refresh();
  }

  document.addEventListener('wx:room', (e) => {
    const el = $('#ha-room'), d = e.detail;
    if (!el) return;
    if (!d || !d.on || !d.co2 || d.co2.value == null) { el.hidden = true; return; }
    const v = d.co2.value, lv = window.Room ? Room.level(v) : 0, c = window.Room ? Room.COL[lv] : '#5ee2c4';
    const bits = [d.temp && d.temp.value != null ? n1(d.temp.value) + ' ' + (d.temp.unit || '°C') : '', d.hum && d.hum.value != null ? Math.round(d.hum.value) + ' %' : ''].filter(Boolean).join(' · ');
    el.hidden = false; el.style.setProperty('--c', c);
    el.innerHTML = '<i></i><div><b>' + Math.round(v) + '</b> ppm CO₂<span>' + (window.Room ? Room.label(v, d) : '') + '</span></div>' + (bits || (window.Room && Room.winText(d)) ? '<div class="rb">' + esc([bits ? 'Raum: ' + bits : '', window.Room ? Room.winText(d) : ''].filter(Boolean).join(' · ')) + '</div>' : '');
  });

  async function loadHA() {
    try { ha = await getJSON('/api/ha'); $('#offline').hidden = true; } catch (e) { $('#offline').hidden = false; if (!ha) ha = { configured: true, error: 'Server nicht erreichbar' }; }
    render();
  }
  async function loadWX() { try { wx = await getJSON('/api/weather'); tz = wx.timezone || tz; scene(); clock(); } catch (e) { /* Hintergrund bleibt */ } }

  /* Gemeinsame Einstellungen: Nachtmodus, Zeitplan, Fernbedienung */
  let SH = {}, cmdId = null;
  const hourNow = () => Math.floor(nowMin() / 60);
  function nightTick() {
    const el = $('#night'), n = SH.night; if (!el) return;
    let on = false;
    if (n && n.on && n.from !== n.to) { const h = hourNow(); on = n.from < n.to ? h >= n.from && h < n.to : h >= n.from || h < n.to; }
    if (Date.now() < (window.__wake || 0)) on = false;
    el.className = on ? (n.mode === 'black' ? 'black' : 'dim') : '';
  }
  $('#night').addEventListener('click', () => { window.__wake = Date.now() + 60e3; nightTick(); });
  async function pullSettings() {
    try {
      const j = await getJSON('/api/settings'); SH = j.s || {}; nightTick();
      const sc = SH.schedule;
      if (Q.has('sched') && sc && sc.on && sc.slots && sc.slots.length && !Q.has('swap')) {      // Zeitplan hat diese Seite gestartet → beenden, wenn der Zeitraum vorbei ist
        const sl = sc.slots.slice().sort((a, b) => a.from - b.from); let hit = sl[sl.length - 1]; sl.forEach((x) => { if (x.from <= hourNow()) hit = x; });
        if (hit.panel !== 'aussen') go('/');
      }
      const c = j.cmd || {};
      if (cmdId === null) cmdId = c.id || 0;
      else if (c.id && c.id !== cmdId) { cmdId = c.id; if (c.type === 'reload') location.reload(); else if (['page', 'panel', 'loc', 'test'].includes(c.type) && c.arg !== 'aussen') go('/'); }
    } catch (e) { /* ignorieren */ }
  }
  $('#back').addEventListener('click', () => { try { sessionStorage.setItem('wm-skip-sched', String(Date.now() + 30 * 60e3)); } catch (e) { /* ignorieren */ } });
  pullSettings(); setInterval(pullSettings, 10e3); setInterval(nightTick, 15e3);

  scene(true); clock();
  loadWX().then(loadHA); if (!wx) loadHA();
  setInterval(loadHA, 30e3); setInterval(loadWX, 5 * 60e3);
  let lm = -1; setInterval(() => { clock(); const m = nowMin(); if (m !== lm) { lm = m; scene(); } }, 1000);
  let idle; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 4000); };
  ['mousemove', 'mousedown', 'touchstart', 'keydown'].forEach((e) => document.addEventListener(e, wake, { passive: true })); wake();
})();
