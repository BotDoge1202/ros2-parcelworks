"""Check the installed package across DDS with a separate launch process."""
from time import monotonic
from math import isclose

from parcelworks.live import STEPS

import rclpy
from geometry_msgs.msg import PoseArray
from rclpy.parameter import Parameter
from rcl_interfaces.srv import SetParameters
from nav_msgs.msg import OccupancyGrid, Path
from rclpy.qos import DurabilityPolicy, QoSProfile
from std_srvs.srv import SetBool, Trigger


def main():
    rclpy.init()
    listener = rclpy.create_node("parcelworks_probe")
    snapshots = {}
    positions = []
    people = []
    qos = QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL)
    for name, kind in [("map", OccupancyGrid), ("path/A1", Path), ("path/B2", Path), ("path/C3", Path)]:
        listener.create_subscription(kind, "/parcelworks/" + name,
                                     lambda msg, key=name: snapshots.update({key: msg}), qos)
    listener.create_subscription(PoseArray, "/parcelworks/robots", positions.append, 10)

    listener.create_subscription(PoseArray, "/parcelworks/pedestrians", people.append, 10)

    def until(predicate, what):
        deadline = monotonic() + 50
        while not predicate():
            if monotonic() > deadline:
                raise RuntimeError(f"Timed out waiting for {what}. Received {list(snapshots)}")
            rclpy.spin_once(listener, timeout_sec=0.1)

    def check(closed):
        until(lambda: len(snapshots) == 4 and len(positions) >= 2 and people, "map, paths and motion")
        grid = snapshots["map"]
        assert grid.header.frame_id == "map" and grid.info.resolution == 3.0
        assert grid.data[23 * grid.info.width + 11] == (100 if closed else 0)
        for name in ("A1", "B2", "C3"):
            route = snapshots["path/" + name]
            assert 1 <= len(route.poses) <= STEPS
            assert all(p.header == route.header for p in route.poses)
        assert all(len(p.poses) == 3 for p in positions)

    check(False)
    assert len(people[-1].poses) == 40
    assert people[-1].header.frame_id == "map"
    settings = listener.create_client(SetParameters, "/parcelworks/set_parameters")
    assert settings.wait_for_service(timeout_sec=10.0)

    def configure(key, value, valid=True):
        snapshots.clear()
        positions.clear()
        people.clear()
        parameter = Parameter(key, value=value).to_parameter_msg()
        change = settings.call_async(SetParameters.Request(parameters=[parameter]))
        until(change.done, key)
        assert change.result().results[0].successful == valid

    configure("seed", 1)
    # Discovery may have taken longer than the first pass. Start at dispatch.
    reset = listener.create_client(Trigger, "/parcelworks/reset")
    assert reset.wait_for_service(timeout_sec=10.0)
    crossing = listener.create_client(SetBool, "/parcelworks/add_crossing")
    assert crossing.wait_for_service(timeout_sec=10.0)
    restarted = reset.call_async(Trigger.Request())
    until(restarted.done, "restart for steering check")
    assert restarted.result().success
    positions.clear()
    until(lambda: len(positions) >= 4, "fleet already in motion")
    change = crossing.call_async(SetBool.Request(data=True))
    until(change.done, "request for an extra shopper")
    assert change.result().success, change.result().message
    until(lambda: len(people[-1].poses) == 41, "41st shopper at market approach")
    repeated = crossing.call_async(SetBool.Request(data=False))
    until(repeated.done, "duplicate request")
    assert not repeated.result().success
    until(lambda: any(p.poses[1].position.y > 95.5 and 17 < p.poses[1].position.x < 22
                      for p in positions), "B2 leaving the centreline")
    until(lambda: any(isclose(p.poses[1].position.y, 94.5) and p.poses[1].position.x > 25
                      for p in positions), "B2 merging back")
    assert any(p.header.stamp == q.header.stamp for p in positions for q in people)
    until(lambda: len(snapshots["path/B2"].poses) > 1, "short steering horizon")
    route = snapshots["path/B2"]
    until(lambda: any(p.header == route.header for p in positions), "matching robot and path stamps")
    robot = next(p.poses[1] for p in positions if p.header == route.header)
    assert robot.position == route.poses[0].pose.position

    configure("pedestrians", False)
    check(False)
    until(lambda: not people[-1].poses, "empty pavement")
    configure("pedestrians", True)
    check(False)
    until(lambda: len(people[-1].poses) == 40, "original crowd restored")
    for service, kind, request in [
        ("close_walkway", SetBool, SetBool.Request(data=True)), ("reset", Trigger, Trigger.Request())
    ]:
        client = listener.create_client(kind, "/parcelworks/" + service)
        assert client.wait_for_service(timeout_sec=10.0)
        snapshots.clear()
        positions.clear()
        response = client.call_async(request)
        until(response.done, service)
        assert response.result().success and "walkway_closed=True" in response.result().message
        check(True)
    until(lambda: all(len(snapshots["path/"+r].poses)==1 for r in ("A1","B2","C3"))
          and all(p.position.x == x and p.position.y == y for p,(x,y) in zip(positions[-1].poses,
                  [(73.5,94.5),(22.5,55.5),(52.5,4.5)])), "last delivery")
    assert sum(p.poses[1].position.x == 43.5 and p.poses[1].position.y == 88.5
               for p in positions) >= 16, "B2 should load rice inside the market"
    assert [(p.position.x, p.position.y) for p in positions[-1].poses] == [
        (73.5, 94.5), (22.5, 55.5), (52.5, 4.5)]

    configure("meet_minutes", 7, valid=False)
    configure("meet_minutes", 15)
    check(True)
    until(lambda: len(positions) >= 10, "scheduled departure")
    assert all(p.poses[1].position.x == 1.5 for p in positions[-8:])
    configure("meet_minutes", 0)
    configure("fairprice", True)
    configure("items", "kopi", valid=False)
    configure("items", "rice,eggs")
    for y in (-4.5, -10.5):
        until(lambda: sum(p.poses[1].position.y == y and p.poses[1].position.x == 46.5
                          for p in positions) >= 16, f"B2 loading inside FairPrice at {y}")
    assert snapshots["map"].info.origin.position.y < 0
    print("Verified pedestrian passes, crowd toggle, routes, motion, walkway closure, reset, lobby arrivals and rescheduling")
    listener.destroy_node()
    rclpy.shutdown()


if __name__ == "__main__":
    main()
