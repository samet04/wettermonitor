/* Wettermonitor – Raumluft: CO₂-Monitor und Fenstersensor aus Home Assistant (bis zu zwei Räume).
   Ab „warn“ (Standard 1000 ppm) erscheint eine gelbe Meldung, ab „alarm“ (1500 ppm) eine rote. Läuft auf der Hauptseite und auf /aussen.
   Steht das Fenster offen, bleibt die CO₂-Meldung aus – und bleibt es bei Kälte zu lange offen, kommt ein eigener Hinweis. */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v).toLocaleString('de-DE');
  const n1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace('.', (window.WM_DEC || ',')).replace('-', '−');
  const COL = ['#5ee2c4', '#ffd23f', '#ff453a'], WINCOL = '#7cc4ff';
  let data = null, shown = null, snooze = { 0: [0, 0, 0, 0], 1: [0, 0, 0, 0] }, el = null;

  const level = (v) => (data && v >= data.alarm ? 2 : data && v >= data.warn ? 1 : 0);
  const winOpen = (r) => !!(r && r.win && r.win.open === true);
  const winMin = (r) => (winOpen(r) && r.win.since ? Math.max(0, Math.round((Date.now() - Date.parse(r.win.since)) / 60000)) : 0);
  function rooms() {
    if (!data) return [];
    const l = [{ k: 0, name: data.name || 'Zimmer', co2: data.co2, hum: data.hum, temp: data.temp, hist: data.history, win: data.win }];
    if (data.room2) l.push({ k: 1, name: data.room2.name || 'Raum 2', co2: data.room2.co2, hum: data.room2.hum, temp: data.room2.temp, hist: data.room2.history, win: data.room2.win, error: data.room2.error });
    return l;
  }

  function advice(r) {
    const o = data.out, t = r.temp && r.temp.value, lines = [];
    if (o && o.temp !== null && o.temp !== undefined) {
      let a;
      if (o.temp <= 5) a = `Draußen ${U.t1(o.temp)} ${U.tu} – 3 bis 5 Minuten Stoßlüften mit weit offenem Fenster genügt.`;
      else if (o.temp < 25) a = `Draußen ${U.t1(o.temp)} ${U.tu} – Fenster 5 bis 10 Minuten weit öffnen, am besten gegenüberliegende Fenster (Durchzug).`;
      else if (t !== null && t !== undefined && o.temp > t) a = `Draußen ist es mit ${U.t1(o.temp)} ${U.tu} wärmer als drinnen – kurz lüften, ausgiebig besser morgens oder abends.`;
      else a = `Draußen ${U.t1(o.temp)} ${U.tu} – jetzt gut lüften.`;
      if (o.rain) a += ' Es regnet: Fenster kurz öffnen, nicht dauerhaft kippen.';
      lines.push(a);
    } else lines.push('Fenster für einige Minuten weit öffnen.');
    const h = r.hum && r.hum.value;
    if (h !== null && h !== undefined && h >= 65) lines.push(`Luftfeuchtigkeit ${n0(h)} % – hoch, Schimmelgefahr. Lüften hilft auch dagegen.`);
    return lines;
  }

  function ensure() {
    if (el) return el;
    el = document.createElement('div'); el.id = 'co2-pop'; el.setAttribute('role', 'alertdialog');
    (document.getElementById('stage') || document.body).appendChild(el);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-ok]')) dismiss(); });
    return el;
  }
  function dismiss() {
    if (!el || !shown) return;
    const s = snooze[shown.k];
    if (shown.kind === 'win') s[3] = Date.now() + 30 * 60e3;
    else { s[shown.lv] = Date.now() + (shown.lv === 2 ? 5 : 15) * 60e3; if (shown.lv === 2) s[1] = Math.max(s[1], Date.now() + 5 * 60e3); }
    hide();
  }
  function hide() { shown = null; if (el) { el.classList.remove('on'); el.dataset.lv = ''; } }
  const roomTag = (r) => (data.room2 ? ` · ${esc(r.name)}` : '');
  const ICON = '<svg viewBox="0 0 64 64" width="84" height="84" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="10" y="6" width="44" height="52" rx="4"/><path d="M32 6v52M10 32h44"/><path d="M40 20l6 4M40 44l6-4" stroke-width="3"/></svg>';
  function show(r, lv) {
    const p = ensure(), v = r.co2.value, lines = advice(r), d = data;
    p.dataset.lv = lv; p.style.setProperty('--c', COL[lv]);
    p.innerHTML = `<div class="co2-ic">${ICON}</div>
      <div class="co2-tx"><div class="co2-t">${lv === 2 ? 'Dringend lüften!' : 'Bitte lüften'}${roomTag(r)}</div>
        <div class="co2-v"><b>${n0(v)}</b> ppm CO₂ <span>${lv === 2 ? 'Grenzwert ' + n0(d.alarm) + ' überschritten' : 'ab ' + n0(d.warn) + ' wird die Luft schlecht'}</span></div>
        ${lines.map((l) => `<div class="co2-l">${esc(l)}</div>`).join('')}</div>
      <button type="button" class="co2-ok" data-ok>Verstanden</button>`;
    requestAnimationFrame(() => p.classList.add('on'));
    shown = { k: r.k, lv, kind: 'co2' };
    if (d.voice && window.Voice) Voice.say(lv === 2 ? `Achtung. Die Luft ${d.room2 ? 'im ' + r.name : ''} ist schlecht, ${n0(v)} ppm. Bitte dringend lüften.` : `Bitte lüften. Der CO2-Wert liegt bei ${n0(v)} ppm.`, 'co2-' + r.k + '-' + lv, 15 * 60e3);
  }
  /* Fenster zu lange offen, obwohl die Luft längst frisch ist und es draußen kalt ist */
  function winCandidate(r) {
    const d = data;
    if (!d.winWarn || !winOpen(r)) return false;
    const o = d.out && d.out.temp, m = winMin(r), c = r.co2 && r.co2.value;
    return o !== null && o !== undefined && o <= d.winTemp && m >= d.winMin && (c === null || c === undefined || c < d.warn);
  }
  function showWin(r) {
    const p = ensure(), m = winMin(r), o = data.out.temp, c = r.co2 && r.co2.value;
    p.dataset.lv = 'w'; p.style.setProperty('--c', WINCOL);
    p.innerHTML = `<div class="co2-ic">${ICON}</div>
      <div class="co2-tx"><div class="co2-t">Fenster ist noch offen${roomTag(r)}</div>
        <div class="co2-v"><b>${m}</b> Min. offen <span>draußen ${U.t1(o)} ${U.tu}</span></div>
        <div class="co2-l">${c !== null && c !== undefined ? `Die Luft ist mit ${n0(c)} ppm längst wieder frisch – ` : ''}Fenster schließen spart Heizenergie und hält das Zimmer warm.</div></div>
      <button type="button" class="co2-ok" data-ok>Verstanden</button>`;
    requestAnimationFrame(() => p.classList.add('on'));
    shown = { k: r.k, lv: 1, kind: 'win' };
    if (data.voice && window.Voice) Voice.say(`Das Fenster ${data.room2 ? 'im ' + r.name : ''} ist seit ${m} Minuten offen. Draußen sind es ${U.tr(o)} Grad.`, 'win-' + r.k, 30 * 60e3);
  }

  function update() {
    const d = data;
    if (!d || !d.on || !d.popup) return hide();
    const list = rooms();
    if (shown) {
      const r = list.find((x) => x.k === shown.k), has = r && r.co2 && r.co2.value != null;
      if (shown.kind === 'win') {
        if (!r || !winCandidate(r)) hide();
        else { const b = $('#co2-pop .co2-v b'); if (b) b.textContent = winMin(r); return; }
      } else if (!r || !has || winOpen(r) || r.co2.value < d.warn - 50) hide();
      else {
        const v = r.co2.value, lv = level(v);
        if (lv > shown.lv) return show(r, lv);                                // gelb → rot
        if (lv > 0 && lv < shown.lv && v < d.alarm - 50) return show(r, lv);  // rot → gelb
        const t = $('#co2-pop .co2-v b'); if (t) t.textContent = n0(v);
        return;
      }
    }
    let best = null;
    list.forEach((r) => {
      const has = r.co2 && r.co2.value != null, s = snooze[r.k];
      if (has && !winOpen(r)) {
        const lv = level(r.co2.value);
        if (lv === 0) { s[1] = s[2] = 0; }
        else if (Date.now() > s[lv] && (!best || lv > best.lv)) best = { r, lv, kind: 'co2' };
      }
      if (winCandidate(r) && Date.now() > s[3] && !best) best = { r, lv: 1, kind: 'win' };
    });
    if (best) best.kind === 'win' ? showWin(best.r) : show(best.r, best.lv);
  }

  async function pull() {
    try {
      const r = await fetch('/api/room', { cache: 'no-store' }); data = await r.json();
      document.dispatchEvent(new CustomEvent('wx:room', { detail: data }));
      update();
    } catch (e) { /* alte Daten behalten */ }
  }

  /* kleine Verlaufskurve (24 h) mit Warn-/Alarmlinie */
  function spark(hist, w, h, d) {
    const pts = (hist || []).map((p) => [Date.parse(p[0]), p[1]]).filter((p) => !isNaN(p[0]));
    if (pts.length < 2) return '';
    const t1 = pts[pts.length - 1][0], t0 = t1 - 24 * 3600e3;
    const hi = Math.max(d.alarm + 150, ...pts.map((p) => p[1])), lo = Math.min(400, ...pts.map((p) => p[1]));
    const X = (t) => ((t - t0) / (t1 - t0)) * w, Y = (v) => h - 6 - ((v - lo) / (hi - lo)) * (h - 14);
    const path = pts.filter((p) => p[0] >= t0).map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ');
    const g = (v, c) => `<line x1="0" x2="${w}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${c}" stroke-opacity=".5" stroke-dasharray="6 6"/>`;
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="co2-spark">${g(d.warn, COL[1])}${g(d.alarm, COL[2])}<path d="${path}" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const label = (v, d) => (v >= d.alarm ? 'Schlecht – dringend lüften' : v >= d.warn ? 'Verbraucht – bitte lüften' : v >= 800 ? 'Noch in Ordnung' : 'Frische Luft');
  const winText = (r) => (!r || !r.win || r.win.open === null || r.win.open === undefined ? '' : r.win.open ? `Fenster offen${winMin(r) ? ' seit ' + winMin(r) + ' Min.' : ''}` : 'Fenster geschlossen');

  pull(); setInterval(pull, 20e3);
  window.Room = { data: () => data, rooms, level, spark, label, winOpen, winMin, winText, COL, pull,
    test: (v) => { data = { ...(data || {}), on: true, popup: true, warn: 1000, alarm: 1500, co2: { value: v }, win: null, room2: null, out: (data || {}).out, winWarn: true, winMin: 20, winTemp: 5 }; snooze = { 0: [0, 0, 0, 0], 1: [0, 0, 0, 0] }; update(); },
    testWin: (min, outTemp, co2) => { data = { ...(data || {}), on: true, popup: true, warn: 1000, alarm: 1500, co2: { value: co2 ?? 620 }, room2: null, out: { temp: outTemp ?? 1, hum: 80, rain: false }, winWarn: true, winMin: 20, winTemp: 5,
      win: { id: 'x', open: true, state: 'on', since: new Date(Date.now() - min * 60000).toISOString() } }; snooze = { 0: [0, 0, 0, 0], 1: [0, 0, 0, 0] }; update(); } };
})();
