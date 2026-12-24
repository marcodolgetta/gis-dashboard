#!/usr/bin/env python3
"""
Build public/static-heat.json: the places NASA FIRMS marks as constant, non-fire heat sources
(steel mills, refineries, gas flares... FIRMS archive "type" 2 = static land source, 3 = offshore).

The dashboard uses this file to hide those spots from the wildfire layers and to draw the
"Industrial heat sites" layer, so visitors' browsers never have to query the FIRMS archive themselves.
These sites change slowly: re-run every few months.

    FIRMS_KEY=<your map key> python tools/build_static_heat.py          (Windows PowerShell: $env:FIRMS_KEY="..."; py tools\\build_static_heat.py)

The key is read from the environment only and is never written anywhere. Needs Python 3.8+, nothing to install.
"""
import csv, datetime as dt, io, json, os, sys, time, urllib.request

KEY = os.environ.get("FIRMS_KEY", "").strip()
if not KEY:
    sys.exit("Set FIRMS_KEY to your NASA FIRMS map key first.")
API = "https://firms.modaps.eosdis.nasa.gov"
SOURCES = ["VIIRS_NOAA20_SP", "VIIRS_NOAA21_SP"]
SAMPLES = int(os.environ.get("SAMPLES", "12"))      # single days spread over the last year of the archive
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "static-heat.json")


def get(url, timeout=300):
    req = urllib.request.Request(url, headers={"User-Agent": "gis-dashboard static-heat builder"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def wait_for_quota(need=200):
    """FIRMS allows 5000 transactions per 10 minutes per key; big requests count as several."""
    while True:
        try:
            s = json.loads(get(f"{API}/mapserver/mapkey_status/?MAP_KEY={KEY}", 30))
            left = s["transaction_limit"] - s["current_transactions"]
        except Exception:
            left = need
        if left >= need:
            return
        print(f"  waiting for the FIRMS quota ({left} left)...", flush=True)
        time.sleep(60)


def archive_end():
    t = get(f"{API}/api/data_availability/csv/{KEY}/VIIRS_NOAA20_SP", 60)
    for line in t.splitlines():
        if line.startswith("VIIRS_NOAA20_SP,"):
            return dt.date.fromisoformat(line.split(",")[2])
    sys.exit("Couldn't read the FIRMS archive dates: " + t[:200])


def main():
    end = archive_end()
    days = [end - dt.timedelta(days=2 + i * (360 // SAMPLES)) for i in range(SAMPLES)]
    cells, rows = set(), 0
    for d in days:
        for src in SOURCES:
            wait_for_quota()
            print(f"{d} {src} ...", end=" ", flush=True)
            t = get(f"{API}/api/area/csv/{KEY}/{src}/world/1/{d}")
            if not t.startswith("latitude"):
                print("skipped:", t.strip()[:120])
                continue
            n = 0
            for r in csv.DictReader(io.StringIO(t)):
                rows += 1
                if r.get("type") in ("2", "3"):
                    cells.add((round(float(r["latitude"]) * 100), round(float(r["longitude"]) * 100)))
                    n += 1
            print(f"{n} static detections", flush=True)
    flat = [v for c in sorted(cells) for v in c]
    data = {
        "about": "NASA FIRMS static (non-fire) heat sources, VIIRS archive types 2 and 3, as 0.01-degree cells: "
                 "cells = [lat*100, lon*100, lat*100, lon*100, ...]",
        "generated": dt.date.today().isoformat(),
        "samples": [d.isoformat() for d in days],
        "sources": SOURCES,
        "cells": flat,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"\n{len(cells)} cells from {rows} detections -> {os.path.normpath(OUT)} ({os.path.getsize(OUT) // 1024} KB)")


if __name__ == "__main__":
    main()
