"""Wettermonitor – Zusatzseiten (Zuhause, Smart Home, Info, Technik) und das gemeinsame Meldungssystem.

Wird von server.py eingebunden: hub.init(server_modul) startet die Überwachung (Fenster, Türklingel, Geräte fertig),
hub.handle_get / hub.handle_post beantworten die zusätzlichen /api-Routen.
"""
import json
import math
import os
import shutil
import socket
import threading
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone

S = None  # das server-Modul (wird in init() gesetzt)
WIFI_SSID = os.environ.get("WIFI_SSID", "")
WIFI_PASS = os.environ.get("WIFI_PASS", "")
WIFI_AUTH = os.environ.get("WIFI_AUTH", "WPA")  # WPA | WEP | nopass
DOCKER_SOCK = os.environ.get("DOCKER_SOCK", "/var/run/docker.sock")
CAL_ENV = [(p.split("|")[0].strip(), (p.split("|") + [""])[1].strip()) for p in os.environ.get("CAL_URLS", "").split(",") if "|" in p]
NET_ENV = os.environ.get("NET_HOSTS", "")  # "Router|192.168.178.1:80,Internet|1.1.1.1:443"
DEFAULT_FEEDS = [("Tagesschau", "https://www.tagesschau.de/index~rss2.xml")]


def init(server_module):
    global S
    S = server_module
    threading.Thread(target=watch_loop, daemon=True).start()


def _tz():
    try:
        from zoneinfo import ZoneInfo
        return ZoneInfo(os.environ.get("TZ", "Europe/Berlin"))
    except Exception:
        return timezone(timedelta(hours=2))


def _settings():
    return S.get_settings()["s"]


def _sub(key, default):
    v = _settings().get(key)
    return v if isinstance(v, type(default)) else default


def _ha_ok():
    return bool(S.HA_URL and S.HA_TOKEN)


# ──────────────────────────────────────────────────────────────────────────
# Meldungen (Popups oben auf jeder Seite)
# ──────────────────────────────────────────────────────────────────────────
_nlock = threading.Lock()
_notices = []
_nseq = 0


def add_notice(kind, title, text="", color="#7cc4ff", img=None, sec=8, say=None):
    global _nseq
    with _nlock:
        _nseq += 1
        _notices.append({"id": _nseq, "ts": int(time.time()), "kind": kind, "title": title[:80], "text": text[:200], "color": color,
                         "img": img, "sec": sec, "say": say})
        del _notices[:-60]
        return _nseq


def notices_after(after):
    with _nlock:
        items = [n for n in _notices if n["id"] > after]
        return {"latest": _nseq, "items": items, "voice": bool((_settings().get("voice") or {}).get("on"))}


# ──────────────────────────────────────────────────────────────────────────
# Überwachung: Fenster, Türklingel, Geräte fertig (alle 3 Sekunden)
# ──────────────────────────────────────────────────────────────────────────
def _hhmm():
    return datetime.now(_tz()).strftime("%H:%M")


def _push(title, text, key):
    try:
        cfg = S.push_cfg()
        if cfg["on"] and cfg.get(key) and any(S.push_targets().values()):
            S.push_send(title, text)
    except Exception:
        pass


def _window_states():
    out = []
    for k, cfg in ((0, S.room_cfg()), (1, S.room2_cfg())):
        if not cfg["on"] or not cfg.get("win"):
            continue
        try:
            w = S.demo_room(cfg)["win"] if S.DEMO else (S._ha_window(cfg["win"], bool(cfg.get("winInv"))) if _ha_ok() else None)
        except Exception:
            w = None
        if w is not None:
            out.append((k, cfg["name"], w.get("open"), cfg.get("winNote", True)))
    return out


def _watch(mem):
    two = S.room2_cfg()["on"]
    for k, name, is_open, note in _window_states():
        key = "win%d" % k
        prev = mem.get(key)
        if is_open is not None:
            mem[key] = is_open
        if prev is None or is_open is None or prev == is_open or not note:
            continue
        title = "Fenster geöffnet" if is_open else "Fenster geschlossen"
        text = ("%s · %s Uhr" % (name, _hhmm())) if two else "%s Uhr" % _hhmm()
        add_notice("window-open" if is_open else "window-closed", title, text, "#7cc4ff" if is_open else "#5ee2c4", sec=7, say=title)
        _push(title, text, "windowChange")
    if S.DEMO or not _ha_ok():
        return
    smart = _sub("smart", {})
    door = str(smart.get("doorbell") or "")
    if door:
        try:
            st = S._ha_get("/api/states/" + door)
            cur = str(st.get("state"))
            prev = mem.get("door")
            mem["door"] = cur
            ring = prev is not None and cur != prev and cur not in ("unavailable", "unknown") and (door.startswith("event.") or cur == "on")
            if ring:
                cam = str(smart.get("camera") or "")
                add_notice("door", "Es klingelt", "Haustür · %s Uhr" % _hhmm(), "#ffb36b",
                           img=("/api/camera?t=%d" % int(time.time())) if cam else None, sec=20, say="Es klingelt an der Tür")
                _push("Es klingelt", "An der Tür hat jemand geklingelt (%s Uhr)." % _hhmm(), "door")
        except Exception:
            pass
    for ap in (smart.get("appliances") or [])[:4]:
        try:
            eid, name, watt = str(ap.get("id")), str(ap.get("name") or "Gerät")[:30], float(ap.get("watt") or 10)
            st = S._ha_get("/api/states/" + eid)
            v = float(st["state"]) if S._isnum(st.get("state")) else None
            if v is None:
                continue
            m = mem.setdefault("ap:" + eid, {"run": False, "above": None, "below": None})
            now = time.time()
            if v > watt:
                m["below"] = None
                m["above"] = m["above"] or now
                if not m["run"] and now - m["above"] >= 120:
                    m["run"] = True
            else:
                m["above"] = None
                m["below"] = m["below"] or now
                if m["run"] and now - m["below"] >= 180:
                    m["run"] = False
                    add_notice("done", "%s ist fertig" % name, "%s Uhr" % _hhmm(), "#8be28b", sec=15, say="%s ist fertig" % name)
                    _push("%s ist fertig" % name, "Fertig seit %s Uhr." % _hhmm(), "appliance")
            mem["run:" + eid] = (m["run"], m["above"])
        except Exception:
            pass


