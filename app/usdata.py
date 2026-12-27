"""US-Wetterdienste für Orte in den Vereinigten Staaten (alles kostenlos, ohne Schlüssel):

  • National Weather Service (api.weather.gov): offizielle Vorhersage in Textform, Messwerte der nächsten
    NWS-Station und die „Area Forecast Discussion“ des zuständigen Wetteramts
  • Storm Prediction Center (spc.noaa.gov): Unwetter-Ausblick Tag 1–3 für den Ort
  • Iowa Environmental Mesonet (mesonet.agron.iastate.edu): Sturmberichte (Local Storm Reports) der letzten 24 Std.
"""
import json
import math
import re
import threading
import time
import urllib.parse
from datetime import datetime, timezone

S = None                 # server-Modul (http_get, cached, DEMO …)
NWS = "https://api.weather.gov"
SPC = "https://www.spc.noaa.gov/products/outlook/day%dotlk_cat.nolyr.geojson"
LSR = "https://mesonet.agron.iastate.edu/geojson/lsr.php?hours=24"
_lock = threading.Lock()

# grob: Festland, Alaska, Hawaii, Puerto Rico/Jungferninseln, Guam
_US_BOXES = [(-125.5, -66.0, 24.0, 49.6), (-170.0, -129.0, 51.0, 71.6), (-161.0, -154.0, 18.5, 22.5),
             (-68.2, -64.4, 17.5, 18.8), (144.5, 146.2, 13.0, 15.5)]


def init(server_module):
    global S
    S = server_module


def in_us(lat, lon):
    return any(w <= lon <= e and s <= lat <= n for w, e, s, n in _US_BOXES)


def _get(url, accept="application/geo+json", timeout=15):
    return json.loads(S.http_get(url, timeout=timeout, headers={"Accept": accept})[0])


def _point(lat, lon):
    """Gitterpunkt, Wetteramt und Stationen zu einem Ort (ändert sich praktisch nie → 1 Tag Cache)."""
    def f():
        p = _get(f"{NWS}/points/{lat:.4f},{lon:.4f}")["properties"]
        rl = ((p.get("relativeLocation") or {}).get("properties") or {})
        st = []
        try:
            st = [x["properties"]["stationIdentifier"] for x in _get(p["observationStations"] + "?limit=4")["features"]][:4]
        except Exception:
            pass
        return {"office": p.get("cwa") or p.get("gridId"), "forecast": p.get("forecast"), "hourly": p.get("forecastHourly"),
                "stations": st, "city": rl.get("city"), "state": rl.get("state"), "tz": p.get("timeZone")}
    return S.cached(("nws-point", round(lat, 3), round(lon, 3)), 86400, f)


def _num(v):
    return None if not v or v.get("value") is None else float(v["value"])


def _obs(stations):
    """Neueste Messung der nächsten Station, die gerade eine Temperatur liefert."""
    def f():
        for sid in stations:
            try:
                p = _get(f"{NWS}/stations/{sid}/observations/latest")["properties"]
            except Exception:
                continue
            t = _num(p.get("temperature"))
            if t is None:
                continue
            ts = p.get("timestamp")
            try:
                age = (datetime.now(timezone.utc) - datetime.fromisoformat(ts.replace("Z", "+00:00"))).total_seconds()
            except Exception:
                age = None
            if age is not None and age > 3 * 3600:          # älter als 3 Std. → nächste Station
                continue
            ws, wg = _num(p.get("windSpeed")), _num(p.get("windGust"))
            pr = _num(p.get("barometricPressure")) or _num(p.get("seaLevelPressure"))
            vis = _num(p.get("visibility"))
            feels = _num(p.get("windChill")) or _num(p.get("heatIndex"))
            name = p.get("stationName") or ""
            return {"station": sid, "name": name, "time": ts, "temp": t, "dew": _num(p.get("dewpoint")),
                    "rh": _num(p.get("relativeHumidity")), "wind": ws, "gust": wg, "dir": _num(p.get("windDirection")),
                    "pressure": round(pr / 100, 1) if pr else None, "vis": round(vis / 1000, 1) if vis is not None else None,
                    "feels": feels, "text": p.get("textDescription") or ""}
        return None
    return S.cached(("nws-obs",) + tuple(stations), 600, f)


