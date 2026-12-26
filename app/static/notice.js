/* Wettermonitor – Meldungen oben auf jeder Seite (z. B. „Fenster geöffnet“ / „Fenster geschlossen“, Türklingel, Gerät fertig).
   Der Server sammelt die Ereignisse (hub.py), jede geöffnete Seite fragt sie alle 3 Sekunden ab. */
(function () {
  if ((function () { if (window.self === window.top) return false; try { return window.top.location.origin === location.origin; } catch (e) { return false; } })()) return;
  const host = document.getElementById('stage') || document.body;
  const box = document.createElement('div'); box.id = 'notices'; box.setAttribute('aria-live', 'assertive'); host.appendChild(box);
  const ICONS = {
    'window-open': '<path d="M4 3h16v18H4z"/><path d="M12 3v18M4 12h16"/><path d="M15 12l5-3" />',
    'window-closed': '<path d="M4 3h16v18H4z"/><path d="M12 3v18M4 12h16"/>',
    door: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    done: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    note: '<path d="M4 4h16v12H9l-5 4z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'
  };
  let after = -1, seen = new Set();
  function show(n) {
    if (seen.has(n.id)) return; seen.add(n.id);
    const el = document.createElement('div'); el.className = 'notice'; el.style.setProperty('--c', n.color || '#7cc4ff');
    const ic = '<span class="n-ic"><svg viewBox="0 0 24 24" width="62" height="62" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[n.kind] || ICONS.info) + '</svg></span>';
    const img = n.img ? '<img class="n-img" alt="" src="' + n.img + '">' : '';
    const t = document.createElement('span'); t.className = 'n-tx';
    const a = document.createElement('b'); a.textContent = n.title; const b = document.createElement('i'); b.textContent = n.text || '';
    t.append(a, b); el.innerHTML = ic + img; el.insertBefore(t, el.querySelector('.n-img'));
    el.addEventListener('click', () => close(el));
    box.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => close(el), (n.sec || 8) * 1000);
    return el;
  }
  function close(el) { el.classList.remove('on'); setTimeout(() => el.remove(), 600); }
  async function poll() {
    try {
      const r = await fetch('/api/notices?after=' + after, { cache: 'no-store' }); const j = await r.json();
      if (after < 0) { after = j.latest; }
      else {
        after = Math.max(after, j.latest);
        j.items.forEach((n) => { if (show(n) && j.voice && n.say && window.Voice) Voice.say(n.say, 'notice-' + n.id, 0); });
      }
    } catch (e) { /* Server kurz weg */ }
  }
  poll(); setInterval(() => { if (!document.hidden) poll(); }, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  window.Notice = { show: (title, text, kind, color, sec) => show({ id: 'l' + Date.now() + Math.random(), kind: kind || 'info', title, text, color, sec }) };
})();
