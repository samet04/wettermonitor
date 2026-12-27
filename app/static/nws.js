/* Wettermonitor – US-Anzeige „NWS-Vorhersage“ (nur für Orte in den USA):
 * Messwerte der nächsten NWS-Station, offizielle Textvorhersage, SPC-Unwetterausblick, Sturmberichte
 * und die „Area Forecast Discussion“ des Wetteramts. */
(function () {
  'use strict';
  const A = window.WXApp; if (!A) return;
  const $ = (s) => document.querySelector(s);
  const esc = A.esc, EN = window.WM_LANG === 'en', LOC = EN ? 'en-US' : 'de-DE';
  const T = (de, en) => (EN ? en : de);
  let nws = null, spc = null, key = '', loadedFor = '';

  const DAYS_DE = { Monday: 'Montag', Tuesday: 'Dienstag', Wednesday: 'Mittwoch', Thursday: 'Donnerstag', Friday: 'Freitag', Saturday: 'Samstag', Sunday: 'Sonntag' };
  function pname(n) {
    if (EN || !n) return n || '';
    const fixed = { Tonight: 'Heute Nacht', Today: 'Heute', 'This Afternoon': 'Heute Nachmittag', 'This Morning': 'Heute Vormittag', Overnight: 'In der Nacht', 'Rest Of Today': 'Rest des Tages' };
    if (fixed[n]) return fixed[n];
    const m = n.match(/^(\w+day)( Night)?$/);
    if (m && DAYS_DE[m[1]]) return DAYS_DE[m[1]] + (m[2] ? ' Nacht' : '');
    return n;
  }
  function kindOf(s, day) {
    s = (s || '').toLowerCase();
    if (/thunder|t-storm/.test(s)) return 'thunder';
    if (/snow|sleet|flurr|blizzard|ice/.test(s)) return 'snow';
    if (/heavy rain/.test(s)) return 'heavy';
    if (/drizzle/.test(s)) return 'drizzle';
    if (/rain|shower/.test(s)) return 'rain';
    if (/fog|haze|smoke|mist/.test(s)) return 'fog';
    if (/mostly cloudy|overcast|^cloudy/.test(s)) return 'cloudy';
    if (/partly/.test(s)) return 'partly';
    if (/mostly sunny|mostly clear/.test(s)) return 'mostly';
    return 'clear';
  }
  const fToC = (f) => (f - 32) * 5 / 9;
  const temp = (p) => (p.temp == null ? '–' : U.tr(p.unit === 'C' ? p.temp : fToC(p.temp)) + '°');
  function windTxt(s) {                    // "3 to 12 mph" → Einheit des Nutzers
    return String(s || '').replace(/(\d+)(?: to (\d+))? mph/, (m, a, b) => {
      const w1 = A.wind(+a * 1.609344), w2 = b ? A.wind(+b * 1.609344) : null;
      return (w2 ? w1.v + '–' + w2.v : w1.v) + ' ' + w1.u;
    });
  }
  function ago(iso) {
    const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (EN) return m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago';
    return m < 60 ? 'vor ' + m + ' Min.' : 'vor ' + Math.round(m / 60) + ' Std.';
  }
  const SPC_COL = ['#7fc57f', '#5aa35a', '#e6c84b', '#f08a3c', '#e2483c', '#d23fd6'];
  const SPC_DE = { 'General Thunderstorms': 'Gewitter möglich', Marginal: 'gering', Slight: 'leicht erhöht', Enhanced: 'erhöht', Moderate: 'hoch', High: 'sehr hoch' };
  const riskTxt = (r) => (EN ? r.name : SPC_DE[r.name] || r.name) + (r.level ? ` (${r.level}/5)` : '');
  const DAYW = EN ? ['Today', 'Tomorrow', 'Day 3'] : ['Heute', 'Morgen', 'Übermorgen'];
  const EN_LSR = { T: 'Tornado', H: 'Hail', G: 'Wind gust', D: 'Wind damage', F: 'Flash flood', E: 'Flood', W: 'Wind damage', M: 'Wind gust', S: 'Snow', R: 'Heavy rain', Z: 'Freezing rain', N: 'Wind gust' };

  function obsCard(o) {
    if (!o) return '';
    const w = A.wind(o.wind), g = o.gust ? A.wind(o.gust) : null;
    const pr = o.pressure == null ? '–' : U.imp ? (o.pressure * 0.02953).toFixed(2) + ' inHg' : Math.round(o.pressure) + ' hPa';
    const vis = o.vis == null ? '–' : Math.round(U.km(o.vis)) + ' ' + U.kmu;
    const nm = (o.name || '').replace(/,.*$/, '');
    return `<div class="sk-card w2 nws-obs">
      <h4>${T('Gemessen', 'Measured')} · ${esc(nm)} (${esc(o.station)}) · ${esc(ago(o.time))}</h4>
      <div class="nws-obs-row"><div class="sk-big">${U.tr(o.temp)}<small>${U.tu}</small></div>
        <div class="nws-facts">
          ${o.feels != null ? `<span><i>${T('Gefühlt', 'Feels like')}</i><b>${U.tr(o.feels)}°</b></span>` : ''}
          <span class="w"><i>Wind</i><b>${w.v} ${w.u}${o.dir != null ? ' ' + A.compass(o.dir) : ''}${g ? ` · ${T('Böen', 'gusts')} ${g.v}` : ''}</b></span>
          <span><i>${T('Feuchte', 'Humidity')}</i><b>${o.rh == null ? '–' : Math.round(o.rh) + ' %'}</b></span>
          <span><i>${T('Luftdruck', 'Pressure')}</i><b>${pr}</b></span>
          <span><i>${T('Sicht', 'Visibility')}</i><b>${vis}</b></span>
        </div></div>
      ${o.text ? `<div class="nws-cond">${esc(o.text)}</div>` : ''}
    </div>`;
  }
  function spcCard() {
    if (!spc || !spc.us) return '';
    const chips = spc.days.map((d, i) => {
      const r = d.risk;
      return `<span class="spc-chip" style="--c:${r ? SPC_COL[r.level] : 'rgba(255,255,255,.25)'}"><i></i>${DAYW[i]}: ${r ? esc(riskTxt(r)) : T('kein Risiko', 'no risk')}</span>`;
    }).join('');
    const n = spc.reports.length, km = spc.radius_km;
    const dist = U.imp ? Math.round(km * 0.621371) + ' mi' : km + ' km';
    const what = (r) => (EN ? EN_LSR[r.type] || r.what : r.what) + (r.city ? ' – ' + r.city : '');
    const rep = n ? `<div class="spc-rep">${n} ${T(n === 1 ? 'Sturmbericht' : 'Sturmberichte', n === 1 ? 'storm report' : 'storm reports')} ${T('im Umkreis von', 'within')} ${dist} (${T('24 Std.', '24 h')}): ${spc.reports.slice(0, 3).map((r) => esc(what(r))).join(' · ')}</div>` : '';
    return `<div class="sk-card w2 nws-spc"><h4>${T('Unwetter-Ausblick (SPC)', 'Severe weather outlook (SPC)')}</h4><div class="spc-chips">${chips}</div>${rep}</div>`;
  }
  function periodsHTML(ps) {
    return ps.slice(0, 4).map((p) => `<div class="nws-p">
      <span class="ic">${window.WX ? WX.icon(kindOf(p.short, p.day), !p.day) : ''}</span>
      <div class="nws-pt"><b>${esc(pname(p.name))}</b><span class="t">${temp(p)}</span>${p.pop ? `<span class="pop">💧 ${p.pop} %</span>` : ''}
        <div class="nws-short">${esc(p.short)}${p.wind ? ' · ' + esc(windTxt(p.wind)) + (p.dir ? ' ' + esc(p.dir) : '') : ''}</div>
        <div class="nws-text" lang="en">${esc(p.text)}</div></div></div>`).join('');
  }

  function render() {
    const box = $('#nws'); if (!box) return;
    const loc = A.curLoc() || {};
    let body;
    if (!nws) body = `<div class="sk-empty" style="margin:40px 10px">${T('Lädt …', 'Loading …')}</div>`;
    else if (!nws.us) body = `<div class="sk-empty" style="margin:40px 10px">${T('Die NWS-Vorhersage gibt es nur für Orte in den USA.', 'The NWS forecast is only available for locations in the United States.')}</div>`;
    else body = `<div class="nws-grid">${obsCard(nws.obs)}${spcCard()}<div class="nws-periods">${periodsHTML(nws.periods || [])}</div></div>
      <button type="button" class="nws-afd pill" data-office="${esc(nws.office || '')}">${T('Forecast Discussion lesen', 'Read the Forecast Discussion')} (NWS ${esc(nws.office || '')})</button>`;
    const html = `<div class="pn-head">${T('NWS-Vorhersage', 'NWS forecast')}<b>${esc(loc.name || '')}</b></div>` + body;
    const k = html + Math.floor(Date.now() / 60000);
    if (k === key) return; key = k;
    box.innerHTML = html;
    if (window.LiquidTheme) LiquidTheme.refresh();
  }

  async function openAfd(office) {
    A.openModal(`<h2>Area Forecast Discussion</h2><div class="sub">${T('Lädt …', 'Loading …')}</div>`);
    const mb = $('.modal-box'); if (mb) mb.classList.add('afd-open');
    try {
      const j = await A.getJSON('/api/nws/afd?office=' + encodeURIComponent(office));
      let t = j.text || '';
      const i = t.indexOf('Area Forecast Discussion'); if (i > 0) t = t.slice(i);
      t = t.replace(/\n\$\$[\s\S]*$/, '').trim();
      const when = j.time ? new Date(j.time).toLocaleString(LOC, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '';
      $('#modal-body').innerHTML = `<h2>Area Forecast Discussion</h2><div class="sub">NWS ${esc(office)}${when ? ' · ' + esc(when) : ''} · ${T('Originaltext auf Englisch', 'original text')}</div><pre class="afd" lang="en">${esc(t || '–')}</pre>`;
    } catch (e) {
      $('#modal-body').innerHTML = `<h2>Area Forecast Discussion</h2><div class="sub">${T('Gerade nicht erreichbar.', 'Not reachable right now.')}</div>`;
    }
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('.nws-afd'); if (b) openAfd(b.dataset.office); });

  // Hinweis-Chip auf der Wetterseite bei erhöhtem Unwetterrisiko (ab „Slight“) heute oder morgen
  window.USWx = {
    hint() {
      if (!spc || !spc.us) return null;
      const d = spc.days.find((x, i) => i < 2 && x.risk && x.risk.level >= 2); if (!d) return null;
      const r = d.risk;
      return { c: SPC_COL[r.level], t: EN ? `Severe storm risk ${d.day === 1 ? 'today' : 'tomorrow'}: ${riskTxt(r)} (Storm Prediction Center)` : `Unwetterrisiko ${DAYW[d.day - 1].toLowerCase()}: ${riskTxt(r)} (Storm Prediction Center)` };
    },
    isUS: () => !!(nws && nws.us),
  };

  async function load(force) {
    const l = A.curLoc(); if (!l) return;
    const lk = l.lat + ',' + l.lon;
    if (!force && lk === loadedFor && nws) return;
    loadedFor = lk;
    const q = A.lq();
    try { nws = await A.getJSON('/api/nws?' + q); } catch (e) { if (!nws) nws = { us: false }; }
    try { spc = nws.us ? await A.getJSON('/api/spc?' + q) : null; } catch (e) { /* letzter Stand bleibt */ }
    key = ''; render();
    const tab = document.querySelector('.mtabs [data-pn="nws"]'); if (tab) tab.hidden = !nws.us;
    document.dispatchEvent(new CustomEvent('wx:room'));          // Hinweise neu zeichnen
  }
  document.addEventListener('wx:reload', () => load(false));
  document.addEventListener('wx:render', () => load(false));
  document.addEventListener('wx:panel', render);
  setInterval(() => { if (!document.hidden) load(true); }, 15 * 60 * 1000);
  setInterval(() => { if (!document.hidden) render(); }, 60 * 1000);
  load(false);
})();
