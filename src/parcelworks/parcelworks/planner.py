"""Discrete fleet dispatch. All routes include their starting cell at tick zero."""
from dataclasses import dataclass, replace
from heapq import heappop, heappush
from itertools import permutations

Cell = tuple[int, int]
Route = tuple[Cell, ...]


@dataclass(frozen=True)
class Robot:
    name: str
    start: Cell
    capacity: int
    chilled: bool = False


@dataclass(frozen=True)
class Order:
    name: str
    pickup: Cell
    drop: Cell
    weight: int
    chilled: bool = False
    # Earliest permitted arrival at the resident's lobby, in simulation ticks.
    meet_after: int = 0

    def fits(self, robot: Robot) -> bool:
        return self.weight <= robot.capacity and (not self.chilled or robot.chilled)


@dataclass(frozen=True)
class Floor:
    width: int
    height: int
    blocked: frozenset[Cell]

    def free(self, p: Cell) -> bool:
        return 0 <= p[0] < self.width and 0 <= p[1] < self.height and p not in self.blocked


@dataclass(frozen=True)
class Trip:
    robot: Robot
    order: Order
    path: Route

    @property
    def duration(self):
        return len(self.path) - 1


def at(path: Route, t: int) -> Cell:
    """A finished robot stays at its final docking station."""
    return path[min(t, len(path) - 1)]


def distance(a: Cell, b: Cell) -> int:
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def plan(floor: Floor, start: Cell, job: Order, reserved: list[Route], horizon: int) -> Route | None:
    """A* in (cell, tick, loaded). Earlier trips have priority."""
    if not all(floor.free(p) for p in (start, job.pickup, job.drop)):
        return None
    if any(start == p[0] or job.drop == p[-1] for p in reserved):
        return None
    # An early arrival must not block another robot's later journey.
    last_crossing = max((i for p in reserved for i, cell in enumerate(p)
                         if cell == job.drop), default=-1)

    def estimate(p, loaded):
        if loaded:
            return distance(p, job.drop)
        return distance(p, job.pickup) + distance(job.pickup, job.drop)

    if not 0 <= job.meet_after <= horizon:
        return None
    # Hold at the dispatch bay instead of circulating until the resident arrives.
    # The unconstrained shortest route bounds the latest useful departure.
    hold = 0
    if job.meet_after:
        direct = plan(floor, start, replace(job, meet_after=0), [], horizon)
        if direct is None:
            return None
        hold = max(0, job.meet_after - (len(direct) - 1))
        for p in reserved:
            if start in p:
                hold = min(hold, p.index(start) - 1)
    initial = (start, hold, start == job.pickup)
    queue = [(estimate(start, initial[2]), 0, initial)]
    parent = {initial: None}
    while queue:
        _, _, state = heappop(queue)
        point, t, loaded = state
        if loaded and point == job.drop and t > last_crossing and t >= job.meet_after:
            cells = []
            while state is not None:
                cells.append(state[0])
                state = parent[state]
            return (start,) * hold + tuple(reversed(cells))
        x, y = point
        for dest in ((x+1, y), (x-1, y), (x, y+1), (x, y-1), point):
            carrying = loaded or dest == job.pickup
            if carrying and dest == job.drop and t + 1 < job.meet_after:
                continue
            nxt = (dest, t+1, carrying)
            if nxt in parent or not floor.free(dest):
                continue
            bound = t + 1 + estimate(dest, carrying)
            if bound > horizon:
                continue
            # Reject both vertex conflicts and opposite traversals of one edge.
            if any(at(p, t+1) == dest or (at(p, t) == dest and at(p, t+1) == point)
                   for p in reserved):
                continue
            parent[nxt] = state
            heappush(queue, (bound, -t, nxt))
    return None


def score(trips):
    durations = [trip.duration for trip in trips]
    return max(durations), sum(durations)


def dispatch(floor: Floor, robots: tuple[Robot, ...], orders: tuple[Order, ...],
             horizon: int = 64) -> tuple[Trip, ...]:
    """Try all compatible assignments and planning orders for a small batch."""
    n = len(robots)
    if not 1 <= n <= 4 or len(orders) != n:
        raise ValueError("Expected one order per robot and a fleet of 1 to 4")
    if len({r.start for r in robots}) != n or len({o.drop for o in orders}) != n:
        raise ValueError("Starts and final docks must each be distinct")
    if len({r.name for r in robots}) != n or len({o.name for o in orders}) != n:
        raise ValueError("Robot and order names must be unique")
    if horizon < 0 or any(o.weight <= 0 for o in orders):
        raise ValueError("Invalid planning horizon or parcel weight")
    best = None
    for jobs in permutations(orders):
        if not all(job.fits(r) for r, job in zip(robots, jobs)):
            continue
        for priority in permutations(range(n)):
            trips = {}
            for i in priority:
                path = plan(floor, robots[i].start, jobs[i],
                            [trip.path for trip in trips.values()], horizon)
                if path is None:
                    break
                trips[i] = Trip(robots[i], jobs[i], path)
            else:
                candidate = tuple(trips[i] for i in range(n))
                if best is None or score(candidate) < score(best):
                    best = candidate
    if best is None:
        raise ValueError("No feasible dispatch found within the planning horizon")
    return best