def watch_loop():
    mem = {}
    time.sleep(2)
    while True:
        try:
            _watch(mem)
        except Exception:
            pass
        time.sleep(3)


# ──────────────────────────────────────────────────────────────────────────
# Listen (Einkauf, To-do) und Pinnwand
# ──────────────────────────────────────────────────────────────────────────
_flock = threading.Lock()


def _jpath(name):
    return S.DATA_DIR / name


def _jload(name, default):
    try:
        return json.loads(_jpath(name).read_text("utf-8"))
    except Exception:
        return default


def _jsave(name, data):
    S.DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = S.DATA_DIR / (name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False), "utf-8")
    tmp.replace(_jpath(name))


LIST_NAMES = ("einkauf", "todo")


def lists_get():
    d = _jload("lists.json", {})
    return {n: d.get(n, []) for n in LIST_NAMES}


def lists_act(body):
    name, act = str(body.get("list", "")), str(body.get("action", ""))
    if name not in LIST_NAMES:
        raise ValueError("list")
    with _flock:
        d = _jload("lists.json", {})
        items = d.setdefault(name, [])
        if act == "add":
            t = str(body.get("text", "")).strip()[:80]
            if t and not any(i["t"].lower() == t.lower() and not i["done"] for i in items) and len(items) < 60:
                items.append({"id": int(time.time() * 1000), "t": t, "done": False})
        elif act == "toggle":
            for i in items:
                if i["id"] == body.get("id"):
                    i["done"] = not i["done"]
        elif act == "del":
            d[name] = [i for i in items if i["id"] != body.get("id")]
        elif act == "clear":
            d[name] = [i for i in items if not i["done"]]
        _jsave("lists.json", d)
    return lists_get()


def notes_get():
    return _jload("notes.json", [])[-12:]


def notes_act(body):
    act = str(body.get("action", ""))
    with _flock:
        items = _jload("notes.json", [])
        if act == "add":
            t = str(body.get("text", "")).strip()[:200]
            if t:
                items.append({"id": int(time.time() * 1000), "t": t, "ts": int(time.time())})
                add_notice("note", "Neue Nachricht", t, "#ffd23f", sec=15, say="Neue Nachricht. " + t)
        elif act == "del":
            items = [i for i in items if i["id"] != body.get("id")]
        _jsave("notes.json", items[-30:])
    return notes_get()


# ──────────────────────────────────────────────────────────────────────────
# Kalender (iCal-Links)
# ──────────────────────────────────────────────────────────────────────────
def _unfold(text):
    out = []
    for ln in text.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        if ln[:1] in (" ", "\t") and out:
            out[-1] += ln[1:]
        else:
            out.append(ln)
    return out


def _prop(line):
    head, _, val = line.partition(":")
    parts = head.split(";")
    params = {}
    for p in parts[1:]:
        k, _, v = p.partition("=")
        params[k.upper()] = v.strip('"')
    return parts[0].upper(), params, val


def _dt(val, params, tz):
    """-> (datetime|date, allday)"""
    val = val.strip()
    if len(val) == 8 and "T" not in val:
        return datetime.strptime(val, "%Y%m%d").date(), True
    z = val.endswith("Z")
    d = datetime.strptime(val.rstrip("Z"), "%Y%m%dT%H%M%S")
    if z:
        return d.replace(tzinfo=timezone.utc).astimezone(tz), False
    tzid = params.get("TZID")
    if tzid:
        try:
            from zoneinfo import ZoneInfo
            return d.replace(tzinfo=ZoneInfo(tzid)).astimezone(tz), False
        except Exception:
            pass
    return d.replace(tzinfo=tz), False


