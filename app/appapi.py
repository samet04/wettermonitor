"""
Wettermonitor – Erweiterungen für die Android-App (eigenes Modul, wie hub.py).

Einbinden in server.py (zwei Zeilen):
    import appapi                                   # oben bei den Imports
    appapi.init(sys.modules[__name__])              # in main(), nach hub.init(...)

Das Modul hängt sich beim Start an den Server, ohne dessen Code zu ändern:
  • Zugangsschutz für Zugriffe von außen (API_TOKEN, z. B. über Cloudflare Tunnel)
  • ntfy als weiteres Push-Ziel (NTFY_URL, NTFY_TOKEN)
  • Luftdruck und Verdunstung in /api/weather und /api/history, Heizgradtage in /api/chronicle,
    weitere Räume in /api/room
  • neue Endpunkte: /api/ha/actions, /api/ha/action, /api/accuracy, /api/room/stats, /api/radar/warn,
    /api/solar, /api/rules/state, /api/app, /api/app/apk, /api/app/wear
  • Hintergrund: Treffsicherheit, CO₂-Muster, Automationen (Regeln)
"""
import hmac
import ipaddress
import json
import math
import os
import re
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

S = None   # server-Modul (in init gesetzt)

API_TOKEN = os.environ.get("API_TOKEN", "").strip()
NTFY_URL = os.environ.get("NTFY_URL", "").strip().rstrip("/")
NTFY_TOKEN = os.environ.get("NTFY_TOKEN", "").strip()
WARN_LAYER = os.environ.get("WARN_LAYER", "dwd:Warnungen_Gemeinden_vereinigt")


# ══════════════════════════════════════════════════════════════════════════
# Einbindung
# ══════════════════════════════════════════════════════════════════════════
def init(server_module):
    global S
    S = server_module
    S.SETTING_KEYS.update({"rooms", "rules", "solar"})
    # Daten erweitern (Originalfunktion aufrufen, Ergebnis ergänzen)
    _wrap("fetch_weather", _weather_plus)
    _wrap("demo_weather", _demo_weather_plus)
    _wrap("fetch_history", _history_plus)
    _wrap("demo_history", _demo_history_plus)
    _wrap("chronicle_from_days", _chronicle_plus)
    _wrap("demo_chronicle", _demo_chronicle_plus)
    _wrap("room_data", _room_plus)
    _wrap("push_targets", _targets_plus)
    _wrap("push_send", _send_plus)
    # HTTP: Zugangsschutz und eigene Endpunkte vor dem bisherigen Routing
    H = S.Handler
    orig_get, orig_post, orig_send = H.do_GET, H.do_POST, H._send

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        if u.path != "/healthz" and not _token_ok(self, q):
            return _deny(self)
        self._cookie = q.get("token") if API_TOKEN and q.get("token") and _remote(self) else None
        try:
            if _get(self, u.path, q):
                return
        except Exception as e:
            return self._json({"error": str(e)[:200]}, 502)
        return orig_get(self)

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        if not _token_ok(self, q):
            return _deny(self)
        if u.path == "/api/ha/action":
            try:
                n = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(min(n, 1024)) or b"{}")
                return self._json(run_action(int(body.get("i", -1))))
            except Exception:
                return self._json({"ok": False, "error": "bad request"}, 400)
        return orig_post(self)

    def _send(self, code, body, ctype, cache="no-store"):
        if getattr(self, "_cookie", None):
            # Cookie über einen zusätzlichen Header mitschicken (Original-_send bleibt unverändert)
            self._pending_cookie = self._cookie
            self._cookie = None
        return orig_send(self, code, body, ctype, cache)

    def end_headers(self):
        c = getattr(self, "_pending_cookie", None)
        if c:
            self.send_header("Set-Cookie", "wm_token=%s; Max-Age=31536000; Path=/; HttpOnly; Secure; SameSite=Lax" % c)
            self._pending_cookie = None
        return S.BaseHTTPRequestHandler.end_headers(self)

    H.do_GET, H.do_POST, H._send, H.end_headers = do_GET, do_POST, _send, end_headers
    for fn in (accuracy_loop, co2_loop, rules_loop):
        threading.Thread(target=fn, daemon=True).start()
    print("App-Erweiterungen aktiv" + (" · Zugangsschutz an" if API_TOKEN else "") + (" · ntfy" if NTFY_URL else ""), flush=True)


