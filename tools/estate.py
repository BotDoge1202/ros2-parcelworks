"""North-up vector map. All authored geometry uses the local axes in import_osm.py."""
from pathlib import Path
import json
import math

from parcelworks.demo import CLOSURE, LINKS, METRES

GEO = json.loads(Path(__file__).with_name("geylang-bahru.json").read_text(encoding="utf8"))
# The clipped extract ends one carriageway inside the junction. Continue it
# parallel to the opposite carriageway so simulated traffic can clear the box.
GEO["features"].append(dict(kind="road", name="Kallang Bahru", simulated=True,
                            p=[[101.79, 105.11], [125, 102.5], [161, 102.8],
                               [231, 104.1], [256, 104.7]]))
# Both renderers share the measured Block 69 frontage and bearing.
# Door positions and individual parking spaces are estimates.
outline = next(f["p"] for f in GEO["features"] if f.get("number") == "69")
centre = [sum(axis)/4 for axis in zip(*outline[:4])]
bearing = math.atan2(outline[1][1]-outline[0][1], outline[1][0]-outline[0][0])
GEO["market"] = dict(centre=centre, bearing=bearing, width=math.dist(*outline[:2]),
                     length=math.dist(*outline[1:3]), front=13.7, side=-33,
                     parking=[-17, -14.4, -11.8, -9.2, -6.6, -4, -1.4, 1.2,
                              3.8, 12.4, 15, 17.6, 20.2])
# Illustrative canopies. OSM footways give centre lines, not engineering roof outlines.
GEO["canopies"] = [[-57, -48, -57, -17], [-54, -12, -30, -12],
                   [-27, -46, -27, -24], [-27, -24, -27, -16], [-27, -9, -27, 35],
                   [-22, -51, 19, -51], [-23, 39, 9, 39]]
GEO["trees"] = [[x, y] for x in (78, 110) for y in range(-135, 151, 16) if not -8 < y < 28 and not 84 < y < 126]
GEO["trees"] += [[x, y] for y in (93, 127) for x in range(-159, 170, 17) if not 66 < x < 122]
GEO["trees"] += [[-81, -27], [-83, -45], [-84, -64], [-79, -84], [-43, -74],
                 [-36, -64], [-51, -63], [-86, 1], [-81, 13], [49, 31],
                 [58, 29], [38, 6], [41, 18], [28, 32], [-16, 82], [19, 83]]
GEO["tracks"] = LINKS
GEO["closure"] = [CLOSURE[0]*METRES-60, 42-CLOSURE[1]*METRES]
C = math.cos(math.radians(GEO["degrees"]))
S = math.sin(math.radians(GEO["degrees"]))


def point(u, v):
    return round(374 + 2.22*(u*C+v*S), 2), round(261 + 2.22*(v*C-u*S), 2)


