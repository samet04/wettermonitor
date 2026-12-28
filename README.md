<div align="center">

<img src="docs/screenshots/en/overview.jpg" alt="Wettermonitor – weather page with rain radar" width="820">

<h1>Wettermonitor</h1>

<p><b>A self-hosted weather dashboard for wall displays, old tablets and the Raspberry Pi.</b><br>
Animated weather scenes · official radar &amp; warnings for Europe and America · Home Assistant · one small Docker container</p>

<a href="https://github.com/samet04/wettermonitor/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/samet04/wettermonitor?label=Release&color=2f4a7a"></a>
<a href="https://hub.docker.com/r/sametazak/wettermonitor"><img alt="Downloads (Docker Hub + GHCR)" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fsamet04%2Fwettermonitor%2Fbadges%2Fdownloads.json&cacheSeconds=3600"></a>
<a href="https://hub.docker.com/r/sametazak/wettermonitor/tags"><img alt="Image size" src="https://img.shields.io/docker/image-size/sametazak/wettermonitor/latest?label=Image&logo=docker&logoColor=white&color=2f4a7a"></a>
<img alt="Platforms" src="https://img.shields.io/badge/Platforms-amd64%20%7C%20arm64%20%7C%20armv7-2ea043">
<img alt="Python" src="https://img.shields.io/badge/Python-stdlib%20only-3776AB?logo=python&logoColor=white">
<img alt="Home Assistant" src="https://img.shields.io/badge/Home%20Assistant-optional-41BDF5?logo=homeassistant&logoColor=white">
<img alt="Languages" src="https://img.shields.io/badge/Languages-DE%20%7C%20EN-1f6feb">
<a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-lightgrey"></a>

<p>
<a href="https://samet04.github.io/wettermonitor/?lang=en"><b>Website</b></a> ·
<a href="#quick-start"><b>Quick start</b></a> ·
<a href="https://hub.docker.com/r/sametazak/wettermonitor">Docker Hub</a> ·
<a href="https://github.com/samet04/wettermonitor/releases">Releases</a> ·
<a href="CHANGELOG.md">Changelog</a> ·
<a href="https://github.com/samet04/wettermonitor/issues">Report a bug</a> ·
<a href="README.de.md">Deutsch</a>
</p>

</div>

---

> [!IMPORTANT]
> **Use at your own risk.** Wettermonitor is meant for **private use**, e.g. in your home network or for your family. Hosting it as a public website for a wide audience is **not recommended**: the project isn't built for many simultaneous visitors, and the free data sources (NOAA/NWS, DWD, Open-Meteo, map services) have their own terms of use and request limits. All weather data and warnings come without guarantee – in severe weather, rely on official warnings from your national weather service.

## Contents

