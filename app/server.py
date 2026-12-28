#!/usr/bin/env python3
"""
Wettermonitor – kleiner Backend-Server (nur Python-Standardbibliothek).

Datenquellen
  • Wetter / Vorhersage : Open-Meteo (ICON-Modelle des DWD, kein API-Key)
  • Ortssuche           : Open-Meteo Geocoding
  • Wetterwarnungen     : DWD-Warnungen über Bright Sky (https://brightsky.dev)
  • Regenradar          : DWD GeoServer WMS (maps.dwd.de), Layer
                          dwd:Niederschlagsradar (Vergangenheit) und
                          dwd:Radar_wn-product_1x1km_ger (Nowcast)

Alle externen Aufrufe laufen über diesen Server (kein CORS-Ärger, Caching,
und der Browser spricht nur mit einer einzigen Adresse).
"""
import html
import hashlib
import json
import math
import os
import re
import ssl
import sys
import struct
import threading
import time
import urllib.parse
import urllib.request
import zlib
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import hub
import maps
import usdata
import appapi
import auth

# ──────────────────────────────────────────────────────────────────────────
# Konfiguration (per Umgebungsvariablen)
# ──────────────────────────────────────────────────────────────────────────
PORT = int(os.environ.get("PORT", "8080"))
DATA_DIR = Path(os.environ.get("DATA_DIR", "/data"))
STATIC_DIR = Path(__file__).parent / "static"
DEMO = os.environ.get("DEMO", "0").lower() in ("1", "true", "yes")

DEFAULT_LOCATION = {
    "name": os.environ.get("DEFAULT_NAME", "Berlin"),
    "lat": float(os.environ.get("DEFAULT_LAT", "52.5200")),
    "lon": float(os.environ.get("DEFAULT_LON", "13.4050")),
}
# Optional: festes Wettermodell erzwingen (z. B. "icon_d2", "icon_eu", "icon_seamless").
# Leer = Open-Meteo "best match" – in Deutschland sind das die DWD-ICON-Modelle.
WEATHER_MODELS = os.environ.get("WEATHER_MODELS", "").strip()
RADAR_RADIUS_KM = float(os.environ.get("RADAR_RADIUS_KM", "120"))
RADAR_PAST_MIN = int(os.environ.get("RADAR_PAST_MIN", "90"))
RADAR_FORECAST_MIN = int(os.environ.get("RADAR_FORECAST_MIN", "60"))  # 0 = aus
RADAR_LAG_MIN = int(os.environ.get("RADAR_LAG_MIN", "7"))  # DWD-Verzögerung

# Kartenkacheln (ohne API-Key nutzbar). Alles per Umgebungsvariable überschreibbar.
TILES = {
    "base": os.environ.get("TILE_URL", "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"),
    "labels": os.environ.get("TILE_LABELS_URL", "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"),
    "fallback": os.environ.get("TILE_FALLBACK_URL", "https://tile.openstreetmap.org/{z}/{x}/{y}.png"),
    "attribution": os.environ.get("TILE_ATTRIBUTION", "Karte: © Esri, © OpenStreetMap-Mitwirkende"),
    "maxZoom": int(os.environ.get("TILE_MAX_ZOOM", "16")),
}
# Radar-Layer (bei Bedarf per Umgebungsvariable ändern)
LAYER_PAST = os.environ.get("RADAR_LAYER_PAST", "dwd:Niederschlagsradar")
LAYER_FCST = os.environ.get("RADAR_LAYER_FCST", "dwd:Radar_wn-product_1x1km_ger")
US_RADAR_WMS = "https://nowcoast.noaa.gov/geoserver/weather_radar/ows"   # NOAA MRMS-Mosaik (nowCOAST), liefert die nächstliegende Zeit
US_RADAR_LAYER = "base_reflectivity_mosaic"

UA = "Wettermonitor/1.0 (+self-hosted dashboard)"
APP_VERSION = "2.0.1"
EXTRA_SCRIPT = os.environ.get("EXTRA_SCRIPT", "").strip()   # optional: zusätzliches Skript in jede Seite einbinden
# Sprache und Einheiten: per Umgebungsvariable fest, sonst automatisch nach dem Hauptort
# (USA → Englisch + °F/mph, deutschsprachige Länder → Deutsch + metrisch, sonst Englisch + metrisch)
DEFAULT_LANG = (os.environ.get("WM_LANG") or "").strip().lower()[:2]
_U = (os.environ.get("WM_UNITS") or "").strip().lower()
DEFAULT_UNITS = "imperial" if _U in ("imperial", "us", "f") else "metric" if _U in ("metric", "si", "c") else ""
_DACH = [(5.8, 15.1, 47.2, 55.1), (9.5, 17.2, 46.3, 49.1), (5.9, 10.5, 45.8, 47.9)]


def auto_region():
    """'us', 'dach' oder 'world' – nach dem Hauptort."""
    try:
        c = load_config()
        la, lo = float(c["lat"]), float(c["lon"])
    except Exception:
        return "dach"
    if usdata.in_us(la, lo):
        return "us"
    return "dach" if any(w <= lo <= e and s <= la <= n for w, e, s, n in _DACH) else "world"
LANGS = ("de", "en")
_SSL = ssl.create_default_context()

DWD_WMS = "https://maps.dwd.de/geoserver/dwd/wms"
DWD_BASE = "https://maps.dwd.de/geoserver/dwd"

IMG_W, IMG_H = 1000, 800  # Pixelgröße der Radarbilder (Seitenverhältnis 5:4)

_lock = threading.Lock()
_cache = {}
_img_cache = {}  # key -> (ts, bytes)
_dwd_sem = threading.Semaphore(int(os.environ.get("MAP_DWD_PARALLEL", "8")))  # gleichzeitige DWD-Anfragen


# ──────────────────────────────────────────────────────────────────────────
# Hilfsfunktionen
# ──────────────────────────────────────────────────────────────────────────
_health = {}  # host -> {"ok": ts, "err": ts, "msg": str}
_started = time.time()


def _mark(url, ok, msg=""):
    host = urllib.parse.urlparse(url).netloc
    with _lock:
        h = _health.setdefault(host, {"ok": None, "err": None, "msg": ""})
        h["ok" if ok else "err"] = time.time()
        if not ok:
            h["msg"] = msg[:120]


def http_get(url, timeout=12, headers=None):
    req = urllib.request.Request(
        url, headers={"User-Agent": UA, "Accept": "*/*", **(headers or {})}
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_SSL) as r:
            out = r.read(), r.headers.get("Content-Type", "")
    except Exception as e:
        _mark(url, False, str(e))
        raise
    _mark(url, True)
    return out


def cached(key, ttl, fn):
    """TTL-Cache. Bei Fehlern des Upstreams wird der letzte gute Wert geliefert."""
    now = time.time()
    with _lock:
        e = _cache.get(key)
    if e and now - e[0] < ttl:
        return e[1]
    try:
        val = fn()
    except Exception:
        if e:
            return e[1]
        raise
    with _lock:
        _cache[key] = (now, val)
    return val


def load_config():
    try:
        cfg = json.loads((DATA_DIR / "config.json").read_text("utf-8"))
        return {
            "name": str(cfg["name"]),
            "lat": float(cfg["lat"]),
            "lon": float(cfg["lon"]),
        }
    except Exception:
        return dict(DEFAULT_LOCATION)


def save_config(cfg):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = DATA_DIR / "config.json.tmp"
    tmp.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), "utf-8")
    tmp.replace(DATA_DIR / "config.json")


def utc_iso(dt):
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def req_loc(q):
    """Ort aus der Anfrage (?lat=&lon=&name=) – sonst der gespeicherte Hauptort."""
    try:
        if "lat" in q and "lon" in q:
            lat, lon = float(q["lat"]), float(q["lon"])
            if -90 <= lat <= 90 and -180 <= lon <= 180:
                return {"name": str(q.get("name", ""))[:80], "lat": lat, "lon": lon}
    except (TypeError, ValueError):
        pass
    return load_config()


# ──────────────────────────────────────────────────────────────────────────
# Gemeinsame Einstellungen (für alle Displays + Handy-Fernbedienung)
# ──────────────────────────────────────────────────────────────────────────
SETTING_KEYS = {"view", "wind", "panels", "rotateSec", "hints", "extras", "locations", "rotateLoc", "rotateLocSec",
                "night", "schedule", "haNotify", "haSensors", "room", "plants", "rainAlert", "idle", "season", "gestures",
                "room2", "tiles", "voice", "push", "smart", "pages", "home", "info", "tech", "radar", "stormwin", "warnpop", "mapdebug", "lang", "region", "units"}
_set_lock = threading.Lock()


def _settings_path():
    return DATA_DIR / "settings.json"


def get_settings():
    try:
        d = json.loads(_settings_path().read_text("utf-8"))
        return {"v": int(d.get("v", 1)), "s": d.get("s") or {}, "cmd": d.get("cmd") or {"id": 0}}
    except Exception:
        return {"v": 1, "s": {}, "cmd": {"id": 0}}


def update_settings(patch=None, cmd=None):
    with _set_lock:
        cur = get_settings()
        if patch:
            for k, v in patch.items():
                if k in SETTING_KEYS and len(json.dumps(v)) < 8000:
                    cur["s"][k] = v
        if cmd and isinstance(cmd, dict) and isinstance(cmd.get("type"), str):
            cur["cmd"] = {"id": int(time.time() * 1000), "type": cmd["type"][:20], "arg": cmd.get("arg")}
        cur["v"] += 1
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        tmp = DATA_DIR / "settings.json.tmp"
        tmp.write_text(json.dumps(cur, ensure_ascii=False), "utf-8")
        tmp.replace(_settings_path())
        return cur


# ──────────────────────────────────────────────────────────────────────────
# Wetter (Open-Meteo)
# ──────────────────────────────────────────────────────────────────────────
def fetch_weather(loc):
    q = {
        "latitude": f"{loc['lat']:.4f}",
        "longitude": f"{loc['lon']:.4f}",
        "current": ",".join([
            "temperature_2m", "relative_humidity_2m", "apparent_temperature",
            "is_day", "precipitation", "weather_code", "cloud_cover",
            "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m",
        ]),
        "hourly": ",".join([
            "temperature_2m", "apparent_temperature", "relative_humidity_2m",
            "precipitation_probability", "precipitation", "weather_code",
            "wind_speed_10m", "wind_gusts_10m", "wind_direction_10m",
            "cloud_cover", "is_day",
        ]),
        "daily": ",".join([
            "weather_code", "temperature_2m_max", "temperature_2m_min",
            "precipitation_probability_max", "precipitation_sum",
            "wind_speed_10m_max", "wind_gusts_10m_max", "uv_index_max",
            "sunrise", "sunset", "sunshine_duration",
        ]),
        "minutely_15": "precipitation", "forecast_minutely_15": "24", "past_minutely_15": "4",
        "wind_speed_unit": "kmh",
        "timezone": "auto",
        "forecast_days": "10",
    }
    if WEATHER_MODELS:
        q["models"] = WEATHER_MODELS
    url = "https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(q)
    d = json.loads(http_get(url)[0])
    cur, hourly, daily = d["current"], d["hourly"], d["daily"]

    # Regenwahrscheinlichkeit der aktuellen Stunde
    pop = None
    try:
        i = hourly["time"].index(cur["time"][:13] + ":00")
        pop = hourly["precipitation_probability"][i]
    except Exception:
        pass
    if pop is None:
        pop = (daily.get("precipitation_probability_max") or [0])[0] or 0

    days = []
    for i, date in enumerate(daily["time"]):
        days.append({
            "date": date,
            "code": daily["weather_code"][i],
            "tmax": daily["temperature_2m_max"][i],
            "tmin": daily["temperature_2m_min"][i],
            "pop": (daily["precipitation_probability_max"][i] or 0),
            "precip": daily["precipitation_sum"][i] or 0,
            "wind": daily["wind_speed_10m_max"][i],
            "gust": (daily.get("wind_gusts_10m_max") or [None] * 8)[i],
            "uv": (daily.get("uv_index_max") or [None] * 8)[i],
            "sun": round(((daily.get("sunshine_duration") or [None] * 10)[i] or 0) / 3600, 1),
            "sunrise": daily["sunrise"][i],
            "sunset": daily["sunset"][i],
        })
    mn = d.get("minutely_15") or {}
    minutely = {"time": mn.get("time") or [], "precip": mn.get("precipitation") or []}
    return {
        "minutely": minutely,
        "utc_offset_seconds": d.get("utc_offset_seconds", 0),
        "timezone": d.get("timezone", ""),
        "current": {
            "time": cur["time"],
            "temp": cur["temperature_2m"],
            "feels": cur["apparent_temperature"],
            "humidity": cur["relative_humidity_2m"],
            "wind": cur["wind_speed_10m"],
            "wind_dir": cur["wind_direction_10m"],
            "gusts": cur.get("wind_gusts_10m"),
            "precip": cur["precipitation"],
            "code": cur["weather_code"],
            "is_day": bool(cur["is_day"]),
            "cloud": cur.get("cloud_cover", 0),
            "pop": pop,
        },
        "daily": days,
        "hourly": {
            "time": hourly["time"], "temp": hourly["temperature_2m"],
            "feels": hourly["apparent_temperature"], "hum": hourly["relative_humidity_2m"],
            "pop": hourly["precipitation_probability"], "precip": hourly["precipitation"],
            "code": hourly["weather_code"], "wind": hourly["wind_speed_10m"],
            "gust": hourly["wind_gusts_10m"], "dir": hourly["wind_direction_10m"],
            "cloud": hourly["cloud_cover"], "day": hourly["is_day"],
        },
        "fetched_at": utc_iso(datetime.now(timezone.utc)),
    }


