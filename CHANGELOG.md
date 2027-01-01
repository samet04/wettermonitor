# Changelog

## 2.0.2 – 2026-12-29

### New

- **Own symbols instead of emojis** on the “Radar & maps” page: every map has a clean line symbol, tinted by group (radar blue, satellite violet, hazards orange, forecast turquoise, environment green). They look the same on every device – no more colorful phone emojis. This also applies to the mode buttons (map, thunderstorm, multiview), the info box, the multiview labels and the “Choose maps” window.
- **Scales for the US maps:** nearly every American map now shows a color scale at the bottom – NEXRAD (dBZ), rain 1 h / 24 h / 72 h, SPC outlooks (TSTM to High), tornado, hail and wind probabilities, wildfire smoke, storm polygons, hurricanes, rain forecasts, 6–10 day outlooks, fire weather, winter storm index, snow depth, PM2.5, ozone and drought. Rain and snow are labeled in inches with US units and in mm/cm otherwise.

### Fixed

- **Some of the new US maps from 2.0.1 showed the wrong product:** NOAA's map service numbers its layers differently for map images than in its catalog. “Rain today / 3 days / 7 days”, the winter storm index, fire weather, snow depth and drought now show the intended map, and the 6–10 day temperature and precipitation outlooks are no longer swapped.

## 2.0.1 – 2026-12-28

### New

- **Many more maps for America** on the radar page, all from NOAA:
  - *Forecast:* rain today, rain over the next 3 days and over the next 7 days (Weather Prediction Center), and the 6–10 day outlook for temperature and precipitation (Climate Prediction Center: warmer/colder or wetter/drier than normal).
  - *Hazards:* fire weather outlook (Storm Prediction Center) and the Winter Storm Severity Index for the next 3 days (Weather Prediction Center).
  - *Environment* (new group for America): snow depth (NOHRSC), fine particles PM2.5 and ozone forecasts (national air quality model) and the monthly drought outlook.
- **Sources button on the weather page:** the long source line at the bottom left is now a small button (“Sources: DWD · Open-Meteo” or “Sources: NOAA / NWS · Open-Meteo”). It opens a window listing every data source by topic – weather, warnings, radar & maps, environment and location search.
- The **“Choose maps” window** on the radar page now fades in and out like the settings menu, and the map tiles change smoothly when you select or deselect them.

### Fixed

- **US radar sometimes showed DWD images:** after switching the map region from Europe to America, individual frames of the animation could still come from the browser cache of the European radar (both maps use the same internal names). Every map request now includes the region, so images of the two regions can no longer get mixed up.
- **Several warnings couldn't be scrolled:** with more than one warning, the warnings window was cut off and the list didn't scroll. It now scrolls with mouse wheel, touch and swipe; scrolling stops the automatic closing, and a tap inside the list no longer closes the window.
- **Debug page with the America region:** the data flow box at the top left now says “NOAA & NASA” instead of “DWD & EUMETSAT”, and outage and pause messages name the right service.

## 2.0 – 2026-12-27

The biggest update so far: Wettermonitor is now just as useful in the USA as in Germany.

### New: NWS forecast panel

- New panel **“NWS forecast”** on the weather page (*Settings → Weather page*). For US locations it is switched on automatically; for locations outside the USA it stays hidden.
- **Live readings** from the nearest NWS weather station: temperature, feels like, humidity, wind and gusts, air pressure and visibility, with the station name and how old the reading is. Readings older than 3 hours are skipped and the next station is used.
- The **official NWS text forecast** for the next periods (e.g. “Tonight”, “Monday”, “Monday Night”) with icon, temperature and the short forecast.
- The full **Area Forecast Discussion** of your local NWS office – the background text in which the meteorologists explain their forecast – opens in a large window.
- On phones the panel has its own **“NWS” tab**; it only appears for US locations.
- The panel can also be selected on the **remote** page.

### New: severe weather from the Storm Prediction Center

