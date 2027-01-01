"""Wettermonitor – Radar & Karten (eigene Seite /radar).

DWD-GeoServer-Karten als Einzelbilder über ganz Deutschland (ein PNG pro Zeitschritt), mit
Serverseitigem Cache, Zeitachsen (bis 8 Stunden Rückblick), GetFeatureInfo (Klick auf Warnungen / Gewitterzellen)
und Legenden. Wird von server.py eingebunden: maps.init(server_modul), maps.handle_get(...).
"""
import json
import math
import os
import threading
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutTimeout
from datetime import datetime, timedelta, timezone

S = None
WEST, EAST, SOUTH, NORTH = 5.5, 15.5, 46.5, 55.5     # Kartenausschnitt (Deutschland)
BOUNDS = [[SOUTH, WEST], [NORTH, EAST]]
IMG_W, IMG_H = 1024, 1138      # Seitenverhältnis wie der Kartenausschnitt (Mercator, ca. 0,9:1) → quadratische Pixel
WMS = "https://maps.dwd.de/geoserver/dwd/wms"
EUM_WMS = "https://view.eumetsat.int/geoserver/ows"   # EUMETView (Meteosat), Layername mit Präfix "eum~"
HOURS_MAX = 48
EUROPE = (-25.0, 45.0, 30.0, 72.0)    # West, Ost, Süd, Nord für EUMETSAT-Bilder
EUM_W, EUM_H = 1400, 1300
CACHE_MB = int(os.environ.get("MAP_CACHE_MB", "250"))
DISK_MB = int(os.environ.get("MAP_DISK_MB", "3000"))

RADAR_SMOOTH = os.environ.get("MAP_RADAR_SMOOTH", "1") != "0"     # Radar mit ~1 Pixel je km laden → weiches statt eckiges Bild beim Zoomen
# kind: past   = Zeitachse nur Vergangenheit (hours)
#       nowcast= Vergangenheit + kurze Vorhersage
#       model  = Modell, stündlich in die Zukunft
#       sat    = Satellit, 15-Minuten-Schritte
#       static = ein Bild, kein Zeitstempel
CAT = {
    "Niederschlagsradar": dict(label="Niederschlag", group="Radar", icon="🌧", kind="past", hours=48, pre=8, step=300, wms="dwd:Niederschlagsradar",
                               opacity=0.78, info="Offizieller DWD-Niederschlagsradar, alle 5 Minuten – bis zu 48 Stunden zurück.", legend="dwd:Niederschlagsradar"),
    "WN-Produkt": dict(label="Radar + Nowcast", group="Radar", icon="📡", kind="nowcast", past=3, fut=2, step=300, wms="dwd:Radar_wn-product_1x1km_ger",
                       opacity=0.8, info="Radar mit Vorhersage für die nächsten 2 Stunden (Nowcast).", legend="dwd:Radar_wn-product_1x1km_ger"),
    "RADOLAN-RY": dict(label="RADOLAN", group="Radar", icon="🎯", kind="past", hours=24, pre=8, step=300, wms="dwd:RADOLAN-RY",
                       opacity=0.78, info="An Bodenstationen eichkorrigierter Niederschlag (mm/h), bis zu 24 Stunden zurück.", legend="dwd:RADOLAN-RY"),
    "Blitzdichte": dict(label="Blitze", group="Gefahren", icon="⚡", kind="static", wms="dwd:Blitzdichte", opacity=0.9,
                        info="Blitzdichte der letzten Minuten (NowCastMIX) – zeigt aktive Gewitter.", legend="dwd:Blitzdichte"),
    "Warnungen": dict(label="Warnungen", group="Gefahren", icon="⚠️", kind="static", wms="dwd:Warnungen_Gemeinden", opacity=0.7, w=2048, h=1536, click="warn",
                      info="Amtliche Warnungen nach Gemeinden. Auf die Karte tippen für Details zu einem Ort.", legend=""),
    "Stormtracking": dict(label="Stormtracking", group="Gefahren", icon="⛈", kind="static", wms="dwd:RADOLAN-RY", opacity=0.75, click="storm", composite=True,
                          info="Gewitterzellen mit Zugbahn und Vorhersagekegel (DWD K3D). Auf eine Zelle tippen für Details.", legend=""),
    "Pollen": dict(label="Pollenflug", group="Umwelt", icon="🌿", kind="static", wms="dwd:Pollenflug", opacity=0.75,
                   info="Pollenflug-Gefahrenindex des DWD (heute).", legend="dwd:Pollenflug"),
    "Satellit": dict(label="DWD 3 h", group="Satellit", icon="🛰", kind="sat", step=10800, hours=24, wms="dwd:Satellite_meteosat_1km_euat_rgb_day_hrv_and_night_ir108_3h",
                     opacity=1.0, info="Meteosat: tagsüber Echtfarben, nachts Infrarot. Der DWD veröffentlicht alle 3 Stunden ein Bild.", legend=""),
    "SatGeo": dict(label="GeoColour", group="Satellit", icon="🛰", kind="past", hours=48, step=600, wms="eum~mtg_fd:rgb_geocolour", opacity=1.0, sat=1,
                   info="Meteosat Third Generation (EUMETSAT): Echtfarben am Tag, Infrarot in der Nacht. Alle 10 Minuten, ca. 30 Min. Verzögerung.", legend=""),
    "SatTrue": dict(label="Echtfarben", group="Satellit", icon="🌍", kind="past", hours=48, step=600, wms="eum~mtg_fd:rgb_truecolour", opacity=1.0, sat=1,
                    info="MTG True Colour (nur bei Tageslicht sinnvoll). Alle 10 Minuten.", legend=""),
    "SatIR": dict(label="Infrarot", group="Satellit", icon="🌡", kind="past", hours=48, step=600, wms="eum~mtg_fd:ir105_hrfi", opacity=1.0, sat=1,
                  info="MTG Infrarot 10,5 µm: Wolkenobergrenzen, Tag und Nacht. Alle 10 Minuten.", legend=""),
    "SatVIS": dict(label="Sichtbar", group="Satellit", icon="☁️", kind="past", hours=48, step=600, wms="eum~mtg_fd:vis06_hrfi", opacity=1.0, sat=1,
                   info="MTG Sichtbares Licht 0,6 µm, hochaufgelöst (nur tagsüber). Alle 10 Minuten.", legend=""),
    "SatWolken": dict(label="Wolkentyp", group="Satellit", icon="🌥", kind="past", hours=48, step=600, wms="eum~mtg_fd:rgb_cloudtype", opacity=1.0, sat=1,
                      info="MTG Cloud Type RGB: Wolkenarten und -höhen. Alle 10 Minuten.", legend=""),
    "SatNebel": dict(label="Nebel", group="Satellit", icon="🌫", kind="past", hours=48, step=600, wms="eum~mtg_fd:rgb_fog", opacity=1.0, sat=1,
                     info="MTG Fog / Low Clouds RGB: Nebel und tiefe Wolken. Alle 10 Minuten.", legend=""),
    "SatKonv": dict(label="Gewitter-RGB", group="Satellit", icon="⛈", kind="past", hours=48, step=900, wms="eum~msg_fes:rgb_convection", opacity=1.0, sat=1,
                    info="Meteosat Convection RGB: kräftige Konvektion (Gewitterwolken). Alle 15 Minuten.", legend=""),
    "SatLuftmasse": dict(label="Luftmassen", group="Satellit", icon="🌀", kind="past", hours=48, step=900, wms="eum~msg_fes:rgb_airmass", opacity=1.0, sat=1,
                         info="Meteosat Airmass RGB: Luftmassen und Tiefdruckwirbel. Alle 15 Minuten.", legend=""),
    "SatWV": dict(label="Wasserdampf", group="Satellit", icon="💧", kind="past", hours=48, step=900, wms="eum~msg_fes:wv062", opacity=1.0, sat=1,
                  info="Meteosat Wasserdampf 6,2 µm: Feuchte in der mittleren Atmosphäre. Alle 15 Minuten.", legend=""),
    "SatRapid": dict(label="Rapid Scan", group="Satellit", icon="⚡", kind="past", hours=48, step=300, wms="eum~msg_rss:rgb_naturalenhncd_nrt", opacity=1.0, sat=1,
                     info="Meteosat Rapid Scan (EUMETSAT): Echtfarben alle 5 Minuten – die schnellste Bildfolge, etwas kleinerer Ausschnitt.", legend=""),
    "SatRegen": dict(label="Regenrate", group="Satellit", icon="🌧", kind="past", hours=48, step=600, wms="eum~mtg_fd:h40b", opacity=0.85, sat=1, tr=1,
                     info="Niederschlagsrate aus Satellit (MTG + Mikrowelle, EUMETSAT): Regen auch dort, wo kein Radar hinreicht. Alle 10 Minuten.", legend="eum~mtg_fd:h40b"),
    "SatBlitz": dict(label="Blitze (Sat.)", group="Satellit", icon="⚡", kind="past", hours=48, step=300, wms="eum~mtg_fd:li_afa", opacity=0.9, sat=1, tr=1,
                     info="Blitzfläche vom MTG Lightning Imager (EUMETSAT) über ganz Europa. Alle 5 Minuten.", legend="eum~mtg_fd:li_afa"),
    "SatSchnee": dict(label="Schnee", group="Satellit", icon="❄️", kind="past", hours=48, step=600, wms="eum~mtg_fd:rgb_snow", opacity=1.0, sat=1,
                      info="MTG Snow RGB (EUMETSAT): Schneebedeckung und Schneewolken. Alle 10 Minuten (nur tagsüber aussagekräftig).", legend=""),
    "SatPhase": dict(label="Wolkenphase", group="Satellit", icon="🧊", kind="past", hours=48, step=600, wms="eum~mtg_fd:rgb_cloudphase", opacity=1.0, sat=1,
                     info="MTG Cloud Phase RGB (EUMETSAT): Wasser- oder Eiswolken. Alle 10 Minuten.", legend=""),
    "SatRDT": dict(label="Gewitter-Zellen", group="Satellit", icon="🌩", kind="past", hours=48, step=900, wms="eum~msg_fes:rdt", opacity=0.9, sat=1, tr=1,
                   info="Rapidly Developing Thunderstorms (EUMETSAT): sich schnell entwickelnde Gewitterzellen. Alle 15 Minuten.", legend="eum~msg_fes:rdt"),
    "SatKIdx": dict(label="Labilität", group="Satellit", icon="📈", kind="past", hours=48, step=900, wms="eum~msg_fes:gii_kindex", opacity=0.8, sat=1, tr=1,
                    info="K-Index (EUMETSAT): Gewitterneigung der Atmosphäre. Je höher, desto labiler. Alle 15 Minuten.", legend="eum~msg_fes:gii_kindex"),
    "SatStaub": dict(label="Staub", group="Satellit", icon="🏜", kind="past", hours=48, step=600, wms="eum~mtg_fd:rgb_dust", opacity=1.0, sat=1,
                     info="MTG Dust RGB (EUMETSAT): Saharastaub und Staubwolken. Alle 10 Minuten.", legend=""),
    "SatAsche": dict(label="Vulkanasche", group="Satellit", icon="🌋", kind="past", hours=48, step=900, wms="eum~msg_fes:rgb_ash", opacity=1.0, sat=1,
                     info="Meteosat Ash RGB (EUMETSAT): Vulkanasche und Schwefeldioxid. Alle 15 Minuten.", legend=""),
    "SatFRP": dict(label="Brände", group="Satellit", icon="🔥", kind="past", hours=48, step=600, wms="eum~mtg_fd:frp", opacity=0.9, sat=1, tr=1,
                   info="Fire Radiative Power (EUMETSAT): aktive Brände. Alle 10 Minuten.", legend="eum~mtg_fd:frp"),
    "Temperatur": dict(label="Temperatur", group="Vorhersage", icon="🌡", kind="model", step=3600, wms="dwd:Icon_reg025_fd_sl_T2M",
                       fallback="dwd:Aicon_reg025_fd_sl_T", opacity=0.7,
                       info="ICON: Temperatur in 2 m Höhe, stündlich bis ca. 7 Tage.", legend="dwd:Icon_reg025_fd_sl_T2M"),
    "Wind": dict(label="Wind", group="Vorhersage", icon="💨", kind="model", step=3600, wms="dwd:Icon_reg025_fd_sl_UV10M",
                 fallback="dwd:Aicon_reg025_fd_sl_UV10M", opacity=1.0,
                 info="ICON: Wind in 10 m Höhe als Windfiedern (Knoten), stündlich.", legend=""),
    "Luftdruck": dict(label="Luftdruck", group="Vorhersage", icon="🧭", kind="model", step=3600, wms="dwd:Icon_reg025_fd_sl_PMSL",
                      fallback="dwd:Aicon_reg025_fd_sl_PMSL", opacity=1.0, info="ICON: Luftdruck auf Meereshöhe als Isobaren (hPa).", legend=""),
    "Regenmenge": dict(label="Regenmenge", group="Vorhersage", icon="💧", kind="model", step=3600, wms="dwd:Icon-eu_reg00625_fd_sl_TOTPREC01H",
                       fallback="dwd:Icon_reg025_fd_sl_TOTPREC06H", opacity=0.8, info="ICON-EU: erwarteter Niederschlag pro Stunde.", legend="dwd:Icon-eu_reg00625_fd_sl_TOTPREC01H"),
    "UV": dict(label="UV-Index", group="Vorhersage", icon="☀️", kind="day", step=86400, wms="dwd:UVI_Global_CL",
               opacity=0.8, info="Vorhergesagter UV-Index (mit Bewölkung), ein Wert pro Tag.", legend="dwd:UVI_Global_CL"),
    # ── weitere Karten ──
    "RadarRV": dict(label="Radar RV", group="Radar", icon="📡", kind="nowcast", past=3, fut=2, step=300, wms="dwd:Radar_rv_product_1x1km_ger",
                    opacity=0.8, info="Radarkomposit mit Vorhersage (RV-Produkt) – 3 Stunden zurück, 2 Stunden voraus.", legend="dwd:Radar_rv_product_1x1km_ger"),
    "RADOLAN-RW": dict(label="RADOLAN RW", group="Radar", icon="🎚", kind="past", hours=48, pre=8, step=600, wms="dwd:RADOLAN-RW",
                       opacity=0.78, info="Mit Stationsdaten angeeichter stündlicher Radarniederschlag, alle 10 Minuten aktualisiert.", legend="dwd:RADOLAN-RW"),
    "SF24": dict(label="24h-Summe", group="Radar", icon="🧮", kind="past", hours=48, step=3600, wms="dwd:SF-Produkt",
                 opacity=0.78, info="Niederschlagssumme der jeweils letzten 24 Stunden (gleitend, stündlich).", legend="dwd:SF-Produkt"),
    "SFTag": dict(label="Tagesregen", group="Radar", icon="📅", kind="day", back_days=6, step=86400, wms="dwd:SF-Produkt_(0-24)",
                  opacity=0.78, info="Niederschlagssumme pro Kalendertag (angeeicht), die letzten Tage.", legend="dwd:SF-Produkt_(0-24)"),
    "FlashArea": dict(label="Blitzfläche", group="Gefahren", icon="🌩", kind="static", wms="dwd:Accumulated_Flash_Area", opacity=0.9,
                      info="Aufsummierte Blitzfläche (Satellit MTG Lightning Imager).", legend=""),
    "FlashGeo": dict(label="Blitzlinien", group="Gefahren", icon="⚡", kind="static", wms="dwd:Accumulated_Flash_Geometry", opacity=0.95,
                     info="Aufsummierte Blitzgeometrie der letzten 5 Minuten.", legend="dwd:Accumulated_Flash_Geometry"),
    "Gewittercluster": dict(label="Zellcluster", group="Gefahren", icon="🌀", kind="static", wms="dwd:Gewittercluster", opacity=0.9,
                            info="Spuren und Schwerpunkte erkannter Gewitterzellen-Cluster (NowCastMIX).", legend="dwd:Gewittercluster"),
    "Autowarn": dict(label="Unwetter +1h", group="Gefahren", icon="🚨", kind="static", wms="dwd:Autowarn_Vorhersage", opacity=0.8,
                     info="Autowarn-Polygone für signifikantes Wetter, Vorhersage der Verlagerung für 60 Minuten (NowCastMIX).", legend="dwd:Autowarn_Vorhersage"),
    "NCEW": dict(label="Blitzwarnung", group="Gefahren", icon="🔶", kind="static", wms="dwd:NCEW_EU", opacity=0.85,
                 info="Polygone um erkannte und vorhergesagte Blitzeinschläge (NowCast WarnWetter-App).", legend="dwd:NCEW_EU"),
    "Biowetter": dict(label="Biowetter", group="Umwelt", icon="🫀", kind="day", step=86400, wms="dwd:Biowettervorhersage", opacity=0.8,
                      info="Gefahrenindex für Wetterfühlige, ein Wert pro Tag.", legend="dwd:Biowettervorhersage"),
    "UVcs": dict(label="UV wolkenlos", group="Umwelt", icon="🕶", kind="day", step=86400, wms="dwd:UVI_CS", opacity=0.8,
                 info="Maximaler UV-Index bei wolkenlosem Himmel (Europa), ein Wert pro Tag.", legend="dwd:UVI_CS"),
    "Gefuehlt": dict(style="GefuehlteTemp", label="Gefühlt", group="Vorhersage", icon="🥶", kind="model", step=3600, wms="dwd:GefuehlteTemp", opacity=0.75,
                     info="Gefühlte Temperatur in 1 m Höhe (ICON-EU), stündlich.", legend="dwd:GefuehlteTemp"),
    "GefuehltMax": dict(style="GefuehlteTemp", label="Gefühlt max", group="Vorhersage", icon="🥵", kind="day", step=86400, wms="dwd:GefuehlteTempMax", opacity=0.75,
                        info="Höchste gefühlte Temperatur des Tages.", legend="dwd:GefuehlteTempMax"),
    "GefuehltMin": dict(style="GefuehlteTemp", label="Gefühlt min", group="Vorhersage", icon="🧊", kind="day", step=86400, wms="dwd:GefuehlteTempMin", opacity=0.75,
                        info="Tiefste gefühlte Temperatur des Tages.", legend="dwd:GefuehlteTempMin"),
    "Regen24": dict(label="Regen 24 h", group="Vorhersage", icon="☔", kind="model", step=21600, wms="dwd:Icon-eu_reg00625_fd_sl_TOTPREC24H", opacity=0.8,
                    info="ICON-EU: erwartete Niederschlagssumme über 24 Stunden, alle 6 Stunden.", legend="dwd:Icon-eu_reg00625_fd_sl_TOTPREC24H"),
}
for _c in CAT.values():
    if _c.get("sat"):
        _c.update(bbox=EUROPE, w=EUM_W, h=EUM_H, pre=8, fmt="image/png" if _c.get("tr") else "image/jpeg")