def demo_weather(loc):
    try:
        from zoneinfo import ZoneInfo
        tz = ZoneInfo("Europe/Berlin")
    except Exception:
        tz = timezone(timedelta(hours=2))
    now = datetime.now(tz)
    off = int(now.utcoffset().total_seconds())
    today = now.date()
    codes = [61, 3, 1, 95, 2, 63, 0, 71]
    tmax = [14.2, 12.8, 16.4, 11.1, 13.5, 10.2, 15.8, 2.4]
    tmin = [7.9, 6.5, 5.2, 8.3, 6.1, 7.7, 4.4, -1.8]
    pops = [70, 25, 5, 85, 15, 80, 0, 60]
    days = []
    for i in range(8):
        d = today + timedelta(days=i)
        days.append({
            "date": d.isoformat(), "code": codes[i], "tmax": tmax[i], "tmin": tmin[i],
            "pop": pops[i], "precip": [4.2, 0.3, 0.0, 9.8, 0.1, 6.4, 0.0, 2.2][i],
            "wind": [24, 18, 12, 38, 16, 29, 9, 21][i], "gust": [41, 30, 20, 62, 27, 48, 15, 35][i],
            "uv": [2.1, 1.6, 3.4, 1.2, 2.8, 1.0, 3.6, 0.8][i],
            "sun": [0.8, 2.4, 7.9, 0.3, 4.6, 0.5, 8.4, 1.1][i],
            "sunrise": f"{d.isoformat()}T07:{34 + i:02d}", "sunset": f"{d.isoformat()}T18:{41 - i:02d}",
        })
    import math as _m
    H = {k: [] for k in ("time", "temp", "feels", "hum", "pop", "precip", "code", "wind", "gust", "dir", "cloud", "day")}
    for k in range(8 * 24):
        d, h = divmod(k, 24)
        base = (tmax[d] + tmin[d]) / 2
        t = base + (tmax[d] - tmin[d]) / 2 * _m.sin((h - 9) / 24 * 2 * _m.pi)
        wet = pops[d] / 100.0 * (0.5 + 0.5 * _m.sin(k / 3.0 + d))
        H["time"].append(f"{(today + timedelta(days=d)).isoformat()}T{h:02d}:00")
        H["temp"].append(round(t, 1)); H["feels"].append(round(t - 2 - d % 2, 1))
        H["hum"].append(int(max(35, min(98, 78 - (t - base) * 3 + 8 * _m.sin(k / 5.0)))))
        H["pop"].append(int(max(0, min(100, pops[d] * (0.4 + 0.6 * wet / max(pops[d] / 100.0, .01) * .6)))))
        H["precip"].append(round(max(0, wet - .35) * 2.6, 1) if pops[d] > 20 else 0.0)
        H["code"].append(codes[d] if (pops[d] < 20 or wet > .35) else 3)
        w = days[d]["wind"] * (0.55 + 0.45 * _m.sin((h - 14) / 24 * 2 * _m.pi + 1.4) ** 2)
        H["wind"].append(round(w, 1)); H["gust"].append(round(w * 1.7, 1))
        H["dir"].append(int((230 + 8 * d + 20 * _m.sin(k / 9.0)) % 360))
        H["cloud"].append(int(40 + 55 * (pops[d] / 100.0)))
        H["day"].append(1 if 7 <= h < 19 else 0)
    mt, mp = [], []
    base = now.replace(minute=now.minute - now.minute % 15, second=0, microsecond=0)
    for k in range(-4, 24):
        t = base + timedelta(minutes=15 * k)
        mt.append(t.strftime("%Y-%m-%dT%H:%M"))
        mp.append(round(max(0, 0.5 * _m.sin(k / 3.0 + 1) + 0.1) if k < 9 else 0, 2))
    return {
        "minutely": {"time": mt, "precip": mp},
        "utc_offset_seconds": off, "timezone": "Europe/Berlin",
        "current": {
            "time": now.strftime("%Y-%m-%dT%H:%M"),
            "temp": 11.6, "feels": 9.8, "humidity": 82, "wind": 17.0,
            "wind_dir": 240, "gusts": 31.0, "precip": 0.4, "code": 61,
            "is_day": 7 <= now.hour < 19, "cloud": 90, "pop": 70,
        },
        "daily": days, "hourly": H,
        "fetched_at": utc_iso(datetime.now(timezone.utc)),
    }


# ──────────────────────────────────────────────────────────────────────────
# Ortssuche (Open-Meteo Geocoding)
# ──────────────────────────────────────────────────────────────────────────
def ui_lang(q=None):
    """Sprache der Oberfläche: ?lang=… > gespeicherte Einstellung > WM_LANG (Standard de)."""
    v = ((q or {}).get("lang") or get_settings()["s"].get("lang") or DEFAULT_LANG or ("de" if auto_region() == "dach" else "en"))
    v = str(v).strip().lower()[:2]
    return v if v in LANGS else "de"


def temp_txt(c):
    """Temperatur als Text in den eingestellten Einheiten (für Push-Nachrichten)."""
    return "%.0f °F" % (c * 9 / 5 + 32) if ui_units() == "imperial" else "%.0f °C" % c


def ui_units(q=None):
    """Einheiten der Oberfläche: ?units=… > gespeicherte Einstellung > WM_UNITS (Standard metrisch)."""
    v = str((q or {}).get("units") or get_settings()["s"].get("units") or DEFAULT_UNITS or ("imperial" if auto_region() == "us" else "metric")).strip().lower()
    return "imperial" if v in ("imperial", "us") else "metric"


_i18n_cache = {}


def i18n_dict(lang):
    f = STATIC_DIR / "i18n" / (lang + ".json")
    try:
        m = f.stat().st_mtime
    except OSError:
        return "{}"
    c = _i18n_cache.get(lang)
    if not c or c[0] != m:
        try:
            txt = json.dumps(json.loads(f.read_text("utf-8")), ensure_ascii=False, separators=(",", ":"))
        except Exception:
            txt = "{}"
        c = _i18n_cache[lang] = (m, txt.replace("</", "<\\/"))
    return c[1]


_tr_cache = {}


def _tr_load(lang):
    """Wörterbuch (Deutsch → lang) und Suchmuster für Teiltexte, neu geladen wenn sich die Datei ändert."""
    f = STATIC_DIR / "i18n" / (lang + ".json")
    try:
        m = f.stat().st_mtime
    except OSError:
        return {}, None
    c = _tr_cache.get(lang)
    if not c or c[0] != m:
        try:
            d = {k.strip(): v for k, v in json.loads(f.read_text("utf-8")).items() if isinstance(v, str) and k.strip()}
        except Exception:
            d = {}
        L = "A-Za-zÄÖÜäöüßÀ-ÿ"
        parts = []
        for k in sorted((k for k in d if re.search("[A-Za-zÄÖÜäöüß]", k)), key=len, reverse=True):
            p = re.escape(k)
            if re.match("[" + L + "0-9]", k):
                p = "(?<![" + L + "0-9])" + p
            if re.search("[" + L + "]$", k):
                p += "(?![" + L + "])"
            parts.append(p)
        c = _tr_cache[lang] = (m, d, re.compile("|".join(parts)) if parts else None)
    return c[1], c[2]


def tr_text(text, lang=None):
    """Übersetzt Texte des Servers (z. B. Push-Nachrichten) mit demselben Wörterbuch wie die Oberfläche."""
    lang = lang or ui_lang()
    if lang == "de" or not text:
        return text
    d, rx = _tr_load(lang)
    t = text.strip()
    if t in d:
        return text.replace(t, d[t])
    if not rx:
        return text
    out = rx.sub(lambda mm: d.get(mm.group(0).strip(), mm.group(0)), text)
    return re.sub(r" ([).,:;])", r"\1", re.sub(r" {2,}", " ", out))


def _demo_tr(o, lang=None):
    """Nur für den Demo-Modus: ganze Texte der Testdaten übersetzen (keine Teilwörter)."""
    lang = lang or ui_lang()
    if isinstance(o, dict):
        return {k: _demo_tr(v, lang) for k, v in o.items()}
    if isinstance(o, list):
        return [_demo_tr(v, lang) for v in o]
    if isinstance(o, str) and o.strip():
        d = _tr_load(lang)[0]
        if o.strip() in d:
            return o.replace(o.strip(), d[o.strip()])
    return o


def _geo_query(query, country=None):
    q = {"name": query, "count": "10", "language": ui_lang(), "format": "json"}
    if country:
        q["countryCode"] = country
    url = "https://geocoding-api.open-meteo.com/v1/search?" + urllib.parse.urlencode(q)
    return json.loads(http_get(url, timeout=8)[0]).get("results") or []


# Postleitzahlen: Open-Meteo kennt viele (v. a. deutsche) PLZ nicht → zusätzlich OpenStreetMap/Nominatim.
# Nominatim-Nutzungsregeln: eindeutiger User-Agent, höchstens 1 Anfrage/Sekunde, Ergebnisse zwischenspeichern.
_NOM_UA = "Wettermonitor/%s (+https://github.com/samet04/wettermonitor)"
_nom_lock = threading.Lock()
_nom_last = [0.0]
_PLZ_RE = re.compile(r"(?:[A-Za-z]{1,2}[- ]?)?(\d{2,3}[- ]?\d{2,3}|\d{3,6})")
_EU_FIRST = ["DE", "AT", "CH", "NL", "BE", "LU", "FR", "IT", "PL", "CZ", "DK"]


def _plz_query(query):
    """Liefert die reine Postleitzahl, wenn die Eingabe eine ist (z. B. 45326, D-45326, 45-326)."""
    m = _PLZ_RE.fullmatch(query.strip())
    return m.group(1).replace(" ", "") if m else None


def _nominatim_postcode(plz):
    def fetch():
        with _nom_lock:
            wait = 1.05 - (time.time() - _nom_last[0])
            if wait > 0:
                time.sleep(wait)
            _nom_last[0] = time.time()
        q = {"postalcode": plz, "format": "jsonv2", "addressdetails": "1", "limit": "15",
             "accept-language": ui_lang()}
        url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(q)
        return json.loads(http_get(url, timeout=8, headers={"User-Agent": _NOM_UA % APP_VERSION})[0]) or []
    rows = cached(("nominatim", plz, ui_lang()), 30 * 86400, fetch)
    out = []
    for r in rows:
        a = r.get("address") or {}
        name = (a.get("city") or a.get("town") or a.get("village") or a.get("municipality")
                or a.get("suburb") or a.get("county") or a.get("state"))
        if not name:
            continue
        try:
            lat, lon = float(r["lat"]), float(r["lon"])
        except (KeyError, TypeError, ValueError):
            continue
        out.append({"name": name, "admin1": a.get("state") or a.get("region") or a.get("county"),
                    "country": a.get("country"), "country_code": (a.get("country_code") or "").upper(),
                    "postcodes": [a.get("postcode") or plz], "latitude": lat, "longitude": lon})
    return out


