/* Wettermonitor – Sprachansage (optional). Nutzt die Sprachausgabe des Browsers (Chromium) und einen kurzen Ton.
   Am Raspberry Pi braucht das: sudo apt install speech-dispatcher espeak-ng  und Chromium mit --autoplay-policy=no-user-gesture-required. */
(function () {
  const last = {};
  let ctx = null;
  function chime() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      [[880, 0], [660, 0.22]].forEach(([f, t]) => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.4);
        o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.45);
      });
    } catch (e) { /* ohne Ton weitermachen */ }
  }
  function say(text, key, gapMs) {
    try {
      const k = key || text, now = Date.now();
      if (last[k] && now - last[k] < (gapMs || 600e3)) return false;
      last[k] = now; chime();
      if (!('speechSynthesis' in window)) return false;
      const en = window.WM_LANG === 'en';
      if (window.WM_T) text = window.WM_T(text);
      const u = new SpeechSynthesisUtterance(text); u.lang = en ? 'en-GB' : 'de-DE'; u.rate = 0.95;
      const v = speechSynthesis.getVoices().find((x) => (en ? /^en/i : /^de/i).test(x.lang)); if (v) u.voice = v;
      setTimeout(() => { try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* ignorieren */ } }, 600);
      return true;
    } catch (e) { return false; }
  }
  window.Voice = { say, test: () => say('Sprachansage des Wettermonitors funktioniert.', 'test-' + Date.now(), 0) };
})();