- The NWS panel shows the **severe thunderstorm risk** for your location for today, tomorrow and day 3, with the official SPC categories (Marginal, Slight, Enhanced, Moderate, High) in their usual colors.
- **Storm reports** (tornado, hail, wind damage) within 50 miles from the last 24 hours, with type, place and time.
- From **“Slight”** on, a **hint appears under the temperature** on the weather page. It can be switched off under *Settings → Hints → Severe weather risk (USA)*.

### New: maps for America

- On the radar page with the America map region: SPC **severe weather outlook for today, tomorrow and day 3**, the **tornado, hail and damaging wind probabilities** for today, and a **wildfire smoke** map (NWS smoke forecast, hourly).
- The debug page and the status of the map services also know the new NOAA map service.

### New: air quality for the USA

- For US locations the air quality card uses the **EPA AQI scale** (the same as AirNow) with its six levels from “Good” to “Hazardous” and the EPA colors. Europe keeps the European index.
- The pollen card is hidden for US locations, because no pollen data is available there.

### New: automatic settings for your country

- With a **main location in the USA** and nothing chosen yet, the interface automatically uses **English, °F, inches and mph**, and the weather page shows the radar plus the NWS panel.
- With a main location **outside Germany, Austria and Switzerland**, the default language is now **English**. In Germany, Austria and Switzerland it stays German.
- Your own choices in the settings and the environment variables `WM_LANG` and `WM_UNITS` always win.

### Changed

- The source line on the weather page names **NOAA GFS & HRRR** (the weather models Open-Meteo uses for the USA) and the **National Weather Service** for US locations.
- The **demo mode** includes US example data (station readings, text forecast, SPC risk, storm reports, Forecast Discussion and EPA air quality) for a location in the USA.
- The **download badge** in the README now counts Docker Hub pulls and GitHub package (GHCR) downloads together.
- The **READMEs** no longer use emojis.
- README, Docker Hub page and website describe the new US features and list the new data sources (National Weather Service, Storm Prediction Center, Iowa Environmental Mesonet storm reports, NWS smoke forecast).

## 1.8.1 – 2026-12-26

### New

- **Cities: more than 10 locations with paging.** Up to 29 additional locations (30 in total), 10 per page. Below the cards: *Back* on the left, the current page in the middle (with dots to jump directly), *Next* on the right. Arrow keys and swiping work too. Optionally the pages switch automatically every 15 s, 30 s or 1 min (*Settings → Pages → Cities*) – handy for wall displays. Only the visible page loads its weather.

### Fixed

- **The map cache grew far beyond `MAP_DISK_MB`.** It was only cleaned up at the end of a full preload round, which can take very long or never finish with many maps – so the limit had no effect. A separate cleanup now runs every 10 minutes (and in between when a lot is written): it removes expired images, images older than `MAP_KEEP_DAYS` and leftover temporary files, then the oldest images until the cache is below the limit. The log shows how much was freed. A very small limit (under 200 MB) gets a hint in the log, because the map history may then not fit and images are downloaded again more often.

## 1.8 – 2026-12-26

### New

- **Visitor mode** (`WM_VISITOR_MODE=1`, together with `WM_PASSWORD`): visitors only see weather, radar, cities, information and outdoor. Home, smart home, system, status, debug and the remote – including their data – are only available after logging in (gear icon or `/admin`). Without logging in nothing can be changed, including lists and the pinboard.
- **Sort cities:** move locations up and down under *Settings → Locations* or sort them A–Z with one click. The “Cities” page can also sort alphabetically on its own (*Settings → Pages → Cities → Order*).
- **No more black bars:** on screens or frames that aren't 16:9 (iframes, 4:3 tablets, ultrawide monitors), the animated sky and landscape now fill the whole window while the interface stays fitted. The other pages fill the edges with their background too.
- Note in README, Docker Hub and the website: use at your own risk; meant for private use, public hosting for a wide audience is not recommended.

### Fixed

- **Pages embedded in an iframe** (e.g. “Cities”) were shown at full 1920×1080 size: cut off on all sides, without the bottom bar, and the scrollbars did nothing. Scaling now also works when embedded, and the bottom bar appears.

## 1.7 – 2026-12-24

### New

