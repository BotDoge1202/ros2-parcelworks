"""Publish the planned fleet as standard ROS 2 messages for RViz or clients."""
from math import atan2, cos, sin

import rclpy
from geometry_msgs.msg import Pose, PoseArray, PoseStamped
from nav_msgs.msg import OccupancyGrid, Path
from rclpy.node import Node
from rclpy.qos import DurabilityPolicy, QoSProfile
from std_srvs.srv import SetBool, Trigger

from .demo import ROBOTS, scenario
from .planner import at, score


def pose(path, tick):
    x, y = at(path, tick)
    # Headings follow motion, retaining the last heading when parked.
    i = min(tick, len(path) - 1)
    while i > 0 and path[i] == path[i - 1]:
        i -= 1
    a, b = (path[i - 1], path[i]) if i else (path[0], at(path, 1))
    angle = atan2(b[1] - a[1], b[0] - a[0])
    p = Pose()
    p.position.x, p.position.y = x + 0.5, y + 0.5
    p.orientation.z, p.orientation.w = sin(angle / 2), cos(angle / 2)
    return p


class Fleet(Node):
    def __init__(self):
        super().__init__("parcelworks")
        retained = QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL)
        self.grid_pub = self.create_publisher(OccupancyGrid, "~/map", retained)
        self.paths = {r.name: self.create_publisher(Path, f"~/path/{r.name}", retained)
                      for r in ROBOTS}
        self.poses = self.create_publisher(PoseArray, "~/robots", 10)
        self.create_service(SetBool, "~/close_aisle", self.change)
        self.create_service(Trigger, "~/reset", self.reset)
        self.closed = False
        self.restart(False)
        self.create_timer(0.25, self.advance)

    def restart(self, closed):
        floor, trips = scenario(closed)
        self.closed, self.trips, self.tick = closed, trips, 0
        self.finish, total = score(trips)
        grid = OccupancyGrid()
        grid.header.frame_id = "map"
        grid.header.stamp = self.get_clock().now().to_msg()
        grid.info.map_load_time = grid.header.stamp
        grid.info.width, grid.info.height = floor.width, floor.height
        grid.info.resolution = 1.0
        grid.info.origin.orientation.w = 1.0
        grid.data = [0 if floor.free((x, y)) else 100
                     for y in range(floor.height) for x in range(floor.width)]
        self.grid_pub.publish(grid)
        for trip in trips:
            path = Path(header=grid.header)
            path.poses = [PoseStamped(header=grid.header, pose=pose(trip.path, i))
                          for i in range(len(trip.path))]
            self.paths[trip.robot.name].publish(path)
            self.get_logger().info(f"{trip.robot.name} -> {trip.order.name}: {trip.duration} ticks")
        self.advance()
        return f"aisle_closed={closed} makespan={self.finish} total={total}"

    def change(self, request, response):
        response.message = self.restart(request.data)
        response.success = True
        return response

    def reset(self, request, response):
        response.message = self.restart(self.closed)
        response.success = True
        return response

    def advance(self):
        positions = PoseArray()
        positions.header.frame_id = "map"
        positions.header.stamp = self.get_clock().now().to_msg()
        positions.poses = [pose(trip.path, self.tick) for trip in self.trips]
        self.poses.publish(positions)
        self.tick = min(self.tick + 1, self.finish)


def main():
    rclpy.init()
    node = Fleet()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