def geocode(query):
    """Ortssuche. Postleitzahlen: Treffer aus allen Ländern, passend zur Kartenregion sortiert
    (Europa: Deutschland zuerst, Amerika: USA zuerst). Ortsnamen: zuerst im bevorzugten Land, dann weltweit."""
    query = query.strip()
    try:
        us = maps.region() == "us"      # Kartenregion Amerika: US-Orte/ZIP-Codes zuerst
    except Exception:
        us = False
    pref = "US" if us else "DE"
    order = ["US", "CA"] + _EU_FIRST if us else _EU_FIRST + ["US", "CA"]

    def rank(r):
        cc = r.get("country_code") or ""
        return order.index(cc) if cc in order else len(order)

    found, err = [], None
    plz = _plz_query(query)
    if plz:
        # Alle Länder: Nominatim (vollständig) + Open-Meteo (Ergänzung), doppelte Orte zusammenfassen
        digits = re.sub(r"\D", "", plz)
        # Open-Meteo zuerst (bessere Ortsnamen, z. B. in den USA), Nominatim ergänzt fehlende Länder
        for src in (lambda: _geo_query(plz), lambda: _nominatim_postcode(plz)):
            try:
                for r in src():
                    if not any(re.sub(r"\D", "", c or "") == digits for c in (r.get("postcodes") or [])):
                        continue        # nur exakt passende Postleitzahlen (nicht 10100 bei 1010)
                    if all(abs(r["latitude"] - f["latitude"]) + abs(r["longitude"] - f["longitude"]) > 0.05
                           or r.get("country_code") != f.get("country_code") for f in found):
                        found.append(r)
            except Exception as e:
                err = e
        found.sort(key=rank)
    else:
        try:
            found = _geo_query(query, pref)
        except Exception as e:
            err = e
        if len(found) < 3:
            try:
                seen = {(r["latitude"], r["longitude"]) for r in found}
                found += [r for r in _geo_query(query) if (r["latitude"], r["longitude"]) not in seen]
            except Exception as e:
                err = e
    if not found and err:
        raise err
    out = []
    for r in found[:8]:
        parts = [r.get("admin1")]
        if r.get("country_code") != pref:
            parts.append(r.get("country"))
        codes = r.get("postcodes") or [None]
        code = next((c for c in codes if plz and c and re.sub(r"\D", "", c) == re.sub(r"\D", "", plz)), codes[0])
        region = ", ".join(p for p in parts if p)
        if code and plz:
            region = f"{code} · {region}" if region else code
        out.append({"name": r["name"], "region": region, "lat": r["latitude"], "lon": r["longitude"]})
    return out


def demo_geocode(query):
    base = [
        ("Leipzig", "Sachsen, Deutschland", 51.3397, 12.3731),
        ("Berlin", "Berlin, Deutschland", 52.5244, 13.4105),
        ("Hamburg", "Hamburg, Deutschland", 53.5507, 9.993),
        ("München", "Bayern, Deutschland", 48.1374, 11.5755),
        ("Köln", "Nordrhein-Westfalen, Deutschland", 50.9422, 6.9578),
        ("Frankfurt am Main", "Hessen, Deutschland", 50.1155, 8.6842),
    ]
    q = query.lower()
    return [
        {"name": n, "region": r, "lat": la, "lon": lo}
        for n, r, la, lo in base if q in n.lower()
    ]


# ──────────────────────────────────────────────────────────────────────────
# Luftqualität, Pollen (Open-Meteo / CAMS) und Pegel (PEGELONLINE)
# ──────────────────────────────────────────────────────────────────────────
POLLEN = [("alder_pollen", "Erle"), ("birch_pollen", "Birke"), ("grass_pollen", "Gräser"),
          ("mugwort_pollen", "Beifuß"), ("ragweed_pollen", "Ambrosia"), ("olive_pollen", "Olive")]
AQI_LABELS = [(20, "Sehr gut"), (40, "Gut"), (60, "Mäßig"), (80, "Schlecht"), (100, "Sehr schlecht"), (1e9, "Extrem schlecht")]


def _pollen_level(v):
    """Grobe Einstufung (Pollenkörner pro m³): 0 keine · 1 gering · 2 mäßig · 3 hoch · 4 sehr hoch."""
    if v is None or v < 1:
        return 0
    return 1 if v < 10 else 2 if v < 50 else 3 if v < 200 else 4


US_AQI_LABELS = [(50, "Gut"), (100, "Mäßig"), (150, "Ungesund für Empfindliche"), (200, "Ungesund"), (300, "Sehr ungesund"), (1e9, "Gefährlich")]


def fetch_air(loc):
    us = usdata.in_us(float(loc["lat"]), float(loc["lon"]))
    cur = ["european_aqi", "us_aqi", "pm10", "pm2_5", "ozone", "nitrogen_dioxide"] + [k for k, _ in POLLEN]
    q = {"latitude": f"{loc['lat']:.4f}", "longitude": f"{loc['lon']:.4f}", "current": ",".join(cur), "timezone": "auto"}
    d = json.loads(http_get("https://air-quality-api.open-meteo.com/v1/air-quality?" + urllib.parse.urlencode(q))[0])
    c = d.get("current") or {}
    aqi = c.get("us_aqi") if us else c.get("european_aqi")      # USA: EPA-Skala (wie AirNow), sonst Europäischer Index
    air = None
    if aqi is not None:
        air = {"aqi": aqi, "label": next(l for lim, l in (US_AQI_LABELS if us else AQI_LABELS) if aqi <= lim), "scale": "us" if us else "eu",
               "pm10": c.get("pm10"), "pm25": c.get("pm2_5"), "ozone": c.get("ozone"), "no2": c.get("nitrogen_dioxide")}
    types = [{"id": k, "name": n, "value": c.get(k), "level": _pollen_level(c.get(k))} for k, n in POLLEN if c.get(k) is not None]
    return {"air": air, "pollen": types}


def _hav(la1, lo1, la2, lo2):
    p = math.pi / 180
    a = math.sin((la2 - la1) * p / 2) ** 2 + math.cos(la1 * p) * math.cos(la2 * p) * math.sin((lo2 - lo1) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(a))


def fetch_flood(loc):
    q = {"latitude": f"{loc['lat']:.4f}", "longitude": f"{loc['lon']:.4f}", "radius": "30",
         "includeTimeseries": "true", "includeCurrentMeasurement": "true"}
    url = "https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations.json?" + urllib.parse.urlencode(q)
    best = None
    for st in json.loads(http_get(url, timeout=12)[0]):
        w = next((t for t in st.get("timeseries") or [] if t.get("shortname") == "W" and t.get("currentMeasurement")), None)
        if not w or st.get("latitude") is None:
            continue
        dist = _hav(loc["lat"], loc["lon"], st["latitude"], st["longitude"])
        if best is None or dist < best[0]:
            best = (dist, st, w)
    if not best:
        return None
    dist, st, w = best
    m = w["currentMeasurement"]
    return {"station": (st.get("longname") or st.get("shortname") or "").title(), "water": ((st.get("water") or {}).get("longname") or "").title(),
            "km": round(dist, 1), "value": m.get("value"), "unit": w.get("unit") or "cm", "trend": m.get("trend"),
            "state": m.get("stateMnwMhw") or "unknown", "time": m.get("timestamp")}


def fetch_extras(loc):
    out = {"air": None, "pollen": [], "flood": None, "errors": []}
    try:
        out.update(fetch_air(loc))
    except Exception as e:
        out["errors"].append("air: " + str(e)[:80])
    try:
        out["flood"] = fetch_flood(loc)
    except Exception as e:
        out["errors"].append("flood: " + str(e)[:80])
    out["fetched_at"] = utc_iso(datetime.now(timezone.utc))
    return out


def demo_extras(loc):
    if usdata.in_us(float(loc["lat"]), float(loc["lon"])):
        return {"air": {"aqi": 62, "label": "Mäßig", "scale": "us", "pm10": 22.0, "pm25": 18.4, "ozone": 70.0, "no2": 20.1},
                "pollen": [], "flood": None, "errors": [], "fetched_at": utc_iso(datetime.now(timezone.utc))}
    return {"air": {"aqi": 34, "label": "Gut", "pm10": 14.2, "pm25": 7.8, "ozone": 61.0, "no2": 12.4},
            "pollen": [{"id": "birch_pollen", "name": "Birke", "value": 42, "level": 2}, {"id": "grass_pollen", "name": "Gräser", "value": 120, "level": 3},
                       {"id": "alder_pollen", "name": "Erle", "value": 3, "level": 1}, {"id": "mugwort_pollen", "name": "Beifuß", "value": 0, "level": 0}],
            "flood": {"station": "Berlin-Mühlendamm", "water": "Spree", "km": 8.3, "value": 214.0, "unit": "cm", "trend": 1, "state": "normal", "time": utc_iso(datetime.now(timezone.utc))},
            "errors": [], "fetched_at": utc_iso(datetime.now(timezone.utc))}


