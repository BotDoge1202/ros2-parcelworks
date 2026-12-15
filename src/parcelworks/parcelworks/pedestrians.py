"""Deterministic walking tracks in estate metres and dispatch ticks."""
from dataclasses import dataclass
from math import hypot


@dataclass(frozen=True)
class Walk:
    x: float
    z: float
    u: float
    v: float
    mid: float
    speed: float

    def position(self, tick):
        """Walk back and forth with a pause to turn at each endpoint."""
        span = hypot(self.u - self.x, self.v - self.z) / self.speed
        leg = span + 2.4
        phase = (tick - self.mid + span / 2) % (2 * leg)
        fraction = min((phase % leg) / span, 1)
        if phase >= leg:
            fraction = 1 - fraction
        return self.x + (self.u - self.x) * fraction, self.z + (self.v - self.z) * fraction


# Start, end, first midpoint time, metres per tick. Crossings lie between
# stopping points, leaving room to yield even when a pass is impossible.
PEOPLE = (
    Walk(-49.5, -61, -49.5, -45, 8.5, 1.06),
    Walk(-34.5, -46, -34.5, -60, 14, 1.13),
    Walk(-31.1, -34.5, -23.3, -34.5, 23.1, 1.05),
    Walk(-23.5, -19.5, -30.5, -19.5, 29, 0.87),
    Walk(-34.5, -16, -34.5, -8, 34, 1.01),
    Walk(-13.5, -53.1, -13.5, -48.9, 23, 0.91),
    Walk(-30.1, 4.5, -23.5, 4.5, 38, 1.13),
    Walk(-23.4, 25.5, -30.1, 25.5, 47, 0.97),
    Walk(-19.5, 41.4, -19.5, 37.7, 53, 0.98),
    # Other shoppers and residents walking along the street.
    Walk(-59.2, -37.5, -59.2, -34.5, 5, 0.91),
    Walk(-54.7, -21, -54.7, -46, 8, 0.99),
    Walk(-59.15, -24, -59.15, -14, 3, 1.16),
    Walk(-29.25, -45, -29.25, -39, 1, 1.1),
    Walk(-24.55, -44, -24.55, -14, 4, 1.02),
    Walk(-29.5, -17, -29.5, -27, 5, 1.26),
    Walk(-45, -9.5, -33, -9.5, 9, 0.83),
    Walk(-54, -9.2, -47, -9.2, 1, 1.16),
    Walk(-18, -48.98, 16, -48.98, 9, 1.22),
    Walk(19, -53, -16, -53, 2, 1.07),
    Walk(-29.4, -3, -29.4, 22, 3, 1.12),
    Walk(-24.6, 2, -24.6, 31, 14, 0.91),
    Walk(-29.7, 35, -29.7, 24, 4, 1.25),
    Walk(-6, 40.95, 29, 40.95, 6, 0.99),
    Walk(31, 38.4, 5, 38.4, 1, 1.09),
    Walk(-52.2, -73, -52.2, -58, 5, 0.92),
    Walk(-47, -60, -33, -60, 1, 0.89),
    Walk(-78, -84, -78, -33, 21, 1.12),
    Walk(-80, -35, -80, -78, 7, 1.05),
    Walk(81, -49, 81, 10, 30, 1.16),
    Walk(82, 88, 82, 22, 14, 1.05),
    Walk(81, 13, 81, 89, 13, 0.92),
    Walk(82, 19, 82, -51, 4, 0.98),
    Walk(34, 96, -75, 96, 45, 1.15),
    Walk(-58, 97, 36, 97, 12, 1.22),
    Walk(37, 96, 67, 96, 4, 1.01),
    Walk(76, 97, 40, 97, 12, 1.09),
    Walk(41, 45, 41, 74, 3, 1.03),
    Walk(43, 72, 43, 42, 19, 0.82),
    Walk(-43, -8.15, -59, -8.15, 7, 1.13),
    Walk(24, -51, 47, -51, 9, 0.89),
)


@dataclass(frozen=True)
class Crossing:
    """One shopper crossing the open market approach, then waiting on the far side."""
    x: float
    mid: float
    direction: int
    speed: float = 1.35
    half_time: float = 2.5

    def position(self, tick):
        elapsed = min(self.half_time, max(-self.half_time, tick - self.mid))
        return self.x, -51 + self.direction * self.speed * elapsed
