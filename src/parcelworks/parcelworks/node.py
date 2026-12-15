"""Publish the planned fleet as standard ROS 2 messages for RViz or clients."""
from math import atan2, cos, sin

import rclpy
from geometry_msgs.msg import Pose, PoseArray, PoseStamped
from nav_msgs.msg import OccupancyGrid, Path
from rcl_interfaces.msg import SetParametersResult
from rclpy.node import Node
from rclpy.qos import DurabilityPolicy, QoSProfile
from std_srvs.srv import SetBool, Trigger

from .demo import CLASSES, LOBBIES, METRES, ROBOTS, SLOTS, clock, scenario
from .planner import score
from .avoidance import STEPS, crowd_at, market_crossing, ros_xy, trajectories
from .pedestrians import PEOPLE


def pose(point, angle=0.0):
    p = Pose()
    p.position.x, p.position.y = ros_xy(point)
    p.orientation.z, p.orientation.w = sin(angle / 2), cos(angle / 2)
    return p


def route_poses(frames):
    angle = 0.0
    for i, point in enumerate(frames):
        a, b = frames[max(i-1, 0)], frames[min(i+1, len(frames)-1)]
        if a != b:
            angle = atan2(a[1]-b[1], b[0]-a[0])
        yield pose(point, angle)


class Fleet(Node):
    def __init__(self):
        super().__init__("parcelworks")
        retained = QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL)
        self.grid_pub = self.create_publisher(OccupancyGrid, "~/map", retained)
        self.paths = {r.name: self.create_publisher(Path, f"~/path/{r.name}", retained)
                      for r in ROBOTS}
        self.poses = self.create_publisher(PoseArray, "~/robots", 10)
        self.walkers = self.create_publisher(PoseArray, "~/pedestrians", 10)
        self.create_service(SetBool, "~/close_walkway", self.change)
        self.create_service(SetBool, "~/add_crossing", self.add_crossing)
        self.create_service(Trigger, "~/reset", self.reset)
        self.declare_parameter("meet_minutes", 0)
        self.declare_parameter("lobby", "66")
        self.declare_parameter("service", "B2")
        self.declare_parameter("pedestrians", True)
        self.add_on_set_parameters_callback(self.validate)
        self.add_post_set_parameters_callback(self.replan)
        self.closed = False
        self.restart(False)
        self.create_timer(0.16 / STEPS, self.advance)

    def validate(self, parameters):
        for p in parameters:
            if p.name == "lobby" and p.value not in LOBBIES.values():
                return SetParametersResult(successful=False, reason="Choose 66, 68 or 71")
            if p.name == "service" and p.value not in CLASSES:
                return SetParametersResult(successful=False, reason="Choose A1, B2 or C3")
            if p.name == "meet_minutes" and p.value not in SLOTS:
                return SetParametersResult(successful=False, reason="Choose 0, 10 or 15 minutes")
        return SetParametersResult(successful=True)

    def replan(self, parameters):
        if any(p.name in ("meet_minutes", "lobby", "service", "pedestrians") for p in parameters):
            self.restart(self.closed)

    def restart(self, closed):
        floor, trips = scenario(closed, self.get_parameter("meet_minutes").value,
                                self.get_parameter("lobby").value, self.get_parameter("service").value)
        self.people = PEOPLE if self.get_parameter("pedestrians").value else ()
        motions = trajectories(trips, self.people)
        self.closed, self.frame = closed, 0
        self.finish, total = score([m.trip for m in motions])
        self.motions = motions
        self.routes = {}
        grid = OccupancyGrid()
        grid.header.frame_id = "map"
        grid.header.stamp = self.get_clock().now().to_msg()
        grid.info.map_load_time = grid.header.stamp
        grid.info.width, grid.info.height = floor.width, floor.height
        grid.info.resolution = float(METRES)
        grid.info.origin.orientation.w = 1.0
        grid.data = [0 if floor.free((x, y)) else 100
                     for y in range(floor.height) for x in range(floor.width)]
        self.grid_pub.publish(grid)
        for motion in motions:
            trip = motion.trip
            self.publish_route(motion, grid.header)
            self.get_logger().info(f"{trip.robot.name} -> Blk {LOBBIES[trip.order.drop]} "
                                   f"at {clock(trip.duration)} for {trip.order.name}, "
                                   f"passes={len(motion.passes)} waits={len(motion.waits)}")
        self.advance()
        return f"walkway_closed={closed} makespan={self.finish} total={total}"

    def publish_route(self, motion, header):
        name = motion.trip.robot.name
        route = list(route_poses(motion.frames))
        path = Path(header=header)
        path.poses = [PoseStamped(header=header, pose=p) for p in route]
        self.paths[name].publish(path)
        self.routes[name] = route

    def add_crossing(self, request, response):
        if not self.people or len(self.people) != len(PEOPLE):
            response.message = "Enable pedestrians and request only one crossing per run"
            response.success = False
            return response
        name = self.get_parameter("service").value
        try:
            motion, shopper, start = market_crossing(
                self.motions, name, self.people, request.data, self.frame)
        except ValueError as error:
            response.success, response.message = False, str(error)
            return response
        header = Path().header
        header.frame_id = "map"
        header.stamp = self.get_clock().now().to_msg()
        self.publish_route(motion, header)
        self.people = (*self.people, shopper)
        self.motions = [motion if m.trip.robot.name == name else m for m in self.motions]
        response.success = True
        response.message = f"{name} adjusted at frame {self.frame}, pass at {clock(start)}"
        return response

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
        positions.poses = [route[min(self.frame, len(route)-1)] for route in self.routes.values()]
        walkers = crowd_at(self.frame / STEPS, self.people)
        self.walkers.publish(PoseArray(header=positions.header, poses=[pose(p) for p in walkers]))
        self.poses.publish(positions)
        self.frame = min(self.frame + 1, self.finish * STEPS)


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
