# Wettermonitor

A self-hosted weather dashboard for 16:9 displays – wall-mounted monitor, old tablet or Raspberry Pi. Animated weather scenes, official **NOAA/NWS radar, warnings and text forecasts** (USA) or **DWD radar and warnings** (Europe), GOES/EUMETSAT satellite imagery and an optional **Home Assistant** integration. Interface in **English and German**, US or metric units – set automatically from your location.

*Selbst gehostetes Wetter-Dashboard für 16:9-Bildschirme mit DWD- und NOAA-Radar, Unwetterwarnungen, Satellitenbildern und Home Assistant – auf Deutsch und Englisch.*

![Wettermonitor](https://raw.githubusercontent.com/samet04/wettermonitor/main/docs/screenshots/en/overview.jpg)

**Source code, full documentation and screenshots:** https://github.com/samet04/wettermonitor

## Quick start

```
docker run -d --name wettermonitor --restart unless-stopped \
  -p 8090:8080 -v wetter-data:/data -e TZ=Europe/Berlin \
  sametazak/wettermonitor:latest
```

Then open `http://<server>:8090`. Choose your location via the gear icon at the top right.

With Docker Compose:

```yaml
services:
  wettermonitor:
    image: sametazak/wettermonitor:latest
    container_name: wettermonitor
    restart: unless-stopped
    ports:
      - "8090:8080"
    environment:
      - TZ=Europe/Berlin
      # - WM_LANG=en          # en | de
      # - WM_UNITS=imperial   # metric | imperial
      # - WM_PASSWORD=secret  # protect settings & smart home controls
      # - HA_URL=http://homeassistant.local:8123
      # - HA_TOKEN=your-long-lived-token
    volumes:
      - wetter-data:/data

volumes:
  wetter-data:
```

**Update:** `docker compose pull && docker compose up -d` – settings stay in the `wetter-data` volume.

**Host folder instead of a volume:** `- /path/on/host:/data` works too – the container sets the folder's owner on start. Set `PUID`/`PGID` if the folder should belong to your own user.

## Note

Use at your own risk. Wettermonitor is meant for **private use** (home network, family). Hosting it as a public website for a wide audience is not recommended. Weather data and warnings come without guarantee.

## Tags & platforms

| Tag | Meaning |
|---|---|
| `latest` | newest release |
| `2.0`, … | fixed version |

Platforms: `linux/amd64`, `linux/arm64` (Raspberry Pi 4/5, ARM NAS), `linux/arm/v7` (older Raspberry Pi).

The same images are also available as `ghcr.io/samet04/wettermonitor`.

## Features

- Current weather, hourly and 10-day forecast, rain countdown, sun & moon, UV, air quality, pollen
- Radar & maps up to 48 h back: MRMS / NEXRAD, GOES, NWS warnings, SPC severe weather outlooks, hurricanes, wildfire smoke, WPC rain forecasts, snow depth, air quality and drought (USA); DWD / RADOLAN, lightning, storm tracking, satellite (Europe)
- USA: official NWS text forecast, Forecast Discussion, live readings from the nearest NWS station, SPC risk for your location, nearby storm reports, EPA air quality index
- Official weather warnings with pop-up and push notifications (Home Assistant, Telegram, ntfy)
- Four designs, night mode, schedules, phone view, voice announcements
- Home Assistant: outdoor sensors, indoor air / CO₂, window sensors, smart home controls, door camera
- Extra pages: calendar, shopping list, notice board, news, system status
- Optional password for settings and smart home controls (`WM_PASSWORD`)

All options are listed in [`.env.example`](https://github.com/samet04/wettermonitor/blob/main/.env.example).

License: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) – free for non-commercial use; changed versions must be shared under the same license. Versions up to 1.3: MIT.
