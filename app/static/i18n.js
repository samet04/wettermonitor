/* Wettermonitor – Übersetzung der Oberfläche (zur Laufzeit).
 * Der Server bindet dieses Skript nur ein, wenn eine andere Sprache als Deutsch
 * eingestellt ist, und liefert vorher window.WM_LANG und window.WM_I18N (Deutsch → Zielsprache).
 * Übersetzt werden Textknoten und die Attribute title/placeholder/aria-label/alt,
 * auch alles, was die Seite später nachlädt (MutationObserver).
 */
(function () {
  'use strict';
  var LANG = window.WM_LANG || 'de';
  var DICT = window.WM_I18N || {};
  if (LANG === 'de') return;

  /* ── Datums- und Zahlenformate auf die Zielsprache umstellen ── */
  var LOC = LANG === 'en' ? 'en-GB' : LANG;
  var mapLoc = function (l) {
    if (l == null) return LOC;
    if (typeof l === 'string') return /^de\b/i.test(l) ? LOC : l;
    if (Array.isArray(l)) return l.map(mapLoc);
    return l;
  };
  try {
    var D = Date.prototype;
    ['toLocaleDateString', 'toLocaleTimeString', 'toLocaleString'].forEach(function (k) {
      var o = D[k];
      D[k] = function (l, opt) { return o.call(this, mapLoc(l), opt); };
    });
    var nl = Number.prototype.toLocaleString;
    Number.prototype.toLocaleString = function (l, opt) { return nl.call(this, mapLoc(l), opt); };
    ['DateTimeFormat', 'NumberFormat', 'RelativeTimeFormat', 'PluralRules'].forEach(function (k) {
      var O = Intl[k];
      if (!O) return;
      var W = function (l, opt) { return new O(mapLoc(l), opt); };
      W.prototype = O.prototype;
      W.supportedLocalesOf = O.supportedLocalesOf;
      Intl[k] = W;
    });
  } catch (e) { /* ältere Browser: Formate bleiben deutsch */ }

  /* ── Wörterbuch vorbereiten ── */
  var exact = Object.create(null);
  var keys = [];
  Object.keys(DICT).forEach(function (k) {
    var v = DICT[k];
    if (typeof v !== 'string' || !k.trim()) return;
    exact[k.trim()] = v;
    if (/[A-Za-zÄÖÜäöüß]/.test(k)) keys.push(k);
  });
  keys.sort(function (a, b) { return b.length - a.length; });
  var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  var L = 'A-Za-zÄÖÜäöüßÀ-ÿ';
  var parts = keys.map(function (k) {
    var p = esc(k);
    if (new RegExp('^[' + L + '0-9]').test(k)) p = '(?<![' + L + '0-9])' + p;
    if (new RegExp('[' + L + ']$').test(k)) p = p + '(?![' + L + '])';
    return p;
  });
  var RX = null;
  try { RX = parts.length ? new RegExp(parts.join('|'), 'g') : null; } catch (e) { RX = null; }

  var cache = new Map();
  var outs = new Set();   // bereits übersetzte Texte nicht noch einmal übersetzen
  var HAS_WORD = /[A-Za-zÄÖÜäöüß]{2,}/;
  function tr(s) {
    if (!s || !HAS_WORD.test(s) || outs.has(s)) return s;
    var c = cache.get(s);
    if (c !== undefined) return c;
    s = s.replace(/\bvor (\d+)\s?(?:Min\.?|min)(?![A-Za-z])/g, '$1 min ago').replace(/\bvor (\d+)\s?(?:Std\.?|h)(?![A-Za-z])/g, '$1 h ago')
      .replace(/\bvor (\d+) Tagen\b/g, '$1 days ago')
      .replace(/\bNoch (.+?) Sonne\b/g, '$1 of sun left')
      .replace(/\baus (NNE|N|NO|NE|O|E|SO|SE|S|SW|W|NW)\b/g, function (m, d) { return 'from ' + ({ NO: 'NE', O: 'E', SO: 'SE' }[d] || d); });
    var t = s.trim(), out;
    if (exact[t] !== undefined) {
      out = s.replace(t, exact[t]);
    } else if (RX) {
      var blank = false;
      out = s.replace(RX, function (m) {
        var v = exact[m.trim()];
        if (v === undefined) v = DICT[m];
        if (v === '') blank = true;
        return v === undefined ? m : v;
      });
      if (blank) out = out.replace(/ {2,}/g, ' ').replace(/ ([).,:;])/g, '$1');
    } else out = s;
    if (cache.size > 5000) { cache.clear(); outs.clear(); }
    cache.set(s, out);
    if (out !== s) outs.add(out);
    return out;
  }
  window.WM_T = tr;   // für Skripte, die Text selbst übersetzen wollen (z. B. Sprachansage)

  /* ── Was nicht übersetzt wird: Inhalte der Nutzer (Nachrichten, Termine, Listen, Ortsnamen …) ── */
  var SKIP_UP = 'script,style,textarea,code,pre,[data-noi18n],.nw,.ag-ev>span,.li,.hnote,.mus,.fb';
  var SKIP_DIRECT = '.res2 .nm,.loc-item .nm,[data-loc],[data-add],#loc-name,.loc-name';
  var done = new WeakMap();
  var ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];

  function skip(el) {
    if (!el || el.nodeType !== 1) return true;
    try { return el.matches(SKIP_DIRECT) || !!el.closest(SKIP_UP); } catch (e) { return false; }
  }
  function doText(n) {
    var v = n.nodeValue;
    if (!v || done.get(n) === v || skip(n.parentNode)) return;
    var o = tr(v);
    if (o !== v) n.nodeValue = o;
    done.set(n, o);
  }
  function doAttrs(el) {
    if (!el || el.nodeType !== 1) return;
    try { if (el.closest(SKIP_UP)) return; } catch (e) { /* */ }
    for (var i = 0; i < ATTRS.length; i++) {
      var a = el.getAttribute(ATTRS[i]);
      if (a) { var o = tr(a); if (o !== a) el.setAttribute(ATTRS[i], o); }
    }
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) {
      var ov = tr(el.value); if (ov !== el.value) el.value = ov;
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (root.closest && root.closest(SKIP_UP)) return; doAttrs(root); }
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) {
        if (n.nodeType === 1) {
          try { if (n.matches(SKIP_UP)) return NodeFilter.FILTER_REJECT; } catch (e) { /* */ }
          doAttrs(n);
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var n;
    while ((n = w.nextNode())) doText(n);
  }

  function title() { if (document.title) { var t = tr(document.title); if (t !== document.title) document.title = t; } }

  var mo = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttrs(m.target);
      else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
    }
  });
  function start() {
    title();
    walk(document.body || document.documentElement);
    mo.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS
    });
    var t = document.querySelector('title');
    if (t) new MutationObserver(title).observe(t, { childList: true, characterData: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
