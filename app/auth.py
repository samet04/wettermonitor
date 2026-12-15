"""
Wettermonitor – optionaler Passwortschutz für Einstellungen und Smart-Home-Steuerung.

Aktiv, sobald die Umgebungsvariable WM_PASSWORD gesetzt ist. Dann gilt:
  • Anzeigen bleibt für alle offen (Wetter, Radar, Seiten, Listen, Notizen).
  • Ändern braucht das Passwort: Einstellungen, Orte, Smart-Home-Schalter,
    HA-Aktionen der App, Test-Benachrichtigungen.
  • Nach der Eingabe merkt sich der Browser die Freigabe per Cookie
    (30 Tage mit „Auf diesem Gerät merken“, sonst bis zum Schließen).
  • Die Android-App (oder ein Skript) kann stattdessen API_TOKEN als
    „Authorization: Bearer …“ schicken oder das Passwort im Header X-WM-Password.

Endpunkte: GET /api/auth, POST /api/auth, POST /api/auth/logout
"""
import hashlib
import hmac
import json
import os
import secrets
import threading
import time
import urllib.parse

S = None
PASSWORD = os.environ.get("WM_PASSWORD", "")
REQUIRED = bool(PASSWORD)
COOKIE = "wm_admin"
DAYS = 30

# Schreibzugriffe, die das Passwort brauchen
PROTECTED = {"/api/settings", "/api/location", "/api/smart/act", "/api/ha/action",
             "/api/push/test", "/api/notice/test"}

_key = b""
_fails = {}            # IP -> [Zeitpunkte fehlgeschlagener Versuche]
_flock = threading.Lock()
MAX_FAILS, WINDOW = 5, 300


def init(server_module):
    global S, _key
    S = server_module
    if not REQUIRED:
        return
    # Geheimer Schlüssel für die Cookies: zufälliger Wert im Datenordner + Passwort.
    # Passwort ändern → alle bisherigen Freigaben werden ungültig.
    salt = b""
    f = S.DATA_DIR / ".auth_secret"
    try:
        salt = f.read_bytes()
    except OSError:
        pass
    if len(salt) < 32:
        salt = secrets.token_bytes(32)
        try:
            f.write_bytes(salt)
            os.chmod(f, 0o600)
        except OSError:
            pass       # nicht schreibbar: Freigaben gelten dann nur bis zum Neustart
    _key = hashlib.sha256(salt + PASSWORD.encode("utf-8")).digest()

    H = S.Handler
    orig_get, orig_post = H.do_GET, H.do_POST

    def do_GET(self):
        if urllib.parse.urlparse(self.path).path == "/api/auth":
            return _reply(self, 200, {"required": True, "ok": authorized(self)})
        return orig_get(self)

    def do_POST(self):
        p = urllib.parse.urlparse(self.path).path
        if p == "/api/auth":
            return _login(self)
        if p == "/api/auth/logout":
            return _reply(self, 200, {"ok": True}, COOKIE + "=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict")
        if p in PROTECTED and not authorized(self):
            return _reply(self, 401, {"auth": "admin", "error": "Passwort erforderlich"})
        return orig_post(self)

    H.do_GET, H.do_POST = do_GET, do_POST
    print("Passwortschutz für Einstellungen und Smart Home aktiv", flush=True)


# ── Prüfen ────────────────────────────────────────────────────────────────
def _sign(exp):
    return hmac.new(_key, b"admin|" + str(exp).encode(), hashlib.sha256).hexdigest()


def _cookie_ok(v):
    exp, _, sig = v.partition(".")
    try:
        if int(exp) < time.time():
            return False
    except ValueError:
        return False
    return hmac.compare_digest(sig, _sign(exp))


def authorized(h):
    if not REQUIRED:
        return True
    for part in (h.headers.get("Cookie") or "").split(";"):
        k, _, v = part.strip().partition("=")
        if k == COOKIE and _cookie_ok(v):
            return True
    pw = h.headers.get("X-WM-Password", "")
    if pw and hmac.compare_digest(pw.encode("utf-8"), PASSWORD.encode("utf-8")):
        return True
    tok = os.environ.get("API_TOKEN", "").strip()
    auth = h.headers.get("Authorization", "")
    if tok and auth.startswith("Bearer ") and hmac.compare_digest(auth[7:].encode(), tok.encode()):
        return True
    return False


def _ip(h):
    return (h.headers.get("Cf-Connecting-Ip") or (h.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
            or h.client_address[0])


# ── Anmelden ──────────────────────────────────────────────────────────────
def _login(h):
    ip, now = _ip(h), time.time()
    with _flock:
        recent = [t for t in _fails.get(ip, []) if now - t < WINDOW]
        _fails[ip] = recent
        if len(recent) >= MAX_FAILS:
            wait = int(WINDOW - (now - recent[0])) + 1
            return _reply(h, 429, {"ok": False, "wait": wait, "error": "Zu viele Versuche – bitte %d Min. warten." % max(1, round(wait / 60))})
    try:
        n = int(h.headers.get("Content-Length", "0"))
        body = json.loads(h.rfile.read(min(n, 2048)) or b"{}")
        pw = str(body.get("password", ""))
        remember = bool(body.get("remember", True))
    except Exception:
        return _reply(h, 400, {"ok": False, "error": "bad request"})
    if not hmac.compare_digest(pw.encode("utf-8"), PASSWORD.encode("utf-8")):
        with _flock:
            _fails.setdefault(ip, []).append(now)
        time.sleep(0.8)        # bremst das Durchprobieren
        return _reply(h, 403, {"ok": False, "error": "Falsches Passwort"})
    with _flock:
        _fails.pop(ip, None)
    exp = int(now + DAYS * 86400)
    c = "%s=%d.%s; Path=/; HttpOnly; SameSite=Strict" % (COOKIE, exp, _sign(exp))
    if remember:
        c += "; Max-Age=%d" % (DAYS * 86400)
    return _reply(h, 200, {"ok": True}, c)


def _reply(h, code, obj, cookie=None):
    body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    try:
        h.send_response(code)
        h.send_header("Content-Type", "application/json; charset=utf-8")
        h.send_header("Content-Length", str(len(body)))
        h.send_header("Cache-Control", "no-store")
        if cookie:
            h.send_header("Set-Cookie", cookie)
        S.BaseHTTPRequestHandler.end_headers(h)
        h.wfile.write(body)
    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, TimeoutError):
        pass