if RADAR_SMOOTH:        # Radar-Rohdaten sind 1 km groß: ~1 Pixel je km laden, der Browser filtert beim Zoomen weich statt blockig
    for _k in ("Niederschlagsradar", "WN-Produkt", "RADOLAN-RY"):
        if _k in CAT:
            CAT[_k]["w"], CAT[_k]["h"] = 900, 1000
GROUPS = ["Radar", "Satellit", "Gefahren", "Umwelt", "Vorhersage"]
K3D = [
    ("K3D_cells", "dwd:K3D_EVAL_current_cells", "Aktuelle Zellen", "#ff2200", True),
    ("K3D_tracks", "dwd:K3D_EVAL_cur_track_lines", "Bisherige Zugbahn", "#44aaff", True),
    ("K3D_cone", "dwd:K3D_EVAL_fcst_cone", "Vorhersage-Kegel", "#ff44aa", True),
    ("K3D_ftrack", "dwd:K3D_EVAL_fcst_track", "Vorhersage-Zugbahn", "#cc44ff", True),
    ("K3D_ell", "dwd:K3D_EVAL_fcst_ellipses", "Ellipsen", "#ffaa00", False),
    ("K3D_pts", "dwd:K3D_EVAL_track_points", "Track-Punkte", "#00ddff", False),
    ("K3D_sev", "dwd:K3D_EVAL_id_sevTrend", "Intensitätstrend", "#ffee00", False),
]
for _k, _w, _l, _c, _d in K3D:
    CAT[_k] = dict(label=_l, group="_k3d", kind="static", wms=_w, opacity=0.95, hidden=True)
QUERY_STORM = ["dwd:K3D_EVAL_current_cells", "dwd:K3D_EVAL_cell_info", "dwd:K3D_EVAL_track_points", "dwd:K3D_EVAL_id_sevTrend",
               "dwd:K3D_EVAL_fcst_cone", "dwd:K3D_EVAL_fcst_track"]

# ── Region Amerika: kostenlose Quellen aus den USA ─────────────────────────────────────────────
# NOAA nowCOAST (MRMS-Radar, GOES, Blitze, NWS-Warnungen), Iowa Environmental Mesonet (NEXRAD, MRMS-Summen,
# Unwetter-Polygone) und NASA GIBS (GOES GeoColor). Vorhersagekarten: DWD ICON global (deckt die ganze Welt ab).
# Interne Schlüssel beginnen mit "us:", nach außen heißen die Karten gleich wie in Europa (z. B. "Niederschlagsradar"),
# damit Gewitter-Modus, Multiview und gespeicherte Auswahl ohne Sonderfälle funktionieren.
US_BOX = (-128.0, -64.0, 22.0, 52.0)       # West, Ost, Süd, Nord – USA (Festland) mit Rand nach Kanada/Mexiko
US_SATBOX = (-140.0, -50.0, 10.0, 62.0)    # Satellit: größerer Ausschnitt (GOES Ost + West)
US_W, US_H = 1600, 963
US_SW, US_SH = 1400, 1082
NC = "https://nowcoast.noaa.gov/geoserver/%s/ows"
IEM = "https://mesonet.agron.iastate.edu/cgi-bin/wms/"
GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi"
SPC = "https://mapservices.weather.noaa.gov/vector/services/outlooks/SPC_wx_outlks/MapServer/WMSServer"
NWSV = "https://mapservices.weather.noaa.gov/vector/services/"
NWSR = "https://mapservices.weather.noaa.gov/raster/services/"
SMOKE = "https://mapservices.weather.noaa.gov/raster/services/air_quality/ndgd_smoke_sfc_1hr_avg_time/ImageServer/WMSServer"
_US = {
    "Niederschlagsradar": dict(label="Radar (MRMS)", group="Radar", icon="🌧", kind="past", hours=7, step=240, wms=(NC % "weather_radar") + "|base_reflectivity_mosaic",
                               opacity=0.8, legend=(NC % "weather_radar") + "|base_reflectivity_mosaic", demo="Niederschlagsradar", credit="NOAA nowCOAST (MRMS)",
                               info="Radar-Mosaik aller US-Wetterradare (NOAA MRMS), alle 4 Minuten – gut 7 Stunden zurück."),
    "NEXRAD": dict(label="NEXRAD", group="Radar", icon="📡", kind="past", hours=48, pre=8, step=300, wms=IEM + "nexrad/n0q-t.cgi|nexrad-n0q-wmst", nocaps=True, lag=6,
                   opacity=0.8, legend="", demo="Niederschlagsradar", credit="Iowa Environmental Mesonet",
                   info="NEXRAD-Basisreflektivität (Iowa Environmental Mesonet), alle 5 Minuten – bis zu 48 Stunden zurück."),
    "Regen1h": dict(label="Regen 1 h", group="Radar", icon="🎚", kind="static", wms=IEM + "us/mrms.cgi|mrms_p1h", opacity=0.78, legend="",
                    demo="RADOLAN-RY", credit="Iowa Environmental Mesonet (MRMS)", info="Gemessene Regenmenge der letzten Stunde (MRMS, aus Radar und Stationen)."),
    "SF24": dict(label="24h-Summe", group="Radar", icon="🧮", kind="static", wms=IEM + "us/mrms.cgi|mrms_p24h", opacity=0.78, legend="",
                 demo="Regenmenge", credit="Iowa Environmental Mesonet (MRMS)", info="Gemessene Regenmenge der letzten 24 Stunden (MRMS)."),
    "Regen72h": dict(label="72h-Summe", group="Radar", icon="📅", kind="static", wms=IEM + "us/mrms.cgi|mrms_p72h", opacity=0.78, legend="",
                     demo="Regenmenge", credit="Iowa Environmental Mesonet (MRMS)", info="Gemessene Regenmenge der letzten 3 Tage (MRMS)."),
    "Blitzdichte": dict(label="Blitze", group="Gefahren", icon="⚡", kind="past", hours=6, step=900, wms=(NC % "lightning_detection") + "|ldn_lightning_strike_density",
                        opacity=0.9, legend=(NC % "lightning_detection") + "|ldn_lightning_strike_density", demo="Blitzdichte", credit="NOAA nowCOAST",
                        info="Blitzdichte (Blitze je km² und Minute) in 15-Minuten-Schritten, USA und Umgebung."),
    "Warnungen": dict(label="Warnungen", group="Gefahren", icon="⚠️", kind="static", wms=(NC % "alerts") + "|watches_warnings_advisories", opacity=0.7, click="nws",
                      w=2048, h=1233, legend="", demo="Warnungen", credit="NOAA / National Weather Service",
                      info="Aktuelle Warnungen, Vorwarnungen und Hinweise des National Weather Service. Auf die Karte tippen für Details zu einem Ort."),
    "Unwetter": dict(label="Unwetter-Polygone", group="Gefahren", icon="🌪", kind="static", wms=IEM + "us/wwa.cgi|warnings_p", opacity=0.9, click="nws",
                     legend="", demo="Warnungen", credit="Iowa Environmental Mesonet / NWS",
                     info="Kurzfristige Warnungen für Tornados, schwere Gewitter und Sturzfluten als Gebiete (NWS-Polygone)."),
    "Hurrikane": dict(label="Hurrikane", group="Gefahren", icon="🌀", kind="static", wms=(NC % "tropical_cyclones") +
                      "|tropical_cyclone_watches_warnings,tropical_cyclone_track_forecast,tropical_cyclone_intensity_forecast,active_tropical_cyclones",
                      opacity=0.95, legend=(NC % "tropical_cyclones") + "|tropical_cyclone_watches_warnings", demo="Warnungen", credit="NOAA / National Hurricane Center", box=US_SATBOX,
                      info="Aktive tropische Wirbelstürme mit vorhergesagter Zugbahn und Küstenwarnungen (National Hurricane Center). Außerhalb der Saison meist leer."),
    "SPC1": dict(label="Unwetter heute", group="Gefahren", icon="🌩", kind="static", wms=SPC + "|25", opacity=0.75, legend="", nocaps=True,
                 demo="Warnungen", credit="NOAA Storm Prediction Center",
                 info="SPC Convective Outlook für heute: Risiko für schwere Gewitter in 5 Stufen – Marginal, Slight, Enhanced, Moderate, High."),
    "SPC2": dict(label="Unwetter morgen", group="Gefahren", icon="🌩", kind="static", wms=SPC + "|17", opacity=0.75, legend="", nocaps=True,
                 demo="Warnungen", credit="NOAA Storm Prediction Center", info="SPC Convective Outlook für morgen (Tag 2)."),
    "SPC3": dict(label="Unwetter übermorgen", group="Gefahren", icon="🌩", kind="static", wms=SPC + "|9", opacity=0.75, legend="", nocaps=True,
                 demo="Warnungen", credit="NOAA Storm Prediction Center", info="SPC Convective Outlook für übermorgen (Tag 3)."),
    "SPCTornado": dict(label="Tornado-Risiko", group="Gefahren", icon="🌪", kind="static", wms=SPC + "|23", opacity=0.75, legend="", nocaps=True,
                       demo="Warnungen", credit="NOAA Storm Prediction Center",
                       info="SPC: Wahrscheinlichkeit für einen Tornado im Umkreis von 25 Meilen (40 km) eines Punktes, heute."),
    "SPCHagel": dict(label="Hagel-Risiko", group="Gefahren", icon="🧊", kind="static", wms=SPC + "|21", opacity=0.75, legend="", nocaps=True,
                     demo="Warnungen", credit="NOAA Storm Prediction Center", info="SPC: Wahrscheinlichkeit für großen Hagel (ab 1 Zoll) im Umkreis von 25 Meilen, heute."),
    "SPCWind": dict(label="Sturmböen-Risiko", group="Gefahren", icon="💨", kind="static", wms=SPC + "|19", opacity=0.75, legend="", nocaps=True,
                    demo="Warnungen", credit="NOAA Storm Prediction Center", info="SPC: Wahrscheinlichkeit für schwere Gewitterböen (ab 58 mph) im Umkreis von 25 Meilen, heute."),
    "Rauch": dict(label="Waldbrandrauch", group="Gefahren", icon="🔥", kind="static", wms=SMOKE + "|ndgd_smoke_sfc_1hr_avg_time", opacity=0.75, legend="", nocaps=True,
                  demo="Warnungen", credit="NOAA / NWS (NDGD Smoke)",
                  info="Rauch von Waldbränden in Bodennähe (Vorhersage des NWS, stündlich). Gut zu sehen bei großen Bränden im Westen der USA und in Kanada."),
    # ── zusätzliche NOAA-Karten (mapservices.weather.noaa.gov, ArcGIS-WMS, Ebenen per Nummer) ──
    "Feuerwetter": dict(label="Feuerwetter", group="Gefahren", icon="🔥", kind="static", wms=NWSV + "fire_weather/SPC_firewx/MapServer/WMSServer|23,22", opacity=0.75,
                        legend="", nocaps=True, demo="Warnungen", credit="NOAA Storm Prediction Center",
                        info="SPC Fire Weather Outlook für heute: Gebiete mit erhöhter Waldbrandgefahr durch Wind, Trockenheit oder trockene Gewitter. Im Winter meist leer."),
    "Winterwetter": dict(label="Winterwetter-Index", group="Gefahren", icon="🌨", kind="static", wms=NWSV + "outlooks/wpc_wssi/MapServer/WMSServer|21", opacity=0.75,
                         legend="", nocaps=True, demo="Warnungen", credit="NOAA Weather Prediction Center (WSSI)",
                         info="Winter Storm Severity Index (WPC) für die nächsten 3 Tage: wie stark Schnee, Eis und Wind den Alltag beeinträchtigen – von gering bis extrem."),
    "Schneehoehe": dict(label="Schneehöhe", group="Umwelt", icon="⛄", kind="static", wms=NWSR + "snow/NOHRSC_Snow_Analysis/MapServer/WMSServer|5", opacity=0.75,
                        legend="", nocaps=True, demo="Regenmenge", credit="NOAA NOHRSC",
                        info="Aktuelle Schneehöhe in den USA (NOAA National Snow Analysis, aus Messungen, Satellit und Schneemodell). Viermal am Tag neu."),
    "Feinstaub": dict(label="Feinstaub PM2.5", group="Umwelt", icon="😷", kind="static", wms=NWSR + "air_quality/ndgd_apm25_hr01/ImageServer/WMSServer|ndgd_apm25_hr01",
                      opacity=0.7, legend="", nocaps=True, demo="Warnungen", credit="NOAA / NWS (NAQFC)",
                      info="Vorhersage der Feinstaubbelastung (PM2.5, Stundenmittel) in Bodennähe aus dem nationalen Luftqualitätsmodell der NOAA."),
    "Ozon": dict(label="Ozon", group="Umwelt", icon="🌫", kind="static", wms=NWSR + "air_quality/ndgd_ozone_8hr_avg_time/ImageServer/WMSServer|ndgd_ozone_8hr_avg_time",
                 opacity=0.7, legend="", nocaps=True, demo="Warnungen", credit="NOAA / NWS (NAQFC)",
                 info="Vorhersage der bodennahen Ozonwerte (8-Stunden-Mittel). Hohe Werte vor allem an heißen, sonnigen Sommertagen."),
    "Duerre": dict(label="Dürre-Ausblick", group="Umwelt", icon="🏜", kind="static", wms=NWSV + "outlooks/cpc_drought_outlk/MapServer/WMSServer|5", opacity=0.7,
                   legend="", nocaps=True, demo="Warnungen", credit="NOAA Climate Prediction Center",
                   info="Monatlicher Dürre-Ausblick (CPC): wo sich Dürre voraussichtlich hält, verschärft, bildet oder auflöst."),
    "QPF1": dict(label="Regen heute", group="Vorhersage", icon="☔", kind="static", wms=NWSV + "precip/wpc_qpf/MapServer/WMSServer|25", opacity=0.75,
                 legend="", nocaps=True, demo="Regenmenge", credit="NOAA Weather Prediction Center",
                 info="Erwartete Niederschlagsmenge für die nächsten 24 Stunden, von den Meteorologen des Weather Prediction Center erstellt."),
    "QPF3": dict(label="Regen 3 Tage", group="Vorhersage", icon="🌂", kind="static", wms=NWSV + "precip/wpc_qpf/MapServer/WMSServer|17", opacity=0.75,
                 legend="", nocaps=True, demo="Regenmenge", credit="NOAA Weather Prediction Center", info="Erwartete Niederschlagsmenge für die nächsten 3 Tage (WPC)."),
    "QPF7": dict(label="Regen 7 Tage", group="Vorhersage", icon="🗓", kind="static", wms=NWSV + "precip/wpc_qpf/MapServer/WMSServer|15", opacity=0.75,
                 legend="", nocaps=True, demo="Regenmenge", credit="NOAA Weather Prediction Center", info="Erwartete Niederschlagsmenge für die nächsten 7 Tage (WPC)."),
    "CPCTemp": dict(label="Temperatur 6–10 Tage", group="Vorhersage", icon="🌡", kind="static", wms=NWSV + "outlooks/cpc_6_10_day_outlk/MapServer/WMSServer|1",
                    opacity=0.65, legend="", nocaps=True, demo="Temperatur", credit="NOAA Climate Prediction Center",
                    info="Ausblick des Climate Prediction Center: wird es in 6 bis 10 Tagen wärmer (rot) oder kälter (blau) als üblich?"),
    "CPCRegen": dict(label="Niederschlag 6–10 Tage", group="Vorhersage", icon="💧", kind="static", wms=NWSV + "outlooks/cpc_6_10_day_outlk/MapServer/WMSServer|0",
                     opacity=0.65, legend="", nocaps=True, demo="Regenmenge", credit="NOAA Climate Prediction Center",
                     info="Ausblick des Climate Prediction Center: wird es in 6 bis 10 Tagen nasser (grün) oder trockener (braun) als üblich?"),
    "SatGeo": dict(label="GeoColor", group="Satellit", icon="🛰", kind="past", hours=48, step=600, wms=GIBS + "|GOES-East_ABI_GeoColor", opacity=1.0, sat=1,
                   demo="Satellit", credit="NASA GIBS / NOAA GOES",
                   info="GOES-Ost GeoColor (NASA GIBS): Echtfarben am Tag, Infrarot mit Stadtlichtern in der Nacht. Alle 10 Minuten, ca. 1–2 Std. Verzögerung."),
    "SatGeoW": dict(label="GeoColor West", group="Satellit", icon="🌎", kind="past", hours=48, step=600, wms=GIBS + "|GOES-West_ABI_GeoColor", opacity=1.0, sat=1,
                    demo="Satellit", credit="NASA GIBS / NOAA GOES",
                    info="GOES-West GeoColor (NASA GIBS) – besser für den Westen der USA und den Pazifik. Alle 10 Minuten, ca. 1–2 Std. Verzögerung."),
    "SatIR": dict(label="Infrarot", group="Satellit", icon="🌡", kind="past", hours=7, step=300, wms=(NC % "satellite") + "|goes_longwave_imagery", opacity=1.0, sat=1,
                  demo="Satellit", credit="NOAA nowCOAST / GOES",
                  info="GOES Ost + West Infrarot: Wolkenobergrenzen, Tag und Nacht. Alle 5 Minuten, kaum Verzögerung."),
    "SatVIS": dict(label="Sichtbar", group="Satellit", icon="☁️", kind="past", hours=7, step=300, wms=(NC % "satellite") + "|goes_visible_imagery", opacity=1.0, sat=1,
                   demo="Satellit", credit="NOAA nowCOAST / GOES", info="GOES Ost + West sichtbares Licht (nur tagsüber). Alle 5 Minuten."),
    "SatWV": dict(label="Wasserdampf", group="Satellit", icon="💧", kind="past", hours=7, step=300, wms=(NC % "satellite") + "|goes_water_vapor_imagery", opacity=1.0, sat=1,
                  demo="Satellit", credit="NOAA nowCOAST / GOES", info="GOES Wasserdampf: Feuchte in der mittleren Atmosphäre, Tiefdruckwirbel. Alle 5 Minuten."),
    "SatNebel": dict(label="Kurzwelle", group="Satellit", icon="🌫", kind="past", hours=7, step=300, wms=(NC % "satellite") + "|goes_shortwave_imagery", opacity=1.0, sat=1,
                     demo="Satellit", credit="NOAA nowCOAST / GOES", info="GOES Kurzwellen-Infrarot (3,9 µm): Nebel und tiefe Wolken in der Nacht, Brände. Alle 5 Minuten."),
    "SatSchnee": dict(label="Schnee/Eis", group="Satellit", icon="❄️", kind="past", hours=7, step=300, wms=(NC % "satellite") + "|goes_snow_ice_imagery", opacity=1.0, sat=1,
                      demo="Satellit", credit="NOAA nowCOAST / GOES", info="GOES Schnee- und Eis-Kanal: Schneedecke und Eiswolken (tagsüber). Alle 5 Minuten."),
    "SatLuftmasse": dict(label="Luftmassen", group="Satellit", icon="🌀", kind="past", hours=48, step=600, wms=GIBS + "|GOES-East_ABI_Air_Mass", opacity=1.0, sat=1,
                         demo="Satellit", credit="NASA GIBS / NOAA GOES", info="GOES-Ost Air Mass RGB: Luftmassen, Jetstream und Tiefdruckwirbel. Alle 10 Minuten, ca. 1–2 Std. Verzögerung."),
}
_US_DWD = ["Temperatur", "Wind", "Luftdruck", "UV"]     # DWD-Karten, die weltweit Daten haben
# ── Skalen für US-Karten, deren Dienst keine (lesbare) Legende liefert ──
# Farben aus den Legenden der Anbieter (IEM-Farbtabellen, NOAA-ArcGIS-Legenden); Beschriftung metrisch / US.
_MRMS = [("#0018ff", "1", "0.04"), ("#003cff", "2.5", "0.1"), ("#0096ff", "6", "0.25"), ("#00fea2", "13", "0.5"), ("#8afe00", "25", "1"),
         ("#fed800", "51", "2"), ("#fe6000", "76", "3"), ("#fe0006", "100", "4"), ("#fe0096", "150", "6"), ("#fe00d2", "200", "8"), ("#fe24fe", "250", "10")]
