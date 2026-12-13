"""Synthetic warehouse scenarios shared by ROS, tests and the browser replay."""
from .planner import Floor, Order, Robot, dispatch, score

ROBOTS = (
    Robot("A1", (0, 1), 6, True),
    Robot("B2", (16, 5), 15),
    Robot("C3", (0, 9), 10, True),
)
ORDERS = (
    Order("Cold pack", (2, 5), (16, 5), 5, True),
    Order("Bulk box", (14, 5), (0, 5), 12),
    Order("Mailer", (2, 1), (16, 1), 2),
)
GATE = (8, 5)


def scenario(closed=False):
    shelves = {(x, y) for x in (3, 4, 7, 8, 9, 12, 13)
               for y in (2, 3, 4, 6, 7, 8)}
    if closed:
        shelves.add(GATE)
    floor = Floor(17, 11, frozenset(shelves))
    return floor, dispatch(floor, ROBOTS, ORDERS)


def main():
    for closed in (False, True):
        _, trips = scenario(closed)
        print("Closed aisle" if closed else "Open aisle", score(trips))
        for trip in trips:
            print(f"  {trip.robot.name} -> {trip.order.name}, {trip.duration} ticks")


if __name__ == "__main__":
    main()
