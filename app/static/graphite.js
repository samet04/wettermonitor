/* Setzt früh die Klasse für das Design „Graphit“ (vor dem ersten Zeichnen, damit nichts aufblitzt). */
(function () {
  let p = {}; try { p = JSON.parse(localStorage.getItem('wm-prefs') || '{}') || {}; } catch (e) { p = {}; }
  const q = new URLSearchParams(location.search).get('theme'), t = q || p.theme;
  const c = document.documentElement.classList; c.toggle('graphite', t === 'graphite'); c.toggle('dramatic', t === 'dramatic');
})();
