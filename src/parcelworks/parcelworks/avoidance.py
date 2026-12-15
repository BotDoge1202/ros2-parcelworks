"""Local trajectory planner for the Geylang Bahru simulation.

Space-time A* owns the order of cell reservations. Within that order we can
delay a move, or leave the centreline and merge back over three straight edges.
"""
from dataclasses import dataclass, field, replace
from functools import lru_cache
from math import dist

from .demo import METRES
from .pedestrians import Crossing, PEOPLE
from .planner import Trip

STEPS = 8  # trajectory intervals per ten-second dispatch tick
CLEARANCE = 1.38  # centre to centre, metres
ROBOT_GAP = 1.95
# Paved stretches with room to pass. (x, z, end x, end z, allowed lateral signs)
# Keep to the market side beside the amphitheatre columns.
BAYS = (
    (-57, -51, -27, -51, (-1, 1)),
    (-27, -45, -27, -24, (1,)),
    (-27, -24, -27, -15, (-1, 1)),
    (-27, -9, -27, 33, (-1, 1)),
)


def world(cell):
    return cell[0] * METRES - 60, 42 - cell[1] * METRES


def ros_xy(point):
    return point[0] + 61.5, 43.5 - point[1]


@lru_cache(maxsize=1600)
def crowd_at(tick, people=PEOPLE):
    return tuple(p.position(tick) for p in people)


def separated(a, b, p, q, limit):
    """Minimum separation between two simultaneously moving line segments."""
    dx, dz = a[0] - p[0], a[1] - p[1]
    vx, vz = b[0] - q[0] - dx, b[1] - q[1] - dz
    speed2 = vx*vx + vz*vz
    f = min(1, max(0, -(dx*vx + dz*vz)/speed2)) if speed2 else 0
    return (dx + vx*f)**2 + (dz + vz*f)**2 >= limit**2


def crosses(a, b, tick, people, duration=1):
    """Conservative overlap of a robot's swept rectangle with any walk."""
    left, right = sorted((a[0], b[0]))
    top, bottom = sorted((a[1], b[1]))
    for (x, z), (u, v) in zip(crowd_at(tick, people), crowd_at(tick+duration, people)):
        dx = max(0, left - max(x, u), min(x, u) - right)
        dz = max(0, top - max(z, v), min(z, v) - bottom)
        if dx*dx + dz*dz < CLEARANCE**2:
            return True
    return False


def arc(offset, elapsed):
    # Smoothstep on the outward and return legs, with a short parallel pass.
    f = min(1, elapsed / 1.25, (3 - elapsed) / 1.25)
    return offset * f*f*(3 - 2*f)


def edge(a, b, start=False, stop=False, offset=0, elapsed=0):
    """Samples after a through b. Zero slope when braking or starting."""
    x, z = a
    u, v = b
    for step in range(1, STEPS+1):
        f = step / STEPS
        # Integrate short linear speed ramps. Longer ramps let two robots
        # converge too closely while one is turning through a shared cell.
        ramp = 1 / STEPS
        t = f - (ramp/2 if start else 0)
        if stop and f == 1:
            t -= ramp/2
        t /= 1 - (start + stop) * ramp/2
        sideways = arc(offset, elapsed + f) if offset else 0
        yield (round(x + (u-x)*t + (sideways if x == u else 0), 4),
               round(z + (v-z)*t + (sideways if z == v else 0), 4))


def pass_offset(points, tick, people):
    """Choose a clear side, or stay centred when the path narrows or turns."""
    if len(points) != 4 or dist(points[0], points[-1]) != 3 * METRES:
        return 0
    a, b, c, d = points
    if not crosses(b, c, tick+1, people):
        return 0
    signs = next((s for x, z, u, v, s in BAYS
                  if all(x <= i <= u and z <= j <= v for i, j in (a, d))), ())
    for width in (1.4, 1.05):
        for sign in signs:
            offset = width * sign
            if clear_pass(points, tick, people, offset):
                return offset
    return 0


def clear_pass(points, tick, people, offset):
    # The two outside edges may begin or end at rest. Test the full
    # longitudinal envelope for both speed profiles at each substep.
    for i, (a, b) in enumerate(zip(points, points[1:])):
        dx = offset if a[0] == b[0] else 0
        dz = offset if a[1] == b[1] else 0
        origin = (a[0]+arc(dx, i), a[1]+arc(dz, i))
        normal = [origin, *edge(a, b, offset=offset, elapsed=i)]
        slow = [origin, *edge(a, b, i == 0, i == 2, offset, i)]
        for k in range(STEPS):
            xs, zs = zip(normal[k], normal[k+1], slow[k], slow[k+1])
            if crosses((min(xs), min(zs)), (max(xs), max(zs)),
                       tick+i+k/STEPS, people, 1/STEPS):
                return False
    return True


@dataclass
class Motion:
    trip: Trip
    frames: list
    waits: dict
    passes: dict

    @property
    def pickup(self):
        return self.trip.path.index(self.trip.order.pickup)

    @property
    def metres(self):
        points = self.frames[self.pickup * STEPS:]
        return round(sum(map(dist, points, points[1:])), 1)


