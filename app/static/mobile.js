try { if (sessionStorage.getItem('wm-nav')) { sessionStorage.removeItem('wm-nav'); document.documentElement.classList.add('enter'); setTimeout(function () { document.documentElement.classList.remove('enter'); }, 1600); } } catch (e) { /* egal */ }
/* Wettermonitor – Handy-Ansicht: erkennt schmale Displays, setzt html.mob, baut Hintergrund + Panel-Tabs. */
(function () {
  const Q = new URLSearchParams(location.search), de = document.documentElement;
  const want = () => Q.get('mobile') === '1' || (Q.get('mobile') !== '0' && innerWidth <= 820);
  const on = want();
  if (on) de.classList.add('mob');
  let t = null;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (want() !== on) location.reload(); }, 400); });
  if (!on) return;

  const SCENE = ['sky', 'stars', 'celestial', 'ceiling', 'clouds', 'land', 'fog', 'fx', 'flash', 'shade'];
  const TABS = [['radar', 'Radar'], ['days', 'Tage'], ['hours', 'Stunden'], ['week', 'Woche'], ['sky', 'Himmel'], ['tips', 'Tipps'], ['home', 'Alltag'], ['nws', 'NWS']];
  function init() {
    const st = document.getElementById('stage'), ui = document.getElementById('ui');
    if (st && ui && document.getElementById('sky')) {
      const bg = document.createElement('div'), inn = document.createElement('div');
      bg.id = 'bg'; inn.id = 'bg-in'; bg.appendChild(inn);
      SCENE.forEach((id) => { const e = document.getElementById(id); if (e) inn.appendChild(e); });
      st.insertBefore(bg, st.firstChild);
      // Panel-Tabs
      const nav = document.createElement('nav'); nav.className = 'mtabs'; nav.setAttribute('aria-label', 'Anzeige wählen');
      nav.innerHTML = TABS.map((x) => '<button type="button" data-pn="' + x[0] + '"' + (x[0] === 'nws' ? ' hidden' : '') + '>' + x[1] + '</button>').join('');
      const first = ui.querySelector('.radar'); ui.insertBefore(nav, first);
      const mark = () => nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.pn === ui.dataset.panel));
      nav.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b || !window.WXApp) return;
        window.WXApp.setPanel(b.dataset.pn, true); mark();
        setTimeout(() => dispatchEvent(new Event('resize')), 60);
      });
      document.addEventListener('wx:panel', () => { mark(); setTimeout(() => dispatchEvent(new Event('resize')), 60); });
      new MutationObserver(mark).observe(ui, { attributes: true, attributeFilter: ['data-panel'] });
      mark();
      // am Handy nicht automatisch weiterblättern – gewählte Anzeige bleibt
      setInterval(() => { if (window.WXApp && ui.dataset.panel) window.WXApp.setPanel(ui.dataset.panel, true); }, 30000);
      setTimeout(() => { if (window.WXApp && ui.dataset.panel) window.WXApp.setPanel(ui.dataset.panel, true); }, 1500);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
