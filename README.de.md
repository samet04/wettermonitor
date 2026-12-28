<div align="center">

<img src="docs/screenshots/uebersicht.jpg" alt="Wettermonitor – Wetterseite mit Regenradar" width="820">

<h1>Wettermonitor</h1>

<p><b>Selbst gehostetes Wetter-Dashboard für Wandbildschirme, alte Tablets und den Raspberry Pi.</b><br>
Animierte Wetterszenen · offizielles Radar &amp; Warnungen für Europa und Amerika · Home Assistant · ein kleiner Docker-Container</p>

<a href="https://github.com/samet04/wettermonitor/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/samet04/wettermonitor?label=Release&color=2f4a7a"></a>
<a href="https://hub.docker.com/r/sametazak/wettermonitor"><img alt="Downloads (Docker Hub + GHCR)" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fsamet04%2Fwettermonitor%2Fbadges%2Fdownloads.json&cacheSeconds=3600"></a>
<a href="https://hub.docker.com/r/sametazak/wettermonitor/tags"><img alt="Image-Größe" src="https://img.shields.io/docker/image-size/sametazak/wettermonitor/latest?label=Image&logo=docker&logoColor=white&color=2f4a7a"></a>
<img alt="Plattformen" src="https://img.shields.io/badge/Plattformen-amd64%20%7C%20arm64%20%7C%20armv7-2ea043">
<img alt="Python" src="https://img.shields.io/badge/Python-nur%20Standardbibliothek-3776AB?logo=python&logoColor=white">
<img alt="Home Assistant" src="https://img.shields.io/badge/Home%20Assistant-optional-41BDF5?logo=homeassistant&logoColor=white">
<img alt="Sprachen" src="https://img.shields.io/badge/Sprachen-DE%20%7C%20EN-1f6feb">
<a href="LICENSE"><img alt="Lizenz" src="https://img.shields.io/badge/Lizenz-CC%20BY--NC--SA%204.0-lightgrey"></a>

<p>
<a href="https://samet04.github.io/wettermonitor/?lang=de"><b>Webseite</b></a> ·
<a href="#schnellstart"><b>Schnellstart</b></a> ·
<a href="https://hub.docker.com/r/sametazak/wettermonitor">Docker Hub</a> ·
<a href="https://github.com/samet04/wettermonitor/releases">Releases</a> ·
<a href="CHANGELOG.md">Changelog</a> ·
<a href="https://github.com/samet04/wettermonitor/issues">Fehler melden</a> ·
<a href="README.md">English</a>
</p>

</div>

---

> [!IMPORTANT]
> **Nutzung auf eigene Verantwortung.** Wettermonitor ist für die **private Nutzung** gedacht, z. B. im Heimnetz oder für die Familie. Es wird **nicht empfohlen**, ihn als öffentliche Webseite einer breiten Masse zur Verfügung zu stellen: Das Projekt ist nicht für viele gleichzeitige Besucher ausgelegt, und die kostenlosen Datenquellen (DWD, NOAA/NWS, Open-Meteo, Kartendienste) haben eigene Nutzungsbedingungen und Anfragegrenzen. Alle Wetterdaten und Warnungen ohne Gewähr – bei Unwetter gelten die amtlichen Warnungen des Deutschen Wetterdienstes.

## Inhalt