def parse_ics(text, start, end, tz, label=""):
    """Liefert Termine, die zwischen start und end (aware datetimes) liegen. Unterstützt einfache Wiederholungen."""
    events, cur = [], None
    for ln in _unfold(text):
        if ln == "BEGIN:VEVENT":
            cur = {"EXDATE": []}
        elif ln == "END:VEVENT" and cur is not None:
            events.append(cur)
            cur = None
        elif cur is not None and ":" in ln:
            k, params, v = _prop(ln)
            if k == "EXDATE":
                cur["EXDATE"] += [(x, params) for x in v.split(",")]
            elif k in ("SUMMARY", "DTSTART", "DTEND", "RRULE", "UID", "RECURRENCE-ID", "DURATION"):
                cur[k] = (v, params)
    overrides = set()
    for e in events:
        if "RECURRENCE-ID" in e and "UID" in e:
            try:
                overrides.add((e["UID"][0], _dt(*e["RECURRENCE-ID"], tz)[0]))
            except Exception:
                pass
    out = []
    for e in events:
        try:
            if "DTSTART" not in e:
                continue
            s, allday = _dt(*e["DTSTART"], tz)
            if "DTEND" in e:
                en, _ = _dt(*e["DTEND"], tz)
            else:
                en = s + (timedelta(days=1) if allday else timedelta(0))
            length = en - s
            title = (e.get("SUMMARY", ("(ohne Titel)", {}))[0]).replace("\\,", ",").replace("\\n", " ").replace("\\;", ";")
            starts = [s]
            if "RRULE" in e and "RECURRENCE-ID" not in e:
                starts = _expand(s, allday, e["RRULE"][0], end, tz)
                ex = set()
                for x, p in e["EXDATE"]:
                    try:
                        ex.add(_dt(x, p, tz)[0])
                    except Exception:
                        pass
                starts = [x for x in starts if x not in ex and (e.get("UID", ("", {}))[0], x) not in overrides]
            for st in starts:
                if allday:
                    sdt = datetime.combine(st, datetime.min.time(), tz)
                    edt = sdt + length
                else:
                    sdt, edt = st, st + length
                if edt > start and sdt < end and (not allday or edt > start):
                    out.append({"start": sdt.isoformat(), "end": edt.isoformat(), "allday": allday, "title": title, "label": label})
        except Exception:
            continue
    out.sort(key=lambda x: (x["start"]))
    return out


_DAYS = {"MO": 0, "TU": 1, "WE": 2, "TH": 3, "FR": 4, "SA": 5, "SU": 6}


def _expand(s, allday, rule, end, tz):
    r = dict(p.split("=", 1) for p in rule.split(";") if "=" in p)
    freq, interval = r.get("FREQ", ""), max(1, int(r.get("INTERVAL", "1")))
    count = int(r["COUNT"]) if "COUNT" in r else None
    until = None
    if "UNTIL" in r:
        u, _ = _dt(r["UNTIL"], {}, tz)
        until = u if not isinstance(u, date) or isinstance(u, datetime) else datetime.combine(u, datetime.max.time(), tz)
    byday = [_DAYS[x[-2:]] for x in r.get("BYDAY", "").split(",") if x[-2:] in _DAYS]
    res, n, i = [], 0, 0
    base = s if not allday else datetime.combine(s, datetime.min.time(), tz)
    limit = end + timedelta(days=1)
    while i < 800:
        if freq == "DAILY":
            cands = [base + timedelta(days=i * interval)]
        elif freq == "WEEKLY":
            wk = base - timedelta(days=base.weekday()) + timedelta(weeks=i * interval)
            days = byday or [base.weekday()]
            cands = [wk.replace(hour=base.hour, minute=base.minute, second=base.second) + timedelta(days=d) for d in sorted(days)]
        elif freq == "MONTHLY":
            m = base.month - 1 + i * interval
            y, mo = base.year + m // 12, m % 12 + 1
            try:
                cands = [base.replace(year=y, month=mo)]
            except ValueError:
                cands = []
        elif freq == "YEARLY":
            try:
                cands = [base.replace(year=base.year + i * interval)]
            except ValueError:
                cands = []
        else:
            return [s]
        for c in cands:
            if c < base:
                continue
            if (until and c > until) or c > limit:
                return res
            n += 1
            if count and n > count:
                return res
            res.append(c.date() if allday else c)
        i += 1
    return res


def calendar_sources():
    out = list(CAL_ENV)
    for c in (_sub("home", {}).get("cal") or [])[:4]:
        if isinstance(c, dict) and str(c.get("url", "")).startswith("http"):
            out.append((str(c.get("label", "Kalender"))[:30], str(c["url"])))
    return out[:6]


def calendar_data():
    tz = _tz()
    now = datetime.now(tz)
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=8)
    if S.DEMO:
        return {"configured": True, "events": _demo_events(start)}
    src = calendar_sources()
    if not src:
        return {"configured": False, "events": []}
    ev, errs = [], []
    for label, url in src:
        try:
            body, _ = S.cached(("ics", url), 600, lambda u=url: S.http_get(u.replace("webcal://", "https://"), timeout=15))
            ev += parse_ics(body.decode("utf-8", "replace"), start, end, tz, label)
        except Exception as e:
            errs.append("%s: %s" % (label, str(e)[:60]))
    ev.sort(key=lambda x: x["start"])
    return {"configured": True, "events": ev[:60], "errors": errs}


