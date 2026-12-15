"""Generate the estate illustration and browser runs from the ROS planner."""
from dataclasses import asdict, astuple
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src/parcelworks"))

from parcelworks.demo import CLASSES, LOBBIES, SLOTS, TICK_SECONDS, scenario
from parcelworks.avoidance import BAYS, STEPS, market_crossing, trajectories
from parcelworks.pedestrians import PEOPLE
from estate import GEO, render

COLORS = {"A1": "#6744b4", "B2": "#d84020", "C3": "#00716e"}


def snapshot(closed, slot, lobby, service):
    _, trips = scenario(closed, slot, lobby, service)
    result = []
    motions = trajectories(trips)
    # Only the approach changes. Export the 25 samples for either choice
    # instead of copying the full fleet timeline twice.
    crossings = {}
    for side in ("left", "right"):
        change, walker, start = market_crossing(motions, service, PEOPLE, side == "left")
        crossings[side] = dict(start=start, walker=asdict(walker), offset=change.passes[start],
                               frames=change.frames[start*STEPS:(start+3)*STEPS+1])
    for motion in motions:
        t = motion.trip
        result.append(dict(
            name=t.robot.name, order=t.order.name, color=COLORS[t.robot.name],
            weight=t.order.weight, cold=t.order.chilled, capacity=t.robot.capacity,
            lobby=LOBBIES[t.order.drop], pickup=motion.pickup, path=t.path,
            hold=next(i for i, p in enumerate(t.path) if p != t.path[0]) - 1,
            metres=motion.metres, frames=motion.frames, steps=STEPS,
            passes=motion.passes, waits=motion.waits, delay=len(motion.waits),
        ))
    return dict(lobby=lobby, service=service, end=max(len(t["path"])-1 for t in result), trips=result, closed=closed, slot=slot,
                seconds=TICK_SECONDS, crossings=crossings)


def main():
    scenarios = [snapshot(closed, slot, lobby, service) for closed in (False, True)
                 for slot in SLOTS for lobby in LOBBIES.values() for service in CLASSES]
    GEO["bays"] = BAYS
    walks = "export const walks = " + json.dumps([astuple(p) for p in PEOPLE], indent=None) + ";\n"
    svg = render(preview=True)
    docs = ROOT / "docs"
    docs.mkdir(exist_ok=True)
    template = (ROOT / "tools/viewer.html").read_text(encoding="utf8")
    html = template.replace("{{MAP}}", render()).replace("{{GEO}}", json.dumps(GEO)).replace("{{DATA}}", json.dumps(scenarios, separators=(",", ":")))
    for name, content in [("index.html", html), ("preview.svg", svg), ("walks.mjs", walks)]:
        output = docs / name
        if "--check" in sys.argv:
            if output.read_text(encoding="utf8") != content:
                raise SystemExit(f"{name} needs regeneration with python3 tools/render.py")
        else:
            output.write_text(content, encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
