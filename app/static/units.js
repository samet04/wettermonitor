/* Wettermonitor – Einheiten für die Anzeige (metrisch oder US).
 * Der Server setzt window.WM_UNITS ("metric" oder "imperial") vor diesem Skript.
 * Gerechnet wird intern immer metrisch (°C, mm, km); umgerechnet wird nur beim Anzeigen. */
(function () {
  'use strict';
  const imp = window.WM_UNITS === 'imperial';
  const dec = () => window.WM_DEC || ',';
  const ok = (v) => v !== null && v !== undefined && !isNaN(v);
  const fx = (v, d) => (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace('.', dec()).replace('-', '−');
  window.U = {
    imp,
    t: (c) => (ok(c) ? (imp ? c * 9 / 5 + 32 : +c) : c),          // Temperatur
    dt: (c) => (ok(c) ? (imp ? c * 9 / 5 : +c) : c),              // Temperaturunterschied
    tu: imp ? '°F' : '°C',
    mm: (v) => (ok(v) ? (imp ? v / 25.4 : +v) : v),               // Niederschlag
    mmu: imp ? 'in' : 'mm',
    rain: (v) => (ok(v) ? (imp ? fx(v / 25.4, 2) : fx(v, 1)) : '–'),   // formatiert, ohne Einheit
    km: (v) => (ok(v) ? (imp ? v * 0.621371 : +v) : v),
    kmu: imp ? 'mi' : 'km',
    t1: (c) => (ok(c) ? fx(imp ? c * 9 / 5 + 32 : c, 1) : '–'),   // Temperatur mit einer Nachkommastelle
    dt1: (c) => (ok(c) ? fx(imp ? c * 9 / 5 : c, 1) : '–'),
    tr: (c) => (ok(c) ? Math.round(imp ? c * 9 / 5 + 32 : c) : '–')   // Temperatur gerundet
  };
})();