_CAT = [("#c1e9c1", "TSTM"), ("#66a366", "Marginal"), ("#ffe066", "Slight"), ("#ffa366", "Enhanced"), ("#e06666", "Moderate"), ("#ee99ee", "High")]
_PROB = [("#c5a392", "5 %"), ("#ffeb7f", "15 %"), ("#ff7f7f", "30 %"), ("#ff7fff", "45 %"), ("#c895f6", "60 %")]
_QPF = [("#7fff00", "0.25", "0.01"), ("#00ff00", "2.5", "0.1"), ("#088b00", "6", "0.25"), ("#104e8b", "13", "0.5"), ("#1e90ff", "19", "0.75"),
        ("#00b2ee", "25", "1"), ("#00eeee", "32", "1.25"), ("#8968cd", "38", "1.5"), ("#912cee", "44", "1.75"), ("#8b008b", "51", "2"),
        ("#8b0000", "64", "2.5"), ("#ff0000", "76", "3"), ("#ee4000", "100", "4"), ("#ff7f00", "130", "5"), ("#ce8500", "180", "7"),
        ("#ffd700", "250", "10"), ("#ffff00", "380", "15"), ("#ffc0b7", "510", "20")]
_CPC = lambda lo, hi: ([(c, l) for c, l in zip(lo, ["90 %", "", "70 %", "", "50 %", "", "33 %"])] + [("#a0a0a0", "Normal")] +
                       [(c, l) for c, l in zip(hi, ["33 %", "", "50 %", "", "70 %", "", "90 %"])])
SCALES = {
    "NEXRAD": ("Radar (dBZ)", None, [(c, str(v)) for c, v in zip(["#6376a8", "#4568a6", "#60b4d4", "#43d67e", "#0eb314", "#0b840e", "#327308", "#ffe200",
                                                                 "#ffac00", "#f80000", "#aa0000", "#ffeaff", "#f960fa", "#a400f7", "#05eaf0"], range(5, 80, 5))]),
    "Regen1h": ("Regen (mm)", "Regen (in)", _MRMS[:8]),
    "SF24": ("Regen (mm)", "Regen (in)", _MRMS),
    "Regen72h": ("Regen (mm)", "Regen (in)", _MRMS + [("#fe8cfe", "380", "15")]),
    "SPC1": ("Unwetterrisiko", None, _CAT), "SPC2": ("Unwetterrisiko", None, _CAT), "SPC3": ("Unwetterrisiko", None, _CAT),
    "SPCTornado": ("Tornado-Risiko", None, [("#79ba7a", "2 %"), ("#bd998a", "5 %"), ("#ffe481", "10 %"), ("#ff8080", "15 %"),
                                             ("#ff80ff", "30 %"), ("#c896f7", "45 %"), ("#104e8b", "60 %")]),
    "SPCHagel": ("Hagel-Risiko", None, _PROB), "SPCWind": ("Sturmböen-Risiko", None, _PROB),
    "Rauch": ("Rauch (µg/m³)", None, [(c, str(v)) for c, v in zip(["#c8b1aa", "#b69c95", "#a18379", "#8f6c61", "#7e5649", "#754536", "#7d3e2a",
                                                                   "#8b3a21", "#a23717", "#b03412", "#bb320b", "#c73107", "#db3304", "#ee3901"],
                                                                  [1, 12, 23, 34, 45, 56, 67, 78, 89, 100, 111, 122, 133, 150])]),
    "Feuerwetter": ("Feuerwetter", None, [("#e69800", "Erhöht"), ("#ff0000", "Kritisch"), ("#e600a8", "Extrem"), ("#732600", "Trockengewitter")]),
    "Winterwetter": ("Auswirkungen", None, [("#d2dfe7", "Winterwetter"), ("#faf5a3", "Gering"), ("#f7962f", "Mäßig"), ("#e61f26", "Stark"), ("#7853a1", "Extrem")]),
    "Schneehoehe": ("Schnee (cm)", "Schnee (in)", [("#abc1bf", "1", "0.4"), ("#66c1c4", "5", "2"), ("#63a9cb", "10", "4"), ("#5079c8", "25", "10"),
                                                   ("#3c3fc2", "50", "20"), ("#5720c3", "100", "39"), ("#7d01bb", "150", "59"), ("#b404b1", "250", "98"),
                                                   ("#a91377", "500", "197"), ("#992b50", "750", "295"), ("#8b4545", "1000", "394")]),
    "Feinstaub": ("PM2.5 (µg/m³)", None, [(c, str(v)) for c, v in zip(["#009900", "#bde539", "#f8ff4d", "#f6e74a", "#f18b3a", "#ea3625", "#de232c",
                                                                       "#ca2b45", "#b6335f", "#9b3260", "#731010"], [0, 9, 12, 18, 36, 54, 72, 108, 144, 180, 250])]),
    "Ozon": ("Ozon (ppb)", None, [(c, str(v)) for c, v in zip(["#105a96", "#0f82db", "#24a76e", "#72b800", "#b4d000", "#ded200", "#ff9100", "#fd5100",
                                                              "#e32f12", "#c3344a", "#9f3d82", "#99004c"], [0, 13, 26, 39, 52, 65, 78, 91, 104, 130, 156, 180])]),
    "Unwetter": ("Warnung", None, [("#ff0000", "Tornado"), ("#ffa500", "Schweres Gewitter"), ("#8b0000", "Sturzflut")]),
    "Duerre": ("Dürre", None, [("#9b634a", "Hält an"), ("#ffde63", "Entsteht"), ("#b2ad69", "Endet"), ("#ded4bc", "Bessert sich")]),
    "QPF1": ("Regen (mm)", "Regen (in)", _QPF[:14]), "QPF3": ("Regen (mm)", "Regen (in)", _QPF), "QPF7": ("Regen (mm)", "Regen (in)", _QPF),
    "CPCTemp": ("Kälter ↔ wärmer", None, _CPC(["#221852", "#2e216f", "#005da1", "#389fdc", "#77b5e2", "#a0c0df", "#bfcbe4"],
                                               ["#e7b168", "#e38b4b", "#da5731", "#c93b1a", "#b32e05", "#912600", "#702100"])),
    "CPCRegen": ("Trockener ↔ nasser", None, _CPC(["#4f2f2f", "#804000", "#934639", "#9b5031", "#bb6d33", "#d8a74f", "#f0d493"],
                                                  ["#b3d9ab", "#95ce7f", "#48b430", "#009620", "#007814", "#28600a", "#285300"])),
}
for _k, _sc in SCALES.items():
    _US[_k]["scale"] = _sc

for _k, _c in _US.items():
    _c.setdefault("region", "us")
    if _c.get("sat"):
        _c.update(bbox=_c.pop("box", US_SATBOX), w=US_SW, h=US_SH, pre=6, fmt="image/jpeg")
    else:
        _c.update(bbox=_c.pop("box", US_BOX), tr=1)       # durchsichtig über der Grundkarte
        _c.setdefault("w", US_W)
        _c.setdefault("h", US_H)
        if _c["bbox"] == US_SATBOX:
            _c.update(w=US_SW, h=US_SH)
    CAT["us:" + _k] = _c