def _wrap(name, plus):
    orig = getattr(S, name)

    def f(*a, **kw):
        return plus(orig, *a, **kw)
    setattr(S, name, f)


def _get(h, path, q):
    """Eigene GET-Endpunkte; True = beantwortet."""
    if path == "/api/ha/actions":
        h._json({"actions": actions_list()})
    elif path == "/api/accuracy":
        h._json(accuracy_data())
    elif path == "/api/room/stats":
        h._json(co2_stats())
    elif path == "/api/solar":
        h._json(solar_data(S.req_loc(q)))
    elif path == "/api/rules/state":
        h._json(rules_state())
    elif path == "/api/app":
        h._json(app_info())
    elif path in ("/api/app/apk", "/api/app/wear", "/app/wettermonitor.apk", "/app/wettermonitor-wear.apk"):
        f = app_dir() / ("wettermonitor-wear.apk" if "wear" in path else "wettermonitor.apk")
        if not f.is_file():
            h._send(404, b"not found", "text/plain")
        else:
            h._send(200, f.read_bytes(), "application/vnd.android.package-archive", "no-cache")
    elif path == "/api/radar/warn":
        la, _, lo = q.get("loc", "").partition(",")
        loc = S.req_loc({"lat": la, "lon": lo}) if la and lo else S.load_config()
        png = warn_png(loc)
        if png is None:
            h._send(404, b"no layer", "text/plain", "max-age=60")
        else:
            h._send(200, png, "image/png", "max-age=300")
    else:
        return False
    return True


# ══════════════════════════════════════════════════════════════════════════
# Zugangsschutz (API_TOKEN) – im Heimnetz nie nötig
# ══════════════════════════════════════════════════════════════════════════
def _remote(h):
    if h.headers.get("Cf-Connecting-Ip"):
        return True   # über Cloudflare-Tunnel – immer „von außen“
    ip = (h.headers.get("X-Forwarded-For") or "").split(",")[0].strip() or h.client_address[0]
    try:
        a = ipaddress.ip_address(ip)
        return not (a.is_private or a.is_loopback or a.is_link_local)
    except ValueError:
        return True


def _token_ok(h, q):
    if not API_TOKEN or not _remote(h):
        return True
    auth = h.headers.get("Authorization", "")
    cand = [auth[7:] if auth.startswith("Bearer ") else "", h.headers.get("X-Token", ""), q.get("token", "")]
    for part in (h.headers.get("Cookie") or "").split(";"):
        k, _, v = part.strip().partition("=")
        if k == "wm_token":
            cand.append(v)
    return any(c and hmac.compare_digest(c, API_TOKEN) for c in cand)


def _deny(h):
    body = json.dumps({"error": "Zugang verweigert – Token fehlt oder ist falsch."}).encode("utf-8")
    h.send_response(401)
    h.send_header("Content-Type", "application/json; charset=utf-8")
    h.send_header("Content-Length", str(len(body)))
    S.BaseHTTPRequestHandler.end_headers(h)
    h.wfile.write(body)


