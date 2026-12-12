/* Wettermonitor – eigene Übersichts-Layouts für die Designs „Graphit“ und „Dramatisch“ (nur Darstellung, gleiche Daten). */
(function () {
  const A = window.WXApp, ui = document.getElementById('ui'); if (!A || !ui) return;
  const root = document.documentElement, esc = A.esc;
  let el = null, theme = '', sig = '', enterT = 0;
  const themeNow = () => (root.classList.contains('graphite') ? 'graphite' : root.classList.contains('dramatic') ? 'dramatic' : '');
  const num = (n) => { n = Math.round(U.t(n)); return (n < 0 ? '–' : '') + Math.abs(n); };
  const icon = (code, night) => (window.WX ? WX.icon(A.kindOf(code), !!night) : '');

  function curve(vals, w, h, pad, idx, xpad) {
    xpad = xpad == null ? pad : xpad;
    const n = vals.length; if (n < 2) return '';
    const lo = Math.min(...vals), hi = Math.max(...vals), sp = Math.max(1, hi - lo);
    const P = vals.map((v, i) => [xpad + (i / (n - 1)) * (w - 2 * xpad), pad + (1 - (v - lo) / sp) * (h - 2 * pad)]);
    let d = 'M' + P[0][0].toFixed(1) + ' ' + P[0][1].toFixed(1);
    for (let i = 1; i < n; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i], cx = (x0 + x1) / 2; d += ' C' + cx.toFixed(1) + ' ' + y0.toFixed(1) + ' ' + cx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + x1.toFixed(1) + ' ' + y1.toFixed(1); }
    const dot = P[Math.max(0, Math.min(n - 1, idx || 0))];
    return { d, dot, P };
  }

  function dayName(d, i, long) {
    if (i === 0) return long ? 'Heute' : 'Heute';
    return A.F('UTC', { weekday: long ? 'long' : 'short' }).format(new Date(d.date + 'T12:00:00Z')).replace('.', '');
  }
  const note = () => { const c = document.querySelector('#hints .hint-chip'); return c ? c.textContent.trim() : ''; };

  const statTiles = (cls, c, wv) => [['wind', String(wv.v), wv.u, 'Wind'], ['hum', String(Math.round(c.hum)), '%', 'Luftfeuchte'], ['rain', String(Math.round(c.pop ?? 0)), '%', 'Regen']]
    .map(([k, val, u, l]) => `<div class="${cls}" data-stat="${k}" tabindex="0" role="button" aria-label="${esc(l)} im Detail"><b>${esc(val)}<u>${esc(u)}</u></b><small>${l}</small></div>`).join('');

  function graphite(v) {
    const c = v.cur, hs = A.hours(), ni = Math.max(0, hs.findIndex((h) => h.now)), nxt = hs.slice(ni, ni + 8), wv = A.wind(c.wind);
    return `<section class="g-hero glass" role="button" tabindex="0">
      <div class="g-t">${num(c.temp)}<span>°</span></div>
      <div class="g-hl"><i><u>H</u> ${num(v.today.tmax)}°</i><i><u>${window.WM_LANG === 'en' ? 'L' : 'T'}</u> ${num(v.today.tmin)}°</i></div>
      <div class="g-ico">${icon(c.code, v.night)}</div>
      <div class="g-c"><b style="font-size:${((n) => (n <= 13 ? 68 : n <= 16 ? 60 : n <= 20 ? 50 : 42))(A.condText(c.code, v.night).length)}px">${esc(A.condText(c.code, v.night))}</b><span>Gefühlt ${num(c.feels)}° · Wind ${esc(String(wv.v))} ${esc(wv.u)} aus ${esc(A.compass(c.dir))}</span></div>
      ${note() ? `<div class="g-note">${esc(note())}</div>` : ''}
    </section>
    <section class="g-hours glass" data-go="hours" role="button" tabindex="0" title="Stundenansicht">${nxt.map((h, i) => `<div class="gh${i === 0 ? ' on' : ''}"><small>${i === 0 ? 'Jetzt' : String(h.h).padStart(2, '0') + ' Uhr'}</small><div class="ic">${icon(h.code, h.h < 6 || h.h > 20)}</div><b>${num(h.temp)}°</b><em>${(h.pop || 0) >= 30 ? Math.round(h.pop) + '%' : ''}</em></div>`).join('')}</section>
    <section class="g-days">${v.all.slice(0, 7).map((d, i) => `<div class="gd${i === 0 ? ' on' : ''}" data-i="${i}" tabindex="0" role="button"><small>${esc(dayName(d, i))}</small><div class="ic">${icon(d.code, false)}</div><b>${num(d.tmax)}°</b><span>${num(d.tmin)}°</span>${d.pop >= 30 ? `<em>${Math.round(d.pop)}%</em>` : ''}</div>`).join('')}</section>
    <section class="g-stats">${statTiles('gs glass', c, wv)}</section>`;
  }

  function dramatic(v) {
    const c = v.cur, hs = A.hours(), ni = Math.max(0, hs.findIndex((h) => h.now)), wv = A.wind(c.wind);
    const days = v.all.slice(0, 7), temps = days.map((d) => d.tmax), cv = curve(temps, 1288, 46, 8, 0, 1288 / 14);
    const words = (window.WM_T ? window.WM_T(A.condText(c.code, v.night)) : A.condText(c.code, v.night)).split(' '); const l1 = words.length > 1 ? words.slice(0, Math.ceil(words.length / 2)).join(' ') : words[0], l2 = words.length > 1 ? words.slice(Math.ceil(words.length / 2)).join(' ') : '';
    const locs = A.locList(), cur = A.locIdx();
    const day24 = hs.slice(ni, ni + 25).map((h) => h.temp).filter((t) => t !== null), sp = curve(day24, 300, 110, 8, 0);
    const stat = (c.pop ?? 0) >= 60 ? ['Regen', Math.round(c.pop) + '%'] : c.wind >= 40 ? ['Sturm', wv.v + ' ' + wv.u] : ['Wind', wv.v + ' ' + wv.u];
    return `<aside class="d-side glass">
      <div class="d-lab">Status</div>
      <div class="d-stat"><span class="d-b">↑ ${Math.round(c.hum)}%</span><svg viewBox="0 0 300 110">${sp ? `<defs><linearGradient id="dcg" x1="0" x2="1"><stop offset="0" stop-color="#8fd0ee"/><stop offset=".7" stop-color="#d7b4e4"/><stop offset="1" stop-color="#f09a55"/></linearGradient></defs><path d="${sp.d}" fill="none" stroke="url(#dcg)" stroke-width="3.5" stroke-linecap="round"/><circle cx="${sp.dot[0]}" cy="${sp.dot[1]}" r="6.5" fill="#fff" stroke="#c7824a" stroke-width="2"/>` : ''}</svg><span class="d-tag">${esc(stat[0])} ${esc(String(stat[1]))}</span></div>
      <div class="d-lab" style="margin-top:34px">Orte</div>
      <div class="d-locs">${locs.map((l, i) => `<button type="button" data-loc="${i}" class="${i === cur ? 'on' : ''}"><i></i>${esc(l.name || 'Ort')}</button>`).join('')}</div>
      <div class="d-pill">${esc((locs[cur] || {}).name || '')}</div>
    </aside>
    <section class="d-hero" role="button" tabindex="0">
      <div class="d-t">${num(c.temp)}<span>°</span></div>
      <div class="d-hl"><i><u>H</u>${num(v.today.tmax)}°</i><i><u>${window.WM_LANG === 'en' ? 'L' : 'T'}</u>${num(v.today.tmin)}°</i></div>
      <div class="d-w">${esc(l1)}${l2 ? '<br>' + esc(l2) : ''}</div>
    </section>
    <section class="d-info">${note() ? `<p>${esc(note())}</p>` : ''}<div class="d-stats">${statTiles('ds glass', c, wv)}</div></section>
    <section class="d-week">
      <div class="d-names">${days.map((d, i) => `<span class="${i === 0 ? 'on' : ''}" data-i="${i}" tabindex="0" role="button">${esc(dayName(d, i, true))}</span>`).join('')}</div>
      <svg viewBox="0 0 1288 46" class="d-cv">${cv ? `<path d="${cv.d}" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="2"/><line x1="${cv.dot[0]}" x2="${cv.dot[0]}" y1="${cv.dot[1]}" y2="46" stroke="rgba(255,255,255,.35)" stroke-dasharray="3 5"/><circle cx="${cv.dot[0]}" cy="${cv.dot[1]}" r="7" fill="#fff"/><circle cx="${cv.dot[0]}" cy="${cv.dot[1]}" r="14" fill="rgba(255,255,255,.25)"/>` : ''}</svg>
      <div class="d-temps">${days.map((d, i) => `<span class="${i === 0 ? 'on' : ''}" data-i="${i}" tabindex="0" role="button">${num(d.tmax)}°</span>`).join('')}</div>
    </section>`;
  }

  // Klicks wie im Standard-Layout: Kacheln → Details, Stundenband → Stundenansicht, Orte → Ortswechsel
  function onClick(e) {
    const t = e.target, loc = t.closest('[data-loc]');
    if (loc) { A.switchLoc(+loc.dataset.loc); return; }
    if (!window.Details || Details.isOpen() || !A.state.weather) return;
    const st = t.closest('[data-stat]'); if (st) { Details.openStat(st.dataset.stat, st); return; }
    const dy = t.closest('[data-i]'); if (dy) { Details.openDay(+dy.dataset.i, dy); return; }
    const go = t.closest('[data-go]'); if (go) { A.setPanel(go.dataset.go, true); return; }
    const hero = t.closest('.g-hero,.d-hero'); if (hero) Details.openDay(0, hero);
  }

  function render() {
    const t = themeNow();
    root.classList.toggle('alt-graphite', t === 'graphite'); root.classList.toggle('alt-dramatic', t === 'dramatic');
    if (!t) { theme = ''; if (el) el.hidden = true; return; }
    if (window.Details && Details.isOpen()) return;
    const v = A.view(); if (!v) return;
    if (!el) { el = document.createElement('div'); el.id = 'alt'; ui.appendChild(el); el.addEventListener('click', onClick); el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-i],[data-stat],[data-go],.g-hero,.d-hero')) { e.preventDefault(); e.target.click(); } }); }
    const swap = t !== theme;
    el.hidden = false; el.className = 'alt-' + t + (swap ? ' enter' : (el.classList.contains('enter') ? ' enter' : ''));
    if (swap) { clearTimeout(enterT); enterT = setTimeout(() => el.classList.remove('enter'), 1300); }
    const html = t === 'graphite' ? graphite(v) : dramatic(v);
    if (html !== sig || t !== theme) { sig = html; theme = t; el.innerHTML = html; }
  }
  document.addEventListener('wx:render', render);
  new MutationObserver(render).observe(root, { attributes: true, attributeFilter: ['class'] });
  setInterval(render, 30000);
  render();
})();