def _forecast(url):
    def f():
        p = _get(url)["properties"]
        out = []
        for x in p.get("periods", [])[:8]:
            pop = (x.get("probabilityOfPrecipitation") or {}).get("value")
            out.append({"name": x.get("name"), "start": x.get("startTime"), "day": bool(x.get("isDaytime")),
                        "temp": x.get("temperature"), "unit": x.get("temperatureUnit") or "F",
                        "wind": x.get("windSpeed") or "", "dir": x.get("windDirection") or "",
                        "short": x.get("shortForecast") or "", "text": x.get("detailedForecast") or "", "pop": pop})
        return {"periods": out, "updated": p.get("updateTime") or p.get("generatedAt")}
    return S.cached(("nws-fc", url), 1800, f)


def nws(lat, lon):
    if not in_us(lat, lon):
        return {"us": False}
    pt = _point(lat, lon)
    out = {"us": True, "office": pt["office"], "city": pt.get("city"), "state": pt.get("state"), "periods": [], "obs": None}
    try:
        out.update(_forecast(pt["forecast"]))
    except Exception as e:
        out["error"] = str(e)[:120]
    try:
        out["obs"] = _obs(pt["stations"]) if pt["stations"] else None
    except Exception:
        pass
    return out


def afd(office):
    """Neueste „Area Forecast Discussion“ (Fließtext der Meteorologen) eines Wetteramts."""
    office = re.sub(r"[^A-Z]", "", (office or "").upper())[:4]
    if not office:
        raise ValueError("office")

    def f():
        g = _get(f"{NWS}/products/types/AFD/locations/{office}", accept="application/ld+json")["@graph"]
        if not g:
            return {"office": office, "text": "", "time": None}
        p = _get(f"{NWS}/products/{g[0]['id']}", accept="application/ld+json")
        return {"office": office, "time": p.get("issuanceTime"), "text": (p.get("productText") or "").strip()}
    return S.cached(("nws-afd", office), 3600, f)


# ── Storm Prediction Center: Ausblick für den Ort ────────────────────────────────────────────
SPC_LEVEL = {"TSTM": (0, "General Thunderstorms"), "MRGL": (1, "Marginal"), "SLGT": (2, "Slight"),
             "ENH": (3, "Enhanced"), "MDT": (4, "Moderate"), "HIGH": (5, "High")}


def _in_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi:
            inside = not inside
        j = i
    return inside


def _in_geom(lon, lat, g):
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]] if g["type"] == "Polygon" else []
    for poly in polys:
        if poly and _in_ring(lon, lat, poly[0]) and not any(_in_ring(lon, lat, h) for h in poly[1:]):
            return True
    return False


def _spc_day(day):
    return S.cached(("spc", day), 900, lambda: _get(SPC % day, accept="application/json", timeout=20))


def _dist_km(a, b, c, d):
    p = math.pi / 180
    h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


LSR_TYPES = {"T": "Tornado", "H": "Hagel", "G": "Sturmböe", "D": "Sturmschaden", "F": "Sturzflut", "E": "Überflutung",
             "W": "Sturmschaden", "M": "Sturmböe", "S": "Schnee", "R": "Starkregen", "Z": "Eisregen", "N": "Sturmböe"}


def spc(lat, lon, radius_km=80):
    if not in_us(lat, lon):
        return {"us": False}
    days = []
    for d in (1, 2, 3):
        lvl = None
        try:
            for f in _spc_day(d).get("features") or []:
                pr = f.get("properties") or {}
                lab = pr.get("LABEL")
                if lab in SPC_LEVEL and f.get("geometry") and _in_geom(lon, lat, f["geometry"]):
                    if lvl is None or SPC_LEVEL[lab][0] > lvl["level"]:
                        lvl = {"level": SPC_LEVEL[lab][0], "label": lab, "name": SPC_LEVEL[lab][1], "valid": pr.get("VALID_ISO"), "expire": pr.get("EXPIRE_ISO")}
        except Exception:
            pass
        days.append({"day": d, "risk": lvl})
    reports = []
    try:
        for f in S.cached(("lsr",), 900, lambda: _get(LSR, accept="application/json", timeout=20)).get("features") or []:
            p = f.get("properties") or {}
            try:
                km = _dist_km(lat, lon, float(p["lat"]), float(p["lon"]))
            except Exception:
                continue
            if km <= radius_km and p.get("type") in LSR_TYPES:
                reports.append({"type": p["type"], "what": LSR_TYPES[p["type"]], "text": p.get("typetext") or "", "city": p.get("city") or "",
                                "state": p.get("st") or "", "mag": p.get("magnitude") or "", "unit": p.get("unit") or "", "time": p.get("valid"),
                                "km": round(km)})
        reports.sort(key=lambda r: r["time"] or "", reverse=True)
    except Exception:
        pass
    return {"us": True, "days": days, "reports": reports[:12], "radius_km": radius_km}


