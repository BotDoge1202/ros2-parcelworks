# Parcelworks

[![ROS 2 Jazzy](https://github.com/BotDoge1202/ros2-parcelworks/actions/workflows/ros.yml/badge.svg)](https://github.com/BotDoge1202/ros2-parcelworks/actions/workflows/ros.yml)

Three warehouse robots, three parcels and one narrow crossing. A Python dispatcher matches payload and refrigeration requirements, then schedules pickup and delivery using space-time A*. ROS 2 publishes the occupancy grid, paths and changing poses.

## Quick start
From the repository root with ROS 2 Jazzy and colcon installed, run

```bash
source /opt/ros/jazzy/setup.bash
colcon build --packages-select parcelworks
source install/setup.bash
ros2 launch parcelworks warehouse.launch.py
```

In a second sourced terminal, close the central aisle to restart the scenario with a detour.

```bash
ros2 service call /parcelworks/close_aisle std_srvs/srv/SetBool "{data: true}"
ros2 topic echo /parcelworks/robots --once
```

## Run without ROS

```bash
cd src/parcelworks
python3 -m parcelworks.demo
python3 -m unittest discover -s test -v
```

This is an educational grid simulation with synthetic data. No robot hardware or physical motion controller is involved.
