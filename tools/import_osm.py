"""Reduce an OSM 0.6 map JSON extract to the public geometry used by both views.

curl -L 'https://api.openstreetmap.org/api/0.6/map.json?bbox=103.8663,1.3187,103.87365,1.324' -o map.json
python3 tools/import_osm.py map.json
"""
import json
import math
from pathlib import Path
import sys

angle = math.radians(31.8)
C, S = math.cos(angle), math.sin(angle)


def project(node):
    east = (node["lon"] - 103.87004) * 111290
    south = (1.32143 - node["lat"]) * 110575
    return [round(C * east - S * south, 2), round(S * east + C * south, 2)]


def extract(elements):
    coords = {n["id"]: project(n) for n in elements if n["type"] == "node"}
    for w in elements:
        if w["type"] != "way":
            continue
        t = w.get("tags", {})
        path = [coords[n] for n in w["nodes"]]
        if not any(math.hypot(x, z) < 268 for x, z in path):
            continue
        way = {"id": w["id"], "p": path}
        if "building" in t and path[0] == path[-1]:
            way.update(kind="block", number=t.get("addr:housenumber", ""),
                       floors=t.get("building:levels", ""), shelter=t.get("amenity") == "shelter")
        elif t.get("highway") in ("primary", "secondary", "tertiary", "secondary_link",
                                  "residential", "service", "cycleway", "footway", "path"):
            way.update(kind={"service": "drive", "cycleway": "walk", "footway": "walk",
                             "path": "walk"}.get(t["highway"], "road"), name=t.get("name", ""))
        elif t.get("amenity") == "parking" or "leisure" in t:
            way.update(kind="lot" if t.get("amenity") else "park")
        else:
            continue
        yield way


if __name__ == "__main__":
    data = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    out = {"source": "© OpenStreetMap contributors · https://www.openstreetmap.org/copyright",
           "licence": "https://opendatacommons.org/licenses/odbl/1-0/",
           "centre": [103.87004, 1.32143], "degrees": 31.8,
           "features": list(extract(data["elements"]))}
    Path(__file__).with_name("geylang-bahru.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":"))+"\n", encoding="utf8", newline="\n")
