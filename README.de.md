# Wettermonitor

[![Release](https://img.shields.io/github/v/release/samet04/wettermonitor?label=Release&color=2f4a7a)](https://github.com/samet04/wettermonitor/releases/latest)
[![Docker Pulls](https://img.shields.io/docker/pulls/sametazak/wettermonitor?label=Docker%20Pulls&logo=docker&logoColor=white&color=2f4a7a)](https://hub.docker.com/r/sametazak/wettermonitor)
[![Image size](https://img.shields.io/docker/image-size/sametazak/wettermonitor/latest?label=Image&logo=docker&logoColor=white&color=2f4a7a)](https://hub.docker.com/r/sametazak/wettermonitor/tags)
![Platforms](https://img.shields.io/badge/Plattformen-amd64%20%7C%20arm64%20%7C%20armv7-2ea043)
![Python](https://img.shields.io/badge/Python-nur%20Standardbibliothek-3776AB?logo=python&logoColor=white)
![Home Assistant](https://img.shields.io/badge/Home%20Assistant-optional-41BDF5?logo=homeassistant&logoColor=white)
![Languages](https://img.shields.io/badge/Sprachen-DE%20%7C%20EN-1f6feb)
[![License](https://img.shields.io/badge/Lizenz-CC%20BY--NC--SA%204.0-lightgrey)](LICENSE)

🇬🇧 [English](README.md) · 🇩🇪 Deutsch

Minimalistischer Wettermonitor für 16:9-Displays (Vollbild, Kiosk). Animierte Illustrationen
für Tag, Dämmerung, Nacht und alle Wetterlagen (klar, bewölkt, Nebel, Niesel, Regen, Starkregen,
Schnee, Gewitter).

![Wettermonitor – Übersicht](docs/screenshots/uebersicht.jpg)

<table>
<tr>
<td><img src="docs/screenshots/radar.jpg" alt="Radar & Karten"><br><sub>Radar & Karten: DWD-Niederschlagsradar</sub></td>
<td><img src="docs/screenshots/satellit.jpg" alt="Satellitenbild bei Nacht"><br><sub>Satellit (EUMETSAT GeoColour) bei Nacht</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/sonnig.jpg" alt="Sonniger Tag"><br><sub>Standard-Design, sonniger Tag</sub></td>
<td><img src="docs/screenshots/gewitter-nacht.jpg" alt="Gewitter nachts"><br><sub>Gewitter nachts, mit DWD-Warnung</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/nebel-stunden.jpg" alt="Nebel am Morgen mit Stundenvorhersage"><br><sub>Nebel am Morgen, rechts die nächsten 24 Stunden</sub></td>
<td><img src="docs/screenshots/liquid-woche.jpg" alt="Design Liquid Glass mit Wochenübersicht"><br><sub>Design „Liquid Glass“ mit Wochenübersicht</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/design-graphit.jpg" alt="Design Graphit"><br><sub>Design „Graphit“</sub></td>
<td><img src="docs/screenshots/graphit-schnee.jpg" alt="Design Graphit bei Schnee"><br><sub>„Graphit“ bei Schneefall</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/design-dramatisch.jpg" alt="Design Dramatisch"><br><sub>Design „Dramatisch“</sub></td>
<td><img src="docs/screenshots/dramatisch-abend.jpg" alt="Design Dramatisch am Abend"><br><sub>„Dramatisch“ am Abend</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/radar-dramatisch.jpg" alt="Radarseite im Design Dramatisch"><br><sub>Radarseite im Design „Dramatisch“</sub></td>
<td><img src="docs/screenshots/aussen.jpg" alt="Außensensoren aus Home Assistant"><br><sub>Außen & Raumluft (Home Assistant)</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/einstellungen-design.jpg" alt="Einstellungen: Gerät & Design"><br><sub>Einstellungen: Design und Leistung je Gerät</sub></td>
<td><img src="docs/screenshots/einstellungen-anzeige.jpg" alt="Einstellungen: Anzeige"><br><sub>Einstellungen: Ansicht, Einheiten, rechte Spalte</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/einstellungen-himmel.jpg" alt="Einstellungen: Himmel & Umwelt"><br><sub>Einstellungen: Himmel & Umwelt</sub></td>
<td><img src="docs/screenshots/einstellungen-seiten.jpg" alt="Einstellungen: Seiten & Funktionen"><br><sub>Einstellungen: Seiten ein- und ausschalten</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/technik.jpg" alt="Technik"><br><sub>Technik & Netzwerk</sub></td>
<td align="center"><img src="docs/screenshots/handy.jpg" alt="Handy-Ansicht" width="200"><br><sub>Handy-Ansicht</sub></td>
</tr>
</table>

<sub>Übersicht, Radar, Satellit, „Graphit“ und „Dramatisch“ zeigen echte Daten; die übrigen Bilder sind im Demo-Modus (`DEMO=1`) mit Testdaten entstanden.</sub>

## Starten

Voraussetzung: Docker mit Compose v2 (ab 2.24).

### Variante A: fertiges Image (empfohlen)

Fertig gebaute Images für **amd64** (PC, NAS mit Intel/AMD), **arm64** (Raspberry Pi 4/5, ARM-NAS) und **armv7** (ältere Raspberry Pi) liegen in der GitHub Container Registry: `ghcr.io/samet04/wettermonitor`. Gebaut werden muss nichts.

    mkdir wettermonitor && cd wettermonitor
    curl -O https://raw.githubusercontent.com/samet04/wettermonitor/main/docker-compose.yml
    curl -o .env https://raw.githubusercontent.com/samet04/wettermonitor/main/.env.example   # optional, Einstellungen anpassen
    docker compose up -d

Oder ohne Compose:

    docker run -d --name wettermonitor --restart unless-stopped -p 8090:8080 \
      -v wetter-data:/data -e TZ=Europe/Berlin ghcr.io/samet04/wettermonitor:latest

**Aktualisieren:** `docker compose pull && docker compose up -d` (oder in der Docker-App des NAS das Image neu laden und den Container neu erstellen). Die Einstellungen bleiben im Daten-Volume erhalten. Tags: `latest` (neuestes Release) oder eine feste Version wie `1.5`.

Auf einem NAS mit Docker-App (UGREEN, Synology Container Manager, QNAP Container Station …): neues Projekt anlegen, den Inhalt der `docker-compose.yml` einfügen und starten.

### Variante B: selbst bauen

    git clone https://github.com/samet04/wettermonitor.git
    cd wettermonitor
    cp .env.example .env      # Einstellungen anpassen (Ort, Home Assistant …) – optional
    # in der docker-compose.yml „image:“ auskommentieren und „build: .“ aktivieren
    docker compose up -d --build

Dann `http://<server>:8090` im Browser öffnen (am Monitor mit F11 / Kiosk-Modus).
Ort ändern: Zahnrad oben rechts → Stadt oder PLZ eintippen → auswählen.
Der Ort wird im Volume gespeichert und gilt für alle Displays.

Alle Einstellungen per Umgebungsvariable stehen kommentiert in **`.env.example`**. Zugangsdaten (Home-Assistant-Token, Telegram, `API_TOKEN` …) gehören nur in deine eigene `.env`, die nicht mit veröffentlicht wird (`.gitignore`). Ohne `.env` startet der Monitor mit Standardwerten (Berlin, ohne Home Assistant).

Ältere Compose-Version ohne `required: false`? Dann die beiden Zeilen `path:`/`required:` in der `docker-compose.yml` durch `- .env` ersetzen und die `.env` anlegen.

## Sprache

Die Oberfläche gibt es auf Deutsch und Englisch: Einstellungen → Anzeige → **Sprache** (gilt für alle Displays), oder `WM_LANG=en` in der `.env`, oder für ein einzelnes Gerät `?lang=en` an die Adresse hängen. Push-Nachrichten und Sprachansage folgen der eingestellten Sprache. Texte, die von außen kommen (DWD-Warnungstexte, Nachrichten, Kalender, Namen aus Home Assistant), bleiben so, wie die Quelle sie liefert.

## Einheiten

Einstellungen → Anzeige → **Einheiten**: *Metrisch (°C, mm)* oder *US (°F, in)*; **Windeinheit**: km/h, m/s, Beaufort, mph oder Knoten. Alternativ `WM_UNITS=imperial` in der `.env` oder `?units=imperial` für ein einzelnes Gerät. Umgerechnet wird nur die Anzeige; die Karten auf der Radar-Seite behalten die Skalen ihrer Quelle (°C, mm). Sensoren aus Home Assistant erscheinen in der Einheit, die Home Assistant liefert.

## Sicherheit

- Gedacht fürs **Heimnetz**. Ohne Passwort sind Einstellungen, Listen und die Debug-Seite ohne Anmeldung erreichbar.
- **Optionaler Passwortschutz:** `WM_PASSWORD=…` in der `.env` setzen. Anschauen bleibt für alle offen; wer Einstellungen oder Orte ändert oder Smart-Home-Geräte schaltet, wird einmal pro Gerät nach dem Passwort gefragt („Auf diesem Gerät merken“ hält 30 Tage; *Einstellungen → Gerät & Design → Jetzt sperren* beendet die Freigabe). Nach fünf Fehlversuchen ist 5 Minuten Pause. Die Android-App oder Skripte können stattdessen `API_TOKEN` als `Authorization: Bearer …` schicken. Passwort vergessen? `WM_PASSWORD` ändern oder entfernen und den Container neu starten.
- Nicht ungeschützt ins Internet stellen. Für Zugriff von außen (Android-App, Cloudflare Tunnel o. Ä.) `API_TOKEN` setzen – dann brauchen Zugriffe von außerhalb des Heimnetzes das Token.
- Der Home-Assistant-Token bleibt auf dem Server und wird nie an Browser ausgeliefert.
- Der Container läuft als normaler Benutzer (uid 10001), nicht als root. Den Docker-Socket nur bei Bedarf und nur lesend einbinden.

## Inhalt

* aktuelles Wetter: Temperatur, Wind, Luftfeuchtigkeit, Regenwahrscheinlichkeit
* die nächsten drei Tage
* DWD-Warnungen (Stufe 1 gelb, 2 orange, 3 rot, 4 violett), dezent oben; Klick öffnet Details
* Regenradar des DWD (Verlauf 90 Min. + Prognose 60 Min.), automatische Aktualisierung alle 5 Min.

## Datenquellen

| Was | Quelle |
|---|---|
| Wetter | Open-Meteo (DWD-ICON-Modelle, kein API-Key) |
| Ortssuche | Open-Meteo Geocoding; Postleitzahlen zusätzlich über OpenStreetMap Nominatim (alle Länder) |
| Warnungen | DWD über Bright Sky (`api.brightsky.dev/alerts`) |
| Radar | DWD GeoServer WMS `maps.dwd.de` (`Niederschlagsradar`, `Radar_wn-product_1x1km_ger`) |
| Wetterkarten, Satellit | DWD GeoServer (`maps.dwd.de`), EUMETSAT EUMETView (`view.eumetsat.int`) |
| Grundkarte | Esri World Dark Gray, Rückfall OpenStreetMap (änderbar mit `TILE_URL`) |
| Information | RSS-Feeds (Standard Tagesschau), OpenLigaDB, aWATTar |
| Amerika: Radar, Satellit, Blitze, Warnkarte | NOAA nowCOAST (`nowcoast.noaa.gov`), Iowa Environmental Mesonet (`mesonet.agron.iastate.edu`), NASA GIBS (`gibs.earthdata.nasa.gov`) |
| Amerika: Warnungen | National Weather Service (`api.weather.gov`) |

Der Container braucht ausgehenden Internetzugriff auf diese Hosts.

**Nutzungsbedingungen der Datenquellen** – der Monitor zeigt die Quellenangaben an; bitte nicht entfernen:
- **Deutscher Wetterdienst:** Geodaten unter CC BY 4.0 bzw. GeoNutzV, Quelle „Deutscher Wetterdienst“ nennen.
- **Open-Meteo:** kostenlos für nicht-kommerzielle Nutzung, Daten unter CC BY 4.0. Für kommerzielle Nutzung ist ein Tarif von Open-Meteo nötig.
- **EUMETSAT:** Bilder mit Quellenangabe „© EUMETSAT“; es gelten die Datenrichtlinien von EUMETSAT.
- **NOAA / National Weather Service, NASA GIBS:** Daten der US-Regierung, frei nutzbar; Quellenangaben bitte stehen lassen. **Iowa Environmental Mesonet** (Iowa State University) stellt die Karten kostenlos bereit – bitte nicht überlasten.
- **Esri / OpenStreetMap:** Quellenangabe „© Esri, © OpenStreetMap-Mitwirkende“; die Nutzungsbedingungen von Esri und die Tile Usage Policy von OpenStreetMap gelten. Bei viel Verkehr einen eigenen Kachelanbieter per `TILE_URL` eintragen.
- Bitte die Dienste schonen: Kachel-Vorladen und Archiv sind standardmäßig aus (siehe „Karten-Cache“).

## Kartenregion: Europa oder Amerika

Einstellungen → Orte → **Kartenregion** schaltet die Seite „Radar & Karten“ zwischen *Europa* (DWD, EUMETSAT) und *Amerika* (kostenlose US-Quellen) um. *Automatisch* (Standard) richtet sich nach dem Hauptort: westlich von 30° W gilt Amerika. Alternativ `WM_REGION=us` in der `.env`. Radar und Warnungen auf der Wetterseite nehmen immer die Quelle, die zum angezeigten Ort passt – ein US-Ort im Wechsel bekommt also auch im Europa-Modus US-Radar und NWS-Warnungen.

Karten in der Region Amerika:

| Gruppe | Karten | Quelle |
|---|---|---|
| Radar | Radar (MRMS-Mosaik, ca. 7 Std. Verlauf), NEXRAD (48 Std.), gemessener Regen 1 h / 24 h / 72 h | NOAA nowCOAST, Iowa Environmental Mesonet |
| Satellit | GeoColor Ost & West, Luftmassen (NASA GIBS, ca. 1–2 Std. Verzögerung); Infrarot, sichtbar, Wasserdampf, Kurzwelle, Schnee/Eis (GOES, alle 5 Min.) | NASA GIBS, NOAA nowCOAST |
| Gefahren | Blitzdichte, NWS-Warnungen (antippen für Details), Unwetter-Polygone (Tornado, schweres Gewitter, Sturzflut), Hurrikane | NOAA nowCOAST, NWS, Iowa Environmental Mesonet, NHC |
| Vorhersage | Temperatur, Wind, Luftdruck, Regen 6 h, UV-Index | DWD ICON (global) |

Für Amerika gibt es keinen Nowcast und kein Stormtracking mit Gewitterzellen (keine kostenlose Quelle); der Gewitter-Modus nutzt dort Radar, Blitze, Unwetter-Polygone und Warnungen. Alle US-Quellen sind kostenlos und brauchen keinen API-Key. Bei einer Postleitzahl zeigt die Ortssuche Treffer aus allen Ländern; in der Region Amerika stehen US-Orte oben, sonst deutsche und europäische.

## Lizenz

Der Wettermonitor steht seit Version 1.4 unter **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.de)** (`LICENSE`): Nutzen, verändern und weitergeben ist **nicht kommerziell** erlaubt, mit Namensnennung und Link auf dieses Repository; veränderte Fassungen müssen unter derselben Lizenz weitergegeben werden. Die Versionen 1.0–1.3 erschienen unter der MIT-Lizenz. Kommerzielle Nutzung? Bitte über GitHub melden. Mitgeliefert werden: Leaflet (BSD-2-Clause, `app/static/vendor/leaflet/LICENSE`), QR Code Generator von Kazuhiko Arase (MIT, Hinweis in `app/static/vendor/qrcode.js`) und die Schrift Inter (SIL Open Font License 1.1, `app/static/fonts/OFL.txt`).

## Vorschau aller Wetterlagen

    http://<server>:8090/?preview=1                      automatischer Durchlauf
    http://<server>:8090/?scene=thunder&phase=night&warn=3

`scene`: clear, mostly, partly, cloudy, fog, drizzle, rain, heavy, snow, thunder
`phase`: night, dawn, day, dusk · `warn`: Stufen, z. B. `1,3` · `temp`: Temperatur
Mit `DEMO=1` liefert der Server komplett synthetische Daten (auch Radar), ganz ohne Internet.

## Hinweise

* Die Seite skaliert eine feste 1920×1080-Fläche auf jedes Fenster und bleibt immer 16:9.
* Auf schwacher Hardware schaltet die Oberfläche automatisch Unschärfe-Effekte und Partikel herunter.
* Ohne `WM_PASSWORD` gibt es keine Anmeldung: Wer die Seite im Netzwerk erreicht, kann Einstellungen ändern (siehe [Sicherheit](#sicherheit)).


## Neu: Bedienung & Ansichten

- **Kacheln antippen/anklicken**: Tageskacheln (Morgen, Dienstag, …) öffnen Tagesdetails (Morgens/Mittags/Abends/Nachts + Stundenverlauf); Wind-, Feuchte- und Regenkachel öffnen jeweils eigene Details. Die Kachel vergrößert sich weich und kehrt beim Schließen (X, Esc, Klick) an ihren Platz zurück.
- **Regenradar ausblenden** (Radar-Symbol oben rechts oder Taste `R`): rechts erscheinen stattdessen die weiteren vier Tage.
- **Fokus-Modus** (Symbol oben rechts oder Taste `F`): nur das aktuelle Wetter, keine Kacheln.
- **Einstellungen** (Zahnrad): Ort, Ansicht, rechte Spalte, Windeinheit (km/h, m/s, Beaufort), Animationen (voll/reduziert). Ansicht/Anzeige werden pro Display im Browser gespeichert; per URL überschreibbar: `?view=focus&radar=0&wind=ms&anim=reduced`.

## Karte & Radar

- Die Grundkarte nutzt jetzt schlüsselfreie Kacheln (Esri Dark Gray, Rückfall OpenStreetMap). Anpassbar mit `TILE_URL`, `TILE_LABELS_URL`, `TILE_FALLBACK_URL`, `TILE_ATTRIBUTION`, `TILE_MAX_ZOOM`.
- Radarebenen: `RADAR_LAYER_PAST`, `RADAR_LAYER_FCST`. Die Zeitschritte werden aus dem WMS-GetCapabilities des DWD gelesen.
- Diagnose, falls keine Prognose erscheint: `http://<server>:<Port>/api/radar/debug` aufrufen (zeigt gefundene Zeiten je Ebene) sowie `docker logs wettermonitor`.


## Sensorseite /aussen (Home Assistant)

`http://<server>:<Port>/aussen` zeigt Außentemperatur und Luftfeuchtigkeit aus Home Assistant mit 24-Stunden-Verlauf. In der `.env` eintragen: `HA_URL` (z. B. `http://192.168.1.10:8123`), `HA_TOKEN` (langlebiges Zugriffstoken: Profil → Sicherheit) und `HA_SENSORS` (`entity_id|Name`, Komma-getrennt; der erste Sensor ist der große Wert). Das Token bleibt auf dem Server.
Beide Seiten im Wechsel anzeigen (z. B. am Pi): `http://<server>:<Port>/?swap=45` – wechselt alle 45 Sekunden.

## Warnungen

Neue Warnungen erscheinen zuerst eine Minute lang als großes Fenster mit allen Informationen und schrumpfen danach zu einer Pille neben der Uhr (Klick auf die Pille öffnet das Fenster wieder). Unter Einstellungen → „Testwarnung" lässt sich jede Stufe 10 Sekunden lang ausprobieren. Das Symbol mit dem Thermometer oben rechts öffnet `/aussen`, das Wolkensymbol dort führt zurück.

## Leistungsstufen

Einstellungen → „Leistung": **Hoch** (alle Effekte), **Ausgewogen** (weniger Regen/Schnee, keine Glas-Unschärfe), **Sparsam** (zusätzlich ruhige Wolken, 30 Bilder/s, einfachere Schatten – für den Raspberry Pi 4), **Minimal** (stehendes Bild). Per Adresse vorgebbar: `?perf=high|mid|low|min` (das alte `?anim=reduced` entspricht „Ausgewogen").

## Theme „Liquid Glass"

Einstellungen → „Design" → „Liquid Glass" (oder `?theme=liquid`). Optisch an [QuickLiquid](https://github.com/amarnath3003/quickLiquid) angelehnt, aber reines CSS: Glas mit Randlicht, federnde Druck-Animation, Einblend-Animation, mitlaufendes Licht am Mauszeiger (nur Leistung „Hoch") und ein gleitender Auswahl-Indikator in den Schaltern. Die echte Lichtbrechung der Bibliothek (SVG-Filter) wird nicht mehr benutzt, weil sie auch auf starken PCs ruckelte. Nur große Flächen haben einen Hintergrundfilter; bei „Sparsam"/„Minimal" entfällt er ganz.

## Neue Funktionen (Einstellungen → Seitenleiste)

Die Einstellungen haben jetzt Kategorien: **Orte · Anzeige · Hinweise · Himmel & Umwelt · Nacht & Zeitplan · Home Assistant · Gerät & Design**.
Alles außer *Design* und *Leistung* wird auf dem Server gespeichert und gilt für **alle Displays** (und die Handy-Fernbedienung).

- **Rechte Spalte, vier Anzeigen:** Regenradar, Weitere Tage, *Nächste 24 Stunden* (Temperatur, Regen, Wind, gefühlt) und *Himmel & Umwelt*. Mehrere gleichzeitig eingeschaltet → Wechsel im Takt; Knopf oben (Radar-Symbol) oder Taste `R` schaltet von Hand weiter.
- **Hinweise unter der Temperatur:** Regenhinweis („Regen in ca. 25 Min. · dauert ca. 45 Min.“, aus den 15-Minuten-Daten von Open-Meteo), Kleidungs-/Aktivitätstipps (Jacke, Schirm, Wäsche, Grillen, Radfahren, UV, Sturm) und Messwert-gegen-Vorhersage (Home Assistant). Passt nicht alles nebeneinander, wechseln die Hinweise seitenweise.
- **Himmel & Umwelt:** Sonnenbogen, Mondphase, UV-Index, Luftqualität und Pollenflug (Open-Meteo/CAMS, Pollen nur in der Saison), Pegelstand der nächsten Messstelle im Umkreis von 30 km (PEGELONLINE). Jede Karte einzeln schaltbar.
- **Mehrere Orte:** Hauptort + bis zu 6 weitere Orte, optional im Wechsel (30 s bis 5 Min.).
- **Nachtmodus:** zu festen Zeiten abdunkeln oder schwarz. Antippen weckt für 1 Minute. Ein Browser kann den Monitor nicht ausschalten; am Raspberry Pi (Bookworm/labwc) geht das z. B. per Cron:
  `wlr-randr --output HDMI-A-1 --off` (abends) und `wlr-randr --output HDMI-A-1 --on` (morgens). Den Ausgangsnamen zeigt `wlr-randr`.
- **Zeitplan:** z. B. ab 6 Uhr 24-Stunden-Ansicht, ab 10 Uhr Radar, ab 18 Uhr die Seite „Außen“.
- **Home Assistant:** Sensoren für die Seite „Außen“ direkt im Menü auswählen (bis zu 8; ab 4 Sensoren als Kacheln), Vergleich Messwert ↔ Vorhersage mit „Ø Abweichung heute“. Optional meldet der Server Ereignisse an HA: `wettermonitor_warnung`, `wettermonitor_frost`, `wettermonitor_sturm`, `wettermonitor_hitze`. Beispiel-Automation:
  ```yaml
  trigger:
    - platform: event
      event_type: wettermonitor_sturm
  action:
    - service: cover.open_cover
      target: { entity_id: cover.wohnzimmer }
  ```
- **Offline-Anzeige:** Fällt die Verbindung aus, zeigt der Monitor die letzten Daten mit „Stand HH:MM“.
- **Handy-Fernbedienung:** `http://<NAS-IP>:<Port>/remote` – Anzeige, Ort, Nachtmodus, Testwarnung und „Displays neu laden“.

## Noch mehr Funktionen

**Raumluft (CO₂-Monitor aus Home Assistant)** – Sensoren im Menü unter *Raumluft* auswählen oder per `ROOM_CO2`, `ROOM_HUM`, `ROOM_TEMP` setzen. Ab 1000 ppm erscheint eine **gelbe** Meldung „Bitte lüften“, ab 1500 ppm eine **rote** „Dringend lüften!“ – auf der Hauptseite und auf `/aussen`, mit Lüftungstipp passend zur Außentemperatur. „Verstanden“ blendet die Meldung 15 bzw. 5 Minuten aus. Schwellen einstellbar.

**Neue Anzeigen (rechte Spalte):** *Wochenübersicht* (10 Tage mit Temperaturband, Regen, Sonnenstunden) und *Tipps & Raumluft* (Raumluft-Verlauf, Joggen/Wäsche/Gießen, Sonnenstunden, Niederschlag 7 Tage zurück/voraus und letzte 24 h).

**Weitere Funktionen (alle im Einstellungsmenü schaltbar):** Regen-Countdown als große Einblendung, Frost-/Hitzewarnung für Pflanzen, Nachtmodus nach Sonnenuntergang, Wischgesten, Uhr bei Inaktivität, Jahreszeiten-Deko, Export/Import der Einstellungen, Statusseite `/status`.

**Home Assistant:** Bei aktivierter Meldung („Ereignisse an Home Assistant melden“) legt der Monitor zusätzlich die Sensoren `sensor.wettermonitor_temperatur`, `_boeen`, `_regen_in_min` (−1 = kein Regen in Sicht) und `_warnstufe` an – damit lassen sich Automationen bauen (statt MQTT, ohne zusätzlichen Broker).

## Alltag, Fenster, Ansagen & Push (neu)

**Panel „Alltag & Zuhause“** (Einstellungen → Anzeige → Rechte Spalte, Karten unter „Himmel & Umwelt“ einzeln schaltbar):
Wäsche-Trockenindex (0–100 aus Luftfeuchte, Wind, Wolken, Regen – mit bester Zeit zum Aufhängen), Luftgefühl (Taupunkt, gefühlte Temperatur),
Sternenhimmel heute Nacht (Wolken + Mondlicht), Heizungs-Tipp (heute gegen morgen), Chronik & Rekorde (Tagesrekord, Mittel seit 2010,
letzte 30 Tage – aus dem Open-Meteo-Archiv, ca. 5 Tage verzögert) und frei wählbare **Zuhause-Kacheln**.

**Fenstersensor.** Einstellungen → Raumluft → Fenstersensor, oder `ROOM_WINDOW` in der `.env`.
„an“ bedeutet offen – zeigt der Monitor es vertauscht an, den Schalter „Zustand umkehren“ einschalten.
Bei offenem Fenster bleibt die CO₂-Meldung aus (du lüftest ja schon). Ist die Luft wieder frisch (unter 700 ppm), steht unter der Temperatur
„Fenster kann wieder zu“. Bleibt das Fenster bei Kälte zu lange offen (einstellbar: nach 10/20/30/60 Min., unter 0/5/10/15 °C), erscheint ein
blaues Fenster „Fenster ist noch offen“.

**Zweiter Raum.** Einstellungen → Raumluft → Zweiter Raum: eigener CO₂-/Feuchte-/Temperatur-/Fenstersensor, eigene Karte, eigene Meldung mit Raumnamen.

**Vergleich zu gestern und Heizungs-Tipp** erscheinen als Hinweise unter der Temperatur (Einstellungen → Hinweise).

**Zuhause-Kacheln (Strom, Solar).** Einstellungen → Home Assistant → Kacheln: bis zu 4 Sensoren (z. B. Solarleistung, Hausverbrauch) werden groß angezeigt.
Alternativ per `HA_TILES: "sensor.solar_leistung|Solar,sensor.hausverbrauch|Verbrauch"`.

**Sprachansage** (Einstellungen → Ansagen & Push). Nutzt die Sprachausgabe von Chromium. Am Raspberry Pi:
```bash
sudo apt install speech-dispatcher espeak-ng      # deutsche Stimme: espeak-ng -v de
```
und Chromium mit `--autoplay-policy=no-user-gesture-required` starten (sonst blockiert der Browser Ton ohne vorherige Berührung).
Mit „Ansage testen“ prüfen. Gesprochen wird bei neuer Unwetterwarnung, Regen in Kürze, CO₂-Meldung und Fenster in der Kälte
(jede Ansage höchstens alle 15–60 Minuten).

**Push aufs Handy** (auch wenn kein Display an ist). Ziele in der `.env`, Schalter unter Einstellungen → Ansagen & Push:
```sh
HA_NOTIFY=notify.mobile_app_dein_handy   # Dienst der Home-Assistant-App (Entwicklerwerkzeuge → Aktionen → "notify.mobile_app_…")
# oder Telegram: Bot mit @BotFather anlegen, mit dem Bot schreiben, Chat-ID z. B. über @userinfobot
TELEGRAM_TOKEN=123456:ABC…
TELEGRAM_CHAT=123456789
```
Gemeldet wird: Wetterwarnung ab Stufe 2, Regen in 15 Minuten, Nachtfrost, Fenster zu lange offen bei Kälte, CO₂ über dem Alarmwert länger als 10 Minuten
(jede Meldung einmal pro Ereignis). „Testnachricht senden“ prüft die Einrichtung. Tokens gehören nur in die `.env`, nicht weitergeben.

**Mehrere Orte im Wechsel** gab es schon: Einstellungen → Orte → „Orte im Wechsel anzeigen“.


## Mehrere Seiten & Meldungen (neu)

Unten rechts sitzt eine Leiste zum Wechseln: **Wetter · Zuhause · Smart Home · Information · Technik**. Nach einigen Sekunden ohne Berührung wird sie abgedunkelt; nach der eingestellten Zeit (Standard 5 Min.) springt der Monitor von selbst zurück zum Wetter. Von der Handy-Fernbedienung (`/remote`) kannst du jede Seite aufrufen. Alles einstellbar unter **Einstellungen → Seiten & Funktionen**.

| Seite | Adresse | Inhalt |
|---|---|---|
| Zuhause | `/zuhause` | Kalender (iCal-Links), Einkaufsliste, To-do, Pinnwand (Nachricht erscheint auf allen Displays), Küchentimer, Countdowns |
| Smart Home | `/smart` | Lichter/Schalter/Szenen/Rollläden/Thermostate schalten, Wer ist zuhause, Türkamera, Musik-Steuerung, „Gerät läuft“ |
| Information | `/info` | Nachrichten (RSS), Bundesliga (OpenLigaDB), Strompreis mit günstigsten 3 Stunden (aWATTar) |
| Technik | `/technik` | CPU/RAM/Temperatur/Speicher, Docker-Container, Netzwerk-Check, QR-Code fürs Gäste-WLAN |

**Meldungen oben:** Bei jeder Änderung des Fenstersensors erscheint auf *allen* Seiten und Displays oben „Fenster geöffnet“ bzw. „Fenster geschlossen“ (abschaltbar unter Raumluft → „Meldung bei jeder Änderung“; mit Sprachansage und optional als Push aufs Handy). Ebenso: Türklingel (mit Kamerabild), „Waschmaschine ist fertig“, neue Pinnwand-Nachricht. Unter Ansagen & Push gibt es Testknöpfe.

Hinweise zur Einrichtung:
- **Kalender**: iCal-Link in Einstellungen eintragen oder `CAL_URLS` setzen. Einfache Wiederholungen (täglich/wöchentlich/monatlich/jährlich) werden unterstützt.
- **Smart Home**: braucht `HA_URL`/`HA_TOKEN`. Es lassen sich nur Geräte steuern, die du in den Einstellungen ausgewählt hast.
- **Gerät fertig**: Leistungssensor (W) der Steckdose wählen; „fertig“ wird gemeldet, wenn das Gerät mindestens 2 Min. lief und dann 3 Min. unter dem Schwellwert (Standard 10 W) bleibt.
- **Docker-Status**: Socket nur lesend einbinden (auskommentierte Zeile in der docker-compose.yml). Ohne Socket zeigt die Karte einen Hinweis.
- Listen, Pinnwand und Einstellungen liegen im Datenvolumen `/data`.

## Seite „Radar & Karten“ (neu)

Unter `/radar` (Leiste unten: **Radar**) gibt es eine eigene Kartenseite mit DWD-Daten. Die Karte lässt sich mit Finger/Maus verschieben und zoomen.

- **Zeitachse mit Wischregler**: Niederschlagsradar, RADOLAN RW, 24h-Summe und NEXRAD bis zu **48 Stunden zurück**, RADOLAN RY bis 24 Std. (Verlauf wählbar: 1 / 3 / 8 / 24 / 48 Std.; bei 24/48 Std. zeigt der Player ein Bild alle 10/20 Minuten), Radar + Nowcast mit 2 Stunden Vorhersage, Satellit bis 48 Std. zurück.
- **Abspielgeschwindigkeit** einstellbar (1×, 2×, 4×, 8×), Pause/Abspielen, Leertaste und Pfeiltasten; **Deckkraft** der Ebene einstellbar. Letzte Wahl (Karte, Tempo, Verlauf) wird für alle Displays gemerkt.
- **Karten**: Niederschlag, Radar + Nowcast, RADOLAN, **Blitze**, **Warnungen** (auf die Karte tippen → alle Warnungen des Ortes mit Beschreibung und Empfehlung), **Stormtracking** (Gewitterzellen, Zugbahn, Vorhersagekegel; tippen → Zelldaten wie Hagelwahrscheinlichkeit), **Pollenflug**, Satellit, Temperatur, Wind, Luftdruck, Regenmenge, Strahlung.
- Die Bilder werden vom Server geladen und zwischengespeichert, mehrere Displays teilen sich die Abrufe.
- Die Radar-Ansicht auf der Wetterseite bleibt unverändert; die neue Seite ist die Vollversion.

## Handy-Ansicht (neu)

Die Weboberfläche passt sich automatisch an Smartphones an (Bildschirmbreite ≤ 820 px). Am Rechner, Tablet quer und auf dem Pi/Kiosk (1920×1080) bleibt alles wie bisher.

- **Wetter**: Himmel/Wolken als Hintergrund, darüber eine scrollende Spalte (Temperatur, Hinweise, Kennzahlen, 3 Tage). Unter den Tagen wählst du per Tab die Anzeige: Radar, Tage, Stunden, Woche, Himmel, Tipps, Alltag. Es wird am Handy nicht automatisch weitergeblättert.
- **Radar & Karten**: Karte oben, darunter Player (Zeitleiste, Verlauf 1/3/8/24/48 Std., Tempo, Neu laden) und Kartenauswahl; Zoom per Finger oder +/−.
- **Zuhause, Smart Home, Information, Technik**: Karten untereinander.
- **Seitenleiste** wird unten zur festen Tab-Leiste (blendet nach der eingestellten Zeit aus, Berühren blendet sie wieder ein).
- **Meldungen** („Fenster geöffnet“ usw.) erscheinen oben, Einstellungen als Vollbild mit Tab-Leiste.
- Erzwingen/abschalten: `?mobile=1` bzw. `?mobile=0` an die Adresse hängen. Tipp: Seite im Handy-Browser „Zum Home-Bildschirm“ hinzufügen.
- Noch nicht angepasst: die Außensensor-Seite `/aussen`.

**Karten-Diagnose:** `http://<server>:<port>/api/map/test?layer=Wind` (auch `Satellit`, `Luftdruck`, `Regenmenge`, `Strahlung`) fragt den DWD direkt ab und zeigt, welcher Layer ein Bild liefert (`ok`, `bytes`) oder welcher Fehler kommt.

**Kartenlayer (Stand DWD-GeoServer, Oktober 2026):** Satellit nutzt den 3-Stunden-Layer (einen 15-Minuten-Layer gibt es nicht), Wind/Luftdruck kommen als Windfiedern/Isobaren aus `Icon_reg025`, Regenmenge aus `Icon-eu_reg00625_fd_sl_TOTPREC01H`, und statt „Strahlung“ gibt es den UV-Index (`UVI_Global_CL`), weil der DWD keinen Strahlungs-Layer mehr anbietet.

**Design auf allen Seiten:** „Liquid Glass“ und die Leistungsstufe (Einstellungen → Gerät & Design) gelten jetzt auch auf Radar, Zuhause, Smart Home, Information und Technik. Die Auswahl wird im Browser gespeichert, jedes Gerät hat also sein eigenes Design. Zum Testen geht auch `?theme=liquid` an der Adresse.

**UV-Index:** Statt Player gibt es eine Taste pro Tag (Heute, Morgen, Freitag, …) – so viele, wie der DWD gerade Tage vorhersagt.

**Weitere Karten (neu):** Radar RV, RADOLAN RW, 24h-Summe, Tagesregen · Blitzfläche, Blitzlinien, Zellcluster, Unwetter +1h, Blitzwarnung · Biowetter, UV wolkenlos · Gefühlt, Gefühlt max/min, Regen 24 h. Tageskarten haben Tasten statt Player. Blitzfläche, Blitzlinien, Zellcluster, Unwetter +1h und Blitzwarnung zeigen immer den aktuellen Stand.

**Diagnose erweitert:** `/api/map/test?layer=Gefuehlt` probiert mehrere Anfrage-Varianten (Standard, mit Stilname, mit REFERENCE_TIME) und zeigt bei Fehlern die Antwort des DWD (`antwort`). Die Skala steht jetzt fest unter der Kartenauswahl.

**Skala:** Unter dem Player gibt es eine eigene Leiste mit der Farbskala der gewählten Karte (waagerecht, wenn der DWD sie so liefert) und dem Knopf „⤢ Bild“, der die Skala groß in einem neuen Tab öffnet.

## Satellit (EUMETSAT)
Neue Gruppe **Satellit** mit Meteosat-Bildern von EUMETView (`view.eumetsat.int`, ohne Anmeldung): GeoColour, Echtfarben, Infrarot, Sichtbar, Wolkentyp, Nebel (MTG, alle 10 Min.) sowie Gewitter-RGB, Luftmassen, Wasserdampf (MSG, alle 15 Min.). Die Bilder sind ca. 30 Min. alt. Quelle: © EUMETSAT. Diagnose wie bei den anderen Karten: `/api/map/test?layer=SatGeo`.

### Satellit: Europa, Verlauf, Vorladen
- EUMETSAT-Bilder decken ganz Europa ab (25° W – 45° O, 30° – 72° N), Verlauf bis 48 Std. (Knöpfe 24/48 Std.).
- Beim Serverstart und danach alle 2 Min. werden alle Karten in den Server-Cache vorgeladen (Satellit: letzte 8 Std.). Cache-Größe `MAP_CACHE_MB` (Standard 400), Vorladen abschaltbar mit `MAP_WARM=0`.

## Vollbild, Auto-Update, Seitenübergang
- **Vollbild** (Knopf ⛶ links an der Karte, Taste `F`): Karte füllt den ganzen Bildschirm. Einmal tippen blendet Player, Skala und Zoom ein, nach ca. 4,5 Sekunden ohne Berührung verschwinden sie wieder. Beenden mit ✕ oder `Esc`.
- **Auto-Update** (Karten mit Verlauf, z. B. Radar und alle Satelliten): jede Minute wird nach neuen Bildern gesucht. Sie kommen automatisch dazu, älteste fallen heraus, der Player spielt sie mit ab. Steht der Player auf Pause am letzten Bild, springt er zum neuesten.
- **Weicher Seitenwechsel**: aus-/einblenden, auf der Radarseite fahren Karte, Leiste und Player nacheinander ein (aus bei „Bewegung reduzieren“).
- Neue Satellit-Karten: Rapid Scan, Regenrate, Blitze (Sat.), Schnee, Wolkenphase, Gewitter-Zellen, Labilität (K-Index), Staub, Vulkanasche, Brände.

## Kachel-Modus, Gewitter-Modus, Multiview (Radar-Seite)
Oben in der rechten Leiste: **Karte · Gewitter · Multiview**.
- **Scharf (Kachel-Modus)**: bei jeder EUMETSAT-Satellitenkarte unter der Info „Bild: Schnell | Scharf“. *Schnell* = bisheriger Modus (ein Bild, Server-Cache). *Scharf* = der Browser lädt Kacheln direkt von `view.eumetsat.int` passend zum Ausschnitt, beim Hineinzoomen wird es scharf (max. 24 Zeitschritte). Pi/Handy müssen EUMETSAT direkt erreichen. Wird gemerkt.
- **Gewitter-Modus**: mehrere Karten übereinander an einer gemeinsamen Zeitachse. Auswahl per Haken (Standard / Alle / Keine): Satellit (Gewitter-RGB, Infrarot, Wolkentyp, Regenrate, Labilität, Gewitter-Zellen, Blitze), Radar (Niederschlag, RV, Radar+Nowcast), Blitze & Zellen (Blitze, Blitzfläche, Blitzlinien, Zellcluster, Stormtracking), Warnungen (Unwetter +1h, Blitzwarnung, Warnungen). Klick auf die Karte zeigt Details zu Warnungen/Zellen. Die Auswahl wird gespeichert.
- **Multiview**: 2 oder 4 Felder, jedes mit eigener Karte, gemeinsamer Player, gekoppelter Ausschnitt. Feld antippen (blauer Rahmen), dann rechts eine Karte wählen.
- Vollbild und Auto-Update funktionieren in allen Modi.

### Skala
Die Skala wird jetzt selbst gezeichnet (Farben + Beschriftung aus der JSON-Legende des GeoServers) und passt sich immer der Breite an – kein seitliches Scrollen. Zu viele Beschriftungen werden automatisch ausgedünnt. Falls ein Layer keine JSON-Legende liefert, wird weiter das Legendenbild angezeigt. Test: `/api/map/scale?layer=UV`.

## Gewitter-Fenster
Kommt eine Gewitterwarnung (Ereignis/Überschrift enthält „Gewitter“), erscheint zuerst wie gewohnt die Meldung. Sobald sie geschlossen wird, öffnet sich ein Fenster mit dem **Gewitter-Monitor** (Radar-Seite im Gewitter-Modus als Einbettung `/radar?embed=1&mode=storm`, mit Ringen 25/50/100 km) und schließt sich nach der eingestellten Zeit selbst (Standard 1 Minute).
- Einstellungen → *Gerät & Design* → **Gewitter-Fenster**: an/aus, Anzeigedauer 30 s / 1 / 2 / 3 Min., Knopf **„Gewitter-Fenster testen“** (zeigt Test-Warnung, danach das Fenster).
- Auch auf der Fernbedienungs-Seite als Knopf „Gewitter-Fenster“.
- Seitenwechsel Wetter ↔ Außen blenden jetzt weich aus und ein (wie bei Radar).
- **Ebenen** des Gewitter-Fensters wählst du in Einstellungen → Gerät & Design → Gewitter-Fenster → „Angezeigte Ebenen“ (Standard: Niederschlag, Blitzdichte, Gewittercluster, Zugbahnen). Unabhängig vom Gewitter-Modus der Radar-Seite.
- **Warn-Pop-up sichtbar**: gleiche Stelle, 15 s bis 5 Min. (Standard 1 Min.).

**Seitenwechsel ohne Himmel-Reset:** Der zuletzt angezeigte Himmel (Wetter, Tageszeit, Wolken) wird im Browser gemerkt und beim Laden einer Seite sofort wieder gezeigt – kein kurzes „sonnig“ mehr.

## Kartenschärfe
- **Warnungen, Blitze, Pollen & Co. (statische DWD-Karten)** werden jetzt als scharfe Kacheln geladen, die der Monitor beim DWD abholt und zwischenspeichert (`/api/map/tile`). Beim Hineinzoomen bleiben Gemeindegrenzen und Flächen messerscharf.
- **Zeitabhängige DWD-Karten (Radar, Nowcast, …)**: Im Player erscheint der Schalter **Bild: Schnell / Scharf**. „Schnell“ (Standard) lädt ein Gesamtbild und spielt flüssig ab, „Scharf“ lädt Kacheln (bis zu 24 Zeitschritte).
- **Radar weich statt eckig:** Die Radardaten selbst sind 1 km groß. Der Monitor lädt sie jetzt mit etwa 1 Pixel je km und der Browser filtert beim Zoomen weich. Mit `MAP_RADAR_SMOOTH=0` in der `.env` gibt es wieder das alte Bild.
- Alle Gesamtbilder haben jetzt das Seitenverhältnis des Kartenausschnitts (quadratische Pixel, mehr Auflösung nach Norden/Süden).
- **Kacheln vorab laden (optional, `MAP_TILE_WARM=1`):** Der Server holt die Kacheln für Radar, Warnungen, Blitze usw. selbst rund um deine Orte, in mehreren Zoomstufen (Zoom 9 nur für die letzten 4 Std.) und für den ganzen Verlauf, und legt sie unter `/data/mapcache` ab. Beim Zoomen und Abspielen kommen sie daher sofort aus dem Cache. Standardmäßig aus, weil es viele Anfragen beim DWD erzeugt; ohne Vorladen werden Kacheln beim ersten Ansehen geholt und dann zwischengespeichert. Einstellbar per Umgebungsvariable: `MAP_TILE_WARM` (1 = an), `MAP_TILE_ZOOMS` (Standard `5,6,7,8,9`, Kachel-Zoom = Kartenzoom − 1), `MAP_TILE_RADIUS_KM` (Standard 140), `MAP_TILE_HOURS` (Standard 24), `MAP_WORKERS` (4), `MAP_TILE_WORKERS` (3) und `MAP_DWD_PARALLEL` (8) für die Parallelität; Archiv-Tage funktionieren auch im Scharf-Modus (Kacheln, solange der DWD den Zeitschritt noch vorhält, sonst Bildmodus), `MAP_TILE_LAYERS` (`auto` = Radar, Gefahren, DWD-Satellit; `all` oder eine Kommaliste). Das erste Befüllen dauert eine Weile (einige tausend Kacheln je Radarkarte), danach kommen nur noch neue Zeitschritte dazu.
- **Ausfall-Hinweis:** Ist der DWD- oder EUMETSAT-Kartendienst nicht erreichbar (5 Fehler in Folge, z. B. Wartungsseite „steht derzeit nicht zur Verfügung“ oder 503), zeigt die Radar-Seite oben auf der Karte einen roten Hinweis; die Debug-Seite ebenso. Solange der Ausfall anhält, fragt der Server dort gar nicht mehr an, sondern antwortet sofort mit dem letzten Stand aus dem Cache (sonst würden hängende Abrufe alle Verbindungen des Browsers belegen und auch normale Seiten minutenlang laden). Alle 30 s prüft eine winzige Anfrage, ob der Dienst wieder da ist; dann läuft alles sofort weiter. Abfragbar unter `/api/map/status`.
- **Kein Hängen bei langsamem DWD:** Ein Bildschirm wartet auf eine Kachel höchstens 4 s und auf ein Kartenbild höchstens 8 s (`MAP_WAIT_S`). Dauert der Abruf beim DWD länger, läuft er im Hintergrund weiter und landet im Cache; der Browser bekommt sofort eine Antwort und fragt kurz darauf erneut. Zeitschrittlisten werden im Hintergrund erneuert, angezeigt wird solange die letzte. So belegen langsame Abrufe nicht die nur 6 Verbindungen, die Chrome je Server öffnet.
- **Kartenauswahl:** Unten in der Kartenliste rechts öffnet „✎ Karten auswählen“ einen Dialog, in dem du Karten ein- und ausblendest (einzeln oder ganze Gruppen). Abgewählte Karten verschwinden aus der Liste und werden vom Server nicht mehr vorgeladen. Die Auswahl gilt für alle Bildschirme (Einstellung `radar.hidden`). Denselben Dialog öffnet auch der Knopf **Karten** oben rechts; daneben führt **Debug** zur Debug-Seite.
- **Rücksicht auf den DWD:** Höchstens 8 Anfragen gleichzeitig (`MAP_DWD_PARALLEL`). Vergangene Zeitschritte ändern sich nicht mehr und bleiben 14 Tage im Cache (`MAP_KEEP_DAYS`), statt ständig neu geladen zu werden. Lehnt der Kartendienst ab (8 Fehler in einer Minute, z. B. „503“ oder Zeitüberschreitung), pausiert das Vorladen automatisch 1, 2, 4, 8 bis 16 Minuten; Seitenaufrufe laufen weiter. Die Debug-Seite zeigt die Pause an; dort lässt sie sich mit dem Schalter „Pause bei Ablehnung“ auch abschalten (Einstellung `mapdebug.backoff`).
- **Scharf-Modus mit längerem Verlauf:** Bis 4 Stunden alle 5 Minuten, darüber im 10-Minuten-Raster. Bis 8 Std. höchstens 48 Bilder, bei 24 Std. bis 150 Bilder (10-Minuten-Raster), bei 48 Std. im 20-Minuten-Raster. Der Server lädt standardmäßig 24 Std. vor (`MAP_TILE_HOURS`); 48 Std. werden beim ersten Aufruf nachgeladen.
- Das Einstellungsmenü blendet sanft ein und aus, und beim Wechsel des Designs wächst das neue Design als Kreis aus der Klickstelle (Browser ohne Unterstützung dunkeln kurz ab).
- Warnkarte: Die Ereignisart (z. B. „Windböen“) kommt jetzt aus den DWD-Angaben, Parameter wie „Böen ~55 km/h“ sind auf Deutsch.

## Karten-Cache (Vorladen)
Beim Start lädt der Server alle Karten vor: zuerst überall die jüngsten Bilder, danach im Hintergrund den kompletten Verlauf (z. B. 48 Std. bei Satellit) und die Skalen. Die Bilder liegen zusätzlich auf der Platte (`/data/mapcache` im Volume `wetter-data`) und überleben einen Neustart. Alle 2 Minuten kommen nur neue Bilder dazu. Mit `MAP_WARM=0` werden Kartenbilder erst beim Ansehen geladen.
- `MAP_DISK_MB` (Standard 3000 = 3 GB): maximale Größe des Platten-Caches, älteste Bilder fliegen zuerst raus.
- `MAP_CACHE_MB` (Standard 250): Arbeitsspeicher-Cache.
- Das erste vollständige Vorladen dauert einige Minuten bis Stunden (viele Bilder, EUMETSAT ist gemächlich), danach ist alles sofort da.
- Gewitter-Modus: Knopf **◎ Ringe** blendet die Entfernungsringe aus; für das Gewitter-Fenster gibt es dazu einen Schalter in den Einstellungen.

## Karten-Archiv (Rückblick, optional)
Mit `MAP_ARCHIVE=1` speichert der Server die Bilder ausgewählter Karten dauerhaft (Ordner `/data/archive` im Volume `wetter-data`) und räumt automatisch auf. Standardmäßig aus.
- **Standard-Karten im Archiv:** Niederschlag, Radar RV, Blitzdichte, Satellit GeoColour, Infrarot, Gewitter-RGB, Blitze (Sat.), Regenrate, Wolkentyp. Mit `MAP_ARCHIVE_LAYERS` ändern (`all` = alle Verlaufs-Karten).
- **Aufbewahrung:** `MAP_ARCHIVE_DAYS` (14 Tage) und `MAP_ARCHIVE_MB` (8000 MB); was zuerst überschritten wird, löscht die ältesten Bilder. Grobe Größe: Radar ca. 25 MB/Tag je Karte, Satellit ca. 45 MB/Tag je Karte.
- **Im Player:** Bei archivierten Karten schalten **24 Std. / 48 Std.** automatisch auf das Archiv um, der Knopf **📅** zeigt die gespeicherten Tage (Heute, Gestern, …). Ein Tag läuft komplett durch; **● Live** springt zurück. Auto-Update ist im Archiv aus.
- Gespeichert wird ab dem Update; frühere Tage gibt es nicht rückwirkend. Die Satelliten-Karte „Scharf“ (Kacheln) zeigt keine Archivtage, im Archiv wird automatisch „Schnell“ benutzt.

## Design „Graphit“
Drittes Design neben Standard und Liquid Glass: ruhige dunkle Flächen mit feinen Rändern, zarte Schrift, neutrales Grau mit warmem Akzent; das Wetter bleibt als gedämpfter, grauer Hintergrund (Wolken, Regen) sichtbar. Gilt für alle Seiten (Übersicht, Radar, Außen, Zuhause, Smart Home, Information, Technik). **Eigenes Layout:** Navigation als Icon-Leiste links (alle Seiten), Übersicht mit großer Wetterkarte, Stundenleiste, 7-Tage-Karten und Kennzahlen (Wind, Luftfeuchte, Regen); rechts die normale Spalte (Radar, Tage, Stunden, Woche, Himmel, Tipps, Zuhause).
- Einstellungen → Gerät & Design → **Design: Graphit**. Zum Ausprobieren auch per Adresse: `…/?theme=graphite`.
- Die Optik liegt in `app/static/graphite.css` (Farben oben in der Datei), lässt sich also leicht nachjustieren.

## Design „Dramatisch“
Viertes Design, angelehnt an einen Gewitterhimmel: fast schwarzer, wolkiger Himmel mit warmem Licht am Horizont, große zarte Schrift (Wetterlage in Großbuchstaben-Größe, gedämpft), Flächen nur noch als zarte Rahmen, orange Akzente. Gilt für alle Seiten. **Eigenes Layout der Übersicht:** Seitenpanel links (Status-Kurve, Orte zum Umschalten), riesige Wetterworte, 7 Tage als Wellenlinie mit Temperaturen, Kennzahlen unter dem Wetterwort; rechts die normale Spalte (Radar, Tage, Stunden, …). Die anderen Seiten behalten ihre Anordnung im neuen Stil.
- Einstellungen → Gerät & Design → **Design: Dramatisch**, zum Ausprobieren auch `…/?theme=dramatic`.
- Optik in `app/static/dramatic.css`.

Alle Funktionen bleiben erhalten: Kacheln (Wind, Luftfeuchte, Regen, Tage, Hero) öffnen ihre Detailansicht, der Rundlauf/Knopf für die rechte Spalte, Fokus-Modus (F), Orte und Einstellungen funktionieren wie im Standard; das Stundenband im Graphit-Layout springt zur Stundenansicht. Die Layouts entstehen aus denselben Wetterdaten (`app/static/altview.js`, `alt.css`); Standard und Liquid Glass bleiben unverändert und sind jederzeit wieder wählbar.

## Speicherort
Alles Gespeicherte (Einstellungen, `mapcache/`, `archive/`) liegt im Docker-Volume `wetter-data`; es bleibt bei Updates erhalten. Der Monitor ist unter Port **8090** erreichbar.

## Debug-Seite für die Karten

Unter `http://<server>:8090/debug` zeigt eine Live-Übersicht (alle 2 s aktualisiert), was die Karten im Hintergrund tun: laufende und wartende DWD-Anfragen, Warteschlangen, Vorlade-Fortschritt, Cache-Abdeckung je Karte und Zoomstufe (Kacheln vorhanden / erwartet), Trefferquote, Antwortzeiten, Fehler, Archiv-Größe und ein Live-Protokoll der zuletzt geladenen Kacheln (Browser oder Vorladen). Die Zähler gelten seit dem letzten Start des Containers.

## Android-App

Die Android-App bietet alle Seiten des Monitors: Wetter, **Radar & Karten** (alle Karten aus `maps.py` mit Zeitachse, Gewitter-Modus, Multiview, Scharf-Modus mit Kacheln aus dem Server-Cache, Archiv-Tage, Antippen für Warnungen/Gewitterzellen), **Zuhause** (Listen, Pinnwand, Kalender, Küchentimer, Countdowns), **Smart Home**, **Information** und **Technik**. Die Meldungen oben (Fenster, Türklingel, Gerät fertig, Pinnwand) und das Gewitter-Fenster erscheinen auch in der App. Einstellungen für diese Seiten gibt es in der App unter *Einstellungen → Seiten & Funktionen*; sie gelten wie auf der Webseite für alle Displays.

Ein paar Schnittstellen nur für die App stehen in **`app/appapi.py`**. Damit sie aktiv sind, braucht `server.py` zwei Zeilen (sind drin – **nach einem Austausch von `server.py` bitte wieder einfügen**, und `appapi.py` im Ordner `app` behalten; eine Sicherungskopie liegt im Android-Projekt unter `server-addon/`):

```python
import appapi                      # oben bei den Imports, nach "import maps"
appapi.init(sys.modules[__name__]) # in main(), direkt nach maps.init(...)
```

| Schnittstelle | Zweck |
|---|---|
| `/api/solar` | Solar-Prognose der eigenen Anlage (Einstellung „solar“: kWp, Neigung, Ausrichtung) |
| `/api/rules/state`, Einstellung „rules“ | Automationsregeln, die **auf dem Server** laufen (z. B. „CO₂ > 1200 → Lüfter an + Push“) |
| `/api/room/stats` | CO₂-Muster der letzten 3 Wochen (Wochentag × Stunde) |
| `/api/accuracy` | Treffsicherheit der Vorhersage (Messwert ↔ Vorhersage) |
| `/api/ha/actions`, `POST /api/ha/action` | Freigegebene Home-Assistant-Aktionen (`HA_ACTIONS`) |
| `/api/radar/warn` | DWD-Warnkarte über dem Regenradar am eigenen Ort (`WARN_LAYER`) |
| `/api/app`, `/api/app/apk`, `/api/app/wear` | App-Updates direkt vom eigenen Server |
| Einstellung „rooms“ | bis zu 6 weitere Räume (CO₂/Temperatur/Feuchte/Fenster aus Home Assistant) |

Außerdem ergänzt `appapi.py` Luftdruck und Verdunstung (Barometer, Gießplan) sowie Heizgradtage in der Chronik.

**App-Updates:** Inhalt von `build/server-app` aus dem Android-Projekt (`wettermonitor.apk`, `wettermonitor-wear.apk`, `version.json`) in den Ordner `app` im Datenordner kopieren, also `/data/app` (auf dem NAS: `data/app` neben der `docker-compose.yml`). Die App meldet sich dann mit „Update verfügbar“.

**Unterwegs ohne VPN (Cloudflare Tunnel):**
1. In der `.env` `API_TOKEN` auf einen langen Zufallswert setzen (z. B. `python -c "import secrets; print(secrets.token_urlsafe(32))"`).
2. Bei Cloudflare (Zero Trust → Networks → Tunnels) einen Tunnel anlegen und `cloudflared` starten. Öffentlicher Hostname z. B. `wetter.deine-domain.de` → `http://wettermonitor:8080`.
3. In der App unter Einstellungen → Unterwegs die Adresse `https://wetter.deine-domain.de` und den Schlüssel eintragen. Zu Hause nimmt die App die lokale Adresse, unterwegs automatisch den Tunnel.

Anfragen aus dem Heimnetz brauchen keinen Schlüssel; alles über den Tunnel (Header `Cf-Connecting-Ip` bzw. `X-Forwarded-For` mit öffentlicher IP) schon. Im Browser genügt einmal `https://wetter…/?token=SCHLÜSSEL`, danach merkt sich der Browser ihn als Cookie. `/healthz` ist immer frei.

**Push für Regeln:** `NTFY_URL` (z. B. `https://ntfy.sh/ein-geheimes-thema`) setzen und in der ntfy-App dasselbe Thema abonnieren. Telegram und die Home-Assistant-App gehen wie oben beschrieben ebenfalls.
