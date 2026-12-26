/* Wettermonitor – Passwortabfrage (nur eingebunden, wenn WM_PASSWORD gesetzt ist).
   Fängt geschützte Anfragen ab (Antwort 401 mit auth:"admin"), fragt das Passwort ab
   und wiederholt die Anfrage danach automatisch. */
(function () {
  if (!window.WM_AUTH || window.WMAuth) return;
  const T = (s) => (window.WM_T ? window.WM_T(s) : s);
  const of = window.fetch.bind(window);
  let ok = null, pending = null;

  function css() {
    if (document.getElementById('wm-auth-css')) return;
    const st = document.createElement('style'); st.id = 'wm-auth-css';
    st.textContent = `
#wm-auth{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(5,10,20,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);font:16px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;font-size:clamp(15px,1.6vmin,22px);color:#eef3fb}
#wm-auth form{width:min(26em,90vw);padding:1.6em 1.6em 1.3em;border-radius:1.1em;background:linear-gradient(160deg,#1c2a44,#111a2c);box-shadow:0 1.5em 4em rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,255,255,.08)}
#wm-auth h3{margin:0 0 .3em;font-size:1.3em;display:flex;align-items:center;gap:.5em}
#wm-auth p{margin:0 0 1em;opacity:.75;font-size:.92em}
#wm-auth input[type=password]{box-sizing:border-box;width:100%;padding:.7em .85em;border-radius:.6em;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;font:inherit;outline:none}
#wm-auth input[type=password]:focus{border-color:#7cc4ff;box-shadow:0 0 0 3px rgba(124,196,255,.25)}
#wm-auth label{display:flex;align-items:center;gap:.5em;margin:.85em 0 0;font-size:.9em;opacity:.85;cursor:pointer}
#wm-auth label input{width:1.1em;height:1.1em;accent-color:#7cc4ff}
#wm-auth .err{min-height:1.3em;margin:.6em 0 0;color:#ff8a8a;font-size:.88em}
#wm-auth .btns{display:flex;gap:.6em;justify-content:flex-end;margin-top:.8em}
#wm-auth button{padding:.6em 1.2em;border-radius:.6em;border:0;font:inherit;cursor:pointer;color:inherit;background:rgba(255,255,255,.1)}
#wm-auth button.go{background:#3d8bfd;color:#fff;font-weight:600}
#wm-auth button:disabled{opacity:.5}`;
    document.head.appendChild(st);
  }

  /* Dialog anzeigen; liefert true (freigegeben) oder false (abgebrochen) */
  function prompt() {
    if (pending) return pending;
    pending = new Promise((resolve) => {
      css();
      const d = document.createElement('div'); d.id = 'wm-auth';
      d.innerHTML = `<form autocomplete="off"><h3><svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>${T('Passwort erforderlich')}</h3>
<p>${T('Einstellungen und Smart-Home-Steuerung sind geschützt.')}</p>
<input type="password" name="pw" placeholder="${T('Passwort')}" autocomplete="current-password">
<label><input type="checkbox" name="rem" checked>${T('Auf diesem Gerät merken')}</label>
<div class="err"></div>
<div class="btns"><button type="button" class="no">${T('Abbrechen')}</button><button type="submit" class="go">${T('Entsperren')}</button></div></form>`;
      document.body.appendChild(d);
      const f = d.querySelector('form'), pw = f.pw, err = d.querySelector('.err'), go = d.querySelector('.go');
      const done = (v) => { d.remove(); pending = null; resolve(v); };
      setTimeout(() => pw.focus(), 30);
      d.querySelector('.no').onclick = () => done(false);
      d.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(false); e.stopPropagation(); });
      d.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === d) done(false); });
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!pw.value) return;
        go.disabled = true; err.textContent = '';
        try {
          const r = await of('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw.value, remember: f.rem.checked }) });
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.ok) { ok = true; if (window.WM_LOCKED) { window.WM_LOCKED = 0; document.dispatchEvent(new Event('wm:auth')); } return done(true); }
          err.textContent = T(r.status === 429 ? 'Zu viele Versuche – bitte später erneut versuchen.' : 'Falsches Passwort'); pw.select();
        } catch (x) { err.textContent = T('Server nicht erreichbar'); }
        go.disabled = false;
      };
    });
    return pending;
  }

  /* Prüfen, ob dieser Browser schon freigegeben ist – sonst fragen */
  async function ensure() {
    if (ok) return true;
    try { const j = await (await of('/api/auth', { cache: 'no-store' })).json(); if (j.ok || !j.required) { ok = true; return true; } } catch (e) { /* weiter */ }
    return prompt();
  }

  async function logout() {
    ok = false;
    try { await of('/api/auth/logout', { method: 'POST' }); } catch (e) { /* ignorieren */ }
    if (window.WM_VISITOR) location.href = '/' + location.search.replace(/([?&])login=[^&]*&?/, '$1').replace(/[?&]$/, '');   // Besuchermodus: private Seiten wieder ausblenden
  }
  // /admin bzw. ?login=/seite: Passwort abfragen, danach zur gewünschten Seite
  (function () {
    const q = new URLSearchParams(location.search), nx = q.get('login');
    if (nx === null) return;
    const go = () => ensure().then((v) => {
      q.delete('login'); const rest = q.toString() ? '?' + q.toString() : '';
      if (v && nx && nx !== '/' && /^\/[a-z]+$/.test(nx)) location.href = nx + rest;
      else history.replaceState(null, '', location.pathname + rest);
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  })();

  window.fetch = async function (input, init) {
    const r = await of(input, init);
    if (r.status !== 401) return r;
    let j = null;
    try { j = await r.clone().json(); } catch (e) { return r; }
    if (!j || j.auth !== 'admin') return r;
    ok = false;
    if (!(await prompt())) return r;
    return of(input, init);           // nach der Freigabe einmal wiederholen
  };

  window.WMAuth = { ensure, logout, required: true };
})();