- [Highlights](#highlights)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Configuration](#configuration) – language, units, more options, storage
- [Security](#security)
- [Features](#features)
- [Home Assistant](#home-assistant)
- [Notifications & voice](#notifications--voice)
- [Radar & maps](#radar--maps) – map region Europe / America, map cache
- [Data sources](#data-sources)
- [Preview & demo mode](#preview--demo-mode)
- [Android app & remote access](#android-app--remote-access)
- [Tech stack](#tech-stack)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## Highlights

- **Animated weather scenes** for day, dusk and night and every kind of weather – four designs: *Standard*, *Liquid Glass*, *Graphite*, *Dramatic*
- **Official data:** NOAA/NWS radar (MRMS, NEXRAD), GOES satellite and warnings (USA) · DWD radar and warnings, EUMETSAT satellite (Europe)
- **Built for the US too:** official NWS text forecast, Forecast Discussion and live readings from the nearest NWS station, the Storm Prediction Center severe weather outlook and nearby storm reports, EPA air quality index and wildfire smoke – and with a US location, English, °F and mph are set automatically
- **Radar & maps** with up to 48 hours of history, nowcast, lightning, storm tracking and a thunderstorm monitor
- **Home Assistant:** outdoor sensors, CO₂ monitor, window sensors, smart home switches, door camera, events for your automations
- **Push & voice:** warnings, rain soon, frost, poor indoor air – to your phone (HA app, Telegram, ntfy) or spoken
- **More pages:** calendar, shopping list, notice board, news, Bundesliga, electricity price, system status
- **English and German**, metric or US units, phone view, remote control from your phone
- **One small container** (≈ 42 MB) for amd64, arm64 and armv7 – Python standard library, plain JavaScript, no build step

## Screenshots

<table>
<tr>
<td><img src="docs/screenshots/en/sunny.jpg" alt="Sunny day"><br><sub>Standard design, sunny day</sub></td>
<td><img src="docs/screenshots/en/storm-night.jpg" alt="Thunderstorm at night"><br><sub>Thunderstorm at night with a DWD warning</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/radar.jpg" alt="Radar & maps"><br><sub>Radar & maps: DWD precipitation radar (German UI, real data)</sub></td>
<td><img src="docs/screenshots/en/dramatic.jpg" alt="Dramatic design"><br><sub>“Dramatic” design</sub></td>
</tr>
</table>

<details>
<summary><b>More screenshots</b> – designs, satellite, Home Assistant, settings, phone</summary>
<br>
<table>
<tr>
<td><img src="docs/screenshots/en/fog-hours.jpg" alt="Fog in the morning with hourly forecast"><br><sub>Morning fog, next 24 hours on the right</sub></td>
<td><img src="docs/screenshots/en/liquid-week.jpg" alt="Liquid Glass design with week overview"><br><sub>“Liquid Glass” design with week overview</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/en/graphite.jpg" alt="Graphite design"><br><sub>“Graphite” design</sub></td>
<td><img src="docs/screenshots/en/graphite-snow.jpg" alt="Graphite design with snow"><br><sub>“Graphite” in snowfall</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/en/dramatic-evening.jpg" alt="Dramatic design in the evening"><br><sub>“Dramatic” in the evening, sky & environment</sub></td>
<td><img src="docs/screenshots/satellit.jpg" alt="Satellite image at night"><br><sub>Satellite (EUMETSAT GeoColour) at night (German UI, real data)</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/en/outdoor.jpg" alt="Outdoor sensors from Home Assistant"><br><sub>Outdoor & indoor air (Home Assistant)</sub></td>
<td><img src="docs/screenshots/en/system.jpg" alt="System & network"><br><sub>System & network</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/en/settings-design.jpg" alt="Settings: display & design"><br><sub>Settings: language, units, design and performance</sub></td>
<td><img src="docs/screenshots/en/settings-display.jpg" alt="Settings: weather page"><br><sub>Settings: weather page and right column</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/en/settings-sky.jpg" alt="Settings: cards of the right column"><br><sub>Settings: cards appear right below their view</sub></td>
<td align="center"><img src="docs/screenshots/en/phone.jpg" alt="Phone view" width="200"><br><sub>Phone view</sub></td>
</tr>
</table>
</details>

<sub>The radar and satellite pictures show real data; all other pictures were taken in demo mode (`DEMO=1`) with test data.</sub>

## Quick start

Requirement: Docker with Compose v2 (2.24 or newer).

### Option A: ready-made image (recommended)

Pre-built images for **amd64** (PC, Intel/AMD NAS), **arm64** (Raspberry Pi 4/5, ARM NAS) and **armv7** (older Raspberry Pi) are published on [Docker Hub](https://hub.docker.com/r/sametazak/wettermonitor) (`sametazak/wettermonitor`) and the GitHub Container Registry (`ghcr.io/samet04/wettermonitor`). Nothing has to be built.

```sh
mkdir wettermonitor && cd wettermonitor
curl -O https://raw.githubusercontent.com/samet04/wettermonitor/main/docker-compose.yml
curl -o .env https://raw.githubusercontent.com/samet04/wettermonitor/main/.env.example   # optional, adjust settings
docker compose up -d
```

Or without Compose:

```sh
docker run -d --name wettermonitor --restart unless-stopped -p 8090:8080 \
  -v wetter-data:/data -e TZ=Europe/Berlin sametazak/wettermonitor:latest
```

On a NAS with a Docker app (UGREEN, Synology Container Manager, QNAP Container Station …): search the registry for **`sametazak/wettermonitor`**, or create a new project and paste the contents of `docker-compose.yml`.

**Update:** `docker compose pull && docker compose up -d` (or in the NAS Docker app: pull the image again and recreate the container). Settings stay in the data volume. Tags: `latest` (newest release) or a fixed version such as `2.0`.

### Option B: build from source

```sh
git clone https://github.com/samet04/wettermonitor.git
cd wettermonitor
cp .env.example .env      # adjust settings (location, language, Home Assistant …) – optional
# in docker-compose.yml: comment out "image:" and enable "build: ."
docker compose up -d --build
```

### First steps

Open `http://<server>:8090` in a browser (on the display use F11 or kiosk mode). To change the location: gear icon at the top right → **Locations** → type a city or postcode → choose it. The location is stored in the data volume and applies to all displays.

## Configuration

Almost everything can be changed in the monitor itself (gear icon). The settings are grouped into *Locations · Display & design · Weather page · Warnings · Night & schedule · Pages · Indoor air & window · Home Assistant · Announcements & push · System*. *Design* and *performance* apply to the current device only, everything else to all displays.

All environment options are listed, with comments, in **[`.env.example`](.env.example)**. Credentials (Home Assistant token, Telegram, `API_TOKEN` …) belong only in your own `.env`, which is excluded from git (`.gitignore`). Without a `.env` the monitor starts with defaults (Berlin, German interface, no Home Assistant).

<sub>Older Compose without `required: false`? Replace the two lines `path:` / `required:` in `docker-compose.yml` with `- .env` and create the `.env` file.</sub>

### Language

The interface comes in English and German. Without a choice it follows the main location: German in Germany, Austria and Switzerland, English everywhere else. Units follow it too: °F/in/mph for a US location, metric otherwise. To choose yourself:

- **Settings → Display & design → Language** – applies to all displays; the pages reload by themselves.
- `WM_LANG=en` in the `.env` – default language for a fresh installation.
- `?lang=en` (or `?lang=de`) appended to the address – for one device only, e.g. `http://<server>:8090/?lang=en`.

Dates, times and numbers follow the language (e.g. “Friday 11 December”, “12.5 °C”). Push messages and voice announcements are sent in the chosen language. Text that comes from outside sources is shown as delivered: DWD warning texts (the DWD publishes in German), news headlines, calendar entries, football club names and the names of your Home Assistant devices. For an English voice on a Raspberry Pi install `espeak-ng` (see [Notifications & voice](#notifications--voice)).

The translation lives in `app/static/i18n/en.json` (German → English). Missing a word? Add a line there; the server picks up the change without a restart.

### Units

Settings → Display & design → **Units**: *Metric (°C, mm)* or *US (°F, in)*; **Wind unit**: km/h, m/s, Beaufort, mph or knots. Alternatively `WM_UNITS=imperial` in the `.env`, or `?units=imperial` for one device. All values are converted for display only; the maps on the radar page keep the scales of their source (°C, mm). Home Assistant sensors are shown in the unit Home Assistant reports.

### More options

- **Calendar**: iCal links in the settings (*Pages → Home*) or `CAL_URLS="Family|https://…/basic.ics"`. Simple recurrences (daily/weekly/monthly/yearly) are supported.
- **Network check** (System page): `NET_HOSTS=Router|192.168.1.1:80,NAS|192.168.1.20:5000`.
- **Guest Wi-Fi QR code**: `WIFI_SSID`, `WIFI_PASS`, `WIFI_AUTH`.
- **Docker status**: mount the socket read-only (commented line in `docker-compose.yml`).
- **Switching the display off** on a Raspberry Pi (a browser can only show black): e.g. via cron `wlr-randr --output HDMI-A-1 --off` / `--on`.
- **Embedding via iframe**: every page can be embedded in your own website. The interface fits the frame and the sky fills the edges.
- **Extra script**: `EXTRA_SCRIPT=/static/my.js` is included in every page (e.g. a “back” button for a kiosk menu).

### Storage

Everything that is saved (settings, lists, `mapcache/`, `archive/`) lives in the Docker volume `wetter-data` and survives updates. Settings can be exported and imported under **Settings → System**.

You can also use a **folder on the host** instead of the volume:

```yaml
    volumes:
      - /path/on/the/host/weather:/data
```

On start, the container sets the folder's owner itself and then keeps running as a normal user (uid 10001). If the folder should belong to your own user, set `PUID` and `PGID` (e.g. `PUID=1000`, `PGID=1000`, see `id -u` / `id -g`). If the folder still can't be written (e.g. on a network share), the interface shows a red notice and the container log explains the fix.

## Security

- Made for your **home network**. Without a password there is no login: anyone who can reach the page can change settings, lists and see the debug page.
- **Optional password:** set `WM_PASSWORD=…` in the `.env`. Viewing stays open for everyone; changing settings or locations and switching smart home devices then asks for the password once per device (“Remember on this device” keeps it for 30 days; *Settings → System → Lock now* ends it). Five wrong attempts lock out for 5 minutes. The Android app or scripts can send `API_TOKEN` as `Authorization: Bearer …` instead. Forgot it? Change or remove `WM_PASSWORD` and restart the container.
- **Visitor mode** (`WM_VISITOR_MODE=1`, only together with `WM_PASSWORD`): visitors only see weather, radar, cities, information and outdoor. Home, smart home, system, status, debug and the remote appear after logging in (gear icon or `/admin`); without logging in nobody can change anything, including lists and the pinboard.
- Do not expose it to the internet unprotected. Even with a password, public hosting is not recommended (see the note at the top). For access from outside (Android app, Cloudflare Tunnel or similar) set `API_TOKEN` – requests from outside the home network then need the token.
- The Home Assistant token stays on the server and is never sent to a browser.
- The server runs as a normal user (uid 10001 or `PUID`), not as root. It only needs root briefly at start to set the owner of the data folder. Mount the Docker socket only if you need it, and read-only.

## Features

### Weather page

- **Current weather**: temperature, feels-like, wind, humidity, chance of rain, the next three days. Tap a tile for details (day details with morning/midday/evening/night and hourly curve; wind, humidity and rain details).
- **Right column**, rotating if several are on: rain radar (90 min history + 60 min nowcast), more days, next 24 hours, week overview (10 days), sky & environment, tips & indoor air, everyday & home.
- **Hints below the temperature**: rain countdown (“Rain in approx. 25 min · lasts approx. 45 min”, from Open-Meteo 15-minute data), clothing and activity tips, comparison with yesterday, heating tip, measured vs. forecast (Home Assistant).
- **Sky & environment**: sun arc, moon phase, UV index, air quality, pollen (in season), water level of the nearest gauge within 30 km (PEGELONLINE, Germany).
- **Everyday & home**: laundry drying index, air feel (dew point), starry sky tonight, heating tip, history & records (daily record, average since 2010, last 30 days), Home Assistant tiles (e.g. solar, consumption).
- **Official warnings** (DWD level 1 yellow to 4 purple, NWS in America): a new warning first appears as a large window, then shrinks to a pill next to the clock. Test any level under *Settings → Warnings*.
- **Multiple locations**: main location plus up to 29 more, optionally rotating (30 s to 5 min). Search by name or postcode (all countries).
- **Night mode & schedule**: dim or black at fixed times or after sunset; e.g. hourly view in the morning, radar during the day, outdoor page in the evening.
- **Focus mode** (key `F`): only the current weather. **Idle clock** after a few minutes without touch. **Swipe gestures**, seasonal decoration.
- **Offline display**: if the connection drops, the last data stays on screen with “As of HH:MM”.

### More pages

Bar at the bottom: *Weather · Radar · Home · Smart Home · Information · System*. Each page can be turned off under *Settings → Pages*; after a set time without touch the monitor returns to the weather page.

| Page | Address | Content |
|---|---|---|
| Cities | `/staedte` | All locations side by side, 10 per page with paging (up to 30): current weather, high and low, rain, wind and the next 3 days. Tap one to open the weather page for it. Order as under *Locations* (↑ ↓) or alphabetical, pages can switch automatically |
| Radar & maps | `/radar` | Radar up to 48 h back, nowcast, warnings, lightning, storm tracking, pollen, forecast maps, satellite, thunderstorm mode, multiview |
| Outdoor | `/aussen` | Outdoor sensors from Home Assistant with 24-hour curves, indoor air |
| Home | `/zuhause` | Calendar (iCal links), shopping list, to-do, notice board (shown on all displays), kitchen timer, countdowns |
| Smart Home | `/smart` | Switch lights, scenes, blinds and thermostats, who is home, door camera, music, “appliance running” |
| Information | `/info` | News (RSS), Bundesliga (OpenLigaDB), electricity price with the cheapest 3 hours (aWATTar, Germany/Austria) |
| System | `/technik` | CPU/RAM/temperature/storage, Docker containers, network check, guest Wi-Fi QR code |
| Remote | `/remote` | Phone remote control: view, location, pages, night mode, test warning, reload displays |
| Status | `/status` | Status of all data sources |
| Map debug | `/debug` | Live view of map loading, cache and map service requests |

### Designs, performance, phone

- **Designs** (*Settings → Display & design*, per device): *Standard* (colourful sky), *Liquid Glass* (glass with edge light), *Graphite* (calm and dark, own layout) and *Dramatic* (stormy sky, large delicate type, own layout).
- **Performance levels** *High / Balanced / Economy / Minimal*. Until you choose one yourself, the level is picked automatically: phones and tablets start in *Economy*, devices with up to 4 cores or 4 GB (e.g. Raspberry Pi 4) in *Balanced*. On weak hardware blur effects and particles are reduced automatically. Try them via the address: `?theme=liquid|graphite|dramatic`, `?perf=high|mid|low|min`.
- **Phone view**: the interface adapts automatically to screens up to 820 px wide (force with `?mobile=1` / `?mobile=0`).
- The page scales a fixed 1920×1080 stage to any window and always stays 16:9.

## Home Assistant

Optional. Set `HA_URL` and `HA_TOKEN` (long-lived access token: HA → Profile → Security) in the `.env`. Then choose sensors directly in the settings:

- **Outdoor page**: up to 8 sensors (`HA_SENSORS=entity_id|Name,…` as an alternative); the first one is the main value.
- **Indoor air (CO₂ monitor)**: CO₂, humidity, temperature and window sensor (`ROOM_CO2`, `ROOM_HUM`, `ROOM_TEMP`, `ROOM_WINDOW`). From 1000 ppm a yellow “Please air the room” notice appears, from 1500 ppm a red one, with an airing tip matching the outdoor temperature. A second room can be added.
- **Window sensor**: notices “Window opened / closed”, “Window is still open” in the cold, “window can be closed” once the air is fresh.
- **Home tiles** (`HA_TILES`), **Smart Home** devices, **doorbell** with camera image, **appliance done** (washing machine via power sensor).
- **Events to Home Assistant** (optional): `wettermonitor_warnung`, `wettermonitor_frost`, `wettermonitor_sturm`, `wettermonitor_hitze`, plus the sensors `sensor.wettermonitor_temperatur`, `_boeen`, `_regen_in_min`, `_warnstufe`.

<details>
<summary>Example automation: open the blinds on a storm warning</summary>

```yaml
trigger:
  - platform: event
    event_type: wettermonitor_sturm
action:
  - service: cover.open_cover
    target: { entity_id: cover.living_room }
```
</details>

## Notifications & voice

**Push to your phone** (works even when no display is on). Targets in the `.env`, switches under *Settings → Announcements & push*:

```sh
HA_NOTIFY=notify.mobile_app_your_phone   # Home Assistant app service
# or Telegram: create a bot with @BotFather, write to it, get the chat ID e.g. via @userinfobot
TELEGRAM_TOKEN=123456:ABC…
TELEGRAM_CHAT=123456789
# or ntfy (for server rules)
NTFY_URL=https://ntfy.sh/a-long-secret-topic
```

Notified events: weather warning from level 2, rain in 15 minutes, night frost, window open too long in the cold, CO₂ above the alarm level for more than 10 minutes (each once per event). “Send test message” checks the setup.

**Voice announcements** use the browser's speech output (Chromium). The monitor speaks on new severe weather warnings, rain soon, poor indoor air and an open window in the cold (each announcement at most every 15–60 minutes). On a Raspberry Pi:

```bash
sudo apt install speech-dispatcher espeak-ng
```

and start Chromium with `--autoplay-policy=no-user-gesture-required`.

## Radar & maps

- Timeline with scrubber, history 1 / 3 / 8 / 24 / 48 h (radar and satellite up to 48 h; for 24/48 h the player shows one image every 10/20 minutes), speed 1×–8×, opacity, space bar and arrow keys, full screen (`F`), auto-update every minute.
- **Maps**: precipitation radar, radar + nowcast, RADOLAN, lightning, warnings (tap for all warnings at that spot), storm tracking (cells, track, forecast cone; tap for cell data such as hail probability), pollen, UV, temperature, wind, pressure, rain amount, feels-like and more. **Satellite** (EUMETSAT): GeoColour, true colour, infrared, cloud type, fog, thunderstorm RGB, air masses, water vapour, rapid scan, rain rate, lightning, snow, dust, volcanic ash, fires.
- **Fast / Sharp**: one image from the server cache, or sharp tiles that stay crisp when you zoom in.
- **Thunderstorm mode** (several maps stacked on one timeline, distance rings 25/50/100 km) and **Multiview** (2 or 4 maps side by side).
- **Thunderstorm window**: on a thunderstorm warning the weather page opens the thunderstorm monitor for a set time (*Settings → Warnings*).
- **Choose maps**: hide maps you don't need; they are then no longer preloaded.
- The DWD maps cover Germany; satellite images cover Europe. In Europe, warnings, radar and storm tracking are only available for Germany.

### Map region: Europe or America

*Settings → Locations → **Map region*** switches the radar page between *Europe* (DWD, EUMETSAT) and *America* (free US sources). *Automatic* (default) follows the main location: west of 30° W means America. You can also set `WM_REGION=us` in the `.env`. The radar and warnings on the weather page always use the source matching the location shown, so a rotating US location gets US radar and NWS warnings even in Europe mode.

| Group | Maps in the America region | Source |
|---|---|---|
| Radar | Radar (MRMS mosaic, ~7 h history), NEXRAD (48 h), measured rain 1 h / 24 h / 72 h | NOAA nowCOAST, Iowa Environmental Mesonet |
| Satellite | GeoColor East & West, air mass (NASA GIBS, ~1–2 h delay); infrared, visible, water vapour, shortwave, snow/ice (GOES, every 5 min) | NASA GIBS, NOAA nowCOAST |
| Hazards | Lightning density, NWS warnings (tap for details), storm polygons (tornado, severe thunderstorm, flash flood), hurricanes | NOAA nowCOAST, NWS, Iowa Environmental Mesonet, NHC |
| Forecast | Temperature, wind, pressure, rain 6 h, UV index | DWD ICON (global) |

There is no nowcast and no storm-cell tracking for America (no free source); the thunderstorm mode uses radar, lightning, storm polygons and warnings instead. All US sources are free and need no API key. A postcode search shows matches from all countries; in the America region US places come first, otherwise German and European ones.

<details>
<summary><b>Map cache, archive and consideration for the map services</b></summary>
<br>

The server loads map images, caches them in memory and on disk (`/data/mapcache`) and shares them between all displays. To go easy on the services, tile preloading and the archive are **off** by default:

| Variable | Default | Meaning |
|---|---|---|
| `MAP_WARM` | `1` | preload map images (latest first, then history) |
| `MAP_TILE_WARM` | `0` | also preload tiles for sharp mode around your locations |
| `MAP_ARCHIVE` | `0` | keep images of selected maps for days (calendar button in the player) |
| `MAP_DISK_MB` | `3000` | maximum size of the map cache (`/data/mapcache`). It's cleaned up every 10 minutes: expired images and anything older than `MAP_KEEP_DAYS` are removed, then the oldest images until it's under the limit. If the limit is too small, map images are downloaded again more often |
| `MAP_KEEP_DAYS` | `14` | how long past map images are kept at most |
| `MAP_DWD_PARALLEL` | `8` | simultaneous requests to the map services |
| `MAP_WAIT_S` | `4` | max. wait for a tile before answering from the cache |

If a map service refuses requests or is down, preloading pauses automatically (1 to 16 minutes) and the radar page shows a notice; pages keep working from the cache. More options (zoom levels, radius, archive size …) are in `.env.example`. Diagnostics: `/api/map/test?layer=Wind`, `/api/map/scale?layer=UV`, `/api/radar/debug`, `/debug`.
</details>

## Data sources

| What | Source |
|---|---|
| Weather | Open-Meteo, no API key (USA: NOAA GFS & HRRR, Germany: DWD ICON – the best model for each location) |
| Location search | Open-Meteo Geocoding; postcodes additionally via OpenStreetMap Nominatim (all countries) |
| Warnings | DWD via Bright Sky (`api.brightsky.dev/alerts`) |
| Radar, weather maps | DWD GeoServer WMS `maps.dwd.de` |
| Satellite | EUMETSAT EUMETView (`view.eumetsat.int`) |
| Base map | Esri World Dark Gray, fallback OpenStreetMap (change with `TILE_URL`) |
| Information | RSS feeds (default: Tagesschau), OpenLigaDB, aWATTar |
| Water levels | PEGELONLINE |
| America: radar, satellite, lightning, warnings map | NOAA nowCOAST (`nowcoast.noaa.gov`), Iowa Environmental Mesonet (`mesonet.agron.iastate.edu`), NASA GIBS (`gibs.earthdata.nasa.gov`) |
| America: warnings, text forecast, station readings, Forecast Discussion | National Weather Service (`api.weather.gov`) |
| America: severe weather outlook | NOAA Storm Prediction Center (`spc.noaa.gov`, `mapservices.weather.noaa.gov`) |
| America: storm reports | Iowa Environmental Mesonet (Local Storm Reports) |
| America: wildfire smoke, PM2.5, ozone | NOAA/NWS NDGD air quality forecasts (`mapservices.weather.noaa.gov`) |
| America: rain forecast, 6–10 day outlook, fire weather, winter storms, snow depth, drought | NOAA WPC, CPC, SPC and NOHRSC (`mapservices.weather.noaa.gov`) |
| Air quality | Open-Meteo / CAMS (USA: EPA AQI scale, Europe: European AQI) |

The container needs outgoing internet access to these hosts.

**Terms of use** – the monitor shows the source credits; please do not remove them:
- **Deutscher Wetterdienst:** geodata under CC BY 4.0 / GeoNutzV, credit “Deutscher Wetterdienst”.
- **Open-Meteo:** free for non-commercial use, data under CC BY 4.0. Commercial use needs an Open-Meteo plan.
- **EUMETSAT:** images credited “© EUMETSAT”; EUMETSAT's data policy applies.
- **NOAA / National Weather Service, NASA GIBS:** US government data, free to use; please keep the credits. **Iowa Environmental Mesonet** (Iowa State University) offers its maps free of charge, please don't overload it.
- **OpenStreetMap Nominatim:** postcode search with at most one request per second and a cache; © OpenStreetMap contributors (ODbL).
- **Esri / OpenStreetMap:** credit “© Esri, © OpenStreetMap contributors”; Esri's terms and the OpenStreetMap tile usage policy apply. With a lot of traffic, set your own tile provider via `TILE_URL`.

## Preview & demo mode

```
http://<server>:8090/?preview=1                      automatic run through all scenes
http://<server>:8090/?scene=thunder&phase=night&warn=3
```

`scene`: clear, mostly, partly, cloudy, fog, drizzle, rain, heavy, snow, thunder ·
`phase`: night, dawn, day, dusk · `warn`: levels, e.g. `1,3` · `temp`: temperature · `panel`: radar, days, hours, week, sky, tips, home.

With `DEMO=1` the server delivers completely synthetic data (including radar) – no internet needed.

## Android app & remote access

The companion Android app (separate project) uses a few extra endpoints in `app/appapi.py` (solar forecast, server-side rules, CO₂ statistics, forecast accuracy, Home Assistant actions, app updates). For access without VPN, e.g. through a Cloudflare Tunnel:

1. Set `API_TOKEN` in the `.env` to a long random value (`python -c "import secrets; print(secrets.token_urlsafe(32))"`).
2. Create a tunnel in Cloudflare (Zero Trust → Networks → Tunnels) to `http://wettermonitor:8080`.
3. Requests from the home network need no token; everything through the tunnel does. In a browser open `https://…/?token=KEY` once – it is then kept as a cookie. `/healthz` is always open.

## Tech stack

<p>
<img alt="Python" src="https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white">
<img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black">
<img alt="HTML5" src="https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white">
<img alt="CSS" src="https://img.shields.io/badge/CSS-663399?logo=css&logoColor=white">
<img alt="Leaflet" src="https://img.shields.io/badge/Leaflet-199900?logo=leaflet&logoColor=white">
<img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white">
<img alt="GitHub Actions" src="https://img.shields.io/badge/GitHub%20Actions-2088FF?logo=githubactions&logoColor=white">
</p>

- **Server:** Python standard library only (`http.server`, `urllib`, `threading`) – no pip packages.
- **Browser:** plain JavaScript, HTML and CSS – no framework, no build step. Maps with Leaflet.
- **Container:** `python:3.12-slim`, runs as a normal user. Multi-arch images are built by GitHub Actions on every release.

## Contributing

Ideas, bug reports and pull requests are welcome – please open an [issue](https://github.com/samet04/wettermonitor/issues) first for larger changes.

- **Translations:** the English text lives in `app/static/i18n/en.json` (German → English). A missing or clumsy word is a great first contribution.
- **Bugs:** please include the version (shown in the container log and under `/api/config`), browser/device and, if possible, a screenshot.
- Contributions are published under the same license (CC BY-NC-SA 4.0).

## License

Wettermonitor is licensed under **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)** ([`LICENSE`](LICENSE)) since version 1.4: you may use, change and share it **for non-commercial purposes**, with credit and a link to this repository; changed versions must be shared under the same license. Versions 1.0–1.3 were released under the MIT License. Commercial use? Please get in touch via GitHub.

Bundled: Leaflet (BSD-2-Clause, `app/static/vendor/leaflet/LICENSE`), QR Code Generator by Kazuhiko Arase (MIT, notice in `app/static/vendor/qrcode.js`) and the Inter typeface (SIL Open Font License 1.1, `app/static/fonts/OFL.txt`).

## Acknowledgements

Weather data and maps from [Deutscher Wetterdienst](https://www.dwd.de), [Open-Meteo](https://open-meteo.com), [EUMETSAT](https://www.eumetsat.int), [Bright Sky](https://brightsky.dev), [NOAA](https://www.noaa.gov) / [National Weather Service](https://www.weather.gov), [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api), [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu), [PEGELONLINE](https://www.pegelonline.wsv.de) and [OpenStreetMap](https://www.openstreetmap.org). Thanks to everyone in the community who suggested features – the Docker images and password protection came from your feedback.

<div align="center">

---

**If you like Wettermonitor, give it a star – it helps others find it.**

</div>
