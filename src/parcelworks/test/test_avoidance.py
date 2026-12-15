"""Exercise steering against current observations, including surprise turns."""
from itertools import product
from math import dist
import unittest

from parcelworks.avoidance import world, ros_xy
from parcelworks.demo import scenario
from parcelworks.live import Controller, Crowd, STEPS, CLEARANCE, ROBOT_GAP, approach
from parcelworks.pedestrians import PEOPLE


def closest(a, b, p, q):
    """Minimum separation over two simultaneous linear movements."""
    x, z = a[0]-p[0], a[1]-p[1]
    dx, dz = b[0]-q[0]-x, b[1]-q[1]-z
    t = max(0, min(1, -(x*dx+z*dz)/(dx*dx+dz*dz or 1)))
    return (x+t*dx)**2 + (z+t*dz)**2


class LiveTests(unittest.TestCase):
    def test_random_turns_with_reproducible_seed(self):
        crowd = Crowd(PEOPLE, 14)
        twin = Crowd(PEOPLE, 14)
        self.assertNotEqual(crowd.observations(), Crowd(PEOPLE, 15).observations())
        for _ in range(80):
            crowd.step()
            twin.step()
            self.assertEqual(crowd.observations(), twin.observations())
        self.assertGreater(sum(w.turns for w in crowd.walkers), 0)

    def test_same_position_new_velocity_changes_steering_mid_move(self):
        path = [[x, -51] for x in range(-48, -35, 3)]

        def drive(side, reverse):
            control = Controller([path])
            bot = control.bots[0]
            for k in range(3):
                speed = side * (-1.35 if k == 2 and reverse else 1.35)
                z = -51 + side * (-2.3 + k*1.35/STEPS)
                control.step([[-43.5, z, 0, speed, 1.35, -43.5, -43.5, -55, -47]] if side else [])
                if k == 1:
                    self.assertEqual(bot.target, 1.4*side)
            return bot.target

        for side in (-1, 1):
            self.assertEqual(drive(side, False), 1.4*side)
            self.assertEqual(drive(side, True), 0)
        self.assertEqual(drive(0, False), 0)

    def test_narrow_crossing_waits_then_resumes(self):
        control = Controller([[[-36, -12], [-33, -12]]])
        bot = control.bots[0]
        for _ in range(STEPS):
            control.step([[-34.5, -12, 0, 0, 1, -34.5, -34.5, -16, -8]])
            self.assertEqual(bot.state, "pedestrian")
            self.assertEqual(bot.pos, [-36, -12])
        for _ in range(STEPS):
            control.step([])
        self.assertTrue(bot.done())
        self.assertEqual(bot.extra, 1)

    def test_swept_clearance_and_delivery_for_all_orders(self):
        states = set()
        orders = product((False, True), (0, 10, 15), ("66", "68", "71"), ("A1", "B2", "C3"))
        for seed, args in enumerate(orders, 1090):
            floor, trips = scenario(*args)
            control = Controller([[world(p) for p in t.path] for t in trips])
            crowd = Crowd(PEOPLE, seed)
            selected = next(b for b, t in zip(control.bots, trips) if t.robot.name == args[3])
            for _ in range(200*STEPS):
                if len(crowd.walkers) == len(PEOPLE) and approach(selected):
                    crowd.cross(-40.5, 1 if seed % 2 else -1)
                before = [b.pos for b in control.bots]
                obs = crowd.observations()
                control.step(obs)
                crowd.step()
                after = crowd.observations()
                for i, bot in enumerate(control.bots):
                    states.add(bot.state)
                    x, y = ros_xy(bot.pos)
                    self.assertTrue(floor.free((int(x//3), int(y//3))), (args, bot.pos))
                    self.assertLessEqual(dist(before[i], bot.pos), .49)
                    self.assertLessEqual(len(bot.intent), STEPS+1)
                    for p, q in zip(obs, after):
                        if abs(p[0]-bot.pos[0]) < 3 and abs(p[1]-bot.pos[1]) < 3:
                            self.assertGreaterEqual(closest(before[i], bot.pos, p, q), CLEARANCE**2, args)
                    for j in range(i):
                        self.assertGreaterEqual(closest(before[i], bot.pos, before[j],
                                                        control.bots[j].pos), ROBOT_GAP**2, args)
                if all(b.done() for b in control.bots):
                    break
            self.assertEqual(len(crowd.walkers), 41)
            for bot in control.bots:
                self.assertTrue(bot.done(), args)
                self.assertEqual(bot.pos, bot.path[-1])
        self.assertTrue({"pass", "pedestrian", "queue"} <= states)
