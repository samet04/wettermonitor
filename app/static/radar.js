/* Wettermonitor – Seite „Radar & Karten“: DWD-Karten mit Zeitachse (bis 8 Std. zurück), Tempo, Warnungen, Blitze, Pollen, Stormtracking … */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Kartenregion an jede Karten-Anfrage hängen: Europa und Amerika nutzen teils dieselben Kartennamen,
  // ohne r= könnte der Browser-Cache (oder ein gerade umgestellter Server) Bilder der anderen Region liefern.
  const RQ = (u) => (typeof u === 'string' && u.startsWith('/api/map/') && !/[?&]r=/.test(u) && meta && meta.region) ? u + (u.includes('?') ? '&' : '?') + 'r=' + meta.region : u;
  document.querySelectorAll('[data-mi]').forEach((e) => { e.innerHTML = MapIcon.named(e.dataset.mi); });
  const J = async (u, body) => {
    u = RQ(u);
    const r = await fetch(u, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status); return r.json();
  };
  const pad = (n) => String(n).padStart(2, '0');
  const DEF = { layer: 'Niederschlagsradar', speed: 300, hours: 8, opacity: 0, k3d: {} };
  let cfg = Object.assign({}, DEF), meta = null, map = null, home = null, tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin'), CONF = {}, MODE = 'single';
  const S = { pending: new Set(), layer: null, info: null, list: [], loaded: [], idx: 0, shown: -1, playing: true, timer: null, gen: 0, k3d: {}, blobs: [], total: 0, done: 0, kind: 'static' };

  /* ── Uhr ── */
  function tick() {
    const d = new Date();
    $('#clock').textContent = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    $('#date').textContent = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  tick(); setInterval(tick, 5000);

  /* ── Einstellungen speichern ── */
  let saveT = null;
  const EMB = new URLSearchParams(location.search).get('embed') === '1';
  function save() { if (EMB) return; clearTimeout(saveT); saveT = setTimeout(() => { J('/api/settings', { s: { radar: cfg } }).catch(() => {}); }, 600); }

  /* ── Karte ── */
  function buildMap(conf) {
    CONF = conf;
    const loc = conf.location || { lat: 52.52, lon: 13.405, name: '' };
    home = [loc.lat, loc.lon];
    map = L.map('rmap', { zoomControl: false, attributionControl: false, zoomSnap: 0.25, zoomDelta: 0.5, minZoom: 5, maxZoom: 11, zoomAnimation: false, fadeAnimation: false, inertia: true });
    const wp = map.createPane('wx'); wp.style.zIndex = 300; wp.style.pointerEvents = 'none';
    const lp = map.createPane('labels'); lp.style.zIndex = 650; lp.style.pointerEvents = 'none';
    const T = conf.tiles || {}, mz = Math.min(T.maxZoom || 14, 11);
    const base = L.tileLayer(T.base || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: mz, maxNativeZoom: Math.min(mz, T.maxZoom || 16) }).addTo(map);
    const lab = T.labels ? L.tileLayer(T.labels, { maxZoom: mz, pane: 'labels' }).addTo(map) : null;
    let ok = 0, bad = 0, swapped = false;
    if (!T.base || /openstreetmap/.test(T.base)) $('#rmap').classList.add('osm-dark');
    base.on('tileload', () => ok++);
    base.on('tileerror', () => { bad++; if (!swapped && ok === 0 && bad >= 3 && T.fallback) { swapped = true; base.setUrl(T.fallback); if (lab) lab.remove(); $('#rmap').classList.add('osm-dark'); } });
    L.marker(home, { icon: L.divIcon({ html: '<div class="rd-home"></div>', iconSize: [18, 18], iconAnchor: [9, 9], className: '' }), interactive: false, keyboard: false }).addTo(map);
    map.setView(home, 7.25);
    map.on('click', onMapClick); map.on('click', fsShow);
    let rdy = false; const ready = () => { if (!rdy) { rdy = true; $('.rd-map').classList.add('rdy'); } };
    base.once('load', () => setTimeout(ready, 150)); setTimeout(ready, 2200);
    $('#z-in').onclick = () => curMaps().forEach((m) => m.zoomIn()); $('#z-out').onclick = () => curMaps().forEach((m) => m.zoomOut()); $('#z-home').onclick = () => curMaps().forEach((m) => m.setView(home, m === map ? 7.25 : 6.25));
    new ResizeObserver(() => map.invalidateSize()).observe($('#rmap'));
  }

  /* ── Laden von Bildern (begrenzte Parallelität, als Blob → flackerfrei) ── */
  const queue = []; let inflight = 0;
  function qfetch(url) { return new Promise((res, rej) => { queue.push({ url, res, rej, n: 0, g: S.gen }); drain(); }); }
  function drain() {
    // höchstens 4 gleichzeitig: Chrome öffnet je Server nur 6 Verbindungen, 2 bleiben für Seite und Daten frei
    while (inflight < 4 && queue.length) {
      const q = queue.shift(); inflight++;
      fetch(RQ(q.url)).then((r) => {
        if (r.status === 503 && q.n < 5 && q.g === S.gen) { q.n++; setTimeout(() => { if (q.g === S.gen) { queue.push(q); drain(); } }, 3000 + q.n * 2000); return null; }   // Server lädt noch
        if (!r.ok) throw new Error(r.status); return r.blob();
      }).then((b) => { if (!b) return; const u = URL.createObjectURL(b); S.blobs.push(u); q.res(u); }, q.rej).finally(() => { inflight--; drain(); });
    }
  }
  function overlay(url, op, info, z) { const i = info || S.info; return L.imageOverlay(url, (i && i.bounds) || meta.bounds, { opacity: op, interactive: false, pane: 'wx', className: 'rd-img', zIndex: z || undefined }); }
  const layerOp = () => cfg.opacity || (S.info && S.info.opacity) || 0.8;

  function clearAll() {
    S.gen++; clearTimeout(S.timer); S.timer = null; queue.length = 0;
    G.tracks.forEach(destroyTrack); G.tracks = []; clearTimeout(G.rt);
    S.loaded.forEach((o) => o.ov.remove()); Object.values(S.k3d).forEach((o) => o && o.ov && o.ov.remove());
    S.blobs.forEach((u) => URL.revokeObjectURL(u)); S.blobs = []; S.pending = new Set(); S.loaded = []; S.list = []; S.k3d = {}; S.idx = 0; S.shown = -1; S.done = 0; S.total = 0;
    progress();
  }
  function progress() { const b = $('#rd-bar'); b.style.width = S.total && S.done < S.total ? Math.round(S.done / S.total * 100) + '%' : '0%'; $('#rd-load').classList.toggle('on', S.total > 0 && S.done < S.total); }
  const msg = (t) => { const m = $('#rd-msg'); m.hidden = !t; m.textContent = t || ''; };

  // Handy/Tablet oder wenig Arbeitsspeicher: weniger Radarbilder gleichzeitig halten
  const LOWMEM = document.documentElement.classList.contains('mob') || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 900) || (navigator.deviceMemory || 8) <= 4;
  const useTiles = () => !!(S.info && S.info.tile && (S.info.tile.always || cfg.sharp) && !S.archImg);
  async function selectLayer(key, keepT) {
    const info = meta.layers.find((l) => l.key === key) || meta.layers[0];
    key = info.key; cfg.layer = key; save();
    S.layer = key; S.info = info; S.kind = info.kind;
    document.querySelectorAll('#rd-tabs button').forEach((b) => b.classList.toggle('act', b.dataset.k === key));
    $('#rd-info').innerHTML = '<b data-g="' + (info.gid || '') + '">' + MapIcon(info) + esc(info.label) + '</b><span>' + esc(info.info) + '</span><small>' + esc(credit(info)) + '</small>';
    setScale(info);
    $('#rd-q').hidden = !(info.tile && !info.tile.always); syncQ();
    const timed = ['past', 'nowcast', 'model', 'sat'].includes(info.kind);
    $('#rd-player').classList.toggle('static', !timed);
    $('#rd-hours-grp').hidden = !['past'].includes(info.kind);
    const longH = (i) => !!(i && (i.sat || i.arch || (i.hours || 0) > 8));      // Karte hat mehr als 8 Std. Verlauf
    document.querySelectorAll('.satonly').forEach((b) => { b.hidden = !longH(info) || (+b.dataset.h > (info.hours || 48) && !info.arch); });
    document.querySelectorAll('.archonly').forEach((b) => { b.hidden = !info.arch; });
    if (!info.arch) { S.arch = null; archUi(); }
    if (!longH(info) && cfg.hours > 8) { cfg.hours = 8; syncButtons(); }
    else if (!info.arch && info.hours && cfg.hours > info.hours) { cfg.hours = info.hours >= 24 ? 24 : 8; syncButtons(); }
    S.pick = false; $('#rd-days').hidden = info.kind !== 'day'; $('#rd-days').innerHTML = '';
    buildK3dBox();
    await loadFrames(keepT);
  }

  const framesUrl = (key) => '/api/map/frames?layer=' + encodeURIComponent(key) + (S.arch ? '&from=' + encodeURIComponent(S.arch.from) + '&to=' + encodeURIComponent(S.arch.to) : cfg.hours > 8 ? '&hours=' + cfg.hours : '');
  async function loadFrames(keepT) {
    if (MODE === 'storm') return loadStorm(keepT);
    if (MODE === 'multi') return loadMulti(keepT);
    clearAll(); msg(''); S.timerStarted = false;
    const gen = S.gen, key = S.layer;
    let data;
    try { data = await J(framesUrl(key)); } catch (e) { msg('Karte derzeit nicht erreichbar'); return; }
    if (gen !== S.gen) return;
    let fr = data.frames || [];
    if (['past'].includes(S.kind) && fr.length && !S.arch) {
      const last = Date.parse(fr[Math.max(0, data.now)].t);
      fr = fr.filter((f) => Date.parse(f.t) >= last - cfg.hours * 3600e3 - 60e3);
    }
    S.archImg = false;
    if (S.arch && fr.length && S.info && S.info.tile && S.info.tile.xyz && (S.info.tile.always || cfg.sharp)) {
      // Archiv im Scharf-Modus: DWD hält ältere Zeitschritte vor – kurz prüfen, ob die Kachel für den ältesten Schritt kommt, sonst Bildmodus
      try {
        const c = map.getCenter(), z = 5, n = 1 << z, lr = c.lat * Math.PI / 180;
        const x = Math.floor((c.lng + 180) / 360 * n), y = Math.floor((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2 * n);
        const r = await fetch(L.Util.template(S.info.tile.tpl, { t: fr[0].t || '', z, x, y, s: '' }));
        if (!r.ok) S.archImg = true;
      } catch (e) { S.archImg = true; }
      if (gen !== S.gen) return;
    }
    const tl = useTiles() ? S.info.tile : null;
    // Wie viele Bilder gleichzeitig im Speicher liegen dürfen. Jedes Bild bleibt entpackt im Grafikspeicher –
    // bei 24/48 Std. waren es im Bild-Modus bis zu ~580, was Handys zum Absturz bringt.
    const cap = Math.min(S.arch ? 96 : tl ? (cfg.hours > 8 ? 150 : 48) : 150, LOWMEM ? 40 : 999);
    if (fr.length > cap) {
      // gröberes Zeitraster wählen (Kachel-Modus wie bisher 10/20 Min. – der Server lädt genau diese Kacheln vor)
      const grids = tl ? [S.arch ? 15 : cfg.hours > 24 ? 20 : 10, 30, 60, 120] : [10, 15, 20, 30, 60, 120];
      for (const gs of grids) {
        const g = fr.filter((f, i) => !f.t || i === fr.length - 1 || Math.floor(Date.parse(f.t) / 60000) % gs === 0);
        if (g.length > 1) { fr = g; if (g.length <= cap) break; }
      }
      fr = fr.slice(-cap);
    }
    S.list = fr; S.total = fr.length; S.done = 0; progress();
    if (tl) {
      const nt = (data.frames[data.now] || {}).t; let nowT0 = fr[0]; fr.forEach((f) => { if (!nt || !f.t || f.t <= nt) nowT0 = f; });
      S.nowT = nowT0 ? nowT0.t : '';
      fr.slice().reverse().forEach((f) => {      // neueste zuerst: deren Kacheln werden zuerst angefragt
        const ov = tl.xyz
          ? L.tileLayer(tl.tpl, { t: f.t || '', tileSize: 512, zoomOffset: -1, pane: 'wx', opacity: 0, updateWhenIdle: false, updateWhenZooming: false, keepBuffer: 1, maxZoom: 11, maxNativeZoom: 11 })
          : L.tileLayer.wms(tl.url, { layers: tl.layer, format: tl.fmt, transparent: tl.tr, version: '1.3.0', time: f.t, tileSize: 512, pane: 'wx', opacity: 0, updateWhenIdle: false, updateWhenZooming: false, keepBuffer: 1, maxZoom: 11 });
        // Kachel kam nicht (Server lädt noch beim DWD): bis zu 3× später erneut versuchen
        ov.on('tileerror', (e) => { const im = e.tile, n = +(im.dataset.r || 0); if (n >= 3 || gen !== S.gen) return; im.dataset.r = n + 1; setTimeout(() => { if (gen === S.gen && im.isConnected) im.src = im.src.replace(/&_r=\d+$/, '') + '&_r=' + (n + 1); }, 4000 * (n + 1)); });
        ov.addTo(map); S.loaded.push({ f, ov });
        ov.once('load', () => { if (gen === S.gen) { S.done++; progress(); } });
      });
      S.loaded.sort((a, b) => (a.f.t < b.f.t ? -1 : 1));
      onLoaded(keepT); return;
    }
    // neueste zuerst laden, damit sofort etwas zu sehen ist
    const order = fr.map((f, i) => ({ f, i })).sort((a, b) => Math.abs(a.i - data.now) - Math.abs(b.i - data.now));
    const nowT = fr[Math.min(Math.max(0, data.now), fr.length - 1)];
    S.nowT = nowT ? nowT.t : '';
    order.forEach(({ f }) => {
      qfetch(f.url).then((u) => {
        if (gen !== S.gen) return;
        const ov = overlay(u, 0); ov.addTo(map);
        S.loaded.push({ f, ov });
        S.loaded.sort((a, b) => (a.f.t < b.f.t ? -1 : 1));
        S.done++; progress(); onLoaded(keepT);
      }, () => { if (gen === S.gen) { S.done++; progress(); if (!S.loaded.length && S.done >= S.total) msg('Für diese Karte liegen gerade keine Daten vor'); } });
    });
    if (S.layer === 'Stormtracking') loadK3d();
  }

  let firstShown = false;
  function onLoaded(keepT) {
    const n = S.loaded.length;
    const sc = $('#rd-scrub'); sc.max = Math.max(0, n - 1);
    const want = keepT ? S.loaded.findIndex((o) => o.f.t === keepT) : -1;
    if (!S.timerStarted) {
      // erstes Bild: das aktuellste zeigen
      const nowI = Math.max(0, S.loaded.findIndex((o) => o.f.t === S.nowT));
      S.idx = want >= 0 ? want : (nowI >= 0 ? nowI : n - 1);
      S.timerStarted = true;
      if (S.shown >= 0 && S.shown !== S.idx) hide(S.shown);
      S.shown = -1;
    } else if (S.shown >= 0) {
      S.idx = S.loaded.findIndex((o) => o.f.t === S.curT); if (S.idx < 0) S.idx = 0;
    }
    if (S.kind === 'day' && !S.pick) { const ni = S.loaded.findIndex((o) => o.f.t === S.nowT); if (ni >= 0) S.idx = ni; }
    buildTicks(); buildDays(); show(S.idx);
    if (S.playing && n > 1 && !S.timer && timed()) schedule();
    msg('');
  }
  const timed = () => ['past', 'nowcast', 'model', 'sat', 'storm', 'multi'].includes(S.kind);
  function hide(i) { const o = S.loaded[i]; if (o) o.ov.setOpacity(0); }
  function show(i) {
    const n = S.loaded.length; if (!n) return;
    i = Math.max(0, Math.min(n - 1, i));
    S.loaded.forEach((o, k) => { const target = k === i ? layerOp() : 0; if (o.cur !== target) { o.ov.setOpacity(target); o.cur = target; } });
    S.idx = i; S.shown = i; S.curT = S.loaded[i].f.t; $('#rd-scrub').value = i;
    label(S.loaded[i].f); markDays();
  }
  /* Tageswerte (UV-Index): statt Player eine Schaltfläche pro Tag */
  const dayKey = (d) => d.toLocaleDateString('de-DE', { timeZone: tz });
  function buildDays() {
    const box = $('#rd-days'); if (S.kind !== 'day') return;
    const today = dayKey(new Date()), tomorrow = dayKey(new Date(Date.now() + 864e5)), yesterday = dayKey(new Date(Date.now() - 864e5));
    box.innerHTML = '<span>Tag</span>' + S.loaded.map((o, i) => {
      const d = new Date(o.f.t), k = dayKey(d);
      const name = k === today ? 'Heute' : k === tomorrow ? 'Morgen' : k === yesterday ? 'Gestern' : d.toLocaleDateString('de-DE', { weekday: 'long', timeZone: tz });
      return '<button type="button" data-di="' + i + '"><b>' + esc(name) + '</b><small>' + esc(d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', timeZone: tz })) + '</small></button>';
    }).join('');
  }
  function markDays() { document.querySelectorAll('#rd-days button').forEach((b) => b.classList.toggle('act', +b.dataset.di === S.idx)); }
  function label(f) {
    if (S.kind === 'day' && f.t) {
      const d = new Date(f.t); $('#rd-stamp').textContent = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }); $('#rd-stamp').classList.remove('fc'); return;
    }
    if (!f.t) { $('#rd-time').textContent = 'aktuell'; $('#rd-stamp').textContent = ''; return; }
    const d = new Date(f.t), diff = Math.round((d - Date.now()) / 60000);
    const hm = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: tz }), day = d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: tz });
    let rel;
    if (Math.abs(diff) <= 4) rel = 'jetzt';
    else if (diff < 0) rel = diff > -90 ? 'vor ' + (-diff) + ' Min.' : 'vor ' + Math.floor(-diff / 60) + ' Std. ' + (-diff % 60 ? (-diff % 60) + ' Min.' : '');
    else rel = diff < 90 ? 'in ' + diff + ' Min.' : 'in ' + Math.floor(diff / 60) + ' Std. ' + (diff % 60 ? (diff % 60) + ' Min.' : '');
    $('#rd-time').innerHTML = '<b>' + hm + '</b> · ' + esc(day) + ' · ' + esc(rel.trim()) + (f.kind === 'fcst' ? ' <em>Vorhersage</em>' : '');
    $('#rd-stamp').innerHTML = (f.kind === 'fcst' ? 'Vorhersage ' : '') + hm + ' Uhr';
    $('#rd-stamp').classList.toggle('fc', f.kind === 'fcst');
  }
  function buildTicks() {
    const n = S.loaded.length, box = $('#rd-ticks'); box.innerHTML = '';
    if (n < 2) return;
    const tcs = S.loaded.map((o) => o.f.t ? new Date(o.f.t) : null);
    const span = (tcs[n - 1] - tcs[0]) / 3600e3, stepH = span > 100 ? 24 : span > 40 ? 6 : span > 20 ? 3 : span > 6 ? 1 : span > 3 ? 0.5 : 0.25;
    let lastLab = -1e9;
    tcs.forEach((d, i) => {
      if (!d) return;
      if (stepH === 24) {
        const pd = i ? tcs[i - 1] : null;
        if (pd && pd.getDate() === d.getDate()) return;
        const t = document.createElement('span'); t.style.left = (i / (n - 1) * 100) + '%'; t.textContent = DN[d.getDay()] + ' ' + d.getDate() + '.'; box.appendChild(t); return;
      }
      const hrs = d.getTime() / 3600e3 - (d.getTimezoneOffset() / -60);
      const isBoundary = d.getMinutes() % (stepH * 60 < 60 ? stepH * 60 : 60) === 0 && (stepH < 1 || Math.round(hrs) % stepH === 0 && d.getMinutes() === 0);
      if (!isBoundary || d.getTime() - lastLab < stepH * 3600e3 * 0.9) return;
      lastLab = d.getTime();
      const t = document.createElement('span'); t.style.left = (i / (n - 1) * 100) + '%';
      t.className = S.loaded[i].f.kind === 'fcst' ? 'fc' : '';
      t.textContent = (span > 20 && d.getHours() === 0 ? DN[d.getDay()] + ' ' : '') + pad(d.getHours()) + ':' + pad(d.getMinutes()); box.appendChild(t);
    });
    const nowI = S.loaded.map((o) => o.f.kind).lastIndexOf('past');
    if (nowI >= 0 && nowI < n - 1) { const m = document.createElement('i'); m.style.left = (nowI / (n - 1) * 100) + '%'; m.title = 'Jetzt'; box.appendChild(m); }
  }

  /* ── Abspielen ── */
  function schedule() {
    clearTimeout(S.timer);
    S.timer = setTimeout(() => {
      S.timer = null;
      if (!S.playing || S.loaded.length < 2 || !timed()) return;
      const last = S.idx >= S.loaded.length - 1;
      if (last) { S.timer = setTimeout(() => { S.timer = null; show(0); schedule(); }, cfg.speed * 4); return; }
      // Kachel-Modus: Zeitschritte, deren Kacheln noch laden, überspringen – sonst blitzen Lücken auf; sind alle weiteren noch nicht da, kurz warten
      const busy = (o) => !!(o && o.ov && o.ov._loading);
      let j = S.idx + 1; while (j < S.loaded.length - 1 && busy(S.loaded[j])) j++;
      if (busy(S.loaded[j])) { S.timer = setTimeout(() => { S.timer = null; if (S.playing) schedule(); }, 350); return; }
      show(j); schedule();
    }, cfg.speed);
  }
  function setPlaying(p) {
    S.playing = p; $('#rd-play').textContent = p ? '⏸' : '▶'; $('#rd-play').setAttribute('aria-label', p ? 'Pause' : 'Abspielen');
    clearTimeout(S.timer); S.timer = null; if (p && timed() && S.loaded.length > 1) schedule();
  }

  /* ── Stormtracking-Ebenen ── */
  function buildK3dBox() {
    const box = $('#rd-k3d');
    if (S.layer !== 'Stormtracking') { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<div class="k-h">Ebenen</div>' + meta.k3d.map((k) => {
      const on = cfg.k3d[k.key] != null ? cfg.k3d[k.key] : k.on;
      return '<button type="button" class="k' + (on ? ' on' : '') + '" data-k="' + k.key + '"><i style="background:' + k.color + '"></i>' + esc(k.label) + '</button>';
    }).join('');
  }
  async function loadK3d() {
    const gen = S.gen;
    meta.k3d.forEach((k) => {
      const on = cfg.k3d[k.key] != null ? cfg.k3d[k.key] : k.on;
      if (!on) return;
      qfetch('/api/map/img?layer=' + k.key).then((u) => {
        if (gen !== S.gen) return;
        const ov = overlay(u, 0.95); ov.addTo(map); S.k3d[k.key] = { ov };
      }, () => {});
    });
  }
  $('#rd-k3d').addEventListener('click', (e) => {
    const b = e.target.closest('button.k'); if (!b) return;
    const k = b.dataset.k, def = meta.k3d.find((x) => x.key === k), cur = cfg.k3d[k] != null ? cfg.k3d[k] : def.on, on = !cur;
    cfg.k3d[k] = on; b.classList.toggle('on', on); save();
    if (!on && S.k3d[k]) { S.k3d[k].ov.remove(); delete S.k3d[k]; }
    if (on && !S.k3d[k]) { const gen = S.gen; qfetch('/api/map/img?layer=' + k).then((u) => { if (gen !== S.gen || S.k3d[k]) return; const ov = overlay(u, 0.95); ov.addTo(map); S.k3d[k] = { ov }; }, () => {}); }
  });

  /* ── Klick auf die Karte: Warnungen / Gewitterzellen ── */
  const WARN_GROUP = { WIND: '💨 Wind', STURM: '🌪 Sturm', ORKAN: '🌀 Orkan', GEWITTER: '⛈ Gewitter', TORNADO: '🌀 Tornado', REGEN: '🌧 Regen', SCHNEEREGEN: '🌨 Schneeregen', SCHNEE: '❄️ Schnee',
    FROST: '🌡 Frost', GLAETTE: '🧊 Glätte', NEBEL: '🌫 Nebel', HITZE: '🥵 Hitze', UV: '☀️ UV', HAWARNLAGE: '⚠️ Hochwasser', KUESTE: '🌊 Küste' };
  const PARAM = { MaxWind: '💨 Max. Wind', MaxGust: '🌬 Max. Böen', Precipitation: '🌧 Niederschlag', Snow: '❄️ Schnee', Temperature: '🌡 Temperatur', IceAccumulation: '🧊 Eisaufkommen' };
  const WARN_ICON = [[/gewitter|hagel|blitz|thunder|hail/, '⛈'], [/tornado|orkan|hurricane|tropical/, '🌀'], [/sturm|wind|böe|boe|gale/, '💨'], [/starkregen|regen|niederschlag|rain/, '🌧'],
    [/schneeregen|eisregen|freezing|sleet/, '🌨'], [/schnee|schneefall|schneeverwehung|snow|winter|blizzard/, '❄️'], [/glatt|glätte|frost|freeze|ice/, '🧊'], [/nebel|fog/, '🌫'],
    [/hitze|wärme|waerme|heat/, '🥵'], [/uv/, '☀️'], [/hochwasser|sturmflut|küste|kueste|flood|surf|coastal/, '🌊'], [/tau/, '💧'], [/fire|red flag/, '🔥']];
  const WARN_T = (w) => String(w).toLowerCase().replace(/(^|[\s\-\/])([a-zäöüß])/g, (m, p, c) => p + c.toUpperCase());
  function warnType(p) {
    let ev = String(p.EVENT || '').trim();
    if (!ev && p.HEADLINE) { const m = /\bvor\s+(.+)$/i.exec(String(p.HEADLINE)); if (m) ev = m[1].trim(); }
    const low = ev.toLowerCase(), g = WARN_GROUP[p.EC_GROUP] || '';
    if (!ev) return g;
    const ic = (WARN_ICON.find(([re]) => re.test(low)) || [])[1];
    return (ic ? ic + ' ' : (g ? g.split(' ')[0] + ' ' : '')) + WARN_T(ev);
  }
  const DIR_DE = { north: 'Nord', northeast: 'Nordost', east: 'Ost', southeast: 'Südost', south: 'Süd', southwest: 'Südwest', west: 'West', northwest: 'Nordwest' };
  const PNAME_DE = { 'wind direction': 'Windrichtung', gusts: 'Böen', 'exposed gusts': 'Böen in exponierten Lagen', 'max wind': 'Max. Wind', 'max gust': 'Max. Böen', maxgust: 'Max. Böen', maxwind: 'Max. Wind',
    precipitation: 'Niederschlag', snow: 'Schnee', snowfall: 'Schneefall', temperature: 'Temperatur', 'ice accumulation': 'Eisaufkommen', 'wind speed': 'Windgeschwindigkeit', rain: 'Regen', hail: 'Hagel', visibility: 'Sicht' };
  function warnParams(p) {
    if (!p.PARAMETERNAME || !p.PARAMETERVALUE) return '';
    const names = String(p.PARAMETERNAME).split(';'), vals = String(p.PARAMETERVALUE).split(';');
    return names.map((n, i) => {
      const k = n.trim(), v = (vals[i] || '').trim().replace(/\[([^\]]*)\]/g, '$1');
      if (!v) return '';
      const nm = PARAM[k] || PNAME_DE[k.toLowerCase()] || k, vv = DIR_DE[v.toLowerCase()] || v;
      return '<span>' + esc(nm) + ': ' + esc(vv) + '</span>';
    }).join('');
  }
  const dt = (s) => { if (!s) return ''; const d = new Date(s); return isNaN(d) ? esc(s) : d.toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
  function warnAlt(p) {      // Höhenangabe nur, wenn sie eine echte Einschränkung ist (DWD liefert sonst „unbegrenzt“ als ~9842 m)
    const lo = parseFloat(p.ALTITUDE), hi = parseFloat(p.CEILING), r = (x) => Math.round(x).toLocaleString('de-DE') + ' m';
    const hasLo = isFinite(lo) && lo > 0, hasHi = isFinite(hi) && hi > 0 && hi < 9000;
    if (hasLo && hasHi) return 'Höhe: ' + r(lo) + ' – ' + r(hi);
    if (hasLo) return 'Ab ' + r(lo) + ' Höhe';
    if (hasHi) return 'Bis ' + r(hi) + ' Höhe';
    return '';
  }
  function warnCard(p) {
    const sev = parseInt(p.EC_SEVERITY || p.SEVERITY || '2'), col = String(p.EC_AREA_COLOR || '').toLowerCase();
    let lv = 2, txt = 'Wetterwarnung';
    if (/grün|green/.test(col) || sev === 1) { lv = 1; txt = 'Vorabinformation'; }
    else if (/gelb|yellow/.test(col) || sev === 2) { lv = 2; txt = 'Wetterwarnung'; }
    else if (/orange/.test(col) || sev === 3) { lv = 3; txt = 'Markante Wetterwarnung'; }
    else if (/rot|red/.test(col) || sev === 4) { lv = 4; txt = 'Unwetterwarnung'; }
    else if (/lila|purple/.test(col) || sev === 5) { lv = 5; txt = 'Extremes Unwetter'; }
    const type = warnType(p);
    return '<div class="wc sev' + lv + '"><div class="wc-h"><span class="wc-b">' + txt + '</span><span>' + esc(type) + '</span></div>' +
      (p.HEADLINE ? '<div class="wc-t">' + esc(p.HEADLINE) + '</div>' : '') + (p.DESCRIPTION ? '<div class="wc-d">' + esc(p.DESCRIPTION) + '</div>' : '') +
      (p.INSTRUCTION ? '<div class="wc-i">💡 <b>Empfehlung:</b> ' + esc(p.INSTRUCTION) + '</div>' : '') +
      '<div class="wc-m">' + (p.ONSET || p.EFFECTIVE ? '<span>🕐 Von: ' + dt(p.ONSET || p.EFFECTIVE) + '</span>' : '') + (p.EXPIRES ? '<span>🕓 Bis: ' + dt(p.EXPIRES) + '</span>' : '') +
      warnParams(p) +
      (warnAlt(p) ? '<span>⛰ ' + warnAlt(p) + '</span>' : '') + (p.SENDERNAME ? '<span>📡 ' + esc(p.SENDERNAME) + '</span>' : '') + '</div></div>';
  }
  const K_LABEL = { CELL_ID: 'Zell-ID', ID: 'ID', ONSET: 'Erkannt um', SPEED: 'Zuggeschwindigkeit (km/h)', DIRECTION: 'Zugrichtung (°)', II: 'Intensität (Stufe)', TAO: 'Alter (Min.)', STATUS: 'Status',
    STYPE: 'Zellentyp', DBZMAX: 'Max. Reflektivität (dBZ)', HDBZMAX: 'Höhe Max. (km)', ET45: 'Echotop 45 dBZ (km)', ET18: 'Echotop 18 dBZ (km)', VIL: 'Flüssigwassergehalt (kg/m²)',
    POH: 'Hagelwahrscheinlichkeit (%)', MESHS: 'Max. Hagelgröße (cm)', FCST_SPEED: 'Prognose Geschw. (km/h)', FCST_DIR: 'Prognose Richtung (°)', FCST_DIST: 'Prognose Distanz (km)',
    FCST_TIME: 'Prognose in (Min.)', TREND: 'Intensitätstrend', SEV_TREND: 'Schweretrend', SSPEED: 'Startgeschw. (km/h)', ESPEED: 'Endgeschw. (km/h)' };
  const K_TITLE = { K3D_EVAL_current_cells: 'Aktuelle Zelle', K3D_EVAL_cell_info: 'Zellinformation', K3D_EVAL_track_points: 'Track-Punkt', K3D_EVAL_id_sevTrend: 'Intensitätstrend', K3D_EVAL_fcst_cone: 'Vorhersage-Kegel', K3D_EVAL_fcst_track: 'Vorhersage-Zugbahn' };
  function stormCard(f) {
    const rows = Object.keys(f.props).filter((k) => f.props[k] != null && f.props[k] !== '' && K_LABEL[k]).map((k) => {
      let v = f.props[k];
      if (k === 'II') v = ({ 1: '🟡 schwach', 2: '🟠 mittel', 3: '🔴 stark', 4: '🔴🔴 extrem' })[parseInt(v)] || v;
      if (k === 'TREND' || k === 'SEV_TREND') v = String(v) === '1' ? '📈 Zunahme' : String(v) === '-1' ? '📉 Abnahme' : String(v) === '0' ? '➡ Konstant' : v;
      if (k === 'ONSET') v = dt(v);
      return '<div class="kr"><span>' + esc(K_LABEL[k]) + '</span><b>' + esc(v) + '</b></div>';
    }).join('');
    return '<div class="sc"><div class="sc-h">' + esc(K_TITLE['' + f.layer] || f.layer) + '</div>' + (rows || '<div class="kr"><span>Keine Detailwerte</span></div>') + '</div>';
  }
  async function onMapClick(e, paneInfo) {
    let i = paneInfo || S.info;
    if (MODE === 'storm') { const ii = G.tracks.map((t) => t.info); i = ii.find((x) => x.click === 'storm') || ii.find((x) => x.click); }
    if (!i || !i.click) return;
    const m = $('#rd-modal'); m.hidden = false; m.classList.remove('pk');
    $('#rd-mt').textContent = i.click === 'warn' ? (meta.region === 'us' ? '⚠️ NWS-Warnungen' : '⚠️ DWD-Wetterwarnungen') : '⛈ Gewitterzellen';
    const body = $('#rd-mb'); body.innerHTML = '<div class="wc-none">⏳ Lade …</div>';
    try {
      const j = await J('/api/map/info?layer=' + i.key + '&lat=' + e.latlng.lat.toFixed(5) + '&lng=' + e.latlng.lng.toFixed(5));
      const fs = j.features || [];
      if (!fs.length) { body.innerHTML = '<div class="wc-none">' + (i.click === 'warn' ? '✅ Keine aktiven Warnungen an dieser Stelle' : 'Hier ist keine Gewitterzelle. Tippe direkt auf eine rote Zelle.') + '</div>'; return; }
      if (i.click === 'warn') {
        const sorted = fs.slice().sort((a, b) => parseInt((b.props || {}).EC_SEVERITY || 0) - parseInt((a.props || {}).EC_SEVERITY || 0));
        const area = (sorted[0].props || {}).GEN || (sorted[0].props || {}).NAME || '';
        body.innerHTML = (area ? '<div class="wc-area">📍 ' + esc(area) + '</div>' : '') + '<div class="wc-cnt">' + fs.length + ' aktive Warnung' + (fs.length !== 1 ? 'en' : '') + '</div>' + sorted.map((f) => warnCard(f.props || {})).join('');
      } else body.innerHTML = fs.map(stormCard).join('');
    } catch (err) { body.innerHTML = '<div class="wc-none">❌ Abfrage fehlgeschlagen</div>'; }
  }
  // Fenster mit kurzer Ausblend-Animation schließen (wie das Einstellungsmenü)
  function hideModal() {
    const m = $('#rd-modal'); if (m.hidden || m.classList.contains('closing')) return;
    const done = () => { m.classList.remove('closing'); m.hidden = true; closePicker(); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    m.classList.add('closing'); setTimeout(done, 200);
  }
  $('#rd-mx').onclick = hideModal;
  $('#rd-modal').addEventListener('click', (e) => { if (e.target.id === 'rd-modal') hideModal(); });

  /* ── Archiv: gespeicherte Tage ansehen ── */
  const DN = window.WM_LANG === 'en' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  function archUi() {
    const box = $('#rd-arch'); if (!box) return;
    const btn = $('#rd-archbtn'); if (btn) btn.classList.toggle('act', !!S.arch);
    if (S.arch) { box.hidden = false; box.innerHTML = '<span>Archiv</span><b>' + esc(S.arch.label) + '</b><button type="button" data-live="1">● Live</button>'; }
    else if (!S.archOpen) box.hidden = true;
  }
  async function archToggle() {
    const box = $('#rd-arch');
    if (S.archOpen) { S.archOpen = false; archUi(); if (!S.arch) box.hidden = true; return; }
    S.archOpen = true; box.hidden = false; box.innerHTML = '<span>Archiv</span><em>lädt …</em>';
    let d; try { d = await J('/api/map/archive?layer=' + encodeURIComponent(S.layer)); } catch (e) { d = null; }
    if (!S.archOpen) return;
    if (!d || !d.n) { box.innerHTML = '<span>Archiv</span><em>Noch nichts gespeichert – die Bilder sammeln sich ab jetzt automatisch.</em><button type="button" data-live="1">Schließen</button>'; return; }
    const first = new Date(d.first), today = new Date(); today.setHours(0, 0, 0, 0);
    const days = []; for (let t = new Date(today); t.getTime() >= new Date(first).setHours(0, 0, 0, 0) && days.length < 31; t.setDate(t.getDate() - 1)) days.push(new Date(t));
    box.innerHTML = '<span>Archiv</span>' + days.map((t, i) => '<button type="button" data-ad="' + t.getTime() + '">' + (i === 0 ? 'Heute' : i === 1 ? 'Gestern' : DN[t.getDay()] + ' ' + t.getDate() + '.' + (t.getMonth() + 1) + '.') + '</button>').join('') + '<button type="button" data-live="1">✕</button>';
  }
  function archPick(ms) {
    const a = new Date(ms), b = new Date(ms); b.setDate(b.getDate() + 1);
    const to = Math.min(b.getTime(), Date.now()), today = new Date(); today.setHours(0, 0, 0, 0);
    const lab = a.getTime() === today.getTime() ? 'Heute' : a.getTime() === today.getTime() - 86400e3 ? 'Gestern' : DN[a.getDay()] + ', ' + a.getDate() + '.' + (a.getMonth() + 1) + '.';
    S.arch = { from: a.toISOString().replace(/\.\d+Z$/, 'Z'), to: new Date(to).toISOString().replace(/\.\d+Z$/, 'Z'), label: lab }; S.archOpen = false;
    archUi(); syncButtons(); loadFrames('');
  }
  $('#rd-arch').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ad) archPick(+b.dataset.ad);
    else if (b.dataset.live) { const was = !!S.arch; S.arch = null; S.archOpen = false; archUi(); syncButtons(); $('#rd-arch').hidden = true; if (was) { S.timerStarted = false; loadFrames(''); } }
  });

  /* ── Bedienung ── */
  function syncButtons() {
    document.querySelectorAll('[data-sp]').forEach((b) => b.classList.toggle('act', +b.dataset.sp === cfg.speed));
    document.querySelectorAll('[data-h]').forEach((b) => b.classList.toggle('act', !S.arch && +b.dataset.h === cfg.hours));
    document.querySelectorAll('[data-op]').forEach((b) => b.classList.toggle('act', (cfg.opacity || (S.info && S.info.opacity)) && Math.abs((cfg.opacity || 0) - +b.dataset.op) < 0.01));
  }
  const ctlClick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sp) { cfg.speed = +b.dataset.sp; save(); if (S.playing) setPlaying(true); }
    else if (b.dataset.di) { S.pick = true; show(+b.dataset.di); }
    else if (b.dataset.h) { cfg.hours = +b.dataset.h; if (S.arch) { S.arch = null; archUi(); } save(); loadFrames(S.curT); }
    else if (b.dataset.op) { cfg.opacity = +b.dataset.op; save(); S.loaded.forEach((o) => { o.cur = -1; }); show(S.idx); }
    else if (b.id === 'rd-archbtn') archToggle();
    else if (b.id === 'rd-play') setPlaying(!S.playing);
    else if (b.id === 'rd-ref') { S.timerStarted = false; loadFrames(S.curT); }
    syncButtons();
  };
  $('#rd-player').addEventListener('click', ctlClick); $('#rd-op').addEventListener('click', ctlClick);
  $('#rd-scrub').addEventListener('input', (e) => { setPlaying(false); show(+e.target.value); });
  $('#rd-pick2').addEventListener('click', () => { if (meta) openPicker(); });
  $('#rd-tabs').addEventListener('click', (e) => { if (e.target.closest('#rd-pickbtn')) { openPicker(); return; } const b = e.target.closest('button[data-k]'); if (!b) return; if (MODE === 'multi') { setPaneLayer(MV.act, b.dataset.k); return; } S.timerStarted = false; selectLayer(b.dataset.k).then(syncButtons); });
  document.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); setPlaying(!S.playing); }
    else if (e.key === 'ArrowLeft') { setPlaying(false); show(S.idx - 1); }
    else if (e.key === 'ArrowRight') { setPlaying(false); show(S.idx + 1); }
  });


  /* ── Automatische Aktualisierung: neue Bilder kommen von selbst dazu und werden mit abgespielt ── */
  async function refreshInc() {
    if (document.hidden || !meta || !S.layer || S.kind !== 'past' || S.arch || MODE !== 'single' || !S.timerStarted || S.refreshing || !S.loaded.length) return;
    if (useTiles()) {       // Kachel-Modus: bei neuem Zeitschritt komplett neu aufbauen (Kacheln sind billig)
      S.refreshing = true;
      try { const d = await J('/api/map/frames?layer=' + encodeURIComponent(S.layer)); const lt = (d.frames[d.frames.length - 1] || {}).t, mine = S.loaded[S.loaded.length - 1].f.t; if (lt && lt > mine) { const w = S.playing; loadFrames(w ? '' : S.curT); } } catch (e) { /* später */ } finally { S.refreshing = false; }
      return;
    }
    S.refreshing = true;
    const gen = S.gen, key = S.layer;
    try {
      const data = await J(framesUrl(key));
      if (gen !== S.gen) return;
      let fr = data.frames || [];
      if (fr.length) { const last = Date.parse(fr[Math.max(0, data.now)].t); fr = fr.filter((f) => Date.parse(f.t) >= last - cfg.hours * 3600e3 - 60e3); }
      const have = new Set(S.loaded.map((o) => o.f.t));
      const add = fr.filter((f) => !have.has(f.t) && !S.pending.has(f.t));
      if (!add.length) { if (S.loaded[S.idx]) label(S.loaded[S.idx].f); return; }
      const wasLast = S.idx >= S.loaded.length - 1;
      S.total += add.length; progress();
      add.forEach((f) => {
        S.pending.add(f.t);
        qfetch(f.url).then((u) => {
          if (gen !== S.gen) return;
          const ov = overlay(u, 0); ov.addTo(map);
          S.loaded.push({ f, ov }); S.loaded.sort((a, b) => (a.f.t < b.f.t ? -1 : 1));
          const newest = S.loaded[S.loaded.length - 1].f.t, cut = Date.parse(newest) - cfg.hours * 3600e3 - 60e3;
          while (S.loaded.length > 2 && Date.parse(S.loaded[0].f.t) < cut) { const o = S.loaded.shift(); o.ov.remove(); }
          S.done++; progress();
          const follow = wasLast && !S.playing && f.t === newest;
          if (follow) S.curT = f.t;
          let i = S.loaded.findIndex((o) => o.f.t === S.curT); if (i < 0) i = 0;
          S.idx = i; $('#rd-scrub').max = Math.max(0, S.loaded.length - 1);
          buildTicks(); show(i);
          if (S.playing && !S.timer && S.loaded.length > 1) schedule();
        }, () => { S.done++; progress(); }).finally(() => S.pending.delete(f.t));
      });
    } catch (e) { /* nächster Versuch in 60 s */ } finally { S.refreshing = false; }
  }

  /* ── Vollbild: Tippen blendet die Steuerung für ein paar Sekunden ein ── */
  const FS = { on: false, t: null }, root = document.documentElement;
  function fsShow() { if (!FS.on) return; root.classList.add('rd-show'); clearTimeout(FS.t); FS.t = setTimeout(() => root.classList.remove('rd-show'), 4500); }
  function setFull(on) {
    FS.on = on; root.classList.toggle('rd-full', on); root.classList.remove('rd-show'); clearTimeout(FS.t);
    const b = $('#z-full'); b.textContent = on ? '✕' : '⛶'; b.title = on ? 'Vollbild beenden' : 'Vollbild';
    try {
      if (on && root.requestFullscreen) { const p = root.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
      else if (!on && document.fullscreenElement) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { /* CSS-Vollbild genügt */ }
    if (on) fsShow();
    [60, 350, 800].forEach((d) => setTimeout(() => map && map.invalidateSize(), d));
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && FS.on) setFull(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && FS.on) setFull(false); else if (e.key === 'f' && !e.ctrlKey && !e.metaKey) setFull(!FS.on); });
  $('#z-full').onclick = () => setFull(!FS.on);
  ['#rd-player', '#rd-scale', '.rd-zoom', '#rd-op'].forEach((s) => { const el = $(s); if (el) ['pointerdown', 'input'].forEach((ev) => el.addEventListener(ev, fsShow, { passive: true })); });

  /* ── Skala / Info / Qualität ── */
  let scaleTok = 0;
  let lastScale = null;
  function drawScale(d) {
    lastScale = d;
    const box = $('#rd-sc'), imp = window.WM_UNITS === 'imperial', n = (d.items || []).length; if (!n) return false;
    const items = d.items.map((i) => (imp && i.li != null ? { c: i.c, l: i.li } : i));   // eigene Skalen haben US-Beschriftungen
    const W = Math.max(200, box.clientWidth || 600), maxLen = Math.max(1, ...items.map((i) => String(i.l || '').length));
    const fitsAll = maxLen * 9.5 + 10 <= W / n;   // jede Beschriftung passt in ihr Feld (z. B. Kategorien) → alle zeigen
    const cap = Math.max(2, Math.floor(W / (maxLen * 9.5 + 14))), step = fitsAll ? 1 : Math.max(1, Math.ceil(n / cap));
    let h = '<div class="sc-bar">' + items.map((i) => '<i style="background:' + esc(i.c) + '"></i>').join('') + '</div><div class="sc-lab">';
    items.forEach((i, k) => {
      if (!i.l || k % step !== 0 && !(k === n - 1 && (n - 1) % step >= step / 2)) return;
      h += '<span style="left:' + ((k + 0.5) / n * 100) + '%">' + esc(i.l) + '</span>';
    });
    box.innerHTML = h + '</div>'; return true;
  }
  if (window.ResizeObserver) { let rw = 0; new ResizeObserver((es) => { const w = Math.round(es[0].contentRect.width); if (w && Math.abs(w - rw) > 8 && lastScale && !$('#rd-sc').hidden) { rw = w; drawScale(lastScale); } }).observe($('#rd-sc')); }
  function setScale(info) {
    const sc = $('#rd-scale'), im = $('#rd-scale-img'), box = $('#rd-sc'), key = info && info.key, tok = ++scaleTok;
    if (!(info && info.legend)) { sc.hidden = true; im.removeAttribute('src'); box.innerHTML = ''; return; }
    sc.hidden = false; $('#rd-scale-link').hidden = false; $('#rd-scale-link').href = RQ('/api/map/legend?layer=' + encodeURIComponent(key));
    $('#rd-sl').textContent = 'Skala'; $('#rd-sl').classList.remove('own'); box.hidden = false; box.innerHTML = '<span class="sc-wait">Skala wird geladen …</span>'; lastScale = null; im.hidden = true; im.removeAttribute('src');
    const fallback = () => {       // JSON-Legende nicht verfügbar → Bild des Servers
      if (tok !== scaleTok) return; box.hidden = true; im.hidden = false; im.dataset.v = '';
      im.onerror = () => { if (!im.dataset.v) { im.dataset.v = '1'; im.src = RQ('/api/map/legend?layer=' + encodeURIComponent(key)); } else sc.hidden = true; };
      im.src = RQ('/api/map/legend?h=1&layer=' + encodeURIComponent(key));
    };
    fetch(RQ('/api/map/scale?layer=' + encodeURIComponent(key))).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((d) => {
      if (tok !== scaleTok) return;
      if (!drawScale(d)) return fallback();
      const ttl = (window.WM_UNITS === 'imperial' && d.title_imp) || d.title;
      if (ttl && ttl.length <= 18) $('#rd-sl').textContent = ttl;
      $('#rd-sl').classList.toggle('own', !!d.own);   // Einheiten wie µg/m³ nicht in Großbuchstaben
      $('#rd-scale-link').hidden = !!d.own;          // eigene Skala: kein Bild des Anbieters
    }).catch(fallback);
  }
  function credit(info) { return info.credit ? '© ' + info.credit : /EUMETSAT/.test(info.info) ? '© EUMETSAT (EUMETView)' : '© Deutscher Wetterdienst (CC BY 4.0)'; }
  function setInfo(info) {
    $('#rd-info').innerHTML = '<b data-g="' + (info.gid || '') + '">' + MapIcon(info) + esc(info.label) + '</b><span>' + esc(info.info) + '</span><small>' + esc(credit(info)) + '</small>';
  }
  function syncQ() { document.querySelectorAll('#rd-q [data-q]').forEach((b) => b.classList.toggle('act', (+b.dataset.q === 1) === !!cfg.sharp)); }
  const curMaps = () => (MODE === 'multi' && MV.maps.length ? MV.maps : [map]);

  /* ── Gruppen-Engine: mehrere Karten (Gewitter-Modus, Multiview) laufen an einer gemeinsamen Zeitachse ── */
  const G = { tracks: [], rt: null };
  const INFO = (k) => meta.layers.find((l) => l.key === k);
  const STORM = [
    ['Satellit', ['SatKonv', 'SatIR', 'SatWolken', 'SatRegen', 'SatKIdx', 'SatRDT', 'SatBlitz']],
    ['Radar', ['Niederschlagsradar', 'NEXRAD', 'RadarRV', 'WN-Produkt']],
    ['Blitze & Zellen', ['Blitzdichte', 'FlashArea', 'FlashGeo', 'Gewittercluster', 'Stormtracking', 'Unwetter']],
    ['Warnungen', ['Autowarn', 'NCEW', 'Warnungen', 'Hurrikane']]
  ];
  const STORM_ORDER = [].concat(...STORM.map((g) => g[1]));
  const STORM_ON = ['Niederschlagsradar', 'Blitzdichte', 'Gewittercluster', 'Stormtracking', 'Unwetter'];
  const stormOn = (k) => (cfg.storm[k] != null ? !!cfg.storm[k] : STORM_ON.includes(k));
  const stormSel = () => STORM_ORDER.filter((k) => INFO(k) && stormOn(k));

  function mkTrack(m, key, z) { return { key, info: INFO(key), map: m, z, frames: [], extras: [], curF: null, curOp: -1, dead: false }; }
  function destroyTrack(T) { T.dead = true; T.frames.forEach((f) => f.ov.remove()); T.extras.forEach((o) => o.remove()); T.frames = []; T.extras = []; }
  function trackWindow(T, data) {
    const fr = data.frames || [], k = T.info.kind, h = Math.min(cfg.hours, 48) * 3600e3, now = Date.now();
    if (!fr.length) return fr;
    const lastPast = Date.parse(fr[Math.min(Math.max(0, data.now), fr.length - 1)].t);
    const gs = cfg.hours > 24 ? 20 : cfg.hours > 8 ? 10 : 0;          // langer Verlauf: nur alle 10 bzw. 20 Minuten ein Bild
    const thin = (list) => (gs ? list.filter((f, i) => i === list.length - 1 || Math.floor(Date.parse(f.t) / 60000) % gs === 0) : list);
    // Handy: je Ebene höchstens 24 Bilder (mehrere Ebenen liegen übereinander), gleichmäßig verteilt, das neueste bleibt
    const fit = (list, n) => (LOWMEM && list.length > n ? list.filter((f, i) => i === list.length - 1 || (list.length - 1 - i) % Math.ceil(list.length / n) === 0) : list);
    if (k === 'past' || k === 'sat' || k === 'nowcast') return fit(thin(fr.filter((f) => Date.parse(f.t) >= lastPast - h - 60e3)), 24);
    if (k === 'model') return fr.filter((f) => { const t = Date.parse(f.t); return t >= now - 3600e3 && t <= now + 12 * 3600e3; });
    return fr;     // day
  }
  async function loadTrack(T, gen) {
    const info = T.info; let items;
    if (!info) return;
    if (info.kind === 'static') items = [{ ms: null, url: '/api/map/img?layer=' + encodeURIComponent(T.key) }];
    else {
      let data; try { data = await J('/api/map/frames?layer=' + encodeURIComponent(T.key)); } catch (e) { return; }
      if (gen !== S.gen || T.dead) return;
      items = trackWindow(T, data).map((f) => ({ ms: Date.parse(f.t), url: f.url }));
    }
    const k3 = T.key === 'Stormtracking' ? meta.k3d.filter((k) => (cfg.k3d[k.key] != null ? cfg.k3d[k.key] : k.on)) : [];
    S.total += items.length + k3.length; progress();
    const fin = () => { if (gen === S.gen) { S.done++; progress(); } };
    items.forEach((it) => {
      qfetch(it.url).then((u) => {
        if (gen !== S.gen || T.dead) return;
        const ov = overlay(u, 0, info, T.z); ov.addTo(T.map);
        T.frames.push({ ms: it.ms, ov }); T.frames.sort((a, b) => (a.ms || 0) - (b.ms || 0));
        fin(); regroup();
      }, fin);
    });
    k3.forEach((k) => {
      qfetch('/api/map/img?layer=' + k.key).then((u) => {
        if (gen !== S.gen || T.dead) return;
        const ov = overlay(u, 0.95, info, (T.z || 100) + 0.5); ov.addTo(T.map); T.extras.push(ov); fin();
      }, fin);
    });
  }
  function trackShow(T, ms) {
    const fr = T.frames; let tgt = null;
    if (fr.length) {
      if (fr[0].ms == null) tgt = fr[0];
      else {
        for (let i = fr.length - 1; i >= 0; i--) if (fr[i].ms <= ms + 30e3) { tgt = fr[i]; break; }
        if (tgt && T.info.kind !== 'day' && T.info.kind !== 'model' && ms - tgt.ms > 45 * 60e3) tgt = null;
      }
    }
    const op = cfg.opacity || T.info.opacity || 0.8;
    if (T.curF === tgt && T.curOp === op) return;
    if (T.curF && T.curF !== tgt) T.curF.ov.setOpacity(0);
    if (tgt) tgt.ov.setOpacity(op);
    T.curF = tgt; T.curOp = op;
  }
  const groupApply = (ms) => G.tracks.forEach((T) => trackShow(T, ms));
  function regroup(keepT) { clearTimeout(G.rt); G.rt = setTimeout(() => { G.rt = null; buildGroupTimeline(keepT || S.curT); }, 120); }
  function buildGroupTimeline(keepT) {
    const set = new Set();
    const add = (T) => T.frames.forEach((f) => { if (f.ms != null) set.add(f.ms); });
    G.tracks.forEach((T) => { if (T.info.kind !== 'day' && T.info.kind !== 'model') add(T); });
    if (!set.size) G.tracks.forEach((T) => { if (T.info.kind === 'model') add(T); });
    const times = set.size ? [...set].sort((a, b) => a - b) : [null], now = Date.now();
    S.loaded = times.map((ms) => ({
      f: { t: ms == null ? '' : new Date(ms).toISOString().replace('.000Z', 'Z'), kind: ms != null && ms > now + 3 * 60e3 ? 'fcst' : 'past' },
      ov: { setOpacity(v) { if (v > 0) groupApply(ms == null ? now : ms); }, remove() {} }
    }));
    const past = S.loaded.filter((o) => o.f.kind === 'past'); S.nowT = past.length ? past[past.length - 1].f.t : (S.loaded[0] || { f: { t: '' } }).f.t;
    S.list = S.loaded.map((o) => o.f);
    if (!S.loaded.length) return;
    onLoaded(keepT);
  }

  /* ── Gewitter-Modus ── */
  function buildStormList() {
    $('#rd-storm').innerHTML = '<div class="ss-bar"><button type="button" data-sp2="def">Standard</button><button type="button" data-sp2="all">Alle</button><button type="button" data-sp2="none">Keine</button><button type="button" data-rings="1" class="' + (cfg.rings ? 'on' : '') + '">◎ Ringe</button></div>' +
      STORM.map((g) => '<div class="ss-h">' + esc(g[0]) + '</div><div class="ss-b">' + g[1].filter(INFO).map((k) => { const i = INFO(k);
        return '<button type="button" data-s="' + k + '" class="' + (stormOn(k) ? 'on' : '') + '"><i>' + (stormOn(k) ? '✓' : '') + '</i>' + esc(i.label) + '</button>'; }).join('') + '</div>').join('');
  }
  function stormInfo() {
    const sel = stormSel(), top = sel.slice().reverse().map(INFO).find((i) => i && i.legend);
    $('#rd-info').innerHTML = '<b>⛈ Gewitter-Modus</b><span>' + (sel.length ? sel.length + ' Ebenen übereinander: ' + esc(sel.map((k) => INFO(k).label).join(', ')) : 'Keine Ebene gewählt – wähle oben Karten aus.') + '</span><small>Quellen: DWD (CC BY 4.0), EUMETSAT</small>';
    setScale(top || null);
  }
  async function loadStorm(keepT) {
    clearAll(); msg(''); S.timerStarted = false; S.layer = '_storm'; S.kind = 'storm'; S.info = { key: '_storm', label: 'Gewitter', icon: '⛈', info: '', opacity: 0.8 };
    const gen = S.gen, sel = stormSel();
    stormInfo();
    if (!sel.length) { msg('Keine Ebene gewählt'); return; }
    sel.forEach((k) => { const T = mkTrack(map, k, 100 + STORM_ORDER.indexOf(k)); G.tracks.push(T); loadTrack(T, gen); });
    regroup(keepT);
  }
  function toggleStorm(k, force) {
    const on = force != null ? force : !stormOn(k); cfg.storm[k] = on; save();
    const b = document.querySelector('#rd-storm [data-s="' + k + '"]'); if (b) { b.classList.toggle('on', on); b.firstChild.textContent = on ? '✓' : ''; }
    if (MODE !== 'storm') return;
    msg('');
    if (on) { const T = mkTrack(map, k, 100 + STORM_ORDER.indexOf(k)); G.tracks.push(T); loadTrack(T, S.gen); }
    else { const i = G.tracks.findIndex((t) => t.key === k); if (i >= 0) { destroyTrack(G.tracks[i]); G.tracks.splice(i, 1); } }
    stormInfo(); regroup(S.curT);
  }
  $('#rd-storm').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.s) toggleStorm(b.dataset.s);
    else if (b.dataset.rings) { cfg.rings = !cfg.rings; b.classList.toggle('on', cfg.rings); setRings(MODE === 'storm' && cfg.rings); save(); }
    else if (b.dataset.sp2) {
      cfg.storm = {}; STORM_ORDER.forEach((k) => { cfg.storm[k] = b.dataset.sp2 === 'all' ? true : b.dataset.sp2 === 'none' ? false : STORM_ON.includes(k); });
      save(); buildStormList(); if (MODE === 'storm') loadStorm(S.curT);
    }
  });

  /* ── Multiview ── */
  const MV = { maps: [], act: 0, syncing: false };
  function newMap(el) {
    const T = CONF.tiles || {}, mz = Math.min(T.maxZoom || 14, 11);
    const m = L.map(el, { zoomControl: false, attributionControl: false, zoomSnap: 0.25, zoomDelta: 0.5, minZoom: 3, maxZoom: 11, zoomAnimation: false, fadeAnimation: false, inertia: true });
    const wp = m.createPane('wx'); wp.style.zIndex = 300; wp.style.pointerEvents = 'none';
    const lp = m.createPane('labels'); lp.style.zIndex = 650; lp.style.pointerEvents = 'none';
    const base = L.tileLayer(T.base || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: mz, maxNativeZoom: Math.min(mz, T.maxZoom || 16) }).addTo(m);
    const lab = T.labels ? L.tileLayer(T.labels, { maxZoom: mz, pane: 'labels' }).addTo(m) : null;
    let ok = 0, bad = 0, swapped = false;
    if (!T.base || /openstreetmap/.test(T.base)) el.classList.add('osm-dark');
    base.on('tileload', () => ok++);
    base.on('tileerror', () => { bad++; if (!swapped && ok === 0 && bad >= 3 && T.fallback) { swapped = true; base.setUrl(T.fallback); if (lab) lab.remove(); el.classList.add('osm-dark'); } });
    L.marker(home, { icon: L.divIcon({ html: '<div class="rd-home"></div>', iconSize: [18, 18], iconAnchor: [9, 9], className: '' }), interactive: false, keyboard: false }).addTo(m);
    return m;
  }
  function mvBuild() {
    MV.maps.forEach((m) => m.remove()); MV.maps = [];
    const box = $('#rmulti'), n = cfg.multi.n; box.hidden = false; box.className = 'rm n' + n; box.innerHTML = '';
    const c = map.getCenter(), z = Math.max(3, map.getZoom() - 1);
    for (let i = 0; i < n; i++) {
      const p = document.createElement('div'); p.className = 'rm-pane'; p.dataset.i = i;
      p.innerHTML = '<div class="rm-map"></div><div class="rm-tag"></div>'; box.appendChild(p);
      const m = newMap(p.querySelector('.rm-map')); m.setView(c, z, { animate: false }); MV.maps.push(m);
      m.on('move', () => { if (MV.syncing) return; MV.syncing = true; MV.maps.forEach((o) => { if (o !== m) o.setView(m.getCenter(), m.getZoom(), { animate: false }); }); MV.syncing = false; });
      m.on('click', (e) => { mvActive(i); const T = G.tracks.find((t) => t.pane === i); onMapClick(e, T && T.info); fsShow(); });
      p.addEventListener('pointerdown', () => mvActive(i));
    }
    if (MV.act >= n) MV.act = 0;
    new ResizeObserver(() => MV.maps.forEach((m) => m.invalidateSize())).observe(box);
    [50, 300].forEach((d) => setTimeout(() => MV.maps.forEach((m) => m.invalidateSize()), d));
  }
  function mvActive(i) {
    MV.act = i;
    document.querySelectorAll('.rm-pane').forEach((p, k) => p.classList.toggle('act', k === i));
    const key = cfg.multi.layers[i], info = INFO(key);
    document.querySelectorAll('#rd-tabs button').forEach((b) => b.classList.toggle('act', b.dataset.k === key));
    if (info) { setInfo(info); setScale(info); }
  }
  function mvTags() { document.querySelectorAll('.rm-pane').forEach((p, i) => { const inf = INFO(cfg.multi.layers[i]); p.querySelector('.rm-tag').innerHTML = inf ? MapIcon(inf) + esc(inf.label) : ''; }); }
  async function loadMulti(keepT) {
    clearAll(); msg(''); S.timerStarted = false; S.layer = '_multi'; S.kind = 'multi'; S.info = { key: '_multi', label: 'Multiview', icon: '▦', info: '', opacity: 0.8 };
    if (MV.maps.length !== cfg.multi.n) mvBuild();
    const gen = S.gen;
    for (let i = 0; i < cfg.multi.n; i++) { const T = mkTrack(MV.maps[i], cfg.multi.layers[i], undefined); T.pane = i; G.tracks.push(T); loadTrack(T, gen); }
    mvTags(); mvActive(Math.min(MV.act, cfg.multi.n - 1)); regroup(keepT);
  }
  function setPaneLayer(i, key) {
    cfg.multi.layers[i] = key; save();
    const k = G.tracks.findIndex((t) => t.pane === i); if (k >= 0) { destroyTrack(G.tracks[k]); G.tracks.splice(k, 1); }
    const T = mkTrack(MV.maps[i], key, undefined); T.pane = i; G.tracks.push(T); loadTrack(T, S.gen);
    mvTags(); mvActive(i); regroup(S.curT);
  }

  /* Entfernungsringe um den Wohnort (Gewitter-Modus): zeigen, wie weit ein Gewitter weg ist */
  let rings = null;
  function setRings(on) {
    if (rings) { rings.remove(); rings = null; }
    if (!on || !home || !map) return;
    const g = L.layerGroup();
    [25, 50, 100].forEach((km) => {
      L.circle(home, { radius: km * 1000, color: '#ffffff', weight: 2, opacity: 0.8, dashArray: '7 9', fill: false, interactive: false, pane: 'labels' }).addTo(g);
      L.marker([home[0] + km / 111.2, home[1]], { icon: L.divIcon({ className: '', html: '<div class="rd-ring">' + km + ' km</div>', iconSize: [74, 22], iconAnchor: [37, 11] }), interactive: false, keyboard: false, pane: 'labels' }).addTo(g);
    });
    g.addTo(map); rings = g;
  }

  /* ── Modi umschalten ── */
  function applyModeUi() {
    ['single', 'storm', 'multi'].forEach((m) => root.classList.toggle('rd-m-' + m, MODE === m));
    document.querySelectorAll('#rd-modes [data-mode]').forEach((b) => b.classList.toggle('act', b.dataset.mode === MODE));
    document.querySelectorAll('#rd-mvl [data-n]').forEach((b) => b.classList.toggle('act', +b.dataset.n === cfg.multi.n));
    $('#rd-mvl').hidden = MODE !== 'multi'; $('#rd-storm').hidden = MODE !== 'storm';
    if (MODE !== 'single') {
      $('#rd-days').hidden = true; $('#rd-q').hidden = true; $('#rd-k3d').hidden = true;
      $('#rd-player').classList.remove('static'); $('#rd-hours-grp').hidden = false;
      document.querySelectorAll('.satonly').forEach((b) => { b.hidden = false; });     // Gewitter-Modus / Multiview: auch 24 und 48 Std.
    }
    { const ab = $('#rd-archbtn'); if (ab) ab.hidden = MODE !== 'single' || !(S.info && S.info.arch); if (MODE !== 'single') { S.arch = null; S.archOpen = false; $('#rd-arch').hidden = true; } }
    if (MODE === 'multi') $('#rmulti').hidden = false;
    setRings(MODE === 'storm' && cfg.rings);
    setTimeout(() => { map.invalidateSize(); MV.maps.forEach((m) => m.invalidateSize()); }, 60);
  }
  async function setMode(m) {
    if (m === MODE) return;
    MODE = cfg.mode = m; save();
    applyModeUi(); S.timerStarted = false; S.pick = false;
    if (m === 'single') { await selectLayer(cfg.layer); }
    else if (m === 'storm') { buildStormList(); await loadStorm(''); }
    else { await loadMulti(''); }
    syncButtons();
  }
  $('#rd-modes').addEventListener('click', (e) => { const b = e.target.closest('button[data-mode]'); if (b) setMode(b.dataset.mode); });
  $('#rd-mvl').addEventListener('click', (e) => { const b = e.target.closest('button[data-n]'); if (!b || MODE !== 'multi') return; cfg.multi.n = +b.dataset.n; save(); applyModeUi(); mvBuild(); loadMulti(S.curT); });
  $('#rd-q').addEventListener('click', (e) => { const b = e.target.closest('button[data-q]'); if (!b) return; cfg.sharp = b.dataset.q === '1'; save(); syncQ(); loadFrames(S.curT); });
  new ResizeObserver(() => MV.maps.forEach((m) => m.invalidateSize())).observe($('.rd-map'));

  /* ── Hinweis, wenn der Kartendienst ausgefallen ist ── */
  async function svcCheck() {
    let d; try { d = await J('/api/map/status'); } catch (e) { return; }
    if (d.region && meta && meta.region && d.region !== meta.region) { location.reload(); return; }   // Kartenregion umgestellt
    const down = Object.entries(d.services || {}).filter(([, v]) => v.down);
    const box = $('#rd-down'); box.hidden = !down.length; if (!down.length) return;
    const hm = (s) => new Date(s * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    box.innerHTML = '<b>⚠ ' + down.map(([n]) => n === 'DWD' ? 'DWD-Kartendienst' : n).join(' und ') + ' gerade nicht erreichbar</b><span>seit ' + hm(down[0][1].since) + ' Uhr – neue Bilder fehlen, gezeigt wird der Stand aus dem Cache</span>';
  }
  svcCheck(); setInterval(svcCheck, 20e3);

  /* ── Kartenauswahl: welche Karten rechts stehen (abgewählte lädt der Server auch nicht vor) ── */
  function buildTabs() {
    const hid = new Set(cfg.hidden || []);
    $('#rd-tabs').innerHTML = meta.groups.map((g) => {
      const ls = meta.layers.filter((l) => l.group === g && !hid.has(l.key));
      return ls.length ? '<div class="rd-gh">' + esc(g) + '</div><div class="rd-gb">' + ls.map((l) =>
        '<button type="button" data-k="' + l.key + '" data-g="' + (l.gid || '') + '"><span>' + MapIcon(l) + '</span>' + esc(l.label) + '</button>').join('') + '</div>' : '';
    }).join('') + '<button type="button" class="rd-pickbtn" id="rd-pickbtn"><span>✎</span>Karten auswählen' + (hid.size ? '<small>' + hid.size + ' ausgeblendet</small>' : '') + '</button>';
    const cur = MODE === 'multi' ? cfg.multi.layers[MV.act] : S.layer;
    document.querySelectorAll('#rd-tabs button[data-k]').forEach((b) => b.classList.toggle('act', b.dataset.k === cur));
  }
  function pickerBody() {
    const hid = new Set(cfg.hidden), vis = meta.layers.length - hid.size;
    return '<p class="pk-intro">Abgewählte Karten verschwinden aus der Liste rechts und werden nicht mehr vorgeladen. Gilt für alle Bildschirme.</p>' +
      meta.groups.map((g) => {
        const ls = meta.layers.filter((l) => l.group === g); if (!ls.length) return '';
        const on = ls.filter((l) => !hid.has(l.key)).length;
        return '<section class="pk-g"><div class="pk-gh"><b>' + esc(g) + '</b><span>' + on + ' von ' + ls.length + '</span>' +
          '<button type="button" data-pg="' + esc(g) + '" data-on="1"' + (on === ls.length ? ' disabled' : '') + '>Alle</button><button type="button" data-pg="' + esc(g) + '" data-on="0"' + (on === 0 ? ' disabled' : '') + '>Keine</button></div>' +
          '<div class="pk-gb">' + ls.map((l) => '<button type="button" class="pk-i' + (hid.has(l.key) ? '' : ' on') + '" data-g="' + (l.gid || '') + '" data-pk="' + l.key + '" aria-pressed="' + !hid.has(l.key) + '"><span class="pk-ic">' + MapIcon(l) + '</span><span class="pk-l">' + esc(l.label) + '</span><span class="pk-c" aria-hidden="true"></span></button>').join('') + '</div></section>';
      }).join('') + '<div class="pk-foot"><span>' + vis + ' von ' + meta.layers.length + ' Karten sichtbar</span><button type="button" class="pk-done" data-done="1">Fertig</button></div>';
  }
  function setHidden(keys) {
    const all = meta.layers.map((l) => l.key);
    let h = [...new Set(keys)].filter((k) => all.includes(k));
    if (h.length >= all.length) return;          // mindestens eine Karte bleibt sichtbar
    cfg.hidden = h; save(); buildTabs(); patchPicker();
  }
  // Auswahl im offenen Fenster nur aktualisieren statt neu zu zeichnen – so laufen die Übergänge der Kacheln
  function patchPicker() {
    const mb = $('#rd-mb'), tmp = document.createElement('div'); tmp.innerHTML = pickerBody();
    const old = mb.querySelectorAll('.pk-i, .pk-gh span, .pk-gh button, .pk-foot span'), neu = tmp.querySelectorAll('.pk-i, .pk-gh span, .pk-gh button, .pk-foot span');
    if (old.length !== neu.length) { mb.innerHTML = tmp.innerHTML; return; }
    old.forEach((el, i) => {
      const n = neu[i];
      if (el.classList.contains('pk-i')) { el.classList.toggle('on', n.classList.contains('on')); el.setAttribute('aria-pressed', n.getAttribute('aria-pressed')); }
      else if (el.tagName === 'BUTTON') el.disabled = n.disabled;
      else el.textContent = n.textContent;
    });
  }
  function openPicker() {
    const m = $('#rd-modal'); m.hidden = false; m.classList.add('pk');
    $('#rd-mt').textContent = 'Karten auswählen';
    $('#rd-mb').innerHTML = pickerBody();
  }
  function closePicker() {
    const m = $('#rd-modal'); if (!m.classList.contains('pk')) return;
    m.classList.remove('pk');
    if (MODE === 'single' && cfg.hidden.includes(S.layer)) { const f = meta.layers.find((l) => !cfg.hidden.includes(l.key)); if (f) { S.timerStarted = false; selectLayer(f.key).then(syncButtons); } }
  }
  $('#rd-mb').addEventListener('click', (e) => {
    if (!$('#rd-modal').classList.contains('pk')) return;
    const it = e.target.closest('[data-pk]'), gb = e.target.closest('[data-pg]'), dn = e.target.closest('[data-done]');
    if (it) { const k = it.dataset.pk; setHidden(cfg.hidden.includes(k) ? cfg.hidden.filter((x) => x !== k) : cfg.hidden.concat(k)); }
    else if (gb) { const ks = meta.layers.filter((l) => l.group === gb.dataset.pg).map((l) => l.key); setHidden(gb.dataset.on === '1' ? cfg.hidden.filter((k) => !ks.includes(k)) : cfg.hidden.concat(ks)); }
    else if (dn) hideModal();
  });

  /* ── Start ── */
  (async function init() {
    let conf = {}, s = {};
    try { [conf, meta, s] = await Promise.all([J('/api/config'), J('/api/map/layers'), J('/api/settings')]); } catch (e) { msg('Karten derzeit nicht erreichbar'); return; }
    const r = (s.s && s.s.radar) || {};
    cfg = { layer: typeof r.layer === 'string' ? r.layer : DEF.layer, speed: [75, 150, 300, 600].includes(r.speed) ? r.speed : DEF.speed, hours: [1, 3, 8, 24, 48].includes(r.hours) ? r.hours : DEF.hours,
      opacity: [0.5, 0.75, 1].includes(r.opacity) ? r.opacity : 0, k3d: r.k3d && typeof r.k3d === 'object' ? r.k3d : {},
      mode: ['single', 'storm', 'multi'].includes(r.mode) ? r.mode : 'single', rings: r.rings !== false, sharp: !!r.sharp, storm: r.storm && typeof r.storm === 'object' ? r.storm : {},
      multi: { n: r.multi && r.multi.n === 2 ? 2 : 4, layers: (r.multi && Array.isArray(r.multi.layers) ? r.multi.layers : []).slice(0, 4) },
      hidden: Array.isArray(r.hidden) ? r.hidden.filter((k) => meta.layers.some((l) => l.key === k)) : [] };
    ['Niederschlagsradar', 'SatGeo', 'Blitzdichte', 'Temperatur'].forEach((d, i) => { if (!meta.layers.some((l) => l.key === cfg.multi.layers[i])) cfg.multi.layers[i] = d; });
    const q = new URLSearchParams(location.search).get('layer'); if (q) cfg.layer = q;
    if (!meta.layers.some((l) => l.key === cfg.layer)) cfg.layer = (meta.layers.find((l) => l.key === DEF.layer) || meta.layers[0]).key;   // Karte gibt es in dieser Region nicht
    buildMap(conf);
    if (cfg.hidden.includes(cfg.layer) && !q) cfg.layer = (meta.layers.find((l) => !cfg.hidden.includes(l.key)) || meta.layers[0]).key;
    buildTabs();
    setPlaying(true);
    if (EMB) {
      const ql = new URLSearchParams(location.search).get('layers'), sw = (s.s && s.s.stormwin && s.s.stormwin.layers);
      const want = ql != null ? ql.split(',').filter(Boolean) : Array.isArray(sw) ? sw : STORM_ON;
      cfg.storm = {}; STORM_ORDER.forEach((k) => { cfg.storm[k] = want.includes(k); });
      const qr = new URLSearchParams(location.search).get('rings'); cfg.rings = qr != null ? qr !== '0' : !(s.s && s.s.stormwin && s.s.stormwin.rings === false);
      cfg.mode = 'storm'; root.classList.add('rd-embed', 'rd-full', 'rd-show'); map.setView(home, 8); }
    MODE = cfg.mode; applyModeUi(); buildStormList();
    if (MODE === 'storm') await loadStorm('');
    else if (MODE === 'multi') await loadMulti('');
    else await selectLayer(cfg.layer);
    syncButtons();
    setInterval(() => { if (S.layer && !document.hidden && S.kind !== 'past') { const t = S.curT, w = S.playing; S.timerStarted = false; loadFrames(w ? '' : t); } }, 5 * 60e3);
    setInterval(refreshInc, 60e3);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshInc(); });
  })();
})();