def _demo_events(start):
    def ev(d, h, m, title, label="Familie", dur=60, allday=False):
        s = (start + timedelta(days=d)).replace(hour=h, minute=m)
        return {"start": s.isoformat(), "end": (s + timedelta(minutes=dur)).isoformat(), "allday": allday, "title": title, "label": label}
    return [ev(0, 0, 0, "Mülltonne: Gelbe Tonne", "Müll", 1440, True), ev(0, 17, 30, "Zahnarzt", "Familie", 45), ev(0, 20, 0, "Fußballtraining", "Sport", 90),
            ev(1, 9, 0, "Videocall Team", "Arbeit", 30), ev(1, 15, 0, "Elternabend", "Familie", 90), ev(3, 0, 0, "Geburtstag Oma", "Geburtstag", 1440, True),
            ev(4, 19, 30, "Kino", "Freizeit", 150), ev(6, 11, 0, "Brunch bei Anna", "Freizeit", 120)]


# ──────────────────────────────────────────────────────────────────────────
# Information: Nachrichten, Bundesliga, Strompreis
# ──────────────────────────────────────────────────────────────────────────
def _feed_list():
    custom = [(str(f.get("label", ""))[:24], str(f.get("url", ""))) for f in (_sub("info", {}).get("feeds") or [])[:4]
              if isinstance(f, dict) and str(f.get("url", "")).startswith("http")]
    return custom or DEFAULT_FEEDS


def parse_feed(xml_text, label):
    root = ET.fromstring(xml_text)
    items = []
    for it in root.iter("item"):
        items.append({"title": (it.findtext("title") or "").strip(), "link": (it.findtext("link") or "").strip(), "time": _rfc_time(it.findtext("pubDate")), "src": label})
    for it in root.iter("{http://www.w3.org/2005/Atom}entry"):
        ln = it.find("{http://www.w3.org/2005/Atom}link")
        items.append({"title": (it.findtext("{http://www.w3.org/2005/Atom}title") or "").strip(), "link": (ln.get("href") if ln is not None else ""),
                      "time": _iso_time(it.findtext("{http://www.w3.org/2005/Atom}updated")), "src": label})
    return [i for i in items if i["title"]]


def _rfc_time(s):
    try:
        from email.utils import parsedate_to_datetime
        return parsedate_to_datetime(s).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        return None


def _iso_time(s):
    try:
        return datetime.fromisoformat((s or "").replace("Z", "+00:00")).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        return None


def news_data():
    if S.DEMO:
        now = datetime.now(timezone.utc)
        t = lambda m: (now - timedelta(minutes=m)).strftime("%Y-%m-%dT%H:%M:%SZ")
        return {"items": [{"title": x, "link": "", "time": t(m), "src": "Demo-Nachrichten"} for x, m in [
            ("Neue Bahnstrecke eröffnet: Fahrzeit verkürzt sich um 25 Minuten", 12), ("Wetterdienst erwartet milden Herbst bis Ende Oktober", 35),
            ("Stadtrat beschließt Ausbau der Radwege", 58), ("Forscher entdecken neue Methode zur Batteriespeicherung", 95),
            ("Handwerkskammer: Fachkräfte weiter gesucht", 140), ("Kulturnacht lockt tausende Besucher in die Innenstadt", 190),
            ("Neue Studie: Mehr Menschen arbeiten im Homeoffice", 260), ("Sperrung der A40 am Wochenende angekündigt", 330)]]}
    items, errs = [], []
    for label, url in _feed_list():
        try:
            body, _ = S.cached(("feed", url), 600, lambda u=url: S.http_get(u, timeout=12))
            items += parse_feed(body.decode("utf-8", "replace"), label)[:12]
        except Exception as e:
            errs.append("%s: %s" % (label, str(e)[:60]))
    items.sort(key=lambda x: x["time"] or "", reverse=True)
    return {"items": items[:14], "errors": errs}


def football_data():
    cfg = _sub("info", {})
    league = "".join(ch for ch in str(cfg.get("league") or "bl1") if ch.isalnum())[:8] or "bl1"
    team = str(cfg.get("team") or "")
    if S.DEMO:
        base = datetime.now().replace(minute=30, second=0, microsecond=0)
        rows = [("Borussia Dortmund", "FC Bayern München", 2, 3, True, -2), ("RB Leipzig", "Bayer Leverkusen", 1, 1, True, -2), ("SC Freiburg", "VfL Wolfsburg", None, None, False, 1),
                ("Eintracht Frankfurt", "FC Schalke 04", None, None, False, 2), ("VfB Stuttgart", "1. FC Köln", None, None, False, 2)]
        return {"league": league, "team": team or "Borussia Dortmund", "matchday": 7, "matches": [
            {"t1": a, "t2": b, "g1": g1, "g2": g2, "done": d, "time": (base + timedelta(days=dd)).isoformat()} for a, b, g1, g2, d, dd in rows]}
    body, _ = S.cached(("football", league), 600, lambda: S.http_get("https://api.openligadb.de/getmatchdata/" + league, timeout=12))
    ms = []
    for m in json.loads(body):
        res = m.get("MatchResults") or []
        fin = next((r for r in res if r.get("ResultTypeID") == 2), res[-1] if res else None)
        ms.append({"t1": (m.get("Team1") or {}).get("TeamName", ""), "t2": (m.get("Team2") or {}).get("TeamName", ""),
                   "g1": fin.get("PointsTeam1") if fin else None, "g2": fin.get("PointsTeam2") if fin else None, "done": bool(m.get("MatchIsFinished")),
                   "time": m.get("MatchDateTime") or ""})
    ms.sort(key=lambda x: x["time"])
    return {"league": league, "team": team, "matchday": ((json.loads(body) or [{}])[0].get("Group") or {}).get("GroupOrderID"), "matches": ms}


