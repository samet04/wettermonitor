/* Wettermonitor – Seitenleiste unten (Wetter · Zuhause · Smart Home · Info · Technik), Rückkehr zum Wetter, Fernbedienungs-Befehle. */
(function () {
  // Hub-Seiten haben keine Szene → hier skalieren (auch eingebettet, sonst bleibt die Bühne 1920×1080 groß)
  if (!window.Scene && document.getElementById('stage')) {
    const st = document.getElementById('stage');
    const fit = () => { const w = document.documentElement.clientWidth || innerWidth, h = document.documentElement.clientHeight || innerHeight; st.style.setProperty('--s', Math.min(w / 1920, h / 1080)); };
    addEventListener('resize', fit); fit();
  }
  // im Wettermonitor selbst eingebettet (Gewitter-Fenster, Multiview): keine Navigation.
  // In fremden Seiten per iframe eingebunden: ganz normal mit Leiste.
  if ((function () { if (window.self === window.top) return false; try { return window.top.location.origin === location.origin; } catch (e) { return false; } })()) return;
  const PAGES = [
    { id: 'wetter', href: '/', label: 'Wetter', ic: '<path d="M7 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 8.6 4.7 4.7 0 0 1 17.5 18z"/>' },
    { id: 'radar', href: '/radar', label: 'Radar', ic: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/>' },
    { id: 'staedte', href: '/staedte', label: 'Städte', ic: '<path d="M3 21h18"/><path d="M5 21V8l5-3v16"/><path d="M10 21V11h9v10"/><path d="M13 14h3M13 17h3"/>' },
    { id: 'zuhause', href: '/zuhause', label: 'Zuhause', ic: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>' },
    { id: 'smart', href: '/smart', label: 'Smart Home', sh: 'Smart', ic: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>' },
    { id: 'info', href: '/info', label: 'Information', sh: 'Info', ic: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>' },
    { id: 'technik', href: '/technik', label: 'Technik', ic: '<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/><path d="M7 7h.01M7 17h.01"/>' }
  ];
  const DEF = { radar: true, staedte: false, zuhause: true, smart: true, info: true, technik: true, back: 5, dock: true, hide: 30 };
  const p = location.pathname.replace(/\/$/, '');
  const cur = p === '/radar' ? 'radar' : p === '/staedte' ? 'staedte' : p === '/zuhause' ? 'zuhause' : p === '/smart' ? 'smart' : p === '/info' ? 'info' : p === '/technik' ? 'technik' : 'wetter';
  const host = document.getElementById('stage') || document.body;
  let cfg = DEF, dock = null, cmdId = null, srvV = null, lastAct = Date.now();

  function merge(s) {
    const v = (s && s.pages) || {};
    cfg = { radar: v.radar !== false, staedte: v.staedte !== false && !!(s && s.locations && s.locations.length), zuhause: v.zuhause !== false, smart: v.smart !== false, info: v.info !== false, technik: v.technik !== false, back: typeof v.back === 'number' ? v.back : DEF.back, dock: v.dock !== false, hide: typeof v.hide === 'number' ? v.hide : DEF.hide };
  }
  function build() {
    if (dock) dock.remove();
    const PRIV = ['zuhause', 'smart', 'technik'];       // Besuchermodus: erst nach der Anmeldung
    const list = PAGES.filter((x) => (x.id === 'wetter' || cfg[x.id] || x.id === cur) && !(window.WM_LOCKED && PRIV.includes(x.id)));
    dock = document.createElement('nav'); dock.id = 'dock'; dock.className = 'glass';
    dock.innerHTML = list.map((x) => '<a href="' + x.href + location.search + '" class="dk' + (x.id === cur ? ' on' : '') + '" data-p="' + x.id + '"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + x.ic + '</svg><span>' + (document.documentElement.classList.contains('mob') && x.sh ? x.sh : x.label) + '</span></a>').join('');
    dock.hidden = !cfg.dock || list.length < 2;
    host.appendChild(dock);
  }
  // weicher Seitenwechsel: ausblenden, dann laden (die neue Seite blendet selbst ein)
  function navTo(url) {
    if (document.documentElement.classList.contains('leaving')) return;
    try { sessionStorage.setItem('wm-nav', '1'); } catch (e) { /* egal */ }
    document.documentElement.classList.add('leaving');
    setTimeout(() => { location.href = url; }, 280);
  }
  addEventListener('pageshow', (e) => { if (e.persisted) document.documentElement.classList.remove('leaving'); });
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('#dock a.dk'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault(); navTo(a.getAttribute('href'));
  });
  function go(id) {
    if (id === 'aussen') { if (p !== '/aussen') navTo('/aussen' + location.search); return; }
    if (id === 'main') id = 'wetter';
    const x = PAGES.find((q) => q.id === id); if (x && x.id !== cur) navTo(x.href + location.search);
  }
  async function pull() {
    try {
      const j = await (await fetch('/api/settings', { cache: 'no-store' })).json();
      const first = cmdId === null;
      if (j.s && j.s.lang && j.s.lang !== (window.WM_LANG || 'de') && !/[?&]lang=/.test(location.search) && !window.WXApp) { location.reload(); return; }
      if (j.s && j.s.units && j.s.units !== (window.WM_UNITS || 'metric') && !/[?&]units=/.test(location.search) && !window.WXApp) { location.reload(); return; }
      if (j.v !== srvV) { srvV = j.v; const before = JSON.stringify(cfg); merge(j.s); if (first || before !== JSON.stringify(cfg)) build(); }
      const c = j.cmd;
      if (first) cmdId = (c && c.id) || 0;
      else if (c && c.id && c.id !== cmdId) {
        cmdId = c.id;
        if (c.type === 'page') { if (!(c.arg === 'aussen' && cur === 'wetter')) go(String(c.arg)); }
        else if (c.type === 'reload' && cur !== 'wetter') location.reload();
      }
    } catch (e) { /* ignorieren */ }
  }
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { lastAct = Date.now(); document.body.classList.remove('idle'); if (dock) dock.classList.remove('dim'); }, { passive: true }));
  setInterval(() => {
    const idle = (Date.now() - lastAct) / 1000;
    if (dock) dock.classList.toggle('dim', cfg.hide > 0 && idle > cfg.hide);
    if (cur !== 'wetter' && cfg.back > 0 && idle > cfg.back * 60) navTo('/' + location.search);
  }, 2000);
  document.addEventListener('wm:auth', () => build());
  build(); pull(); setInterval(() => { if (!document.hidden) pull(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  window.Nav = { go, cur, cfg: () => cfg };
})();