for _k in _US_DWD:
    if _k in CAT:
        _c = dict(CAT[_k], region="us", bbox=US_BOX, w=US_W, h=US_H, wms=CAT[_k]["wms"] + "@us", demo=_k, tr=1)
        if _c.get("fallback"):
            _c["fallback"] = _c["fallback"] + "@us"
        _c["info"] = _c["info"].replace("ICON-EU", "ICON").replace("(Europa)", "(weltweit)")
        CAT["us:" + _k] = _c
CAT["us:Regenmenge"] = dict(label="Regen 6 h", group="Vorhersage", icon="💧", kind="model", step=21600, wms="dwd:Icon_reg025_fd_sl_TOTPREC06H@us",
                            opacity=0.8, legend="dwd:Icon_reg025_fd_sl_TOTPREC06H", region="us", bbox=US_BOX, w=US_W, h=US_H, tr=1, demo="Regenmenge", snap=True,
                            info="ICON (global): erwartete Niederschlagsmenge je 6 Stunden.")
EXT = {c["wms"]: c for c in CAT.values() if c.get("bbox")}


# ── aktive Region (Einstellung „Kartenregion“: auto / eu / us) ──
REGION_ENV = (os.environ.get("WM_REGION") or "auto").strip().lower()
_reg = {"t": 0.0, "v": "eu"}


def region_of(lat, lon):
    """Welche Region passt zu einem Ort: westlich von 30° W = Amerika, sonst Europa."""
    try:
        return "us" if float(lon) < -30 else "eu"
    except (TypeError, ValueError):
        return "eu"


_tl = threading.local()     # Region einer einzelnen Anfrage (Parameter r=eu|us)


def region():
    """Aktive Kartenregion für die Seite „Radar & Karten“. Fragt die Seite mit r=eu|us an, gilt diese Region –
    so bekommt sie nie Bilder der anderen Region (z. B. kurz nach dem Umstellen oder aus dem Browser-Cache)."""
    r = getattr(_tl, "r", None)
    if r:
        return r
    if time.time() - _reg["t"] > 5:
        try:
            v = (((S.get_settings() or {}).get("s") or {}).get("region") or REGION_ENV or "auto")
            if v not in ("eu", "us"):
                loc = S.load_config()
                v = region_of(loc.get("lat"), loc.get("lon"))
            _reg["v"] = v
        except Exception:
            pass
        _reg["t"] = time.time()
    return _reg["v"]


def _ik(key):
    """Öffentlicher Kartenname → interner Schlüssel der aktiven Region."""
    if not key or key.startswith("us:"):
        return key
    if region() == "us":
        return "us:" + key if ("us:" + key) in CAT else key
    return key


def _pub(key):
    return key[3:] if key.startswith("us:") else key


def _in_region(key):
    return CAT[key].get("region", "eu") == region()

_cache = {}
_clock = threading.Lock()
_pool = None
_tpool = None
_fpool = None         # Abrufe für Bildschirme (mit Zeitbudget, damit der Browser nie lange hängt)
_pre = {}
import collections
STAT = {"t0": time.time(), "dwd_ok": 0, "dwd_err": 0, "dwd_ms": 0.0, "inflight": 0, "waiting": 0, "tile_hit": 0, "tile_miss": 0, "tile_fail": 0}
LSTAT = {}            # Ebene -> Treffer / geladen / Fehler / Summe ms (nur kurze Zeit nach dem Start relevant, zählt seit Serverstart)
EVENTS = collections.deque(maxlen=120)
WARM_IMG = {"cycles": 0, "last_end": 0.0}
WARM = {"state": "wartet", "layer": "", "frame": 0, "frames": 0, "submitted": 0, "skipped": 0, "cycles": 0, "last_s": 0.0, "started": 0.0, "last_end": 0.0}


def _ev(kind, key, z, t, ms, src=None, info=""):
    EVENTS.appendleft({"ts": time.time(), "kind": kind, "layer": key, "z": z, "t": t, "ms": int(ms),
                       "src": src or ("Vorladen" if threading.current_thread().name.startswith("wm-tile") else "Browser"), "info": info})


BREAK = {"until": 0.0, "level": 0, "fails": collections.deque(maxlen=40), "trips": 0, "reason": ""}


HEALTH = {}           # Host -> Zustand des Kartendienstes (DWD, EUMETSAT)
_SVC = {"mapservices.weather.noaa.gov": "NOAA (SPC / NWS)", "maps.dwd.de": "DWD", "view.eumetsat.int": "EUMETSAT", "nowcoast.noaa.gov": "NOAA nowCOAST",
        "mesonet.agron.iastate.edu": "Iowa Mesonet", "gibs.earthdata.nasa.gov": "NASA GIBS"}


def _health(url, ok, err=""):
    try:
        host = urllib.parse.urlparse(url).hostname or "?"
    except Exception:
        host = "?"
    h = HEALTH.setdefault(host, {"ok_at": 0.0, "fail_at": 0.0, "streak": 0, "since": 0.0, "err": ""})
    now = time.time()
    if ok:
        h.update(ok_at=now, streak=0, since=0.0)
    else:
        h["streak"] += 1
        h["fail_at"] = now
        h["err"] = err[:160]
        if h["streak"] >= 5 and now - h["ok_at"] > 45 and not h["since"]:
            h["since"] = now          # seitdem gilt der Dienst als nicht erreichbar


_probe_tl = threading.local()


def _guard_http(orig):
    """Alle Abrufe bei DWD/EUMETSAT laufen hier durch: Zustand merken, und bei erkanntem Ausfall sofort abbrechen
    statt 15–25 s auf eine Zeitüberschreitung zu warten (sonst blockieren hängende Abrufe die Verbindungen des Browsers)."""
    def g(url, timeout=12, headers=None):
        try:
            host = urllib.parse.urlparse(url).hostname or ""
        except Exception:
            host = ""
        if host not in _SVC:
            return orig(url, timeout, headers)
        h = HEALTH.get(host)
        if h and h["since"] and not getattr(_probe_tl, "on", False):
            raise ConnectionError(_SVC[host] + " nicht erreichbar (Ausfall erkannt)")
        try:
            r = orig(url, min(timeout, 15), headers)
        except Exception as e:
            _health(url, False, str(e))
            raise
        if "html" in (r[1] or "").lower():
            _health(url, False, "Dienst meldet: derzeit nicht verfügbar")
        else:
            _health(url, True)
        return r
    return g


def _probe_loop():
    """Ist ein Dienst ausgefallen, jede Minute mit einer winzigen Anfrage prüfen, ob er wieder da ist."""
    _probe_tl.on = True
    sat = next((k for k, c in CAT.items() if str(c.get("wms", "")).startswith("eum~")), None)
    probes = {"maps.dwd.de": "Niederschlagsradar", "view.eumetsat.int": sat, "nowcoast.noaa.gov": "us:Niederschlagsradar",
              "mesonet.agron.iastate.edu": "us:NEXRAD", "gibs.earthdata.nasa.gov": "us:SatGeo"}
    while True:
        time.sleep(30)
        for host, key in probes.items():
            h = HEALTH.get(host)
            if not (h and h["since"]) or not key:
                continue
            try:
                bb = (-10000000, 4500000, -9980000, 4520000) if key.startswith("us:") else (700000, 6600000, 720000, 6620000)
                png = _wms_png(CAT[key]["wms"], None, 8, 8, bbox=bb)
                if png:
                    BREAK["until"] = 0.0            # wieder da: Vorladen sofort fortsetzen
                    BREAK["level"] = 0
            except Exception:
                pass


LAG = collections.deque(maxlen=120)


def _lag_loop():
    """Misst, wie verzögert der Server auf Arbeit reagiert (sollte nahe 0 ms sein). Hohe Werte = Server überlastet."""
    while True:
        t = time.perf_counter()
        time.sleep(0.25)
        LAG.append((time.time(), max(0.0, (time.perf_counter() - t - 0.25) * 1000)))


def svc_down(host="maps.dwd.de"):
    h = HEALTH.get(host)
    return bool(h and h["since"])


def services():
    """Für die Seiten: welche Kartendienste gerade nicht erreichbar sind."""
    out = {}
    for host, h in HEALTH.items():
        out[_SVC.get(host, host)] = {"down": bool(h["since"]), "since": h["since"], "last_ok": h["ok_at"], "err": h["err"]}
    return out


_bo_cfg = {"t": 0.0, "on": True}


def backoff_enabled():
    """Automatische Pause erlaubt? (Schalter auf der Debug-Seite, Einstellung mapdebug.backoff)"""
    if time.time() - _bo_cfg["t"] > 5:
        try:
            _bo_cfg["on"] = ((S.get_settings() or {}).get("s") or {}).get("mapdebug", {}).get("backoff", True) is not False
        except Exception:
            pass
        _bo_cfg["t"] = time.time()
    return _bo_cfg["on"]


def backoff_active():
    return time.time() < BREAK["until"] and backoff_enabled()


def _note(ok, err=""):
    now = time.time()
    if ok:
        BREAK["fails"].clear()
        if BREAK["level"] and not backoff_active():
            BREAK["level"] = max(0, BREAK["level"] - 1)
        return
    BREAK["fails"].append(now)
    recent = [t for t in BREAK["fails"] if t > now - 60]
    if len(recent) >= 8 and not backoff_active() and backoff_enabled():      # 8 Fehler in einer Minute: Kartendienst überlastet oder drosselt
        BREAK["level"] = min(BREAK["level"] + 1, 5)
        BREAK["until"] = now + 60 * (2 ** (BREAK["level"] - 1))   # 1, 2, 4, 8, 16 Min. Pause fürs Vorladen
        BREAK["trips"] += 1
        BREAK["reason"] = err[:120]
        BREAK["fails"].clear()


def _dget(url, timeout, hdr):
    try:
        host = urllib.parse.urlparse(url).hostname or ""
    except Exception:
        host = ""
    hh = HEALTH.get(host)
    if hh and hh["since"] and not getattr(_probe_tl, "on", False):
        raise ConnectionError(_SVC.get(host, host) + " nicht erreichbar (Ausfall erkannt)")
    STAT["waiting"] += 1
    with S._dwd_sem:
        STAT["waiting"] -= 1
        STAT["inflight"] += 1
        t0 = time.time()
        try:
            r = S.http_get(url, timeout=timeout, headers=hdr)
            if "html" in (r[1] or "").lower():          # Wartungsseite statt Karte („steht derzeit nicht zur Verfügung“)
                STAT["dwd_err"] += 1
                _note(False, "Wartungsseite")
                return r
            STAT["dwd_ok"] += 1
            _note(True)
            return r
        except Exception as e:
            STAT["dwd_err"] += 1
            if "Ausfall erkannt" not in str(e):
                _note(False, str(e))
            raise
        finally:
            STAT["inflight"] -= 1
            STAT["dwd_ms"] += (time.time() - t0) * 1000


def init(server_module):
    global S, _pool, _tpool, _fpool
    S = server_module
    _pool = ThreadPoolExecutor(int(os.environ.get("MAP_WORKERS", "6")))
    _tpool = ThreadPoolExecutor(int(os.environ.get("MAP_TILE_WORKERS", "3")), thread_name_prefix="wm-tile")
    _fpool = ThreadPoolExecutor(8, thread_name_prefix="wm-fetch")
    S.http_get = _guard_http(S.http_get)
    threading.Thread(target=_lag_loop, daemon=True).start()
    if not S.DEMO:
        threading.Thread(target=_probe_loop, daemon=True).start()
    if not S.DEMO:
        threading.Thread(target=_janitor, daemon=True).start()
        if DISK_MB < 200:
            print(f"Hinweis: MAP_DISK_MB={DISK_MB} ist sehr klein – der Kartenverlauf passt dann nicht ganz hinein "
                  "und Bilder werden öfter neu geladen.", flush=True)
    if not S.DEMO and os.environ.get("MAP_WARM", "1") != "0":
        threading.Thread(target=_warm, daemon=True).start()
        if TILE_WARM:
            threading.Thread(target=_warm_tiles, daemon=True).start()


# ── Archiv: alle Bilder ausgewählter Karten dauerhaft speichern (Rückblick im Player) ──
ARCH_ON = os.environ.get("MAP_ARCHIVE", "0") == "1"
ARCH_DAYS = max(1, int(os.environ.get("MAP_ARCHIVE_DAYS", "14")))
ARCH_MB = int(os.environ.get("MAP_ARCHIVE_MB", "8000"))
ARCH_DEFAULT = ["Niederschlagsradar", "RadarRV", "Blitzdichte", "SatGeo", "SatIR", "SatKonv", "SatBlitz", "SatRegen", "SatWolken"]
_aenv = os.environ.get("MAP_ARCHIVE_LAYERS", "").strip()
_atimes = {}
_aput = 0


def _arch_set():
    if not ARCH_ON:
        return set()
    if _aenv.lower() == "all":
        return {k for k, c in CAT.items() if c.get("kind") == "past" and not c.get("hidden")}
    names = [x.strip() for x in _aenv.split(",") if x.strip()] or ARCH_DEFAULT
    names = names + ["us:" + k for k in names]
    return {k for k in names if CAT.get(k, {}).get("kind") == "past"}


def _arch_root():
    return os.environ.get("MAP_ARCHIVE_DIR") or os.path.join(os.environ.get("DATA_DIR", "/tmp"), "archive")


def _tc(t_iso):
    return t_iso.replace("-", "").replace(":", "")


def _arch_file(key, t_iso):
    d = os.path.join(_arch_root(), key.replace(":", "_"))
    base = os.path.join(d, _tc(t_iso))
    for ext in (".jpg", ".png"):
        if os.path.exists(base + ext):
            return base + ext
    return None


def _arch_save(key, t_iso, png):
    global _aput
    if not t_iso or key not in _arch_set():
        return
    try:
        d = os.path.join(_arch_root(), key.replace(":", "_"))
        os.makedirs(d, exist_ok=True)
        p = os.path.join(d, _tc(t_iso) + (".jpg" if png[:2] == b"\xff\xd8" else ".png"))
        if os.path.exists(p):
            return
        with open(p + ".tmp", "wb") as f:
            f.write(png)
        os.replace(p + ".tmp", p)
        _atimes.pop(key, None)
        _aput += 1
        if _aput % 200 == 0:
            _arch_prune()
    except Exception:
        pass


def _arch_get(key, t_iso):
    if not t_iso or key not in _arch_set():
        return None
    p = _arch_file(key, t_iso)
    if not p:
        return None
    try:
        with open(p, "rb") as f:
            return f.read()
    except Exception:
        return None


