"""Fictional Punggol estate. One simulated step spans 30 seconds and 20 m."""
from .planner import Floor, Order, Robot, dispatch, score

ROBOTS = (
    Robot("A1", (0, 1), 6, True),
    Robot("B2", (16, 5), 15),
    Robot("C3", (0, 9), 10, True),
)
BRIDGE = (8, 5)
SLOTS = (0, 10, 15)  # minutes from 18:30
LOBBIES = {(0, 5): "218A", (16, 5): "218B", (16, 1): "220C"}
METRES = 20
TICK_SECONDS = 30


def scenario(closed=False, meet_minutes=0):
    if meet_minutes not in SLOTS:
        raise ValueError("Choose 0, 10 or 15 minutes after 18:30")
    orders = (
        Order("Chilled groceries", (2, 5), (16, 5), 5, True),
        Order("Rice & staples", (14, 5), (0, 5), 12,
              meet_after=meet_minutes * 60 // TICK_SECONDS),
        Order("Parcel", (2, 1), (16, 1), 2),
    )
    blocks = {(x, y) for x in (3, 4, 12, 13) for y in (2, 3, 4, 6, 7, 8)}
    canal = {(x, y) for x in (7, 8, 9) for y in range(11) if y not in (1, 5, 9)}
    if closed:
        canal.add(BRIDGE)
    floor = Floor(17, 11, frozenset(blocks | canal))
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
