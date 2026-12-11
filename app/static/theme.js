/* Wettermonitor – übernimmt das Design (Standard / Liquid Glass) und die Leistungsstufe der Wetterseite auf alle weiteren Seiten.
   Die Werte liegen im Browser (localStorage „wm-prefs“, gesetzt in Einstellungen → Gerät & Design) bzw. kommen per ?theme= / ?perf=. */
(function () {
  const PERF = { high: 0, mid: 1, low: 2, min: 3 };
  let p = {};
  try { p = JSON.parse(localStorage.getItem('wm-prefs') || '{}') || {}; } catch (e) { p = {}; }
  const Q = new URLSearchParams(location.search);
  const theme = ['standard', 'liquid', 'graphite', 'dramatic'].includes(Q.get('theme')) ? Q.get('theme') : p.theme;
  const perf = Q.get('perf') in PERF ? Q.get('perf') : (p.perf in PERF ? p.perf : 'high');
  const root = document.documentElement;
  root.classList.toggle('lite', PERF[perf] >= 1);
  if (window.LiquidTheme) {
    LiquidTheme.setLevel(PERF[perf]);
    if (theme === 'liquid') {
      LiquidTheme.enable();
      setInterval(LiquidTheme.refresh, 3000);   // Auswahl-Schalter nachziehen, wenn Seiten Inhalte neu aufbauen
    }
  }
})();
