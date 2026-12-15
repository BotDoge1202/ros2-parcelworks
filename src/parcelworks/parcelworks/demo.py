"""Geylang Bahru market paths, snapped to a rotated 3 m grid. See tools/estate.py."""
from .planner import Floor, Order, Robot, dispatch, score

# Local coordinates (u,v) in metres. +u follows Kallang Bahru towards the NE.
# +v follows Geylang Bahru towards the SE. ROS grid north points towards -v.
def cell(u, v):
    assert u % 3 == v % 3 == 0
    return (u + 60) // 3, (42 - v) // 3


ROBOTS = (
    Robot("A1", cell(-60, -39), 6),
    Robot("B2", cell(-60, -33), 15),
    Robot("C3", cell(-60, -27), 10, True),
)
CLOSURE = cell(-27, -27)
# Segments follow OSM ways 547147033..36 and the short Block 71 frontage.
LINKS = (
    ((-57, -51), (-57, -12)),
    ((-57, -51), (12, -51)),
    ((-57, -12), (-27, -12)),
    ((-27, -51), (-27, 39)),
    ((-27, 39), (-9, 39)),
)
JOBS = ["B2", "A1", "C3"]
SLOTS = (0, 10, 15)  # minutes from 18:30
LOBBIES = {cell(-39, -12): "66", cell(12, -51): "68", cell(-9, 39): "71"}
MARKET = cell(-27, -51)
# Each batch includes two neighbours. Reserve one payload class per robot.
CLASSES = {"A1": ("Pantry", 6, False), "B2": ("Bulk", 15, False), "C3": ("Chilled", 10, True)}
METRES = 3
TICK_SECONDS = 10


def scenario(closed=False, meet_minutes=0, lobby="66", service="B2"):
    if meet_minutes not in SLOTS:
        raise ValueError("Choose 0, 10 or 15 minutes after 18:30")
    if lobby not in LOBBIES.values() or service not in CLASSES:
        raise ValueError("Unknown market destination or service")
    # Rotate deliveries so the selected basket always goes to the chosen lobby.
    drops = list(LOBBIES)
    jobs = JOBS
    offset = list(LOBBIES.values()).index(lobby) - jobs.index(service)
    orders = tuple(
        Order(CLASSES[name][0], MARKET, drops[(i + offset) % 3],
              CLASSES[name][1], CLASSES[name][2],
              meet_after=meet_minutes * 60 // TICK_SECONDS if name == service else 0)
        for i, name in enumerate(jobs)
    )
    paths = {cell(u, v) for (a, b), (c, d) in LINKS
             for u in range(a, c+1, METRES) for v in range(b, d+1, METRES)}
    paths.update(r.start for r in ROBOTS)
    if closed:
        paths.remove(CLOSURE)
    floor = Floor(26, 34, frozenset((x, y) for x in range(26)
                                    for y in range(34) if (x, y) not in paths))
    return floor, dispatch(floor, ROBOTS, orders, horizon=120)


def clock(tick):
    minutes, seconds = divmod(30 * 60 + tick * TICK_SECONDS, 60)
    return f"{18 + minutes // 60:02}:{minutes % 60:02}" + (f":{seconds:02}" if seconds else "")


def main():
    for closed in (False, True):
        for slot in SLOTS:
            _, trips = scenario(closed, slot)
            print(f"Global plan before crowd delays, market path closed={closed}, ready +{slot} min, score={score(trips)}")
            for t in trips:
                print(f"  {t.robot.name} -> Blk {LOBBIES[t.order.drop]}, "
                      f"{t.order.name}, {clock(t.duration)}")


if __name__ == "__main__":
    main()