def power_data():
    if S.DEMO:
        now = datetime.now().replace(minute=0, second=0, microsecond=0)
        pts = [{"start": (now + timedelta(hours=i)).strftime("%Y-%m-%dT%H:00"), "ct": round(26 + 9 * math.sin((now.hour + i - 7) / 24 * 2 * math.pi) - 6 * (1 if 11 <= (now.hour + i) % 24 <= 15 else 0), 1)} for i in range(0, 30)]
    else:
        body, _ = S.cached(("awattar",), 900, lambda: S.http_get("https://api.awattar.de/v1/marketdata", timeout=12))
        pts = []
        for d in json.loads(body).get("data", []):
            st = datetime.fromtimestamp(d["start_timestamp"] / 1000, _tz())
            pts.append({"start": st.strftime("%Y-%m-%dT%H:00"), "ct": round(d["marketprice"] / 10 * 1.19, 1)})   # EUR/MWh → ct/kWh brutto
    nowk = datetime.now(_tz()).strftime("%Y-%m-%dT%H:00")
    fut = [p for p in pts if p["start"] >= nowk][:24]
    best = None
    for i in range(len(fut) - 2):
        avg = sum(p["ct"] for p in fut[i:i + 3]) / 3
        if best is None or avg < best[0]:
            best = (avg, fut[i]["start"], fut[i + 2]["start"])
    cur = next((p for p in pts if p["start"] == nowk), None)
    return {"now": cur["ct"] if cur else None, "points": fut, "best": {"avg": round(best[0], 1), "from": best[1], "to": best[2]} if best else None,
            "note": "Börsenpreis inkl. 19 % MwSt., ohne Netzentgelte und Abgaben"}


# ──────────────────────────────────────────────────────────────────────────
# Technik: System, Netzwerk, Docker, WLAN
# ──────────────────────────────────────────────────────────────────────────
def system_data():
    out = {"uptime": int(time.time() - S._started)}
    try:
        out["load"] = [float(x) for x in open("/proc/loadavg").read().split()[:3]]
        out["cpus"] = os.cpu_count()
    except Exception:
        pass
    try:
        mi = {}
        for ln in open("/proc/meminfo"):
            k, _, v = ln.partition(":")
            mi[k] = int(v.split()[0]) * 1024
        out["mem"] = {"total": mi["MemTotal"], "avail": mi.get("MemAvailable", mi.get("MemFree", 0))}
    except Exception:
        pass
    try:
        out["host_uptime"] = int(float(open("/proc/uptime").read().split()[0]))
    except Exception:
        pass
    temps = []
    for i in range(6):
        try:
            temps.append(int(open("/sys/class/thermal/thermal_zone%d/temp" % i).read()) / 1000)
        except Exception:
            break
    if temps:
        out["temp"] = max(temps)
    disks = []
    for label, path in (("Daten", str(S.DATA_DIR)), ("System", "/")):
        try:
            u = shutil.disk_usage(path)
            disks.append({"label": label, "total": u.total, "used": u.used})
        except Exception:
            pass
    out["disks"] = disks
    return out


def _net_hosts():
    hs = []
    src = NET_ENV or ""
    for p in src.split(","):
        if "|" in p:
            lab, _, hp = p.partition("|")
            host, _, port = hp.strip().partition(":")
            hs.append((lab.strip(), host, int(port or 443)))
    for h in (_sub("tech", {}).get("hosts") or [])[:6]:
        if isinstance(h, dict) and h.get("host"):
            hs.append((str(h.get("label") or h["host"])[:24], str(h["host"])[:80], int(h.get("port") or 443)))
    if not hs:
        hs = [("Internet", "1.1.1.1", 443)]
        if S.HA_URL:
            u = urllib.parse.urlparse(S.HA_URL)
            hs.append(("Home Assistant", u.hostname, u.port or (443 if u.scheme == "https" else 80)))
    return hs[:8]


def _tcp(host, port, timeout=1.5):
    t0 = time.time()
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return round((time.time() - t0) * 1000)
    except Exception:
        return None


