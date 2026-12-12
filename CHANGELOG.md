# Changelog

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
