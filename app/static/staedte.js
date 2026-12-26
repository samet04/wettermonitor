/* Wettermonitor – Seite „Städte“: Hauptort und alle weiteren Orte auf einen Blick – 10 je Seite, darunter Blättern. */
(function () {
  const grid = document.getElementById('grid');
  const EN = window.WM_LANG === 'en', LOC = EN ? 'en-GB' : 'de-DE';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const J = async (u) => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };
  const U = window.U || { tr: (c) => Math.round(c) };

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
  const icon = (code, night) => (window.WX ? WX.icon(kindOf(code), night) : '');
  const T = (c) => (c == null ? '–' : U.tr(c) + '°');

  let windUnit = 'kmh';
  function wind(kmh) {
    if (kmh == null) return '–';
    if (windUnit === 'ms') return Math.round(kmh / 3.6) + ' m/s';
    if (windUnit === 'mph') return Math.round(kmh * 0.621371) + ' mph';
    if (windUnit === 'kn') return Math.round(kmh * 0.539957) + ' kn';
    if (windUnit === 'bft') { const b = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118].findIndex((x) => kmh < x); return (b < 0 ? 12 : b) + ' Bft'; }
    return Math.round(kmh) + ' km/h';
  }

  // Uhr + Datum
  function tick() {
    const d = new Date();
    document.getElementById('clock').textContent = d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
    document.getElementById('date').textContent = d.toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    grid.querySelectorAll('.ct-time[data-off]').forEach((el) => { el.textContent = cityTime(+el.dataset.off); });
  }
  // Ortszeit der Stadt (nur gezeigt, wenn sie von der eigenen abweicht)
  const cityTime = (off) => new Date(Date.now() + off * 1000).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

  let locs = [], data = {}, sig = '';
  const key = (l) => l.lat.toFixed(3) + ',' + l.lon.toFixed(3);

  function layout(n) {
    const cols = n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 5;
    const rows = Math.ceil(n / cols);
    grid.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))';
    grid.style.gridTemplateRows = 'repeat(' + rows + ', minmax(0, 1fr))';
    grid.style.setProperty('--cs', rows === 1 ? (cols <= 2 ? 1.9 : 1.6) : cols <= 2 ? 1.2 : cols === 3 ? 1.05 : cols === 4 ? 1 : 0.9);
    grid.dataset.rows = rows;
  }

  function card(l) {
    const i = l.i;
    const w = data[key(l)];
    const head = '<div class="ct-head"><span class="ct-name">' + esc(l.name || '–') + '</span>' + (i === 0 ? '<span class="ct-main" title="Hauptort">★</span>' : '') + '<span class="sp"></span>';
    if (!w) return '<a class="hc glass ct" href="/?loc=' + i + '">' + head + '</div><div class="ct-wait">' + (w === null ? 'Keine Daten' : 'Lädt …') + '</div></a>';
    const c = w.current || {}, d = w.daily || [], night = c.is_day === false;
    const off = w.utc_offset_seconds, own = -new Date().getTimezoneOffset() * 60;
    const time = off != null && off !== own ? '<span class="ct-time" data-off="' + off + '">' + cityTime(off) + '</span>' : '';
    const today = d[0] || {};
    const days = d.slice(1, 4).map((x) => '<div class="ct-d"><span class="wd">' + new Date(x.date + 'T12:00:00').toLocaleDateString(LOC, { weekday: 'short' }) + '</span><span class="ic">' + icon(x.code, false) + '</span><span class="hl"><b>' + T(x.tmax) + '</b> ' + T(x.tmin) + '</span></div>').join('');
    return '<a class="hc glass ct" href="/?loc=' + i + '">' + head + time + '</div>' +
      '<div class="ct-now"><span class="ic">' + icon(c.code, night) + '</span><span class="ct-t">' + T(c.temp) + '</span></div>' +
      '<div class="ct-cond">' + esc(condText(c.code, night)) + '</div>' +
      '<div class="ct-facts"><span>↑ ' + T(today.tmax) + '  ↓ ' + T(today.tmin) + '</span><span>💧 ' + (c.pop != null ? c.pop : today.pop != null ? today.pop : '–') + ' %</span><span>💨 ' + wind(c.wind) + '</span></div>' +
      (days ? '<div class="ct-days">' + days + '</div>' : '') + '</a>';
  }

  const PER = 10, MAX = 30;
  let page = 0, cycle = 0, cycleT = 0;
  try { page = Math.max(0, parseInt(sessionStorage.getItem('wm-city-page') || '0', 10) || 0); } catch (e) { /* egal */ }
  const pages = () => Math.max(1, Math.ceil(locs.length / PER));
  const onPage = () => locs.slice(page * PER, page * PER + PER);

  const pager = document.createElement('nav');
  pager.className = 'ct-pager'; pager.setAttribute('aria-label', 'Seiten');
  grid.after(pager);
  pager.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-go]');
    if (b && !b.disabled) { go(+b.dataset.go); restartCycle(); }
  });
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input,textarea,#modal')) return;
    if (e.key === 'ArrowRight') { go(page + 1); restartCycle(); } else if (e.key === 'ArrowLeft') { go(page - 1); restartCycle(); }
  });
  let tx = null;                                       // Wischen am Handy/Tablet
  grid.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
  grid.addEventListener('touchend', (e) => {
    if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 70 && pages() > 1) { go(page + (dx < 0 ? 1 : -1)); restartCycle(); }
  }, { passive: true });

  function go(p) {
    const n = pages(); p = ((p % n) + n) % n;           // am Ende wieder vorne anfangen
    if (p === page) return;
    page = p;
    try { sessionStorage.setItem('wm-city-page', String(page)); } catch (e) { /* egal */ }
    render(); loadWeather();
  }
  function restartCycle() {
    clearInterval(cycleT); cycleT = 0;
    if (cycle > 0 && pages() > 1) cycleT = setInterval(() => { if (!document.hidden) go(page + 1); }, cycle * 1000);
  }

  function renderPager() {
    const n = pages();
    grid.classList.toggle('paged', n > 1);
    pager.hidden = n < 2;
    if (n < 2) { pager.innerHTML = ''; return; }
    const dots = Array.from({ length: n }, (_, k) => '<button type="button" class="dot' + (k === page ? ' on' : '') + '" data-go="' + k + '" aria-label="Seite ' + (k + 1) + '"' + (k === page ? ' aria-current="page"' : '') + '></button>').join('');
    const html = '<button type="button" class="pg" data-go="' + (page - 1) + '"' + (page === 0 ? ' disabled' : '') + '><span aria-hidden="true">‹</span> Zurück</button>' +
      '<div class="mid"><span class="no">' + (page + 1) + ' / ' + n + '</span><span class="dots">' + dots + '</span></div>' +
      '<button type="button" class="pg" data-go="' + (page + 1) + '"' + (page === n - 1 ? ' disabled' : '') + '>Weiter <span aria-hidden="true">›</span></button>';
    if (pager._h !== html) { pager._h = html; pager.innerHTML = html; }
  }

  function render() {
    if (page >= pages()) page = pages() - 1;
    const list = onPage(), n = list.length;
    const hint = locs.length < 2;
    layout(n + (hint ? 1 : 0));
    let html = list.map(card).join('');
    if (hint) html += '<div class="hc glass ct ct-hint"><div class="ct-wait">Hier erscheinen alle deine Orte nebeneinander.<br><br>Weitere Orte hinzufügen: <b>Einstellungen → Orte</b> (bis zu 29 zusätzlich zum Hauptort, 10 je Seite).</div></div>';
    if (grid._h !== html) { grid._h = html; grid.innerHTML = html; }
    renderPager();
  }

  async function loadWeather() {                       // nur die sichtbare Seite laden
    await Promise.all(onPage().map(async (l) => {
      try { data[key(l)] = await J('/api/weather?lat=' + l.lat + '&lon=' + l.lon + '&name=' + encodeURIComponent(l.name || '')); }
      catch (e) { if (!(key(l) in data)) data[key(l)] = null; }   // offline: letzte Anzeige bleibt
    }));
    render();
  }

  async function loadSettings() {
    const j = await J('/api/settings');
    const s = j.s || {};
    windUnit = s.wind || (window.U && U.imp ? 'mph' : 'kmh');
    let list = [j.primary, ...(s.locations || [])].filter((l) => l && isFinite(l.lat) && isFinite(l.lon)).slice(0, MAX)
      .map((l, i) => ({ ...l, i }));                    // i = Index für „Antippen öffnet diesen Ort“
    if (s.pages && s.pages.citySort === 'az') list.sort((a, b) => String(a.name).localeCompare(String(b.name), LOC, { sensitivity: 'base' }));
    const cyc = +((s.pages && s.pages.cityCycle) || 0);
    if (cyc !== cycle) { cycle = cyc; restartCycle(); }
    const nsig = JSON.stringify(list) + windUnit;
    if (nsig !== sig) { sig = nsig; locs = list; restartCycle(); render(); await loadWeather(); }
  }

  tick(); setInterval(tick, 5000);
  loadSettings().catch(() => {});
  setInterval(() => { if (!document.hidden) loadSettings().catch(() => {}); }, 15000);
  setInterval(() => { if (!document.hidden) loadWeather(); }, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadSettings().catch(() => {}); });
})();
