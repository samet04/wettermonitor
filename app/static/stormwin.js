/* Wettermonitor – Gewitter-Fenster: blendet nach einer Gewitterwarnung den Gewitter-Monitor (Radar, Blitze, Zellen, Entfernungsringe) ein. */
(function () {
  const stage = document.getElementById('stage'); if (!stage || (function () { if (window.self === window.top) return false; try { return window.top.location.origin === location.origin; } catch (e) { return false; } })()) return;
  let el = null, timer = null, isOpen = false, anim = null;
  function build() {
    el = document.createElement('div'); el.id = 'stormwin'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Gewitter-Monitor');
    el.innerHTML = '<div class="sw-box glass"><div class="sw-head"><span class="sw-t">⛈ Gewitter-Monitor</span><small>Radar · Blitze · Zellen · Ringe 25 / 50 / 100 km</small><button class="sw-x" type="button">Schließen ✕</button></div>' +
      '<div class="sw-fr"><iframe title="Gewitter-Monitor" allow="fullscreen"></iframe></div><div class="sw-bar"></div></div>';
    stage.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.sw-x')) close(true); });
  }
  function secs() { const s = window.WXApp && WXApp.shared && WXApp.shared.stormwin; return Math.max(10, Math.min(600, (s && +s.sec) || 60)); }
  function open(ms) {
    if (!el) build();
    ms = ms || secs() * 1000; clearTimeout(timer);
    const box = el.querySelector('.sw-box'), bar = el.querySelector('.sw-bar'), fr = el.querySelector('iframe');
    if (!isOpen) {
      const L = window.WXApp && WXApp.shared && WXApp.shared.stormwin && WXApp.shared.stormwin.layers;
      fr.src = '/radar?embed=1&mode=storm' + (Array.isArray(L) ? '&layers=' + encodeURIComponent(L.join(',')) : '') + (WXApp.shared.stormwin.rings === false ? '&rings=0' : '');
      el.hidden = false; isOpen = true;
      if (window.LiquidTheme) LiquidTheme.refresh();
      if (anim) anim.cancel();
      anim = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-out' });
      box.animate([{ opacity: 0, transform: 'translateY(40px) scale(.93)' }, { opacity: 1, transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.2,.85,.2,1)' });
    }
    bar.getAnimations().forEach((a) => a.cancel());
    bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms, easing: 'linear', fill: 'forwards' });
    timer = setTimeout(() => close(true), ms);
  }
  function close(animate) {
    if (!isOpen) return; isOpen = false; clearTimeout(timer);
    const box = el.querySelector('.sw-box'), done = () => { el.hidden = true; el.querySelector('iframe').src = 'about:blank'; };
    if (!animate) { done(); return; }
    box.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(30px) scale(.95)' }], { duration: 420, easing: 'cubic-bezier(.6,0,.4,1)', fill: 'forwards' });
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 440, easing: 'ease-in', fill: 'forwards' }).onfinish = done;
  }
  window.StormWin = { open, close, isOpen: () => isOpen };
})();