- **“Cities” page** (`/staedte`): all your locations side by side – the main location plus up to 9 more. Each card shows the current weather, high and low, rain probability, wind, the local time (if it differs) and the next 3 days. Tap a card to open the weather page for that city. The page appears in the bottom bar as soon as at least one more location is added under *Settings → Locations* and can be hidden under *Settings → Pages*. On phones the cities are listed one below the other.
- Up to **9 additional locations** (before: 6).

### Fixed

- **Host folders as data folder** (`- /path/on/host:/data`) stayed empty and settings were lost after a restart. The container ran as user 10001 and could not write to a folder that belongs to root or another user – saving failed silently. The container now starts as root, sets the owner of the data folder and then drops to user 10001. `PUID`/`PGID` choose your own user instead. If the folder still can't be written (e.g. a network share), a red notice appears in the interface and the log explains the fix.
- The Docker socket (Technik page) no longer needs `user: "0"`: its group is added automatically.

## 1.6.1 – 2026-12-22

Two fixes for the mobile view.

### Fixed

- **Tapping a tile on a phone did nothing and the tile disappeared.** The detail view (day, wind, humidity, rain) was only laid out for the large 1920×1080 stage; on phones it was squeezed to zero height while the tiles were already faded out. On phones it now opens as a full-screen layer that slides up, can be scrolled and is closed with ✕ – with a layout made for narrow screens. On a PC nothing changes.
- **Switching to Liquid Glass on a phone scaled everything oddly.** The settings window was allowed to grow with its content in Liquid Glass and became about 1500 px wide – huge, cut-off buttons. On phones it now always stays as wide as the screen.

## 1.6 – 2026-12-21