# ══════════════════════════════════════════════════════════════════════════
# Zusätzliche Wetterdaten: Luftdruck, Verdunstung, Heizgradtage, weitere Räume
# ══════════════════════════════════════════════════════════════════════════
def _om(loc, params):
    q = {"latitude": f"{loc['lat']:.4f}", "longitude": f"{loc['lon']:.4f}", "timezone": "auto", **params}
    return json.loads(S.http_get("https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(q))[0])


def _weather_plus(orig, loc):
    w = orig(loc)
    try:
        d = S.cached(("wplus", round(loc["lat"], 3), round(loc["lon"], 3)), 600,
                     lambda: _om(loc, {"current": "pressure_msl", "hourly": "pressure_msl", "daily": "et0_fao_evapotranspiration", "forecast_days": "10"}))
        w["current"]["pressure"] = (d.get("current") or {}).get("pressure_msl")
        pm = dict(zip(d["hourly"]["time"], d["hourly"]["pressure_msl"]))
        w["hourly"]["pres"] = [pm.get(t) for t in w["hourly"]["time"]]
        em = dict(zip(d["daily"]["time"], d["daily"]["et0_fao_evapotranspiration"]))
        for day in w["daily"]:
            day["et0"] = em.get(day["date"])
    except Exception:
        pass
    return w


def _demo_weather_plus(orig, loc):
    w = orig(loc)
    H = w["hourly"]
    H["pres"] = [round(1012 - 9 * math.sin(k / 30.0) + 2 * math.sin(k / 7.0), 1) for k in range(len(H["time"]))]
    w["current"]["pressure"] = 1006.4
    for i, day in enumerate(w["daily"]):
        day["et0"] = [1.1, 1.4, 2.2, 0.8, 1.6, 0.9, 2.4, 0.6, 1.0, 1.3][i % 10]
    return w


def _history_plus(orig, loc):
    hst = orig(loc)
    try:
        d = S.cached(("hplus", round(loc["lat"], 2), round(loc["lon"], 2)), 1800,
                     lambda: _om(loc, {"daily": "et0_fao_evapotranspiration", "past_days": "7", "forecast_days": "1"}))
        em = dict(zip(d["daily"]["time"], d["daily"]["et0_fao_evapotranspiration"]))
        for day in hst["days"]:
            day["et0"] = em.get(day["date"])
    except Exception:
        pass
    return hst


def _demo_history_plus(orig, loc):
    hst = orig(loc)
    for i, day in enumerate(hst["days"]):
        day["et0"] = [2.1, 1.3, 0.9, 1.8, 2.6, 1.5, 1.0, 1.2][i % 8]
    return hst


def _chronicle_plus(orig, times, tmax, tmin, rain, end):
    out = orig(times, tmax, tmin, rain, end)
    if out is None:
        return out
    # Heizgradtage (Gradtagzahl G20/15): je Tag mit Mitteltemperatur < 15 °C zählt (20 − Mittel) – je Monat
    hdd = {}
    for i, t in enumerate(times):
        if tmax[i] is None or tmin[i] is None:
            continue
        tm = (tmax[i] + tmin[i]) / 2
        if tm < 15:
            y, m = int(t[:4]), int(t[5:7])
            hdd[(y, m)] = hdd.get((y, m), 0.0) + (20 - tm)

    def month_avg(m):
        vals = [v for (y, mm), v in hdd.items() if mm == m and y < end.year]
        return round(sum(vals) / len(vals)) if vals else None
    out["hdd"] = {"year": end.year, "until": end.isoformat(),
                  "cur": [round(hdd[(end.year, m)]) if (end.year, m) in hdd else None for m in range(1, 13)],
                  "prev": [round(hdd[(end.year - 1, m)]) if (end.year - 1, m) in hdd else None for m in range(1, 13)],
                  "avg": [month_avg(m) for m in range(1, 13)]}
    return out


def _demo_chronicle_plus(orig, loc):
    out = orig(loc)
    end = datetime.fromisoformat(out["end"]).date()
    out["hdd"] = {"year": end.year, "until": end.isoformat(),
                  "cur": ([520, 455, 370, 210, 80, 12, 0, 0, 35, 120, 300, 450][:end.month] + [None] * 12)[:12],
                  "prev": [560, 470, 410, 260, 95, 20, 0, 5, 60, 190, 340, 470],
                  "avg": [545, 480, 405, 255, 110, 30, 5, 8, 70, 200, 350, 490]}
    return out


def _room_plus(orig):
    out = orig()
    extra = S.get_settings()["s"].get("rooms")
    out["rooms"] = []
    if not out.get("on") or not isinstance(extra, list):
        return out
    for k, r in enumerate(extra[:6]):
        if not isinstance(r, dict):
            continue
        cfg = {"name": str(r.get("name") or f"Raum {k + 3}")[:30], "co2": str(r.get("co2") or ""), "hum": str(r.get("hum") or ""),
               "temp": str(r.get("temp") or ""), "win": str(r.get("win") or ""), "winInv": bool(r.get("winInv"))}
        if not (cfg["co2"] or cfg["hum"] or cfg["temp"] or cfg["win"]):
            continue
        try:
            out["rooms"].append({"name": cfg["name"], **S._room_block(cfg, 61.0 + 23 * k)})
        except Exception as e:
            out["rooms"].append({"name": cfg["name"], "co2": None, "error": str(e)[:80]})
    return out


# ══════════════════════════════════════════════════════════════════════════
# ntfy als weiteres Push-Ziel
# ══════════════════════════════════════════════════════════════════════════
def _targets_plus(orig):
    t = orig()
    t["ntfy"] = bool(NTFY_URL.startswith("http") and NTFY_URL.count("/") >= 3)
    return t


def _send_plus(orig, title, text):
    res = orig(title, text)
    if NTFY_URL.startswith("http") and NTFY_URL.count("/") >= 3:
        try:
            base, _, topic = NTFY_URL.rpartition("/")
            prio = 4 if any(k in title for k in ("Warnung", "Fenster", "Raumluft")) else 3
            body = json.dumps({"topic": topic, "title": title, "message": text, "priority": prio, "tags": ["partly_sunny"]}).encode("utf-8")
            hdr = {"Content-Type": "application/json", "User-Agent": S.UA}
            if NTFY_TOKEN:
                hdr["Authorization"] = "Bearer " + NTFY_TOKEN
            with urllib.request.urlopen(urllib.request.Request(base, data=body, method="POST", headers=hdr), timeout=10, context=S._SSL) as r:
                r.read()
            res["ntfy"] = True
        except Exception:
            res["ntfy"] = False
    return res


# ══════════════════════════════════════════════════════════════════════════
# Freigegebene Home-Assistant-Aktionen (HA_ACTIONS: "Name|domain.dienst|entity_id|Anlass", Komma-getrennt)
#   Anlass (optional): sturm, regen, frost, hitze, co2, warnung – dann schlägt die App die Aktion passend vor.
# ══════════════════════════════════════════════════════════════════════════
def _parse_actions():
    out = []
    for part in os.environ.get("HA_ACTIONS", "").split(","):
        f = [x.strip() for x in part.split("|")]
        if len(f) >= 3 and f[0] and re.fullmatch(r"[a-z_]+\.[a-z_]+", f[1]) and f[2]:
            out.append({"name": f[0][:40], "service": f[1], "entity": f[2], "when": (f[3] if len(f) > 3 else "").lower()})
    return out


HA_ACTIONS = _parse_actions()
DEMO_ACTIONS = [{"name": "Rollläden runter", "service": "cover.close_cover", "entity": "cover.demo", "when": "sturm"},
                {"name": "Lüfter an", "service": "switch.turn_on", "entity": "switch.demo_luefter", "when": "co2"},
                {"name": "Markise einfahren", "service": "cover.close_cover", "entity": "cover.demo_markise", "when": "regen"}]


def _actions():
    return DEMO_ACTIONS if S.DEMO else HA_ACTIONS


def actions_list():
    return [{"i": i, "name": a["name"], "when": a["when"]} for i, a in enumerate(_actions())]


def run_action(i):
    src = _actions()
    if not (0 <= i < len(src)):
        return {"ok": False, "error": "Unbekannte Aktion"}
    if S.DEMO:
        return {"ok": True, "demo": True}
    if not S.HA_URL or not S.HA_TOKEN:
        return {"ok": False, "error": "HA_URL / HA_TOKEN nicht gesetzt"}
    a = src[i]
    domain, service = a["service"].split(".", 1)
    try:
        S._ha_post("/api/services/%s/%s" % (domain, service), {"entity_id": a["entity"]})
        return {"ok": True}
    except Exception as e:
        return {"ok": False, "error": "Home Assistant: " + str(e)[:100]}


# ══════════════════════════════════════════════════════════════════════════
# Kleine JSON-Dateien im Datenordner
# ══════════════════════════════════════════════════════════════════════════
_file_lock = threading.Lock()


def _load(name):
    try:
        return json.loads((S.DATA_DIR / name).read_text("utf-8"))
    except Exception:
        return {}


def _save(name, data):
    S.DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = S.DATA_DIR / (name + ".tmp")
    tmp.write_text(json.dumps(data), "utf-8")
    tmp.replace(S.DATA_DIR / name)


def _main_weather():
    loc = S.load_config()
    return loc, (S.demo_weather(loc) if S.DEMO else S.cached(("weather", round(loc["lat"], 3), round(loc["lon"], 3)), 600, lambda: S.fetch_weather(loc)))


# ══════════════════════════════════════════════════════════════════════════
# Treffsicherheit: stündlich Messwert (erster HA-Temperatursensor) gegen Vorhersage
# ══════════════════════════════════════════════════════════════════════════
def accuracy_loop():
    time.sleep(90)
    while True:
        try:
            if S.HA_URL and S.HA_TOKEN and not S.DEMO:
                ha = S.cached(("ha", tuple(S.ha_sensors())), 30, S.fetch_ha)
                s = next((x for x in ha["sensors"] if x.get("device_class") == "temperature" and x.get("value") is not None), None)
                if s:
                    _, w = _main_weather()
                    key = w["current"]["time"][:13]
                    try:
                        fc = w["hourly"]["temp"][w["hourly"]["time"].index(key + ":00")]
                    except ValueError:
                        fc = None
                    if fc is not None:
                        with _file_lock:
                            d = _load("accuracy.json")
                            d[key] = [round(s["value"], 2), round(fc, 2)]
                            cut = (datetime.now() - timedelta(days=60)).strftime("%Y-%m-%dT%H")
                            _save("accuracy.json", {k: v for k, v in d.items() if k >= cut})
        except Exception:
            pass
        time.sleep(600)


def accuracy_data():
    if S.DEMO:
        today = datetime.now().date()
        return {"days": [{"date": (today - timedelta(days=k)).isoformat(), "mae": round(0.7 + 0.6 * abs(math.sin(k * 1.7)), 2),
                          "bias": round(0.4 * math.sin(k / 3.0) + 0.3, 2), "n": 24} for k in range(20, 0, -1)]}
    with _file_lock:
        d = _load("accuracy.json")
    days = {}
    for k, (m, f) in d.items():
        days.setdefault(k[:10], []).append(m - f)
    return {"days": [{"date": day, "mae": round(sum(abs(x) for x in v) / len(v), 2), "bias": round(sum(v) / len(v), 2), "n": len(v)}
                     for day, v in sorted(days.items()) if len(v) >= 6]}


# ══════════════════════════════════════════════════════════════════════════
# CO₂-Muster: alle 10 Minuten in Stundenkörbe (28 Tage)
# ══════════════════════════════════════════════════════════════════════════
def co2_loop():
    time.sleep(120)
    while True:
        try:
            if not S.DEMO and S.HA_URL and S.HA_TOKEN:
                rd = S.room_data()
                v = (rd.get("co2") or {}).get("value")
                if rd.get("on") and v is not None:
                    key = datetime.now().strftime("%Y-%m-%dT%H")
                    with _file_lock:
                        d = _load("co2_hours.json")
                        s = d.get(key, [0.0, 0])
                        d[key] = [s[0] + float(v), s[1] + 1]
                        cut = (datetime.now() - timedelta(days=28)).strftime("%Y-%m-%dT%H")
                        _save("co2_hours.json", {k: x for k, x in d.items() if k >= cut})
        except Exception:
            pass
        time.sleep(600)


def co2_stats():
    if S.DEMO:
        def val(wd, h):
            base = 620 + 380 * math.exp(-((h - 15) / 2.6) ** 2) + 520 * math.exp(-((h - 22) / 1.8) ** 2) + (120 if wd >= 5 else 0)
            return round(base + 40 * math.sin(wd + h))
        grid = [[val(wd, h) for h in range(24)] for wd in range(7)]
        return {"days": 21, "hours": [round(sum(grid[wd][h] for wd in range(7)) / 7) for h in range(24)], "grid": grid}
    with _file_lock:
        d = _load("co2_hours.json")
    sums = [[[0.0, 0] for _ in range(24)] for _ in range(7)]
    days = set()
    for k, (s, n) in d.items():
        try:
            dt = datetime.strptime(k, "%Y-%m-%dT%H")
        except ValueError:
            continue
        if n:
            c = sums[dt.weekday()][dt.hour]
            c[0] += s / n
            c[1] += 1
            days.add(k[:10])
    grid = [[round(c[0] / c[1]) if c[1] else None for c in row] for row in sums]
    hours = []
    for h in range(24):
        vals = [sums[wd][h] for wd in range(7) if sums[wd][h][1]]
        hours.append(round(sum(c[0] for c in vals) / sum(c[1] for c in vals)) if vals else None)
    return {"days": len(days), "hours": hours, "grid": grid}


# ══════════════════════════════════════════════════════════════════════════
# Automationen (Einstellung "rules"): „Wenn … dann Aktion/Push“, jede Minute geprüft
#   {"name", "on", "kind", "op" (">"/"<"), "value", "action" (Index in HA_ACTIONS, −1 = keine), "push", "cooldown" (Min.)}
#   kind: co2, out_temp, gust (nächste 3 h), rain_in (Min.), win_open (Min.), warn (Stufe)
# ══════════════════════════════════════════════════════════════════════════
RULE_KINDS = ("co2", "out_temp", "gust", "rain_in", "win_open", "warn")
_rule_state = {}


def _rule_values():
    loc, w = _main_weather()
    cu, H = w["current"], w["hourly"]
    try:
        i0 = H["time"].index(cu["time"][:13] + ":00")
    except ValueError:
        i0 = 0
    vals = {"out_temp": cu.get("temp"), "gust": max([g for g in H["gust"][i0:i0 + 3] if g is not None] or [0])}
    rain_in = None
    mn = w.get("minutely") or {}
    for tt, pp in zip(mn.get("time") or [], mn.get("precip") or []):
        if (pp or 0) >= 0.1 and tt >= cu["time"][:16]:
            rain_in = max(0, int((datetime.fromisoformat(tt) - datetime.fromisoformat(cu["time"][:16])).total_seconds() // 60))
            break
    vals["rain_in"] = rain_in
    try:
        rd = S.room_data()
        vals["co2"] = (rd.get("co2") or {}).get("value")
        win = rd.get("win") or {}
        vals["win_open"] = ((time.time() - datetime.fromisoformat(win["since"].replace("Z", "+00:00")).timestamp()) / 60
                            if win.get("open") and win.get("since") else (0 if win else None))
    except Exception:
        vals["co2"], vals["win_open"] = None, None
    try:
        al = S.demo_alerts() if S.DEMO else S.cached(("alerts", round(loc["lat"], 3), round(loc["lon"], 3)), 300, lambda: S.fetch_alerts(loc))
        vals["warn"] = max([a["level"] for a in al["alerts"]] or [0])
    except Exception:
        vals["warn"] = None
    return vals


def rules_tick():
    rules = S.get_settings()["s"].get("rules")
    if not isinstance(rules, list) or not rules:
        return
    vals = _rule_values()
    now = time.time()
    for i, r in enumerate(rules[:20]):
        if not isinstance(r, dict) or not r.get("on", True) or r.get("kind") not in RULE_KINDS:
            continue
        v = vals.get(r["kind"])
        try:
            lim = float(r.get("value"))
        except (TypeError, ValueError):
            continue
        ok = v is not None and (v > lim if r.get("op", ">") == ">" else v < lim)
        st = _rule_state.setdefault(i, {"active": False, "last": 0})
        cool = max(1, int(r.get("cooldown", 60))) * 60
        if ok and not st["active"] and now - st["last"] >= cool:
            st["last"] = now
            act = int(r.get("action", -1))
            res = run_action(act) if act >= 0 else {"ok": True}
            if r.get("push"):
                S.push_send("Automation: " + str(r.get("name", "Regel"))[:40],
                            "%s – Messwert %s%s" % ("Aktion ausgeführt" if res.get("ok") and act >= 0 else "Bedingung erfüllt", round(v, 1),
                                                    "" if res.get("ok") else " (Fehler: %s)" % res.get("error")))
        st["active"] = ok


def rules_loop():
    time.sleep(75)
    while True:
        try:
            rules_tick()
        except Exception:
            pass
        time.sleep(60)


def rules_state():
    return {"values": _rule_values(), "state": {str(k): {"active": v["active"], "last": int(v["last"]) or None} for k, v in _rule_state.items()}}


# ══════════════════════════════════════════════════════════════════════════
# Solar-Prognose (Einstellung "solar": kwp, tilt, az [0 = Süd, −90 = Ost, 90 = West], eff)
# ══════════════════════════════════════════════════════════════════════════
def solar_cfg():
    s = S.get_settings()["s"].get("solar")
    s = s if isinstance(s, dict) else {}
    try:
        return {"kwp": max(0.1, min(50.0, float(s.get("kwp", 0) or 0))), "tilt": max(0, min(90, int(s.get("tilt", 30)))),
                "az": max(-180, min(180, int(s.get("az", 0)))), "eff": max(0.5, min(1.0, float(s.get("eff", 0.85))))} if s.get("kwp") else None
    except (TypeError, ValueError):
        return None


def _solar_from(times, gti, cfg):
    hours = [{"t": t, "kw": round(cfg["kwp"] * (g or 0) / 1000 * cfg["eff"], 2)} for t, g in zip(times, gti)]
    days = {}
    for h in hours:
        days[h["t"][:10]] = days.get(h["t"][:10], 0) + h["kw"]
    keys = sorted(days)
    best = None
    today = [h for h in hours if h["t"][:10] == (keys[0] if keys else "")]
    for i in range(max(0, len(today) - 2)):
        s = sum(h["kw"] for h in today[i:i + 3])
        if best is None or s > best[0]:
            best = (s, today[i]["t"][11:13], today[i + 2]["t"][11:13])
    return {"cfg": cfg, "hours": hours, "today": round(days.get(keys[0], 0), 1) if keys else 0,
            "tomorrow": round(days.get(keys[1], 0), 1) if len(keys) > 1 else 0,
            "best": {"from": int(best[1]), "to": int(best[2]) + 1} if best and best[0] > 0.3 else None}


def solar_data(loc):
    cfg = solar_cfg()
    if not cfg:
        return {"configured": False}
    if S.DEMO:
        base = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        times = [(base + timedelta(hours=k)).strftime("%Y-%m-%dT%H:%M") for k in range(48)]
        gti = [max(0.0, 780 * math.sin((k % 24 - 7) / 12 * math.pi)) * (0.55 if k >= 24 else 1) for k in range(48)]
        return {"configured": True, **_solar_from(times, gti, cfg)}

    def fetch():
        d = _om(loc, {"hourly": "global_tilted_irradiance", "tilt": cfg["tilt"], "azimuth": cfg["az"], "forecast_days": "2"})["hourly"]
        return _solar_from(d["time"], d["global_tilted_irradiance"], cfg)
    return {"configured": True, **S.cached(("solar", round(loc["lat"], 2), round(loc["lon"], 2), tuple(cfg.values())), 1800, fetch)}


# ══════════════════════════════════════════════════════════════════════════
# Warngebiete als Kartenebene (DWD-WMS, gleicher Ausschnitt wie das Radar)
# ══════════════════════════════════════════════════════════════════════════
def warn_png(loc):
    key = ("warn", round(loc["lat"], 3), round(loc["lon"], 3), int(time.time() // 300))
    with S._lock:
        hit = S._img_cache.get(key)
    if hit:
        return hit[1]
    if S.DEMO:
        w, h = 250, 200
        rows = []
        for y in range(h):
            row = bytearray()
            for x in range(w):
                d1 = ((x - 170) / 60.0) ** 2 + ((y - 90) / 45.0) ** 2
                d2 = ((x - 70) / 40.0) ** 2 + ((y - 140) / 30.0) ** 2
                row += bytes((255, 140, 30, 150)) if d1 < 1 else bytes((255, 220, 60, 140)) if d2 < 1 else b"\x00\x00\x00\x00"
            rows.append(bytes(row))
        png = S._png(w, h, rows)
    else:
        params = {"SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "FORMAT": "image/png", "TRANSPARENT": "true",
                  "LAYERS": WARN_LAYER, "STYLES": "", "CRS": "EPSG:3857", "BBOX": ",".join(f"{v:.2f}" for v in S.radar_bbox(loc)),
                  "WIDTH": str(S.IMG_W // 2), "HEIGHT": str(S.IMG_H // 2)}
        with S._dwd_sem:
            data, _ = S.http_get(S.DWD_WMS + "?" + urllib.parse.urlencode(params), timeout=25, headers={"Referer": "https://www.dwd.de/"})
        if data[:4] != b"\x89PNG":
            return None
        png = data
    with S._lock:
        S._img_cache[key] = (time.time(), png)
    return png


# ══════════════════════════════════════════════════════════════════════════
# App-Updates: version.json + wettermonitor.apk im Ordner DATA_DIR/app
# ══════════════════════════════════════════════════════════════════════════
def app_dir():
    return S.DATA_DIR / "app"


def app_info():
    try:
        v = json.loads((app_dir() / "version.json").read_text("utf-8"))
        if (app_dir() / "wettermonitor.apk").is_file():
            return {"versionCode": int(v["versionCode"]), "versionName": str(v.get("versionName", "")), "notes": str(v.get("notes", ""))[:300],
                    "url": "/api/app/apk", "wear": (app_dir() / "wettermonitor-wear.apk").is_file()}
    except Exception:
        pass
    return {}
