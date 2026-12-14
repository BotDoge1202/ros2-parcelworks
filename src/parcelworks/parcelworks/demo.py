"""Fictional Geylang Bahru estate. One simulated step spans 30 seconds and 20 m."""
from .planner import Floor, Order, Robot, dispatch, score

ROBOTS = (
    Robot("A1", (16, 7), 6),
    Robot("B2", (16, 5), 15),
    Robot("C3", (16, 3), 10, True),
)
BRIDGE = (8, 5)
SLOTS = (0, 10, 15)  # minutes from 18:30
LOBBIES = {(0, 5): "66", (0, 9): "68", (0, 1): "71"}
MARKET = (14, 5)
# Each batch includes two neighbours. Reserve one payload class per robot.
CLASSES = {"A1": ("Pantry", 6, False), "B2": ("Bulk", 15, False), "C3": ("Chilled", 10, True)}
METRES = 20
TICK_SECONDS = 30


def scenario(closed=False, meet_minutes=0, lobby="66", service="B2"):
    if meet_minutes not in SLOTS:
        raise ValueError("Choose 0, 10 or 15 minutes after 18:30")
    if lobby not in LOBBIES.values() or service not in CLASSES:
        raise ValueError("Unknown market destination or service")
    # Rotate deliveries so the selected basket always goes to the chosen lobby.
    drops = list(LOBBIES)
    jobs = ["B2", "A1", "C3"]
    offset = list(LOBBIES.values()).index(lobby) - jobs.index(service)
    orders = tuple(
        Order(CLASSES[name][0], MARKET, drops[(i + offset) % 3],
              CLASSES[name][1], CLASSES[name][2],
              meet_after=meet_minutes * 60 // TICK_SECONDS if name == service else 0)
        for i, name in enumerate(jobs)
    )
    # The same paths are paved in the map and the 3D scene.
    paths = {(x, y) for x in range(17) for y in (1, 5, 9)}
    paths.update((x, y) for x in (0, 6, 10, 16) for y in range(1, 10))
    paths.update((x, y) for x in (15, 16) for y in range(3, 8))
    if closed:
        paths.remove(BRIDGE)
    floor = Floor(17, 11, frozenset((x, y) for x in range(17)
                                    for y in range(11) if (x, y) not in paths))
    return floor, dispatch(floor, ROBOTS, orders)


def clock(tick):
    minutes, seconds = divmod(30 * 60 + tick * TICK_SECONDS, 60)
    return f"{18 + minutes // 60:02}:{minutes % 60:02}" + (":30" if seconds else "")


def main():
    for closed in (False, True):
        for slot in SLOTS:
            _, trips = scenario(closed, slot)
            print(f"Bridge closed={closed}, ready +{slot} min, score={score(trips)}")
            for t in trips:
                print(f"  {t.robot.name} -> Blk {LOBBIES[t.order.drop]}, "
                      f"{t.order.name}, {clock(t.duration)}")


if __name__ == "__main__":
    main()
