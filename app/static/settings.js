/* Wettermonitor – Einstellungsmenü (Seitenleiste mit Kategorien, Schalter, Auswahl) */
(function () {
  const tl = (c) => (window.U && U.imp ? Math.round(c * 9 / 5 + 32) + ' °F' : c + ' °C');   // Grenzwert als Text (intern immer °C)
  const A = window.WXApp, $ = (s) => document.querySelector(s);
  const esc = A.esc, sh = A.shared, prefs = A.prefs;
  const J = (v) => esc(JSON.stringify(v));
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const getp = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), sh);

  function setp(path, val) {
    const [k, ...rest] = path.split('.');
    if (k === 'units' && !rest.length) {        // US-Einheiten: Wind passend mit umstellen (mph ↔ km/h)
      const w = sh.wind, nw = val === 'imperial' && w === 'kmh' ? 'mph' : val === 'metric' && (w === 'mph' || w === 'kn') ? 'kmh' : w;
      return A.pushShared(nw !== w ? { units: val, wind: nw } : { units: val });
    }
    if (!rest.length) return A.pushShared({ [k]: val });
    const obj = JSON.parse(JSON.stringify(sh[k])); obj[rest[0]] = val;
    return A.pushShared({ [k]: obj });
  }

  /* ───────── Bausteine ───────── */
  const row = (label, sub, ctrl, show) => `<div class="row"${show ? ` data-show="${show}"` : ''}><div class="rl"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div>${ctrl}</div>`;
  const sw = (path, label, sub, show) => row(label, sub, `<button class="sw" type="button" role="switch" data-path="${path}" aria-checked="${!!getp(path)}"><i></i></button>`, show);
  const seg = (attr, key, cur, opts) => `<div class="seg" ${attr}="${key}">${opts.map(([v, l]) => `<button type="button" data-v="${J(v)}" class="${eq(cur, v) ? 'act' : ''}">${l}</button>`).join('')}</div>`;
  const segRow = (path, label, sub, opts, show) => row(label, sub, seg('data-path', path, getp(path), opts), show);
  const hours = (path, cur) => `<select class="sel" data-path="${path}">${Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === cur ? ' selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select>`;
  const PANEL_NAMES = { radar: 'Regenradar', days: 'Weitere Tage', hours: 'Nächste 24 Stunden', week: 'Wochenübersicht', sky: 'Himmel & Umwelt', tips: 'Tipps & Raumluft', home: 'Alltag & Zuhause', nws: 'NWS-Vorhersage (USA)' };

  const SWL = [['Satellit', [['SatKonv', 'Konvektion'], ['SatIR', 'Infrarot'], ['SatWolken', 'Wolkentyp'], ['SatRegen', 'Regenrate'], ['SatKIdx', 'Labilität'], ['SatRDT', 'Gewitter-Zellen'], ['SatBlitz', 'Blitze (Sat.)']]],
    ['Radar', [['Niederschlagsradar', 'Niederschlag'], ['RadarRV', 'Radar RV'], ['WN-Produkt', 'WN-Produkt']]],
    ['Blitze & Zellen', [['Blitzdichte', 'Blitzdichte'], ['FlashArea', 'Blitzfläche'], ['FlashGeo', 'Blitze (Geo)'], ['Gewittercluster', 'Gewittercluster'], ['Stormtracking', 'Zugbahnen']]],
    ['Warnungen', [['Autowarn', 'Autowarn'], ['NCEW', 'Nowcast-Warnung'], ['Warnungen', 'Warnungen']]]];
  const SW_DEF = ['Niederschlagsradar', 'Blitzdichte', 'Gewittercluster', 'Stormtracking'];
  const swSel = () => (Array.isArray(sh.stormwin && sh.stormwin.layers) ? sh.stormwin.layers : SW_DEF);

  /* ───────── Kategorien ───────── */
  const H3 = (t, first) => `<h3${first ? '' : ' style="margin-top:34px"'}>${t}</h3>`;
  const panelRow = (p, sub) => row(PANEL_NAMES[p], sub || '', `<button class="sw" type="button" role="switch" data-panel="${p}" aria-checked="${sh.panels.includes(p)}"><i></i></button>`);
  const nest = (show, html) => `<div class="nest" data-show="${show}">${html}</div>`;
  const TABS = [
    { id: 'loc', label: 'Orte', icon: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.6"/>', html: () => `
      ${H3('Orte', 1)}
      <div class="loclist" id="loclist"></div>
      <input class="search" id="q" type="search" placeholder="Stadt oder Postleitzahl suchen" autocomplete="off" spellcheck="false">
      <div class="results" id="results"></div>
      ${sw('rotateLoc', 'Orte im Wechsel anzeigen', 'Wechselt automatisch zwischen Hauptort und zusätzlichen Orten.', 'locs')}
      ${segRow('rotateLocSec', 'Wechsel alle', '', [[30, '30 s'], [60, '1 Min.'], [120, '2 Min.'], [300, '5 Min.']], 'locs')}
      ${H3('Kartenregion')}
      ${segRow('region', 'Radar & Karten', 'Europa: DWD und EUMETSAT. Amerika: NOAA (MRMS, GOES, NWS-Warnungen), NEXRAD und NASA. Automatisch richtet sich nach dem Hauptort. Radar und Warnungen auf der Hauptseite wählen die Quelle immer passend zum angezeigten Ort.', [['auto', 'Automatisch'], ['eu', 'Europa'], ['us', 'Amerika']])}` },
    { id: 'view', label: 'Anzeige & Design', icon: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8M12 18v3"/>', html: () => `
      ${H3('Sprache & Einheiten', 1)}
      ${segRow('lang', 'Sprache', 'Gilt für alle Displays, die Seite lädt danach neu.', [['de', 'Deutsch'], ['en', 'English']])}
      ${segRow('units', 'Einheiten', 'Temperatur, Regenmenge und Entfernungen. Die Seite lädt danach neu.', [['metric', 'Metrisch (°C, mm)'], ['imperial', 'US (°F, in)']])}
      ${segRow('wind', 'Windeinheit', '', [['kmh', 'km/h'], ['ms', 'm/s'], ['bft', 'Beaufort'], ['mph', 'mph'], ['kn', 'Knoten']])}
      ${H3('Design (nur dieses Gerät)')}
      ${row('Design', 'Standard: bunter Himmel · Liquid Glass: Glas mit Randlicht · Graphit: ruhig und dunkel · Dramatisch: Gewitterhimmel, große zarte Schrift.', seg('data-local', 'theme', prefs.theme, [['standard', 'Standard'], ['liquid', 'Liquid Glass'], ['graphite', 'Graphit'], ['dramatic', 'Dramatisch']]))}
      ${row('Leistung', '<span id="perf-hint"></span>', seg('data-local', 'perf', prefs.perf, [['high', 'Hoch'], ['mid', 'Ausgewogen'], ['low', 'Sparsam'], ['min', 'Minimal']]))}
      ${H3('Bedienung & Effekte')}
      ${sw('season', 'Jahreszeiten-Deko', 'Fallendes Laub im Herbst, Schnee im Winter, Blüten im April (wird bei „Sparsam“ reduziert, bei „Minimal“ abgeschaltet).')}
      ${sw('gestures', 'Wischen wechselt die Anzeige', 'Bei Touchbildschirm oder Maus: nach links oder rechts wischen.')}` },
    { id: 'main', label: 'Wetterseite', icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', html: () => `
      ${H3('Ansicht', 1)}
      ${segRow('view', 'Ansicht', 'Fokus zeigt nur das aktuelle Wetter (Taste F).', [['standard', 'Standard'], ['focus', 'Fokus']])}
      ${H3('Rechte Spalte')}
      <div class="hint-top">Sind mehrere Anzeigen an, wechseln sie automatisch. Unter einigen Anzeigen kannst du die einzelnen Karten wählen.</div>
      ${segRow('rotateSec', 'Wechsel alle', 'Der Knopf oben (oder Taste R) schaltet von Hand weiter.', [[15, '15 s'], [30, '30 s'], [60, '1 Min.'], [120, '2 Min.']], 'multi')}
      ${panelRow('radar')}${panelRow('days')}${panelRow('hours')}${panelRow('week')}
      ${panelRow('sky')}
      ${nest('panel:sky', `
        ${sw('extras.sun', 'Sonnenbogen', 'Auf- und Untergang, verbleibendes Tageslicht.')}
        ${sw('extras.moon', 'Mondphase')}
        ${sw('extras.uv', 'UV-Index')}
        ${sw('extras.air', 'Luftqualität', 'Europäischer Luftqualitätsindex und Feinstaub (Open-Meteo, CAMS).')}
        ${sw('extras.pollen', 'Pollenflug', 'Erle, Birke, Gräser, Beifuß, Ambrosia, Olive – nur in der jeweiligen Saison (Open-Meteo, CAMS).')}
        ${sw('extras.flood', 'Pegelstand', 'Nächste Messstelle im Umkreis von 30 km (PEGELONLINE) – sinnvoll, wenn du an einem Fluss wohnst.')}`)}
      ${panelRow('tips')}
      ${nest('panel:tips', `
        ${sw('extras.activity', 'Joggen, Wäsche, Garten', 'Bestes Zeitfenster zum Laufen/Radfahren, für Wäsche draußen und Hinweis zum Gießen.')}
        ${sw('extras.solar', 'Sonnenstunden', 'Sonnenscheindauer der nächsten Tage und Tipp für Waschmaschine/Spülmaschine (bei Solaranlage).')}
        ${sw('extras.rainhist', 'Niederschlag', 'Regen der letzten 7 und der nächsten 7 Tage sowie die Werte der letzten 24 Stunden.')}
        <div class="hint-top">Die Raumluft-Karte steuerst du unter „Raumluft &amp; Fenster“.</div>`)}
      ${panelRow('home')}
      ${nest('panel:home', `
        ${sw('extras.dry', 'Wäsche-Trockenindex', 'Index von 0 bis 100 aus Luftfeuchte, Wind, Sonne und Regen – mit bester Zeit zum Aufhängen.')}
        ${sw('extras.muggy', 'Luftgefühl (Schwüle)', 'Taupunkt und gefühlte Temperatur.')}
        ${sw('extras.stars', 'Sternenhimmel', 'Wie klar ist es heute Nacht (Wolken und Mondlicht)?')}
        ${sw('extras.heating', 'Heizungs-Tipp', 'Heute gegen morgen: wärmer, kälter oder normal.')}
        ${sw('extras.chronik', 'Chronik &amp; Rekorde', 'Tagesrekorde, Mittel seit 2010 und Regen der letzten 30 Tage (Open-Meteo-Archiv).')}
        ${sw('extras.home', 'Zuhause-Kacheln', 'Frei gewählte Home-Assistant-Werte, z. B. Stromverbrauch und Solarertrag (Auswahl unter „Home Assistant“).')}`)}
      ${panelRow('nws', 'Nur für Orte in den USA: Messwerte der nächsten NWS-Station, offizielle Textvorhersage, Unwetter-Ausblick des Storm Prediction Center und die „Forecast Discussion“.')}
      ${H3('Hinweise unter der Temperatur')}
      ${sw('hints.rain', 'Regenhinweis', 'z. B. „Regen in ca. 25 Min. · dauert ca. 45 Min.“ (15-Minuten-Daten von Open-Meteo).')}
      ${sw('hints.tips', 'Kleidungs- und Aktivitätstipps', 'z. B. „Jacke mitnehmen“, „Gutes Wetter zum Wäschetrocknen“, „Grillwetter“.')}
      ${sw('hints.yesterday', 'Vergleich zu gestern', 'z. B. „2,1° wärmer als gestern um diese Zeit“.')}
      ${sw('hints.heating', 'Heizungs-Tipp bei Temperatursprung', 'Meldet, wenn es morgen mindestens 5° wärmer oder kälter wird als heute.')}
      ${sw('hints.spc', 'Unwetterrisiko (USA)', 'Hinweis, wenn das Storm Prediction Center heute oder morgen ein erhöhtes Gewitterrisiko für deinen Ort meldet.')}
      ${sw('hints.compare', 'Messwert gegen Vorhersage', 'Zeigt, wie weit die Außentemperatur aus Home Assistant von der Vorhersage abweicht (nur am Hauptort).')}
      ${H3('Einblendungen')}
      ${sw('rainAlert.on', 'Große Einblendung kurz vor Regen', 'Zeigt einmal pro Regenschauer groß „Regen in ca. 10 Min.“ (14 Sekunden lang).')}
      ${segRow('rainAlert.min', 'Einblenden ab', 'Wie viele Minuten vor Regenbeginn.', [[10, '10 Min.'], [15, '15 Min.'], [20, '20 Min.'], [30, '30 Min.']], 'rain')}
      ${sw('plants.on', 'Frost- und Hitzewarnung für Pflanzen', 'Abends: „Nachtfrost – Pflanzen reinholen“. Tagsüber: „Heute 33 °C – früh gießen“.')}
      ${segRow('plants.frost', 'Frostwarnung ab', 'Tiefstwert in der Nacht.', [[0, tl(0)], [2, tl(2)], [4, tl(4)]], 'plants')}
      ${segRow('plants.heat', 'Hitzewarnung ab', 'Höchstwert des Tages.', [[28, tl(28)], [30, tl(30)], [33, tl(33)]], 'plants')}` },
    { id: 'warn', label: 'Warnungen', icon: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17v.5"/>', html: () => `
      ${H3('Warnmeldung', 1)}
      ${segRow('warnpop.sec', 'Warn-Pop-up sichtbar', 'So lange bleibt die Warnmeldung groß stehen, wenn du sie nicht schließt. Danach bleibt sie als Pille neben der Uhr.', [[15, '15 s'], [30, '30 s'], [60, '1 Min.'], [120, '2 Min.'], [300, '5 Min.']])}
      <div class="row"><div class="rl"><b>Testwarnung</b><small>Zeigt 10 Sekunden lang eine Warnung der gewählten Stufe.</small></div></div>
      <div class="seg" id="seg-test"><button type="button" data-lv="1"><i class="tdot" style="background:#ffd23f"></i>Stufe 1</button><button type="button" data-lv="2"><i class="tdot" style="background:#ff9f1c"></i>Stufe 2</button>
        <button type="button" data-lv="3"><i class="tdot" style="background:#ff453a"></i>Stufe 3</button><button type="button" data-lv="4"><i class="tdot" style="background:#bf5af2"></i>Stufe 4</button></div>
      ${H3('Gewitter-Fenster')}
      ${sw('stormwin.on', 'Gewitter-Monitor bei Gewitterwarnung', 'Nach der Warnmeldung öffnet sich der Gewitter-Monitor (Radar, Blitze, Zellen) und schließt sich von selbst wieder.')}
      ${nest('stormwin.on', `
        ${segRow('stormwin.sec', 'Anzeigedauer', '', [[30, '30 s'], [60, '1 Min.'], [120, '2 Min.'], [180, '3 Min.']])}
        ${sw('stormwin.rings', 'Entfernungsringe anzeigen', 'Gestrichelte Kreise bei 25, 50 und 100 km um deinen Ort.')}
        <div class="row"><div class="rl"><b>Angezeigte Ebenen</b><small>Diese Karten liegen im Gewitter-Fenster übereinander. Antippen zum An-/Abwählen.</small></div></div>
        <div class="swl">${SWL.map(([g, ks]) => `<div class="swl-g"><span>${g}</span>${ks.map(([k, l]) => `<button type="button" class="pill${swSel().includes(k) ? ' act' : ''}" data-swl="${k}">${l}</button>`).join('')}</div>`).join('')}</div>`)}
      <div class="acts-row"><button type="button" class="pill" id="sw-test">⛈ Gewitter-Fenster testen</button></div>` },
    { id: 'night', label: 'Nacht & Zeitplan', icon: '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>', html: () => `
      ${H3('Nachtmodus', 1)}
      ${sw('night.on', 'Nachtmodus', 'Dunkelt die Anzeige zu festen Zeiten ab. Ein Antippen weckt sie für eine Minute.')}
      ${sw('night.auto', 'Nach Sonnenuntergang', 'Statt fester Uhrzeiten: ab 30 Minuten nach Sonnenuntergang bis 20 Minuten vor Sonnenaufgang.', 'night')}
      ${row('Von', '', hours('night.from', sh.night.from), 'night-fix')}
      ${row('Bis', '', hours('night.to', sh.night.to), 'night-fix')}
      ${segRow('night.mode', 'Stärke', 'Ein Browser kann den Monitor nicht ausschalten – „Schwarz“ zeigt ein schwarzes Bild (siehe README für echtes Ausschalten am Raspberry Pi).', [['dim', 'Abdunkeln'], ['black', 'Schwarz']], 'night')}
      ${H3('Ruhezustand')}
      ${sw('idle.on', 'Uhr bei Inaktivität', 'Zeigt nach einigen Minuten ohne Berührung nur Uhrzeit, Temperatur und Wetter groß an.')}
      ${segRow('idle.min', 'Nach', '', [[2, '2 Min.'], [5, '5 Min.'], [15, '15 Min.'], [30, '30 Min.']], 'idle')}
      ${H3('Zeitplan')}
      ${sw('schedule.on', 'Anzeige nach Tageszeit wechseln', 'Zum Beispiel morgens die Stundenübersicht, tagsüber das Radar, abends die Außen-Seite.')}
      <div id="slots" data-show="sched"></div>` },
    { id: 'pages', label: 'Seiten', icon: '<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>', html: () => `
      ${H3('Seitenleiste', 1)}
      <div class="hint-top">Über die Leiste unten wechselst du zwischen den Seiten. Jede Seite lässt sich abschalten – ihre Einstellungen erscheinen direkt darunter.</div>
      ${sw('pages.dock', 'Seitenleiste unten anzeigen', 'Ganz aus = Seitenwechsel nur noch über die Handy-Fernbedienung.')}
      ${segRow('pages.hide', 'Leiste ausblenden nach', 'Ohne Berührung. Eine Berührung oder Mausbewegung blendet sie wieder ein.', [[0, 'nie'], [15, '15 Sek.'], [30, '30 Sek.'], [60, '1 Min.'], [120, '2 Min.']])}
      ${segRow('pages.back', 'Zurück zum Wetter nach', 'Wenn niemand etwas berührt.', [[0, 'nie'], [2, '2 Min.'], [5, '5 Min.'], [15, '15 Min.'], [30, '30 Min.']])}
      ${H3('Radar &amp; Karten')}
      ${sw('pages.radar', 'Seite „Radar & Karten“ anzeigen', 'Radar mit bis zu 48 Stunden Rückblick, Warnungen, Blitze, Pollen, Stormtracking, Satellit, Vorhersagekarten. Kartenregion unter „Orte“.')}
      ${H3('Städte')}
      ${sw('pages.staedte', 'Seite „Städte“ anzeigen', 'Alle deine Orte nebeneinander, 10 je Seite (bis zu 30). Erscheint, sobald unter „Orte“ mindestens ein weiterer Ort eingetragen ist.')}
      ${nest('page:staedte', segRow('pages.citySort', 'Reihenfolge', 'Eigene Reihenfolge stellst du unter „Orte“ mit ↑ ↓ ein.', [['list', 'Wie unter „Orte“'], ['az', 'Alphabetisch']]) + segRow('pages.cityCycle', 'Seiten automatisch wechseln', 'Bei mehr als 10 Orten – praktisch für Wandbildschirme.', [[0, 'Aus'], [15, '15 s'], [30, '30 s'], [60, '1 Min.']]))}
      ${H3('Zuhause')}
      ${sw('pages.zuhause', 'Seite „Zuhause“ anzeigen', 'Kalender, Einkaufsliste, To-do, Pinnwand, Küchentimer.')}
      ${nest('page:zuhause', `
        <div class="hint-top">Kalender-Links (iCal / .ics): in Google Kalender unter „Einstellungen → Kalender integrieren → Geheime Adresse im iCal-Format“, bei iCloud/Nextcloud/Outlook entsprechend „Kalender teilen/veröffentlichen“.</div>
        ${[0, 1].map((i) => `<div class="row"><div class="rl"><b>Kalender ${i + 1}</b></div><input class="txt" style="width:200px" placeholder="Name" maxlength="30" data-slot="home.cal.${i}.label" value="${esc(((sh.home.cal || [])[i] || {}).label || '')}"><input class="txt wide" placeholder="https://…/basic.ics" data-slot="home.cal.${i}.url" value="${esc(((sh.home.cal || [])[i] || {}).url || '')}"></div>`).join('')}
        ${[0, 1, 2].map((i) => `<div class="row"><div class="rl"><b>Countdown ${i + 1}</b><small>z. B. Urlaub, Geburtstag</small></div><input class="txt" style="width:240px" placeholder="Name" maxlength="30" data-slot="home.countdowns.${i}.label" value="${esc(((sh.home.countdowns || [])[i] || {}).label || '')}"><input class="txt" type="date" data-slot="home.countdowns.${i}.date" value="${esc(((sh.home.countdowns || [])[i] || {}).date || '')}"></div>`).join('')}`)}
      ${H3('Smart Home')}
      ${sw('pages.smart', 'Seite „Smart Home“ anzeigen', 'Lichter & Szenen schalten, Wer ist zuhause, Türkamera, Musik.')}
      ${nest('page:smart', `
        <div class="hint-top">Alles kommt aus Home Assistant (HA_URL und HA_TOKEN müssen gesetzt sein).</div>
        <div class="sub-h">Schalter, Szenen, Rollläden, Thermostate (bis 16)</div>
        <div id="pk-controls" data-pk="smart.controls" data-domains="light,switch,input_boolean,fan,scene,script,cover,climate" data-max="16"></div>
        <div class="sub-h">Personen</div>
        <div id="pk-people" data-pk="smart.people" data-domains="person" data-max="6"></div>
        <div class="sub-h">Geräte, die „fertig“ melden (Waschmaschine, Trockner … – Leistungssensor in Watt)</div>
        <div id="pk-appliances" data-pk="smart.appliances" data-domains="sensor" data-max="4"></div>
        <div class="row"><div class="rl"><b>Kamera</b><small>Wird auf der Smart-Home-Seite und bei Türklingel gezeigt.</small></div><select class="sel wide" data-path="smart.camera" data-str data-ents="camera"></select></div>
        <div class="row"><div class="rl"><b>Türklingel</b><small>Binärsensor oder Ereignis. Beim Klingeln erscheint oben eine Meldung mit Kamerabild.</small></div><select class="sel wide" data-path="smart.doorbell" data-str data-ents="binary_sensor,event"></select></div>
        <div class="row"><div class="rl"><b>Musik</b><small>Lautsprecher, dessen Titel angezeigt und gesteuert wird.</small></div><select class="sel wide" data-path="smart.media" data-str data-ents="media_player"></select></div>`)}
      ${H3('Information')}
      ${sw('pages.info', 'Seite „Information“ anzeigen', 'Nachrichten, Fußball, Strompreis.')}
      ${nest('page:info', `
        ${[0, 1, 2].map((i) => `<div class="row"><div class="rl"><b>Nachrichtenquelle ${i + 1}</b>${i ? '' : '<small>Leer = Tagesschau. Beliebiger RSS-Link.</small>'}</div><input class="txt" style="width:200px" placeholder="Name" maxlength="24" data-slot="info.feeds.${i}.label" value="${esc(((sh.info.feeds || [])[i] || {}).label || '')}"><input class="txt wide" placeholder="https://…/rss.xml" data-slot="info.feeds.${i}.url" value="${esc(((sh.info.feeds || [])[i] || {}).url || '')}"></div>`).join('')}
        ${segRow('info.league', 'Liga', 'Daten von OpenLigaDB.', [['bl1', '1. Bundesliga'], ['bl2', '2. Bundesliga'], ['bl3', '3. Liga']])}
        <div class="row"><div class="rl"><b>Lieblingsverein</b><small>Wird hervorgehoben, z. B. „Borussia Dortmund“.</small></div><input class="txt wide" maxlength="40" data-path="info.team" value="${esc(sh.info.team || '')}"></div>`)}
      ${H3('Technik')}
      ${sw('pages.technik', 'Seite „Technik“ anzeigen', 'Server, Docker, Netzwerk, Gäste-WLAN.')}
      ${nest('page:technik', `
        <div class="hint-top">Geräte im Netzwerk, die auf Erreichbarkeit geprüft werden (Router, Drucker, NAS …). Leer = Internet und Home Assistant.</div>
        ${[0, 1, 2, 3].map((i) => `<div class="row"><div class="rl"><b>Gerät ${i + 1}</b></div><input class="txt" style="width:200px" placeholder="Name" maxlength="24" data-slot="tech.hosts.${i}.label" value="${esc(((sh.tech.hosts || [])[i] || {}).label || '')}"><input class="txt" style="width:230px" placeholder="192.168.1.1" data-slot="tech.hosts.${i}.host" value="${esc(((sh.tech.hosts || [])[i] || {}).host || '')}"><input class="txt" style="width:100px" type="number" min="1" max="65535" data-slot="tech.hosts.${i}.port" value="${esc(String(((sh.tech.hosts || [])[i] || {}).port || 443))}"></div>`).join('')}
        <div class="hint-top">Gäste-WLAN-QR-Code: <code>WIFI_SSID</code> und <code>WIFI_PASS</code> in der docker-compose.yml.</div>`)}` },
    { id: 'room', label: 'Raumluft & Fenster', icon: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v18M4 12h16"/>', html: () => `
      ${H3('Raumluft (CO₂-Monitor)', 1)}
      <div class="hint-top">Die Werte kommen aus Home Assistant. Ab dem Warnwert erscheint eine gelbe Meldung „Bitte lüften“, ab dem Alarmwert eine rote Meldung „Dringend lüften“ – auf jeder Seite des Monitors.</div>
      ${sw('room.on', 'Raumluft überwachen', 'Zeigt außerdem eine Karte unter „Tipps & Raumluft“ und eine Anzeige auf der Seite „Außen“.')}
      ${nest('room', `
        ${sw('room.popup', 'Meldungen einblenden', 'Gelbe und rote Meldung als Fenster. „Verstanden“ blendet sie für 15 bzw. 5 Minuten aus.')}
        ${segRow('room.warn', 'Gelbe Meldung ab', 'in ppm', [[800, '800'], [1000, '1000'], [1200, '1200']])}
        ${segRow('room.alarm', 'Rote Meldung ab', 'in ppm', [[1400, '1400'], [1500, '1500'], [1800, '1800']])}
        <div class="row"><div class="rl"><b>Name des Raums</b></div><input class="txt" type="text" maxlength="30" data-path="room.name" value="${esc(sh.room.name)}"></div>
        <div class="row"><div class="rl"><b>CO₂</b></div><select class="sel wide" data-path="room.co2" data-str data-cls="co2"></select></div>
        <div class="row"><div class="rl"><b>Luftfeuchtigkeit</b></div><select class="sel wide" data-path="room.hum" data-str data-cls="humidity"></select></div>
        <div class="row"><div class="rl"><b>Temperatur</b><small>Leer = automatisch (Temperatursensor desselben Geräts).</small></div><select class="sel wide" data-path="room.temp" data-str data-cls="temperature"></select></div>`)}
      ${H3('Fenster')}
      <div class="row"><div class="rl"><b>Fenster- oder Kontaktsensor</b><small>Offenes Fenster unterdrückt die CO₂-Meldung und wird auf dem Monitor angezeigt.</small></div><select class="sel wide" data-path="room.win" data-str data-cls="window"></select></div>
      ${sw('room.winInv', 'Zustand umkehren', 'Einschalten, falls „offen“ und „geschlossen“ vertauscht angezeigt werden.')}
      ${sw('hints.window', 'Fenster-Hinweis unter der Temperatur', 'Zeigt, wenn das Fenster offen ist – und wenn die Luft frisch ist und es zugemacht werden kann.')}
      ${sw('room.winNote', 'Meldung bei jeder Änderung', 'Zeigt oben auf allen Seiten „Fenster geöffnet“ bzw. „Fenster geschlossen“.')}
      ${sw('room.winWarn', 'Erinnerung bei langem Lüften in der Kälte', 'Meldung „Fenster ist noch offen“, wenn die Luft längst frisch ist.')}
      ${segRow('room.winMin', 'Erinnern nach', '', [[10, '10 Min.'], [20, '20 Min.'], [30, '30 Min.'], [60, '1 Std.']], 'winwarn')}
      ${segRow('room.winTemp', 'Nur wenn es draußen kälter ist als', '', [[0, tl(0)], [5, tl(5)], [10, tl(10)], [15, tl(15)]], 'winwarn')}
      ${H3('Zweiter Raum')}
      ${sw('room2.on', 'Zweiten Raum überwachen', 'z. B. Schlafzimmer – eigene Karte, eigene Lüften-Meldung mit Raumnamen.')}
      ${nest('room2', `
        <div class="row"><div class="rl"><b>Name</b></div><input class="txt" type="text" maxlength="30" data-path="room2.name" value="${esc(sh.room2.name)}"></div>
        <div class="row"><div class="rl"><b>CO₂</b></div><select class="sel wide" data-path="room2.co2" data-str data-cls="co2"></select></div>
        <div class="row"><div class="rl"><b>Luftfeuchtigkeit</b></div><select class="sel wide" data-path="room2.hum" data-str data-cls="humidity"></select></div>
        <div class="row"><div class="rl"><b>Temperatur</b></div><select class="sel wide" data-path="room2.temp" data-str data-cls="temperature"></select></div>
        <div class="row"><div class="rl"><b>Fenstersensor</b></div><select class="sel wide" data-path="room2.win" data-str data-cls="window"></select></div>`)}` },
    { id: 'ha', label: 'Home Assistant', icon: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', html: () => `
      ${H3('Home Assistant', 1)}
      <div class="hint-top">Verbindung über HA_URL und HA_TOKEN in der .env. Raumluft, Fenster und Smart-Home-Geräte wählst du unter „Raumluft &amp; Fenster“ bzw. „Seiten → Smart Home“.</div>
      ${sw('haNotify', 'Ereignisse an Home Assistant melden', 'Sendet <code>wettermonitor_warnung</code>, <code>wettermonitor_frost</code>, <code>wettermonitor_sturm</code> und <code>wettermonitor_hitze</code> als Ereignis, das du in Automationen nutzen kannst (z. B. Rollläden hoch bei Sturm).')}
      ${H3('Sensoren für die Seite „Außen“')}
      <div class="hint-top">Der erste Sensor ist der Hauptwert. Bis zu 8 Sensoren. Ohne Auswahl gilt HA_SENSORS aus der .env.</div>
      <div id="ha-chosen"></div>
      <input class="search small" id="ha-q" type="search" placeholder="Sensor suchen (z. B. Temperatur, Luftdruck, Regen)" autocomplete="off" spellcheck="false">
      <div class="results" id="ha-list"><div class="hint">Lade Sensoren …</div></div>
      ${H3('Kacheln für „Alltag &amp; Zuhause“')}
      <div class="hint-top">Bis zu 4 Sensoren (z. B. Strom, Solar), die groß als Kacheln erscheinen. Ohne Auswahl gilt HA_TILES aus der .env.</div>
      <div id="tl-chosen"></div>
      <input class="search small" id="tl-q" type="search" placeholder="Sensor suchen (z. B. Leistung, Solar, Strom)" autocomplete="off" spellcheck="false">
      <div class="results" id="tl-list"><div class="hint">Lade Sensoren …</div></div>` },
    { id: 'push', label: 'Ansagen & Push', icon: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>', html: () => `
      ${H3('Sprachansage', 1)}
      <div class="hint-top">Der Monitor spricht kurz bei Unwetterwarnung, Regen in Kürze, schlechter Raumluft und offenem Fenster in der Kälte. Läuft über die Sprachausgabe des Browsers – am Raspberry Pi siehe README (Lautsprecher, <code>speech-dispatcher</code>).</div>
      ${sw('voice.on', 'Sprachansage einschalten', 'Gilt für alle Displays.')}
      <div class="acts-row"><button type="button" class="pill" id="voice-test">Ansage testen</button></div>
      ${H3('Push aufs Handy')}
      <div class="hint-top" id="push-st">Prüfe Einrichtung …</div>
      ${sw('push.on', 'Benachrichtigungen senden', 'Der Server schickt Meldungen an Home-Assistant-App und/oder Telegram, auch wenn kein Display an ist.')}
      ${nest('push', `
        ${sw('push.warn', 'Wetterwarnungen (ab Stufe 2)')}
        ${sw('push.rain', 'Regen in Kürze')}
        ${sw('push.frost', 'Nachtfrost', 'Abends, wenn die Nacht unter 0 °C geht.')}
        ${sw('push.window', 'Fenster zu lange offen bei Kälte')}
        ${sw('push.co2', 'Raumluft dauerhaft schlecht', 'Wenn der Alarmwert länger als 10 Minuten überschritten ist.')}
        ${sw('push.windowChange', 'Fenster geöffnet / geschlossen', 'Jede Änderung als Nachricht aufs Handy.')}
        ${sw('push.door', 'Türklingel')}
        ${sw('push.appliance', 'Gerät fertig (Waschmaschine …)')}
        <div class="acts-row"><button type="button" class="pill" id="push-test">Testnachricht senden</button></div>`)}
      ${H3('Meldungen oben testen')}
      <div class="hint-top">Zeigt die Meldung kurz auf allen Displays (und spricht sie, wenn die Sprachansage an ist).</div>
      <div class="acts-row"><button type="button" class="pill" data-ntest="window-open">Fenster geöffnet</button><button type="button" class="pill" data-ntest="window-closed">Fenster geschlossen</button><button type="button" class="pill" data-ntest="door">Türklingel</button><button type="button" class="pill" data-ntest="done">Gerät fertig</button></div>` },
    { id: 'dev', label: 'System', icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', html: () => `
      ${H3('Fernbedienung', 1)}
      <div class="hint-top">Mit dem Handy im selben WLAN öffnen: <b>${esc(location.origin)}/remote</b> – dort lassen sich Anzeige, Ort und Testwarnung steuern.</div>
      ${H3('Sicherung &amp; Status')}
      <div class="acts-row"><button type="button" class="pill" id="bk-exp">Einstellungen exportieren</button><button type="button" class="pill" id="bk-imp">Einstellungen importieren</button><a class="pill" href="/status" target="_blank" rel="noopener">Status der Datenquellen</a><input type="file" id="bk-file" accept="application/json,.json" hidden></div>
      <div class="hint-top" id="bk-msg">Die Sicherung enthält alle gemeinsamen Einstellungen (Orte, Anzeigen, Raumluft …), keine Zugangsdaten.</div>
      ${window.WMAuth ? H3('Passwortschutz') + row('Passwortschutz', 'Aktiv – Änderungen brauchen das Passwort.' + (window.WM_VISITOR ? ' Besuchermodus: Zuhause, Smart Home und Technik gibt es nur nach der Anmeldung.' : ''), '<button type="button" class="pill" id="auth-lock">Jetzt sperren</button>') : ''}
      <div class="hint-top" style="margin-top:28px">Design und Leistung gelten nur für dieses Gerät, alles andere für alle Displays.</div>` },
  ];

  const PERF_TXT = { high: 'Alle Effekte – für PC und starke Geräte.', mid: 'Weniger Regen und Schnee, keine Glas-Unschärfe.',
    low: 'Zusätzlich ruhige Wolken, 30 Bilder pro Sekunde – empfohlen für Handy, Tablet und Raspberry Pi 4.', min: 'Stehendes Bild ohne Animationen.' };

  let tab = 'loc';

  /* ───────── Dynamische Teile ───────── */
  function renderLocs() {
    const box = $('#loclist'); if (!box) return;
    const list = A.locList(), cur = A.locIdx();
    box.innerHTML = list.map((l, i) => `<div class="loc-item${i === cur ? ' cur' : ''}"><div class="nm">${esc(l.name)}${i === 0 ? '<span class="badge">Hauptort</span>' : ''}</div>
      <div class="acts">${i === cur ? '<span class="on">wird angezeigt</span>' : `<button type="button" data-loc="${i}">Anzeigen</button>`}${i > 0 ? `<button type="button" class="mv" data-up="${i}" aria-label="Nach oben"${i === 1 ? ' disabled' : ''}>↑</button><button type="button" class="mv" data-down="${i}" aria-label="Nach unten"${i === list.length - 1 ? ' disabled' : ''}>↓</button><button type="button" data-main="${i}">Zum Hauptort</button><button type="button" class="x" data-del="${i}" aria-label="Entfernen">✕</button>` : ''}</div></div>`).join('')
      + (list.length > 2 ? '<div class="loc-sort"><button type="button" class="pill" id="loc-az">Weitere Orte A–Z sortieren</button></div>' : '');
    document.querySelectorAll('[data-show="locs"]').forEach((e) => { e.hidden = list.length < 2; });
  }
  function renderSlots() {
    const box = $('#slots'); if (!box) return;
    const slots = sh.schedule.slots.slice().sort((a, b) => a.from - b.from);
    const opts = [['radar', 'Regenradar'], ['days', 'Weitere Tage'], ['hours', 'Nächste 24 Stunden'], ['week', 'Wochenübersicht'], ['sky', 'Himmel & Umwelt'], ['tips', 'Tipps & Raumluft'], ['home', 'Alltag & Zuhause'], ['nws', 'NWS-Vorhersage (USA)'], ['aussen', 'Seite „Außen“']];
    box.innerHTML = slots.map((s, i) => `<div class="row"><div class="rl"><b>Ab</b></div><div class="slot">${hours('sch.' + i + '.from', s.from)}<span>zeigen:</span>
      <select class="sel" data-path="sch.${i}.panel">${opts.map(([v, l]) => `<option value="${v}"${v === s.panel ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>`).join('');
  }
  function refreshVisibility() {
    document.querySelectorAll('#modal-body [data-show]').forEach((e) => {
      const k = e.dataset.show;
      e.hidden = k === 'multi' ? sh.panels.length < 2 : k === 'night' ? !sh.night.on : k === 'night-fix' ? !sh.night.on || sh.night.auto : k === 'sched' ? !sh.schedule.on : k === 'locs' ? A.locList().length < 2 : k === 'rain' ? !sh.rainAlert.on : k === 'plants' ? !sh.plants.on : k === 'room' ? !sh.room.on : k === 'idle' ? !sh.idle.on : k === 'room2' ? !sh.room2.on : k === 'push' ? !sh.push.on : k === 'stormwin.on' ? !sh.stormwin.on : k === 'winwarn' ? !sh.room.winWarn : k.startsWith('panel:') ? !sh.panels.includes(k.slice(6)) : k.startsWith('page:') ? !(sh.pages && sh.pages[k.slice(5)]) : false;
    });
  }
  const pHint = () => { const h = $('#perf-hint'); if (h) h.textContent = (PERF_TXT[prefs.perf] || '') + (window.WM_PERF_AUTO ? ' Automatisch für dieses Gerät gewählt.' : ''); };

  /* ───────── Öffnen ───────── */
  function open(start) {
    if (window.WMAuth) { WMAuth.ensure().then((ok) => { if (ok) openNow(start); }); return; }   // Passwortschutz (WM_PASSWORD)
    openNow(start);
  }
  function openNow(start) {
    if (start) tab = start;
    const side = TABS.map((t) => `<button type="button" class="tab${t.id === tab ? ' act' : ''}" data-tab="${t.id}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${t.icon}</svg>${t.label}</button>`).join('');
    A.openModal(`<div class="set-wrap"><nav class="set-side"><h2>Einstellungen</h2>${side}</nav><div class="set-main" id="set-main"></div></div>`, () => {
      document.querySelector('.modal-box').classList.add('wide');
      show(tab);
    });
  }
  function show(id) {
    tab = id;
    document.querySelectorAll('.set-side .tab').forEach((b) => b.classList.toggle('act', b.dataset.tab === id));
    const t = TABS.find((x) => x.id === id), main = $('#set-main');
    main.innerHTML = t.html(); main.scrollTop = 0;
    refreshVisibility(); pHint();
    if (id === 'loc') { renderLocs(); bindSearch(); }
    if (id === 'night') renderSlots();
    if (id === 'ha') { loadHA(); loadTiles(); }
    if (id === 'push') bindPush();
    if (id === 'pages') bindPages();
    if (id === 'room') loadRoomSel();
    if (id === 'dev') { bindBackup(); const lk = $('#auth-lock'); if (lk) lk.onclick = () => WMAuth.logout().then(() => A.closeModal ? A.closeModal() : (lk.textContent = 'Gesperrt')); }
    refreshVisibility();
    if (window.LiquidTheme) LiquidTheme.refresh();
  }

  /* ───────── Ereignisse ───────── */
  function bind() {
    const body = $('#modal-body');
    body.addEventListener('click', (e) => {
      const sl = e.target.closest('[data-swl]');
      if (sl) { const k = sl.dataset.swl, cur = swSel().slice(), i = cur.indexOf(k); if (i >= 0) cur.splice(i, 1); else cur.push(k); sl.classList.toggle('act', i < 0); setp('stormwin.layers', cur); return; }
      if (e.target.closest('#sw-test')) { A.closeModal(); A.startStormTest(); return; }
      const tb = e.target.closest('.tab'); if (tb) return show(tb.dataset.tab);
      const s = e.target.closest('.sw');
      if (s) {
        if (s.dataset.panel) {
          const p = s.dataset.panel, on = s.getAttribute('aria-checked') !== 'true';
          let list = sh.panels.filter((x) => x !== p); if (on) list.push(p);
          list = A.PANELS.filter((x) => list.includes(x));
          if (!list.length) return;                       // mindestens eine Anzeige
          s.setAttribute('aria-checked', String(on)); A.pushShared({ panels: list }); refreshVisibility();
        } else { const on = s.getAttribute('aria-checked') !== 'true'; s.setAttribute('aria-checked', String(on)); setp(s.dataset.path, on); refreshVisibility(); }
        return;
      }
      const sg = e.target.closest('.seg'), bt = e.target.closest('.seg button');
      if (sg && bt && sg.id === 'seg-test') { A.closeModal(); A.startTest(+bt.dataset.lv); return; }
      if (sg && bt && (sg.dataset.path || sg.dataset.local)) {
        sg.querySelectorAll('button').forEach((x) => x.classList.toggle('act', x === bt));
        const v = JSON.parse(bt.dataset.v);
        if (sg.dataset.local) { A.setLocal(sg.dataset.local, v); pHint(); } else setp(sg.dataset.path, v);
        refreshVisibility();
        return;
      }
      const lb = e.target.closest('[data-loc]'); if (lb) { A.switchLoc(+lb.dataset.loc).then(renderLocs); renderLocs(); return; }
      const mv = e.target.closest('[data-up],[data-down]');
      if (mv) {                                         // Reihenfolge der weiteren Orte (Seite „Städte“, Wechsel)
        const i = +(mv.dataset.up || mv.dataset.down) - 1, j = mv.dataset.up ? i - 1 : i + 1, list = sh.locations.slice();
        if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        const cur = A.locIdx(); if (cur === i + 1) A.setLocIdx(j + 1); else if (cur === j + 1) A.setLocIdx(i + 1);
        A.pushShared({ locations: list }); renderLocs(); return;
      }
      if (e.target.closest('#loc-az')) {
        const list = sh.locations.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'de', { sensitivity: 'base' }));
        A.setLocIdx(0); A.pushShared({ locations: list }); renderLocs(); return;
      }
      const del = e.target.closest('[data-del]');
      if (del) { const i = +del.dataset.del - 1, list = sh.locations.filter((_, k) => k !== i); if (A.locIdx() > list.length) A.setLocIdx(0); A.pushShared({ locations: list }); renderLocs(); return; }
      const mb = e.target.closest('[data-main]');
      if (mb) { const i = +mb.dataset.main - 1, l = sh.locations[i]; makeMain(l, i); return; }
    });
    body.addEventListener('change', (e) => {
      const el = e.target.closest('select.sel, input.txt'); if (!el) return;
      const p = el.dataset.path, v = el.value;
      if (!p) return;
      if (p.startsWith('sch.')) {
        const [, i, key] = p.split('.'), slots = sh.schedule.slots.slice().sort((a, b) => a.from - b.from).map((x) => ({ ...x }));
        slots[+i][key] = key === 'from' ? +v : v;
        A.pushShared({ schedule: { ...sh.schedule, slots } }); renderSlots();
      } else setp(p, el.hasAttribute('data-str') || el.classList.contains('txt') ? v.trim() : +v);
    });
  }

  async function makeMain(l, idxInExtras) {
    try {
      await A.getJSON('/api/location', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: l.name, lat: l.lat, lon: l.lon }) });
      const old = A.primary(); A.setPrimary({ name: l.name, lat: l.lat, lon: l.lon });
      let extras = sh.locations.filter((_, k) => k !== idxInExtras);
      if (old && !extras.some((x) => Math.abs(x.lat - old.lat) < 0.01 && Math.abs(x.lon - old.lon) < 0.01)) extras = [old, ...extras];
      A.setLocIdx(0); await A.pushShared({ locations: extras.slice(0, 29) });
      await A.reloadAll(); renderLocs();
    } catch (e) { /* ignorieren */ }
  }

  function bindSearch() {
    const inp = $('#q'), box = $('#results'); if (!inp) return;
    let timer, token = 0, found = [];
    const add = async (r, main) => {
      try {
        if (main) { await makeMain(r, -1); }
        else {
          const all = A.locList();
          if (all.some((x) => Math.abs(x.lat - r.lat) < 0.01 && Math.abs(x.lon - r.lon) < 0.01)) { box.innerHTML = '<div class="hint">Dieser Ort ist schon in der Liste.</div>'; return; }
          if (sh.locations.length >= 29) { box.innerHTML = '<div class="hint">Maximal 29 zusätzliche Orte.</div>'; return; }
          await A.pushShared({ locations: [...sh.locations, { name: r.name, lat: r.lat, lon: r.lon }] });
        }
        inp.value = ''; box.innerHTML = ''; renderLocs(); refreshVisibility();
      } catch (e) { box.innerHTML = '<div class="hint">Speichern fehlgeschlagen.</div>'; }
    };
    const search = async () => {
      const q = inp.value.trim(), my = ++token;
      if (q.length < 2) { box.innerHTML = ''; return; }
      try {
        const j = await A.getJSON('/api/geocode?q=' + encodeURIComponent(q));
        if (my !== token) return;
        found = j.results || [];
        box.innerHTML = found.length ? found.map((r, i) => `<div class="res2"><div class="nm">${esc(r.name)}<span>${esc(r.region)}</span></div><div class="acts"><button type="button" data-add="${i}">Hinzufügen</button><button type="button" data-set="${i}">Als Hauptort</button></div></div>`).join('') : '<div class="hint">Keine Treffer.</div>';
        box.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => add(found[+b.dataset.add], false)));
        box.querySelectorAll('[data-set]').forEach((b) => (b.onclick = () => add(found[+b.dataset.set], true)));
      } catch (e) { box.innerHTML = '<div class="hint">Ortssuche momentan nicht erreichbar.</div>'; }
    };
    inp.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 280); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && found[0]) add(found[0], false); });
  }

  /* Home-Assistant-Sensoren auswählen */
  async function loadHA() {
    const list = $('#ha-list'), chosenBox = $('#ha-chosen'); if (!list) return;
    let ents = [], err = '';
    try { const j = await A.getJSON('/api/ha/entities'); ents = j.entities || []; err = j.error || ''; } catch (e) { err = 'Server nicht erreichbar'; }
    const sel = () => (Array.isArray(sh.haSensors) ? sh.haSensors : []);
    const drawChosen = () => {
      const s = sel();
      chosenBox.innerHTML = s.length ? s.map((x, i) => `<div class="loc-item"><div class="nm"><span class="badge n">${i + 1}</span>${esc(x.label || x.id)}<span class="mut">${esc(x.id)}</span></div><div class="acts"><button type="button" data-up="${i}"${i ? '' : ' disabled'}>↑</button><button type="button" class="x" data-rm="${i}" aria-label="Entfernen">✕</button></div></div>`).join('') : '<div class="hint-top">Keine Auswahl – es werden die Sensoren aus der docker-compose.yml benutzt.</div>';
    };
    const draw = () => {
      const q = ($('#ha-q').value || '').toLowerCase().trim(), chosen = new Set(sel().map((x) => x.id));
      const rows = ents.filter((e) => !q || e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)).slice(0, 40);
      list.innerHTML = err ? `<div class="hint">${esc(err)}</div>` : rows.length ? rows.map((e) => `<div class="res2"><div class="nm">${esc(e.name)}<span>${esc(String(Math.round(e.value * 10) / 10).replace('.', (window.WM_DEC || ',')))} ${esc(e.unit)} · ${esc(e.id)}</span></div><div class="acts"><button type="button" data-pick="${esc(e.id)}"${chosen.has(e.id) ? ' disabled' : ''}>${chosen.has(e.id) ? 'Gewählt' : 'Hinzufügen'}</button></div></div>`).join('') : '<div class="hint">Keine passenden Sensoren.</div>';
    };
    drawChosen(); draw();
    $('#ha-q').addEventListener('input', draw);
    const save = (arr) => { A.pushShared({ haSensors: arr.slice(0, 8) }); drawChosen(); draw(); };
    chosenBox.onclick = (e) => {
      const rm = e.target.closest('[data-rm]'), up = e.target.closest('[data-up]');
      if (rm) save(sel().filter((_, i) => i !== +rm.dataset.rm));
      if (up) { const a = sel().slice(), i = +up.dataset.up; if (i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; save(a); } }
    };
    list.onclick = (e) => {
      const b = e.target.closest('[data-pick]'); if (!b || sel().length >= 8) return;
      const ent = ents.find((x) => x.id === b.dataset.pick); if (ent) save([...sel(), { id: ent.id, label: ent.name }]);
    };
  }

  async function loadRoomSel() {
    const sels = document.querySelectorAll('select[data-cls]'); if (!sels.length) return;
    let ents = []; try { const j = await A.getJSON('/api/ha/entities'); ents = j.entities || []; } catch (e) { /* leer */ }
    sels.forEach((el) => {
      const cls = el.dataset.cls, cur = getp(el.dataset.path) || '';
      let list;
      if (cls === 'window') {
        const bins = ents.filter((e) => e.bin), pref = bins.filter((e) => /window|door|opening|garage_door|contact|fenster|tür|alarm/i.test(e.class + ' ' + e.id + ' ' + e.name));
        list = pref.length ? pref : bins;
      } else {
        const nums = ents.filter((e) => !e.bin), match = (e) => cls === 'co2' ? (e.class === 'carbon_dioxide' || /co2|kohlendioxid/i.test(e.id + e.name)) : e.class === cls;
        list = nums.filter(match); if (!list.length) list = nums;
      }
      if (cur && !list.some((e) => e.id === cur)) list = [{ id: cur, name: cur, unit: '', value: null }, ...list];
      el.innerHTML = `<option value=""${cur ? '' : ' selected'}>${cls === 'temperature' && el.dataset.path === 'room.temp' ? 'automatisch' : '– keiner –'}</option>` + list.map((e) => `<option value="${esc(e.id)}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}${e.bin ? ' (' + esc(e.state === 'on' ? 'an' : e.state === 'off' ? 'aus' : e.state) + ')' : e.value != null ? ' (' + esc(String(Math.round(e.value * 10) / 10).replace('.', (window.WM_DEC || ','))) + ' ' + esc(e.unit) + ')' : ''}</option>`).join('');
    });
  }

  /* Zuhause-Kacheln auswählen (bis zu 4 Sensoren) */
  async function loadTiles() {
    const list = $('#tl-list'), chosenBox = $('#tl-chosen'); if (!list) return;
    let ents = [], err = '';
    try { const j = await A.getJSON('/api/ha/entities'); ents = (j.entities || []).filter((e) => !e.bin); err = j.error || ''; } catch (e) { err = 'Server nicht erreichbar'; }
    const sel = () => (Array.isArray(sh.tiles) ? sh.tiles : []);
    const drawChosen = () => {
      const t = sel();
      chosenBox.innerHTML = t.length ? t.map((x, i) => `<div class="loc-item"><div class="nm"><span class="badge n">${i + 1}</span>${esc(x.label || x.id)}<span class="mut">${esc(x.id)}</span></div><div class="acts"><button type="button" data-up="${i}"${i ? '' : ' disabled'}>↑</button><button type="button" class="x" data-rm="${i}" aria-label="Entfernen">✕</button></div></div>`).join('') : '<div class="hint-top">Keine Auswahl – es gelten die Sensoren aus <code>HA_TILES</code> (falls gesetzt).</div>';
    };
    const draw = () => {
      const q = ($('#tl-q').value || '').toLowerCase().trim(), chosen = new Set(sel().map((x) => x.id));
      const rows = ents.filter((e) => !q || e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)).slice(0, 40);
      list.innerHTML = err ? `<div class="hint">${esc(err)}</div>` : rows.length ? rows.map((e) => `<div class="res2"><div class="nm">${esc(e.name)}<span>${esc(String(Math.round(e.value * 10) / 10).replace('.', (window.WM_DEC || ',')))} ${esc(e.unit)} · ${esc(e.id)}</span></div><div class="acts"><button type="button" data-pick="${esc(e.id)}"${chosen.has(e.id) ? ' disabled' : ''}>${chosen.has(e.id) ? 'Gewählt' : 'Hinzufügen'}</button></div></div>`).join('') : '<div class="hint">Keine passenden Sensoren.</div>';
    };
    drawChosen(); draw();
    $('#tl-q').addEventListener('input', draw);
    const save = (arr) => { A.pushShared({ tiles: arr.slice(0, 4) }); drawChosen(); draw(); };
    chosenBox.onclick = (e) => {
      const rm = e.target.closest('[data-rm]'), up = e.target.closest('[data-up]');
      if (rm) save(sel().filter((_, i) => i !== +rm.dataset.rm));
      if (up) { const a = sel().slice(), i = +up.dataset.up; if (i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; save(a); } }
    };
    list.onclick = (e) => {
      const b = e.target.closest('[data-pick]'); if (!b || sel().length >= 4) return;
      const ent = ents.find((x) => x.id === b.dataset.pick); if (ent) save([...sel(), { id: ent.id, label: ent.name }]);
    };
  }


  /* Seiten & Funktionen: Felder in Listen, Entitäts-Auswahl */
  function setSlot(path, val) {
    const [k, arrk, idx, field] = path.split('.'), obj = JSON.parse(JSON.stringify(sh[k]));
    obj[arrk] = obj[arrk] || [];
    while (obj[arrk].length <= +idx) obj[arrk].push({});
    obj[arrk][+idx][field] = field === 'port' ? Math.max(1, Math.min(65535, +val || 443)) : val;
    return A.pushShared({ [k]: obj });
  }
  async function bindPages() {
    const main = $('#set-main');
    main.onchange = (e) => {
      const el = e.target.closest('[data-slot]'); if (el) setSlot(el.dataset.slot, el.value.trim());
    };
    main.onclick = (e) => {
      const b = e.target.closest('.seg[data-slot-seg] button'); if (!b) return;
      const seg = b.closest('.seg'), path = seg.dataset.slotSeg.split('.'), v = JSON.parse(b.dataset.v);
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('act', x === b));
      const obj = JSON.parse(JSON.stringify(sh[path[0]])); obj[path[1]][path[2]] = v; A.pushShared({ [path[0]]: obj });
    };
    let cat = []; try { cat = (await A.getJSON('/api/ha/catalog?d=light,switch,input_boolean,fan,scene,script,cover,climate,person,camera,media_player,binary_sensor,event,sensor')).entities || []; } catch (e) { /* ohne Auswahl */ }
    document.querySelectorAll('select[data-ents]').forEach((el) => {
      const doms = el.dataset.ents.split(','), cur = getp(el.dataset.path) || '';
      let list = cat.filter((x) => doms.includes(x.domain));
      if (cur && !list.some((x) => x.id === cur)) list = [{ id: cur, name: cur }, ...list];
      el.innerHTML = '<option value="">– keiner –</option>' + list.map((x) => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''}>${esc(x.name)} · ${esc(x.id)}</option>`).join('');
    });
    document.querySelectorAll('[data-pk]').forEach((box) => {
      const [k, f] = box.dataset.pk.split('.'), doms = box.dataset.domains.split(','), max = +box.dataset.max;
      const isApp = f === 'appliances';
      const cur = () => (Array.isArray(sh[k][f]) ? sh[k][f] : []);
      const save = (arr) => { const o = JSON.parse(JSON.stringify(sh[k])); o[f] = arr.slice(0, max); A.pushShared({ [k]: o }); draw(); };
      const pool = cat.filter((x) => doms.includes(x.domain) && (!isApp || /power|leistung|watt|energy|strom/i.test(x.id + ' ' + x.name)));
      function draw() {
        const chosen = cur();
        box.innerHTML = `<div class="loclist">${chosen.map((x, i) => `<div class="loc-item"><div class="nm">${esc(x.label || x.name || x.id)}<span class="mut">${esc(x.id)}${isApp ? ' · läuft ab ' + esc(String(x.watt || 10)) + ' W' : ''}</span></div><div class="acts"><button type="button" data-rm="${i}" class="x" aria-label="Entfernen">✕</button></div></div>`).join('') || '<div class="hint-top">Nichts ausgewählt.</div>'}</div>` +
          (chosen.length < max ? `<select class="sel wide" data-add><option value="">+ Hinzufügen …</option>${pool.filter((x) => !chosen.some((c) => c.id === x.id)).map((x) => `<option value="${esc(x.id)}">${esc(x.name)} · ${esc(x.id)}</option>`).join('')}</select>` : '');
        box.querySelector('select[data-add]') && (box.querySelector('select[data-add]').onchange = (ev) => {
          const x = pool.find((p) => p.id === ev.target.value); if (!x) return;
          save([...chosen, isApp ? { id: x.id, name: x.name.replace(/ ?(leistung|power|strom)$/i, ''), watt: 10 } : { id: x.id, label: x.name }]);
        });
        box.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => save(chosen.filter((_, i) => i !== +b.dataset.rm)); });
      }
      draw();
    });
  }

  /* Ansagen & Push */
  async function bindPush() {
    const vt = $('#voice-test'), pt = $('#push-test'), st = $('#push-st'); if (!st) return;
    vt.onclick = () => { if (window.Voice) Voice.test(); };
    document.querySelectorAll('[data-ntest]').forEach((b) => { b.onclick = () => A.getJSON('/api/notice/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: b.dataset.ntest }) }).catch(() => {}); });
    let info = null; try { info = await A.getJSON('/api/push'); } catch (e) { /* unten behandelt */ }
    const t = info && info.targets;
    st.textContent = !info ? 'Server nicht erreichbar.' : t.ha || t.telegram ? 'Eingerichtet: ' + [t.ha ? 'Home-Assistant-App' : '', t.telegram ? 'Telegram' : ''].filter(Boolean).join(' und ') + '.' : 'Noch kein Ziel eingerichtet: in der docker-compose.yml HA_NOTIFY (z. B. notify.mobile_app_dein_handy) oder TELEGRAM_TOKEN und TELEGRAM_CHAT eintragen (siehe README).';
    pt.onclick = async () => {
      pt.disabled = true; const old = pt.textContent; pt.textContent = 'Sende …';
      try { const j = await A.getJSON('/api/push/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); st.textContent = j.ok ? 'Testnachricht gesendet – schau auf dein Handy.' : (j.error || 'Senden fehlgeschlagen – Zugangsdaten prüfen.'); } catch (e) { st.textContent = 'Senden fehlgeschlagen.'; }
      pt.disabled = false; pt.textContent = old;
    };
  }
  function bindBackup() {
    const msg = (t) => { const m = $('#bk-msg'); if (m) m.textContent = t; };
    const exp = $('#bk-exp'), imp = $('#bk-imp'), file = $('#bk-file'); if (!exp) return;
    exp.onclick = async () => {
      try {
        const j = await A.getJSON('/api/settings'), blob = new Blob([JSON.stringify({ wettermonitor: 1, s: j.s }, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'wettermonitor-einstellungen.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
        msg('Exportiert.');
      } catch (e) { msg('Export fehlgeschlagen.'); }
    };
    imp.onclick = () => file.click();
    file.onchange = async () => {
      const f = file.files && file.files[0]; if (!f) return;
      try {
        const o = JSON.parse(await f.text()), s = o && typeof o.s === 'object' ? o.s : o;
        if (!s || typeof s !== 'object') throw new Error('x');
        await A.getJSON('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ s }) });
        msg('Importiert – Seite wird neu geladen …'); setTimeout(() => location.reload(), 900);
      } catch (e) { msg('Die Datei konnte nicht gelesen werden.'); }
    };
  }

  bind();
  document.addEventListener('wx:settings', () => { if ($('#loclist')) renderLocs(); });
  $('#settings').onclick = () => open();
  window.Settings = { open };
})();
