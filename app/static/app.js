/* Wettermonitor – Daten, Oberfläche, Warnungen, Radar, Ortswahl */
(function () {
  const $ = (s) => document.querySelector(s);
  const Q = new URLSearchParams(location.search);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const state = { weather: null, alerts: [], offline: false };
  const ui = $('#ui');

  /* ───────── Einstellungen ─────────
     Gemeinsam (Server → alle Displays und die Handy-Fernbedienung): Ansicht, Windeinheit, Panels, Hinweise, Zusatzinfos, Orte, Nacht, Zeitplan, Home Assistant.
     Nur dieses Gerät (Browser): Leistung und Design. URL-Parameter gelten nur für diesen Aufruf (view, radar, panel, wind, perf, theme). */
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const PANELS = ['radar', 'days', 'hours', 'week', 'sky', 'tips', 'home', 'nws'];
  const SH_DEF = {
    view: 'standard', wind: window.WM_UNITS === 'imperial' ? 'mph' : 'kmh', panels: window.WM_US ? ['radar', 'nws'] : ['radar'], rotateSec: 40, lang: window.WM_LANG || 'de', region: 'auto', units: window.WM_UNITS || 'metric',
    hints: { rain: true, tips: true, compare: true, yesterday: true, window: true, heating: true, spc: true },
    extras: { sun: true, moon: true, uv: true, air: true, pollen: true, flood: false, activity: true, solar: true, rainhist: true,
      dry: true, muggy: true, stars: true, heating: true, chronik: true, home: true },
    locations: [], rotateLoc: false, rotateLocSec: 45,
    night: { on: false, from: 22, to: 6, mode: 'dim', auto: false },
    schedule: { on: false, slots: [{ from: 6, panel: 'hours' }, { from: 10, panel: 'radar' }, { from: 18, panel: 'sky' }] },
    haNotify: false, haSensors: [],
    room: { on: true, popup: true, warn: 1000, alarm: 1500, name: 'Zimmer', co2: '', hum: '', temp: '',
      win: '', winInv: false, winWarn: true, winMin: 20, winTemp: 5, winNote: true },
    room2: { on: false, name: 'Schlafzimmer', co2: '', hum: '', temp: '', win: '', winInv: false },
    tiles: [], voice: { on: false }, push: { on: false, warn: true, rain: true, frost: true, window: true, co2: true, windowChange: false, door: true, appliance: true },
    pages: { dock: true, hide: 30, back: 5, radar: true, staedte: true, citySort: 'list', cityCycle: 0, zuhause: true, smart: true, info: true, technik: true },
    smart: { controls: [], people: [], appliances: [], camera: '', doorbell: '', media: '' },
    home: { cal: [{ label: '', url: '' }, { label: '', url: '' }], countdowns: [{ label: '', date: '' }, { label: '', date: '' }, { label: '', date: '' }] },
    info: { feeds: [{ label: '', url: '' }, { label: '', url: '' }, { label: '', url: '' }], league: 'bl1', team: '' },
    radar: { layer: 'Niederschlagsradar', speed: 300, hours: 8, opacity: 0, k3d: {} }, stormwin: { on: true, sec: 60, rings: true }, warnpop: { sec: 60 },
    tech: { hosts: [{ label: '', host: '', port: 443 }, { label: '', host: '', port: 443 }, { label: '', host: '', port: 443 }, { label: '', host: '', port: 443 }] },
    plants: { on: true, frost: 2, heat: 30 }, rainAlert: { on: true, min: 15 }, idle: { on: false, min: 5 }, season: true, gestures: true,
  };
  const PERF = { high: 0, mid: 1, low: 2, min: 3 };
  const shared = clone(SH_DEF);
  /* Leistungsstufe automatisch: Handys/Tablets und schwache Geräte starten sparsam (bis jemand selbst eine Stufe wählt) */
  const autoPerf = () => {
    const mem = navigator.deviceMemory || 8, cpu = navigator.hardwareConcurrency || 8;
    const touch = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 900;
    return touch || mem <= 2 || cpu <= 2 ? 'low' : mem <= 4 || cpu <= 4 ? 'mid' : 'high';
  };
  const prefs = { perf: autoPerf(), theme: 'standard', view: shared.view, wind: shared.wind };   // prefs.view/wind spiegeln die gemeinsamen Werte (für details.js)
  const urlLock = new Set();
  let oldPrefs = {};
  try { oldPrefs = JSON.parse(localStorage.getItem('wm-prefs') || '{}'); } catch (e) { /* ignorieren */ }
  if (oldPrefs.perf in PERF) prefs.perf = oldPrefs.perf; else if (oldPrefs.anim === 'reduced') prefs.perf = 'mid'; else window.WM_PERF_AUTO = true;
  if (['standard', 'liquid', 'graphite', 'dramatic'].includes(oldPrefs.theme)) prefs.theme = oldPrefs.theme;
  if (Q.get('anim') === 'reduced') prefs.perf = 'mid';
  if (Q.get('perf') in PERF) prefs.perf = Q.get('perf');
  if (['standard', 'liquid', 'graphite', 'dramatic'].includes(Q.get('theme'))) prefs.theme = Q.get('theme');
  const saveLocal = () => { try { localStorage.setItem('wm-prefs', JSON.stringify({ perf: prefs.perf, theme: prefs.theme })); } catch (e) { /* ignorieren */ } };
  let curPanel = 'radar', holdUntil = 0, lastRot = Date.now();
  function langCheck() {              // andere Sprache gewählt → Seite neu laden (der Server liefert dann die Übersetzung)
    const langOff = !/[?&]lang=/.test(location.search) && (shared.lang || 'de') !== (window.WM_LANG || 'de');
    const unitOff = !/[?&]units=/.test(location.search) && (shared.units || 'metric') !== (window.WM_UNITS || 'metric');
    if (langOff || unitOff) setTimeout(() => location.reload(), 300);
  }
  function mergeShared(src) {
    Object.keys(SH_DEF).forEach((k) => {
      if (src[k] === undefined || urlLock.has(k)) return;
      const d = SH_DEF[k], v = src[k];
      if (Array.isArray(d)) { if (Array.isArray(v)) shared[k] = v; }
      else if (d && typeof d === 'object') { if (v && typeof v === 'object') shared[k] = { ...d, ...v }; }
      else if (typeof v === typeof d) shared[k] = v;
    });
    shared.panels = shared.panels.filter((x) => PANELS.includes(x)); if (!shared.panels.length) shared.panels = ['radar'];
    shared.rotateSec = Math.max(8, Math.min(600, +shared.rotateSec || 40));
    shared.rotateLocSec = Math.max(10, Math.min(900, +shared.rotateLocSec || 45));
    prefs.view = shared.view; prefs.wind = shared.wind;
  }
  if (Q.get('view') === 'focus' || Q.get('view') === 'standard') { shared.view = Q.get('view'); urlLock.add('view'); }
  if (['kmh', 'ms', 'bft', 'mph', 'kn'].includes(Q.get('wind'))) { shared.wind = Q.get('wind'); urlLock.add('wind'); }
  if (Q.get('radar') === '0' || Q.get('radar') === '1') { curPanel = Q.get('radar') === '1' ? 'radar' : 'days'; urlLock.add('panel'); }
  if (PANELS.includes(Q.get('panel'))) { curPanel = Q.get('panel'); urlLock.add('panel'); }
  prefs.view = shared.view; prefs.wind = shared.wind;
  let tiles = null;

  /* ───────── Vorschau-Modus (zum Ansehen aller Wetterlagen) ─────────
     ?scene=clear|mostly|partly|cloudy|fog|drizzle|rain|heavy|snow|thunder
     &phase=night|dawn|day|dusk   &warn=1,3   &temp=14   &preview=1 (automatischer Durchlauf) */
  const PV = { scene: Q.get('scene'), phase: Q.get('phase'), warn: Q.get('warn'), temp: Q.get('temp') };
  const SCENE_CODE = { clear: 0, mostly: 1, partly: 2, cloudy: 3, fog: 45, drizzle: 53, rain: 63, heavy: 65, snow: 73, thunder: 95 };
  const SCENE_ORDER = Object.keys(SCENE_CODE);
  const PV_DATA = {
    clear: { temp: 21.4, feels: 20.6, hum: 44, wind: 9, dir: 200, pop: 0 },
    mostly: { temp: 19.2, feels: 18.4, hum: 52, wind: 12, dir: 250, pop: 5 },
    partly: { temp: 17.8, feels: 16.9, hum: 58, wind: 15, dir: 270, pop: 10 },
    cloudy: { temp: 14.3, feels: 12.9, hum: 71, wind: 18, dir: 280, pop: 20 },
    fog: { temp: 7.1, feels: 6.4, hum: 97, wind: 4, dir: 90, pop: 5 },
    drizzle: { temp: 10.6, feels: 9.1, hum: 88, wind: 14, dir: 240, pop: 55 },
    rain: { temp: 11.6, feels: 9.8, hum: 84, wind: 22, dir: 250, pop: 80 },
    heavy: { temp: 12.4, feels: 10.1, hum: 92, wind: 34, dir: 260, pop: 95 },
    snow: { temp: -2.3, feels: -6.0, hum: 90, wind: 16, dir: 20, pop: 85 },
    thunder: { temp: 24.9, feels: 27.0, hum: 78, wind: 38, dir: 230, pop: 90 },
  };
  const PREVIEW_TOUR = [
    ['clear', 'day'], ['partly', 'day'], ['cloudy', 'day', '1'], ['rain', 'day', '2'], ['thunder', 'dusk', '3,1'],
    ['clear', 'dusk'], ['clear', 'night'], ['rain', 'night'], ['snow', 'day', '1'], ['fog', 'dawn'],
    ['heavy', 'day', '4'], ['drizzle', 'day'], ['mostly', 'night'], ['thunder', 'night', '3'],
  ];

  /* ───────── Texte & Zuordnung ───────── */
  const TXT = {
    0: ['Sonnig', 'Klar'], 1: ['Überwiegend sonnig', 'Überwiegend klar'], 2: 'Teils bewölkt', 3: 'Bedeckt',
    45: 'Nebel', 48: 'Reifnebel', 51: 'Leichter Nieselregen', 53: 'Nieselregen', 55: 'Starker Nieselregen',
    56: 'Gefrierender Nieselregen', 57: 'Gefrierender Nieselregen', 61: 'Leichter Regen', 63: 'Regen', 65: 'Starker Regen',
    66: 'Gefrierender Regen', 67: 'Gefrierender Regen', 71: 'Leichter Schneefall', 73: 'Schneefall', 75: 'Starker Schneefall',
    77: 'Schneegriesel', 80: 'Leichte Regenschauer', 81: 'Regenschauer', 82: 'Heftige Regenschauer',
    85: 'Leichte Schneeschauer', 86: 'Schneeschauer', 95: 'Gewitter', 96: 'Gewitter mit Hagel', 99: 'Gewitter mit Hagel',
  };
  const condText = (code, night) => { const t = TXT[code]; return Array.isArray(t) ? (night ? t[1] : t[0]) : t || '–'; };
  const kindOf = (c) => {
    if (c === 0) return 'clear'; if (c === 1) return 'mostly'; if (c === 2) return 'partly'; if (c === 3) return 'cloudy';
    if (c === 45 || c === 48) return 'fog'; if (c >= 51 && c <= 57) return 'drizzle';
    if ([61, 63, 66, 80, 81].includes(c)) return 'rain'; if ([65, 67, 82].includes(c)) return 'heavy';
    if (c >= 71 && c <= 77 || c === 85 || c === 86) return 'snow'; if (c >= 95) return 'thunder';
    return 'cloudy';
  };
  const COMPASS = window.WM_LANG === 'en' ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] : ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
  const compass = (deg) => COMPASS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  const UT = (v) => (window.U ? window.U.t(v) : v);       // °C → °F, wenn US-Einheiten eingestellt sind
  const fmt = (v) => { const r = Math.round(UT(v)) || 0; return (r < 0 ? '−' : '') + Math.abs(r); };

  /* ───────── Zeit-Helfer (immer in der Zeitzone des Ortes) ───────── */
  const fmtCache = {};
  const F = (tz, opts) => {
    const k = tz + JSON.stringify(opts);
    return fmtCache[k] || (fmtCache[k] = (() => { try { return new Intl.DateTimeFormat('de-DE', { timeZone: tz, ...opts }); } catch (e) { return new Intl.DateTimeFormat('de-DE', opts); } })());
  };
  const tzOf = () => (state.weather && state.weather.timezone) || 'Europe/Berlin';
  const localMinutes = (tz) => { const p = F(tz, { hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); return (+p.find((x) => x.type === 'hour').value % 24) * 60 + +p.find((x) => x.type === 'minute').value; };
  const hm = (iso, tz) => F(tz, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const minsOf = (s) => +s.slice(11, 13) * 60 + +s.slice(14, 16);
  const moonPhase = () => { const syn = 29.530588853; const d = (Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000; return (((d % syn) + syn) % syn) / syn; };
  const dayKey = (iso, tz) => F(tz, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

  async function getJSON(url, opts) {
    const r = await fetch(url, opts);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  /* ───────── Stundendaten, Windeinheit ───────── */
  let hrsCache = null, hrsFor = null;
  function hours() {
    const w = state.weather; if (!w || !w.hourly) return [];
    if (hrsFor === w) return hrsCache;
    const H = w.hourly, out = [];
    const nz = (v) => (v === null || v === undefined ? null : v);
    for (let i = 0; i < H.time.length; i++) {
      const t = H.time[i];
      out.push({ t, date: t.slice(0, 10), h: +t.slice(11, 13), temp: nz(H.temp[i]), feels: nz(H.feels[i]), hum: nz(H.hum[i]), pop: nz(H.pop[i]),
        precip: nz(H.precip[i]), code: H.code[i] ?? 3, wind: nz(H.wind[i]), gust: nz(H.gust[i]), dir: H.dir[i] ?? 0, cloud: nz(H.cloud[i]),
        day: H.day[i] === undefined ? 1 : H.day[i], now: false });
    }
    hrsFor = w; hrsCache = out; return out;
  }
  function nowIndex() {
    const hs = hours(); if (!hs.length) return -1;
    const p = F(tzOf(), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(new Date());
    const g = (k) => p.find((x) => x.type === k).value;
    const key = `${g('year')}-${g('month')}-${g('day')}T${String(+g('hour') % 24).padStart(2, '0')}`;
    const i = hs.findIndex((h) => h.t.slice(0, 13) === key);
    hs.forEach((h, k) => (h.now = k === i));
    return i;
  }
  const BFT = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117];
  function wind(kmh) {
    if (kmh === null || kmh === undefined || isNaN(kmh)) return { v: '–', u: '', num: 0 };
    if (prefs.wind === 'ms') { const n = kmh / 3.6; return { v: String(Math.round(n * 10) / 10).replace('.', (window.WM_DEC || ',')), u: 'm/s', num: n }; }
    if (prefs.wind === 'bft') { let b = 0; while (b < 12 && kmh >= BFT[b]) b++; return { v: String(b), u: 'Bft', num: b }; }
    if (prefs.wind === 'mph') { const n = kmh / 1.609344; return { v: String(Math.round(n)), u: 'mph', num: n }; }
    if (prefs.wind === 'kn') { const n = kmh / 1.852; return { v: String(Math.round(n)), u: 'kn', num: n }; }
    return { v: String(Math.round(kmh)), u: 'km/h', num: kmh };
  }
  function dayInfo(i) { const v = view(); return v ? v.all[i] : null; }

  /* ───────── Ansicht berechnen (inkl. Vorschau-Überschreibungen) ───────── */
  function view() {
    const w = state.weather; if (!w) return null;
    const tz = tzOf();
    const d0 = w.daily[0];
    const sr = minsOf(d0.sunrise), ss = minsOf(d0.sunset);
    let minutes = localMinutes(tz);
    const cur = { ...w.current, hum: w.current.humidity, dir: w.current.wind_dir, gusts: w.current.gusts };
    let all = w.daily.slice(0, 8);
    if (PV.scene && SCENE_CODE[PV.scene] !== undefined) {
      const dta = PV_DATA[PV.scene], i0 = SCENE_ORDER.indexOf(PV.scene);
      Object.assign(cur, { code: SCENE_CODE[PV.scene], temp: dta.temp, feels: dta.feels, hum: dta.hum, wind: dta.wind, dir: dta.dir, pop: dta.pop });
      all = all.map((d, i) => (i === 0 ? d : { ...d, code: SCENE_CODE[SCENE_ORDER[(i0 + i + 1) % SCENE_ORDER.length]], pop: [30, 65, 10, 40, 80, 20, 50][i - 1] }));
    }
    if (PV.phase) minutes = { night: 1410, dawn: sr + 10, day: Math.round((sr + ss) / 2), dusk: ss - 5 }[PV.phase] ?? minutes;
    if (PV.temp !== null && PV.temp !== '' && !isNaN(+PV.temp)) cur.temp = +PV.temp;
    const night = minutes < sr - 5 || minutes > ss + 5;
    return { w, tz, cur, all, days: all.slice(1, 4), more: all.slice(4, 8), minutes, sr, ss, night, today: d0 };
  }

  /* ───────── Rendern ───────── */
  let heroKey = '', daysKey = '';
  function render() {
    const v = view(); if (!v) return;
    const { cur, tz } = v;
    $('#loc-name').textContent = v.w.location.name;
    { const n = Math.round(UT(cur.temp)) || 0; $('#t-num').innerHTML = (n < 0 ? '<span class="neg">–</span>' : '') + Math.abs(n); }
    const kind = kindOf(cur.code);
    $('#cond-text').textContent = condText(cur.code, v.night);
    $('#cond-sub').textContent = `Gefühlt ${fmt(cur.feels)}°  ·  Heute ↑${fmt(v.today.tmax)}°  ↓${fmt(v.today.tmin)}°`;
    const hk = kind + v.night;
    if (hk !== heroKey) { heroKey = hk; $('#hero-icon').innerHTML = WX.icon(kind, v.night); }

    { const wv = wind(cur.wind); $('#v-wind').textContent = wv.v; $('#v-wind-unit').textContent = wv.u; }
    $('#v-wind-sub').textContent = `aus ${compass(cur.dir)}`;
    $('#v-hum').textContent = Math.round(cur.hum);
    $('#v-pop').textContent = Math.round(cur.pop ?? 0);

    nowIndex();
    renderMore(v);
    const dk = v.days.map((d) => d.date + d.code + Math.round(d.tmax) + Math.round(d.tmin) + d.pop).join('|');
    if (dk !== daysKey) {
      daysKey = dk;
      $('#days').innerHTML = v.days.map((d, i) => {
        const name = i === 0 ? 'Morgen' : F('UTC', { weekday: 'long' }).format(new Date(d.date + 'T12:00:00Z'));
        return `<div class="day glass" data-i="${i + 1}" tabindex="0" role="button" aria-label="Tagesdetails ${esc(name)}"><div class="name">${esc(name)}</div>
          <div class="mid"><div class="ic">${WX.icon(kindOf(d.code), false)}</div><div class="tx">${esc(condText(d.code, false))}</div></div>
          <div class="bot"><div class="tt"><span class="hi">${fmt(d.tmax)}°</span><span class="lo">${fmt(d.tmin)}°</span></div>
          <div class="pr"><svg viewBox="0 0 24 24" fill="#7cc4ff"><path d="M12 2.5C12 2.5 5 10.6 5 15.2a7 7 0 0 0 14 0C19 10.6 12 2.5 12 2.5z"/></svg>${Math.round(d.pop)}%</div></div></div>`;
      }).join('');
    }
    applyScene(v);
    if (window.LiquidTheme) LiquidTheme.refresh();
    renderClock();
    renderWarnings();
    document.dispatchEvent(new CustomEvent('wx:render'));
  }

  let moreKey = '';
  function renderMore(v) {
    const k = v.more.map((d) => d.date + d.code + Math.round(d.tmax) + Math.round(d.tmin) + d.pop).join('|') + prefs.wind;
    if (k === moreKey) return;
    moreKey = k;
    const lo = Math.min(...v.more.map((d) => d.tmin)), hi = Math.max(...v.more.map((d) => d.tmax)), span = Math.max(1, hi - lo);
    $('#more-list').innerHTML = v.more.map((d, j) => {
      const dt = new Date(d.date + 'T12:00:00Z');
      const l = ((d.tmin - lo) / span) * 100, r = ((d.tmax - lo) / span) * 100;
      return `<div class="mrow" data-i="${j + 4}" tabindex="0" role="button">
        <div><div class="nm">${esc(F('UTC', { weekday: 'long' }).format(dt))}</div><div class="dt">${esc(F('UTC', { day: 'numeric', month: 'long' }).format(dt))}</div></div>
        <div class="ic">${WX.icon(kindOf(d.code), false)}</div>
        <div><div class="tx">${esc(condText(d.code, false))}</div><div class="rng"><span class="lo">${fmt(d.tmin)}°</span><span class="trk"><i style="left:${l.toFixed(1)}%;right:${(100 - r).toFixed(1)}%"></i></span><span class="hi">${fmt(d.tmax)}°</span></div></div>
        <div class="pr"><span><svg viewBox="0 0 24 24" fill="#7cc4ff"><path d="M12 2.5C12 2.5 5 10.6 5 15.2a7 7 0 0 0 14 0C19 10.6 12 2.5 12 2.5z"/></svg>${Math.round(d.pop)}%</span><small>${U.rain(d.precip || 0)} ${U.mmu}</small></div></div>`;
    }).join('');
  }

  function applyScene(v, instant) {
    v = v || view(); if (!v) return;
    const kind = kindOf(v.cur.code);
    Scene.update({
      sceneId: kind, minutes: v.minutes, sunrise: v.sr, sunset: v.ss,
      windKmh: v.cur.wind, windDir: v.cur.dir, moonPhase: moonPhase(),
      heavy: [75, 86].includes(v.cur.code), instant,
    });
  }

  function renderClock() {
    const tz = tzOf(), now = new Date();
    if (PV.phase) {
      const v = view(); if (v) $('#clock').textContent = `${String(Math.floor(v.minutes / 60) % 24).padStart(2, '0')}:${String(v.minutes % 60).padStart(2, '0')}`;
    } else $('#clock').textContent = F(tz, { hour: '2-digit', minute: '2-digit' }).format(now);
    $('#date').textContent = F(tz, { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  }

  function setOffline(b) {
    state.offline = b; const el = $('#offline'); el.hidden = !b;
    const t = $('#off-txt'); if (t && b && state.weather && state.weather.fetched_at) t.textContent = 'Stand ' + hm(state.weather.fetched_at, tzOf());
  }

  const go = (u) => (window.PageFx ? PageFx.go(u) : (location.href = u));

  /* ───────── Warnungen ───────── */
  let warnIdx = 0, warnTimer = null, warnKey = '';
  const LEVEL_NAME = { 1: 'Wetterwarnung', 2: 'Markante Wetterwarnung', 3: 'Unwetterwarnung', 4: 'Extreme Unwetterwarnung' };
  let testAlert = null, testTimer = null;
  function effectiveAlerts() { return testAlert ? [testAlert] : baseAlerts(); }
  function baseAlerts() {
    if (PV.warn) {
      const ev = { 1: 'WINDBÖEN', 2: 'STARKREGEN', 3: 'GEWITTER', 4: 'ORKANBÖEN' };
      const now = Date.now();
      return PV.warn.split(',').map((l) => +l).filter((l) => l >= 1 && l <= 4).sort((a, b) => b - a).map((l) => ({
        id: 'pv' + l, level: l, event: ev[l], headline: `Amtliche Warnung vor ${ev[l]}`,
        description: 'Vorschau-Warnung zur Darstellung der Warnstufe.', instruction: '',
        onset: new Date(now - 3600e3).toISOString(), expires: new Date(now + 6 * 3600e3).toISOString(), active: true,
      }));
    }
    return state.alerts;
  }
  function warnTime(a) {
    const tz = tzOf(), today = dayKey(new Date().toISOString(), tz);
    const f = (iso) => (dayKey(iso, tz) === today ? hm(iso, tz) : F(tz, { weekday: 'short' }).format(new Date(iso)).replace('.', '') + ' ' + hm(iso, tz));
    if (a.active && a.expires) return 'bis ' + f(a.expires);
    if (!a.active) return 'ab ' + f(a.onset);
    return '';
  }
  function renderWarnings() {
    const list = effectiveAlerts(), el = $('#warn');
    const key = list.map((a) => a.id + a.level).join(',');
    if (!list.length) { el.hidden = true; clearInterval(warnTimer); warnTimer = null; warnKey = ''; if (popOpen && !popTest) closePop(false); return; }
    const wasHidden = el.hidden;
    if (key !== warnKey) { warnKey = key; warnIdx = 0; }
    const show = () => {
      const a = list[warnIdx % list.length];
      el.dataset.l = a.level;
      $('#w-event').textContent = a.event;
      $('#w-lvl').textContent = 'Stufe ' + a.level;
      $('#w-time').textContent = warnTime(a);
      const more = list.length - 1;
      $('#w-more').hidden = more < 1; $('#w-more').textContent = '+' + more;
      el.hidden = false;
    };
    show();
    if (wasHidden) { el.classList.remove('arrive'); void el.offsetWidth; el.classList.add('arrive'); }
    maybeAutoPop(list);
    clearInterval(warnTimer);
    if (list.length > 1) warnTimer = setInterval(() => {
      el.classList.add('swap');
      setTimeout(() => { warnIdx++; show(); el.classList.remove('swap'); }, 500);
    }, 8000);
  }
  /* ───────── Warnfenster: neue Warnung 1 Minute groß, danach als Pille neben der Uhr ───────── */
  const pop = $('#warn-pop'), pill = $('#warn');
  let popOpen = false, popTest = false, popTimer = null, popAnim = null, chainStorm = false;
  const isThunder = (x) => /GEWITTER|THUNDERSTORM|TORNADO/i.test((x.event || '') + ' ' + (x.headline || ''));
  function fireStorm(force) { const c = shared.stormwin || {}; if ((force || c.on !== false) && window.StormWin) setTimeout(() => StormWin.open((+c.sec || 60) * 1000), 250); }
  const SEEN = 'wm-warn-seen';
  const seenMap = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '{}'); } catch (e) { return {}; } };
  const markSeen = (list) => {
    try { const m = seenMap(), now = Date.now(); list.forEach((a) => (m[a.id + ':' + a.level] = now));
      Object.keys(m).forEach((k) => { if (now - m[k] > 3 * 86400e3) delete m[k]; }); localStorage.setItem(SEEN, JSON.stringify(m)); } catch (e) { /* ignorieren */ }
  };
  const stageScale = () => parseFloat(getComputedStyle($('#stage')).getPropertyValue('--s')) || 1;
  function popHTML(list, test) {
    const tz = tzOf(), f = (iso) => F(tz, { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
    const top = list[0];
    return `<div class="wp-head"><i class="dot"></i><span class="lvl">Stufe ${top.level} · ${LEVEL_NAME[top.level]}</span>${test ? '<span class="test">TEST</span>' : ''}
      <button class="wp-min" type="button">Minimieren<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></button></div>` +
      '<div class="wp-list">' + list.map((a) => `<div class="wp-item"><h2>${esc(a.event)}</h2>
        <div class="meta">${esc(a.headline || '')}<br>${esc(f(a.onset))}${a.expires ? ' – ' + esc(f(a.expires)) : ''}</div>
        ${a.description ? `<p>${esc(a.description)}</p>` : ''}${a.instruction ? `<p><b>Verhalten:</b> ${esc(a.instruction)}</p>` : ''}</div>`).join('') + '</div>' +
      (list.length > 1 ? `<div class="wp-more">${list.length} ${window.WM_LANG === 'en' ? 'warnings – scroll to read' : 'Warnungen – zum Lesen scrollen'}</div>` : '') + '<div class="wp-bar"></div>';
  }
  const flipTo = (from, to, s) => ({ transform: `translate(${((to.left - from.left) / s).toFixed(1)}px,${((to.top - from.top) / s).toFixed(1)}px) scale(${(to.width / from.width).toFixed(4)},${(to.height / from.height).toFixed(4)})` });
  const popMs = () => Math.max(5, Math.min(900, +((shared.warnpop || {}).sec) || 60)) * 1000;
  function openPop(ms, test) {
    const list = effectiveAlerts(); if (!list.length) return;
    clearTimeout(popTimer); if (popAnim) { popAnim.cancel(); popAnim = null; }
    popTest = !!test;
    pop.innerHTML = popHTML(list, !!list[0].test); pop.dataset.l = list[0].level; pop.hidden = false;
    if (window.LiquidTheme) LiquidTheme.refresh();
    const wasOpen = popOpen; popOpen = true;
    const s = stageScale(), to = pop.getBoundingClientRect(), from = pill.hidden ? null : pill.getBoundingClientRect();
    pill.style.visibility = 'hidden';
    if (!wasOpen) {
      const first = from ? { ...flipTo(to, from, s), opacity: .2 } : { transform: 'translateY(-30px) scale(.94)', opacity: 0 };
      popAnim = pop.animate([first, { transform: 'none', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,.85,.2,1)' });
      popAnim.onfinish = () => { popAnim = null; };
    }
    pop.querySelector('.wp-bar').animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms, easing: 'linear', fill: 'forwards' });
    pop.querySelector('.wp-min').onclick = (e) => { e.stopPropagation(); closePop(true); };
    popTimer = setTimeout(() => closePop(true), ms);
    // Mehrere Warnungen: Liste scrollbar. Wer scrollt, liest gerade – dann nicht mehr automatisch schließen.
    const wl = pop.querySelector('.wp-list');
    const scrollable = wl.scrollHeight > wl.clientHeight + 2;
    pop.classList.toggle('scrolls', scrollable);
    if (!scrollable) { const m = pop.querySelector('.wp-more'); if (m) m.remove(); }
    wl.addEventListener('scroll', () => {
      if (!popTimer) return;
      clearTimeout(popTimer); popTimer = 0;
      pop.querySelector('.wp-bar').getAnimations().forEach((x) => x.cancel());
      pop.querySelector('.wp-bar').style.opacity = '0';
    }, { passive: true });
  }
  function closePop(animate) {
    if (!popOpen) return;
    popOpen = false; clearTimeout(popTimer);
    const chain = chainStorm; chainStorm = false;
    const done = () => { pop.hidden = true; pop.getAnimations().forEach((x) => x.cancel()); pill.style.visibility = ''; popAnim = null; if (chain) fireStorm(chain === 'force'); };
    if (!animate || pill.hidden) { done(); return; }
    const s = stageScale(), from = pop.getBoundingClientRect(), to = pill.getBoundingClientRect();
    popAnim = pop.animate([{ transform: 'none', opacity: 1 }, { ...flipTo(from, to, s), opacity: .15 }], { duration: 620, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' });
    pill.style.visibility = 'hidden';
    popAnim.onfinish = () => { done(); pill.classList.remove('arrive'); void pill.offsetWidth; pill.classList.add('arrive'); };
  }
  function maybeAutoPop(list) {
    if (popOpen || testAlert || (PV.warn && !Q.has('popup'))) return;
    const m = seenMap(), fresh = list.filter((a) => !a.test && !m[a.id + ':' + a.level]);
    if (!fresh.length) return;
    markSeen(list); openPop(popMs(), false);
    chainStorm = (shared.stormwin || {}).on !== false && fresh.some(isThunder);
    if (shared.voice && shared.voice.on && window.Voice) Voice.say(`Wetterwarnung. ${fresh[0].event}.`, 'warn-' + fresh[0].id + fresh[0].level, 3600e3);
  }
  function startTest(level) {
    const ev = { 1: 'WINDBÖEN', 2: 'STARKREGEN', 3: 'GEWITTER', 4: 'ORKANBÖEN' }, now = Date.now();
    clearTimeout(testTimer); closePop(false);
    testAlert = { id: 'test', test: true, level, event: ev[level], headline: 'Testwarnung – keine echte Warnung',
      description: 'So sieht eine amtliche Warnung des Deutschen Wetterdienstes aus. Zuerst erscheint sie als großes Fenster mit allen Informationen, danach verkleinert sie sich zu einer Pille neben der Uhrzeit.',
      instruction: 'Das ist nur ein Test und verschwindet nach 10 Sekunden von selbst.',
      onset: new Date(now - 600e3).toISOString(), expires: new Date(now + 6 * 3600e3).toISOString(), active: true };
    warnKey = ''; renderWarnings(); openPop(5000, true);
    testTimer = setTimeout(() => { testAlert = null; closePop(false); renderWarnings(); }, 10000);
  }
  function startStormTest() { startTest(3); chainStorm = 'force'; }
  function openWarnings() { if (popOpen) closePop(true); else openPop(popMs(), false); }

  /* ───────── Dialog ───────── */
  let mdlT = 0;
  function openModal(html, onOpen) { clearTimeout(mdlT); const m = $('#modal'); m.classList.remove('closing'); $('#modal-body').innerHTML = html; m.hidden = false; if (onOpen) onOpen(); }
  function closeModal() {
    const m = $('#modal'), fin = () => { m.hidden = true; m.classList.remove('closing'); $('#modal-body').innerHTML = ''; $('.modal-box').classList.remove('wide', 'afd-open', 'srcbox'); };
    if (m.classList.contains('closing')) return;
    if (m.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) { clearTimeout(mdlT); return fin(); }
    m.classList.add('closing'); mdlT = setTimeout(fin, 200);       // kurzes Ausblenden statt hartem Verschwinden
  }
  $('#modal-x').onclick = closeModal;
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); if (popOpen) closePop(true); } });

  /* ───────── Ansichtsmodi, Panels (rechte Spalte), Orte, Zeitplan ───────── */
  const radarWanted = () => curPanel === 'radar' && shared.view !== 'focus';
  let firstApply = true;
  function applyPrefs() {
    const focus = shared.view === 'focus', cond = $('.cond');
    const toggle = () => { ui.classList.toggle('focus', focus); cond.classList.toggle('center', focus); };
    if (firstApply || focus === ui.classList.contains('focus')) { toggle(); cond.classList.remove('fade'); }
    else { cond.classList.add('fade'); setTimeout(() => { toggle(); cond.classList.remove('fade'); }, 320); }   // Text weich umsetzen
    firstApply = false;
    ui.dataset.panel = curPanel;
    $('#btn-radar').setAttribute('aria-pressed', String(curPanel === 'radar')); $('#btn-radar').classList.toggle('on', curPanel === 'radar');
    $('#btn-focus').setAttribute('aria-pressed', String(focus)); $('#btn-focus').classList.toggle('on', focus);
    if (window.Scene && Scene.setPerf) Scene.setPerf(PERF[prefs.perf] ?? 0);
    document.documentElement.classList.toggle('graphite', prefs.theme === 'graphite'); document.documentElement.classList.toggle('dramatic', prefs.theme === 'dramatic');
    if (window.LiquidTheme) { LiquidTheme.setLevel(PERF[prefs.perf] ?? 0); if (prefs.theme === 'liquid') { if (!LiquidTheme.isOn()) LiquidTheme.enable(); } else if (LiquidTheme.isOn()) LiquidTheme.disable(); }
    if (radarWanted()) { if (R.map) { setTimeout(() => { R.map.invalidateSize(); if (!R.list.length) loadRadar(); else if (R.playing) loop(); }, 650); } else loadRadar(); }
    else { clearTimeout(R.timer); R.timer = null; }
    document.dispatchEvent(new CustomEvent('wx:panel'));
  }
  const syncTimer = { t: 0 };
  function pushShared(patch) {          // lokal sofort übernehmen, dann an den Server (für alle Displays)
    mergeShared(patch);
    if (patch.view !== undefined || patch.wind !== undefined || patch.panels !== undefined) { moreKey = ''; if (state.weather) render(); }
    applyPrefs();
    document.dispatchEvent(new CustomEvent('wx:settings'));
    return getJSON('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ s: patch }) })
      .then((j) => { srvV = j.v; if (patch.lang !== undefined || patch.units !== undefined) langCheck(); })
      .catch(() => { getJSON('/api/settings').then((j) => storageWarn(j.storage)).catch(() => {}); });
  }
  function storageWarn(err) {           // Datenordner nicht beschreibbar → Einstellungen wären nach dem Neustart weg
    let b = document.getElementById('store-warn');
    if (!err) { if (b) b.remove(); return; }
    if (b || sessionStorage.getItem('wm-store-warn') === '1') return;
    b = document.createElement('div'); b.id = 'store-warn'; b.setAttribute('role', 'alert');
    b.innerHTML = '<b>Einstellungen werden nicht gespeichert.</b> <span>Der Datenordner ist für den Container nicht beschreibbar.</span> <span>Details und Lösung stehen im Container-Log.</span><button aria-label="Schließen">×</button>';
    b.title = err;
    b.querySelector('button').onclick = () => { try { sessionStorage.setItem('wm-store-warn', '1'); } catch (e) {} b.remove(); };
    document.body.appendChild(b);
  }
  const ptr = { x: innerWidth / 2, y: innerHeight / 2 };
  addEventListener('pointerdown', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }, true);
  function themeSwitch(apply) {         // View-Transition: neues Design wächst als Kreis aus dem Klickpunkt; ohne Unterstützung: kurzes Abdunkeln
    const root = document.documentElement;
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const r = Math.hypot(Math.max(ptr.x, innerWidth - ptr.x), Math.max(ptr.y, innerHeight - ptr.y));
      root.classList.add('theme-vt');
      let tr; try { tr = document.startViewTransition(() => { apply(); }); } catch (e) { root.classList.remove('theme-vt'); return apply(); }
      tr.ready.then(() => root.animate({ clipPath: ['circle(0px at ' + ptr.x + 'px ' + ptr.y + 'px)', 'circle(' + r + 'px at ' + ptr.x + 'px ' + ptr.y + 'px)'] },
        { duration: 850, easing: 'cubic-bezier(.65,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
      tr.finished.finally(() => root.classList.remove('theme-vt'));
      return;
    }
    let v = document.getElementById('theme-veil');
    if (!v) { v = document.createElement('div'); v.id = 'theme-veil'; document.body.appendChild(v); }
    v.classList.add('on');
    setTimeout(() => { apply(); requestAnimationFrame(() => v.classList.remove('on')); }, 260);
  }
  function setLocal(k, val) {
    if (prefs[k] === val) return;
    if (k === 'theme' && !firstApply) { themeSwitch(() => { prefs[k] = val; saveLocal(); applyPrefs(); }); return; }
    prefs[k] = val; saveLocal(); applyPrefs();
  }
  function setPref(k, val) { if (k === 'perf') window.WM_PERF_AUTO = false; if (k === 'perf' || k === 'theme') setLocal(k, val); else pushShared({ [k]: val }); }
  function setPanel(id, manual) {
    if (!PANELS.includes(id)) return;
    if (manual) holdUntil = Date.now() + 120e3;
    lastRot = Date.now();
    if (id === curPanel) return;
    curPanel = id; applyPrefs();
  }
  const cyclePanel = () => setPanel(PANELS[(PANELS.indexOf(curPanel) + 1) % PANELS.length], true);
  function scheduleSlot() {
    const sc = shared.schedule; if (!sc || !sc.on || !sc.slots || !sc.slots.length) return null;
    const h = Math.floor(localMinutes(tzOf()) / 60), sl = sc.slots.slice().sort((a, b) => a.from - b.from);
    let hit = sl[sl.length - 1];
    sl.forEach((x) => { if (x.from <= h) hit = x; });
    return hit;
  }
  const list0 = () => (shared.panels.includes(curPanel) ? curPanel : shared.panels[0]);
  function panelTick() {
    if (urlLock.has('panel') || Date.now() < holdUntil || shared.view === 'focus' || !$('#modal').hidden) return;
    const sl = scheduleSlot();
    if (sl) {
      if (sl.panel === 'aussen') {
        let skip = 0; try { skip = +sessionStorage.getItem('wm-skip-sched') || 0; } catch (e) { /* ignorieren */ }
        if (!PV.scene && Date.now() > skip) go('/aussen' + (location.search ? location.search + '&sched=1' : '?sched=1'));
        else if (Date.now() <= skip) { const o = list0(); if (o) setPanel(o, false); }
        return;
      }
      return setPanel(sl.panel, false);
    }
    const list = shared.panels;
    if (list.length === 1) return setPanel(list[0], false);
    if (!list.includes(curPanel)) return setPanel(list[0], false);
    if (Date.now() - lastRot >= shared.rotateSec * 1000) setPanel(list[(list.indexOf(curPanel) + 1) % list.length], false);
  }
  setInterval(panelTick, 1000);
  $('#btn-radar').onclick = cyclePanel;
  $('#btn-focus').onclick = () => setPref('view', shared.view === 'focus' ? 'standard' : 'focus');
  document.addEventListener('keydown', (e) => {
    if (!$('#modal').hidden || e.ctrlKey || e.metaKey || e.altKey || (window.Details && Details.isOpen())) return;
    if (e.target.matches && e.target.matches('input')) return;
    if (e.key === 'f' || e.key === 'F') $('#btn-focus').click();
    else if (e.key === 'r' || e.key === 'R') $('#btn-radar').click();
  });

  /* Orte: Hauptort + zusätzliche Orte, optional im Wechsel */
  let primary = null, locIdx = 0, lastLoc = Date.now();
  const locList = () => [primary, ...(shared.locations || [])].filter((l) => l && isFinite(l.lat) && isFinite(l.lon));
  const curLoc = () => locList()[locIdx] || primary;
  const lq = () => { const l = curLoc(); return l ? `lat=${l.lat}&lon=${l.lon}&name=${encodeURIComponent(l.name || '')}` : ''; };
  async function switchLoc(i) {
    const n = locList().length; if (!n) return;
    i = ((i % n) + n) % n; lastLoc = Date.now();
    if (i === locIdx) return;
    locIdx = i; ui.classList.add('swapping');
    await new Promise((r) => setTimeout(r, 380));
    await reloadAll();
    ui.classList.remove('swapping');
    document.dispatchEvent(new CustomEvent('wx:settings'));
  }
  setInterval(() => {
    if (!shared.rotateLoc || locList().length < 2 || !$('#modal').hidden || popOpen || (window.Details && Details.isOpen())) { lastLoc = Math.max(lastLoc, Date.now() - 1000); return; }
    if (Date.now() - lastLoc >= shared.rotateLocSec * 1000) switchLoc(locIdx + 1);
  }, 1000);

  /* Gemeinsame Einstellungen vom Server holen (alle paar Sekunden: so wirkt die Handy-Fernbedienung) */
  let srvV = 0, cmdId = null;
  function runCmd(c) {
    if (c.type === 'reload') location.reload();
    else if (c.type === 'test') startTest(+c.arg || 3);
    else if (c.type === 'loc') switchLoc(+c.arg || 0);
    else if (c.type === 'panel') { urlLock.delete('panel'); setPanel(String(c.arg), true); }
    else if (c.type === 'page' && c.arg === 'aussen' && !PV.scene) go('/aussen' + location.search);
    else if (c.type === 'stormwin') startStormTest();
  }
  async function pullSettings(first) {
    try {
      const j = await getJSON('/api/settings');
      if (j.primary) primary = j.primary;
      if (first) storageWarn(j.storage);
      if (first) {
        cmdId = (j.cmd && j.cmd.id) || 0;
        if (!Object.keys(j.s || {}).length && (oldPrefs.view || oldPrefs.wind || oldPrefs.radar !== undefined)) {   // alte Browser-Einstellungen einmalig übernehmen
          const mig = {};
          if (['standard', 'focus'].includes(oldPrefs.view)) mig.view = oldPrefs.view;
          if (['kmh', 'ms', 'bft', 'mph', 'kn'].includes(oldPrefs.wind)) mig.wind = oldPrefs.wind;
          if (oldPrefs.radar === false) mig.panels = ['days'];
          if (Object.keys(mig).length) { j.s = mig; getJSON('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ s: mig }) }).then((r) => { srvV = r.v; }).catch(() => {}); }
        }
      }
      if (j.v !== srvV || first) {
        srvV = j.v;
        const before = JSON.stringify([shared.view, shared.wind, shared.panels, shared.locations]);
        mergeShared(j.s || {});
        if (!urlLock.has('panel') && !PANELS.includes(curPanel)) curPanel = shared.panels[0];
        if (first && !urlLock.has('panel')) { curPanel = shared.panels.includes(curPanel) ? curPanel : shared.panels[0]; const sl = scheduleSlot(); if (sl && PANELS.includes(sl.panel)) curPanel = sl.panel; }
        if (first && Q.has('loc')) { const li = parseInt(Q.get('loc'), 10); if (li >= 0 && li < locList().length) { locIdx = li; lastLoc = Date.now(); } }   // von der Seite „Städte“
        if (locIdx >= locList().length) locIdx = 0;
        if (JSON.stringify([shared.view, shared.wind, shared.panels, shared.locations]) !== before || first) { moreKey = ''; if (state.weather) render(); applyPrefs(); }
        document.dispatchEvent(new CustomEvent('wx:settings'));
        langCheck();
      }
      if (!first && j.cmd && j.cmd.id && j.cmd.id !== cmdId) { cmdId = j.cmd.id; runCmd(j.cmd); }
    } catch (e) { /* Server kurz nicht erreichbar – alte Werte behalten */ }
  }
  setInterval(() => { if (!document.hidden) pullSettings(false); }, 5000);   // Tab im Hintergrund: Akku schonen
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pullSettings(false); });

  // Kacheln → Detailansicht
  ui.addEventListener('click', (e) => {
    if (!window.Details || Details.isOpen()) return;
    const el = e.target.closest('.day[data-i], .mrow[data-i], .stat[data-stat]'); if (!el) return;
    if (el.dataset.stat) Details.openStat(el.dataset.stat, el); else Details.openDay(+el.dataset.i, el);
  });
  ui.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.day, .mrow, .stat')) { e.preventDefault(); e.target.click(); }
  });
  $('#hero').addEventListener('click', (e) => { if (window.Details && !Details.isOpen() && prefs.view !== 'focus' && state.weather) Details.openDay(0, $('#hero')); });

  window.WXApp = { state, prefs, shared, SH_DEF, PANELS, PERF, urlLock, tzOf, F, esc, fmt, kindOf, condText, compass, hm, hours, nowIndex, dayInfo, wind, view,
    localMinutes, minsOf, moonPhase, getJSON, pushShared, setLocal, setPref, setPanel, scheduleSlot, locList, curLoc, lq, switchLoc, startTest, startStormTest, openModal, closeModal,
    reloadAll: () => reloadAll(), curPanel: () => curPanel, locIdx: () => locIdx, setLocIdx: (i) => { locIdx = i; }, primary: () => primary, setPrimary: (p) => { primary = p; },
    loadExtras: () => document.dispatchEvent(new CustomEvent('wx:reload')), cyclePanel, prevPanel: () => setPanel(PANELS[(PANELS.indexOf(curPanel) + PANELS.length - 1) % PANELS.length], true) };
  $('#warn').onclick = openWarnings;
  pop.addEventListener('click', (e) => { if (pop.classList.contains('scrolls') && e.target.closest('.wp-list')) return; closePop(true); });

  /* ───────── Regenradar ───────── */
  const R = { map: null, marker: null, overlays: [], list: [], now: 0, idx: 0, playing: true, timer: null, resume: null, gen: 0, bounds: null };
  const rmsg = (t) => { const m = $('#r-msg'); if (t) { m.textContent = t; m.classList.remove('hide'); } else m.classList.add('hide'); };

  function initMap() {
    if (R.map) return;
    R.map = L.map('map', { zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false,
      doubleClickZoom: false, boxZoom: false, keyboard: false, zoomSnap: 0, zoomAnimation: false, fadeAnimation: false, inertia: false });
    const lp = R.map.createPane('labels'); lp.style.zIndex = 650; lp.style.pointerEvents = 'none';
    const T = tiles || {}, mz = T.maxZoom || 16;
    const base = L.tileLayer(T.base || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: mz }).addTo(R.map);
    const lab = T.labels ? L.tileLayer(T.labels, { maxZoom: mz, pane: 'labels' }).addTo(R.map) : null;
    let ok = 0, bad = 0, swapped = false;
    if (!T.base || /openstreetmap/.test(T.base)) $('#map').classList.add('osm-dark');   // OSM-Karte immer dunkel einfärben
    base.on('tileload', () => ok++);
    base.on('tileerror', () => {
      bad++;
      if (!swapped && ok === 0 && bad >= 3 && T.fallback) {   // Standard-Karte nicht erreichbar → OpenStreetMap, dunkel eingefärbt
        swapped = true; base.setUrl(T.fallback); if (lab) lab.remove();
        $('#map').classList.add('osm-dark');
      }
    });
  }

  const settle = (arr, ms, gen) => new Promise((res) => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (gen !== R.gen || arr.every((o) => o.st !== 'loading') || Date.now() - t0 > ms) { clearInterval(iv); res(); }
    }, 250);
  });

  // Frames übernehmen: erste Ladung progressiv (sobald ein Bild da ist), Aktualisierungen erst wenn alles geladen ist.
  function applyFrames(next) {
    const ok = next.filter((o) => o.st === 'ok');
    if (!ok.length) return false;
    if (R.overlays !== next) { R.overlays.forEach((o) => o.ov.remove()); R.overlays = next; }
    const prevKey = R.list.map((o) => o.f.t).join(), shown = R.list[R.idx] && R.list[R.idx].f.t;
    const key = ok.map((o) => o.f.t).join();
    R.list = ok;
    if (key === prevKey) return true;
    R.now = Math.max(0, ok.map((o) => o.f.kind).lastIndexOf('past'));
    const same = shown ? ok.findIndex((o) => o.f.t === shown) : -1;
    R.idx = same >= 0 ? same : Math.max(0, ok.findIndex((o) => o.f.kind === 'past'));
    rmsg('');
    buildTicks();
    showFrame(R.idx);
    if (R.playing && !R.timer) loop();
    return true;
  }

  // Quellenangabe: unten links nur ein kleiner Knopf mit den wichtigsten Namen, die volle Liste im Fenster
  let srcUS = false;
  function setCredits(loc) {
    srcUS = !!(loc && loc.lon < -30);
    $('#credits-t').textContent = srcUS ? 'Quellen: NOAA / NWS · Open-Meteo' : 'Quellen: DWD · Open-Meteo';
  }
  function sourcesHTML() {
    const EN = window.WM_LANG === 'en', T = (de, en) => (EN ? en : de);
    const row = (what, who, note) => `<div class="src-r"><span class="src-w">${esc(what)}</span><span class="src-n"><b>${esc(who)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span></div>`;
    const sec = (title, rows) => `<section class="src-s"><h3>${esc(title)}</h3>${rows.join('')}</section>`;
    const ex = (shared && shared.extras) || {};
    const out = [];
    out.push(sec(T('Wetter', 'Weather'), [
      row(T('Vorhersage & aktuelle Werte', 'Forecast & current conditions'), 'Open-Meteo', srcUS ? 'NOAA GFS & HRRR' : 'DWD ICON (D2 / EU / global)'),
      row(T('Rückblick & Rekorde', 'History & records'), T('Open-Meteo Archiv', 'Open-Meteo archive'), 'ERA5 / Copernicus'),
    ].concat(srcUS ? [row(T('Messwerte der nächsten Station', 'Nearest station readings'), 'National Weather Service', 'api.weather.gov'),
      row(T('Vorhersagetext & Forecast Discussion', 'Text forecast & Forecast Discussion'), 'National Weather Service', 'api.weather.gov')] : [])));
    out.push(sec(T('Warnungen & Unwetter', 'Warnings & severe weather'), srcUS ? [
      row(T('Amtliche Warnungen', 'Official warnings'), 'National Weather Service', 'api.weather.gov'),
      row(T('Unwetter-Ausblick', 'Severe weather outlook'), 'NOAA Storm Prediction Center', 'spc.noaa.gov'),
      row(T('Unwetter-Meldungen', 'Storm reports'), 'Iowa Environmental Mesonet', 'Local Storm Reports'),
    ] : [row(T('Amtliche Warnungen', 'Official warnings'), 'Deutscher Wetterdienst', T('über Bright Sky', 'via Bright Sky'))]));
    out.push(sec(T('Radar & Karten', 'Radar & maps'), (srcUS ? [
      row('Radar', 'NOAA MRMS', 'nowCOAST'), row('NEXRAD', 'Iowa Environmental Mesonet'),
      row(T('Satellit', 'Satellite'), 'NOAA GOES', 'nowCOAST · NASA GIBS'),
      row(T('Weitere Karten', 'More maps'), 'NOAA / NWS', 'SPC · WPC · CPC · NOHRSC'),
    ] : [
      row(T('Radar & Wetterkarten', 'Radar & weather maps'), 'Deutscher Wetterdienst', 'maps.dwd.de'),
      row(T('Satellit', 'Satellite'), '© EUMETSAT', 'EUMETView'),
    ]).concat([row(T('Grundkarte', 'Base map'), ((tiles && tiles.attribution) || '© Esri, © OpenStreetMap').replace(/^(Karte|Map):\s*/, ''))])));
    const env = [];
    if (ex.air !== false) env.push(row(T('Luftqualität', 'Air quality'), 'Open-Meteo', srcUS ? 'CAMS · EPA-AQI' : 'CAMS · European AQI'));
    if (ex.pollen !== false) env.push(row('Pollen', 'Open-Meteo', 'CAMS'));
    if (srcUS) env.push(row(T('Waldbrandrauch', 'Wildfire smoke'), 'NOAA / NWS', 'NDGD'));
    if (ex.flood) env.push(row(T('Pegelstände', 'Water levels'), 'PEGELONLINE', 'WSV'));
    if (env.length) out.push(sec(T('Umwelt', 'Environment'), env));
    out.push(sec(T('Ortssuche', 'Location search'), [row(T('Orte & Postleitzahlen', 'Places & postcodes'), 'Open-Meteo Geocoding', '© OpenStreetMap (Nominatim)')]));
    return `<h2>${T('Datenquellen', 'Data sources')}</h2><p class="src-intro">${T('Alle Daten kostenlos von diesen Diensten – ohne Gewähr. Bei Unwetter gelten die amtlichen Warnungen.', 'All data comes free of charge from these services – without guarantee. In severe weather, official warnings apply.')}</p><div class="src">${out.join('')}</div>`;
  }
  $('#credits').addEventListener('click', () => openModal(sourcesHTML(), () => $('.modal-box').classList.add('srcbox')));
  async function loadRadar() {
    setCredits(curLoc());
    if (!radarWanted()) return;
    const gen = ++R.gen;
    initMap();
    let data;
    try { data = await getJSON('/api/radar/frames?' + lq()); } catch (e) { if (!R.list.length) rmsg('Radar derzeit nicht erreichbar'); return; }
    if (gen !== R.gen) return;
    const b = L.latLngBounds(data.bounds);
    R.map.invalidateSize();
    if (!R.bounds || !R.bounds.equals(b)) { R.map.fitBounds(b, { animate: false, padding: [0, 0] }); R.bounds = b; R.list = []; R.overlays.forEach((o) => o.ov.remove()); R.overlays = []; }
    const loc = state.weather && state.weather.location;
    if (loc) {
      if (R.marker) R.marker.remove();
      R.marker = L.marker([loc.lat, loc.lon], { interactive: false, keyboard: false,
        icon: L.divIcon({ className: '', html: '<div class="loc-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(R.map);
    }
    R.hasFcst = data.has_forecast !== false && data.frames.some((f) => f.kind === 'fcst');
    const next = data.frames.map((f) => {
      const ov = L.imageOverlay(f.url, b, { opacity: 0, interactive: false, className: 'radar-frame' });
      const o = { f, ov, st: 'loading' };
      ov.on('load', () => (o.st = 'ok')); ov.on('error', () => (o.st = 'bad'));
      ov.addTo(R.map);
      return o;
    });
    const first = !R.list.length;
    const t0 = Date.now();
    await new Promise((res) => {
      const iv = setInterval(() => {
        if (gen !== R.gen) { clearInterval(iv); return res(); }
        const done = next.every((o) => o.st !== 'loading');
        if (first) applyFrames(next);                       // progressiv anzeigen
        if (done || Date.now() - t0 > 40000) { clearInterval(iv); res(); }
      }, 300);
    });
    if (gen !== R.gen) { next.forEach((o) => o.ov.remove()); return; }
    if (!applyFrames(next) && !R.list.length) { rmsg('Radar derzeit nicht verfügbar'); buildTicks(); }
  }

  function buildTicks() {
    const box = $('#r-ticks'); box.innerHTML = '';
    R.list.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'tick' + (o.f.kind === 'fcst' ? ' fcst' : '') + (i === R.now ? ' now' : '');
      b.setAttribute('aria-label', 'Radarbild ' + hm(o.f.t, tzOf()));
      b.onclick = () => { R.idx = i; showFrame(i); pauseFor(15000); };
      box.appendChild(b);
    });
    const n = R.list.length;
    if (!n) { $('#r-l0').textContent = $('#r-l1').textContent = $('#r-lnow').textContent = ''; return; }
    const first = R.list[0].f, lastP = R.list[R.now].f, lastF = R.list[n - 1].f;
    const diff = (a, b) => Math.round((new Date(a) - new Date(b)) / 60000);
    $('#r-l0').textContent = `−${Math.abs(diff(first.t, lastP.t))} Min.`;
    $('#r-lnow').textContent = 'Jetzt';
    $('#r-lnow').style.left = n > 1 ? ((R.now + .5) / n) * 100 + '%' : '50%';
    $('#r-l1').textContent = lastF.kind === 'fcst' ? `+${diff(lastF.t, lastP.t)} Min.` : 'keine Prognose';
  }

  function showFrame(i) {
    R.list.forEach((o, k) => {
      const el = o.ov.getElement();
      if (el) el.classList.toggle('on', k === i);   // neues Bild sofort, altes blendet aus
      o.ov.setOpacity(k === i ? .92 : 0);
    });
    document.querySelectorAll('#r-ticks .tick').forEach((t, k) => t.classList.toggle('active', k === i));
    const o = R.list[i]; if (!o) return;
    const tz = tzOf(), m = Math.round((new Date(o.f.t) - new Date(R.list[R.now].f.t)) / 60000);
    $('#r-time').textContent = hm(o.f.t, tz);
    const fc = o.f.kind === 'fcst';
    $('#r-rel').textContent = fc ? `in ${m} Min. · Prognose` : m === 0 ? 'Aktuell' : `vor ${-m} Min.`;
    const k = $('#r-kind'); k.textContent = fc ? 'Prognose' : m === 0 ? 'Aktuell' : 'Verlauf'; k.classList.toggle('fcst', fc);
  }

  function loop() {
    clearTimeout(R.timer); R.timer = null;
    if (!R.playing || R.list.length < 2 || !radarWanted()) return;
    const n = R.list.length;
    const delay = R.idx === R.now ? 1500 : R.idx === n - 1 ? 2400 : 470;
    R.timer = setTimeout(() => { R.timer = null; R.idx = (R.idx + 1) % n; showFrame(R.idx); loop(); }, delay);
  }
  function pauseFor(ms) {
    R.playing = false; clearTimeout(R.timer); R.timer = null; clearTimeout(R.resume); setPlayIcon();
    R.resume = setTimeout(() => { R.playing = true; setPlayIcon(); loop(); }, ms);
  }
  function setPlayIcon() { $('#r-pause-ico').hidden = !R.playing; $('#r-play-ico').hidden = R.playing; }
  $('#r-play').onclick = () => {
    clearTimeout(R.resume);
    R.playing = !R.playing; setPlayIcon();
    if (R.playing) loop(); else { clearTimeout(R.timer); R.timer = null; }
  };

  /* ───────── Laden & Zeitgeber ───────── */
  async function loadWeather() {
    try {
      const j = await getJSON('/api/weather?' + lq());
      state.weather = j;
      try { const l = curLoc(); localStorage.setItem('wm-last', JSON.stringify({ k: l ? l.lat + ',' + l.lon : '', j })); } catch (e) { /* ignorieren */ }
      const age = j.fetched_at ? (Date.now() - new Date(j.fetched_at)) / 60000 : 0;
      setOffline(age > 60);
      render();
    } catch (e) {
      if (!state.weather) {            // ohne Verbindung: letzte Daten aus dem Browser zeigen
        try { const c = JSON.parse(localStorage.getItem('wm-last') || 'null'); if (c && c.j) { state.weather = c.j; render(); } } catch (e2) { /* ignorieren */ }
      }
      setOffline(true);
    }
  }
  async function loadAlerts() {
    try { state.alerts = (await getJSON('/api/warnings?' + lq())).alerts || []; renderWarnings(); } catch (e) { /* alte Warnungen behalten */ }
  }
  async function reloadAll() {
    R.bounds = null; heroKey = daysKey = '';
    await loadWeather(); await loadAlerts(); loadRadar();
    document.dispatchEvent(new CustomEvent('wx:reload'));
  }

  // Icons der Kennzahlen
  $('#ico-wind').innerHTML = WX.statIcons.wind;
  $('#ico-hum').innerHTML = WX.statIcons.humidity;
  $('#ico-rain').innerHTML = WX.statIcons.rain;

  // Platzhalter-Szene, bis die ersten Daten da sind
  Scene.update({ sceneId: 'clear', minutes: localMinutes('Europe/Berlin'), sunrise: 450, sunset: 1100, windKmh: 10, windDir: 250, moonPhase: moonPhase(), instant: true, boot: true });

  applyPrefs();
  const ready = Promise.race([pullSettings(true), new Promise((r) => setTimeout(r, 2500))]);
  getJSON('/api/config').then((c) => {
    tiles = c.tiles;
    if (!primary) primary = c.location;
    setCredits(primary);
  }).catch(() => {}).then(() => ready).then(() => loadWeather()).then(() => { loadAlerts(); loadRadar(); });
  setInterval(loadWeather, 5 * 60e3);
  setInterval(loadAlerts, 5 * 60e3);
  setInterval(loadRadar, 5 * 60e3);
  let lastMin = -1;
  setInterval(() => {
    renderClock();
    const m = localMinutes(tzOf());
    if (m !== lastMin) { lastMin = m; applyScene(); }
  }, 1000);

  // Vorschau-Durchlauf
  if (Q.has('preview')) {
    let i = 0;
    const tag = $('#preview-tag'); tag.hidden = false;
    const NAMES = { clear: 'Klar', mostly: 'Überwiegend klar', partly: 'Teils bewölkt', cloudy: 'Bedeckt', fog: 'Nebel', drizzle: 'Nieselregen', rain: 'Regen', heavy: 'Starkregen', snow: 'Schnee', thunder: 'Gewitter' };
    const PH = { night: 'Nacht', dawn: 'Morgendämmerung', day: 'Tag', dusk: 'Abenddämmerung' };
    const step = () => {
      const [s, p, w] = PREVIEW_TOUR[i++ % PREVIEW_TOUR.length];
      PV.scene = s; PV.phase = p; PV.warn = w || null;
      tag.textContent = `Vorschau · ${NAMES[s]} · ${PH[p]}`;
      if (state.weather) render();
    };
    step(); setInterval(step, +(Q.get('every') || 10) * 1000);
  } else if (PV.scene || PV.phase) {
    // Einzelne feste Vorschau: nach dem ersten Rendern sofort anzeigen
    const iv = setInterval(() => { if (state.weather) { clearInterval(iv); applyScene(view(), true); } }, 200);
  }

  // Seitenwechsel zur Sensorseite: ?swap=45 (Sekunden)
  if (+Q.get('swap') > 4 && !PV.scene) setTimeout(() => { go('/aussen' + location.search); }, +Q.get('swap') * 1000);

  // Mauszeiger ausblenden, wenn der Monitor unbenutzt ist
  let idle;
  const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 4000); };
  ['mousemove', 'mousedown', 'touchstart', 'keydown'].forEach((e) => document.addEventListener(e, wake, { passive: true }));
  wake();
})();
