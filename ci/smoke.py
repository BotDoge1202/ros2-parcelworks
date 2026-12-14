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
        assert grid.header.frame_id == "map" and grid.info.resolution == 20.0
        assert grid.data[5 * grid.info.width + 8] == (100 if closed else 0)
        for name, count in zip(("A1", "B2", "C3"), lengths):
            assert len(snapshots["path/" + name].poses) == count
        assert all(len(p.poses) == 3 for p in positions)

    check(False, (23, 17, 24))
    for service, kind, request in [
        ("close_bridge", SetBool, SetBool.Request(data=True)), ("reset", Trigger, Trigger.Request())
    ]:
        client = listener.create_client(kind, "/parcelworks/" + service)
        assert client.wait_for_service(timeout_sec=10.0)
        snapshots.clear()
        positions.clear()
        response = client.call_async(request)
        until(response.done, service)
        assert response.result().success and "makespan=24" in response.result().message
        check(True, (23, 25, 24))
    until(lambda: positions[-1].poses[1].position.x == 10.0 and positions[-1].poses[1].position.y == 110.0, "last delivery")
    assert [(p.position.x, p.position.y) for p in positions[-1].poses] == [
        (10.0, 190.0), (10.0, 110.0), (10.0, 30.0)]

    settings = listener.create_client(SetParameters, "/parcelworks/set_parameters")
    assert settings.wait_for_service(timeout_sec=10.0)
    for minutes, valid in [(7, False), (15, True)]:
        snapshots.clear()
        positions.clear()
        parameter = Parameter("meet_minutes", value=minutes).to_parameter_msg()
        change = settings.call_async(SetParameters.Request(parameters=[parameter]))
        until(change.done, "resident time change")
        assert change.result().results[0].successful == valid
    check(True, (23, 31, 24))
    rice = snapshots["path/B2"].poses
    assert all(p.pose.position.x == 330.0 for p in rice[:7])
    assert rice[7].pose.position.x == 310.0
    assert rice[-1].pose.position.x == 10.0
    print("Verified routes, motion, bridge closure, reset, lobby arrivals and rescheduling")
    listener.destroy_node()
    rclpy.shutdown()


if __name__ == "__main__":
    main()
