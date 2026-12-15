"""Check the installed package across DDS with a separate launch process."""
from time import monotonic
from math import isclose

from parcelworks.avoidance import STEPS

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
        deadline = monotonic() + 25
        while not predicate():
            if monotonic() > deadline:
                raise RuntimeError(f"Timed out waiting for {what}. Received {list(snapshots)}")
            rclpy.spin_once(listener, timeout_sec=0.1)

    def check(closed, durations):
        until(lambda: len(snapshots) == 4 and len(positions) >= 2 and people, "map, paths and motion")
        grid = snapshots["map"]
        assert grid.header.frame_id == "map" and grid.info.resolution == 3.0
        assert grid.data[23 * grid.info.width + 11] == (100 if closed else 0)
        for name, count in zip(("A1", "B2", "C3"), durations):
            assert len(snapshots["path/" + name].poses) == count * STEPS + 1
        assert all(len(p.poses) == 3 for p in positions)

    check(False, (28, 38, 65))
    assert len(people[-1].poses) == 40
    assert people[-1].header.frame_id == "map"
    rice = snapshots["path/B2"].poses
    mid = rice[9*STEPS+STEPS//2].pose.position
    assert isclose(mid.x, 12) and isclose(mid.y, 93.1)
    assert rice[11*STEPS].pose.position.y == 94.5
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
    until(lambda: len(people[-1].poses) == 41 and
          isclose(snapshots["path/B2"].poses[12*STEPS+4].pose.position.y, 95.9),
          "updated path and 41st shopper")
    assert len(snapshots["path/B2"].poses) == len(rice)
    repeated = crossing.call_async(SetBool.Request(data=False))
    until(repeated.done, "duplicate request")
    assert not repeated.result().success
    until(lambda: any(p.poses[1].position.y < 93.5 and 10 < p.poses[1].position.x < 15
                      for p in positions), "B2 steering around the shopper")
    until(lambda: any(isclose(p.poses[1].position.y, 95.9) for p in positions),
          "B2 steering around the new shopper")
    assert any(p.header.stamp == q.header.stamp for p in positions for q in people)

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

    configure("pedestrians", False)
    check(False, (28, 34, 55))
    until(lambda: not people[-1].poses, "empty pavement")
    assert snapshots["path/B2"].poses[9*STEPS+STEPS//2].pose.position.y == 94.5
    configure("pedestrians", True)
    check(False, (28, 38, 65))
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
        assert response.result().success and "makespan=77" in response.result().message
        check(True, (28, 49, 77))
    until(lambda: positions[-1].poses[2].position.y == 4.5
          and positions[-1].poses[2].position.x == 52.5, "last delivery")
    assert [(p.position.x, p.position.y) for p in positions[-1].poses] == [
        (73.5, 94.5), (22.5, 55.5), (52.5, 4.5)]

    configure("meet_minutes", 7, valid=False)
    configure("meet_minutes", 15)
    check(True, (28, 90, 77))
    rice = snapshots["path/B2"].poses
    assert all(p.pose.position.x == 1.5 for p in rice[:44*STEPS+1])
    assert rice[45*STEPS].pose.position.x == 4.5
    assert rice[-1].pose.position.x == 22.5
    print("Verified pedestrian passes, crowd toggle, routes, motion, walkway closure, reset, lobby arrivals and rescheduling")
    listener.destroy_node()
    rclpy.shutdown()


if __name__ == "__main__":
    main()