def render(preview=False):
    out = ['''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 768 528" role="img"
 aria-label="Geylang Bahru Market and Food Centre, Kallang Bahru and nearby blocks. Approximate shelters and collection points. © OpenStreetMap contributors." font-family="Arial,sans-serif">
<defs>
 <pattern id="roof" width="3" height="4" patternUnits="userSpaceOnUse"><rect width="3" height="4" fill="#ffe0bc"/><path d="M0 0v4" stroke="#ecad78" stroke-width=".7"/></pattern>
 <g id="canopy"><circle cx=".5" cy="1.2" r="3.5" fill="#6f9e7660"/><circle r="3.3" fill="#8ac590"/><circle cx="-1" cy="-.8" r="2.5" fill="#b7dc9b"/></g>
</defs>
<rect x="-400" y="-400" width="1550" height="1400" fill="#e3efdc"/>
<g transform="translate(374 261) rotate(-31.8) scale(2.22)" stroke-linejoin="round" stroke-linecap="round">
<path d="M-78 -110H75V86H-125V20H-78Z" fill="#f6f1e6"/>''']
    add = out.append
    by = {k: [w for w in GEO["features"] if w["kind"] == k]
          for k in ("block", "road", "drive", "walk", "lot", "park")}

    def pts(ps):
        return " ".join(f"{a},{b}" for a, b in ps)

    for kind, color in (("lot", "#d7dedb"), ("park", "#c5e0a6")):
        for w in by[kind]:
            add(f'<polygon points="{pts(w["p"])}" fill="{color}"/>')
    for extra, fill in [(1.2, "#c9d6ce"), (0, "#ffffff")]:
        for kind, width in (("drive", 5), ("road", 10.5), ("walk", 2.2)):
            for w in by[kind]:
                add(f'<polyline points="{pts(w["p"])}" fill="none" stroke="{fill}" stroke-width="{width+extra}"/>')
    for w in by["road"]:
        add(f'<polyline points="{pts(w["p"])}" fill="none" stroke="#d3d8d6" stroke-width=".65" stroke-dasharray="3 3"/>')
    for x, z in GEO["trees"]:
        add(f'<use href="#canopy" x="{x}" y="{z}"/>')
    for w in by["block"]:
        num = w["number"]
        roof = "url(#roof)" if num == "69" else "#dfe8f2" if num in ("66","68","67","71") else "#e6e6e2"
        if w["shelter"]:
            roof = "#efe2c6"
        add(f'<polygon transform="translate(.6 1.7)" points="{pts(w["p"])}" fill="#9eafa9"/>')
        add(f'<polygon points="{pts(w["p"])}" fill="{roof}" stroke="#b6c6c8" stroke-width=".65"/>')
    m = GEO["market"]
    cx, cz = m["centre"]
    half = m["width"]/2
    add(f'<g transform="translate({cx} {cz}) rotate({math.degrees(bearing)})">')
    for side in (-1, 1):
        z = m["front"] if side == 1 else m["side"]
        add(f'<rect x="{side*half-1.8}" y="{z-5}" width="3.6" height="10" fill="#bb432d"/>')
    add('</g>')
    for z in m["parking"]:
        add(f'<rect x="23.3" y="{z-1.22}" width="4.7" height="2.44" fill="#bbbdb6" stroke="white" stroke-width=".34"/>')
    add('<path d="M23 6.9H29M23 8.4H29M23 9.9H29" stroke="#eeac41" stroke-width=".8"/>')
    add('<circle cx="-41" cy="-33" r="9.8" fill="none" stroke="#d7be94" stroke-width="2"/>')
    for x,y,a,b in GEO["canopies"]:
        add(f'<path d="M{x} {y}L{a} {b}" stroke="#4c969e" stroke-width="2.4" stroke-dasharray="1.8 2.5"/>')
    add('</g>')
    for x, y, label, angle, size in [(94, 13, "Geylang Bahru", 58.2, 18), (0, 110, "Kallang Bahru", -31.8, 18),
                                    (60, 56, "GB Point", -31.8, 14), (51,-21,"70",-31.8,16),
                                    (45,13,"P",0,14), (-68,-60,"67",-31.8,17), (-46,-129,"61",-31.8,16),
                                    (-151, 61, "65A", -31.8, 15)]:
        a,b=point(x,y)
        if 12 < b < 516:
            add(f'<text transform="translate({a} {b}) rotate({angle})" y="5" text-anchor="middle" font-weight="bold" font-size="{size}" fill="#596b73" stroke="white" stroke-width="4" paint-order="stroke">{label}</text>')
    for x,y,label in [(-40,27,"66"), (-10,-71,"68"), (14,63,"71")]:
        a,b=point(x,y)
        add(f'<g transform="translate({a} {b})"><rect x="-25" y="-15" width="50" height="30" rx="10" fill="#fff" stroke="#bcced1"/><text text-anchor="middle" y="7" font-size="21" font-weight="bold" fill="#243e4d">{label}</text></g>')
    add('''<g transform="translate(367 251) rotate(-31.8)" text-anchor="middle" font-weight="bold">
<rect x="-42" y="-28" width="84" height="56" rx="11" fill="#b94722"/><text y="-4" fill="white" font-size="22">69</text><text y="16" fill="white" font-size="17">Market</text></g>''')
    x,y=point(*GEO["closure"])
    add(f'<g id="gate" transform="translate({x} {y})" opacity="0"><circle r="13" fill="#b32e18" stroke="white" stroke-width="3"/><path d="M-6 0H6" stroke="white" stroke-width="4"/></g>')
    add('<g transform="translate(22 495)" stroke="#384e4a" stroke-width="2"><path d="M0 -6V0H55.5V-6" fill="none"/><text x="27" y="-8" fill="#384e4a" stroke="white" paint-order="stroke" text-anchor="middle" font-size="15" font-weight="bold">25 m</text></g>')
    if preview:
        for p, col in [([(-60,-33),(-57,-33),(-57,-51),(-27,-51),(-27,-12),(-39,-12)],"#097454"),
                       ([(-27,-51),(12,-51)],"#6744b4"),([(-27,-12),(-27,39),(-9,39)],"#167ea1")]:
            add(f'<polyline points="{pts([point(*q) for q in p])}" stroke="{col}" stroke-width="7" stroke-linejoin="round" fill="none"/>')
            a,b=point(*p[-1])
            add(f'<circle cx="{a}" cy="{b}" r="10" stroke="white" stroke-width="4" fill="{col}"/>')
        add('<text x="754" y="516" text-anchor="end" fill="#264842" stroke="white" paint-order="stroke" stroke-width="4" font-size="15">© OpenStreetMap contributors · openstreetmap.org/copyright</text>')
    return "\n".join(out + ["</svg>"])
