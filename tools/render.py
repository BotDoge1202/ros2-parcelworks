"""Generate the estate illustration and browser runs from the ROS planner."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src/parcelworks"))

from parcelworks.demo import BRIDGE, CLASSES, LOBBIES, METRES, SLOTS, TICK_SECONDS, scenario
from parcelworks.planner import at, score

COLORS = {"A1": "#6744b4", "B2": "#d84020", "C3": "#00716e"}


def snapshot(closed, slot, lobby, service):
    _, trips = scenario(closed, slot, lobby, service)
    result = []
    for t in trips:
        pickup = t.path.index(t.order.pickup)
        steps = sum(a != b for a, b in zip(t.path[pickup:], t.path[pickup+1:]))
        result.append(dict(
            name=t.robot.name, order=t.order.name, color=COLORS[t.robot.name],
            weight=t.order.weight, cold=t.order.chilled, capacity=t.robot.capacity,
            lobby=LOBBIES[t.order.drop], pickup=pickup, path=t.path,
            hold=next(i for i, p in enumerate(t.path) if p != t.path[0]) - 1,
            metres=steps * METRES,
        ))
    return dict(lobby=lobby, service=service, end=score(trips)[0], trips=result, closed=closed, slot=slot,
                seconds=TICK_SECONDS)


def point(cell):
    return 48 + 42*cell[0], 480 - 42*cell[1]


def render(data, tick):
    out = ["""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 768 528" role="img"
 aria-label="Geylang Bahru delivery map. Follow your order from Block 69 to the selected lift lobby." font-family="Arial, sans-serif">
<defs>
  <pattern id="wave" width="48" height="34" patternUnits="userSpaceOnUse">
    <path d="M4 12q6 4 14 0m5 13q7 4 17 0" fill="none" stroke="#82ccdf" stroke-width="3" stroke-linecap="round"/>
  </pattern>
  <pattern id="window" width="14" height="16" patternUnits="userSpaceOnUse">
    <path d="M1 1h10v9H1z" fill="#588697"/><path d="M1 1h10v3H1z" fill="#376079"/><path d="M0 11h13" stroke="white" stroke-width="3"/>
  </pattern>
  <g id="block">
    <path d="M-28 51h77v-98l-18 -9h-62z" fill="#11453f" opacity=".14"/>
    <rect x="-35" y="-39" width="70" height="87" rx="3" fill="#ffeac4"/>
    <path d="M-35 -39h70v9h-70zM-35 35h70v11h-70z" fill="#ee9567"/>
    <rect x="-33" y="-29" width="66" height="62" fill="url(#window)"/>
    <path d="M-35 -39l9 -15h67l-6 15z" fill="#fffdf3"/><path d="M35 -39l6 -15v87l-6 15z" fill="#bb8267"/>
    <path d="M-26 -45l4 -6h20l-3 6zm34 0 3 -6h21l-3 6z" fill="#b7cfd0"/>
    <path d="M-8 -34h16v81H-8z" fill="#fffbec"/><path d="M-5 34H5v13H-5z" fill="#455a71"/>
  </g>
  <g id="tree">
    <ellipse cx="4" cy="11" rx="14" ry="7" fill="#41714e" opacity=".2"/>
    <path d="M0 0v11" stroke="#695431" stroke-width="4"/>
    <circle r="13" fill="#237d65"/><circle cx="-3" cy="-4" r="11" fill="#57a66b"/>
    <circle cx="-5" cy="-8" r="6" fill="#a1ce67"/>
  </g>
  <g id="store">
    <rect x="-23" y="-12" width="46" height="30" rx="2" fill="#ffd092"/>
    <path d="M-19 14V-6H3v20zm27 4V-6h10v24z" fill="#386377"/>
    <path d="M-28 -8l6 -12h44l6 12v6h-56z" fill="#e45533"/>
    <path d="M-16 -18l-4 12m20 -12v12m16 -12 4 12" stroke="#fff3ce" stroke-width="8"/>
  </g>