Much smoother and more stable on phones and tablets (thanks to issue #1).

### Fixed

- **Phones drew the animated sky in 4K.** The particle layer used the full device pixel ratio and was rendered at up to 3840×2160 on phones – every frame. It is now limited to what the display needs and to the performance level (phones: about 1630×920). This was the main cause of stuttering and of mobile browsers closing or reloading the tab.
- **Radar with 24/48 hours of history kept every image in memory.** In image mode the player loaded all time steps (up to ~580 images). It now thins out to a coarser time grid: at most 150 images on a PC and about 40 on phones and devices with little memory. In the thunderstorm and multiview modes, phones keep at most 24 images per layer.

### Changed

- **Automatic performance level:** as long as you have not chosen one yourself, phones and tablets start in *Economy*, devices with up to 4 CPU cores or 4 GB of memory (e.g. Raspberry Pi 4) in *Balanced*, everything else in *High*. The settings show “Chosen automatically for this device”; choosing a level yourself overrides it.
- **Background tabs rest:** the animated sky stops drawing and the regular checks for settings and notices pause while the page is not visible – they catch up immediately when you return.

Measured on a simulated phone (CPU slowed down 4×): weather page **8 → about 50 frames per second**, running CSS animations 197 → about 36, radar with 48 h history 577 → 33 images in memory.

## 1.5 – 2026-12-20

### Changed

- **Settings reorganised.** Same options, clearer order: *Locations · Display & design · Weather page · Warnings · Night & schedule · Pages · Indoor air & window · Home Assistant · Announcements & push · System*. Cards for the right column now sit directly under their view, and each page's settings sit under its on/off switch – both only appear when switched on. Warning pop-up, test warning and the thunderstorm window have their own section; the idle clock moved to *Night & schedule*, the window hint to *Indoor air & window*.

### Fixed

- **Postcode search:** many German postcodes (e.g. 45326, 10115, 50667) were not found and only a US place with the same ZIP code appeared – even with the map region set to Europe. Postcodes are now also looked up via OpenStreetMap Nominatim, and matches from all countries are shown: German and European places first, or US places first in the America region.

## 1.4 – 2026-12-15

### Changed

- **New license: CC BY-NC-SA 4.0.** Wettermonitor may be used, changed and shared for non-commercial purposes, with credit; changed versions must be shared under the same license. Versions 1.0–1.3 remain under the MIT License. Third-party components (Leaflet, QR Code Generator, Inter) keep their own licenses.

## 1.3 – 2026-12-13

### New

- **Ready-made Docker images** for amd64, arm64 and armv7 on the GitHub Container Registry: `ghcr.io/samet04/wettermonitor:latest` (or a fixed version such as `1.3`). Nothing has to be built any more; update with `docker compose pull && docker compose up -d`. A GitHub Actions workflow builds the images automatically for every release tag.
- **Optional password protection** (`WM_PASSWORD` in the `.env`). Viewing stays open; changing settings or locations, switching smart home devices, app actions and test notifications ask for the password once per device (remembered for 30 days if wanted). “Lock now” in the settings ends the unlock. Five wrong attempts lock out for 5 minutes. The Android app can use `API_TOKEN` instead.

### Changed

- `docker-compose.yml` now uses the ready-made image; building from source is still possible (`build: .`).

## 1.2 – 2026-12-12

### New

- **US units.** Settings → Display → Units: *Metric (°C, mm)* or *US (°F, in)*, or `WM_UNITS=imperial` in the `.env`, or `?units=imperial` for a single device. Temperatures, temperature differences, rainfall and distances are converted everywhere on the display; push messages and voice announcements follow the setting. Thresholds in the settings (frost, heat, window) are shown in the chosen unit.
- **Wind in mph and knots** in addition to km/h, m/s and Beaufort. Switching to US units also switches km/h to mph.
- Values from Home Assistant keep the unit Home Assistant reports; the forecast comparison converts automatically if a sensor reports °F.

### Changed

- Demo data uses neutral example IPs and cities.

## 1.1 – 2026-12-12

### New

- **English interface.** Settings → Display → Language (applies to all displays), or `WM_LANG=en` in the `.env`, or `?lang=en` for a single device. Dates, times and numbers follow the language; push messages and voice announcements are sent in the chosen language. The translation lives in `app/static/i18n/en.json`.
- **English README** (`README.md`); the German one is now `README.de.md`, with new English screenshots.
- **Map region Europe / America.** Settings → Locations → Map region (*Automatic*, *Europe*, *America*), or `WM_REGION=us`. The America region uses free US sources without API keys:
  - Radar: NOAA MRMS mosaic (nowCOAST), NEXRAD (Iowa Environmental Mesonet), measured rain 1 h / 24 h / 72 h (MRMS)
  - Satellite: GOES infrared, visible, water vapour, shortwave, snow/ice (every 5 min); GOES GeoColor East/West and air mass (NASA GIBS)
  - Hazards: lightning density, NWS warnings (tap for details), storm polygons (tornado, severe thunderstorm, flash flood), hurricanes (NHC)
  - Forecast: temperature, wind, pressure, rain 6 h, UV index (DWD ICON global)
- **Weather page in the US:** radar (NOAA MRMS) and warnings (National Weather Service) are picked automatically for locations in America, also for rotating locations. Thunderstorm and tornado warnings open the thunderstorm window.
- **Location search** prefers US places and ZIP codes in the America region.
- **48 hours of radar history** (DWD precipitation radar, RADOLAN RW, 24 h total, NEXRAD; RADOLAN RY 24 h). The 24 h / 48 h buttons now also work for radar maps, in thunderstorm mode and multiview. For 24/48 h the player shows one image every 10/20 minutes, and the server preloads exactly those.

### Changed

- Up to **8 simultaneous requests** to the map services (`MAP_DWD_PARALLEL=8`, `MAP_WORKERS=6`).
- The radar page timeline uses the time zone of the device instead of a fixed Europe/Berlin.
- Source credits on the weather page and for each map follow the source in use.
- The map archive stays off by default (`MAP_ARCHIVE=0`).
- Version shown in the container log and in `/api/config`; Docker image labels added.

### Upgrade

    git pull
    docker compose up -d --build

Settings and the map cache in the `wetter-data` volume are kept. If your `.env` sets `MAP_DWD_PARALLEL` or `MAP_ARCHIVE`, those values still win over the new defaults. After the restart the server needs a few minutes to preload the 48-hour history.

## 1.0 – 2026-12-11

First public release.
