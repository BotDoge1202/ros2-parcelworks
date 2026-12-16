"""Publish the planned fleet as standard ROS 2 messages for RViz or clients."""
from math import atan2, cos, sin
from secrets import randbelow

import rclpy
from geometry_msgs.msg import Pose, PoseArray, PoseStamped
from nav_msgs.msg import OccupancyGrid, Path
from rcl_interfaces.msg import SetParametersResult
from rclpy.node import Node
from rclpy.qos import DurabilityPolicy, QoSProfile
from std_srvs.srv import SetBool, Trigger

from .demo import CLASSES, LOBBIES, METRES, ROBOTS, SLOTS, scenario
from .avoidance import ros_xy, world
from .live import MARKET_ITEMS, STORE_ITEMS, STEPS, Controller, Crowd, approach, collection_routes
from .pedestrians import PEOPLE


def pickup_indices(items, store):
    groups = STORE_ITEMS if store else MARKET_ITEMS
    requested = {key.strip() for key in items.split(",")}
    if not requested.issubset(set().union(*groups)):
        raise ValueError("Unknown item or unavailable at this location")
    if requested.intersection(MARKET_ITEMS[4]) and requested.intersection({"kopi", "toast", "chicken"}):
        raise ValueError("Separate hot food and chilled groceries")
    return [i for i, group in enumerate(groups) if requested.intersection(group)]


def pose(point, angle=0.0):
    p = Pose()
    p.position.x, p.position.y = ros_xy(point)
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
        self.walkers = self.create_publisher(PoseArray, "~/pedestrians", 10)
        self.create_service(SetBool, "~/close_walkway", self.change)
        self.create_service(SetBool, "~/add_crossing", self.add_crossing)
        self.create_service(Trigger, "~/reset", self.reset)
        self.declare_parameter("meet_minutes", 0)
        self.declare_parameter("lobby", "66")
        self.declare_parameter("service", "B2")
        self.declare_parameter("pedestrians", True)
        self.declare_parameter("seed", 0)
        self.declare_parameter("fairprice", False)
        self.declare_parameter("items", "auto")
        self.add_on_set_parameters_callback(self.validate)
        self.add_post_set_parameters_callback(self.replan)
        self.closed = False
        self.restart(False)
        self.create_timer(0.24 / STEPS, self.advance)

    def validate(self, parameters):
        for p in parameters:
            if p.name == "lobby" and p.value not in LOBBIES.values():
                return SetParametersResult(successful=False, reason="Choose 66, 68 or 71")
            if p.name == "service" and p.value not in CLASSES:
                return SetParametersResult(successful=False, reason="Choose A1, B2 or C3")
            if p.name == "meet_minutes" and p.value not in SLOTS:
                return SetParametersResult(successful=False, reason="Choose 0, 10 or 15 minutes")
        changes = {p.name: p.value for p in parameters}
        items = changes.get("items", self.get_parameter("items").value)
        store = changes.get("fairprice", self.get_parameter("fairprice").value)
        if items != "auto":
            try:
                pickup_indices(items, store)
            except ValueError as error:
                return SetParametersResult(successful=False, reason=str(error))
        return SetParametersResult(successful=True)

    def replan(self, parameters):
        if any(p.name in ("meet_minutes", "lobby", "service", "pedestrians", "seed", "fairprice", "items") for p in parameters):
            self.restart(self.closed)

    def restart(self, closed):
        floor, trips = scenario(closed, self.get_parameter("meet_minutes").value,
                                self.get_parameter("lobby").value, self.get_parameter("service").value)
        self.closed = closed
        self.trips = trips
        self.selected = next(i for i, t in enumerate(trips)
                             if t.robot.name == self.get_parameter("service").value)
        self.seed = self.get_parameter("seed").value or randbelow(2147483646)
        lines = PEOPLE if self.get_parameter("pedestrians").value else ()
        self.crowd = Crowd(lines, self.seed)
        self.store = self.get_parameter("fairprice").value
        counters = [0, 0, 2] if self.store else [1, 0, 4]
        items = self.get_parameter("items").value
        stops = [counters[self.selected]] if items == "auto" else pickup_indices(items, self.store)
        routes = collection_routes([[world(p) for p in t.path] for t in trips],
                                   self.selected, stops, self.store,
                                   closed, self.get_parameter("meet_minutes").value * 6)
        self.control = Controller(routes)
        self.headings = [0.0 for _ in trips]
        self.crossing = 0
        self.passed_market = False
        grid = OccupancyGrid()
        grid.header.frame_id = "map"
        grid.header.stamp = self.get_clock().now().to_msg()
        grid.info.map_load_time = grid.header.stamp
        grid.info.width, grid.info.height = floor.width, floor.height
        grid.info.resolution = float(METRES)
        grid.info.origin.orientation.w = 1.0
        # Extend the south edge to include the store without shifting map poses.
        extra = 8 if self.store else 0
        grid.info.height += extra
        grid.info.origin.position.y = float(-extra * METRES)
        used = {((x+60)//3, (42-z)//3) for path in routes for x, z in path}
        grid.data = [0 if floor.free((x, y)) or (x, y) in used else 100
                     for y in range(-extra, floor.height) for x in range(floor.width)]
        self.grid_pub.publish(grid)
        self.publish(grid.header)
        result = f"walkway_closed={closed} seed={self.seed}"
        self.get_logger().info(result)
        return result

    def add_crossing(self, request, response):
        if self.store:
            response.message = "The supermarket trip bypasses the market crossing."
            response.success = False
            return response
        if not self.crowd.walkers or self.passed_market or self.crossing:
            response.message = "No crossing available. Enable pedestrians and request before the market."
            response.success = False
            return response
        self.crossing = 1 if request.data else -1
        response.success = True
        response.message = "Shopper requested. Steering will depend on observed traffic."
        return response

    def change(self, request, response):
        response.message = self.restart(request.data)
        response.success = True
        return response

    def reset(self, request, response):
        response.message = self.restart(self.closed)
        response.success = True
        return response

    def publish(self, header):
        people = [pose((w.x, w.z), atan2(-w.az*w.sign, w.ax*w.sign))
                  for w in self.crowd.walkers]
        self.walkers.publish(PoseArray(header=header, poses=people))
        positions = []
        for i, bot in enumerate(self.control.bots):
            positions.append(pose(bot.pos, self.headings[i]))
            # A rolling local path, never a promise about the rest of the trip.
            points = [bot.pos] + bot.intent[2:]
            route = Path(header=header)
            angle = self.headings[i]
            for j, point in enumerate(points):
                if j+1 < len(points):
                    nxt = points[j+1]
                    angle = atan2(point[1]-nxt[1], nxt[0]-point[0])
                route.poses.append(PoseStamped(header=header, pose=pose(point, angle)))
            self.paths[self.trips[i].robot.name].publish(route)
        self.poses.publish(PoseArray(header=header, poses=positions))

    def advance(self):
        bots = self.control.bots
        if not self.passed_market and approach(bots[self.selected]):
            self.passed_market = True
            if self.crossing:
                self.crowd.cross(-40.5, self.crossing)
        previous = [b.pos for b in bots]
        # Sense, decide, then advance both systems one substep. Random turns
        # are sampled after steering, so the controller cannot see them early.
        self.control.step(self.crowd.observations())
        self.crowd.step()
        for i, bot in enumerate(bots):
            x, z = previous[i]
            if previous[i] != bot.pos:
                self.headings[i] = atan2(z-bot.pos[1], bot.pos[0]-x)
        header = PoseArray().header
        header.frame_id = "map"
        header.stamp = self.get_clock().now().to_msg()
        self.publish(header)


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
