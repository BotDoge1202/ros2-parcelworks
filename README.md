# Parcelworks

[![ROS 2 Jazzy](https://github.com/BotDoge1202/ros2-parcelworks/actions/workflows/ros.yml/badge.svg)](https://github.com/BotDoge1202/ros2-parcelworks/actions/workflows/ros.yml)

Three warehouse robots, three parcels and one narrow crossing. A Python dispatcher matches payload and refrigeration requirements, then schedules pickup and delivery using space-time A*. ROS 2 publishes the occupancy grid, paths and changing poses.

**[Open the interactive replay](https://botdoge1202.github.io/ros2-parcelworks/)** or open `docs/index.html` directly after cloning. No installation or server required. Scrub to tick 10, then switch the central aisle from open to closed.

![At tick 10, C3 uses a side aisle to let B2 pass.](docs/preview.svg)

## What changes when an aisle closes?

| Scenario | A1 · Mailer | B2 · Bulk box | C3 · Cold pack | Last delivery | Sum of travel times |
| --- | ---: | ---: | ---: | ---: | ---: |
| Open | 16 | 16 | 22 | 22 | 54 |
| Closed | 16 | 24 | 28 | 28 | 68 |

These are simulated ticks on a 17 × 11 grid. One tick is a move to a neighbouring cell or a wait. B2 is the only robot that can carry the 12 kg box. Both A1 and C3 have refrigeration. Trying both assignments leaves A1 near the mailer and sends C3 for the cold pack. Closing a single cell adds six ticks to the last delivery.

## How it works

1. **Dispatch.** Enumerate compatible one-to-one assignments, then try each robot priority order. Score complete schedules by the last arrival time, breaking ties by summed travel time.
2. **Routing.** A* searches position, tick and whether the parcel has been picked up. The heuristic adds Manhattan distances to the remaining stops. Waiting is a legal move.
3. **Reservations.** Earlier paths reserve cells over time. A later path cannot enter an occupied cell or swap places with another robot in one tick. Each final dock stays occupied. Arrival is delayed if another path still needs to cross it.
4. **Playback.** The ROS node publishes the map and routes with transient local durability. A 4 Hz timer publishes fleet poses. The browser plays two stored outputs of the same planner, with a slower playback rate for inspection.

The planner tries one path per priority decision, so it can miss feasible schedules and does not guarantee global optimality. The batch search grows factorially, is limited to four robots and uses a default horizon of 64 ticks. Robots occupy one cell with instantaneous turns. The model omits acceleration, localization error and continuous geometry.

## Quick start
With ROS 2 Jazzy (ros-base) and colcon installed, run

```bash
git clone https://github.com/BotDoge1202/ros2-parcelworks.git
cd ros2-parcelworks
source /opt/ros/jazzy/setup.bash
colcon build --packages-select parcelworks
source install/setup.bash
ros2 launch parcelworks warehouse.launch.py
```

In a second sourced terminal, close the central aisle to restart the scenario with a detour.

```bash
ros2 service call /parcelworks/close_aisle std_srvs/srv/SetBool "{data: true}"
ros2 topic echo /parcelworks/robots --once
ros2 service call /parcelworks/reset std_srvs/srv/Trigger "{}"
```

Use `{data: false}` to reopen the aisle. Each request starts a fresh batch at tick zero. The reset service keeps the current layout. The fleet holds its final poses until reset.

| Interface | Type | Purpose |
| --- | --- | --- |
| `/parcelworks/map` | nav_msgs/OccupancyGrid | 1 m square cells, 0 free and 100 blocked |
| `/parcelworks/path/{A1,B2,C3}` | nav_msgs/Path | One path per robot, indexed by simulation tick |
| `/parcelworks/robots` | geometry_msgs/PoseArray | Current cell centres in A1, B2, C3 order |
| `/parcelworks/close_aisle` | std_srvs/SetBool | Recompute with the chosen aisle state |
| `/parcelworks/reset` | std_srvs/Trigger | Restart the current scenario |

In RViz, select the fixed frame `map`. Add Map and Path displays with transient local durability, plus a PoseArray display for the robot positions.

## Run without ROS

Python 3.10+ and the standard library are enough. Start in the repository root.

```bash
cd src/parcelworks
python3 -m parcelworks.demo
python3 -m unittest discover -s test -v
cd ../..
python3 tools/render.py --check
```

To change the layout or fleet, edit [demo.py](src/parcelworks/parcelworks/demo.py). Run `python3 tools/render.py` to regenerate the static replay for the included scenarios. The viewer is designed around the demo's dimensions and three robots.

## Validation

GitHub Actions builds the installed ROS package, runs the planner tests and checks the replay for drift. A [separate ROS client](ci/smoke.py) receives the live topics, changes the aisle state, resets the simulation and checks all three final positions. To reproduce this locally, keep the launch process running with the aisle open, source the workspace in another terminal and run `python3 ci/smoke.py`.

This educational simulation uses synthetic data and sends no commands to physical robots.
