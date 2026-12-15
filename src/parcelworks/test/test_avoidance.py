import unittest
from itertools import product
from math import dist

from parcelworks.avoidance import (
    CLEARANCE, STEPS, crowd_at, market_crossing, pass_offset, ros_xy, separated, trajectories, world,
)
from parcelworks.demo import CLASSES, LOBBIES, SLOTS, scenario
from parcelworks.pedestrians import PEOPLE, Walk


class AvoidanceTest(unittest.TestCase):
    def test_crowd_toggle_changes_geometry_without_replacing_the_job(self):
        _, trips = scenario()
        empty = trajectories(trips, ())[1]
        rice = trajectories(trips)[1]
        self.assertEqual(empty.trip, trips[1])
        self.assertEqual(empty.passes, {})
        self.assertEqual(rice.trip.order, empty.trip.order)
        self.assertEqual(rice.passes, {8: 1.4, 21: 1.4, 26: -1.4})
        self.assertEqual(rice.metres, 52.2)
        self.assertEqual(empty.metres, 51)
        mid = 9*STEPS + STEPS//2
        shopper = crowd_at(mid/STEPS)[0]
        self.assertLess(dist(empty.frames[mid], shopper), CLEARANCE)
        self.assertGreater(dist(rice.frames[mid], shopper), CLEARANCE)
        self.assertEqual(ros_xy(rice.frames[mid]), (12, 93.1))
        self.assertEqual(rice.frames[11*STEPS], empty.frames[11*STEPS])

    def test_choose_side_using_predicted_positions(self):
        points = [(-54, -51), (-51, -51), (-48, -51), (-45, -51)]
        north = Walk(-49.5, -57, -49.5, -47, 1.5, 1)
        south = Walk(-49.5, -55, -49.5, -45, 1.5, 1)
        self.assertGreater(pass_offset(points, 0, (north,)), 0)
        self.assertLess(pass_offset(points, 0, (south,)), 0)
        self.assertEqual(pass_offset(points, 0, (north, south)), 0)
        self.assertEqual(pass_offset(points, 0, ()), 0)
        self.assertEqual(pass_offset(points, 10, (south,)), 0)

    def test_extra_shopper_changes_only_future_steering(self):
        fleet = trajectories(scenario()[1])
        base = fleet[1]
        for left in (True, False):
            updated, person, start = market_crossing(fleet, "B2", PEOPLE, left, 6*STEPS)
            self.assertEqual(updated.trip, base.trip)
            self.assertEqual(updated.waits, base.waits)
            self.assertEqual(updated.frames[:start*STEPS+1], base.frames[:start*STEPS+1])
            self.assertEqual(updated.frames[(start+3)*STEPS:], base.frames[(start+3)*STEPS:])
            self.assertEqual(updated.passes[start], -1.4 if left else 1.4)
            mid = int(person.mid*STEPS)
            self.assertLess(dist(base.frames[mid], person.position(person.mid)), CLEARANCE)
            self.assertGreater(dist(updated.frames[mid], person.position(person.mid)), CLEARANCE)
            self.assertNotIn(start, base.passes)
        with self.assertRaisesRegex(ValueError, "No clear market crossing"):
            market_crossing(fleet, "B2", PEOPLE, True, 11*STEPS)

    def test_narrow_crossing_waits_then_resumes(self):
        rice = trajectories(scenario()[1])[1]
        self.assertEqual(rice.waits[32], "pedestrian")
        self.assertEqual(rice.frames[32*STEPS], rice.frames[36*STEPS])
        self.assertNotEqual(rice.frames[36*STEPS], rice.frames[37*STEPS])

    def test_intersection_between_samples(self):
        self.assertFalse(separated((0, 0), (4, 0), (2, -2), (2, 2), CLEARANCE))
        self.assertTrue(separated((0, 0), (4, 0), (0, 2), (4, 2), CLEARANCE))

    def test_unsafe_parking_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Pedestrian conflict"):
            trajectories(scenario()[1], (Walk(12, -71, 12, -31, 40, 1),))

    def test_fleet_clearance_and_grid_occupancy_across_all_orders(self):
        # trajectories() also validates simultaneous swept separation of each
        # pair of robots and each walker, including stationary vehicles.
        for args in product((False, True), SLOTS, LOBBIES.values(), CLASSES):
            with self.subTest(args=args):
                floor, trips = scenario(*args)
                for plan, base in zip(trajectories(trips), trips):
                    self.assertEqual(plan.trip.duration, base.duration + len(plan.waits))
                    self.assertEqual(plan.frames[0], world(base.robot.start))
                    self.assertEqual(plan.frames[-1], world(base.order.drop))
                    self.assertEqual(plan.frames[plan.pickup*STEPS], world(base.order.pickup))
                    for point in plan.frames:
                        x, y = ros_xy(point)
                        self.assertTrue(floor.free((int(x//3), int(y//3))))
                    for start in plan.passes:
                        frames = plan.frames[start*STEPS:(start+3)*STEPS+1]
                        self.assertTrue(all(a != b for a, b in zip(frames, frames[1:])))
                        self.assertEqual(frames[-1], world(plan.trip.path[start+3]))
