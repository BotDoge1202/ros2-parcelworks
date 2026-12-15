"""Generate the estate illustration and walkable layout from the ROS planner."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src/parcelworks"))

from parcelworks.demo import CLOSURE, LOBBIES, MARKET, ROBOTS, JOBS, scenario
from parcelworks.live import BAYS
from parcelworks.pedestrians import PEOPLE
from estate import GEO, render

COLORS = {"A1": "#6744b4", "B2": "#d84020", "C3": "#00716e"}


def main():
    floor, _ = scenario()
    layout = dict(floor=[(x,y) for x in range(floor.width) for y in range(floor.height)
                         if floor.free((x,y))], market=MARKET, closure=CLOSURE, jobs=JOBS,
                  lobbies=[dict(name=name, drop=p) for p,name in LOBBIES.items()],
                  robots=[dict(name=r.name, start=r.start, color=COLORS[r.name]) for r in ROBOTS])
    config = "export const layout = " + json.dumps(layout) + ";\n"
    GEO["bays"] = BAYS
    walks = "export const walks = " + json.dumps(PEOPLE, indent=None) + ";\n"
    svg = render(preview=True)
    docs = ROOT / "docs"
    docs.mkdir(exist_ok=True)
    template = (ROOT / "tools/viewer.html").read_text(encoding="utf8")
    html = template.replace("{{MAP}}", render()).replace("{{GEO}}", json.dumps(GEO))
    for name, content in [("index.html", html), ("preview.svg", svg), ("walks.mjs", walks), ("layout.mjs", config)]:
        output = docs / name
        if "--check" in sys.argv:
            if output.read_text(encoding="utf8") != content:
                raise SystemExit(f"{name} needs regeneration with python3 tools/render.py")
        else:
            output.write_text(content, encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