@dataclass
class Cursor:
    trip: Trip
    index: int = 0
    cells: list = field(default_factory=list)
    waits: dict = field(default_factory=dict)
    passes: dict = field(default_factory=dict)
    reason: str = ""

    def __post_init__(self):
        self.cells.append(self.trip.path[0])

    @property
    def moving(self):
        return (self.index < self.trip.duration and not self.reason and
                self.trip.path[self.index+1] != self.cells[-1])

    def reserved(self, fleet):
        target = self.trip.path[self.index+1]
        for other in fleet:
            if other is self:
                continue
            # Preserve every earlier reservation, including one a delayed
            # leader has yet to reach. Ignore its cell if vacating this tick.
            first = other.index + int(other.moving)
            if target in other.trip.path[first:self.index+1]:
                return True
        return False

    def finish(self):
        points = list(map(world, self.cells))
        frames = [points[0]]
        directions = [(b[0]-a[0], b[1]-a[1]) for a, b in zip(points, points[1:])]
        pickup = self.cells.index(self.trip.order.pickup)
        for i, (a, b) in enumerate(zip(points, points[1:])):
            start = i == 0 or i == pickup or directions[i-1] != directions[i]
            stop = i+1 == len(directions) or i+1 == pickup or directions[i+1] != directions[i]
            elapsed = next((j for j in range(3) if i-j in self.passes), 0)
            frames.extend(edge(a, b, start, stop, self.passes.get(i-elapsed, 0), elapsed))
        return Motion(replace(self.trip, path=tuple(self.cells)), frames, self.waits, self.passes)


def schedule(trips, people, excluded):
    fleet = [Cursor(t) for t in trips]
    for tick in range(max(t.duration for t in trips) + 301):
        active = [r for r in fleet if r.index < r.trip.duration]
        if not active:
            return [r.finish() for r in fleet]
        for r in active:
            r.reason = ""
            if not r.moving or tick-1 in r.passes or tick-2 in r.passes:
                continue
            path = r.trip.path
            a, b = map(world, path[r.index:r.index+2])
            if crosses(a, b, tick, people):
                r.reason = "pedestrian"
            elif (r.trip.robot.name, tick) not in excluded:
                offset = pass_offset(list(map(world, path[r.index:r.index+4])), tick, people)
                if offset:
                    r.passes[tick] = offset

        # A new wait can propagate backwards through a line of robots.
        changed = True
        while changed:
            changed = False
            for r in active:
                if r.moving and r.reserved(fleet):
                    r.reason = "queue"
                    changed = True
        for r in active:
            if r.reason:
                r.passes.pop(tick, None)
                for start in (tick-1, tick-2):
                    if start in r.passes:
                        # Replan before departure, never park partway through a pass.
                        excluded.add((r.trip.robot.name, start))
                        return None
                r.waits[tick] = r.reason
            else:
                r.index += 1
            r.cells.append(r.trip.path[r.index])
    raise ValueError("No clear passage through the market")


def trajectories(trips, people=PEOPLE):
    """Plan all three motions before publishing any path or quoting an ETA."""
    excluded = set()
    people = tuple(people)
    while True:
        motions = schedule(trips, people, excluded)
        if motions is not None:
            check_clearance(motions, people)
            return motions


def check_clearance(motions, people):
    """Reject an unsafe batch before publication, including parked robots."""
    for k in range(max(len(m.frames) for m in motions)-1):
        before = crowd_at(k/STEPS, people)
        after = crowd_at((k+1)/STEPS, people)
        robots = []
        for motion in motions:
            frames = motion.frames
            a, b = frames[min(k, len(frames)-1)], frames[min(k+1, len(frames)-1)]
            for p, q in robots:
                if not separated(a, b, p, q, ROBOT_GAP):
                    raise ValueError(f"Robot conflict at sample {k}")
            robots.append((a, b))
            for p, q in zip(before, after):
                # Broad phase along x, then closest approach in relative motion.
                if max(a[0], b[0]) + CLEARANCE < min(p[0], q[0]):
                    continue
                if max(p[0], q[0]) + CLEARANCE < min(a[0], b[0]):
                    continue
                if not separated(a, b, p, q, CLEARANCE):
                    raise ValueError(f"Pedestrian conflict at sample {k}")


def market_crossing(motions, name, people, from_left, frame=0):
    """Plan one extra crossing ahead of the robot without changing fleet timing.

    The open market approach has two gaps between the regular crossing flows.
    Only replace an unstarted straight section. A failed request leaves all
    published trajectories intact.
    """
    original = next(m for m in motions if m.trip.robot.name == name)
    points = list(map(world, original.trip.path))
    for start in range(original.pickup-2):
        window = points[start:start+4]
        x, z = window[0]
        if z != -51 or x not in (-48, -45) or window[-1] != (x+9, z):
            continue
        if any(abs(start-other) < 3 for other in original.passes):
            continue
        shopper = Crossing(x+4.5, start+1.125, 1 if from_left else -1)
        if frame > (shopper.mid - shopper.half_time)*STEPS:
            continue
        crowd = (*people, shopper)
        offset = pass_offset(window, start, crowd)
        if not offset:
            continue
        # Keep the longitudinal acceleration, previous poses and ETA. Apply
        # the same lateral profile used at dispatch to just these three ticks.
        frames = original.frames.copy()
        for step in range(1, 3*STEPS):
            k = start*STEPS + step
            u, v = frames[k]
            frames[k] = u, round(v + arc(offset, step/STEPS), 4)
        updated = replace(original, frames=frames, passes={**original.passes, start: offset})
        fleet = [updated if m is original else m for m in motions]
        try:
            check_clearance(fleet, crowd)
        except ValueError:
            continue
        return updated, shopper, start
    raise ValueError("No clear market crossing remains ahead of this robot")
