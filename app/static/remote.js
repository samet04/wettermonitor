/* Wettermonitor – Handy-Fernbedienung: ändert die gemeinsamen Einstellungen auf dem Server, alle Displays übernehmen sie in wenigen Sekunden. */
(function () {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PANELS = ['radar', 'days', 'hours', 'week', 'sky', 'tips', 'home', 'nws'];
  let S = {}, primary = null;
  const get = (p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), S);
  const post = async (body) => { const r = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  let tmr;
  const say = (t, err) => { const b = $('#status'); b.textContent = t; b.className = 'status' + (err ? ' err' : ''); b.hidden = false; clearTimeout(tmr); tmr = setTimeout(() => (b.hidden = true), 2500); };
  const apply = (j) => {
    S = j.s || {}; primary = j.primary || primary;
    if (S.lang && S.lang !== (window.WM_LANG || 'de') && !/[?&]lang=/.test(location.search)) { location.reload(); return; }
    if (S.units && S.units !== (window.WM_UNITS || 'metric') && !/[?&]units=/.test(location.search)) { location.reload(); return; }
    paint();
  };
  const patch = async (k, v) => { try { apply(await post({ s: { [k]: v } })); say('Gespeichert'); } catch (e) { say('Server nicht erreichbar', true); } };
  const setp = (path, v) => { const [k, ...r] = path.split('.'); if (!r.length) return patch(k, v); const o = JSON.parse(JSON.stringify(S[k] || {})); o[r[0]] = v; return patch(k, o); };
  const cmd = async (type, arg) => { try { await post({ cmd: { type, arg } }); say('Gesendet'); } catch (e) { say('Server nicht erreichbar', true); } };
  const locs = () => [primary, ...(S.locations || [])].filter(Boolean);

  function paint() {
    $$('.seg').forEach((sg) => { const cur = get(sg.dataset.key) ?? (sg.dataset.key === 'view' ? 'standard' : sg.dataset.key === 'wind' ? 'kmh' : 'dim'); sg.querySelectorAll('button').forEach((b) => b.classList.toggle('act', b.dataset.v === cur)); });
    const DEF = { 'room.popup': true, 'rainAlert.on': true, 'plants.on': true, season: true, gestures: true, 'room.winWarn': true };
    $$('[data-sw]').forEach((b) => { const v = get(b.dataset.sw); b.setAttribute('aria-checked', String(v === undefined ? !!DEF[b.dataset.sw] : !!v)); });
    const pl = (S.panels && S.panels.length ? S.panels : ['radar']);
    $$('[data-panel]').forEach((b) => b.setAttribute('aria-checked', String(pl.includes(b.dataset.panel))));
    const box = $('#locs');
    box.innerHTML = locs().map((l, i) => `<button data-loc="${i}">${esc(l.name)}<small>${i === 0 ? 'Hauptort' : 'anzeigen'}</small></button>`).join('');
  }

  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cmd]'); if (c) { return cmd(c.dataset.cmd, c.dataset.arg && /^\d+$/.test(c.dataset.arg) ? +c.dataset.arg : c.dataset.arg); }
    const sg = e.target.closest('.seg button'); if (sg) return setp(sg.parentNode.dataset.key, sg.dataset.v);
    const sw = e.target.closest('[data-sw]'); if (sw) return setp(sw.dataset.sw, sw.getAttribute('aria-checked') !== 'true');
    const pn = e.target.closest('[data-panel]');
    if (pn) { const p = pn.dataset.panel, cur = (S.panels && S.panels.length ? S.panels : ['radar']).filter((x) => x !== p); if (pn.getAttribute('aria-checked') !== 'true') cur.push(p); const list = PANELS.filter((x) => cur.includes(x)); if (list.length) patch('panels', list); return; }
    const lc = e.target.closest('[data-loc]'); if (lc) return cmd('loc', +lc.dataset.loc);
  });

  /* Ort hinzufügen */
  let timer, found = [];
  $('#q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(async () => {
    const q = $('#q').value.trim(), box = $('#res'); if (q.length < 2) { box.innerHTML = ''; return; }
    try { const j = await (await fetch('/api/geocode?q=' + encodeURIComponent(q))).json(); found = j.results || [];
      box.innerHTML = found.map((r, i) => `<button data-add="${i}">${esc(r.name)}<small>${esc(r.region)}</small></button>`).join('') || '<small>Keine Treffer</small>'; } catch (e) { box.innerHTML = '<small>Suche nicht erreichbar</small>'; }
  }, 300); });
  $('#res').addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]'); if (!b) return; const r = found[+b.dataset.add];
    const all = locs(); if (all.some((x) => Math.abs(x.lat - r.lat) < 0.01 && Math.abs(x.lon - r.lon) < 0.01)) return say('Schon in der Liste', true);
    if ((S.locations || []).length >= 6) return say('Maximal 6 zusätzliche Orte', true);
    patch('locations', [...(S.locations || []), { name: r.name, lat: r.lat, lon: r.lon }]); $('#q').value = ''; $('#res').innerHTML = '';
  });

  async function pull() { try { const r = await fetch('/api/settings'); apply(await r.json()); } catch (e) { /* ignorieren */ } }
  pull(); setInterval(pull, 6000);
})();