# ── Demo ─────────────────────────────────────────────────────────────────────────────────────
def demo_nws():
    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    names = ["Tonight", "Sunday", "Sunday Night", "Monday", "Monday Night", "Tuesday"]
    shorts = ["Partly Cloudy", "Chance Rain Showers", "Rain Likely", "Mostly Sunny", "Clear", "Sunny"]
    temps = [39, 49, 41, 52, 35, 48]
    texts = ["Partly cloudy. Low around 39, with temperatures rising to around 41 overnight. Southwest wind 3 to 12 mph.",
             "A chance of rain showers after 1pm. Mostly cloudy, with a high near 49. South wind 1 to 6 mph. Chance of precipitation is 40%.",
             "Rain likely, mainly before 3am. Cloudy, with a low around 41. Chance of precipitation is 70%. New precipitation amounts between a tenth and quarter of an inch possible.",
             "Mostly sunny, with a high near 52. West wind 7 to 13 mph, with gusts as high as 23 mph.",
             "Clear, with a low around 35. Northwest wind around 8 mph.", "Sunny, with a high near 48."]
    pops = [1, 40, 70, 5, 2, 3]
    per = [{"name": n, "start": now, "day": i % 2 == 1, "temp": t, "unit": "F", "wind": "3 to 12 mph", "dir": "SW", "short": s, "text": x, "pop": p}
           for i, (n, s, t, x, p) in enumerate(zip(names, shorts, temps, texts, pops))]
    obs = {"station": "KNYC", "name": "New York City, Central Park", "time": now, "temp": 7.8, "dew": -7.2, "rh": 34, "wind": 7.6, "gust": 18.5,
           "dir": 230, "pressure": 1027.4, "vis": 16.1, "feels": 6.5, "text": "Partly Cloudy"}
    return {"us": True, "office": "OKX", "city": "New York", "state": "NY", "periods": per, "obs": obs, "updated": now, "demo": True}


def demo_afd():
    return {"office": "OKX", "time": datetime.now(timezone.utc).isoformat(), "text": (
        "Area Forecast Discussion\nNational Weather Service New York NY\n\n.SYNOPSIS...\nHigh pressure moves offshore tonight. "
        "A cold front approaches Sunday and moves through Sunday night, followed by high pressure for the start of the week.\n\n"
        ".NEAR TERM /THROUGH SUNDAY/...\nClouds increase from the west overnight with lows in the upper 30s to around 40. "
        "Showers become likely Sunday afternoon ahead of the front.\n\n(Demo text)")}


def demo_spc():
    now = datetime.now(timezone.utc).isoformat()
    return {"us": True, "radius_km": 80, "days": [
        {"day": 1, "risk": {"level": 2, "label": "SLGT", "name": "Slight", "valid": now, "expire": now}},
        {"day": 2, "risk": {"level": 1, "label": "MRGL", "name": "Marginal", "valid": now, "expire": now}},
        {"day": 3, "risk": None}],
        "reports": [{"type": "H", "what": "Hagel", "text": "HAIL", "city": "3 N Springfield", "state": "IL", "mag": "1.25", "unit": "inch", "time": now, "km": 34},
                    {"type": "G", "what": "Sturmböe", "text": "TSTM WND GST", "city": "Decatur", "state": "IL", "mag": "62", "unit": "mph", "time": now, "km": 61}]}
