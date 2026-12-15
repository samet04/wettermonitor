/* Wettermonitor – weiche Seitenübergänge: Ausblenden beim Verlassen, Einblenden beim Ankommen (Flag über sessionStorage). */
(function () {
  const de = document.documentElement;
  try { if (sessionStorage.getItem('wm-nav')) { sessionStorage.removeItem('wm-nav'); de.classList.add('enter'); setTimeout(() => de.classList.remove('enter'), 1800); } } catch (e) { /* egal */ }
  addEventListener('pageshow', (e) => { if (e.persisted) de.classList.remove('leaving'); });
  window.PageFx = {
    go(url) {
      if (de.classList.contains('leaving')) return;
      try { sessionStorage.setItem('wm-nav', '1'); } catch (e) { /* egal */ }
      de.classList.add('leaving');
      setTimeout(() => { location.href = url; }, 300);
    }
  };
})();
