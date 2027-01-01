/* Wettermonitor – eigene Symbole für die Karten auf der Seite „Radar & Karten“.
 * Linien-Symbole (24 × 24, Strichfarbe = Textfarbe) statt Emojis – sehen auf jedem Gerät gleich aus.
 * window.MapIcon(layer) liefert das SVG zu einer Karte (nach Schlüssel, sonst nach ihrem bisherigen Emoji). */
(function () {
  'use strict';
  const CLOUD = 'M7 17h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 10.1 3.5 3.5 0 0 0 7 17z';
  const CLOUD_HI = 'M7 14h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 7.1 3.5 3.5 0 0 0 7 14z';
  const P = {
    rain: `<path d="${CLOUD_HI}"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>`,
    dish: '<path d="M5 9a8 8 0 0 0 10 10z"/><path d="M10 14l4-4"/><circle cx="15" cy="9" r="1.3"/><path d="M17.5 3.5a5 5 0 0 1 3 3M16.5 6a2.2 2.2 0 0 1 1.5 1.5"/><path d="M8 19l-2 2h8"/>',
    gauge: '<path d="M8 3h8M9 3v15a3 3 0 0 0 6 0V3"/><path d="M9 9h3M9 12h2M9 15h3"/><path d="M12.6 12.5c.9 1.1 1.4 1.9 1.4 2.5a1.4 1.4 0 0 1-2.8 0c0-.6.5-1.4 1.4-2.5z"/>',
    sum: '<path d="M17 5H7l5 7-5 7h10"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/><path d="M8 14h2M12 14h2M16 14h0M8 17h2M12 17h2"/>',
    drop: '<path d="M12 3.5c3.6 4.3 5.5 7.4 5.5 9.9a5.5 5.5 0 0 1-11 0c0-2.5 1.9-5.6 5.5-9.9z"/><path d="M9.5 14a2.6 2.6 0 0 0 2.2 2.3"/>',
    storm: `<path d="${CLOUD_HI}"/><path d="M13 12.5l-3 4.5h4l-2.5 4.5"/>`,
    stormrain: `<path d="${CLOUD_HI}"/><path d="M13 12.5l-3 4.5h4l-2.5 4.5M7.5 17l-1 2.5M17.5 17l-1 2.5"/>`,
    bolt: '<path d="M13 2.5L5.5 13.5H11L10 21.5l8-11.5h-5.5z"/>',
    therm: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 9v7"/><circle cx="12" cy="17.5" r="1.2"/>',
    thermhot: '<path d="M8 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M10 8v8"/><path d="M16 5h4M16 9h3M16 13h2"/>',
    thermcold: '<path d="M8 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M10 14v2"/><path d="M18 4v8M15 6l6 4M21 6l-6 4"/>',
    spiral: '<circle cx="12" cy="12" r="2.6"/><path d="M12 9.4C11.5 5.5 14 3 19.5 3c-2.3 1.6-3.3 3.6-3.3 6.3M12 14.6c.5 3.9-2 6.4-7.5 6.4 2.3-1.6 3.3-3.6 3.3-6.3"/><path d="M9.4 12c-3.9.5-6.4-2-6.4-7.5 1.6 2.3 3.6 3.3 6.3 3.3M14.6 12c3.9-.5 6.4 2 6.4 7.5-1.6-2.3-3.6-3.3-6.3-3.3"/>',
    hail: `<path d="${CLOUD_HI}"/><circle cx="8" cy="18" r="1.3"/><circle cx="12.5" cy="19.5" r="1.3"/><circle cx="16.5" cy="17.5" r="1.3"/>`,
    sat: '<path d="M12 7.5l4.5 4.5-4.5 4.5L7.5 12z"/><path d="M3 7l4-4 2.5 2.5-4 4zM14.5 18.5l4-4 2.5 2.5-4 4zM7.5 7.5l1.7 1.7M14.8 14.8l1.7 1.7"/><path d="M15 3.5a5.5 5.5 0 0 1 5.5 5.5M15 6.5A2.5 2.5 0 0 1 17.5 9"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5z"/>',
    globew: '<circle cx="12" cy="12" r="8.5"/><path d="M6.5 5.5c1 2 3 2.5 3 4.5s-2 2-2 4 1.5 2.5 1.5 4.5M14 3.8c-.5 1.6.5 2.7 2 3.2s2.5 2 2 4M20.4 13c-1.5-.5-3 .5-3 2.5s-1 3-2 4"/>',
    flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.6-8.8.9 2 2.2 3 2.2 3S12 6 14 3c.8 3.4 4.5 6 4.5 11.3 0 4-2.7 6.7-6.5 6.7z"/><path d="M12 21c-1.6 0-2.8-1.2-2.8-2.9 0-1.8 1.5-2.7 2.3-4.6.8 1.3 3.3 2.4 3.3 4.6 0 1.7-1.2 2.9-2.8 2.9z"/>',
    fog: '<path d="M4 8h12M7 12h13M4 16h11M9 20h9"/>',
    wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>',
    gust: '<path d="M3 8h9a2.5 2.5 0 1 0-2.5-2.5M3 12h14a3 3 0 1 1-3 3M3 16h6M17 4l3 3M20 10h1"/>',
    drought: '<circle cx="15.5" cy="7.5" r="2.8"/><path d="M15.5 2v1.2M21 7.5h-1.2M19.4 3.6l-.9.9M11.6 3.6l.9.9"/><path d="M3 15h18M3 19.5h18M7 15l1.5 2.2-1 2.3M13 15l-1 2 1.5 2.5M17.5 15l1 2.3"/>',
    tornado: '<path d="M3 5h18M5 9h14M7.5 13h9M10 17h5M12 21h1.5"/>',
    flake: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5L12 6l2.5-1.5M9.5 19.5L12 18l2.5 1.5M4.5 10.3L7 9 6.8 6.4M17.2 17.6L17 15l2.5-1.3M4.5 13.7L7 15l-.2 2.6M17.2 6.4L17 9l2.5 1.3"/>',
    snowcloud: `<path d="${CLOUD_HI}"/><path d="M7.5 18h0M12 18h0M16.5 18h0M9.8 21.3h0M14.2 21.3h0" stroke-width="2.4"/>`,
    snowdepth: '<path d="M3 20h18"/><path d="M3 16c2.5-1.5 4.5-1.5 7 0s4.5 1.5 7 0 3-1 4-.5"/><path d="M19 4v9M17.5 5.5h1.5M17.5 8.5h1.5M17.5 11.5h1.5"/><path d="M8 4v6M5.4 5.5l5.2 3M5.4 8.5l5.2-3"/>',
    warn: '<path d="M12 3.5L2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2h0" stroke-width="2.2"/>',
    siren: '<path d="M6 19v-6a6 6 0 0 1 12 0v6"/><path d="M4 19h16v2H4z"/><path d="M12 1.5V3M3.8 5.3l1 1M20.2 5.3l-1 1M10 13a2 2 0 0 1 2-2"/>',
    umbrella: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v6.5a2 2 0 0 1-4 0M12 3v-.5"/>',
    umbrella2: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v6.5a2 2 0 0 1-4 0"/><path d="M15 16l1 2.5M18.5 15l1 2.5" />',
    cloud: `<path d="${CLOUD}"/>`,
    cloudtype: `<path d="${CLOUD}"/><path d="M9 13.5h6M10.5 11h3"/>`,
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    uv: '<circle cx="12" cy="10" r="3.2"/><path d="M12 3v1.5M5 10h1.5M17.5 10H19M7 5l1 1M17 5l-1 1"/><path d="M6 16v2.5a2 2 0 0 0 4 0V16M13 16l2 4.5 2-4.5"/>',
    heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/><path d="M4.8 12.5H9l1.5-2.5 2 4 1.5-1.5h5.2"/>',
    pressure: '<circle cx="12" cy="13" r="8"/><path d="M12 13l3.5-3.5"/><path d="M7.5 16.5h0M12 7.5v1M7 10l.8.6M17 10l-.8.6" /><circle cx="12" cy="13" r="1"/>',
    particles: '<circle cx="6" cy="8" r="1.6"/><circle cx="12" cy="6" r="1"/><circle cx="17" cy="9" r="2"/><circle cx="9" cy="13" r="1.2"/><circle cx="15" cy="15" r="1.4"/><circle cx="6.5" cy="18" r="1.8"/><circle cx="18.5" cy="19" r="1"/><circle cx="11.5" cy="19" r="1"/>',
    ozone: '<circle cx="8" cy="12" r="3.5"/><circle cx="15.5" cy="8" r="2.6"/><circle cx="16" cy="16" r="2.6"/><path d="M11 10.6l2.2-1.2M11.1 13.5l2.5 1.3"/>',
    leaf: '<path d="M5 19C5 10 10 5 20 4c0 10-5 15-14 15"/><path d="M5 19l9-9"/>',
    diamond: '<path d="M12 3l9 9-9 9-9-9z"/><path d="M12.8 8l-2.3 4h3l-2.3 4"/>',
    chart: '<path d="M4 4v16h16"/><path d="M7 15l4-4 3 2.5 5-6"/><path d="M16 7.5h3v3"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    volcano: '<path d="M2.5 20l6-9h7l6 9z"/><path d="M8.5 11l1.5 2 2-1.5 2 1.5 1.5-2"/><path d="M10 7.5c0-2 1-3 2-3s2 1 2 3M12 4.5V2"/>',
    airmass: '<path d="M4.5 12a7.5 7.5 0 0 1 13.2-4.9M19.5 12a7.5 7.5 0 0 1-13.2 4.9"/><path d="M18 3.5v4h-4M6 20.5v-4h4"/><circle cx="12" cy="12" r="2"/>',
    map: '<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    track: '<circle cx="6" cy="17" r="2.5"/><path d="M8 15.3l7-6.5"/><path d="M13 6.5L19.5 5 18 11.5z"/>',
    calweek: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/><path d="M8 14.5h8"/>',
    fire: '<path d="M4 20h16"/><path d="M12 18c-2.8 0-4.5-1.8-4.5-4.3 0-2.4 1.7-3.8 2.5-6.2.6 1.4 1.5 2.1 1.5 2.1S12 7.4 13.4 5.3c.6 2.4 3.1 4.2 3.1 7.9 0 2.9-1.9 4.8-4.5 4.8z"/>'
  };
  // Emoji → Symbol (für alle Karten ohne eigenen Eintrag unten)
  const EMO = {
    '🌧': 'rain', '📡': 'dish', '🎚': 'gauge', '🧮': 'sum', '📅': 'cal', '🗓': 'calweek', '💧': 'drop', '🌩': 'storm', '⛈': 'stormrain', '⚡': 'bolt',
    '🌡': 'therm', '🥵': 'thermhot', '🥶': 'thermcold', '🌀': 'spiral', '🧊': 'hail', '🛰': 'sat', '🌍': 'globe', '🌎': 'globew', '🔥': 'flame',
    '🌫': 'fog', '💨': 'wind', '🏜': 'drought', '🌪': 'tornado', '❄️': 'flake', '❄': 'flake', '🌨': 'snowcloud', '⛄': 'snowdepth', '⚠️': 'warn', '⚠': 'warn',
    '🚨': 'siren', '☔': 'umbrella', '🌂': 'umbrella2', '☁️': 'cloud', '☁': 'cloud', '🌥': 'cloudtype', '☀️': 'sun', '☀': 'sun', '🕶': 'uv', '🫀': 'heart',
    '🧭': 'pressure', '😷': 'particles', '🌿': 'leaf', '🔶': 'diamond', '📈': 'chart', '🎯': 'target', '🌋': 'volcano', '🗺': 'map', '▦': 'grid'
  };
  // Karten, die sonst dasselbe Emoji wie eine andere hätten
  const KEY = { Ozon: 'ozone', SatPhase: 'flake', SPCWind: 'gust', Feuerwetter: 'fire', Stormtracking: 'track', UV: 'uv', UVcs: 'sun', SatLuftmasse: 'airmass' };
  const svg = (name) => '<svg class="mi" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + P[name] + '</svg>';
  window.MapIcon = function (l) {
    if (!l) return '';
    const name = KEY[String(l.ik || '').slice(2)] || KEY[l.key] || EMO[l.icon] || EMO[String(l.icon || '').replace(/\uFE0F/g, '')];
    return name && P[name] ? svg(name) : '<span class="mi-e">' + (l.icon || '') + '</span>';
  };
  window.MapIcon.named = (n) => (P[n] ? svg(n) : '');
})();