def net_data():
    if S.DEMO:
        return {"hosts": [{"label": "Internet", "host": "1.1.1.1", "ok": True, "ms": 14}, {"label": "Router", "host": "192.168.178.1", "ok": True, "ms": 2},
                          {"label": "Home Assistant", "host": "192.168.178.45", "ok": True, "ms": 4}, {"label": "Drucker", "host": "192.168.178.60", "ok": False, "ms": None}]}
    hs, res = _net_hosts(), {}

    def run(i, h):
        res[i] = _tcp(h[1], h[2])
    th = [threading.Thread(target=run, args=(i, h)) for i, h in enumerate(hs)]
    [t.start() for t in th]
    [t.join(3) for t in th]
    return {"hosts": [{"label": h[0], "host": h[1], "ok": res.get(i) is not None, "ms": res.get(i)} for i, h in enumerate(hs)]}


class _UnixConn(__import__("http.client", fromlist=["x"]).HTTPConnection):
    def __init__(self, path):
        super().__init__("localhost", timeout=4)
        self._p = path

    def connect(self):
        s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        s.settimeout(4)
        s.connect(self._p)
        self.sock = s


def docker_data():
    if S.DEMO:
        return {"available": True, "containers": [{"name": n, "image": i, "state": st, "status": s} for n, i, st, s in [
            ("wettermonitor", "wettermonitor:latest", "running", "Up 3 hours (healthy)"), ("homeassistant", "ghcr.io/home-assistant/home-assistant", "running", "Up 9 days"),
            ("pihole", "pihole/pihole", "running", "Up 9 days (healthy)"), ("nextcloud", "nextcloud:29", "running", "Up 2 days"), ("backup-job", "restic/restic", "exited", "Exited (0) 6 hours ago")]]}
    if not os.path.exists(DOCKER_SOCK):
        return {"available": False, "containers": []}
    try:
        c = _UnixConn(DOCKER_SOCK)
        c.request("GET", "/containers/json?all=1")
        data = json.loads(c.getresponse().read())
        c.close()
        return {"available": True, "containers": sorted([{"name": (d.get("Names") or ["?"])[0].lstrip("/"), "image": d.get("Image", ""), "state": d.get("State", ""), "status": d.get("Status", "")}
                                                         for d in data], key=lambda x: x["name"])[:20]}
    except Exception as e:
        return {"available": False, "containers": [], "error": str(e)[:80]}


def wifi_data():
    if S.DEMO and not WIFI_SSID:
        return {"configured": True, "ssid": "Gast-WLAN", "payload": "WIFI:T:WPA;S:Gast-WLAN;P:demo-passwort;;", "demo": True}
    if not WIFI_SSID:
        return {"configured": False}
    esc = lambda s: "".join("\\" + ch if ch in '\\;,:"' else ch for ch in s)
    pl = "WIFI:T:%s;S:%s;%s;" % (WIFI_AUTH, esc(WIFI_SSID), ("P:%s;" % esc(WIFI_PASS)) if WIFI_AUTH != "nopass" else "")
    return {"configured": True, "ssid": WIFI_SSID, "payload": pl}


# ──────────────────────────────────────────────────────────────────────────
# Smart Home (Home Assistant): Steuerung, Personen, Kamera, Musik
# ──────────────────────────────────────────────────────────────────────────
CTRL_DOMAINS = ("light", "switch", "input_boolean", "fan", "scene", "script", "cover", "climate")
CATALOG_DOMAINS = CTRL_DOMAINS + ("person", "camera", "media_player", "binary_sensor", "event", "sensor")


def catalog(domains):
    ds = [d for d in domains if d in CATALOG_DOMAINS]
    if S.DEMO:
        demo = {"light": [("light.wohnzimmer", "Wohnzimmer Licht"), ("light.kueche", "Küche Licht"), ("light.flur", "Flur")], "switch": [("switch.kaffeemaschine", "Kaffeemaschine"), ("switch.terrasse", "Terrasse")],
                "scene": [("scene.kino", "Kino"), ("scene.abend", "Abendlicht")], "script": [("script.alles_aus", "Alles aus")], "cover": [("cover.rollladen_wz", "Rollladen Wohnzimmer")],
                "climate": [("climate.wohnzimmer", "Thermostat Wohnzimmer")], "person": [("person.alex", "Alex"), ("person.kim", "Kim")], "camera": [("camera.haustuer", "Haustür")],
                "media_player": [("media_player.wohnzimmer", "Wohnzimmer Lautsprecher")], "binary_sensor": [("binary_sensor.klingel", "Türklingel")], "event": [], "sensor": [("sensor.waschmaschine_power", "Waschmaschine Leistung")]}
        return [{"id": i, "name": n, "domain": d} for d in ds for i, n in demo.get(d, [])]
    if not _ha_ok():
        return []
    rows = S.cached(("catalog",), 60, lambda: S._ha_get("/api/states"))
    out = []
    for st in rows:
        eid = st.get("entity_id", "")
        d = eid.split(".")[0]
        if d in ds:
            out.append({"id": eid, "name": (st.get("attributes") or {}).get("friendly_name") or eid, "domain": d})
    out.sort(key=lambda x: (x["domain"], x["name"].lower()))
    return out[:700]


def _state_of(eid):
    st = S._ha_get("/api/states/" + eid)
    return st.get("state"), st.get("attributes") or {}