- [Highlights](#highlights)
- [Screenshots](#screenshots)
- [Schnellstart](#schnellstart)
- [Einrichtung](#einrichtung) – Sprache, Einheiten, weitere Optionen, Speicherort
- [Sicherheit](#sicherheit)
- [Funktionen](#funktionen)
- [Home Assistant](#home-assistant)
- [Benachrichtigungen & Sprachansage](#benachrichtigungen--sprachansage)
- [Radar & Karten](#radar--karten) – Kartenregion Europa / Amerika, Karten-Cache
- [Datenquellen](#datenquellen)
- [Vorschau & Demo-Modus](#vorschau--demo-modus)
- [Android-App & Zugriff von außen](#android-app--zugriff-von-außen)
- [Technik](#technik)
- [Mitmachen](#mitmachen)
- [Lizenz](#lizenz)
- [Danke](#danke)

## Highlights

- **Animierte Wetterszenen** für Tag, Dämmerung und Nacht und jede Wetterlage – vier Designs: *Standard*, *Liquid Glass*, *Graphit*, *Dramatisch*
- **Offizielle Daten:** DWD-Radar und -Warnungen, EUMETSAT-Satellit (Europa) · NOAA/NWS-Radar (MRMS, NEXRAD), GOES-Satellit und Warnungen (USA)
- **Auch für die USA gemacht:** offizielle NWS-Textvorhersage, Forecast Discussion und echte Messwerte der nächsten NWS-Station, Unwetter-Ausblick des Storm Prediction Center und Sturmberichte in der Nähe, Luftqualität nach EPA-Skala und Waldbrandrauch – bei einem US-Ort stellen sich Englisch, °F und mph automatisch ein
- **Radar & Karten** mit bis zu 48 Stunden Rückblick, Nowcast, Blitzen, Gewitterzellen-Verfolgung und Gewitter-Monitor
- **Home Assistant:** Außensensoren, CO₂-Monitor, Fenstersensoren, Smart-Home-Schalter, Türkamera, Ereignisse für deine Automationen
- **Push & Sprachansage:** Warnungen, Regen in Kürze, Frost, schlechte Raumluft – aufs Handy (HA-App, Telegram, ntfy) oder gesprochen
- **Weitere Seiten:** Kalender, Einkaufsliste, Pinnwand, Nachrichten, Bundesliga, Strompreis, Systemstatus
- **Deutsch und Englisch**, metrische oder US-Einheiten, Handy-Ansicht, Fernbedienung per Handy
- **Ein kleiner Container** (≈ 42 MB) für amd64, arm64 und armv7 – Python-Standardbibliothek, reines JavaScript, kein Build-Schritt

## Screenshots

<table>
<tr>
<td><img src="docs/screenshots/sonnig.jpg" alt="Sonniger Tag"><br><sub>Design „Standard“, sonniger Tag</sub></td>
<td><img src="docs/screenshots/gewitter-nacht.jpg" alt="Gewitter in der Nacht"><br><sub>Gewitter in der Nacht mit DWD-Warnung</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/radar.jpg" alt="Radar & Karten"><br><sub>Radar & Karten: DWD-Niederschlagsradar (echte Daten)</sub></td>
<td><img src="docs/screenshots/design-dramatisch.jpg" alt="Design Dramatisch"><br><sub>Design „Dramatisch“</sub></td>
</tr>
</table>

<details>
<summary><b>Weitere Screenshots</b> – Designs, Satellit, Home Assistant, Einstellungen, Handy</summary>
<br>
<table>
<tr>
<td><img src="docs/screenshots/nebel-stunden.jpg" alt="Nebel am Morgen mit Stundenvorhersage"><br><sub>Morgennebel, rechts die nächsten 24 Stunden</sub></td>
<td><img src="docs/screenshots/liquid-woche.jpg" alt="Design Liquid Glass mit Wochenübersicht"><br><sub>Design „Liquid Glass“ mit Wochenübersicht</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/design-graphit.jpg" alt="Design Graphit"><br><sub>Design „Graphit“</sub></td>
<td><img src="docs/screenshots/graphit-schnee.jpg" alt="Design Graphit bei Schnee"><br><sub>„Graphit“ bei Schneefall</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/dramatisch-abend.jpg" alt="Design Dramatisch am Abend"><br><sub>„Dramatisch“ am Abend, Himmel & Umwelt</sub></td>
<td><img src="docs/screenshots/radar-dramatisch.jpg" alt="Radar im Design Dramatisch"><br><sub>„Dramatisch“ mit Regenradar</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/satellit.jpg" alt="Satellitenbild in der Nacht"><br><sub>Satellit (EUMETSAT GeoColour) in der Nacht (echte Daten)</sub></td>
<td><img src="docs/screenshots/aussen.jpg" alt="Außensensoren aus Home Assistant"><br><sub>Außen & Raumluft (Home Assistant)</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/technik.jpg" alt="Technik & Netzwerk"><br><sub>Technik & Netzwerk</sub></td>
<td><img src="docs/screenshots/einstellungen-design.jpg" alt="Einstellungen: Anzeige & Design"><br><sub>Einstellungen: Sprache, Einheiten, Design und Leistung</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/einstellungen-anzeige.jpg" alt="Einstellungen: Wetterseite"><br><sub>Einstellungen: Wetterseite und rechte Spalte</sub></td>
<td><img src="docs/screenshots/einstellungen-himmel.jpg" alt="Einstellungen: Karten der rechten Spalte"><br><sub>Einstellungen: Karten stehen direkt unter ihrer Anzeige</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/einstellungen-seiten.jpg" alt="Einstellungen: Seiten"><br><sub>Einstellungen: Seiten mit ihren Einstellungen</sub></td>
<td align="center"><img src="docs/screenshots/handy.jpg" alt="Handy-Ansicht" width="200"><br><sub>Handy-Ansicht</sub></td>
</tr>
</table>
</details>

<sub>Übersicht, Radar, Satellit, „Graphit“ und „Dramatisch“ zeigen echte Daten; die übrigen Bilder sind im Demo-Modus (`DEMO=1`) mit Testdaten entstanden.</sub>

## Schnellstart

Voraussetzung: Docker mit Compose v2 (ab 2.24).

### Variante A: fertiges Image (empfohlen)

Fertig gebaute Images für **amd64** (PC, NAS mit Intel/AMD), **arm64** (Raspberry Pi 4/5, ARM-NAS) und **armv7** (ältere Raspberry Pi) gibt es auf [Docker Hub](https://hub.docker.com/r/sametazak/wettermonitor) (`sametazak/wettermonitor`) und in der GitHub Container Registry (`ghcr.io/samet04/wettermonitor`). Gebaut werden muss nichts.

```sh
mkdir wettermonitor && cd wettermonitor
curl -O https://raw.githubusercontent.com/samet04/wettermonitor/main/docker-compose.yml
curl -o .env https://raw.githubusercontent.com/samet04/wettermonitor/main/.env.example   # optional, Einstellungen anpassen
docker compose up -d
```

Oder ohne Compose:

```sh
docker run -d --name wettermonitor --restart unless-stopped -p 8090:8080 \
  -v wetter-data:/data -e TZ=Europe/Berlin sametazak/wettermonitor:latest
```

Auf einem NAS mit Docker-App (UGREEN, Synology Container Manager, QNAP Container Station …): in der Registry nach **`sametazak/wettermonitor`** suchen oder ein neues Projekt anlegen und den Inhalt der `docker-compose.yml` einfügen.

**Aktualisieren:** `docker compose pull && docker compose up -d` (oder in der Docker-App des NAS das Image neu laden und den Container neu erstellen). Die Einstellungen bleiben im Daten-Volume erhalten. Tags: `latest` (neuestes Release) oder eine feste Version wie `2.0`.

### Variante B: selbst bauen

```sh
git clone https://github.com/samet04/wettermonitor.git
cd wettermonitor
cp .env.example .env      # Einstellungen anpassen (Ort, Sprache, Home Assistant …) – optional
# in der docker-compose.yml „image:“ auskommentieren und „build: .“ aktivieren
docker compose up -d --build
```

### Erste Schritte

`http://<server>:8090` im Browser öffnen (am Display mit F11 oder im Kiosk-Modus). Ort ändern: Zahnrad oben rechts → **Orte** → Stadt oder Postleitzahl eintippen → auswählen. Der Ort wird im Daten-Volume gespeichert und gilt für alle Displays.

## Einrichtung

Fast alles lässt sich direkt im Monitor ändern (Zahnrad). Die Einstellungen sind gegliedert in *Orte · Anzeige & Design · Wetterseite · Warnungen · Nacht & Zeitplan · Seiten · Raumluft & Fenster · Home Assistant · Ansagen & Push · System*. *Design* und *Leistung* gelten nur für das jeweilige Gerät, alles andere für alle Displays.

Alle Umgebungsvariablen stehen kommentiert in der **[`.env.example`](.env.example)**. Zugangsdaten (Home-Assistant-Token, Telegram, `API_TOKEN` …) gehören nur in deine eigene `.env`, die von git ausgeschlossen ist (`.gitignore`). Ohne `.env` startet der Monitor mit Standardwerten (Berlin, deutsche Oberfläche, ohne Home Assistant).

<sub>Älteres Compose ohne `required: false`? In der `docker-compose.yml` die beiden Zeilen `path:` / `required:` durch `- .env` ersetzen und die Datei `.env` anlegen.</sub>

### Sprache

Die Oberfläche gibt es auf Deutsch und Englisch. Ohne eigene Wahl richtet sie sich nach dem Hauptort: Deutsch in Deutschland, Österreich und der Schweiz, sonst Englisch. Die Einheiten ebenso: °F/in/mph bei einem Ort in den USA, sonst metrisch. Selbst festlegen:

- **Einstellungen → Anzeige & Design → Sprache** – gilt für alle Displays, die Seiten laden von selbst neu.
- `WM_LANG=en` in der `.env` – Standardsprache für eine neue Installation.
- `?lang=en` (oder `?lang=de`) an die Adresse hängen – nur für dieses Gerät, z. B. `http://<server>:8090/?lang=en`.

Datum, Uhrzeit und Zahlen richten sich nach der Sprache (z. B. „Freitag, 11. Dezember“, „12,5 °C“). Push-Nachrichten und Sprachansagen kommen in der gewählten Sprache. Texte aus fremden Quellen erscheinen so, wie sie geliefert werden: DWD-Warntexte, Nachrichten, Kalendereinträge, Vereinsnamen und die Namen deiner Home-Assistant-Geräte. Für eine englische Stimme am Raspberry Pi `espeak-ng` installieren (siehe [Benachrichtigungen & Sprachansage](#benachrichtigungen--sprachansage)).

Die Übersetzung steht in `app/static/i18n/en.json` (Deutsch → Englisch). Fehlt ein Wort, einfach eine Zeile ergänzen – der Server übernimmt die Änderung ohne Neustart.

### Einheiten

Einstellungen → Anzeige & Design → **Einheiten**: *Metrisch (°C, mm)* oder *US (°F, in)*; **Windeinheit**: km/h, m/s, Beaufort, mph oder Knoten. Alternativ `WM_UNITS=imperial` in der `.env` oder `?units=imperial` für ein Gerät. Umgerechnet wird nur die Anzeige; die Karten auf der Radar-Seite behalten die Skalen ihrer Quelle (°C, mm). Home-Assistant-Sensoren erscheinen in der Einheit, die Home Assistant liefert.

### Weitere Optionen

- **Kalender**: iCal-Links in den Einstellungen (*Seiten → Zuhause*) oder `CAL_URLS="Familie|https://…/basic.ics"`. Einfache Wiederholungen (täglich/wöchentlich/monatlich/jährlich) werden unterstützt.
- **Netzwerk-Check** (Seite Technik): `NET_HOSTS=Router|192.168.1.1:80,NAS|192.168.1.20:5000`.
- **Gäste-WLAN-QR-Code**: `WIFI_SSID`, `WIFI_PASS`, `WIFI_AUTH`.
- **Docker-Status**: Docker-Socket nur lesend einbinden (auskommentierte Zeile in der `docker-compose.yml`).
- **Bildschirm ausschalten** am Raspberry Pi (ein Browser kann nur schwarz anzeigen): z. B. per Cron `wlr-randr --output HDMI-A-1 --off` / `--on`.
- **Einbetten per iframe**: Alle Seiten lassen sich in eigene Webseiten einbinden. Die Oberfläche passt sich dem Rahmen an, der Himmel füllt die Ränder.
- **Zusatz-Skript**: `EXTRA_SCRIPT=/static/mein.js` wird in jede Seite eingebunden (z. B. ein „Zurück“-Knopf für ein Kiosk-Menü).

### Speicherort

Alles, was gespeichert wird (Einstellungen, Listen, `mapcache/`, `archive/`), liegt im Docker-Volume `wetter-data` und übersteht Updates. Einstellungen lassen sich unter **Einstellungen → System** exportieren und importieren.

Statt des Volumes geht auch ein **Ordner auf dem Host**:

```yaml
    volumes:
      - /pfad/auf/dem/host/wetter:/data
```

Der Container setzt beim Start selbst den Besitzer des Ordners und läuft danach als normaler Benutzer (uid 10001) weiter. Soll der Ordner deinem eigenen Benutzer gehören, setze `PUID` und `PGID` (z. B. `PUID=1000`, `PGID=1000`, siehe `id -u` / `id -g`). Ist der Ordner trotzdem nicht beschreibbar (z. B. auf einer Netzwerkfreigabe), zeigt die Oberfläche einen roten Hinweis und das Container-Log nennt die Lösung.

## Sicherheit

- Gedacht fürs **Heimnetz**. Ohne Passwort gibt es keine Anmeldung: Wer die Seite erreicht, kann Einstellungen und Listen ändern und die Debug-Seite sehen.
- **Optionaler Passwortschutz:** `WM_PASSWORD=…` in der `.env` setzen. Anschauen bleibt für alle offen; wer Einstellungen oder Orte ändert oder Smart-Home-Geräte schaltet, wird einmal pro Gerät nach dem Passwort gefragt („Auf diesem Gerät merken“ hält 30 Tage; *Einstellungen → System → Jetzt sperren* beendet die Freigabe). Nach fünf Fehlversuchen ist 5 Minuten Pause. Die Android-App oder Skripte können stattdessen `API_TOKEN` als `Authorization: Bearer …` schicken. Passwort vergessen? `WM_PASSWORD` ändern oder entfernen und den Container neu starten.
- **Besuchermodus** (`WM_VISITOR_MODE=1`, nur zusammen mit `WM_PASSWORD`): Besucher sehen nur Wetter, Radar, Städte, Information und Außen. Zuhause, Smart Home, Technik, Status, Debug und die Fernbedienung erscheinen erst nach der Anmeldung (Zahnrad oder Adresse `/admin`); ohne Anmeldung kann niemand etwas ändern, auch keine Listen oder Pinnwand.
- Nicht ungeschützt ins Internet stellen. Auch mit Passwort ist ein öffentlicher Betrieb nicht empfohlen (siehe Hinweis oben). Für Zugriff von außen (Android-App, Cloudflare Tunnel o. Ä.) `API_TOKEN` setzen – Anfragen von außerhalb des Heimnetzes brauchen dann den Token.
- Der Home-Assistant-Token bleibt auf dem Server und wird nie an einen Browser geschickt.
- Der Server läuft als normaler Benutzer (uid 10001 oder `PUID`), nicht als root. Root braucht er nur kurz beim Start, um den Besitzer des Datenordners zu setzen. Den Docker-Socket nur einbinden, wenn du ihn brauchst, und nur lesend.

## Funktionen

### Wetterseite

- **Aktuelles Wetter**: Temperatur, gefühlt, Wind, Luftfeuchtigkeit, Regenwahrscheinlichkeit, die nächsten drei Tage. Kachel antippen für Details (Tagesdetails mit Morgen/Mittag/Abend/Nacht und Stundenkurve; Wind-, Feuchte- und Regendetails).
- **Rechte Spalte**, wechselt automatisch, wenn mehrere an sind: Regenradar (90 Min. Verlauf + 60 Min. Vorhersage), weitere Tage, nächste 24 Stunden, Wochenübersicht (10 Tage), Himmel & Umwelt, Tipps & Raumluft, Alltag & Zuhause.
- **Hinweise unter der Temperatur**: Regen-Countdown („Regen in ca. 25 Min. · dauert ca. 45 Min.“, aus 15-Minuten-Daten von Open-Meteo), Kleidungs- und Aktivitätstipps, Vergleich zu gestern, Heizungs-Tipp, Messwert gegen Vorhersage (Home Assistant).
- **Himmel & Umwelt**: Sonnenbogen, Mondphase, UV-Index, Luftqualität, Pollenflug (in der Saison), Pegelstand der nächsten Messstelle im Umkreis von 30 km (PEGELONLINE).
- **Alltag & Zuhause**: Wäsche-Trockenindex, Luftgefühl (Taupunkt), Sternenhimmel heute Nacht, Heizungs-Tipp, Chronik & Rekorde (Tagesrekord, Mittel seit 2010, letzte 30 Tage), Home-Assistant-Kacheln (z. B. Solar, Verbrauch).
- **Offizielle Warnungen** (DWD Stufe 1 gelb bis 4 lila, NWS in Amerika): Eine neue Warnung erscheint zuerst als großes Fenster und schrumpft dann zur Pille neben der Uhr. Jede Stufe lässt sich unter *Einstellungen → Warnungen* testen.
- **Mehrere Orte**: Hauptort plus bis zu 29 weitere, auf Wunsch im Wechsel (30 s bis 5 Min.). Suche nach Name oder Postleitzahl (alle Länder).
- **Nachtmodus & Zeitplan**: abdunkeln oder schwarz zu festen Zeiten oder nach Sonnenuntergang; z. B. morgens die Stundenübersicht, tagsüber das Radar, abends die Außen-Seite.
- **Fokus-Modus** (Taste `F`): nur das aktuelle Wetter. **Uhr bei Inaktivität** nach einigen Minuten ohne Berührung. **Wischgesten**, Jahreszeiten-Deko.
- **Offline-Anzeige**: Bricht die Verbindung ab, bleiben die letzten Daten mit „Stand HH:MM“ stehen.

### Weitere Seiten

Leiste unten: *Wetter · Radar · Zuhause · Smart Home · Information · Technik*. Jede Seite lässt sich unter *Einstellungen → Seiten* abschalten; nach einer einstellbaren Zeit ohne Berührung kehrt der Monitor zur Wetterseite zurück.

| Seite | Adresse | Inhalt |
|---|---|---|
| Radar & Karten | `/radar` | Radar bis 48 h zurück, Nowcast, Warnungen, Blitze, Gewitterzellen, Pollen, Vorhersagekarten, Satellit, Gewitter-Modus, Multiview |
| Städte | `/staedte` | Alle Orte nebeneinander, 10 je Seite mit Blättern (bis zu 30): aktuelles Wetter, Höchst- und Tiefstwert, Regen, Wind und die nächsten 3 Tage. Antippen öffnet die Wetterseite für diesen Ort. Reihenfolge wie unter *Orte* (mit ↑ ↓) oder alphabetisch, Seiten auf Wunsch automatisch wechseln |
| Außen | `/aussen` | Außensensoren aus Home Assistant mit 24-Stunden-Kurven, Raumluft |
| Zuhause | `/zuhause` | Kalender (iCal-Links), Einkaufsliste, To-do, Pinnwand (auf allen Displays), Küchentimer, Countdowns |
| Smart Home | `/smart` | Lichter, Szenen, Rollläden und Thermostate schalten, wer ist zuhause, Türkamera, Musik, „Gerät läuft“ |
| Information | `/info` | Nachrichten (RSS), Bundesliga (OpenLigaDB), Strompreis mit den günstigsten 3 Stunden (aWATTar, Deutschland/Österreich) |
| Technik | `/technik` | CPU/RAM/Temperatur/Speicher, Docker-Container, Netzwerk-Check, Gäste-WLAN-QR-Code |
| Fernbedienung | `/remote` | Steuerung per Handy: Ansicht, Ort, Seiten, Nachtmodus, Testwarnung, Displays neu laden |
| Status | `/status` | Status aller Datenquellen |
| Karten-Debug | `/debug` | Live-Ansicht von Kartenladen, Cache und Anfragen an die Kartendienste |

### Designs, Leistung, Handy

- **Designs** (*Einstellungen → Anzeige & Design*, je Gerät): *Standard* (bunter Himmel), *Liquid Glass* (Glas mit Randlicht), *Graphit* (ruhig und dunkel, eigenes Layout) und *Dramatisch* (Gewitterhimmel, große zarte Schrift, eigenes Layout).
- **Leistungsstufen** *Hoch / Ausgewogen / Sparsam / Minimal*. Solange du keine selbst wählst, wird sie automatisch gesetzt: Handys und Tablets starten mit *Sparsam*, Geräte mit bis zu 4 Kernen oder 4 GB (z. B. Raspberry Pi 4) mit *Ausgewogen*. Auf schwacher Hardware werden Unschärfe-Effekte und Partikel automatisch reduziert. Ausprobieren per Adresse: `?theme=liquid|graphite|dramatic`, `?perf=high|mid|low|min`.
- **Handy-Ansicht**: Die Oberfläche passt sich Bildschirmen bis 820 px Breite automatisch an (erzwingen mit `?mobile=1` / `?mobile=0`).
- Die Seite skaliert eine feste 1920×1080-Bühne auf jedes Fenster und bleibt immer 16:9.

## Home Assistant

Optional. `HA_URL` und `HA_TOKEN` (langlebiges Zugriffstoken: HA → Profil → Sicherheit) in der `.env` setzen. Danach die Sensoren direkt in den Einstellungen auswählen:

- **Seite Außen**: bis zu 8 Sensoren (alternativ `HA_SENSORS=entity_id|Name,…`); der erste ist der Hauptwert.
- **Raumluft (CO₂-Monitor)**: CO₂, Luftfeuchtigkeit, Temperatur und Fenstersensor (`ROOM_CO2`, `ROOM_HUM`, `ROOM_TEMP`, `ROOM_WINDOW`). Ab 1000 ppm erscheint eine gelbe Meldung „Bitte lüften“, ab 1500 ppm eine rote, mit einem Lüftungstipp passend zur Außentemperatur. Ein zweiter Raum ist möglich.
- **Fenstersensor**: Meldungen „Fenster geöffnet / geschlossen“, „Fenster ist noch offen“ bei Kälte, „Fenster kann zu“, sobald die Luft frisch ist.
- **Zuhause-Kacheln** (`HA_TILES`), **Smart-Home**-Geräte, **Türklingel** mit Kamerabild, **Gerät fertig** (Waschmaschine über Leistungssensor).
- **Ereignisse an Home Assistant** (optional): `wettermonitor_warnung`, `wettermonitor_frost`, `wettermonitor_sturm`, `wettermonitor_hitze` sowie die Sensoren `sensor.wettermonitor_temperatur`, `_boeen`, `_regen_in_min`, `_warnstufe`.

<details>
<summary>Beispiel-Automation: Rollläden hoch bei Sturmwarnung</summary>

```yaml
trigger:
  - platform: event
    event_type: wettermonitor_sturm
action:
  - service: cover.open_cover
    target: { entity_id: cover.wohnzimmer }
```
</details>

## Benachrichtigungen & Sprachansage

**Push aufs Handy** (funktioniert auch, wenn kein Display an ist). Ziele in der `.env`, Schalter unter *Einstellungen → Ansagen & Push*:

```sh
HA_NOTIFY=notify.mobile_app_dein_handy   # Dienst der Home-Assistant-App
# oder Telegram: Bot mit @BotFather anlegen, dem Bot schreiben, Chat-ID z. B. über @userinfobot
TELEGRAM_TOKEN=123456:ABC…
TELEGRAM_CHAT=123456789
# oder ntfy (für Server-Regeln)
NTFY_URL=https://ntfy.sh/ein-langes-geheimes-thema
```

Gemeldet werden: Wetterwarnung ab Stufe 2, Regen in 15 Minuten, Nachtfrost, Fenster bei Kälte zu lange offen, CO₂ länger als 10 Minuten über dem Alarmwert (jeweils einmal pro Ereignis). „Testnachricht senden“ prüft die Einrichtung.

Die **Sprachansage** nutzt die Sprachausgabe des Browsers (Chromium). Der Monitor spricht bei neuen Unwetterwarnungen, Regen in Kürze, schlechter Raumluft und offenem Fenster in der Kälte (jede Ansage höchstens alle 15–60 Minuten). Am Raspberry Pi:

```bash
sudo apt install speech-dispatcher espeak-ng
```

und Chromium mit `--autoplay-policy=no-user-gesture-required` starten.

## Radar & Karten

- Zeitleiste mit Schieberegler, Rückblick 1 / 3 / 8 / 24 / 48 h (Radar und Satellit bis 48 h; bei 24/48 h zeigt der Player ein Bild alle 10/20 Minuten), Tempo 1×–8×, Deckkraft, Leertaste und Pfeiltasten, Vollbild (`F`), Aktualisierung jede Minute.
- **Karten**: Niederschlagsradar, Radar + Nowcast, RADOLAN, Blitze, Warnungen (antippen für alle Warnungen an der Stelle), Gewitterzellen (Zellen, Zugbahn, Vorhersagekegel; antippen für Zelldaten wie Hagelwahrscheinlichkeit), Pollen, UV, Temperatur, Wind, Luftdruck, Regenmenge, gefühlte Temperatur und mehr. **Satellit** (EUMETSAT): GeoColour, Echtfarben, Infrarot, Wolkentyp, Nebel, Gewitter-RGB, Luftmassen, Wasserdampf, Rapid Scan, Regenrate, Blitze, Schnee, Staub, Vulkanasche, Feuer.
- **Schnell / Scharf**: ein Bild aus dem Server-Cache oder scharfe Kacheln, die auch beim Hineinzoomen scharf bleiben.
- **Gewitter-Modus** (mehrere Karten übereinander auf einer Zeitleiste, Entfernungsringe 25/50/100 km) und **Multiview** (2 oder 4 Karten nebeneinander).
- **Gewitter-Fenster**: Bei einer Gewitterwarnung öffnet die Wetterseite für eine einstellbare Zeit den Gewitter-Monitor (*Einstellungen → Warnungen*).
- **Karten auswählen**: Nicht benötigte Karten ausblenden – sie werden dann auch nicht mehr vorgeladen.
- Die DWD-Karten decken Deutschland ab, die Satellitenbilder Europa. In Europa gibt es Warnungen, Radar und Gewitterzellen nur für Deutschland.

### Kartenregion: Europa oder Amerika

*Einstellungen → Orte → **Kartenregion*** schaltet die Radar-Seite zwischen *Europa* (DWD, EUMETSAT) und *Amerika* (kostenlose US-Quellen) um. *Automatisch* (Standard) richtet sich nach dem Hauptort: westlich von 30° W heißt Amerika. Alternativ `WM_REGION=us` in der `.env`. Radar und Warnungen auf der Wetterseite nehmen immer die Quelle passend zum angezeigten Ort – ein US-Ort im Wechsel bekommt also auch im Modus Europa US-Radar und NWS-Warnungen.

| Gruppe | Karten in der Region Amerika | Quelle |
|---|---|---|
| Radar | Radar (MRMS-Mosaik, ~7 h Verlauf), NEXRAD (48 h), gemessener Regen 1 h / 24 h / 72 h | NOAA nowCOAST, Iowa Environmental Mesonet |
| Satellit | GeoColor Ost & West, Luftmassen (NASA GIBS, ~1–2 h Verzögerung); Infrarot, sichtbar, Wasserdampf, Kurzwelle, Schnee/Eis (GOES, alle 5 Min.) | NASA GIBS, NOAA nowCOAST |
| Gefahren | Blitzdichte, NWS-Warnungen (antippen für Details), Unwetter-Polygone (Tornado, schweres Gewitter, Sturzflut), Hurrikane | NOAA nowCOAST, NWS, Iowa Environmental Mesonet, NHC |
| Vorhersage | Temperatur, Wind, Luftdruck, Regen 6 h, UV-Index | DWD ICON (global) |

Für Amerika gibt es keinen Nowcast und keine Gewitterzellen-Verfolgung (keine freie Quelle); der Gewitter-Modus nutzt stattdessen Radar, Blitze, Unwetter-Polygone und Warnungen. Alle US-Quellen sind kostenlos und brauchen keinen API-Schlüssel. Bei einer Postleitzahl zeigt die Ortssuche Treffer aus allen Ländern; in der Region Amerika stehen US-Orte oben, sonst deutsche und europäische.

<details>
<summary><b>Karten-Cache, Archiv und Rücksicht auf die Kartendienste</b></summary>
<br>

Der Server lädt die Kartenbilder, hält sie im Speicher und auf der Platte (`/data/mapcache`) und teilt sie zwischen allen Displays. Um die Dienste zu schonen, sind das Vorladen von Kacheln und das Archiv standardmäßig **aus**:

| Variable | Standard | Bedeutung |
|---|---|---|
| `MAP_WARM` | `1` | Kartenbilder vorladen (zuerst das neueste, dann den Verlauf) |
| `MAP_TILE_WARM` | `0` | zusätzlich Kacheln für den Scharf-Modus rund um deine Orte vorladen |
| `MAP_ARCHIVE` | `0` | Bilder ausgewählter Karten tagelang aufheben (Kalender-Knopf im Player) |
| `MAP_DISK_MB` | `3000` | Höchstgröße des Karten-Caches (`/data/mapcache`). Alle 10 Minuten wird aufgeräumt: Abgelaufenes und Älteres als `MAP_KEEP_DAYS` fliegt raus, danach die ältesten Bilder bis unter die Grenze. Ist die Grenze zu klein, werden Kartenbilder öfter neu geladen |
| `MAP_KEEP_DAYS` | `14` | wie lange vergangene Kartenbilder höchstens aufgehoben werden |
| `MAP_DWD_PARALLEL` | `8` | gleichzeitige Anfragen an die Kartendienste |
| `MAP_WAIT_S` | `4` | maximale Wartezeit auf eine Kachel, bevor aus dem Cache geantwortet wird |

Lehnt ein Kartendienst Anfragen ab oder ist er gestört, pausiert das Vorladen automatisch (1 bis 16 Minuten) und die Radar-Seite zeigt einen Hinweis; die Seiten laufen aus dem Cache weiter. Weitere Optionen (Zoomstufen, Umkreis, Archivgröße …) stehen in der `.env.example`. Diagnose: `/api/map/test?layer=Wind`, `/api/map/scale?layer=UV`, `/api/radar/debug`, `/debug`.
</details>

## Datenquellen

| Was | Quelle |
|---|---|
| Wetter | Open-Meteo, ohne API-Schlüssel (Deutschland: DWD ICON, USA: NOAA GFS & HRRR – jeweils das beste Modell für den Ort) |
| Ortssuche | Open-Meteo Geocoding; Postleitzahlen zusätzlich über OpenStreetMap Nominatim (alle Länder) |
| Warnungen | DWD über Bright Sky (`api.brightsky.dev/alerts`) |
| Radar, Wetterkarten | DWD GeoServer WMS `maps.dwd.de` |
| Satellit | EUMETSAT EUMETView (`view.eumetsat.int`) |
| Grundkarte | Esri World Dark Gray, Rückfall OpenStreetMap (änderbar mit `TILE_URL`) |
| Information | RSS-Feeds (Standard: Tagesschau), OpenLigaDB, aWATTar |
| Pegelstände | PEGELONLINE |
| Amerika: Radar, Satellit, Blitze, Warnkarte | NOAA nowCOAST (`nowcoast.noaa.gov`), Iowa Environmental Mesonet (`mesonet.agron.iastate.edu`), NASA GIBS (`gibs.earthdata.nasa.gov`) |
| Amerika: Warnungen, Textvorhersage, Stationsmesswerte, Forecast Discussion | National Weather Service (`api.weather.gov`) |
| Amerika: Unwetter-Ausblick | NOAA Storm Prediction Center (`spc.noaa.gov`, `mapservices.weather.noaa.gov`) |
| Amerika: Sturmberichte | Iowa Environmental Mesonet (Local Storm Reports) |
| Amerika: Waldbrandrauch, Feinstaub, Ozon | NOAA/NWS NDGD-Luftqualitätsvorhersagen (`mapservices.weather.noaa.gov`) |
| Amerika: Regenvorhersage, 6–10-Tage-Ausblick, Feuerwetter, Winterstürme, Schneehöhe, Dürre | NOAA WPC, CPC, SPC und NOHRSC (`mapservices.weather.noaa.gov`) |
| Luftqualität | Open-Meteo / CAMS (USA: EPA-AQI-Skala, Europa: Europäischer Index) |

Der Container braucht ausgehenden Internetzugang zu diesen Adressen.

**Nutzungsbedingungen** – der Monitor zeigt die Quellenangaben an; bitte nicht entfernen:
- **Deutscher Wetterdienst:** Geodaten unter CC BY 4.0 / GeoNutzV, Quellenvermerk „Deutscher Wetterdienst“.
- **Open-Meteo:** kostenlos für nicht kommerzielle Nutzung, Daten unter CC BY 4.0. Kommerzielle Nutzung braucht ein Open-Meteo-Abo.
- **EUMETSAT:** Bilder mit „© EUMETSAT“; es gilt die Datenpolitik von EUMETSAT.
- **NOAA / National Weather Service, NASA GIBS:** Daten der US-Regierung, frei nutzbar; Quellenangaben bitte beibehalten. Das **Iowa Environmental Mesonet** (Iowa State University) stellt seine Karten kostenlos bereit, bitte nicht überlasten.
- **OpenStreetMap Nominatim:** Postleitzahlen-Suche mit höchstens einer Anfrage pro Sekunde und Zwischenspeicher; © OpenStreetMap-Mitwirkende (ODbL).
- **Esri / OpenStreetMap:** Vermerk „© Esri, © OpenStreetMap-Mitwirkende“; es gelten die Bedingungen von Esri und die Kachel-Nutzungsregeln von OpenStreetMap. Bei viel Verkehr eigenen Kachel-Anbieter über `TILE_URL` setzen.

## Vorschau & Demo-Modus

```
http://<server>:8090/?preview=1                      automatischer Durchlauf aller Wetterlagen
http://<server>:8090/?scene=thunder&phase=night&warn=3
```

`scene`: clear, mostly, partly, cloudy, fog, drizzle, rain, heavy, snow, thunder ·
`phase`: night, dawn, day, dusk · `warn`: Stufen, z. B. `1,3` · `temp`: Temperatur · `panel`: radar, days, hours, week, sky, tips, home.

Mit `DEMO=1` liefert der Server komplett erfundene Daten (auch Radar) – ganz ohne Internet.

## Android-App & Zugriff von außen

Die zugehörige Android-App (eigenes Projekt) nutzt einige zusätzliche Schnittstellen in `app/appapi.py` (Solarprognose, Server-Regeln, CO₂-Statistik, Vorhersagegenauigkeit, Home-Assistant-Aktionen, App-Updates). Für Zugriff ohne VPN, z. B. über einen Cloudflare Tunnel:

1. `API_TOKEN` in der `.env` auf einen langen Zufallswert setzen (`python -c "import secrets; print(secrets.token_urlsafe(32))"`).
2. In Cloudflare (Zero Trust → Networks → Tunnels) einen Tunnel auf `http://wettermonitor:8080` anlegen.
3. Anfragen aus dem Heimnetz brauchen keinen Token, alles über den Tunnel schon. Im Browser einmal `https://…/?token=SCHLÜSSEL` öffnen – danach bleibt er als Cookie gespeichert. `/healthz` ist immer offen.

## Technik

<p>
<img alt="Python" src="https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white">
<img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black">
<img alt="HTML5" src="https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white">
<img alt="CSS" src="https://img.shields.io/badge/CSS-663399?logo=css&logoColor=white">
<img alt="Leaflet" src="https://img.shields.io/badge/Leaflet-199900?logo=leaflet&logoColor=white">
<img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white">
<img alt="GitHub Actions" src="https://img.shields.io/badge/GitHub%20Actions-2088FF?logo=githubactions&logoColor=white">
</p>

- **Server:** nur die Python-Standardbibliothek (`http.server`, `urllib`, `threading`) – keine pip-Pakete.
- **Browser:** reines JavaScript, HTML und CSS – kein Framework, kein Build-Schritt. Karten mit Leaflet.
- **Container:** `python:3.12-slim`, läuft als normaler Benutzer. Die Images für mehrere Plattformen baut GitHub Actions bei jedem Release.

## Mitmachen

Ideen, Fehlerberichte und Pull Requests sind willkommen – für größere Änderungen bitte zuerst ein [Issue](https://github.com/samet04/wettermonitor/issues) aufmachen.

- **Übersetzungen:** Der englische Text steht in `app/static/i18n/en.json` (Deutsch → Englisch). Ein fehlendes oder holpriges Wort ist ein guter erster Beitrag.
- **Fehler:** Bitte die Version (steht im Container-Log und unter `/api/config`), Browser/Gerät und wenn möglich einen Screenshot angeben.
- Beiträge werden unter derselben Lizenz veröffentlicht (CC BY-NC-SA 4.0).

## Lizenz

Der Wettermonitor steht seit Version 1.4 unter **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.de)** ([`LICENSE`](LICENSE)): Nutzen, verändern und weitergeben ist **nicht kommerziell** erlaubt, mit Namensnennung und Link auf dieses Repository; veränderte Fassungen müssen unter derselben Lizenz weitergegeben werden. Die Versionen 1.0–1.3 erschienen unter der MIT-Lizenz. Kommerzielle Nutzung? Bitte über GitHub melden.

Mitgeliefert werden: Leaflet (BSD-2-Clause, `app/static/vendor/leaflet/LICENSE`), QR Code Generator von Kazuhiko Arase (MIT, Hinweis in `app/static/vendor/qrcode.js`) und die Schrift Inter (SIL Open Font License 1.1, `app/static/fonts/OFL.txt`).

## Danke

Wetterdaten und Karten von [Deutscher Wetterdienst](https://www.dwd.de), [Open-Meteo](https://open-meteo.com), [EUMETSAT](https://www.eumetsat.int), [Bright Sky](https://brightsky.dev), [NOAA](https://www.noaa.gov) / [National Weather Service](https://www.weather.gov), [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api), [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu), [PEGELONLINE](https://www.pegelonline.wsv.de) und [OpenStreetMap](https://www.openstreetmap.org). Danke an alle aus der Community, die Funktionen vorgeschlagen haben – die fertigen Docker-Images und der Passwortschutz kamen aus eurem Feedback.

<div align="center">

---

**Gefällt dir der Wettermonitor? Dann gib ihm einen Stern – das hilft anderen, ihn zu finden.**

</div>
