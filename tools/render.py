"""Produce a self-contained replay and a GitHub preview from real planner output."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src/parcelworks"))

from parcelworks.demo import GATE, scenario
from parcelworks.planner import at, score

COLORS = ("#61e5bf", "#ffb760", "#80bfff")


def snapshot(closed):
    floor, trips = scenario(closed)
    finish, total = score(trips)
    return {
        "end": finish, "total": total,
        "trips": [{
            "name": t.robot.name, "order": t.order.name, "color": color,
            "capacity": t.robot.capacity, "weight": t.order.weight,
            "cold": t.robot.chilled, "pickup": t.path.index(t.order.pickup),
            "path": t.path,
        } for color, t in zip(COLORS, trips)]
    }


def point(cell):
    return 32 + 40*cell[0], 432 - 40*cell[1]


def render(data, tick):
    floor, _ = scenario()
    out = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 704 464" role="img" aria-label="Warehouse paths with three numbered robots">',
        '<defs><pattern id="grid" patternUnits="userSpaceOnUse" x="12" y="12" width="40" height="40">'
        '<path d="M40 0H0V40" fill="none" stroke="#233647"/><circle r="2" fill="#395267"/></pattern></defs>',
        '<rect width="704" height="464" rx="16" fill="#101f2c"/>',
        '<rect x="12" y="12" width="680" height="440" fill="url(#grid)" stroke="#314554"/>',
    ]
    for cell in sorted(floor.blocked):
        x, y = point(cell)
        out.append(f'<g transform="translate({x} {y})"><rect x="-18" y="-17" width="36" height="36" rx="4" fill="#23384b"/>'
                   '<rect x="-17" y="-18" width="34" height="31" rx="3" fill="#354d63" stroke="#4e697e"/>'
                   '<path d="M-12 -12h24M-12 7h24M0 -11V6" stroke="#23384b" stroke-width="2"/></g>')
    x, y = point(GATE)
    out.append(f'<g id="gate" transform="translate({x} {y})" opacity="0">'
               '<rect x="-19" y="-19" width="38" height="38" rx="4" fill="#612f32" stroke="#ff897f"/>'
               '<path d="M-9 -9L9 9M9 -9L-9 9" stroke="#ff948b" stroke-width="4"/></g>')
    for i, t in enumerate(data["trips"]):
        color = t["color"]
        shift = (0, -4, 4)[i]
        pts = " ".join(f"{x},{y+shift}" for x, y in map(point, t["path"]))
        out.append(f'<polyline id="route{i}" points="{pts}" stroke="{color}" fill="none" stroke-linejoin="round" stroke-width="3" stroke-dasharray="6 4" opacity=".8"/>')
        x, y = point(t["path"][-1])
        out.append(f'<g transform="translate({x} {y})" stroke="{color}" fill="#101f2c" stroke-width="2.5"><circle r="13"/><circle r="6"/></g>')
        x, y = point(t["path"][t["pickup"]])
        out.append(f'<g transform="translate({x} {y})" stroke="{color}" stroke-width="2">'
                   '<path d="M0 -12L11 -6V6L0 12L-11 6V-6Z" fill="#101f2c"/><path d="M-11 -6L0 0L11 -6M0 0V12" fill="none"/></g>')
    for i, t in enumerate(data["trips"]):
        x, y = point(at(t["path"], tick))
        out.append(f'<g id="bot{i}" transform="translate({x} {y})" fill="{t["color"]}">'
                   '<circle r="23" opacity=".18"/><rect x="-17" y="-16" width="34" height="32" rx="9" stroke="#08141e" stroke-width="2"/>'
                   '<path d="M-7 -11H7" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'
                   f'<text y="5" text-anchor="middle" font-family="monospace" font-size="14" font-weight="bold" fill="#091926">{t["name"]}</text></g>')
    return "\n".join(out + ["</svg>"])


def main():
    scenarios = [snapshot(False), snapshot(True)]
    svg = render(scenarios[0], 10)
    docs = ROOT / "docs"
    docs.mkdir(exist_ok=True)
    template = (ROOT / "tools/viewer.html").read_text(encoding="utf8")
    html = template.replace("{{MAP}}", svg).replace("{{DATA}}", json.dumps(scenarios))
    for name, content in [("index.html", html), ("preview.svg", svg)]:
        output = docs / name
        if "--check" in sys.argv:
            if output.read_text(encoding="utf8") != content:
                raise SystemExit(f"{name} needs regeneration with python3 tools/render.py")
        else:
            output.write_text(content, encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