</defs>
<rect width="768" height="528" fill="#d7eacc"/>
<path fill="#bfdeb6" d="M0 0h285l-61 66H101L0 178zM768 528H496l44 -45h129l99 -93zM0 328l120 69v131H0zM768 0H538v55l230 104z"/>
<path d="M384 0V528" stroke="#80bd97" stroke-width="142"/>
<path d="M384 0V528" stroke="#f5e6cf" stroke-width="128"/>
<rect x="325" width="118" height="528" fill="#62b9d4"/>
<rect x="325" width="118" height="528" fill="url(#wave)"/>
<path d="M48 0V528M720 0V528M132 102V438M636 102V438M258 0V528M300 0V528M468 0V528M510 0V528M0 102H768M0 270H768M0 438H768" stroke="#fff9e8" stroke-width="24"/>
<path d="M258 228h42m-42 84h42m168 -84h42m-42 84h42" stroke="#fff9e8" stroke-width="20"/>
<g stroke="#aa8564" stroke-width="4" fill="#fff6dc">"""]
    for y in (102, 270, 438):
        out.append(f'<rect x="319" y="{y-17}" width="130" height="34" rx="4"/>')
    out.append('</g>')
    for y in (186, 354):
        for x in (195, 573):
            out.append(f'<use href="#block" x="{x}" y="{y}"/>')
    for x, y in [(6, 145), (86, 178), (110, 194), (35, 380), (96, 399),
                 (710, 140), (665, 157), (684, 177), (684, 401), (742, 377),
                 (25, 64), (191, 65), (224, 57), (66, 477), (97, 488),
                 (278, 37), (281, 159), (279, 380), (489, 387), (493, 150),
                 (486, 50), (577, 61), (690, 58), (738, 38), (729, 475),
                 (238, 482), (210, 497), (509, 481), (553, 487), (22, 203)]:
        out.append(f'<use href="#tree" x="{x}" y="{y}"/>')
    for x, y in [(636, 207)]:
        out.append(f'<use href="#store" x="{x}" y="{y}"/>')
    out.append('<g font-weight="bold" text-anchor="middle">')
    for x, y, title, color, bg in [
        (65, 225, "Blk 66", "#19463f", "#fffdf2"),
        (65, 48, "Blk 68", "#19463f", "#fffdf2"),
        (66, 488, "Blk 71", "#19463f", "#fffdf2"),
        (653, 166, "69 Market", "#fff", "#126853"),
        (384, 40, "North bridge", "#17465d", "#c5eef6"),
        (384, 212, "Footbridge", "#17465d", "#c5eef6"),
        (384, 494, "South bridge", "#17465d", "#c5eef6")]:
        w = len(title)*10 + 18
        out.append(f'<rect x="{x-w//2}" y="{y-16}" width="{w}" height="31" rx="9" fill="{bg}"/>'
                   f'<text x="{x}" y="{y+6}" fill="{color}" font-size="18">{title}</text>')
    out.append('</g>')
    for t in data["trips"]:
        color = t["color"]
        shift = {"A1": 7, "B2": -4, "C3": 4}[t["name"]]
        pts = " ".join(f"{x},{y+shift}" for x, y in map(point, t["path"]))
        width = 6 if t["name"] == "B2" else 4
        out.append(f'<g id="track{t["name"]}"><polyline id="route{t["name"]}" points="{pts}" stroke="{color}" fill="none" stroke-linejoin="round" stroke-width="{width}" stroke-dasharray="9 5"/>')
        x, y = point(t["path"][-1])
        out.append(f'<g transform="translate({x} {y})" stroke="{color}" fill="white" stroke-width="4"><circle r="13"/><circle r="5" fill="{color}"/></g>')
        x, y = point(t["path"][t["pickup"]])
        out.append(f'<g transform="translate({x} {y})" stroke="{color}" stroke-width="3">'
                   '<path d="M0 -13L12 -6V7L0 13L-12 7V-6Z" fill="white"/><path d="M-12 -6L0 0L12 -6M0 0V13" fill="none"/></g></g>')
    x, y = point(BRIDGE)
    out.append(f'<g id="gate" transform="translate({x} {y})" opacity="0">'
               '<rect x="-30" y="-17" width="60" height="34" rx="5" fill="#29354b"/>'
               '<path d="M-10 -10L10 10M10 -10L-10 10" stroke="#ffdc6f" stroke-width="6"/></g>')
    for t in data["trips"]:
        x, y = point(at(t["path"], tick))
        out.append(f'<g id="bot{t["name"]}" transform="translate({x} {y})" fill="{t["color"]}">'
                   '<ellipse cy="14" rx="20" ry="8" fill="#183948" opacity=".23"/>'
                   '<path d="M-12 10v7m24 -7v7" stroke="#1b3942" stroke-width="9" stroke-linecap="round"/>'
                   '<rect x="-19" y="-20" width="38" height="35" rx="11" stroke="white" stroke-width="3"/>'
                   '<path d="M-6 -13H6" stroke="white" stroke-width="3" stroke-linecap="round"/>'
                   f'<text y="7" text-anchor="middle" font-size="18" font-weight="bold" fill="white">{t["name"]}</text></g>')
    return "\n".join(out + ["</svg>"])


def main():
    scenarios = [snapshot(closed, slot, lobby, service) for closed in (False, True)
                 for slot in SLOTS for lobby in LOBBIES.values() for service in CLASSES]
    svg = render(scenarios[0], 10)
    docs = ROOT / "docs"
    docs.mkdir(exist_ok=True)
    template = (ROOT / "tools/viewer.html").read_text(encoding="utf8")
    base_map = svg.split('<g id="trackA1">')[0]
    base_map += svg[svg.index('<g id="gate"'):svg.index('<g id="botA1"')] + "</svg>"
    html = template.replace("{{MAP}}", base_map).replace("{{DATA}}", json.dumps(scenarios))
    for name, content in [("index.html", html), ("preview.svg", svg)]:
        output = docs / name
        if "--check" in sys.argv:
            if output.read_text(encoding="utf8") != content:
                raise SystemExit(f"{name} needs regeneration with python3 tools/render.py")
        else:
            output.write_text(content, encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
