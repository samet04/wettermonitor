FROM python:3.12-slim

LABEL org.opencontainers.image.title="Wettermonitor" \
      org.opencontainers.image.version="2.0.1" \
      org.opencontainers.image.source="https://github.com/samet04/wettermonitor" \
      org.opencontainers.image.licenses="CC-BY-NC-SA-4.0"

ENV PYTHONUNBUFFERED=1 \
    PORT=8080 \
    DATA_DIR=/data \
    TZ=Europe/Berlin

RUN apt-get update \
 && apt-get install -y --no-install-recommends tzdata ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -r -u 10001 wetter \
 && mkdir /data && chown wetter /data

WORKDIR /srv
COPY app/ /srv/app/
# NAS-Dateirechte sind oft restriktiv – für den Container-Benutzer lesbar machen
RUN chmod -R a+rX /srv/app

# Startet als root, setzt den Besitzer von /data (auch bei eingebundenen Host-Ordnern) und
# wechselt dann zum Benutzer "wetter" (10001) – oder zu PUID/PGID, falls gesetzt.
VOLUME /data
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD python -c "import urllib.request,os;urllib.request.urlopen('http://127.0.0.1:%s/healthz'%os.environ.get('PORT','8080'),timeout=4)"

CMD ["python", "app/server.py"]
