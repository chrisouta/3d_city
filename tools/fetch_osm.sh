#!/bin/bash
# Download the OpenStreetMap extracts that build_city.py reads (about 14 MB).
# usage: tools/fetch_osm.sh RAW_DIR
# Data (c) OpenStreetMap contributors, ODbL 1.0
set -eu
OUT=${1:?usage: fetch_osm.sh RAW_DIR}; mkdir -p "$OUT/city" "$OUT/binhai"
API=https://overpass-api.de/api/interpreter
q() {  # file, query. The public server is often busy, so try a few times.
  for i in 1 2 3 4 5 6; do
    curl -sS -m 280 -A "city-model-script/1.0" --data-urlencode "data=[out:json][timeout:250];$2" "$API" -o "$1.part" || true
    if grep -q '"elements"' "$1.part"; then mv "$1.part" "$1"; echo "ok $1"; return; fi
    sleep 12
  done
  echo "failed: $1" >&2; exit 1
}
B=36.64,119.02,36.79,119.26
q "$OUT/city/buildings.json" "(way[\"building\"]($B);relation[\"building\"]($B);way[\"building:part\"]($B););out body geom;"
q "$OUT/city/roads.json" "(way[\"highway\"]($B);way[\"railway\"]($B););out body geom;"
q "$OUT/city/areas.json" "(way[\"natural\"]($B);way[\"waterway\"]($B);way[\"landuse\"]($B);way[\"leisure\"]($B);way[\"amenity\"]($B);way[\"tourism\"]($B);way[\"man_made\"]($B);way[\"historic\"]($B);relation[\"natural\"=\"water\"]($B);relation[\"waterway\"]($B);relation[\"leisure\"]($B);relation[\"landuse\"]($B););out body geom;"
q "$OUT/city/pois.json" "node[\"name\"]($B);out body;"
q "$OUT/city/extra.json" "(way[\"aeroway\"](36.60,119.02,36.79,119.26);way[\"attraction\"]($B);node[\"attraction\"]($B);way[\"barrier\"~\"wall|city_wall|fence\"](36.69,119.085,36.73,119.18);way[\"man_made\"]($B);way[\"power\"]($B);node[\"power\"=\"tower\"]($B);node[\"natural\"=\"tree\"]($B);node[\"highway\"=\"traffic_signals\"]($B);node[\"highway\"=\"street_lamp\"]($B);node[\"highway\"=\"crossing\"]($B);node[\"highway\"=\"bus_stop\"]($B);way[\"place\"=\"square\"]($B);way[\"area:highway\"]($B););out body geom;"
B=37.075,119.135,37.145,119.225
q "$OUT/binhai/buildings.json" "(way[\"building\"]($B);relation[\"building\"]($B);way(1115422419););out body geom;"
q "$OUT/binhai/roads.json" "(way[\"highway\"]($B);way[\"railway\"]($B););out body geom;"
q "$OUT/binhai/areas.json" "(way[\"natural\"]($B);way[\"waterway\"]($B);way[\"landuse\"]($B);way[\"leisure\"]($B);way[\"tourism\"]($B);way[\"man_made\"]($B);relation[\"natural\"]($B);relation[\"landuse\"]($B);relation[\"leisure\"]($B););out body geom;"
mkdir -p "$OUT/coast"; W=36.98,118.90,37.32,119.50
q "$OUT/coast/wide.json" "(way[\"natural\"=\"coastline\"](36.98,118.90,37.40,119.55);way[\"natural\"~\"water|wetland|beach|sand\"]($W);relation[\"natural\"~\"water|wetland\"]($W);way[\"landuse\"~\"salt_pond|aquaculture|basin|reservoir|industrial|port|harbour\"]($W);way[\"waterway\"~\"riverbank|river|canal\"]($W);way[\"highway\"~\"motorway|trunk|primary|secondary\"]($W););out body geom;"
q "$OUT/coast/power.json" "(node[\"generator:source\"=\"wind\"](36.98,118.95,37.25,119.40);way[\"man_made\"](37.03,119.05,37.20,119.30);way[\"power\"~\"line|plant|substation\"](37.05,119.10,37.16,119.25);node[\"power\"=\"tower\"](37.05,119.10,37.16,119.25););out tags geom;"
