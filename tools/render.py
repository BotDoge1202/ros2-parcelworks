"""Generate the estate illustration and browser runs from the ROS planner."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src/parcelworks"))

from parcelworks.demo import CLASSES, LOBBIES, METRES, SLOTS, TICK_SECONDS, scenario
from parcelworks.planner import score
from estate import GEO, render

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


def main():
    scenarios = [snapshot(closed, slot, lobby, service) for closed in (False, True)
                 for slot in SLOTS for lobby in LOBBIES.values() for service in CLASSES]
    svg = render(preview=True)
    docs = ROOT / "docs"
    docs.mkdir(exist_ok=True)
    template = (ROOT / "tools/viewer.html").read_text(encoding="utf8")
    html = template.replace("{{MAP}}", render()).replace("{{GEO}}", json.dumps(GEO)).replace("{{DATA}}", json.dumps(scenarios))
    for name, content in [("index.html", html), ("preview.svg", svg)]:
        output = docs / name
        if "--check" in sys.argv:
            if output.read_text(encoding="utf8") != content:
                raise SystemExit(f"{name} needs regeneration with python3 tools/render.py")
        else:
            output.write_text(content, encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