def smart_data():
    cfg = _sub("smart", {})
    ctrl = [c for c in (cfg.get("controls") or []) if isinstance(c, dict)][:16]
    people = [c for c in (cfg.get("people") or []) if isinstance(c, dict)][:6]
    cam, media = str(cfg.get("camera") or ""), str(cfg.get("media") or "")
    apps = [a for a in (cfg.get("appliances") or []) if isinstance(a, dict)][:4]
    if S.DEMO:
        t = int(time.time() // 20)
        return {"configured": True, "controls": [
            {"id": "light.wohnzimmer", "label": "Wohnzimmer", "domain": "light", "state": "on" if t % 2 else "off"}, {"id": "light.kueche", "label": "Küche", "domain": "light", "state": "on"},
            {"id": "light.flur", "label": "Flur", "domain": "light", "state": "off"}, {"id": "switch.kaffeemaschine", "label": "Kaffeemaschine", "domain": "switch", "state": "off"},
            {"id": "scene.kino", "label": "Kino", "domain": "scene", "state": "scening"}, {"id": "script.alles_aus", "label": "Alles aus", "domain": "script", "state": "off"},
            {"id": "cover.rollladen_wz", "label": "Rollladen WZ", "domain": "cover", "state": "open", "position": 100},
            {"id": "climate.wohnzimmer", "label": "Wohnzimmer", "domain": "climate", "state": "heat", "current": 21.4, "target": 21.5}],
            "people": [{"id": "person.alex", "label": "Alex", "state": "home"}, {"id": "person.kim", "label": "Kim", "state": "not_home"}], "camera": True, "doorbell": True,
            "appliances": [{"id": "sensor.wm", "name": "Waschmaschine", "watt": 10, "value": 412.0}, {"id": "sensor.gs", "name": "Geschirrspüler", "watt": 10, "value": 1.2}],
            "media": {"id": "media_player.wohnzimmer", "state": "playing", "title": "Beispiel-Titel", "artist": "Beispiel-Künstler", "cover": None, "volume": 0.35}}
    if not _ha_ok():
        return {"configured": False, "error": "HA_URL / HA_TOKEN nicht gesetzt"}
    out = {"configured": True, "controls": [], "people": [], "camera": bool(cam), "doorbell": bool(cfg.get("doorbell")), "appliances": [], "media": None}
    for c in ctrl:
        eid = str(c.get("id", ""))
        if eid.split(".")[0] not in CTRL_DOMAINS:
            continue
        try:
            s, a = _state_of(eid)
            row = {"id": eid, "label": str(c.get("label") or a.get("friendly_name") or eid)[:30], "domain": eid.split(".")[0], "state": s}
            if row["domain"] == "cover":
                row["position"] = a.get("current_position")
            if row["domain"] == "climate":
                row["current"], row["target"] = a.get("current_temperature"), a.get("temperature")
            out["controls"].append(row)
        except Exception:
            out["controls"].append({"id": eid, "label": str(c.get("label") or eid)[:30], "domain": eid.split(".")[0], "state": "unavailable"})
    for p in people:
        try:
            s, a = _state_of(str(p.get("id")))
            out["people"].append({"id": p.get("id"), "label": str(p.get("label") or a.get("friendly_name") or "")[:20], "state": s})
        except Exception:
            pass
    for ap in apps:
        eid = str(ap.get("id"))
        try:
            s, _a = _state_of(eid)
            out["appliances"].append({"id": eid, "name": str(ap.get("name") or "Gerät")[:30], "watt": ap.get("watt"), "value": float(s) if S._isnum(s) else None})
        except Exception:
            pass
    if media:
        try:
            s, a = _state_of(media)
            pic = a.get("entity_picture") or ""
            out["media"] = {"id": media, "state": s, "title": a.get("media_title"), "artist": a.get("media_artist"), "volume": a.get("volume_level"),
                            "cover": ("/api/media/cover?t=%d" % (int(time.time() // 30))) if pic.startswith("/") else (pic or None)}
        except Exception:
            out["media"] = {"id": media, "state": "unavailable"}
    return out


def smart_act(body):
    cfg = _sub("smart", {})
    eid, act = str(body.get("id", "")), str(body.get("action", ""))
    allowed = {str(c.get("id")) for c in (cfg.get("controls") or []) if isinstance(c, dict)}
    media = str(cfg.get("media") or "")
    dom = eid.split(".")[0]
    if S.DEMO:
        return {"ok": True, "demo": True}
    if not _ha_ok():
        raise ValueError("ha")
    if eid in allowed and dom in CTRL_DOMAINS:
        if dom in ("light", "switch", "input_boolean", "fan"):
            svc = (dom, "toggle")
        elif dom in ("scene", "script"):
            svc = (dom, "turn_on")
        elif dom == "cover" and act in ("open", "close", "stop"):
            svc = ("cover", act + "_cover")
        elif dom == "climate" and act == "set":
            S._ha_post("/api/services/climate/set_temperature", {"entity_id": eid, "temperature": max(5.0, min(30.0, float(body.get("value"))))})
            return {"ok": True}
        else:
            raise ValueError("action")
        S._ha_post("/api/services/%s/%s" % svc, {"entity_id": eid})
        return {"ok": True}
    if eid == media and media and dom == "media_player":
        m = {"playpause": "media_play_pause", "next": "media_next_track", "prev": "media_previous_track"}
        if act in m:
            S._ha_post("/api/services/media_player/" + m[act], {"entity_id": eid})
            return {"ok": True}
        if act == "volume":
            S._ha_post("/api/services/media_player/volume_set", {"entity_id": eid, "volume_level": max(0.0, min(1.0, float(body.get("value"))))})
            return {"ok": True}
    raise ValueError("not allowed")


def _ha_bytes(path):
    req = urllib.request.Request(S.HA_URL + path, headers={"Authorization": "Bearer " + S.HA_TOKEN, "User-Agent": S.UA})
    with urllib.request.urlopen(req, timeout=8, context=S._SSL) as r:
        return r.read(), r.headers.get("Content-Type", "image/jpeg")


def _demo_image(label):
    # kleines SVG als Platzhalter (Demo)
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c2a4a"/><stop offset="1" stop-color="#0c1428"/></linearGradient></defs>'
           '<rect width="640" height="360" fill="url(#g)"/><circle cx="320" cy="150" r="46" fill="#2e4170"/><rect x="250" y="210" width="140" height="90" rx="40" fill="#2e4170"/>'
           '<text x="320" y="335" fill="#8fa3cc" font-family="sans-serif" font-size="22" text-anchor="middle">%s</text></svg>' % label)
    return svg.encode("utf-8"), "image/svg+xml"


# ──────────────────────────────────────────────────────────────────────────
# Routen
# ──────────────────────────────────────────────────────────────────────────
def handle_get(h, path, q):
    """True, wenn die Route hier beantwortet wurde."""
    if path == "/api/notices":
        after = int(q.get("after", "-1"))
        data = notices_after(max(after, -1))
        if after < 0:
            data["items"] = []
        h._json(data)
    elif path == "/api/lists":
        h._json(lists_get())
    elif path == "/api/notes":
        h._json({"notes": notes_get()})
    elif path == "/api/calendar":
        h._json(S.cached(("cal-out", S.DEMO, tuple(calendar_sources())), 120, calendar_data))
    elif path == "/api/news":
        h._json(news_data())
    elif path == "/api/football":
        h._json(football_data())
    elif path == "/api/power":
        h._json(power_data())
    elif path == "/api/system":
        h._json(system_data())
    elif path == "/api/net":
        h._json(S.cached(("net", S.DEMO), 5, net_data))
    elif path == "/api/docker":
        h._json(S.cached(("docker", S.DEMO), 5, docker_data))
    elif path == "/api/wifi":
        h._json(wifi_data())
    elif path == "/api/smart":
        h._json(S.cached(("smart", S.DEMO), 2, smart_data))
    elif path == "/api/ha/catalog":
        h._json({"entities": catalog([d for d in q.get("d", "").split(",") if d])})
    elif path == "/api/camera":
        cam = str(_sub("smart", {}).get("camera") or "")
        if S.DEMO:
            body, ct = _demo_image("Kamera (Demo)")
        elif cam and _ha_ok():
            body, ct = _ha_bytes("/api/camera_proxy/" + cam)
        else:
            return h._send(404, b"no camera", "text/plain") or True
        h._send(200, body, ct, "no-store")
    elif path == "/api/media/cover":
        media = str(_sub("smart", {}).get("media") or "")
        if not media or S.DEMO or not _ha_ok():
            return h._send(404, b"", "text/plain") or True
        _s, a = _state_of(media)
        pic = a.get("entity_picture") or ""
        if not pic.startswith("/"):
            return h._send(404, b"", "text/plain") or True
        body, ct = _ha_bytes(pic)
        h._send(200, body, ct, "max-age=30")
    else:
        return False
    return True


def handle_post(h, path, body):
    try:
        if path == "/api/lists":
            h._json(lists_act(body))
        elif path == "/api/notes":
            h._json({"notes": notes_act(body)})
        elif path == "/api/smart/act":
            h._json(smart_act(body))
        elif path == "/api/notice/test":
            kind = str(body.get("kind", "info"))
            presets = {"window-open": ("Fenster geöffnet", "Test · %s Uhr" % _hhmm(), "#7cc4ff"), "window-closed": ("Fenster geschlossen", "Test · %s Uhr" % _hhmm(), "#5ee2c4"),
                       "door": ("Es klingelt", "Test · Haustür", "#ffb36b"), "done": ("Waschmaschine ist fertig", "Test", "#8be28b"), "note": ("Neue Nachricht", "Test: Essen ist fertig!", "#ffd23f")}
            t, x, c = presets.get(kind, ("Testmeldung", "So sieht eine Meldung aus.", "#7cc4ff"))
            add_notice(kind if kind in presets else "info", t, x, c, img="/api/camera?t=%d" % int(time.time()) if kind == "door" else None, sec=12 if kind == "door" else 7, say=t)
            h._json({"ok": True})
        else:
            return False
    except ValueError:
        h._json({"error": "bad request"}, 400)
    return True
