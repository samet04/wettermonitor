/* Wettermonitor – Zusatzseiten: Zuhause, Smart Home, Information, Technik */
(function () {
  const page = document.body.dataset.page, grid = document.getElementById('grid');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const J = async (u, body) => {
    const r = await fetch(u, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status); return r.json();
  };
  const card = (cls, title, inner, extra) => '<section class="hc glass ' + (cls || '') + '"><h3>' + title + '<span class="sp"></span>' + (extra || '') + '</h3><div class="body">' + inner + '</div></section>';
  const hm = (d) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const timers = [];   // Zuhause: lokale Küchentimer

  // Uhr + Datum
  function tick() {
    const d = new Date();
    document.getElementById('clock').textContent = hm(d);
    document.getElementById('date').textContent = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  tick(); setInterval(tick, 5000);

  const slots = {};   // Karten werden einzeln aktualisiert, damit Eingabefelder nicht zurückspringen
  function put(id, html) {
    let el = slots[id];
    if (!el) { el = slots[id] = document.createElement('div'); el.style.display = 'contents'; grid.appendChild(el); }
    if (el._h !== html) { el._h = html; el.innerHTML = html; }
    return el;
  }
  function focused(el) { return el && el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT'; }
  function loop(fn, sec) { const run = async () => { try { await fn(); } catch (e) { /* offline – letzte Anzeige bleibt */ } }; run(); setInterval(() => { if (!document.hidden) run(); }, sec * 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); }); }
  const setup = (what, env) => '<div class="empty">' + what + '<br><br><small>' + env + '</small></div>';

  /* ═══════════ ZUHAUSE ═══════════ */
  function zuhause() {
    grid.style.gridTemplateColumns = '1.15fr 1fr 1fr'; grid.style.gridTemplateRows = '1fr';
    const col1 = document.createElement('div'); col1.style.cssText = 'display:grid;min-height:0';
    const col2 = document.createElement('div'); col2.style.cssText = 'display:grid;grid-template-rows:1fr 1fr;gap:26px;min-height:0';
    const col3 = document.createElement('div'); col3.style.cssText = 'display:grid;grid-template-rows:1.3fr 1fr;gap:26px;min-height:0';
    grid.append(col1, col2, col3);
    const dayKey = (iso) => iso.slice(0, 10);
    loop(async () => {
      const j = await J('/api/calendar');
      const today = new Date().toISOString().slice(0, 10), now = Date.now();
      const by = {};
      (j.events || []).forEach((e) => { (by[dayKey(e.start)] = by[dayKey(e.start)] || []).push(e); });
      const days = Object.keys(by).sort().slice(0, 6);
      const lab = (k) => { const d = new Date(k + 'T12:00:00'), t = new Date(); t.setHours(12, 0, 0, 0); const diff = Math.round((d - t) / 864e5);
        return (diff === 0 ? 'Heute' : diff === 1 ? 'Morgen' : d.toLocaleDateString('de-DE', { weekday: 'long' })) + ' · ' + d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }); };
      let html;
      if (!j.configured) html = setup('Noch kein Kalender verbunden.<br>Trage unter <b>Einstellungen → Seiten & Funktionen</b> einen iCal-Link ein (Google Kalender, iCloud, Nextcloud, Outlook).', 'oder Umgebungsvariable CAL_URLS="Familie|https://…/basic.ics"');
      else if (!days.length) html = '<div class="empty">Keine Termine in den nächsten 7 Tagen.</div>';
      else html = days.map((k) => '<div class="ag-day ' + (k === today ? 'today' : '') + '">' + lab(k) + '</div>' + by[k].map((e) => {
        const s = new Date(e.start), past = !e.allday && new Date(e.end) < now;
        return '<div class="ag-ev' + (past ? ' past' : '') + '"><time>' + (e.allday ? 'ganztägig' : hm(s)) + '</time><span>' + esc(e.title) + '</span>' + (e.label ? '<span class="lb">' + esc(e.label) + '</span>' : '') + '</div>'; }).join('')).join('');
      put2(col1, 'cal', card('', 'Kalender', html));
    }, 120);
    // Spalte 2: Einkauf + To-do übereinander
    const put2 = (parent, id, html) => { let el = slots[id]; if (!el) { el = slots[id] = document.createElement('div'); el.style.cssText = 'display:contents'; parent.appendChild(el); } if (el._h !== html) { el._h = html; el.innerHTML = html; } };
    const putList = (id, parent, name, title, data) => {
      if (focused(slots[id])) return;
      const items = data[name] || [];
      put2(parent, id, card('', title, (items.length ? items.map((i) => '<div class="li' + (i.done ? ' done' : '') + '" data-l="' + name + '" data-id="' + i.id + '"><span class="bx">' + (i.done ? '✓' : '') + '</span><span>' + esc(i.t) + '</span><span class="x" data-del="1">×</span></div>').join('') : '<div class="empty">Liste ist leer.</div>') +
        '<div class="addrow"><input data-add="' + name + '" placeholder="Hinzufügen …" maxlength="80" enterkeyhint="done"><button data-addbtn="' + name + '">+</button></div>',
        items.some((i) => i.done) ? '<button class="hbtn sm" data-clear="' + name + '">Erledigte löschen</button>' : ''));
    };
    const putNotes = (j) => { if (focused(slots.notes)) return; put2(col3, 'notes', card('', 'Pinnwand', ((j.notes || []).slice().reverse().map((n) => '<div class="hnote"><span>' + esc(n.t) + '</span><span class="x" data-nd="' + n.id + '">×</span></div>').join('') || '<div class="empty">Keine Nachrichten.<br>Schreibe etwas für die Familie – es erscheint auch als Meldung oben auf allen Displays.</div>') +
      '<div class="addrow"><input data-note="1" placeholder="Nachricht an alle …" maxlength="200"><button data-notebtn="1">Senden</button></div>')); };
    loop(async () => { const d = await J('/api/lists'); putList('einkauf', col2, 'einkauf', 'Einkaufsliste', d); putList('todo', col2, 'todo', 'To-do', d); }, 8);
    loop(async () => putNotes(await J('/api/notes')), 10);
    // Timer + Countdowns (unten rechts)
    const cds = ((window.__home || {}).countdowns || []);
    function timerCard() {
      const t = timers.map((x, i) => { const left = Math.max(0, Math.round((x.end - Date.now()) / 1000)); return '<div class="htm' + (left === 0 ? ' fin' : '') + '"><span>' + String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0') + '</span><span class="x" data-td="' + i + '" style="opacity:.6;cursor:pointer">×</span></div>'; }).join('');
      const cdh = cds.map((c) => { const days = Math.ceil((new Date(c.date + 'T00:00:00') - new Date().setHours(0, 0, 0, 0)) / 864e5); return days < 0 ? '' : '<div class="hcd"><span>' + esc(c.label) + '</span><b>' + (days === 0 ? 'heute' : days + ' Tage') + '</b></div>'; }).join('');
      put2(col3, 'timer', card('', 'Küchentimer', '<div class="timers">' + (t || '') + '</div><div class="addrow" style="margin-top:6px;padding:0">' + [5, 10, 15, 30].map((m) => '<button data-tm="' + m + '">' + m + ' min</button>').join('') + '</div>' + (cdh ? '<div style="margin-top:12px">' + cdh + '</div>' : '')));
    }
    J('/api/settings').then((j) => { window.__home = (j.s && j.s.home) || {}; cds.push(...((window.__home.countdowns || []).filter((c) => c && c.date))); timerCard(); });
    setInterval(() => {
      timerCard();
      timers.forEach((x) => { if (!x.fin && Date.now() >= x.end) { x.fin = true; if (window.Notice) Notice.show('Timer abgelaufen', 'Dein Küchentimer ist fertig.', 'done', '#8be28b', 15); if (window.Voice) Voice.say('Der Timer ist abgelaufen', 'tm' + x.end, 0); } });
    }, 1000);
    const reload = async (name, r) => { const d = r || await J('/api/lists'); putList('einkauf', col2, 'einkauf', 'Einkaufsliste', d); putList('todo', col2, 'todo', 'To-do', d); };
    const addFrom = async (name) => { const inp = grid.querySelector('input[data-add="' + name + '"]'); const v = inp.value.trim(); if (!v) return; inp.value = ''; await reload(name, await J('/api/lists', { list: name, action: 'add', text: v })); };
    grid.addEventListener('click', async (e) => {
      const t = e.target;
      try {
        if (t.dataset.addbtn) return addFrom(t.dataset.addbtn);
        if (t.dataset.clear) return reload(0, await J('/api/lists', { list: t.dataset.clear, action: 'clear' }));
        const li = t.closest('.li');
        if (li) return reload(0, await J('/api/lists', { list: li.dataset.l, action: t.dataset.del ? 'del' : 'toggle', id: +li.dataset.id }));
        if (t.dataset.notebtn) { const inp = grid.querySelector('input[data-note]'); const v = inp.value.trim(); if (v) { inp.value = ''; putNotes(await J('/api/notes', { action: 'add', text: v })); } return; }
        if (t.dataset.nd) return putNotes(await J('/api/notes', { action: 'del', id: +t.dataset.nd }));
        if (t.dataset.tm) { timers.push({ end: Date.now() + t.dataset.tm * 60000 }); return timerCard(); }
        if (t.dataset.td) { timers.splice(+t.dataset.td, 1); return timerCard(); }
      } catch (err) { /* Server nicht erreichbar */ }
    });
    grid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (e.target.dataset.add) addFrom(e.target.dataset.add);
      else if (e.target.dataset.note) grid.querySelector('[data-notebtn]').click();
    });
  }

  /* ═══════════ SMART HOME ═══════════ */
  function smart() {
    grid.style.gridTemplateColumns = '1.5fr 1fr'; grid.style.gridTemplateRows = '1fr';
    const L = document.createElement('div'), R = document.createElement('div');
    L.style.cssText = 'display:grid;grid-template-rows:auto 1fr;gap:26px;min-height:0'; R.style.cssText = 'display:grid;grid-template-rows:auto auto 1fr;gap:26px;min-height:0';
    grid.append(L, R);
    const sl = {}; const putIn = (par, id, html) => { let el = sl[id]; if (!el) { el = sl[id] = document.createElement('div'); el.style.display = 'contents'; par.appendChild(el); } if (el._h !== html) { el._h = html; el.innerHTML = html; } };
    const ICON = { light: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>', switch: '<path d="M12 3v9"/><path d="M6.3 7a8 8 0 1 0 11.4 0"/>', scene: '<path d="M12 3l2.5 6 6.5.5-5 4.2 1.6 6.3L12 16.5 6.4 20l1.6-6.3-5-4.2 6.5-.5z"/>',
      script: '<path d="M8 5v14l11-7z"/>', cover: '<path d="M4 4h16M4 8h16M4 12h16M4 16h10"/>', climate: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>', fan: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7 0 3-1 5-4 7zM14 12c4 0 7 1 7 4-3 0-5-1-7-4zM12 14c0 4-1 7-4 7 0-3 1-5 4-7zM10 12c-4 0-7-1-7-4 3 0 5 1 7 4z"/>' };
    const svg = (d) => '<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
    const act = (id, action, value) => J('/api/smart/act', { id, action, value }).then(poll).catch(() => {});
    async function poll() {
      const j = await J('/api/smart');
      if (!j.configured) { putIn(L, 'x', card('', 'Smart Home', setup('Home Assistant ist nicht verbunden.', 'HA_URL und HA_TOKEN in der docker-compose.yml eintragen'))); return; }
      const cs = j.controls || [];
      putIn(L, 'people', (j.people || []).length ? card('', 'Wer ist zuhause?', '<div class="ppl">' + j.people.map((p) => '<div class="pp ' + (p.state === 'home' ? 'here' : '') + '"><i>' + esc((p.label || '?')[0]) + '</i><div>' + esc(p.label) + '<small>' + (p.state === 'home' ? 'zuhause' : p.state === 'not_home' ? 'unterwegs' : esc(p.state)) + '</small></div></div>').join('') + '</div>') : '');
      const tiles = cs.map((c) => {
        const on = ['on', 'open', 'heat', 'cool', 'auto', 'heat_cool'].includes(c.state) && c.domain !== 'scene' && c.domain !== 'script';
        let st = on ? 'an' : c.state === 'unavailable' ? 'nicht erreichbar' : 'aus', ctl = '';
        if (c.domain === 'scene' || c.domain === 'script') st = 'starten';
        if (c.domain === 'cover') { st = c.state === 'open' ? 'offen' : c.state === 'closed' ? 'geschlossen' : c.state; ctl = '<div class="ctl"><button data-a="open">▲</button><button data-a="stop">■</button><button data-a="close">▼</button></div>'; }
        if (c.domain === 'climate') { st = (c.current != null ? c.current + ' °C' : '') + (c.target != null ? ' → ' + c.target + ' °C' : ''); ctl = '<div class="ctl"><button data-a="set" data-v="' + ((c.target || 20) - 0.5) + '">−</button><button data-a="set" data-v="' + ((c.target || 20) + 0.5) + '">+</button></div>'; }
        return '<div class="tile ' + (on ? 'on' : '') + (c.state === 'unavailable' ? ' na' : '') + '" data-id="' + esc(c.id) + '" data-d="' + c.domain + '" tabindex="0">' + svg(ICON[c.domain] || ICON.switch) + '<div><div class="tl">' + esc(c.label) + '</div><div class="ts">' + esc(st) + '</div></div>' + ctl + '</div>';
      }).join('');
      putIn(L, 'tiles', card('', 'Schalter & Szenen', cs.length ? '<div class="tiles">' + tiles + '</div>' : setup('Noch nichts ausgewählt.<br>Wähle unter <b>Einstellungen → Seiten & Funktionen → Smart Home</b> Lichter, Schalter, Szenen, Rollläden und Thermostate aus.', '')));
      const ap = j.appliances || [];
      putIn(R, 'cam', j.camera ? card('', j.doorbell ? 'Haustür' : 'Kamera', '<img class="cam" id="camimg" alt="" src="/api/camera?t=' + Math.floor(Date.now() / 5000) + '">', '<span class="mini">live · alle 5 s</span>') : '');
      putIn(R, 'media', j.media ? card('', 'Musik', '<div class="mus">' + (j.media.cover ? '<img class="cv" alt="" src="' + j.media.cover + '">' : '<div class="cv"></div>') + '<div><div class="tt">' + esc(j.media.title || (j.media.state === 'playing' ? 'Wiedergabe' : 'Nichts läuft')) + '</div><div class="ar">' + esc(j.media.artist || '') + '</div><div class="bt" data-mid="' + esc(j.media.id) + '"><button data-m="prev">⏮</button><button data-m="playpause">' + (j.media.state === 'playing' ? '⏸' : '▶') + '</button><button data-m="next">⏭</button></div></div></div>') : '');
      putIn(R, 'app', ap.length ? card('', 'Geräte', ap.map((a) => '<div class="run ' + (a.value > (a.watt || 10) ? 'on' : '') + '"><i></i><span>' + esc(a.name) + '</span><span style="margin-left:auto;opacity:.6;font-size:22px">' + (a.value != null ? (a.value > (a.watt || 10) ? 'läuft · ' + Math.round(a.value) + ' W' : 'bereit') : '–') + '</span></div>').join('')) : '');
    }
    loop(poll, 4);
    setInterval(() => { const i = document.getElementById('camimg'); if (i && !document.hidden) i.src = '/api/camera?t=' + Date.now(); }, 5000);
    grid.addEventListener('click', (e) => {
      const m = e.target.closest('[data-m]');
      if (m) return act(m.parentElement.dataset.mid, m.dataset.m);
      const tile = e.target.closest('.tile'); if (!tile) return;
      const b = e.target.closest('button[data-a]');
      if (b) return act(tile.dataset.id, b.dataset.a, b.dataset.v != null ? +b.dataset.v : undefined);
      if (['cover', 'climate'].includes(tile.dataset.d)) return;
      act(tile.dataset.id, 'toggle');
    });
  }

  /* ═══════════ INFORMATION ═══════════ */
  function info() {
    grid.style.gridTemplateColumns = '1.2fr 1fr 1fr'; grid.style.gridTemplateRows = '1fr';
    const sl = {}; const col = (st) => { const d = document.createElement('div'); d.style.cssText = 'display:grid;gap:26px;min-height:0;' + st; grid.appendChild(d); return d; };
    const A = col(''), B = col('grid-template-rows:1fr'), C = col('grid-template-rows:1fr');
    const putIn = (par, id, html) => { let el = sl[id]; if (!el) { el = sl[id] = document.createElement('div'); el.style.display = 'contents'; par.appendChild(el); } if (el._h !== html) { el._h = html; el.innerHTML = html; } };
    loop(async () => {
      const j = await J('/api/news');
      putIn(A, 'news', card('', 'Nachrichten', (j.items || []).slice(0, 9).map((n) => '<div class="nw"><time>' + (n.time ? hm(new Date(n.time)) : '') + '</time><div>' + esc(n.title) + '<small>' + esc(n.src) + '</small></div></div>').join('') || '<div class="empty">Keine Nachrichten abrufbar.' + ((j.errors || []).length ? '<br><small>' + esc(j.errors[0]) + '</small>' : '') + '</div>'));
    }, 120);
    loop(async () => {
      const j = await J('/api/football'), ms = j.matches || [], now = Date.now();
      const next = ms.filter((m) => !m.done).slice(0, 4), done = ms.filter((m) => m.done).slice(-4);
      const row = (m) => { const my = j.team && (m.t1 === j.team || m.t2 === j.team); const d = m.time ? new Date(m.time) : null;
        return '<div class="fb ' + (my ? 'my' : '') + '"><span>' + esc(m.t1) + '</span><span class="sc">' + (m.done || m.g1 != null ? m.g1 + ' : ' + m.g2 : 'vs') + '</span><span class="t2">' + esc(m.t2) + '</span>' + (d && !m.done ? '<small>' + d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' · ' + hm(d) + '</small>' : '') + '</div>'; };
      putIn(B, 'fb', card('', 'Fußball', (ms.length ? (done.length ? '<div class="ag-day">Ergebnisse</div>' + done.map(row).join('') : '') + (next.length ? '<div class="ag-day">Als Nächstes</div>' + next.map(row).join('') : '') : '<div class="empty">Keine Spieldaten.</div>'), j.matchday ? '<span class="mini">' + j.matchday + '. Spieltag</span>' : ''));
    }, 300);
    loop(async () => {
      const j = await J('/api/power'), p = j.points || [];
      if (!p.length) return;
      const max = Math.max(...p.map((x) => x.ct)), min = Math.min(...p.map((x) => x.ct)), b = j.best;
      const bars = p.map((x, i) => '<i class="' + (b && x.start >= b.from && x.start <= b.to ? 'lo' : x.ct >= max - (max - min) * 0.2 ? 'hi' : '') + (i === 0 ? ' now' : '') + '" style="height:' + (8 + 92 * (x.ct - min) / ((max - min) || 1)) + '%" title="' + x.start.slice(11) + ' Uhr: ' + x.ct + ' ct"></i>').join('');
      const hr = (s) => s.slice(11, 16);
      putIn(C, 'pw', card('', 'Strompreis', '<div class="pbig">' + (j.now != null ? String(j.now).replace('.', (window.WM_DEC || ',')) : '–') + '<span>ct/kWh jetzt</span></div><div class="pbars">' + bars + '</div><div class="ptx">' + (b ? 'Günstigste 3 Stunden: <b>' + hr(b.from) + '–' + String((+hr(b.to).slice(0, 2) + 1) % 24).padStart(2, '0') + ':00 Uhr</b> (Ø ' + String(b.avg).replace('.', (window.WM_DEC || ',')) + ' ct) – gut für Waschmaschine & Co.' : '') + '<br><small style="opacity:.6">' + esc(j.note || '') + '</small></div>'));
    }, 600);
  }

  /* ═══════════ TECHNIK ═══════════ */
  function technik() {
    grid.style.gridTemplateColumns = '1.1fr 1fr 0.8fr'; grid.style.gridTemplateRows = '1fr';
    const sl = {}; const col = (st) => { const d = document.createElement('div'); d.style.cssText = 'display:grid;gap:26px;min-height:0;' + st; grid.appendChild(d); return d; };
    const A = col('grid-template-rows:auto 1fr'), B = col('grid-template-rows:1fr'), C = col('grid-template-rows:1fr');
    const putIn = (par, id, html) => { let el = sl[id]; if (!el) { el = sl[id] = document.createElement('div'); el.style.display = 'contents'; par.appendChild(el); } if (el._h !== html) { el._h = html; el.innerHTML = html; } };
    const gb = (b) => (b / 1073741824).toFixed(b > 1e12 ? 0 : 1).replace('.', (window.WM_DEC || ',')) + ' GB';
    const dur = (s) => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? d + ' T ' + h + ' Std' : h ? h + ' Std ' + m + ' Min' : m + ' Min'; };
    const gauge = (pct, label, text, warnAt) => { const r = 54, c = 2 * Math.PI * r * 0.75, v = Math.max(0, Math.min(1, pct)) * c, col = pct > (warnAt || 0.9) ? '#ff6b5e' : pct > (warnAt || 0.9) - 0.2 ? '#ffd23f' : '#5ee2c4';
      return '<div class="gg"><svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="' + r + '" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="13" stroke-linecap="round" stroke-dasharray="' + c + ' 999" transform="rotate(135 70 70)"/><circle cx="70" cy="70" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="13" stroke-linecap="round" stroke-dasharray="' + v + ' 999" transform="rotate(135 70 70)"/></svg><div class="gv">' + text + '</div><div class="gl">' + label + '</div></div>'; };
    loop(async () => {
      const j = await J('/api/system'), mem = j.mem, cpu = j.load ? j.load[0] / (j.cpus || 1) : 0;
      putIn(A, 'sys', card('', 'Server', '<div class="gauges">' + gauge(cpu, 'Auslastung', Math.round(cpu * 100) + '%', 0.85) + (mem ? gauge(1 - mem.avail / mem.total, 'Speicher', Math.round((1 - mem.avail / mem.total) * 100) + '%', 0.9) : '') +
        (j.temp != null ? gauge((j.temp - 30) / 60, 'Temperatur', Math.round(j.temp) + '°', 0.8) : '') + '</div>' +
        (j.disks || []).map((d) => { const p = d.used / d.total; return '<div class="hkv" style="margin-top:8px"><span>' + esc(d.label) + '</span><span>' + gb(d.used) + ' / ' + gb(d.total) + '</span></div><div class="hbar ' + (p > 0.9 ? 'd' : p > 0.75 ? 'w' : '') + '"><i style="width:' + (p * 100) + '%"></i></div>'; }).join('') +
        '<div class="hkv"><span>Läuft seit</span><span>' + dur(j.host_uptime || j.uptime) + '</span></div>'));
    }, 5);
    loop(async () => {
      const j = await J('/api/docker');
      putIn(A, 'dock', card('', 'Docker', j.available ? (j.containers || []).slice(0, 7).map((c) => '<div class="hs ' + (c.state === 'running' ? 'ok' : '') + '"><i></i><span class="nm">' + esc(c.name) + '<small>' + esc(c.image.split('/').pop()) + '</small></span><small>' + esc(c.status) + '</small></div>').join('') : setup('Docker-Status nicht verfügbar.', 'In der docker-compose.yml einbinden: /var/run/docker.sock:/var/run/docker.sock:ro')));
    }, 8);
    loop(async () => {
      const j = await J('/api/net');
      putIn(B, 'net', card('', 'Netzwerk', (j.hosts || []).map((h) => '<div class="hs ' + (h.ok ? 'ok' : '') + '"><i></i><span class="nm">' + esc(h.label) + '<small>' + esc(h.host) + '</small></span><small>' + (h.ok ? h.ms + ' ms' : 'nicht erreichbar') + '</small></div>').join('')));
    }, 6);
    loop(async () => {
      const j = await J('/api/wifi');
      if (!j.configured) { putIn(C, 'wifi', card('', 'Gäste-WLAN', setup('Hier erscheint ein QR-Code, mit dem Gäste direkt ins WLAN kommen.', 'WIFI_SSID und WIFI_PASS in der docker-compose.yml'))); return; }
      let svg = ''; try { const q = qrcode(0, 'M'); q.addData(j.payload); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch (e) { svg = '<div class="empty">QR-Code zu lang</div>'; }
      putIn(C, 'wifi', card('', 'Gäste-WLAN', '<div class="qr">' + svg + '</div><div class="qrt">' + esc(j.ssid) + '<small>Handy-Kamera draufhalten</small></div>'));
    }, 120);
  }

  ({ zuhause, smart, info, technik })[page]();
})();
