import unittest
from itertools import combinations

from parcelworks.demo import GATE, scenario
from parcelworks.planner import Floor, Order, Robot, at, dispatch, distance, plan, score


class DispatchTest(unittest.TestCase):
    def test_two_shifts(self):
        for closed, expected in [(False, (22, 54)), (True, (28, 68))]:
            floor, trips = scenario(closed)
            self.assertEqual(score(trips), expected)
            self.assertEqual(len(set(t.order.name for t in trips)), 3)
            self.assertEqual(floor.free(GATE), not closed)
            for t in trips:
                self.assertTrue(t.order.fits(t.robot))
                self.assertEqual(t.path[0], t.robot.start)
                self.assertIn(t.order.pickup, t.path)
                self.assertEqual(t.path[-1], t.order.drop)
                self.assertTrue(all(map(floor.free, t.path)))
                self.assertTrue(all(distance(a, b) <= 1 for a, b in zip(t.path, t.path[1:])))
            for i in range(expected[0] + 1):
                for a, b in combinations(trips, 2):
                    self.assertNotEqual(at(a.path, i), at(b.path, i))
                    self.assertNotEqual((at(a.path, i), at(a.path, i+1)),
                                        (at(b.path, i+1), at(b.path, i)))

    def test_wait_for_cross_traffic(self):
        job = Order("letter", (0, 1), (2, 1), 1)
        other = ((1, 0), (1, 1), (1, 2))
        path = plan(Floor(3, 3, frozenset()), (0, 1), job, [other], 3)
        self.assertEqual(path, ((0, 1), (0, 1), (1, 1), (2, 1)))

    def test_swap_in_one_cell_corridor_is_impossible(self):
        line = Floor(2, 1, frozenset())
        job = Order("letter", (0, 0), (1, 0), 1)
        self.assertIsNone(plan(line, (0, 0), job, [((1, 0), (0, 0))], 8))

    def test_parked_robot_keeps_its_dock(self):
        job = Order("letter", (0, 0), (2, 0), 1)
        self.assertIsNone(plan(Floor(3, 1, frozenset()), (0, 0), job, [((1, 0),)], 8))

    def test_no_early_parking_in_a_future_crossing(self):
        job = Order("letter", (0, 1), (1, 1), 1)
        other = ((2, 0), (1, 0), (1, 1), (1, 2))
        path = plan(Floor(3, 3, frozenset()), (0, 1), job, [other], 4)
        self.assertGreater(len(path), 3)
        self.assertNotEqual(path[2], (1, 1))

    def test_capacity_chiller_and_horizon(self):
        robot = Robot("R", (0, 0), 3)
        floor = Floor(3, 1, frozenset())
        for weight, chilled, horizon in [(4, False, 4), (1, True, 4), (1, False, 1)]:
            with self.assertRaisesRegex(ValueError, "No feasible"):
                dispatch(floor, (robot,), (Order("P", (1, 0), (2, 0), weight, chilled),), horizon)

    def test_dispatch_prefers_shorter_assignment(self):
        floor = Floor(7, 1, frozenset())
        fleet = (Robot("A", (0, 0), 4), Robot("B", (6, 0), 4))
        jobs = (Order("right", (5, 0), (4, 0), 2), Order("left", (1, 0), (2, 0), 2))
        trips = dispatch(floor, fleet, jobs)
        self.assertEqual(score(trips), (2, 4))
        self.assertEqual(trips[0].order.name, "left")
