/* Wettermonitor – übernimmt das Design (Standard / Liquid Glass) und die Leistungsstufe der Wetterseite auf alle weiteren Seiten.
   Die Werte liegen im Browser (localStorage „wm-prefs“, gesetzt in Einstellungen → Gerät & Design) bzw. kommen per ?theme= / ?perf=. */
(function () {
  const root0 = () => document.documentElement;
  const PERF = { high: 0, mid: 1, low: 2, min: 3 };
  let p = {};
  try { p = JSON.parse(localStorage.getItem('wm-prefs') || '{}') || {}; } catch (e) { p = {}; }
  const Q = new URLSearchParams(location.search);
  const theme = ['standard', 'liquid', 'graphite', 'dramatic'].includes(Q.get('theme')) ? Q.get('theme') : p.theme;
  /* Leistungsstufe automatisch: Handys/Tablets und schwache Geräte starten sparsam (bis jemand selbst eine Stufe wählt) */
  const autoPerf = () => {
    const mem = navigator.deviceMemory || 8, cpu = navigator.hardwareConcurrency || 8;
    const touch = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 900;
    return touch || mem <= 2 || cpu <= 2 ? 'low' : mem <= 4 || cpu <= 4 ? 'mid' : 'high';
  };
  const perf = Q.get('perf') in PERF ? Q.get('perf') : (p.perf in PERF ? p.perf : autoPerf());
  root0().classList.toggle('perf-2', PERF[perf] >= 2); root0().classList.toggle('perf-3', PERF[perf] >= 3);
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
