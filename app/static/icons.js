/* Wetter-Icons: weiche Verläufe, kleine Dauer-Animationen (CSS in <style> unten). */
(function () {
  const css = `
  .ic{overflow:visible;display:block;width:100%;height:100%}
  .ic .rays{transform-origin:0 0;animation:ic-spin 50s linear infinite}
  .ic .sunpulse{transform-origin:0 0;animation:ic-pulse 5s ease-in-out infinite}
  .ic .drop{animation:ic-fall var(--t,1.5s) cubic-bezier(.5,0,.9,.6) var(--dl,0s) infinite}
  .ic .flake{animation:ic-snow var(--t,4s) linear var(--dl,0s) infinite}
  .ic .bolt{animation:ic-bolt 3.2s linear infinite}
  .ic .fogline{animation:ic-fog var(--t,6s) ease-in-out var(--dl,0s) infinite alternate}
  .ic .cl-a{animation:ic-bob 7s ease-in-out infinite alternate}
  .ic .cl-b{animation:ic-bob 9s ease-in-out -3s infinite alternate-reverse}
  .ic .tw{animation:ic-tw var(--t,3s) ease-in-out var(--dl,0s) infinite alternate}
  .ic .moonglow{animation:ic-pulse 6s ease-in-out infinite;transform-origin:0 0}
  .ic .wind1,.ic .wind2,.ic .wind3{stroke-dasharray:60 40;animation:ic-wind 3s linear infinite}
  .ic .wind2{animation-delay:-1s}.ic .wind3{animation-delay:-2s}
  .ic .wave{animation:ic-wave 3s linear infinite}
  @keyframes ic-spin{to{transform:rotate(360deg)}}
  @keyframes ic-pulse{50%{transform:scale(1.07)}}
  @keyframes ic-fall{0%{transform:translateY(-8px);opacity:0}15%{opacity:1}80%{opacity:1}100%{transform:translateY(24px);opacity:0}}
  @keyframes ic-snow{0%{transform:translate(0,-8px);opacity:0}15%{opacity:1}50%{transform:translate(5px,8px)}85%{opacity:1}100%{transform:translate(-3px,26px);opacity:0}}
  @keyframes ic-bolt{0%,48%,56%,62%,100%{opacity:1}50%{opacity:.15}58%{opacity:.35}60%{opacity:1}}
  @keyframes ic-fog{from{transform:translateX(-7px)}to{transform:translateX(7px)}}
  @keyframes ic-bob{from{transform:translateY(-1.5px)}to{transform:translateY(2px)}}
  @keyframes ic-tw{from{opacity:.25}to{opacity:1}}
  @keyframes ic-wind{to{stroke-dashoffset:-100}}
  @keyframes ic-wave{to{transform:translateX(-12px)}}
  `;
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  let uid = 0;
  const CLOUD = 'M22 56C8 56 2 44 10 36C8 24 22 16 32 22C36 6 62 4 70 20C84 16 98 28 90 40C98 46 92 56 80 56Z';

  const cloud = (x, y, s, fill, cls) =>
    `<g transform="translate(${x} ${y}) scale(${s})"><g class="${cls || ''}"><path d="${CLOUD}" fill="url(#${fill})"/>` +
    `<path d="M14 40C20 30 30 28 36 30" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" fill="none" stroke-linecap="round"/></g></g>`;

  const sun = (cx, cy, r) => {
    let rays = '';
    for (let i = 0; i < 8; i++)
      rays += `<rect x="-3.2" y="${-(r + 25)}" width="6.4" height="${14}" rx="3.2" transform="rotate(${i * 45})" fill="#ffc83d"/>`;
    return `<g transform="translate(${cx} ${cy})"><g class="rays">${rays}</g>` +
      `<g class="sunpulse"><circle r="${r + 7}" fill="#ffd45a" opacity=".28"/><circle r="${r}" fill="url(#ig-sun)"/></g></g>`;
  };

  const star = (x, y, s, dl) =>
    `<path class="tw" style="--dl:${dl}s;--t:${2 + (dl % 2)}s" transform="translate(${x} ${y}) scale(${s})" d="M0-5C.6-1.5 1.5-.6 5 0 1.5.6.6 1.5 0 5-.6 1.5-1.5.6-5 0-1.5-.6-.6-1.5 0-5Z" fill="#fff6c8"/>`;

  const moon = (cx, cy, r, withStars = true) => {
    const id = 'mk' + ++uid;
    return `<g transform="translate(${cx} ${cy})">` +
      `<mask id="${id}"><rect x="-60" y="-60" width="120" height="120" fill="#fff"/><circle cx="${r * 0.62}" cy="${-r * 0.28}" r="${r * 0.86}" fill="#000"/></mask>` +
      `<circle class="moonglow" r="${r + 9}" fill="#cfd8ff" opacity=".18"/>` +
      `<circle r="${r}" fill="url(#ig-moon)" mask="url(#${id})"/></g>` +
      (withStars ? star(92, 26, 1.1, 0) + star(24, 28, .8, 1) + star(98, 66, .7, 2) : '');
  };

  const dropPath = 'M0-7C3-2 4.5 0 4.5 2.4A4.5 4.5 0 1 1-4.5 2.4C-4.5 0-3-2 0-7Z';
  const drops = (list, scale = 1) => list.map(([x, y, dl, t]) =>
    `<g transform="translate(${x} ${y}) scale(${scale})"><g class="drop" style="--dl:${dl}s;--t:${t || 1.4}s"><path d="${dropPath}" fill="url(#ig-drop)"/></g></g>`).join('');

  const flakes = (list) => list.map(([x, y, dl, t]) =>
    `<g transform="translate(${x} ${y})"><g class="flake" style="--dl:${dl}s;--t:${t || 4}s">` +
    `<circle r="3.6" fill="#fff"/><path d="M-6 0H6M0-6V6M-4.2-4.2L4.2 4.2M4.2-4.2L-4.2 4.2" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".85"/></g></g>`).join('');

  const bolt = (x, y, s) =>
    `<g transform="translate(${x} ${y}) scale(${s})"><g class="bolt"><path d="M8 0L-10 26H-1L-8 46L16 16H6Z" fill="url(#ig-bolt)" stroke="#ffe27a" stroke-width="1" stroke-linejoin="round"/></g></g>`;

  const fogLines = () =>
    [[24, 82, 72, 0, 6], [14, 94, 84, 1.2, 7.5], [30, 106, 56, .6, 5.5]].map(([x, y, w, dl, t]) =>
      `<rect class="fogline" style="--dl:${dl}s;--t:${t}s" x="${x}" y="${y}" width="${w}" height="6.5" rx="3.25" fill="#e8eef7" opacity=".92"/>`).join('');

  /**
   * kind: clear | mostly | partly | cloudy | fog | drizzle | rain | heavy | snow | thunder
   * night: Nacht-Variante (Mond statt Sonne)
   */
  function icon(kind, night) {
    let body = '';
    switch (kind) {
      case 'clear':
        body = night ? moon(60, 62, 30) : sun(60, 60, 25);
        break;
      case 'mostly':
        body = (night ? moon(52, 52, 25) : sun(50, 50, 22)) + cloud(44, 62, .62, 'ig-cloud', 'cl-a');
        break;
      case 'partly':
        body = (night ? moon(46, 44, 24, false) + star(98, 24, 1, 0) + star(104, 52, .7, 1) : sun(44, 44, 21)) +
          cloud(18, 40, 1.0, 'ig-cloud', 'cl-a');
        break;
      case 'cloudy':
        body = cloud(40, 14, .72, 'ig-cloud-m', 'cl-b') + cloud(8, 34, 1.08, 'ig-cloud', 'cl-a');
        break;
      case 'fog':
        body = cloud(12, 14, 1.0, 'ig-cloud-m', 'cl-a') + fogLines();
        break;
      case 'drizzle':
        body = cloud(10, 12, 1.0, 'ig-cloud-m', 'cl-a') +
          drops([[44, 78, 0, 1.8], [64, 80, .6, 1.8], [84, 78, 1.1, 1.8]], .72);
        break;
      case 'rain':
        body = cloud(10, 10, 1.0, 'ig-cloud-d', 'cl-a') +
          drops([[40, 76, 0], [62, 78, .5], [84, 76, .95]]);
        break;
      case 'heavy':
        body = cloud(10, 8, 1.0, 'ig-cloud-d', 'cl-a') +
          drops([[34, 74, 0, 1.1], [52, 76, .35, 1.1], [70, 74, .7, 1.1], [88, 76, .15, 1.1], [43, 90, .55, 1.1], [79, 90, .9, 1.1]], 1);
        break;
      case 'snow':
        body = cloud(10, 10, 1.0, 'ig-cloud-m', 'cl-a') +
          flakes([[40, 78, 0, 4], [62, 80, 1.3, 4.4], [84, 78, 2.4, 3.8]]);
        break;
      case 'thunder':
        body = cloud(10, 8, 1.0, 'ig-cloud-d', 'cl-a') + bolt(58, 66, .95) +
          drops([[34, 80, 0, 1.2], [88, 82, .6, 1.2]], .85);
        break;
      default:
        body = cloud(10, 24, 1.0, 'ig-cloud', 'cl-a');
    }
    return `<svg class="ic" viewBox="0 0 120 120" aria-hidden="true">${body}</svg>`;
  }

  /* kleine Linien-Icons für die Kennzahlen */
  const line = (inner) => `<svg viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="ic">${inner}</svg>`;
  const statIcons = {
    wind: line('<path class="wind1" d="M6 17h24a5 5 0 1 0-5-5"/><path class="wind2" d="M6 26h32a5 5 0 1 1-5 5"/><path class="wind3" d="M6 35h16a4 4 0 1 1-4 4"/>'),
    humidity: line('<path d="M24 5C24 5 11 19.5 11 29a13 13 0 0 0 26 0C37 19.5 24 5 24 5z"/><g clip-path="url(#hclip)"><path class="wave" d="M6 30q4.5-4 9 0t9 0 9 0 9 0 9 0 9 0v20H6z" fill="#8ec9ff" stroke="none" opacity=".75"/></g><defs><clipPath id="hclip"><path d="M24 5C24 5 11 19.5 11 29a13 13 0 0 0 26 0C37 19.5 24 5 24 5z"/></clipPath></defs>'),
    rain: line('<path d="M14 28a8 8 0 0 1-1-15.9 11 11 0 0 1 21 2.4A6.5 6.5 0 0 1 34 28z"/><path d="M17 34l-2 6M25 34l-2 6M33 34l-2 6" stroke="#8ec9ff"/>'),
  };

  window.WX = { icon, statIcons };
})();