def _arch_times(key):
    """Sortierte Zeitpunkte (datetime, UTC), die im Archiv liegen. Im Demo-Modus künstlich (7 Tage)."""
    if key not in _arch_set():
        return []
    c = CAT[key]
    hit = _atimes.get(key)
    if hit and hit[0] > time.time():
        return hit[1]
    out = []
    if S.DEMO:
        step = max(1800, int(c.get("step", 600)))
        now = datetime.now(timezone.utc)
        t = datetime.fromtimestamp(now.timestamp() // step * step, timezone.utc) - timedelta(days=7)
        while t < now - timedelta(hours=c.get("hours", 8)):
            out.append(t)
            t += timedelta(seconds=step)
    else:
        try:
            for n in os.listdir(os.path.join(_arch_root(), key.replace(":", "_"))):
                if n.endswith((".jpg", ".png")):
                    try:
                        out.append(datetime.strptime(n[:16], "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc))
                    except ValueError:
                        pass
        except OSError:
            pass
        out.sort()
    _atimes[key] = (time.time() + 30, out)
    return out


def _arch_prune():
    """Alte Bilder löschen (älter als MAP_ARCHIVE_DAYS) und die Gesamtgröße unter MAP_ARCHIVE_MB halten."""
    root = _arch_root()
    try:
        cut = time.time() - ARCH_DAYS * 86400
        fl, tot = [], 0
        for k in os.listdir(root):
            d = os.path.join(root, k)
            if not os.path.isdir(d):
                continue
            for n in os.listdir(d):
                p = os.path.join(d, n)
                try:
                    st = os.stat(p)
                except OSError:
                    continue
                if n.endswith(".tmp") or st.st_mtime < cut:
                    try:
                        os.remove(p)
                    except OSError:
                        pass
                    continue
                fl.append((n, st.st_size, p))
                tot += st.st_size
        cap = ARCH_MB * 1048576
        if tot > cap:
            for n, sz, p in sorted(fl):          # Dateiname beginnt mit der Zeit → älteste zuerst
                try:
                    os.remove(p)
                    tot -= sz
                except OSError:
                    pass
                if tot <= cap * 0.92:
                    break
        _atimes.clear()
    except OSError:
        pass


def archive_info(key):
    key = _ik(key)
    ts = _arch_times(key)
    if not ts:
        return {"layer": key, "n": 0}
    return {"layer": key, "n": len(ts), "first": _utc(ts[0]), "last": _utc(ts[-1])}


def _src(wms):
    """(Basis-URL, Layername, Header) – 'eum~…' = EUMETSAT, 'https://…|layer' = anderer Dienst (USA), sonst DWD.
    Ein Anhang '@us' kennzeichnet nur die Kopie einer DWD-Karte mit anderem Ausschnitt."""
    wms = wms.split("@", 1)[0]
    if "|" in wms:
        base, lay = wms.split("|", 1)
        return base, lay, {}
    if wms.startswith("eum~"):
        return EUM_WMS, wms[4:], {"Referer": "https://view.eumetsat.int/"}
    return WMS, wms, {"Referer": "https://www.dwd.de/"}


def _times(layer):
    """Zeitpunkte eines Layers: DWD wie bisher, EUMETSAT und US-Dienste aus der GetCapabilities-Datei des Dienstes."""
    layer = layer.split("@", 1)[0]
    if "|" in layer:
        base, lay, hdr = _src(layer)

        def load_caps():
            xml, _ = S.http_get(base + "?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities", timeout=40, headers=hdr)
            return xml
        xml = S.cached(("caps", base), 240, load_caps)
        return S.parse_caps_times(xml, lay.split(",")[0]) or None
    if not layer.startswith("eum~"):
        return S.layer_times(layer)
    def load():
        xml, _ = S.http_get(EUM_WMS + "?service=WMS&version=1.3.0&request=GetCapabilities", timeout=40, headers=_src(layer)[2])
        return xml
    xml = S.cached(("eumcaps",), 240, load)
    return S.parse_caps_times(xml, layer[4:]) or None


def _drain(maxwait=1800):
    """Wartet, bis die Vorlade-Warteschlange (fast) leer ist."""
    t0 = time.time()
    while time.time() - t0 < maxwait:
        try:
            if _pool._work_queue.qsize() < 3:
                return
        except Exception:
            return
        time.sleep(2)


def _warm():
    """Beim Start und danach alle 5 Min.: alle Karten vorab laden (Server-Speicher + Platte unter /data/mapcache).
    Runde 1 holt überall die jüngsten Bilder (Karte sofort nutzbar), Runde 2 den kompletten Verlauf (z. B. 48 Std.)."""
    time.sleep(8)
    while True:
        while backoff_active():
            time.sleep(5)
        order = sorted((k for k in CAT if _in_region(k)), key=lambda k: (CAT[k].get("group") not in ("Radar", "Satellit"), CAT[k].get("kind") == "model"))
        for full in (False, True):
            for k in order:
                c = CAT[k]
                if c.get("hidden") or _pub(k) in hidden_layers() or not _in_region(k):
                    continue
                if full and (c["kind"] in ("static", "model") or c.get("group") not in ("Radar", "Satellit", "Gefahren")):
                    continue
                try:
                    if not full and c.get("legend"):
                        scale(k)
                    if c["kind"] == "static":
                        if not full:
                            _safe_img(k, "", False)
                    else:
                        frames(k, full)          # stößt _prefetch an
                except Exception:
                    pass
                if full:
                    _drain()
                else:
                    time.sleep(0.3)
            _drain()
        _disk_prune()
        _arch_prune()
        WARM_IMG.update(cycles=WARM_IMG["cycles"] + 1, last_end=time.time())
        time.sleep(120)


def _utc(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse(s):
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def catalog():
    reg = region()
    layers = [dict(key=_pub(k), **{x: v[x] for x in ("label", "group", "icon", "kind", "info", "opacity", "credit", "hours") if x in v},
                   click=("warn" if v.get("click") == "nws" else v.get("click")), legend=bool(v.get("legend") or v.get("scale")),
                   ik="k:" + _pub(k), gid="g-" + {"Radar": "rad", "Satellit": "sat", "Gefahren": "gef", "Vorhersage": "vor", "Umwelt": "umw"}.get(v.get("group"), "x"), sat=bool(v.get("sat")), arch=(k in _arch_set()),
                   **({"tile": {"url": EUM_WMS, "layer": v["wms"][4:], "fmt": "image/png" if v.get("tr") else "image/jpeg", "tr": bool(v.get("tr"))}}
                      if v.get("sat") and v["wms"].startswith("eum~") else {}),
                   **({"tile": {"tpl": "/api/map/tile?layer=" + _pub(k) + "&r=" + reg + "&z={z}&x={x}&y={y}&t={t}", "always": v.get("kind") == "static", "xyz": True}}
                      if tile_ok(k) and not v.get("sat") else {}),
                   **({"bounds": [[v["bbox"][2], v["bbox"][0]], [v["bbox"][3], v["bbox"][1]]]} if v.get("bbox") else {}))
              for k, v in CAT.items() if not v.get("hidden") and v.get("region", "eu") == reg]
    bounds = [[US_BOX[2], US_BOX[0]], [US_BOX[3], US_BOX[1]]] if reg == "us" else BOUNDS
    return {"bounds": bounds, "groups": GROUPS, "layers": layers, "hoursMax": HOURS_MAX, "demo": S.DEMO, "region": reg,
            "k3d": [dict(key=k, label=l, color=c, on=d) for k, _w, l, c, d in K3D] if reg == "eu" else []}


def _grid(now, step, past_s, fut_s, snap_lag=0):
    last = datetime.fromtimestamp((now.timestamp() - snap_lag) // step * step, timezone.utc)
    out, t = [], last - timedelta(seconds=past_s)
    while t <= last + timedelta(seconds=fut_s):
        out.append(t)
        t += timedelta(seconds=step)
    return out


def _icon_run(now):
    """Start des letzten abgeschlossenen ICON-Laufs (Daten stehen ca. 2 h nach Laufbeginn bereit)."""
    avail = now - timedelta(hours=2)
    return avail.replace(hour=(avail.hour // 6) * 6, minute=0, second=0, microsecond=0)


def frames(key, full=False, hours=None, start=None, end=None):
    key = _ik(key)
    c = CAT.get(key)
    if not c:
        raise ValueError("layer")
    pk = _pub(key)
    if c["kind"] == "static":
        return {"key": pk, "frames": [{"t": "", "kind": "now", "url": "/api/map/img?layer=" + pk + "&r=" + region()}], "now": 0}
    now = datetime.now(timezone.utc)
    step = c["step"]
    if c["kind"] in ("past", "sat"):
        lo, hi = now - timedelta(hours=c["hours"], minutes=10), now + timedelta(minutes=2)
    elif c["kind"] == "nowcast":
        lo, hi = now - timedelta(hours=c["past"], minutes=10), now + timedelta(hours=c["fut"])
    else:
        lo, hi = now - timedelta(seconds=max(5400, step)), now + timedelta(hours=96)
        if c.get("back_days"):
            lo = now - timedelta(days=c["back_days"], hours=1)
    use_primary, times, sel = False, None, None
    if not S.DEMO and not c.get("nocaps"):
        for layer in [x for x in (c["wms"], c.get("fallback")) if x]:
            try:
                t = _swr(("mapcaps", layer), 180, lambda l=layer: _times(l))
            except Exception:
                t = None
            if t:
                times = t
                if layer != c["wms"]:
                    use_primary = True       # p=1 → Bild vom Ausweich-Layer holen
                break
    if times:
        sel = [t for t in times if lo <= t <= hi]
        if c.get("snap"):          # nur volle Zeitschritte (z. B. 6-Stunden-Summen)
            sel = [t for t in sel if int(t.timestamp()) % step == 0] or sel
        if c["kind"] in ("model", "day"):
            sel = sel[:96]
        if not sel:
            sel = times[-(int(c.get("hours", 3) * 3600 // step) + 1):]
    elif c["kind"] == "day":
        d0 = datetime.fromtimestamp(now.timestamp() // 86400 * 86400, timezone.utc)
        sel = [d0 + timedelta(days=i - c.get("back_days", 0)) for i in range(4 + c.get("back_days", 0) if c.get("back_days") else 4)]
        if c.get("back_days"):
            sel = [d0 - timedelta(days=k) for k in range(c["back_days"], -1, -1)]
    elif c["kind"] == "model":
        run = _icon_run(now)
        sel = [run + timedelta(seconds=i * step) for i in range(max(4, 78 * 3600 // step))]
    elif c["kind"] == "sat":
        base = datetime.fromtimestamp(now.timestamp() // step * step, timezone.utc)
        sel = [base - timedelta(seconds=step * k) for k in range(c["hours"] * 3600 // step, 0, -1)]
    elif c["kind"] == "past":
        sel = _grid(now, step, c["hours"] * 3600, 0, snap_lag=c.get("lag", 45 if c.get("sat") else 8) * 60)
    else:
        sel = _grid(now, step, c["past"] * 3600, c["fut"] * 3600, snap_lag=8 * 60)
    out = []
    for t in sel:
        kind = "fcst" if t > now + timedelta(minutes=3) else "past"
        q = {"layer": pk, "t": _utc(t)}
        if use_primary:
            q["p"] = "1"
        out.append({"t": _utc(t), "kind": kind, "url": "/api/map/img?" + urllib.parse.urlencode({**q, "r": region()})})
    _LASTF[(key, full)] = out
    if not S.DEMO and out and pk not in hidden_layers():
        _prefetch(key, out, full)
    arch = _arch_times(key) if c["kind"] == "past" else []
    if arch and (start or hours):
        have = {f["t"] for f in out}
        if start and end:
            lo2, hi2 = _parse(start), _parse(end)
            out = [f for f in out if lo2 <= _parse(f["t"]) <= hi2]
            have = {f["t"] for f in out}
        else:
            lo2 = now - timedelta(hours=min(int(hours), ARCH_DAYS * 24))
            hi2 = _parse(out[0]["t"]) if out else now
        extra = []
        for t in arch:
            if lo2 <= t <= hi2 and _utc(t) not in have:
                q = {"layer": pk, "t": _utc(t)}
                extra.append({"t": _utc(t), "kind": "past", "url": "/api/map/img?" + urllib.parse.urlencode({**q, "r": region()})})
        out = sorted(extra + out, key=lambda f: f["t"])
        # lange Zeiträume ausdünnen (höchstens ~300 Bilder, das neueste bleibt)
        if len(out) > 300:
            stp = -(-len(out) // 300)
            keep = out[::-1][::stp][::-1]
            out = keep
    nowi = max([i for i, f in enumerate(out) if f["kind"] == "past"] or [0])
    return {"key": pk, "frames": out, "now": nowi, "arch": bool(arch)}


def _bbox(ext=None):
    w, e, so, n = ext or (WEST, EAST, SOUTH, NORTH)
    x0, y0 = S.merc_xy(so, w)
    x1, y1 = S.merc_xy(n, e)
    return x0, y0, x1, y1


_last_err = {}


def _wms_png(wms, t_iso, w=IMG_W, h=IMG_H, style=None, ref=None, bbox=None):
    """Holt ein Kartenbild. style = Stilname statt Standard, ref = REFERENCE_TIME (ICON-Läufe). Fehlertext landet in _last_err."""
    base_key = wms
    ec = EXT.get(wms) or {}
    if ec and bbox is None:
        w, h = ec.get("w", w), ec.get("h", h)
    base, wms, hdr = _src(wms)
    n = len(wms.split(","))
    params = {"SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "FORMAT": ec.get("fmt", "image/png"), "TRANSPARENT": "false" if (ec and not ec.get("tr")) else "true",
              "LAYERS": wms, "STYLES": style if style else ",".join([""] * n), "CRS": "EPSG:3857", "BBOX": ",".join("%.2f" % v for v in (bbox or _bbox(ec.get("bbox")))),
              "WIDTH": str(w), "HEIGHT": str(h)}
    if t_iso:
        params["TIME"] = t_iso
    if ref:
        params["REFERENCE_TIME"] = ref
    data, _ = _dget(base + "?" + urllib.parse.urlencode(params), 25, hdr)
    if data[:4] == b"\x89PNG" or data[:2] == b"\xff\xd8":
        return data
    if ec.get("fmt") and ec["fmt"] != "image/png":        # Server mag das Format nicht → PNG versuchen
        ec = dict(ec, fmt="image/png")
        params["FORMAT"] = "image/png"
        data, _ = _dget(base + "?" + urllib.parse.urlencode(params), 40, hdr)
        if data[:4] == b"\x89PNG":
            return data
    _last_err[(base_key, t_iso, style, ref)] = data[:300].decode("utf-8", "replace")
    return None


def _feature_text(wms, t_iso, fx=0.5, fy=0.55):
    """Messwert an einem Punkt (GetFeatureInfo, Text) – zeigt, ob der Layer dort überhaupt Daten hat und in welcher Einheit."""
    base, wms, hdr = _src(wms)
    x0, y0, x1, y1 = _bbox()
    params = {"SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetFeatureInfo", "LAYERS": wms.split(",")[0], "QUERY_LAYERS": wms.split(",")[0], "STYLES": "",
              "INFO_FORMAT": "text/plain", "FEATURE_COUNT": "1", "I": str(int(IMG_W * fx)), "J": str(int(IMG_H * fy)), "WIDTH": str(IMG_W), "HEIGHT": str(IMG_H),
              "CRS": "EPSG:3857", "BBOX": ",".join("%.2f" % v for v in (x0, y0, x1, y1))}
    if t_iso:
        params["TIME"] = t_iso
    with S._dwd_sem:
        data, _ = S.http_get(base + "?" + urllib.parse.urlencode(params), timeout=15, headers=hdr)
    return " ".join(data.decode("utf-8", "replace").split())[:400]


def _wms_variants(c, wms, t_iso):
    """Gleiche Anfrage mit Ausweich-Parametern, falls der DWD die einfache Form ablehnt (Stilname, REFERENCE_TIME)."""
    w, h = c.get("w", IMG_W), c.get("h", IMG_H)
    png = _wms_png(wms, t_iso or None, w, h)
    if png is None and c.get("style") and wms == c["wms"]:
        png = _wms_png(wms, t_iso or None, w, h, style=c["style"])
    if png is None and t_iso and c["kind"] in ("model", "day"):
        ref = _utc(_parse(t_iso).replace(hour=0, minute=0, second=0, microsecond=0))
        png = _wms_png(wms, t_iso, w, h, style=c.get("style"), ref=ref)
    return png


_dir = None
_puts = 0


def _disk_dir():
    global _dir
    if _dir is None:
        d = os.environ.get("MAP_CACHE_DIR") or os.path.join(os.environ.get("DATA_DIR", "/tmp"), "mapcache")
        try:
            os.makedirs(d, exist_ok=True)
            _dir = d
        except Exception:
            _dir = ""
    return _dir


def _dpath(k):
    import hashlib
    return os.path.join(_disk_dir(), hashlib.sha1(repr(k).encode()).hexdigest() + ".bin")


def _cache_get(k):
    with _clock:
        v = _cache.get(k)
    if v is None and not S.DEMO and _disk_dir():
        try:
            p = _dpath(k)
            with open(p, "rb") as f:
                exp = float(f.readline())
                data = f.read()
            v = (exp, data)
            if exp > time.time():
                with _clock:
                    _cache[k] = v
        except Exception:
            v = None
    return v


def _cache_fresh(k, margin=0):
    """Liegt der Eintrag noch mindestens `margin` Sekunden gültig im Cache? Liest von der Platte nur die erste Zeile."""
    lim = time.time() + margin
    with _clock:
        v = _cache.get(k)
    if v is not None:
        return v[0] > lim
    if S.DEMO or not _disk_dir():
        return False
    try:
        with open(_dpath(k), "rb") as f:
            return float(f.readline()) > lim
    except Exception:
        return False


_prune_at = [0.0]
_plock = threading.Lock()
PRUNE_EVERY = 600          # Sekunden zwischen zwei Aufräumläufen


def _disk_prune(force=False):
    """Räumt den Platten-Cache auf: löscht abgelaufene Bilder, Bilder älter als MAP_KEEP_DAYS und
    halbfertige .tmp-Dateien und hält die Gesamtgröße unter MAP_DISK_MB (älteste zuerst)."""
    if not force and time.time() - _prune_at[0] < PRUNE_EVERY:
        return
    if not _plock.acquire(blocking=False):
        return
    try:
        _prune_at[0] = time.time()
        d = _disk_dir()
        if not d:
            return
        now = time.time()
        old_cut = now - max(KEEP_DAYS, 0.05) * 86400
        fl, removed, freed = [], 0, 0

        def rm(p, sz):
            nonlocal removed, freed
            try:
                os.remove(p)
                removed += 1
                freed += sz
                return True
            except OSError:
                return False
        with os.scandir(d) as it:
            for e in it:
                try:
                    if not e.is_file(follow_symlinks=False):
                        continue
                    st = e.stat()
                except OSError:
                    continue
                if e.name.endswith(".tmp"):
                    if st.st_mtime < now - 600:
                        rm(e.path, st.st_size)
                    continue
                if not e.name.endswith(".bin"):
                    continue
                if st.st_mtime < old_cut:
                    rm(e.path, st.st_size)
                    continue
                exp = None
                try:
                    with open(e.path, "rb") as f:
                        exp = float(f.readline())
                except (OSError, ValueError):
                    pass
                if exp is not None and exp < now - 3600:          # seit über 1 Std. abgelaufen → wird nie mehr genutzt
                    rm(e.path, st.st_size)
                    continue
                fl.append((st.st_mtime, st.st_size, e.path))
        tot = sum(x[1] for x in fl)
        cap = DISK_MB * 1048576
        if tot > cap:
            for _, sz, p in sorted(fl):
                if rm(p, sz):
                    tot -= sz
                if tot <= cap * 0.9:
                    break
        if removed:
            print(f"Karten-Cache aufgeräumt: {removed} Dateien, {freed / 1048576:.0f} MB frei, jetzt {tot / 1048576:.0f} MB (Grenze {DISK_MB} MB)", flush=True)
    except Exception:
        pass
    finally:
        _plock.release()


def _janitor():
    """Eigener Aufräum-Thread – unabhängig vom Vorladen, das bei vielen Karten sehr lange laufen kann."""
    time.sleep(30)
    while True:
        _disk_prune(force=True)
        try:
            _arch_prune()
        except Exception:
            pass
        time.sleep(PRUNE_EVERY)


def _cache_put(k, png, ttl):
    global _puts
    exp = time.time() + ttl
    with _clock:
        _cache[k] = (exp, png)
        tot = sum(len(v[1]) for v in _cache.values()) if (len(_cache) % 40 == 0 or len(_cache) > 60000) else 0
        if tot > CACHE_MB * 1048576 or len(_cache) > 60000:
            for old in list(_cache)[:max(60, len(_cache) // 8)]:       # zuerst die am längsten gespeicherten
                _cache.pop(old, None)
    if not S.DEMO and _disk_dir():
        try:
            p = _dpath(k)
            with open(p + ".tmp", "wb") as f:
                f.write(("%f\n" % exp).encode())
                f.write(png)
            os.replace(p + ".tmp", p)
            _puts += 1
            if _puts % 300 == 0 and time.time() - _prune_at[0] > 60:      # bei viel Verkehr zwischendurch prüfen
                threading.Thread(target=_disk_prune, args=(True,), daemon=True).start()
        except Exception:
            pass


KEEP_DAYS = float(os.environ.get("MAP_KEEP_DAYS", "14"))


def _ttl(c, t_iso):
    """Wie lange ein Bild/eine Kachel gültig bleibt. Vergangene Zeitschritte ändern sich nicht mehr."""
    if not t_iso:
        return 600 if c["kind"] == "static" else 240      # „aktuell“-Ebenen (Warnungen, Blitze …)
    tt = _parse(t_iso)
    now = datetime.now(timezone.utc)
    if c["kind"] in ("model", "day") and tt > now - timedelta(hours=1):
        return 3 * 3600                                  # Vorhersage: neu erst mit dem nächsten Modelllauf
    if tt > now:
        return 600                                       # Nowcast (alle 5 Min. neu gerechnet)
    if tt > now - timedelta(minutes=30):
        return 900                                       # ganz frisch: kann noch nachgeliefert werden
    return KEEP_DAYS * 86400


def img(key, t_iso, primary):
    key = _ik(key)
    c = CAT.get(key)
    if not c:
        raise ValueError("layer")
    ck = (key, t_iso, primary)
    hit = _cache_get(ck)
    if hit and hit[0] > time.time():
        return hit[1]
    if S.DEMO:
        png = demo_png(key, t_iso)
        ttl = 3600
    elif (png := _arch_get(key, t_iso)) is not None:
        ttl = 6 * 3600
    else:
        alt = c.get("fallback")
        wms = alt if (primary and alt) else c["wms"]
        try:
            png = _wms_variants(c, wms, t_iso)
            if png is None and not primary and alt and c["kind"] == "model":
                png = _wms_png(alt, t_iso or None, c.get("w", IMG_W), c.get("h", IMG_H))
        except Exception:
            if hit:
                return hit[1]       # Dienst gestört: älteren Stand zeigen
            raise
        if png is None:
            return hit[1] if hit else None
        ttl = _ttl(c, t_iso)
        old = bool(t_iso) and _parse(t_iso) < datetime.now(timezone.utc) - timedelta(minutes=12)
        if old and len(png) > 2000:
            _arch_save(key, t_iso, png)
    _cache_put(ck, png, ttl)
    return png


def tile_ok(key):
    c = CAT.get(_ik(key)) or {}
    return bool(c) and not c.get("composite") and not c.get("hidden") and not str(c.get("wms", "")).startswith("eum~") and not S.DEMO


WAIT_S = float(os.environ.get("MAP_WAIT_S", "4"))
_flight = {}
_flock = threading.Lock()


def budget(key, fn, wait=None):
    """fn im Hintergrund ausführen und höchstens `wait` Sekunden warten. (Ergebnis, fertig?)
    Läuft der Abruf länger, geht er im Hintergrund weiter und landet im Cache – der Browser bekommt sofort eine Antwort.
    Sonst belegen langsame DWD-Abrufe die nur 6 Verbindungen, die Chrome je Server öffnet, und alle Seiten laden ewig."""
    with _flock:
        f = _flight.get(key)
        if f is None:
            f = _fpool.submit(fn)
            _flight[key] = f
            f.add_done_callback(lambda _f, k=key: _flight.pop(k, None))
    try:
        return f.result(timeout=WAIT_S if wait is None else wait), True
    except FutTimeout:
        return None, False


_swrc = {}
_swr_busy = set()


def _swr(key, ttl, fn, wait=5):
    """Wie S.cached, aber veraltete Werte kommen sofort zurück und werden im Hintergrund erneuert."""
    now = time.time()
    e = _swrc.get(key)
    if e and now - e[0] < ttl:
        return e[1]
    fut = None
    if key not in _swr_busy:
        _swr_busy.add(key)

        def run():
            try:
                v = fn()
                if v:
                    _swrc[key] = (time.time(), v)
                return v
            finally:
                _swr_busy.discard(key)
        fut = _fpool.submit(run)
    if e:
        return e[1]
    if fut:
        try:
            return fut.result(timeout=wait)
        except Exception:
            return None
    return None


def tile(key, z, x, y, t_iso):
    """Scharfe Web-Mercator-Kachel (512 px) direkt vom DWD – für Warnungen & Co. statt eines hochgezoomten Gesamtbildes."""
    key = _ik(key)
    if not tile_ok(key):
        raise ValueError("layer")
    z, x, y = int(z), int(x), int(y)
    if not (0 <= z <= 12 and 0 <= x < (1 << z) and 0 <= y < (1 << z)):
        raise ValueError("tile")
    c = CAT[key]
    ck = ("tile", key, t_iso, z, x, y)
    ls = LSTAT.setdefault(key, {"hit": 0, "miss": 0, "fail": 0, "ms": 0.0})
    hit = _cache_get(ck)
    if hit and hit[0] > time.time():
        ls["hit"] += 1
        STAT["tile_hit"] += 1
        return hit[1]
    world = 40075016.685578488
    size = world / (1 << z)
    x0, y1 = -world / 2 + x * size, world / 2 - y * size
    bb = (x0, y1 - size, x0 + size, y1)
    t0 = time.time()
    try:
        png = _wms_png(c["wms"], t_iso or None, 512, 512, bbox=bb)
        if png is None and c.get("style"):
            png = _wms_png(c["wms"], t_iso or None, 512, 512, style=c["style"], bbox=bb)
    except Exception as e:
        ls["fail"] += 1
        STAT["tile_fail"] += 1
        if "Ausfall erkannt" not in str(e):
            _ev("fail", key, z, t_iso, (time.time() - t0) * 1000, info=str(e)[:80])
        if hit:
            return hit[1]           # älterer Stand ist besser als eine Lücke
        raise
    ms = (time.time() - t0) * 1000
    if png is None:
        ls["fail"] += 1
        STAT["tile_fail"] += 1
        _ev("fail", key, z, t_iso, ms, info="keine Daten")
        return hit[1] if hit else None
    ls["miss"] += 1
    ls["ms"] += ms
    STAT["tile_miss"] += 1
    _ev("load", key, z, t_iso, ms, info="%d KB" % (len(png) // 1024))
    _cache_put(ck, png, _ttl(c, t_iso))
    return png


# ── Kacheln vorab laden (Modus „Scharf“ und Warnungen & Co.): mehrere Zoomstufen rund um die Orte ──
TILE_WARM = os.environ.get("MAP_TILE_WARM", "0") == "1"
TILE_ZOOMS = [int(z) for z in os.environ.get("MAP_TILE_ZOOMS", "5,6,7,8,9").split(",") if z.strip().isdigit()]   # Kachel-Zoom = Kartenzoom − 1
TILE_RADIUS_KM = float(os.environ.get("MAP_TILE_RADIUS_KM", "140"))
TILE_HOURS = float(os.environ.get("MAP_TILE_HOURS", "24"))
TILE_LAYERS = os.environ.get("MAP_TILE_LAYERS", "auto").strip()     # auto = Radar, Gefahren, DWD-Satellit | all | Liste (Komma)


_hid = {"t": 0.0, "v": frozenset()}


def hidden_layers():
    """Karten, die im Radar abgewählt sind – werden nicht vorgeladen (Einstellung radar.hidden)."""
    if time.time() - _hid["t"] > 20:
        try:
            h = ((S.get_settings() or {}).get("s") or {}).get("radar", {}).get("hidden") or []
            _hid["v"] = frozenset(k for k in h if isinstance(k, str))
        except Exception:
            pass
        _hid["t"] = time.time()
    return _hid["v"]


def _tile_layer_keys():
    hid = hidden_layers()
    return [k for k in _tile_layer_keys_all() if _pub(k) not in hid and k in CAT and _in_region(k)]


def _tile_layer_keys_all():
    if TILE_LAYERS == "all":
        return [k for k in CAT if tile_ok(k)]
    if TILE_LAYERS in ("", "auto"):
        return [k for k in CAT if tile_ok(k) and (CAT[k].get("group") in ("Radar", "Gefahren", "Satellit") or CAT[k]["kind"] == "static")]
    return [_ik(k.strip()) for k in TILE_LAYERS.split(",") if tile_ok(k.strip())]


def _ll_tile(lat, lon, z):
    n = 1 << z
    lr = math.radians(max(-85.0, min(85.0, lat)))
    return (lon + 180.0) / 360.0 * n, (1.0 - math.log(math.tan(lr) + 1.0 / math.cos(lr)) / math.pi) / 2.0 * n


def tiles_around(lat, lon, z, radius_km=None):
    """Alle Kachel-Koordinaten (x, y) eines Zoomlevels im Umkreis um einen Ort."""
    r = radius_km or TILE_RADIUS_KM
    dlat = r / 111.0
    dlon = r / (111.0 * max(0.2, math.cos(math.radians(lat))))
    xa, yb = _ll_tile(lat - dlat, lon - dlon, z)
    xb, ya = _ll_tile(lat + dlat, lon + dlon, z)
    n = 1 << z
    return [(x, y) for x in range(max(0, int(xa)), min(n - 1, int(xb)) + 1) for y in range(max(0, int(ya)), min(n - 1, int(yb)) + 1)]


def _tile_centers():
    out = []
    try:
        cur = [S.load_config()] + list((S.get_settings() or {}).get("locations") or [])
        for l in cur:
            if l and isinstance(l.get("lat"), (int, float)) and isinstance(l.get("lon"), (int, float)):
                out.append((float(l["lat"]), float(l["lon"])))
    except Exception:
        pass
    return out or [(S.DEFAULT_LOCATION["lat"], S.DEFAULT_LOCATION["lon"])]


def _safe_tile(key, z, x, y, t):
    if backoff_active() or svc_down():
        return
    try:
        tile(key, z, x, y, t)
    except Exception:
        pass


def _tile_frames(key, cached_only=False):
    """Zeitschritte, die der Player im Kachel-Modus abfragt: die letzten 4 Std. komplett, davor im 10-Minuten-Raster."""
    c = CAT[key]
    if c["kind"] == "static":
        return [""]
    try:
        fr = (_LASTF.get((key, True)) or []) if cached_only else frames(key, True).get("frames", [])
    except Exception:
        return []
    now = datetime.now(timezone.utc)
    out = []
    for f in fr:
        try:
            tt = _parse(f["t"])
        except Exception:
            continue
        age = (now - tt).total_seconds()
        if age > TILE_HOURS * 3600:
            continue
        if age <= 4 * 3600 or int(tt.timestamp() // 60) % 10 == 0:
            out.append(f["t"])
    return sorted(out, reverse=True)


def _tdrain(maxwait=600):
    t0 = time.time()
    while time.time() - t0 < maxwait:
        try:
            if _tpool._work_queue.qsize() < 8:
                return
        except Exception:
            return
        time.sleep(1)


def _warm_tiles():
    """Kacheln vorab holen: neueste Zeitschritte zuerst, kleine Zoomstufen zuerst; alle 60 s neu (neue Radarbilder)."""
    time.sleep(15)
    while True:
        try:
            centers = _tile_centers()
            WARM.update(state="lädt", started=time.time(), submitted=0, skipped=0)
            for k in _tile_layer_keys():
                while backoff_active() or svc_down():
                    WARM["state"] = "Pause – DWD nicht erreichbar" if svc_down() else "Pause – Kartendienst lehnt ab"
                    time.sleep(5)
                WARM["state"] = "lädt"
                tf = _tile_frames(k)
                WARM.update(layer=k, frames=len(tf), frame=0)
                for t in tf:
                    WARM["frame"] += 1
                    deep = not t or t >= (datetime.now(timezone.utc) - timedelta(hours=4)).strftime("%Y-%m-%dT%H:%M:%SZ")
                    for z in sorted(TILE_ZOOMS):
                        if z >= 9 and not deep:
                            continue
                        for lat, lon in centers:
                            for x, y in tiles_around(lat, lon, z):
                                if _cache_fresh(("tile", k, t, z, x, y), 120):
                                    WARM["skipped"] += 1
                                    continue
                                while _tpool._work_queue.qsize() > 300 or backoff_active() or svc_down():
                                    time.sleep(0.5)
                                _tpool.submit(_safe_tile, k, z, x, y, t)
                                WARM["submitted"] += 1
                WARM["state"] = "wartet auf Abschluss"
                _tdrain(300)
            WARM.update(last_s=time.time() - WARM["started"], last_end=time.time(), cycles=WARM["cycles"] + 1)
        except Exception:
            pass
        WARM["state"] = "Pause (2 Min.)"
        time.sleep(120)


def _disk_scan():
    d = _disk_dir()
    n = sz = 0
    if d:
        try:
            with os.scandir(d) as it:
                for e in it:
                    if e.name.endswith(".bin"):
                        n += 1
                        try:
                            sz += e.stat().st_size
                        except OSError:
                            pass
        except Exception:
            pass
    return n, sz


_covc = {}


def debug_info(cov=False):
    now = time.time()
    with _clock:
        keys = list(_cache.items())
    mem = {}
    tot_b = 0
    for k, v in keys:
        lk = k[1] if k and k[0] == "tile" else (k[0] if k else "?")
        kind = "tile" if k and k[0] == "tile" else "img"
        e = mem.setdefault(str(lk), {"tile": 0, "img": 0, "bytes": 0})
        e[kind] += 1
        e["bytes"] += len(v[1])
        tot_b += len(v[1])
    out = {
        "now": now, "uptime": now - STAT["t0"], "demo": bool(S.DEMO),
        "config": {"zooms": TILE_ZOOMS, "radius_km": TILE_RADIUS_KM, "hours": TILE_HOURS, "layers": TILE_LAYERS, "warm": TILE_WARM,
                   "dwd_parallel": int(os.environ.get("MAP_DWD_PARALLEL", "8")), "cache_mb": CACHE_MB, "disk_mb": DISK_MB,
                   "workers": getattr(_pool, "_max_workers", 0), "tile_workers": getattr(_tpool, "_max_workers", 0), "centers": _tile_centers()},
        "stat": dict(STAT),
        "queues": {"img": _pool._work_queue.qsize() if _pool else 0, "tile": _tpool._work_queue.qsize() if _tpool else 0},
        "warm": dict(WARM),
        "mem": {"entries": len(keys), "bytes": tot_b, "by_layer": mem},
        "layers": {k: dict(v) for k, v in LSTAT.items()},
        "events": list(EVENTS)[:80],
        "errors": [{"k": str(k[0]), "t": str(k[1]), "msg": v} for k, v in list(_last_err.items())[-6:]],
        "archive": {k: (_arch_times(k) and len(_arch_times(k))) or 0 for k in sorted(_arch_set())} if not S.DEMO else {},
        "warm_img": dict(WARM_IMG, queued=len(_queued)),
        "hidden": sorted(hidden_layers()),
        "labels": {k: {"label": v.get("label", k), "group": v.get("group", ""), "icon": v.get("icon", ""), "kind": v.get("kind", "")}
                   for k, v in CAT.items() if not v.get("hidden")},
    }
    out["services"] = services()
    out["region"] = region()
    recent = [v for t, v in LAG if t > now - 60]
    out["lag"] = {"max": round(max(recent), 1) if recent else 0, "avg": round(sum(recent) / len(recent), 1) if recent else 0}
    out["backoff"] = {"enabled": backoff_enabled(), "active": backoff_active(), "until": BREAK["until"], "level": BREAK["level"], "trips": BREAK["trips"], "reason": BREAK["reason"]}
    if cov:
        _covc["want"] = now
        if not _covc.get("thread"):
            _covc["thread"] = threading.Thread(target=_cov_loop, daemon=True)
            _covc["thread"].start()
        if _covc.get("v"):
            out.update(_covc["v"])
            out["cov_at"] = _covc.get("t", 0)
    return out


def _cov_calc():
    """Abdeckung zählen – nur aus dem, was schon bekannt ist (kein Abruf beim DWD)."""
    now = time.time()
    n, sz = _disk_scan()
    centers = _tile_centers()
    zl = sorted(TILE_ZOOMS)
    per = {z: [xy for lat, lon in centers for xy in tiles_around(lat, lon, z)] for z in zl}
    deep_cut = (datetime.now(timezone.utc) - timedelta(hours=4)).strftime("%Y-%m-%dT%H:%M:%SZ")
    res = {}
    for k in _tile_layer_keys():
        tf = _tile_frames(k, cached_only=True)
        zs = {}
        for z in zl:
            have = exp = 0
            for t in tf:
                if z >= 9 and t and t < deep_cut:
                    continue
                for x, y in per[z]:
                    exp += 1
                    if _cache_fresh(("tile", k, t, z, x, y)):
                        have += 1
            zs[z] = [have, exp]
        res[k] = {"frames": len(tf), "zooms": zs}
    imgs = {}
    for k, c in CAT.items():
        if c.get("hidden"):
            continue
        fr = _LASTF.get((k, False)) or []
        pre = c.get("pre")
        if pre and fr:
            cut = (_parse(fr[-1]["t"]) - timedelta(hours=pre)).strftime("%Y-%m-%dT%H:%M:%SZ")
            fr = [f for f in fr if f["t"] >= cut]
        imgs[k] = [sum(1 for f in fr if _cache_fresh(_frame_ck(k, f))), len(fr)]
    _covc.update(t=now, v={"disk": {"files": n, "bytes": sz}, "coverage": res, "images": imgs})


def _cov_loop():
    """Läuft nur, solange jemand die Debug-Seite offen hat; rechnet höchstens alle 30 s."""
    while time.time() - _covc.get("want", 0) < 120:
        try:
            _cov_calc()
        except Exception:
            pass
        time.sleep(30)
    _covc["thread"] = None


def _frame_ck(key, f):
    q = dict(urllib.parse.parse_qsl(f["url"].split("?", 1)[1]))
    return (key, q.get("t", ""), bool(q.get("p")))


_queued = set()
_LASTF = {}          # zuletzt berechnete Zeitschrittliste je Karte (für die Debug-Seite, ohne Netzabruf)


def _prefetch(key, fr, full=False):
    """Alle Zeitschritte in den Cache holen, die fehlen oder in den nächsten Minuten ablaufen."""
    if not fr:
        return
    pre = None if full else CAT[key].get("pre")
    if pre:
        cut = (_parse(fr[-1]["t"]) - timedelta(hours=pre)).strftime("%Y-%m-%dT%H:%M:%SZ")
        fr = [f for f in fr if f["t"] >= cut]
    elif len(fr) > 150 and fr[-1]["t"]:
        # langer Verlauf: älter als 8 Std. nur das Raster, das der Player abspielt (8–24 Std. alle 10 Min., darüber alle 20 Min.)
        last = _parse(fr[-1]["t"])

        def keep(f):
            if not f["t"]:
                return True
            t = _parse(f["t"])
            age = (last - t).total_seconds() / 3600
            return age <= 8 or (t.minute % (10 if age <= 24 else 20) == 0)
        fr = [f for f in fr if keep(f)]
    for f in reversed(fr):
        ck = _frame_ck(key, f)
        if ck in _queued or _cache_fresh(ck, 150):
            continue
        _queued.add(ck)
        _pool.submit(_safe_img, key, ck[1], ck[2])


def _safe_img(key, t, p):
    if backoff_active():
        _queued.discard((key, t, p))
        return
    try:
        img(key, t, p)
    except Exception:
        pass
    finally:
        _queued.discard((key, t, p))


# ── Klick-Abfrage (GetFeatureInfo) ──
def info(key, lat, lng):
    c = CAT.get(_ik(key)) or {}
    kind = c.get("click")
    if not kind:
        return {"features": []}
    if S.DEMO:
        return demo_info("warn" if kind == "nws" else kind, lat, lng)
    if kind == "nws":
        return nws_info(lat, lng)
    w, h = (c.get("w", IMG_W), c.get("h", IMG_H)) if kind == "warn" else (IMG_W, IMG_H)
    x0, y0, x1, y1 = _bbox()
    mx, my = S.merc_xy(lat, lng)
    i = max(0, min(w - 1, int((mx - x0) / (x1 - x0) * w)))
    j = max(0, min(h - 1, int((y1 - my) / (y1 - y0) * h)))
    layers = ["dwd:Warnungen_Gemeinden"] if kind == "warn" else QUERY_STORM
    feats = []
    for lay in layers:
        params = {"SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetFeatureInfo", "LAYERS": lay, "QUERY_LAYERS": lay, "STYLES": "",
                  "INFO_FORMAT": "application/json", "FEATURE_COUNT": "20", "I": str(i), "J": str(j), "WIDTH": str(w), "HEIGHT": str(h),
                  "CRS": "EPSG:3857", "BBOX": ",".join("%.2f" % v for v in (x0, y0, x1, y1)), "BUFFER": "0" if kind == "warn" else "8"}
        try:
            with S._dwd_sem:
                data, _ = S.http_get(WMS + "?" + urllib.parse.urlencode(params), timeout=12, headers={"Referer": "https://www.dwd.de/"})
            import json as _j
            for f in (_j.loads(data).get("features") or []):
                p = {k: v for k, v in (f.get("properties") or {}).items() if isinstance(v, (str, int, float, bool)) or v is None}
                feats.append({"layer": lay.split(":")[-1], "props": p})
        except Exception:
            continue
    return {"features": feats}


def nws_info(lat, lng):
    """Klick auf die US-Warnkarte: aktive NWS-Warnungen für diesen Punkt (api.weather.gov), im Format der DWD-Warnungen."""
    sev = {"extreme": "4", "severe": "3", "moderate": "2", "minor": "1"}
    col = {"4": "violett", "3": "rot", "2": "orange", "1": "gelb"}
    url = "https://api.weather.gov/alerts/active?" + urllib.parse.urlencode({"point": "%.4f,%.4f" % (lat, lng)})
    try:
        data, _ = S.http_get(url, timeout=12, headers={"Accept": "application/geo+json"})
        d = json.loads(data)
    except Exception:
        return {"features": []}
    feats = []
    for f in (d.get("features") or [])[:12]:
        p = f.get("properties") or {}
        lv = sev.get((p.get("severity") or "").lower(), "1")
        feats.append({"layer": "Warnungen_Gemeinden", "props": {
            "GEN": (p.get("areaDesc") or "")[:160], "EVENT": (p.get("event") or "").upper(), "EC_SEVERITY": lv, "EC_AREA_COLOR": col[lv],
            "HEADLINE": p.get("headline") or p.get("event") or "", "DESCRIPTION": p.get("description") or "",
            "INSTRUCTION": p.get("instruction") or "", "ONSET": p.get("onset") or p.get("effective") or "",
            "EXPIRES": p.get("ends") or p.get("expires") or "", "SENDERNAME": p.get("senderName") or "National Weather Service"}})
    return {"features": feats}


def legend(key, horizontal=False):
    c = CAT.get(_ik(key)) or {}
    lay = c.get("legend")
    if not lay:
        return None
    ck = ("legend", lay, horizontal)
    hit = _cache_get(ck)
    if hit and hit[0] > time.time():
        return hit[1]
    if S.DEMO:
        w, h = (420, 26) if horizontal else (60, 220)
        stops = [(0, (60, 90, 220)), (0.4, (80, 200, 200)), (0.6, (250, 230, 70)), (1, (230, 70, 50))]
        rows = [bytes(sum(([*_lerp(stops, (x / w) if horizontal else (y / h))[:3], 255] for x in range(w)), [])) for y in range(h)]
        return S._png(w, h, rows)
    params = {"SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetLegendGraphic", "LAYER": lay, "FORMAT": "image/png", "TRANSPARENT": "true"}
    if horizontal:
        params["LEGEND_OPTIONS"] = "layout:horizontal;forceTitles:off;fontAntiAliasing:true;fontSize:17;dpi:96;bgColor:0xFFFFFF"
        params["WIDTH"], params["HEIGHT"] = "22", "22"
    base, params["LAYER"], hdr = _src(lay)
    data, _ = S.http_get(base + "?" + urllib.parse.urlencode(params), timeout=12, headers=hdr)
    if data[:4] != b"\x89PNG":
        return None
    _cache_put(ck, data, 3600)
    return data


def scale(key):
    """Skala als Daten (Farbe + Beschriftung) aus der JSON-Legende des GeoServers – das Frontend zeichnet sie selbst, passend zur Breite."""
    c = CAT.get(_ik(key)) or {}
    if c.get("scale"):                     # eigene Skala (US-Karten)
        t, ti, its = c["scale"]
        return {"title": t, "title_imp": ti or t, "own": True,
                "items": [{"c": it[0], "l": it[1], **({"li": it[2]} if len(it) > 2 else {})} for it in its]}
    lay = c.get("legend")
    if not lay:
        return None
    ck = ("scale", lay)
    hit = _cache_get(ck)
    if hit and hit[0] > time.time():
        return hit[1]
    if S.DEMO:
        stops = [(0, (60, 90, 220)), (0.4, (80, 200, 200)), (0.6, (250, 230, 70)), (1, (230, 70, 50))]
        items = [{"c": "#%02x%02x%02x" % tuple(int(v) for v in _lerp(stops, i / 13.0)[:3]), "l": str(i * 2 - 4)} for i in range(14)]
        return {"title": c.get("label", ""), "items": items}
    import json as _j
    base, name, hdr = _src(lay)
    params = {"SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetLegendGraphic", "LAYER": name, "FORMAT": "application/json"}
    data = None
    for attempt in range(2):
        try:
            data, _ = S.http_get(base + "?" + urllib.parse.urlencode(params), timeout=12, headers=hdr)
            break
        except Exception:
            time.sleep(0.6)
    if data is None:
        return None
    try:
        j = _j.loads(data)
    except Exception:
        return None
    leg = (j.get("Legend") or [{}])[0]
    items = []

    def lab(v):
        if v in (None, ""):
            return ""
        try:
            f = float(v)
            return ("%g" % f)
        except (TypeError, ValueError):
            return str(v)

    for rule in leg.get("rules") or []:
        for sym in rule.get("symbolizers") or []:
            r = sym.get("Raster")
            if r and (r.get("colormap") or {}).get("entries"):
                for e in r["colormap"]["entries"]:
                    try:
                        if float(e.get("opacity", "1")) <= 0.02:
                            continue
                    except ValueError:
                        pass
                    if e.get("color"):
                        items.append({"c": e["color"], "l": e.get("label") or lab(e.get("quantity"))})
                continue
            for k in ("Polygon", "Line", "Point"):
                sy = sym.get(k)
                if not sy:
                    continue
                col = sy.get("fill") or sy.get("stroke") or ((sy.get("graphics") or [{}])[0].get("fill")) or ((sy.get("graphics") or [{}])[0].get("stroke"))
                if col:
                    items.append({"c": col, "l": rule.get("title") or rule.get("name") or ""})
                break
    if not items:
        return None
    out = {"title": leg.get("title") or c.get("label", ""), "items": items[:80]}
    _cache_put(ck, out, 24 * 3600)
    return out


# ── Demo: synthetische Karten (ohne Netz) ──
def _field(w, h, fn):
    rows = []
    for y in range(h):
        row = bytearray()
        for x in range(w):
            row += bytes(fn(x / w, y / h))
        rows.append(bytes(row))
    return S._png(w, h, rows)


def _lerp(stops, v):
    v = max(0.0, min(1.0, v))
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        if v <= b:
            f = (v - a) / ((b - a) or 1)
            return tuple(int(ca[i] + (cb[i] - ca[i]) * f) for i in range(3))
    return stops[-1][1]


def demo_png(key, t_iso):
    c = CAT[key]
    key = c.get("demo") or _pub(key)
    ts = _parse(t_iso).timestamp() if t_iso else time.time()
    step = (ts / 300.0) % 1000.0
    w, h = 160, 120
    g = lambda x, y, cx, cy, r: math.exp(-(((x - cx) ** 2 * 1.3 + (y - cy) ** 2) / (r * r)) * 2.2)
    cells = lambda x, y: sum(s * g(x, y, (cx + 0.012 * (step % 70)) % 1.5 - 0.25, cy + 0.2 * math.sin(step / 30 + cx), r) for cx, cy, r, s in
                             [(-0.05, 0.55, 0.16, 0.95), (-0.35, 0.35, 0.12, 0.8), (-0.2, 0.8, 0.1, 0.7), (-0.6, 0.5, 0.15, 0.9)])
    key = {"RadarRV": "Niederschlagsradar", "RADOLAN-RW": "RADOLAN-RY", "SF24": "Regenmenge", "SFTag": "Regenmenge", "Regen24": "Regenmenge",
           "FlashArea": "Blitzdichte", "FlashGeo": "Blitzdichte", "Gewittercluster": "Blitzdichte", "NCEW": "Blitzdichte", "Autowarn": "Warnungen",
           "Biowetter": "Pollen", "UVcs": "UV", "Gefuehlt": "Temperatur", "GefuehltMax": "Temperatur", "GefuehltMin": "Temperatur"}.get(key, "Satellit" if c.get("sat") else key)
    kind = key
    if key in ("Niederschlagsradar", "WN-Produkt", "RADOLAN-RY", "Regenmenge") or key == "Stormtracking":
        def fn(x, y):
            v = cells(x, y)
            if v < 0.08:
                return (0, 0, 0, 0)
            r, gg, b = S._ramp(min(v, 1.0))
            return (r, gg, b, 225)
    elif key == "Blitzdichte":
        def fn(x, y):
            v = cells(x, y) * (1 if cells(x, y) > 0.7 else 0) * (0.6 + 0.4 * math.sin(x * 90 + step) * math.sin(y * 80))
            return (255, 220, 40, 235) if v > 0.55 else (0, 0, 0, 0)
    elif key == "Warnungen":
        def fn(x, y):
            for cx, cy, r, col in [(0.35, 0.4, 0.14, (255, 220, 0)), (0.7, 0.62, 0.1, (255, 140, 0)), (0.5, 0.25, 0.07, (235, 40, 40)), (0.2, 0.7, 0.09, (255, 220, 0))]:
                if ((x - cx) ** 2 * 1.3 + (y - cy) ** 2) < r * r:
                    return col + (150,)
            return (0, 0, 0, 0)
    elif key == "Pollen":
        def fn(x, y):
            v = 0.25 + 0.7 * y + 0.12 * math.sin(x * 9)
            return _lerp([(0, (140, 220, 120)), (0.5, (250, 230, 60)), (0.8, (250, 150, 40)), (1, (230, 60, 50))], v) + (170,)
    elif key == "Satellit":
        def fn(x, y):
            v = 0.5 + 0.5 * math.sin(x * 9 + step / 40) * math.sin(y * 7 - step / 55) + 0.3 * math.sin(x * 23) * math.sin(y * 19)
            v = max(0, min(1, v))
            return (int(40 + 200 * v),) * 3 + (255,)
    elif key == "Temperatur":
        def fn(x, y):
            return _lerp([(0, (60, 90, 220)), (0.4, (80, 200, 200)), (0.6, (250, 230, 70)), (1, (230, 70, 50))], 0.7 - 0.45 * y + 0.1 * math.sin(x * 8 + step / 90)) + (170,)
    elif key == "Wind":
        def fn(x, y):
            return _lerp([(0, (30, 70, 140)), (0.5, (60, 200, 170)), (1, (250, 220, 70))], 0.4 + 0.35 * math.sin(x * 6 - step / 50) * math.cos(y * 5)) + (190,)
    elif key == "Luftdruck":
        def fn(x, y):
            return _lerp([(0, (150, 60, 200)), (0.5, (70, 160, 230)), (1, (240, 240, 120))], 0.5 + 0.4 * math.sin(x * 4 + y * 3 + step / 80)) + (170,)
    elif key == "UV":
        def fn(x, y):
            return _lerp([(0, (40, 40, 90)), (0.5, (240, 200, 60)), (1, (255, 250, 200))], 0.8 - 0.5 * y + 0.2 * math.sin(x * 7 + step / 60)) + (180,)
    elif key.startswith("K3D_"):
        cells_pos = [((-0.05 + 0.012 * (step % 70)) % 1.5 - 0.25, 0.55 + 0.2 * math.sin(step / 30 - 0.05)), ((-0.35 + 0.012 * (step % 70)) % 1.5 - 0.25, 0.35 + 0.2 * math.sin(step / 30 - 0.35))]

        def fn(x, y):
            for cx, cy in cells_pos:
                d = ((x - cx) ** 2 * 1.3 + (y - cy) ** 2) ** 0.5
                if key == "K3D_cells" and d < 0.03:
                    return (255, 40, 0, 235)
                if key == "K3D_tracks" and cx - 0.2 < x < cx and abs(y - cy) < 0.006:
                    return (68, 170, 255, 235)
                if key in ("K3D_cone", "K3D_ell") and cx < x < cx + 0.2 and abs(y - cy) < 0.01 + 0.18 * (x - cx):
                    return (255, 68, 170, 90)
                if key == "K3D_ftrack" and cx < x < cx + 0.2 and abs(y - cy) < 0.006:
                    return (204, 68, 255, 235)
            return (0, 0, 0, 0)
    else:
        def fn(x, y):
            return (0, 0, 0, 0)
    return _field(w, h, fn)


def demo_info(kind, lat, lng):
    if kind == "warn":
        return {"features": [
            {"layer": "Warnungen_Gemeinden", "props": {"GEN": "Berlin", "EC_II": "51", "EVENT": "WINDBÖEN", "EC_SEVERITY": "3", "EC_AREA_COLOR": "orange", "EC_GROUP": "WIND",
                                                      "HEADLINE": "Amtliche WARNUNG vor WINDBÖEN", "DESCRIPTION": "Es treten Windböen mit Geschwindigkeiten um 65 km/h (18 m/s, 35 kn, Bft 8) aus westlicher Richtung auf.",
                                                      "INSTRUCTION": "Hinweis auf mögliche Gefahren: Es können einzelne Äste herabstürzen. Gegenstände im Freien sichern.",
                                                      "ONSET": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "EXPIRES": (datetime.now(timezone.utc) + timedelta(hours=7)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                                                      "PARAMETERNAME": "wind direction;gusts;exposed gusts", "PARAMETERVALUE": "north;~55 [km/h];~65 [km/h]", "CEILING": "9842.5197", "SENDERNAME": "Deutscher Wetterdienst (Demo)"}},
            {"layer": "Warnungen_Gemeinden", "props": {"GEN": "Berlin", "EC_II": "61", "EVENT": "STARKREGEN", "EC_SEVERITY": "2", "EC_AREA_COLOR": "gelb", "EC_GROUP": "REGEN",
                                                      "HEADLINE": "Amtliche WARNUNG vor STARKREGEN", "DESCRIPTION": "Es tritt Starkregen auf. Dabei werden Niederschlagsmengen zwischen 15 l/m² und 25 l/m² in 1 bis 3 Stunden erwartet.",
                                                      "INSTRUCTION": "", "ONSET": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "EXPIRES": (datetime.now(timezone.utc) + timedelta(hours=4)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                                                      "SENDERNAME": "Deutscher Wetterdienst (Demo)"}}]}
    return {"features": [{"layer": "K3D_EVAL_current_cells", "props": {"CELL_ID": "DE-4711", "SPEED": 48, "DIRECTION": 250, "II": 3, "DBZMAX": 58, "POH": 62, "MESHS": 2.4, "VIL": 41, "TAO": 35,
                                                                       "ET45": 9.1, "STATUS": "aktiv"}},
                          {"layer": "K3D_EVAL_fcst_track", "props": {"FCST_SPEED": 46, "FCST_DIR": 252, "TREND": "1"}}]}


# ── Routen ──
def handle_get(h, path, q):
    if not path.startswith("/api/map/"):
        return False
    _tl.r = q.get("r") if q.get("r") in ("eu", "us") else None
    try:
        return _handle_get(h, path, q)
    finally:
        _tl.r = None


def _handle_get(h, path, q):
    p = path[len("/api/map/"):]
    if p == "layers":
        h._json(catalog())
    elif p == "frames":
        try:
            hrs = int(q["hours"]) if q.get("hours") else None
        except ValueError:
            hrs = None
        st, en = q.get("from"), q.get("to")
        if st and en:
            _parse(st), _parse(en)
        else:
            st = en = None
        h._json(frames(q.get("layer", ""), hours=hrs, start=st, end=en))
    elif p == "archive":
        h._json(archive_info(q.get("layer", "")))
    elif p == "img":
        t = q.get("t", "")
        if t:
            _parse(t)   # Format prüfen
        key, prim = _ik(q.get("layer", "")), bool(q.get("p"))
        if key not in CAT:
            raise ValueError("layer")
        ck = (key, t, prim)
        hit = _cache_get(ck)
        if hit and hit[0] > time.time():
            png = hit[1]
        else:
            try:
                png, done = budget(ck, lambda: img(key, t, prim), 8)
            except Exception:
                png, done = None, True
            if png is None and hit:
                png = hit[1]                     # älterer Stand, solange der neue noch lädt
            if png is None and not done:
                return h._send(503, b"", "text/plain", "no-store") or True   # lädt noch – der Player versucht es später erneut
        if png is None:
            png = S._png(1, 1, [b"\x00\x00\x00\x00"])
            return h._send(200, png, "image/png", "max-age=30") or True
        old = bool(t) and _parse(t) < datetime.now(timezone.utc) - timedelta(minutes=15)
        h._send(200, png, "image/jpeg" if png[:2] == b"\xff\xd8" else "image/png", "max-age=43200, immutable" if old else "max-age=120")
    elif p == "status":
        h._send(200, json.dumps({"services": services(), "region": region()}).encode(), "application/json", "no-store")
    elif p == "debug":
        h._send(200, json.dumps(debug_info(q.get("cov") == "1"), default=str).encode(), "application/json", "no-store")
    elif p == "tile":
        t = q.get("t", "")
        if t:
            _parse(t)
        lk = _ik(q.get("layer", ""))
        z, x, y = int(q.get("z", "0")), int(q.get("x", "0")), int(q.get("y", "0"))
        ck = ("tile", lk, t, z, x, y)
        hit = _cache_get(ck)
        if hit and hit[0] > time.time():
            png = tile(lk, z, x, y, t)
        else:
            try:
                png, done = budget(ck, lambda: tile(lk, z, x, y, t))
            except Exception:
                png, done = None, True
            if png is None and hit:
                png = hit[1]
            if png is None:
                return h._send(404, b"", "text/plain", "no-store" if not done else "max-age=20") or True
        old = bool(t) and _parse(t) < datetime.now(timezone.utc) - timedelta(minutes=15)
        h._send(200, png, "image/jpeg" if png[:2] == b"\xff\xd8" else "image/png", "max-age=43200, immutable" if old else "max-age=120")
    elif p == "test":
        # Diagnose: probiert einen Layer direkt beim DWD aus (z. B. /api/map/test?layer=Wind)
        c = CAT.get(_ik(q.get("layer", ""))) or {}
        res = []
        now = datetime.now(timezone.utc)
        stp = int(c.get("step", 0))
        if c.get("kind") == "model":
            t = _utc(_icon_run(now) + timedelta(hours=3))
        elif stp >= 3600:      # Satellit (3 h) und Tageswerte (UV): letzter voller Zeitschritt, bei Satellit einer davor
            back = stp if c.get("kind") == "sat" else 0
            t = _utc(datetime.fromtimestamp(now.timestamp() // stp * stp - back, timezone.utc))
        else:
            t = ""
        tries = [("Standard", dict()), ("mit Stilname", dict(style=c.get("style"))), ("mit REFERENCE_TIME", dict(style=c.get("style"), ref=(t[:11] + "00:00:00Z") if t else None))]
        for name in [x for x in (c.get("wms"), c.get("fallback")) if x]:
            for label, kw in tries:
                if label != "Standard" and not (kw.get("style") or kw.get("ref")):
                    continue
                try:
                    png = _wms_png(name, t or None, style=kw.get("style"), ref=kw.get("ref"))
                    r = {"layer": name, "variante": label, "time": t, "ok": bool(png), "bytes": len(png) if png else 0}
                    if png and len(png) < 2500:
                        r["hinweis"] = "Bild fast leer (transparent) – Layer liefert hier keine sichtbaren Daten"
                        try:
                            r["messwert_mitte"] = _feature_text(name, t or None)
                        except Exception as e:
                            r["messwert_mitte"] = "Abfrage fehlgeschlagen: " + str(e)[:120]
                    if not png:
                        r["antwort"] = _last_err.get((name, t or None, kw.get("style"), kw.get("ref")), "")
                except Exception as e:
                    r = {"layer": name, "variante": label, "time": t, "ok": False, "error": str(e)[:200]}
                res.append(r)
                if r["ok"] and not r.get("hinweis"):
                    break
        h._json(res)
    elif p == "info":
        h._json(info(q.get("layer", ""), float(q.get("lat", "0")), float(q.get("lng", "0"))))
    elif p == "scale":
        try:
            r = scale(q.get("layer", ""))
        except Exception:
            r = None
        if r is None:
            return h._send(404, b"{}", "application/json") or True
        h._json(r, cache="max-age=600")
    elif p == "legend":
        png = legend(q.get("layer", ""), bool(q.get("h")))
        if png is None:
            return h._send(404, b"", "text/plain") or True
        h._send(200, png, "image/png", "max-age=3600")
    else:
        return False
    return True
