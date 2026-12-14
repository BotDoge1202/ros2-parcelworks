"""Check the installed package across DDS with a separate launch process."""
from time import monotonic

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
    qos = QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL)
    for name, kind in [("map", OccupancyGrid), ("path/A1", Path), ("path/B2", Path), ("path/C3", Path)]:
        listener.create_subscription(kind, "/parcelworks/" + name,
                                     lambda msg, key=name: snapshots.update({key: msg}), qos)
    listener.create_subscription(PoseArray, "/parcelworks/robots", positions.append, 10)

    def until(predicate, what):
        deadline = monotonic() + 25
        while not predicate():
            if monotonic() > deadline:
                raise RuntimeError(f"Timed out waiting for {what}. Received {list(snapshots)}")
            rclpy.spin_once(listener, timeout_sec=0.1)

    def check(closed, lengths):
        until(lambda: len(snapshots) == 4 and len(positions) >= 2, "map, paths and motion")
        grid = snapshots["map"]
        assert grid.header.frame_id == "map" and grid.info.resolution == 3.0
        assert grid.data[23 * grid.info.width + 11] == (100 if closed else 0)
        for name, count in zip(("A1", "B2", "C3"), lengths):
            assert len(snapshots["path/" + name].poses) == count
        assert all(len(p.poses) == 3 for p in positions)

    check(False, (29, 35, 56))
    for service, kind, request in [
        ("close_walkway", SetBool, SetBool.Request(data=True)), ("reset", Trigger, Trigger.Request())
    ]:
        client = listener.create_client(kind, "/parcelworks/" + service)
        assert client.wait_for_service(timeout_sec=10.0)
        snapshots.clear()
        positions.clear()
        response = client.call_async(request)
        until(response.done, service)
        assert response.result().success and "makespan=75" in response.result().message
        check(True, (29, 50, 76))
    until(lambda: positions[-1].poses[2].position.y == 4.5
          and positions[-1].poses[2].position.x == 52.5, "last delivery")
    assert [(p.position.x, p.position.y) for p in positions[-1].poses] == [
        (73.5, 94.5), (22.5, 55.5), (52.5, 4.5)]

    settings = listener.create_client(SetParameters, "/parcelworks/set_parameters")
    assert settings.wait_for_service(timeout_sec=10.0)
    for minutes, valid in [(7, False), (15, True)]:
        snapshots.clear()
        positions.clear()
        parameter = Parameter("meet_minutes", value=minutes).to_parameter_msg()
        change = settings.call_async(SetParameters.Request(parameters=[parameter]))
        until(change.done, "resident time change")
        assert change.result().results[0].successful == valid
    check(True, (29, 91, 76))
    rice = snapshots["path/B2"].poses
    assert all(p.pose.position.x == 1.5 for p in rice[:45])
    assert rice[45].pose.position.x == 4.5
    assert rice[-1].pose.position.x == 22.5
    print("Verified routes, motion, walkway closure, reset, lobby arrivals and rescheduling")
    listener.destroy_node()
    rclpy.shutdown()


if __name__ == "__main__":
    main()