# ──────────────────────────────────────────────────────────────────────────
# Verlauf: gemessener Regen der letzten Tage und Temperatur der letzten 24 Stunden
# ──────────────────────────────────────────────────────────────────────────
def fetch_history(loc):
    q = {"latitude": f"{loc['lat']:.4f}", "longitude": f"{loc['lon']:.4f}", "past_days": "7", "forecast_days": "1",
         "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min,sunshine_duration",
         "hourly": "temperature_2m,precipitation", "timezone": "auto"}
    d = json.loads(http_get("https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(q))[0])
    dd, hh = d["daily"], d["hourly"]
    days = [{"date": dd["time"][i], "precip": dd["precipitation_sum"][i] or 0, "tmax": dd["temperature_2m_max"][i],
             "tmin": dd["temperature_2m_min"][i], "sun": round((dd["sunshine_duration"][i] or 0) / 3600, 1)} for i in range(len(dd["time"]))]
    return {"days": days, "hourly": {"time": hh["time"][-72:], "temp": hh["temperature_2m"][-72:], "precip": hh["precipitation"][-72:]}}


def demo_history(loc):
    today = datetime.now().date()
    pr = [0.0, 3.2, 8.6, 0.4, 0.0, 1.2, 5.1, 0.0]
    days = [{"date": (today - timedelta(days=7 - i)).isoformat(), "precip": pr[i], "tmax": 12 + (i % 3), "tmin": 6 + (i % 2), "sun": [4.1, 1.2, 0.4, 3.3, 6.5, 2.2, 0.9, 1.5][i]} for i in range(8)]
    now = datetime.now().replace(minute=0, second=0, microsecond=0)
    times = [(now - timedelta(hours=71 - k)).strftime("%Y-%m-%dT%H:%M") for k in range(72)]
    return {"days": days, "hourly": {"time": times, "temp": [round(10 + 4 * math.sin((k - 9) / 24 * 2 * math.pi), 1) for k in range(72)], "precip": [0.0] * 72}}


# ──────────────────────────────────────────────────────────────────────────
# Raumluft (CO₂-Monitor in Home Assistant)
# ──────────────────────────────────────────────────────────────────────────
ROOM_DEF = {"on": True, "popup": True, "warn": 1000, "alarm": 1500, "name": "Zimmer",
            "co2": os.environ.get("ROOM_CO2", ""),
            "hum": os.environ.get("ROOM_HUM", ""),
            "temp": os.environ.get("ROOM_TEMP", ""),
            "win": os.environ.get("ROOM_WINDOW", ""), "winInv": False,
            "winWarn": True, "winMin": 20, "winTemp": 5, "winNote": True}
ROOM2_DEF = {"on": False, "name": "Schlafzimmer", "co2": os.environ.get("ROOM2_CO2", ""), "hum": os.environ.get("ROOM2_HUM", ""),
             "temp": os.environ.get("ROOM2_TEMP", ""), "win": os.environ.get("ROOM2_WINDOW", ""), "winInv": False}


def _cfg_merge(defaults, key):
    r = dict(defaults)
    v = get_settings()["s"].get(key)
    if isinstance(v, dict):
        for k in r:
            if k in v and type(v[k]) is type(r[k]):
                r[k] = v[k]
    if isinstance(r.get("name"), str):
        r["name"] = r["name"].strip()[:30] or defaults["name"]
    return r


def room_cfg():
    r = _cfg_merge(ROOM_DEF, "room")
    r["warn"] = max(400, min(5000, int(r["warn"])))
    r["alarm"] = max(r["warn"] + 50, min(8000, int(r["alarm"])))
    r["winMin"] = max(5, min(180, int(r["winMin"])))
    r["winTemp"] = max(-20, min(25, int(r["winTemp"])))
    return r


def room2_cfg():
    return _cfg_merge(ROOM2_DEF, "room2")


def _ha_state(eid):
    st = _ha_get("/api/states/" + eid)
    a = st.get("attributes") or {}
    return {"id": eid, "value": float(st["state"]) if _isnum(st.get("state")) else None, "unit": a.get("unit_of_measurement") or "",
            "name": a.get("friendly_name") or eid}


def _ha_window(eid, inv):
    """Fenster-/Kontaktsensor: 'on' = offen (mit winInv umgekehrt). Liefert auch, seit wann der Zustand gilt."""
    st = _ha_get("/api/states/" + eid)
    raw = str(st.get("state", "")).lower()
    if raw in ("unavailable", "unknown", ""):
        return {"id": eid, "open": None, "state": raw, "since": None}
    is_on = raw in ("on", "open", "opening", "true", "detected")
    return {"id": eid, "open": (not is_on) if inv else is_on, "state": raw, "since": st.get("last_changed")}


def fetch_room(cfg):
    out = {"co2": None, "hum": None, "temp": None, "history": [], "win": None}
    ids = {}
    if cfg["co2"]:
        ids["co2"] = cfg["co2"]
        # Temperatur-Sensor desselben Geräts automatisch finden (gleiches Präfix, Temperatur-Klasse)
        if cfg["temp"]:
            ids["temp"] = cfg["temp"]
        else:
            pre = cfg["co2"].rsplit("_", 1)[0] + "_"
            for e in cached(("ha-ent",), 120, ha_entities):
                if e["id"].startswith(pre) and e["class"] == "temperature":
                    ids["temp"] = e["id"]
                    break
    elif cfg["temp"]:
        ids["temp"] = cfg["temp"]
    if cfg["hum"]:
        ids["hum"] = cfg["hum"]
    for k, eid in ids.items():
        try:
            out[k] = _ha_state(eid)
        except Exception:
            out[k] = None
    if cfg.get("win"):
        try:
            out["win"] = _ha_window(cfg["win"], bool(cfg.get("winInv")))
        except Exception:
            out["win"] = None
    if ids.get("co2"):
        try:
            start = (datetime.now(timezone.utc) - timedelta(hours=24)).strftime("%Y-%m-%dT%H:%M:%SZ")
            raw = _ha_get("/api/history/period/" + start + "?minimal_response&no_attributes&filter_entity_id=" + ids["co2"])
            pts = []
            for p in (raw[0] if raw else []):
                try:
                    pts.append([p.get("last_changed") or p.get("last_updated"), float(p["state"])])
                except (KeyError, TypeError, ValueError):
                    pass
            out["history"] = _thin(pts, 160)
        except Exception:
            pass
    return out


def demo_room(cfg, phase=0.0, win_demo=True):
    now = datetime.now(timezone.utc)
    t = now.timestamp() / 60.0 + phase
    # Langsame Welle zwischen ~650 und ~1650 ppm, damit gelbe und rote Meldung sichtbar werden (Demo)
    val = lambda tt: 1150 + 520 * math.sin(tt / 70.0)
    hist = [[utc_iso(now - timedelta(minutes=15 * (96 - i))), round(val(t - 15 * (96 - i)))] for i in range(97)]
    win = None
    if win_demo:
        cyc = int(now.timestamp() // 60) % 14   # 4 Minuten offen, 10 Minuten zu
        win = {"id": cfg.get("win") or "binary_sensor.demo_fenster", "open": cyc < 4, "state": "on" if cyc < 4 else "off",
               "since": utc_iso(now - timedelta(minutes=(cyc if cyc < 4 else cyc - 4)))}
    return {"co2": {"id": cfg["co2"], "value": round(val(t)), "unit": "ppm", "name": "CO2-Monitor Kohlendioxid"},
            "hum": {"id": cfg["hum"], "value": 42.9 + phase / 10, "unit": "%", "name": "CO2-Monitor Luftfeuchtigkeit"},
            "temp": {"id": "sensor.demo_raumtemp", "value": 22.4, "unit": "°C", "name": "CO2-Monitor Temperatur"},
            "history": hist, "win": win}


def _room_block(cfg, demo_phase=None):
    if DEMO:
        return demo_room(cfg, demo_phase or 0.0)
    return cached(("room", cfg["co2"], cfg["hum"], cfg["temp"], cfg.get("win"), cfg.get("winInv")), 15, lambda: fetch_room(cfg))


def room_data():
    cfg = room_cfg()
    voice = bool((get_settings()["s"].get("voice") or {}).get("on"))
    base = {"on": cfg["on"], "popup": cfg["popup"], "warn": cfg["warn"], "alarm": cfg["alarm"], "name": cfg["name"], "configured": True, "voice": voice,
            "winWarn": cfg["winWarn"], "winMin": cfg["winMin"], "winTemp": cfg["winTemp"]}
    if not cfg["on"]:
        return {**base, "co2": None}
    if not DEMO and (not HA_URL or not HA_TOKEN):
        return {**base, "configured": False, "co2": None, "error": "HA_URL / HA_TOKEN nicht gesetzt"}
    try:
        data = _room_block(cfg)
    except Exception as e:
        return {**base, "co2": None, "error": "Home Assistant nicht erreichbar: " + str(e)[:100]}
    out = {**base, **data, "room2": None}
    c2 = room2_cfg()
    if c2["on"] and (c2["co2"] or c2["hum"] or c2["temp"] or c2["win"]):
        try:
            out["room2"] = {"name": c2["name"], **_room_block(c2, 37.0)}
        except Exception as e:
            out["room2"] = {"name": c2["name"], "co2": None, "error": str(e)[:80]}
    try:
        loc = load_config()
        w = demo_weather(loc) if DEMO else cached(("weather", round(loc["lat"], 3), round(loc["lon"], 3)), 600, lambda: fetch_weather(loc))
        out["out"] = {"temp": w["current"]["temp"], "hum": w["current"]["humidity"], "rain": (w["current"]["precip"] or 0) > 0.1}
    except Exception:
        out["out"] = None
    return out


# ──────────────────────────────────────────────────────────────────────────
# Zuhause-Kacheln (frei gewählte Home-Assistant-Sensoren, z. B. Strom / Solar)
# ──────────────────────────────────────────────────────────────────────────
HA_TILES = [(p.split("|")[0].strip(), (p.split("|") + [""])[1].strip()) for p in os.environ.get("HA_TILES", "").split(",") if p.strip()]


def tiles_cfg():
    sel = get_settings()["s"].get("tiles")
    if isinstance(sel, list) and sel:
        out = [(str(x.get("id", "")), str(x.get("label", ""))[:30]) for x in sel if isinstance(x, dict) and str(x.get("id", "")).startswith("sensor.")]
        if out:
            return out[:4]
    return HA_TILES[:4]


def fetch_tiles(cfg):
    out = []
    for eid, label in cfg:
        try:
            st = _ha_get("/api/states/" + eid)
            a = st.get("attributes") or {}
            out.append({"id": eid, "label": label or a.get("friendly_name") or eid, "value": float(st["state"]) if _isnum(st.get("state")) else None,
                        "unit": a.get("unit_of_measurement") or "", "class": a.get("device_class") or ""})
        except Exception:
            out.append({"id": eid, "label": label or eid, "value": None, "unit": "", "class": ""})
    return out


def tiles_data():
    cfg = tiles_cfg()
    if DEMO:
        t = time.time() / 60.0
        solar = max(0.0, 2.6 * math.sin(t / 90.0) + 0.9)
        use = 380 + 260 * math.sin(t / 23.0)
        return {"configured": True, "tiles": [
            {"id": "sensor.demo_solar", "label": "Solar", "value": round(solar, 2), "unit": "kW", "class": "power"},
            {"id": "sensor.demo_strom", "label": "Verbrauch", "value": round(use), "unit": "W", "class": "power"},
            {"id": "sensor.demo_heute", "label": "Heute verbraucht", "value": 6.4, "unit": "kWh", "class": "energy"}]}
    if not cfg:
        return {"configured": False, "tiles": []}
    if not HA_URL or not HA_TOKEN:
        return {"configured": False, "tiles": [], "error": "HA_URL / HA_TOKEN nicht gesetzt"}
    return {"configured": True, "tiles": cached(("tiles", tuple(cfg)), 15, lambda: fetch_tiles(cfg))}


# ──────────────────────────────────────────────────────────────────────────
# Chronik: Rekorde und Vergleich mit dem langjährigen Mittel (Open-Meteo Archiv)
# ──────────────────────────────────────────────────────────────────────────
CHRONIK_FROM = 2010


def fetch_chronicle(loc):
    end = (datetime.now(timezone.utc) - timedelta(days=6)).date()
    q = {"latitude": f"{loc['lat']:.4f}", "longitude": f"{loc['lon']:.4f}", "start_date": f"{CHRONIK_FROM}-01-01", "end_date": end.isoformat(),
         "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum", "timezone": "auto"}
    d = json.loads(http_get("https://archive-api.open-meteo.com/v1/archive?" + urllib.parse.urlencode(q), timeout=25)[0])["daily"]
    return chronicle_from_days(d["time"], d["temperature_2m_max"], d["temperature_2m_min"], d["precipitation_sum"], end)


def chronicle_from_days(times, tmax, tmin, rain, end):
    rows = []
    for i, t in enumerate(times):
        if tmax[i] is None or tmin[i] is None:
            continue
        rows.append((datetime.strptime(t, "%Y-%m-%d").date(), tmax[i], tmin[i], rain[i] or 0.0))
    if not rows:
        return None
    today = datetime.now().date()
    mm, dd = today.month, today.day

    def near(r, span):
        try:
            same = r[0].replace(year=today.year)
        except ValueError:
            return False
        return abs((same - today).days) <= span

    exact = [r for r in rows if (r[0].month, r[0].day) == (mm, dd)]
    win = [r for r in rows if near(r, 3)]
    out = {"since": CHRONIK_FROM, "end": end.isoformat(), "years": len({r[0].year for r in rows})}
    if exact:
        hot, cold, wet = max(exact, key=lambda r: r[1]), min(exact, key=lambda r: r[2]), max(exact, key=lambda r: r[3])
        out["today"] = {"avgmax": round(sum(r[1] for r in win) / len(win), 1), "avgmin": round(sum(r[2] for r in win) / len(win), 1),
                        "recmax": {"v": hot[1], "y": hot[0].year}, "recmin": {"v": cold[2], "y": cold[0].year}, "recrain": {"v": round(wet[3], 1), "y": wet[0].year}}
    # letzte 30 Tage gegen dasselbe Zeitfenster der Vorjahre
    last = [r for r in rows if 0 <= (end - r[0]).days < 30]
    if len(last) >= 20:
        def win30(y):
            try:
                e = end.replace(year=y)
            except ValueError:
                e = end.replace(year=y, day=28)
            return [r for r in rows if 0 <= (e - r[0]).days < 30]
        prev = [win30(y) for y in range(CHRONIK_FROM, end.year) if len(win30(y)) >= 25]
        if prev:
            avg = lambda lst: sum((r[1] + r[2]) / 2 for r in lst) / len(lst)
            out["last30"] = {"avg": round(avg(last), 1), "clim": round(sum(avg(p) for p in prev) / len(prev), 1),
                             "rain": round(sum(r[3] for r in last), 0), "climRain": round(sum(sum(r[3] for r in p) for p in prev) / len(prev), 0)}
    ytd = [r for r in rows if r[0].year == end.year]
    if ytd:
        h, c, w = max(ytd, key=lambda r: r[1]), min(ytd, key=lambda r: r[2]), max(ytd, key=lambda r: r[3])
        out["year"] = {"hot": {"v": h[1], "d": h[0].isoformat()}, "cold": {"v": c[2], "d": c[0].isoformat()}, "wet": {"v": round(w[3], 1), "d": w[0].isoformat()}}
    return out


def demo_chronicle(loc):
    today = datetime.now().date()
    end = today - timedelta(days=6)
    return {"since": CHRONIK_FROM, "end": end.isoformat(), "years": 15,
            "today": {"avgmax": 14.1, "avgmin": 7.6, "recmax": {"v": 22.8, "y": 2018}, "recmin": {"v": -0.4, "y": 2012}, "recrain": {"v": 14.2, "y": 2017}},
            "last30": {"avg": 12.4, "clim": 11.1, "rain": 38, "climRain": 61},
            "year": {"hot": {"v": 36.4, "d": f"{end.year}-07-20"}, "cold": {"v": -9.8, "d": f"{end.year}-01-09"}, "wet": {"v": 31.2, "d": f"{end.year}-06-03"}}}


# ──────────────────────────────────────────────────────────────────────────
# Status der Datenquellen (Seite /status)
# ──────────────────────────────────────────────────────────────────────────
SOURCES = {
    "api.open-meteo.com": "Wetter & Vorhersage (Open-Meteo)",
    "air-quality-api.open-meteo.com": "Luftqualität & Pollen (Open-Meteo)",
    "geocoding-api.open-meteo.com": "Ortssuche (Open-Meteo)",
    "nominatim.openstreetmap.org": "Postleitzahlen-Suche (OpenStreetMap Nominatim)",
    "api.brightsky.dev": "Wetterwarnungen (Bright Sky / DWD)",
    "maps.dwd.de": "Regenradar (DWD)",
    "www.pegelonline.wsv.de": "Pegelstände (PEGELONLINE)",
    "archive-api.open-meteo.com": "Chronik / Rekorde (Open-Meteo Archiv)",
    "api.weather.gov": "US-Warnungen (National Weather Service)",
    "nowcoast.noaa.gov": "US-Radar & Satellit (NOAA nowCOAST)",
    "mesonet.agron.iastate.edu": "US-Radar NEXRAD (Iowa Mesonet)",
    "gibs.earthdata.nasa.gov": "US-Satellit GeoColor (NASA GIBS)",
}


def status_data():
    now = time.time()
    with _lock:
        hs = {k: dict(v) for k, v in _health.items()}
    src = []
    for host, label in SOURCES.items():
        h = hs.pop(host, None)
        src.append({"host": host, "label": label, "ok": h and h["ok"] and (not h["err"] or h["ok"] >= h["err"]),
                    "last_ok": h and h["ok"] and int(now - h["ok"]), "last_err": h and h["err"] and int(now - h["err"]),
                    "msg": (h or {}).get("msg", ""), "seen": bool(h)})
    ha = {"configured": bool(HA_URL and HA_TOKEN), "ok": None, "msg": ""}
    if DEMO:
        ha.update(ok=True, msg="Demo-Modus")
    elif ha["configured"]:
        try:
            _ha_get("/api/")
            ha["ok"] = True
        except Exception as e:
            ha.update(ok=False, msg=str(e)[:100])
    return {"uptime": int(now - _started), "demo": DEMO, "sources": src, "ha": ha, "location": load_config()["name"],
            "settings_v": get_settings()["v"], "time": utc_iso(datetime.now(timezone.utc))}


# ──────────────────────────────────────────────────────────────────────────
# Home Assistant (eigene Sensoren, Seite /aussen)
# ──────────────────────────────────────────────────────────────────────────
HA_URL = os.environ.get("HA_URL", "").rstrip("/")
HA_TOKEN = os.environ.get("HA_TOKEN", "").strip()
HA_SENSORS = [
    (p.split("|")[0].strip(), (p.split("|") + [""])[1].strip())
    for p in os.environ.get(
        "HA_SENSORS", "",
    ).split(",") if p.strip()
]
HA_TITLE = os.environ.get("HA_TITLE", "Außen")


def _ha_get(path):
    body, _ = http_get(HA_URL + path, timeout=8, headers={"Authorization": "Bearer " + HA_TOKEN, "Content-Type": "application/json"})
    return json.loads(body)


def ha_sensors():
    """Sensoren aus den Einstellungen (Auswahl im Menü), sonst aus HA_SENSORS."""
    sel = get_settings()["s"].get("haSensors")
    if isinstance(sel, list) and sel:
        out = [(str(x.get("id", "")), str(x.get("label", ""))) for x in sel if isinstance(x, dict) and str(x.get("id", "")).startswith("sensor.")]
        if out:
            return out[:8]
    return HA_SENSORS


def ha_entities():
    out = []
    for st in _ha_get("/api/states"):
        eid = st.get("entity_id", "")
        if eid.startswith("binary_sensor."):
            a = st.get("attributes") or {}
            out.append({"id": eid, "name": a.get("friendly_name") or eid, "unit": "", "class": a.get("device_class") or "", "value": None, "bin": True,
                        "state": str(st.get("state", ""))})
            continue
        if not eid.startswith("sensor.") or not _isnum(st.get("state")):
            continue
        a = st.get("attributes") or {}
        out.append({"id": eid, "name": a.get("friendly_name") or eid, "unit": a.get("unit_of_measurement") or "",
                    "class": a.get("device_class") or "", "value": float(st["state"])})
    out.sort(key=lambda e: e["name"].lower())
    return out[:900]


def _ha_post(path, data):
    req = urllib.request.Request(HA_URL + path, data=json.dumps(data).encode("utf-8"), method="POST",
                                 headers={"Authorization": "Bearer " + HA_TOKEN, "Content-Type": "application/json", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=8, context=_SSL) as r:
        return r.read()


def notify_loop():
    """Meldet Warnungen und Frost/Sturm/Hitze als Ereignisse an Home Assistant (nur wenn in den Einstellungen aktiviert)."""
    sent = {}
    time.sleep(45)
    while True:
        try:
            if get_settings()["s"].get("haNotify") and HA_URL and HA_TOKEN:
                loc = load_config()
                events = {}
                for a in cached(("alerts", round(loc["lat"], 3), round(loc["lon"], 3)), 300, lambda: fetch_alerts(loc))["alerts"]:
                    events["warn:%s:%s" % (a["id"], a["level"])] = ("wettermonitor_warnung", {
                        "level": a["level"], "event": a["event"], "headline": a["headline"], "onset": a["onset"], "expires": a["expires"], "location": loc["name"]})
                w = cached(("weather", round(loc["lat"], 3), round(loc["lon"], 3)), 600, lambda: fetch_weather(loc))
                H = w["hourly"]
                try:
                    i0 = H["time"].index(w["current"]["time"][:13] + ":00")
                except ValueError:
                    i0 = 0
                nxt = slice(i0, i0 + 12)
                tmin = min([t for t in H["temp"][nxt] if t is not None] or [99])
                tmax = max([t for t in H["temp"][nxt] if t is not None] or [-99])
                gust = max([g for g in H["gust"][nxt] if g is not None] or [0])
                for key, ok, val in (("frost", tmin <= 0, tmin), ("sturm", gust >= 75, gust), ("hitze", tmax >= 30, tmax)):
                    if ok:
                        events["cond:" + key] = ("wettermonitor_" + key, {"value": val, "location": loc["name"], "hours": 12})
                try:
                    cu = w["current"]
                    rain_in = None
                    mn = w.get("minutely") or {}
                    for tt, pp in zip(mn.get("time") or [], mn.get("precip") or []):
                        if (pp or 0) >= 0.1 and tt >= cu["time"][:16]:
                            rain_in = max(0, int((datetime.fromisoformat(tt) - datetime.fromisoformat(cu["time"][:16])).total_seconds() // 60))
                            break
                    lvl = max([a["level"] for a in cached(("alerts", round(loc["lat"], 3), round(loc["lon"], 3)), 300, lambda: fetch_alerts(loc))["alerts"]] or [0])
                    for ent, st, attr in (("temperatur", cu["temp"], {"unit_of_measurement": "°C", "device_class": "temperature"}),
                                          ("boeen", cu.get("gusts"), {"unit_of_measurement": "km/h"}),
                                          ("regen_in_min", rain_in if rain_in is not None else -1, {"unit_of_measurement": "min"}),
                                          ("warnstufe", lvl, {})):
                        _ha_post("/api/states/sensor.wettermonitor_" + ent, {"state": st, "attributes": {"friendly_name": "Wettermonitor " + ent.replace("_", " "), **attr}})
                except Exception:
                    pass
                for k, (name, payload) in events.items():
                    if k not in sent:
                        _ha_post("/api/events/" + name, payload)
                        sent[k] = time.time()
                for k in list(sent):
                    if k not in events:
                        del sent[k]
        except Exception:
            pass
        time.sleep(300)


# ──────────────────────────────────────────────────────────────────────────
# Push aufs Handy (Home-Assistant-App und/oder Telegram) – optional, siehe README
# ──────────────────────────────────────────────────────────────────────────
HA_NOTIFY = os.environ.get("HA_NOTIFY", "").strip()                 # z. B. notify.mobile_app_pixel_8
TELEGRAM_TOKEN = os.environ.get("TELEGRAM_TOKEN", "").strip()
TELEGRAM_CHAT = os.environ.get("TELEGRAM_CHAT", "").strip()
PUSH_DEF = {"on": False, "warn": True, "rain": True, "frost": True, "window": True, "co2": True, "windowChange": False, "door": True, "appliance": True}


def push_targets():
    return {"ha": bool(HA_URL and HA_TOKEN and HA_NOTIFY.startswith("notify.")), "telegram": bool(TELEGRAM_TOKEN and TELEGRAM_CHAT)}


def push_cfg():
    r = dict(PUSH_DEF)
    v = get_settings()["s"].get("push")
    if isinstance(v, dict):
        for k in r:
            if k in v and isinstance(v[k], bool):
                r[k] = v[k]
    return r


def push_send(title, text):
    """Schickt eine Nachricht an alle eingerichteten Ziele. Gibt {"ha": ok/None, "telegram": ok/None} zurück."""
    t, res = push_targets(), {"ha": None, "telegram": None}
    title, text = tr_text(title), tr_text(text)
    if t["ha"]:
        try:
            _ha_post("/api/services/notify/" + HA_NOTIFY.split(".", 1)[1], {"title": title, "message": text})
            res["ha"] = True
        except Exception:
            res["ha"] = False
    if t["telegram"]:
        try:
            body = json.dumps({"chat_id": TELEGRAM_CHAT, "text": "%s\n%s" % (title, text)}).encode("utf-8")
            req = urllib.request.Request("https://api.telegram.org/bot%s/sendMessage" % TELEGRAM_TOKEN, data=body, method="POST",
                                         headers={"Content-Type": "application/json", "User-Agent": UA})
            with urllib.request.urlopen(req, timeout=10, context=_SSL) as r:
                r.read()
            res["telegram"] = True
        except Exception:
            res["telegram"] = False
    return res


def push_loop():
    """Prüft jede Minute, ob etwas meldenswert ist (jede Meldung nur einmal pro Ereignis)."""
    sent, rain_clear, win_open_at, co2_high_at = {}, 0, {}, None
    time.sleep(60)
    while True:
        try:
            cfg = push_cfg()
            if cfg["on"] and not DEMO and any(push_targets().values()):
                loc = load_config()
                w = cached(("weather", round(loc["lat"], 3), round(loc["lon"], 3)), 600, lambda: fetch_weather(loc))
                cu, now = w["current"], time.time()
                events = {}
                if cfg["warn"]:
                    for a in cached(("alerts", round(loc["lat"], 3), round(loc["lon"], 3)), 300, lambda: fetch_alerts(loc))["alerts"]:
                        if a["level"] >= 2:
                            events["warn:%s:%s" % (a["id"], a["level"])] = ("Wetterwarnung Stufe %s" % a["level"], "%s – %s" % (a["event"], loc["name"]))
                if cfg["rain"]:
                    mn, rain_in = w.get("minutely") or {}, None
                    for tt, pp in zip(mn.get("time") or [], mn.get("precip") or []):
                        if (pp or 0) >= 0.1 and tt >= cu["time"][:16]:
                            rain_in = max(0, int((datetime.fromisoformat(tt) - datetime.fromisoformat(cu["time"][:16])).total_seconds() // 60))
                            break
                    if rain_in is not None and rain_in <= 15 and (cu.get("precip") or 0) < 0.1:
                        events["rain:%d" % (rain_clear)] = ("Regen kommt", "In ca. %d Min. beginnt es zu regnen (%s)." % (max(5, round(rain_in / 5) * 5), loc["name"]))
                    elif rain_in is None:
                        rain_clear += 1 if (cu.get("precip") or 0) < 0.1 and "rain:%d" % rain_clear in sent else 0
                if cfg["frost"]:
                    H = w["hourly"]
                    try:
                        i0 = H["time"].index(cu["time"][:13] + ":00")
                    except ValueError:
                        i0 = 0
                    tmin = min([t for t in H["temp"][i0:i0 + 14] if t is not None] or [99])
                    if tmin <= 0 and 14 <= datetime.now().hour <= 23:
                        events["frost:" + datetime.now().strftime("%Y-%m-%d")] = ("Nachtfrost", "Heute Nacht bis %s – empfindliche Pflanzen reinholen." % temp_txt(tmin))
                if cfg["window"] or cfg["co2"]:
                    rd = room_data()
                    win = rd.get("win")
                    if win and win.get("open") and cfg["window"]:
                        win_open_at.setdefault(win["id"], win.get("since") and datetime.fromisoformat(win["since"].replace("Z", "+00:00")).timestamp() or now)
                        mins = (now - win_open_at[win["id"]]) / 60
                        out_t = (rd.get("out") or {}).get("temp")
                        if mins >= 15 and out_t is not None and out_t <= 5:
                            events["win:%s:%d" % (win["id"], win_open_at[win["id"]])] = ("Fenster offen", "Seit %d Min. offen – draußen sind es %s." % (mins, temp_txt(out_t)))
                    elif win:
                        win_open_at.pop(win["id"], None)
                    v = (rd.get("co2") or {}).get("value")
                    if cfg["co2"] and v is not None and v >= rd.get("alarm", 1500):
                        co2_high_at = co2_high_at or now
                        if now - co2_high_at >= 600:
                            events["co2:%d" % co2_high_at] = ("Raumluft schlecht", "CO₂ seit über 10 Minuten bei %d ppm – bitte lüften." % v)
                    elif v is not None:
                        co2_high_at = None
                for k, (title, text) in events.items():
                    if k not in sent:
                        sent[k] = now
                        push_send(title, text)
                for k in list(sent):
                    if now - sent[k] > 2 * 86400:
                        del sent[k]
        except Exception:
            pass
        time.sleep(60)


def fetch_ha():
    SENS = ha_sensors()
    ids = [e for e, _ in SENS]
    now = datetime.now(timezone.utc)
    start = (now - timedelta(hours=24)).strftime("%Y-%m-%dT%H:%M:%SZ")
    hist = {}
    try:
        raw = _ha_get("/api/history/period/" + start + "?minimal_response&no_attributes&filter_entity_id=" + ",".join(ids))
        for series in raw:
            pts = []
            for p in series:
                try:
                    pts.append([p.get("last_changed") or p.get("last_updated"), float(p["state"])])
                except (KeyError, TypeError, ValueError):
                    continue
            if series:
                eid = series[0].get("entity_id") or ""
                hist[eid] = pts
        # minimal_response liefert entity_id nur im ersten Eintrag – Reihenfolge entspricht der Anfrage
        if not all(k in hist for k in ids):
            hist = {ids[i]: [[p.get("last_changed"), float(p["state"])] for p in ser if _isnum(p.get("state"))] for i, ser in enumerate(raw) if i < len(ids)}
    except Exception:
        hist = {}
    out = []
    for eid, label in SENS:
        st = _ha_get("/api/states/" + eid)
        a = st.get("attributes") or {}
        val = float(st["state"]) if _isnum(st.get("state")) else None
        out.append({
            "id": eid, "label": label or a.get("friendly_name") or eid,
            "unit": a.get("unit_of_measurement") or "", "value": val,
            "device_class": a.get("device_class"), "updated": st.get("last_updated"),
            "history": _thin(hist.get(eid, []), 200),
        })
    return {"configured": True, "title": HA_TITLE, "sensors": out, "fetched_at": utc_iso(now)}


def _isnum(v):
    try:
        float(v)
        return True
    except (TypeError, ValueError):
        return False


def _thin(pts, n):
    if len(pts) <= n:
        return pts
    step = len(pts) / n
    return [pts[int(i * step)] for i in range(n)] + [pts[-1]]


def demo_ha():
    now = datetime.now(timezone.utc)

    def series(fn):
        out = []
        for i in range(97):
            ts = now - timedelta(minutes=15 * (96 - i))
            out.append([utc_iso(ts), round(fn(ts.hour + ts.minute / 60), 1)])
        return out
    temp = lambda lt: 11.5 + 4.5 * math.sin((lt - 9) / 24 * 2 * math.pi)
    cat = {
        "sensor.demo_t": ("Temperatur", "°C", "temperature", series(temp)),
        "sensor.demo_h": ("Luftfeuchtigkeit", "%", "humidity", series(lambda lt: round(72 - 1.9 * (temp(lt) - 11.5) * 2))),
        "sensor.demo_p": ("Luftdruck", "hPa", "pressure", series(lambda lt: 1014 + 2 * math.sin(lt / 6))),
        "sensor.demo_r": ("Regen heute", "mm", "precipitation", series(lambda lt: max(0, lt - 6) * 0.05)),
        "sensor.demo_w": ("Wind", "km/h", "wind_speed", series(lambda lt: 12 + 5 * math.sin(lt / 3))),
        "sensor.demo_i": ("Wohnzimmer", "°C", "temperature", series(lambda lt: 21.4 + 0.4 * math.sin(lt / 4))),
    }
    sel = [e for e, _ in ha_sensors() if e in cat] or ["sensor.demo_t", "sensor.demo_h"]
    sensors = []
    for eid in sel:
        label, unit, cls, hist = cat[eid]
        sensors.append({"id": eid, "label": label, "unit": unit, "value": hist[-1][1], "device_class": cls, "updated": hist[-1][0], "history": hist})
    return {"configured": True, "demo": True, "title": HA_TITLE, "fetched_at": utc_iso(now), "sensors": sensors}


# ──────────────────────────────────────────────────────────────────────────
# DWD-Warnungen (Bright Sky)
# ──────────────────────────────────────────────────────────────────────────
# DWD-Warnstufen: 1 = gelb (Wetterwarnung), 2 = orange (markante Wetterwarnung),
# 3 = rot (Unwetterwarnung), 4 = violett (extreme Unwetterwarnung)
SEVERITY_LEVEL = {"minor": 1, "moderate": 2, "severe": 3, "extreme": 4}


def loc_region(loc):
    """Region eines Ortes für Radar und Warnungen auf der Hauptseite: Amerika (westlich von 30° W) oder Europa."""
    return "us" if loc.get("lon", 0) < -30 else "eu"


def fetch_alerts_us(loc):
    """Warnungen des National Weather Service (api.weather.gov) für einen Ort in den USA."""
    url = "https://api.weather.gov/alerts/active?" + urllib.parse.urlencode({"point": f"{loc['lat']:.4f},{loc['lon']:.4f}"})
    d = json.loads(http_get(url, timeout=12, headers={"Accept": "application/geo+json"})[0])
    now = datetime.now(timezone.utc)
    out = []
    for f in d.get("features") or []:
        p = f.get("properties") or {}
        level = SEVERITY_LEVEL.get((p.get("severity") or "").lower())
        if not level or (p.get("status") or "Actual") != "Actual":
            continue
        try:
            onset = _iso_dt(p.get("onset") or p.get("effective"))
            end = p.get("ends") or p.get("expires")
            expires = _iso_dt(end) if end else None
        except Exception:
            continue
        if expires and expires < now:
            continue
        out.append({
            "id": p.get("id") or f.get("id"), "level": level,
            "event": (p.get("event") or "Weather alert").upper(),
            "headline": p.get("headline") or "", "description": p.get("description") or "",
            "instruction": p.get("instruction") or "",
            "onset": utc_iso(onset), "expires": utc_iso(expires) if expires else None, "active": onset <= now,
            "source": "NWS",
        })
    out.sort(key=lambda a: (-a["level"], a["onset"]))
    return {"alerts": out, "fetched_at": utc_iso(now), "source": "NWS"}


def fetch_alerts(loc):
    if loc_region(loc) == "us":
        return fetch_alerts_us(loc)
    q = {"lat": f"{loc['lat']:.4f}", "lon": f"{loc['lon']:.4f}", "tz": "Europe/Berlin"}
    url = "https://api.brightsky.dev/alerts?" + urllib.parse.urlencode(q)
    d = json.loads(http_get(url, timeout=10)[0])
    now = datetime.now(timezone.utc)
    out = []
    for a in d.get("alerts") or []:
        level = SEVERITY_LEVEL.get((a.get("severity") or "").lower())
        if not level:
            continue
        try:
            onset = datetime.fromisoformat(a["onset"])
            expires = datetime.fromisoformat(a["expires"]) if a.get("expires") else None
        except Exception:
            continue
        if expires and expires < now:
            continue
        out.append({
            "id": a.get("alert_id") or a.get("id"),
            "level": level,
            "event": a.get("event_de") or a.get("event_en") or "Wetterwarnung",
            "headline": a.get("headline_de") or "",
            "description": a.get("description_de") or "",
            "instruction": a.get("instruction_de") or "",
            "onset": utc_iso(onset),
            "expires": utc_iso(expires) if expires else None,
            "active": onset <= now,
        })
    out.sort(key=lambda a: (-a["level"], a["onset"]))
    return {"alerts": out, "fetched_at": utc_iso(now)}


def demo_alerts():
    now = datetime.now(timezone.utc)
    return {
        "alerts": [
            {
                "id": "demo-3", "level": 3, "event": "STARKREGEN",
                "headline": "Amtliche UNWETTERWARNUNG vor STARKREGEN",
                "description": "Es tritt Starkregen auf. Dabei werden Niederschlagsmengen zwischen 20 l/m² und 30 l/m² in 1 bis 3 Stunden erwartet.",
                "instruction": "", "onset": utc_iso(now - timedelta(hours=1)),
                "expires": utc_iso(now + timedelta(hours=5)), "active": True,
            },
            {
                "id": "demo-1", "level": 1, "event": "WINDBÖEN",
                "headline": "Amtliche WARNUNG vor WINDBÖEN",
                "description": "Es treten Windböen mit Geschwindigkeiten um 55 km/h (15 m/s, 30 kn, Bft 7) aus westlicher Richtung auf.",
                "instruction": "", "onset": utc_iso(now - timedelta(hours=2)),
                "expires": utc_iso(now + timedelta(hours=9)), "active": True,
            },
        ],
        "fetched_at": utc_iso(now),
    }


# ──────────────────────────────────────────────────────────────────────────
# Regenradar (DWD WMS)
# ──────────────────────────────────────────────────────────────────────────
R_EARTH = 6378137.0


def merc_xy(lat, lon):
    x = math.radians(lon) * R_EARTH
    y = math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R_EARTH
    return x, y


def merc_ll(x, y):
    lon = math.degrees(x / R_EARTH)
    lat = math.degrees(2 * math.atan(math.exp(y / R_EARTH)) - math.pi / 2)
    return lat, lon


def radar_bbox(loc):
    """BBOX in EPSG:3857 um den Ort, Seitenverhältnis wie das Bild."""
    cx, cy = merc_xy(loc["lat"], loc["lon"])
    hx = RADAR_RADIUS_KM * 1000 / math.cos(math.radians(loc["lat"]))
    hy = hx * IMG_H / IMG_W
    return (cx - hx, cy - hy, cx + hx, cy + hy)


def radar_bounds(loc):
    x0, y0, x1, y1 = radar_bbox(loc)
    s, w = merc_ll(x0, y0)
    n, e = merc_ll(x1, y1)
    return [[s, w], [n, e]]


def floor5(dt):
    return dt.replace(minute=dt.minute - dt.minute % 5, second=0, microsecond=0)


def _iso_dt(txt):
    txt = txt.strip()
    if txt.endswith("Z"):
        txt = txt[:-1] + "+00:00"
    dt = datetime.fromisoformat(txt)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _period(txt):
    m = re.fullmatch(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?", txt.strip())
    if not m or not any(m.groups()):
        return timedelta(minutes=5)
    d, h, mi, sec = (int(g or 0) for g in m.groups())
    return timedelta(days=d, hours=h, minutes=mi, seconds=sec)


def parse_time_extent(text):
    """WMS-Zeitdimension ('a/b/PT5M' oder Liste 'a,b,c') -> sortierte UTC-Zeitpunkte."""
    out = set()
    for tok in text.split(","):
        tok = tok.strip()
        if not tok:
            continue
        if "/" in tok:
            parts = tok.split("/")
            a, b = _iso_dt(parts[0]), _iso_dt(parts[1])
            step = _period(parts[2]) if len(parts) > 2 and parts[2] else timedelta(minutes=5)
            if step.total_seconds() <= 0:
                step = timedelta(minutes=5)
            # bei sehr langen Bereichen (z. B. EUMETSAT ab 2020) vom Ende her rückwärts, damit die aktuellen Zeiten drin sind
            t, n = b, 0
            while t >= a and n < 3000:
                out.add(t); t -= step; n += 1
        else:
            out.add(_iso_dt(tok))
    return sorted(out)


def parse_caps_times(xml_text, layer):
    """Sucht im WMS-Capabilities-Dokument die Zeitdimension eines Layers."""
    root = ET.fromstring(xml_text)
    short = layer.split(":")[-1]
    for el in root.iter():
        if not el.tag.endswith("Layer"):
            continue
        name = next((c.text.strip() for c in el if c.tag.endswith("Name") and c.text), None)
        if name not in (layer, short):
            continue
        for c in el:
            if c.tag.endswith("Dimension") and (c.attrib.get("name", "").lower() == "time") and c.text:
                return parse_time_extent(c.text)
    return []


_radar_debug = {}


def layer_times(layer):
    """Verfügbare Zeitpunkte eines DWD-Layers (aus GetCapabilities)."""
    short = layer.split(":")[-1]
    urls = [
        f"{DWD_BASE}/{short}/wms?service=WMS&version=1.3.0&request=GetCapabilities",
        f"{DWD_WMS}?service=WMS&version=1.3.0&request=GetCapabilities",
    ]
    err = None
    for url in urls:
        try:
            xml, _ = http_get(url, timeout=30, headers={"Referer": "https://www.dwd.de/"})
            times = parse_caps_times(xml, layer)
            if times:
                _radar_debug[layer] = {"count": len(times), "first": utc_iso(times[0]),
                                       "last": utc_iso(times[-1]), "via": url.split("?")[0]}
                return times
            err = "keine Zeitdimension gefunden"
        except Exception as e:
            err = str(e)
    _radar_debug[layer] = {"error": err}
    return None


def radar_frames(loc):
    now = datetime.now(timezone.utc)
    rev = f"{loc['lat']:.3f},{loc['lon']:.3f}"
    source = "grid"
    past_t, fut_t = None, None
    us = loc_region(loc) == "us"
    if us and not DEMO:     # USA: NEXRAD im festen 5-Minuten-Raster, ohne Vorhersage
        last = floor5(now - timedelta(minutes=8))
        frames = [{"t": utc_iso(last - timedelta(minutes=5 * k)), "kind": "past"} for k in range(RADAR_PAST_MIN // 5, -1, -1)]
        lp = utc_iso(last)
        for f in frames:
            f["url"] = "/api/radar/img?" + urllib.parse.urlencode({"kind": "past", "t": f["t"], "lp": lp, "loc": rev})
        return {"bounds": radar_bounds(loc), "frames": frames, "last_past": lp, "demo": False, "source": "mrms",
                "has_forecast": False, "credit": "NOAA MRMS (nowCOAST)"}
    if not DEMO:
        try:
            past_t = cached(("caps", LAYER_PAST), 120, lambda: layer_times(LAYER_PAST))
        except Exception:
            past_t = None
        if RADAR_FORECAST_MIN > 0:
            try:
                fut_t = cached(("caps", LAYER_FCST), 120, lambda: layer_times(LAYER_FCST))
            except Exception:
                fut_t = None
    if past_t:
        source = "capabilities"
        horizon = now + timedelta(minutes=2)
        sel = [t for t in past_t if now - timedelta(minutes=RADAR_PAST_MIN + RADAR_LAG_MIN) <= t <= horizon]
        sel = sel or past_t[-(RADAR_PAST_MIN // 5 + 1):]
        last = sel[-1]
        frames = [{"t": utc_iso(t), "kind": "past"} for t in sel]
        if fut_t:
            lim = last + timedelta(minutes=RADAR_FORECAST_MIN)
            frames += [{"t": utc_iso(t), "kind": "fcst"} for t in fut_t if last < t <= lim]
    else:  # Fallback: festes 5-Minuten-Raster (Demo oder Capabilities nicht lesbar)
        last = floor5(now - timedelta(minutes=RADAR_LAG_MIN))
        frames = [{"t": utc_iso(last - timedelta(minutes=5 * k)), "kind": "past"}
                  for k in range(RADAR_PAST_MIN // 5, -1, -1)]
        if RADAR_FORECAST_MIN > 0 and (DEMO or fut_t is None):
            frames += [{"t": utc_iso(last + timedelta(minutes=5 * k)), "kind": "fcst"}
                       for k in range(1, RADAR_FORECAST_MIN // 5 + 1)]
    lp = utc_iso(last)
    for f in frames:
        f["url"] = "/api/radar/img?" + urllib.parse.urlencode(
            {"kind": f["kind"], "t": f["t"], "lp": lp, "loc": rev})
    return {
        "bounds": radar_bounds(loc), "frames": frames, "last_past": lp, "demo": DEMO,
        "source": source, "has_forecast": any(f["kind"] == "fcst" for f in frames),
    }


def _wms_png(loc, layer, t_iso):
    us = loc_region(loc) == "us"
    if us:
        layer = US_RADAR_LAYER
    params = {
        "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap",
        "FORMAT": "image/png", "TRANSPARENT": "true",
        "LAYERS": layer, "STYLES": "", "CRS": "EPSG:3857",
        "BBOX": ",".join(f"{v:.2f}" for v in radar_bbox(loc)),
        "WIDTH": str(IMG_W), "HEIGHT": str(IMG_H), "TIME": t_iso,
    }
    with _dwd_sem:
        data, _ = http_get((US_RADAR_WMS if us else DWD_WMS) + "?" + urllib.parse.urlencode(params), timeout=25,
                           headers={} if us else {"Referer": "https://www.dwd.de/"})
    return data if data[:4] == b"\x89PNG" else None  # DWD liefert bei fehlendem Frame XML


def fetch_radar_png(loc, kind, t_iso, lp_iso=None):
    key = (kind, t_iso, round(loc["lat"], 3), round(loc["lon"], 3))
    with _lock:
        hit = _img_cache.get(key)
    if hit:
        return hit[1]
    if DEMO:
        png = demo_radar_png(t_iso, kind)
    else:
        png = _wms_png(loc, LAYER_PAST if kind == "past" else LAYER_FCST, t_iso)
        if png is None:
            return None
        # Sicherheitsnetz: liefert der Server für Zukunftszeiten nur das letzte Bild,
        # wäre das keine Prognose -> Bild verwerfen
        if kind == "fcst" and lp_iso and len(png) > 8000:
            ref = fetch_radar_png(loc, "past", lp_iso)
            if ref is not None and hashlib.sha1(ref).digest() == hashlib.sha1(png).digest():
                return None
    with _lock:
        _img_cache[key] = (time.time(), png)
        if len(_img_cache) > 200:  # älteste Frames verwerfen
            for k in sorted(_img_cache, key=lambda k: _img_cache[k][0])[:50]:
                _img_cache.pop(k, None)
    return png


# ── Demo-Radar: synthetische, ziehende Regenzellen als PNG (ohne Pillow) ──
def _png(w, h, rgba_rows):
    raw = b"".join(b"\x00" + row for row in rgba_rows)

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 6))
        + chunk(b"IEND", b"")
    )


_RAMP = [  # DWD-ähnliche Skala: Intensität -> Farbe
    (0.08, (150, 210, 255)), (0.22, (60, 150, 255)), (0.38, (30, 90, 230)),
    (0.52, (40, 190, 90)), (0.66, (250, 230, 40)), (0.80, (250, 140, 30)),
    (0.92, (235, 50, 40)), (1.00, (200, 40, 200)),
]


def _ramp(v):
    prev = _RAMP[0]
    for stop in _RAMP:
        if v <= stop[0]:
            return stop[1]
        prev = stop
    return prev[1]


def demo_radar_png(t_iso, kind):
    w, h = 250, 200
    t = datetime.strptime(t_iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    step = (t.timestamp() / 300.0) % 1000.0
    # (x, y, radius, stärke, vx, vy) – ziehen von West nach Ost über den Ort
    cells = [
        (-20, 100, 55, 0.95, 3.2, -0.3),
        (-90, 60, 40, 0.8, 3.0, 0.2),
        (-60, 150, 35, 0.7, 3.4, -0.1),
        (-160, 110, 50, 0.9, 3.1, 0.0),
    ]
    rows = []
    for y in range(h):
        row = bytearray()
        for x in range(w):
            v = 0.0
            for cx, cy, r, s, vx, vy in cells:
                px = (cx + vx * (step % 60)) % 420 - 80
                py = cy + vy * (step % 60) + 8 * math.sin((x + step) / 17.0)
                d2 = ((x - px) ** 2 + (y - py) ** 2) / (r * r)
                v += s * math.exp(-d2 * 2.2)
            v += 0.12 * math.sin(x / 6.0 + step) * math.sin(y / 7.0 - step) * min(v, 1)
            if v < 0.08:
                row += b"\x00\x00\x00\x00"
            else:
                rr, gg, bb = _ramp(min(v, 1.0))
                row += bytes((rr, gg, bb, 235))
        rows.append(bytes(row))
    return _png(w, h, rows)


# ──────────────────────────────────────────────────────────────────────────
# HTTP-Handler
# ──────────────────────────────────────────────────────────────────────────
MIME = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".png": "image/png",
    ".svg": "image/svg+xml", ".json": "application/json", ".ico": "image/x-icon",
}


class Handler(BaseHTTPRequestHandler):
    server_version = "Wettermonitor/1.0"

    def log_message(self, fmt, *args):
        if os.environ.get("ACCESS_LOG"):
            super().log_message(fmt, *args)

    # -- Antworten ---------------------------------------------------------
    def _send(self, code, body, ctype, cache="no-store"):
        try:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", cache)
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, TimeoutError):
            pass     # Browser hat die Anfrage abgebrochen (z. B. Kartenwechsel) – harmlos

    def _json(self, obj, code=200, cache="no-store"):
        if DEMO and ui_lang() != "de":
            obj = _demo_tr(obj)   # Demo-Daten (Termine, Nachrichten …) in der eingestellten Sprache
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"),
                   "application/json; charset=utf-8", cache)

    # -- Routing -------------------------------------------------------------
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        try:
            if u.path == "/healthz":
                return self._json({"ok": True, "demo": DEMO})
            if u.path == "/api/config":
                return self._json({"location": load_config(), "demo": DEMO, "tiles": TILES, "version": APP_VERSION})
            if u.path == "/api/weather":
                loc = req_loc(q)
                key = ("weather", round(loc["lat"], 3), round(loc["lon"], 3))
                data = demo_weather(loc) if DEMO else cached(key, 600, lambda: fetch_weather(loc))
                return self._json({"location": loc, **data})
            if u.path == "/api/ha":
                if DEMO:
                    return self._json(demo_ha())
                if not HA_URL or not HA_TOKEN:
                    return self._json({"configured": False, "error": "HA_URL / HA_TOKEN nicht gesetzt"})
                if not ha_sensors():
                    return self._json({"configured": True, "title": HA_TITLE, "sensors": [],
                                       "error": "Noch keine Sensoren gewählt: Einstellungen → Home Assistant (oder HA_SENSORS)"})
                try:
                    return self._json(cached(("ha", tuple(ha_sensors())), 30, fetch_ha))
                except Exception as e:
                    return self._json({"configured": True, "error": "Home Assistant nicht erreichbar: " + str(e)[:120], "sensors": []})
            if u.path == "/api/room":
                return self._json(room_data())
            if u.path == "/api/tiles":
                return self._json(tiles_data())
            if u.path == "/api/chronicle":
                loc = req_loc(q)
                key = ("chron", round(loc["lat"], 2), round(loc["lon"], 2))
                return self._json({"data": demo_chronicle(loc) if DEMO else cached(key, 12 * 3600, lambda: fetch_chronicle(loc))})
            if u.path == "/api/push":
                return self._json({"targets": push_targets(), "demo": DEMO})
            if u.path == "/api/history":
                loc = req_loc(q)
                key = ("hist", round(loc["lat"], 2), round(loc["lon"], 2))
                return self._json(demo_history(loc) if DEMO else cached(key, 1800, lambda: fetch_history(loc)))
            if u.path == "/api/status":
                return self._json(status_data())
            if u.path == "/api/settings":
                cur = get_settings()
                return self._json({**cur, "primary": load_config(), "demo": DEMO, "storage": STORAGE_ERR})
            if u.path == "/api/extras":
                loc = req_loc(q)
                key = ("extras", round(loc["lat"], 2), round(loc["lon"], 2))
                return self._json(demo_extras(loc) if DEMO else cached(key, 1800, lambda: fetch_extras(loc)))
            if u.path == "/api/ha/entities":
                if DEMO:
                    return self._json({"entities": [{"id": "sensor.demo_t", "name": "Außentemperatur", "unit": "°C", "class": "temperature", "value": 11.6},
                                                    {"id": "sensor.demo_h", "name": "Luftfeuchtigkeit", "unit": "%", "class": "humidity", "value": 72},
                                                    {"id": "sensor.demo_p", "name": "Luftdruck", "unit": "hPa", "class": "pressure", "value": 1014},
                                                    {"id": "sensor.demo_r", "name": "Regen heute", "unit": "mm", "class": "precipitation", "value": 0.4},
                                                    {"id": "sensor.demo_w", "name": "Wind", "unit": "km/h", "class": "wind_speed", "value": 14},
                                                    {"id": "sensor.demo_i", "name": "Wohnzimmer Temperatur", "unit": "°C", "class": "temperature", "value": 21.4}]})
                if not HA_URL or not HA_TOKEN:
                    return self._json({"entities": [], "error": "HA_URL / HA_TOKEN nicht gesetzt"})
                try:
                    return self._json({"entities": cached(("ha-ent",), 120, ha_entities)})
                except Exception as e:
                    return self._json({"entities": [], "error": "Home Assistant nicht erreichbar: " + str(e)[:100]})
            if u.path in ("/api/nws", "/api/spc"):          # US-Dienste (NWS, Storm Prediction Center)
                loc = req_loc(q)
                lat, lon = float(loc["lat"]), float(loc["lon"])
                if u.path == "/api/nws":
                    data = (usdata.demo_nws() if usdata.in_us(lat, lon) else {"us": False}) if DEMO else usdata.nws(lat, lon)
                else:
                    data = (usdata.demo_spc() if usdata.in_us(lat, lon) else {"us": False}) if DEMO else usdata.spc(lat, lon)
                return self._json(data)
            if u.path == "/api/nws/afd":
                return self._json(usdata.demo_afd() if DEMO else usdata.afd(q.get("office", "")))
            if u.path == "/api/warnings":
                loc = req_loc(q)
                key = ("alerts", round(loc["lat"], 3), round(loc["lon"], 3))
                data = demo_alerts() if DEMO else cached(key, 300, lambda: fetch_alerts(loc))
                return self._json(data)
            if u.path == "/api/geocode":
                term = q.get("q", "").strip()
                if len(term) < 2:
                    return self._json({"results": []})
                res = demo_geocode(term) if DEMO else cached(("geo", term.lower(), maps.region()), 3600, lambda: geocode(term))
                return self._json({"results": res})
            if u.path == "/api/radar/frames":
                loc = req_loc(q)
                return self._json(radar_frames(loc))
            if u.path == "/api/radar/debug":
                loc = load_config()
                fr = radar_frames(loc)
                return self._json({
                    "now": utc_iso(datetime.now(timezone.utc)), "layers": _radar_debug,
                    "source": fr["source"], "has_forecast": fr["has_forecast"],
                    "frames": [(f["kind"], f["t"]) for f in fr["frames"]],
                })
            if u.path == "/api/radar/img":
                la, _, lo = q.get("loc", "").partition(",")
                loc = req_loc({"lat": la, "lon": lo}) if la and lo else load_config()
                kind = "fcst" if q.get("kind") == "fcst" else "past"
                t_iso = q.get("t", "")
                datetime.strptime(t_iso, "%Y-%m-%dT%H:%M:%SZ")  # validiert
                lp = q.get("lp")
                if lp:
                    datetime.strptime(lp, "%Y-%m-%dT%H:%M:%SZ")
                png = fetch_radar_png(loc, kind, t_iso, lp)
                if png is None:
                    return self._send(404, b"no frame", "text/plain", "max-age=60")
                return self._send(200, png, "image/png", "max-age=900")
            if u.path.startswith("/api/") and (maps.handle_get(self, u.path, q) or hub.handle_get(self, u.path, q)):
                return
            return self._static(u.path, q)
        except ValueError:
            return self._json({"error": "bad request"}, 400)
        except Exception as e:  # Upstream nicht erreichbar etc.
            return self._json({"error": str(e)}, 502)

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == "/api/settings":
            try:
                n = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(min(n, 32768)) or b"{}")
                cur = update_settings(body.get("s") if isinstance(body.get("s"), dict) else None, body.get("cmd"))
            except OSError as e:
                return self._json({"error": f"cannot save: {e}", "storage": STORAGE_ERR or str(e)}, 500)
            except Exception:
                return self._json({"error": "invalid settings"}, 400)
            return self._json({**cur, "primary": load_config(), "demo": DEMO})
        if u.path.startswith("/api/") and u.path not in ("/api/settings", "/api/push/test", "/api/location"):
            try:
                n = int(self.headers.get("Content-Length", "0"))
                hbody = json.loads(self.rfile.read(min(n, 8192)) or b"{}")
            except Exception:
                return self._json({"error": "invalid body"}, 400)
            if hub.handle_post(self, u.path, hbody):
                return
        if u.path == "/api/push/test":
            if not any(push_targets().values()):
                return self._json({"ok": False, "targets": push_targets(), "error": "Kein Push-Ziel eingerichtet (HA_NOTIFY oder TELEGRAM_TOKEN/TELEGRAM_CHAT)."})
            res = push_send("Wettermonitor", "Testnachricht – die Benachrichtigung funktioniert.")
            return self._json({"ok": any(v is True for v in res.values()), "result": res, "targets": push_targets()})
        if u.path != "/api/location":
            return self._json({"error": "not found"}, 404)
        try:
            n = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(min(n, 4096)) or b"{}")
            name = str(body["name"]).strip()[:80]
            lat, lon = float(body["lat"]), float(body["lon"])
            if not name or not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
                raise ValueError
        except Exception:
            return self._json({"error": "invalid location"}, 400)
        cfg = {"name": name, "lat": lat, "lon": lon}
        try:
            save_config(cfg)
        except OSError as e:
            return self._json({"error": f"cannot save: {e}"}, 500)
        with _lock:
            _cache.clear()
            _img_cache.clear()
        return self._json({"location": cfg})

    def _static(self, path, q=None):
        if path in ("", "/"):
            path = "/index.html"
        elif path.rstrip("/") == "/aussen":
            path = "/aussen.html"
        elif path.rstrip("/") == "/remote":
            path = "/remote.html"
        elif path.rstrip("/") == "/status":
            path = "/status.html"
        elif path.rstrip("/") in ("/zuhause", "/smart", "/info", "/technik", "/radar", "/debug", "/staedte"):
            path = path.rstrip("/") + ".html"
        rel = path.lstrip("/")
        if rel.startswith("static/"):
            rel = rel[len("static/"):]
        f = (STATIC_DIR / rel).resolve()
        if STATIC_DIR.resolve() not in f.parents or not f.is_file():
            return self._send(404, b"not found", "text/plain")
        ctype = MIME.get(f.suffix.lower(), "application/octet-stream")
        long = f.suffix.lower() in (".woff2",) or "vendor" in f.parts
        body = f.read_bytes()
        if f.suffix.lower() == ".html":
            lang = ui_lang(q)
            if lang != "de" and b"<head>" in body:
                # Übersetzung: Wörterbuch + i18n.js ganz am Anfang laden, damit alle Skripte es sehen
                tag = ('<script>window.WM_LANG=%s;window.WM_DEC=".";window.WM_I18N=%s;</script>'
                       '<script src="/static/i18n.js"></script>' % (json.dumps(lang), i18n_dict(lang)))
                body = body.replace(b"<head>", b"<head>" + tag.encode("utf-8"), 1)
                body = body.replace(b'<html lang="de"', ('<html lang="%s"' % lang).encode(), 1)
            if b"<head>" in body:
                # Einheiten (metrisch / US) für die Anzeige – vor allen anderen Skripten
                tag = '<script>window.WM_UNITS=%s;window.WM_US=%d;</script><script src="/static/units.js"></script>' % (json.dumps(ui_units(q)), auto_region() == "us")
                if auth.REQUIRED:
                    lock = auth.VISITOR and not auth.authorized(self)
                    tag += '<script>window.WM_AUTH=1;window.WM_VISITOR=%d;window.WM_LOCKED=%d;</script><script src="/static/auth.js"></script>' % (auth.VISITOR, lock)
                body = body.replace(b"<head>", b"<head>" + tag.encode("utf-8"), 1)
        if f.suffix.lower() == ".html" and EXTRA_SCRIPT and b"</body>" in body:
            # eigenes Zusatz-Skript (z. B. „Zurück“-Knopf eines Kiosk-Menüs), per EXTRA_SCRIPT eingebunden
            tag = '<script src="%s" defer></script>\n' % html.escape(EXTRA_SCRIPT, quote=True)
            body = body.replace(b"</body>", tag.encode() + b"</body>", 1)
        return self._send(200, body, ctype,
                          "public, max-age=86400" if long else "no-cache")


STORAGE_ERR = ""   # gesetzt, wenn der Datenordner nicht beschreibbar ist (wird in der Oberfläche angezeigt)


def _drop_privileges():
    """Startet der Container als root (Standard ab 1.7), gehört der Datenordner danach dem
    App-Benutzer und der Server läuft ohne root weiter. So funktionieren auch eingebundene
    Host-Ordner (z. B. - /pfad/auf/dem/host:/data), die root oder einem anderen Benutzer gehören.
    PUID/PGID wählen den Benutzer (z. B. den eigenen Host-Benutzer), PUID=0 bleibt root."""
    if os.name != "posix" or os.geteuid() != 0 or os.environ.get("PUID", "").strip() == "0":
        return
    import pwd
    try:
        uid = int(os.environ.get("PUID") or 10001)
        try:
            dgid = pwd.getpwuid(uid).pw_gid
        except KeyError:
            dgid = uid
        gid = int(os.environ.get("PGID") or dgid)
    except ValueError:
        print("PUID/PGID müssen Zahlen sein – Server läuft weiter als root.", flush=True)
        return
    dirs = [DATA_DIR] + [Path(os.environ[k]) for k in ("MAP_CACHE_DIR", "MAP_ARCHIVE_DIR") if os.environ.get(k)]
    fixed = failed = 0
    for d in dirs:
        try:
            d.mkdir(parents=True, exist_ok=True)
        except OSError:
            continue
        for root, ds, fs in os.walk(d):
            for pth in [root] + [os.path.join(root, f) for f in fs]:
                try:
                    st = os.lstat(pth)
                    if st.st_uid != uid or st.st_gid != gid:
                        os.lchown(pth, uid, gid)
                        fixed += 1
                except OSError:
                    failed += 1
    if fixed:
        print(f"Datenordner {DATA_DIR}: Besitzer von {fixed} Einträgen auf {uid}:{gid} gesetzt.", flush=True)
    groups = []
    try:                                   # Docker-Socket (Technik-Seite) lesbar lassen
        sg = os.stat(os.environ.get("DOCKER_SOCK", "/var/run/docker.sock")).st_gid
        if sg != gid:
            groups.append(sg)
    except OSError:
        pass
    try:
        os.setgroups(groups)
        os.setgid(gid)
        os.setuid(uid)
        os.environ["HOME"] = str(DATA_DIR)
    except OSError as e:
        print(f"Konnte nicht zu Benutzer {uid}:{gid} wechseln ({e}) – Server läuft weiter als root.", flush=True)


def _check_storage():
    global STORAGE_ERR
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        t = DATA_DIR / ".schreibtest"
        t.write_text("ok", "utf-8")
        t.unlink()
        STORAGE_ERR = ""
    except OSError as e:
        uid = os.getuid() if hasattr(os, "getuid") else "?"
        gid = os.getgid() if hasattr(os, "getgid") else "?"
        STORAGE_ERR = (f"Der Datenordner {DATA_DIR} ist nicht beschreibbar (Container-Benutzer {uid}:{gid}, "
                       f"{e.strerror or e}). Einstellungen gehen beim Neustart verloren.")
        print("WARNUNG: " + STORAGE_ERR + " Lösung: den Host-Ordner diesem Benutzer geben "
              f"(sudo chown -R {uid}:{gid} <ordner>) oder PUID/PGID auf den Besitzer des Ordners setzen.", flush=True)


def main():
    _drop_privileges()
    _check_storage()

    class _Srv(ThreadingHTTPServer):
        daemon_threads = True
        request_queue_size = 64

        def handle_error(self, request, client_address):
            if isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, TimeoutError)):
                return   # abgebrochene Verbindung, kein Fehler
            super().handle_error(request, client_address)

    srv = _Srv(("0.0.0.0", PORT), Handler)
    threading.Thread(target=notify_loop, daemon=True).start()
    threading.Thread(target=push_loop, daemon=True).start()
    hub.init(sys.modules[__name__])
    maps.init(sys.modules[__name__])
    usdata.init(sys.modules[__name__])
    auth.init(sys.modules[__name__])     # optionaler Passwortschutz (WM_PASSWORD) – vor appapi, damit API_TOKEN zuerst greift
    appapi.init(sys.modules[__name__])   # Erweiterungen für die Android-App (siehe appapi.py)
    srv.daemon_threads = True
    print(f"Wettermonitor {APP_VERSION} läuft auf Port {PORT}"
          f"{' (DEMO-Modus)' if DEMO else ''} – Ort: {load_config()['name']}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
