# Parcelworks · Geylang Bahru

[Order and track a delivery](https://botdoge1202.github.io/ros2-parcelworks/) · [ROS 2 Jazzy checks](https://github.com/BotDoge1202/ros2-parcelworks/actions/workflows/ros.yml)

You’re pushing a pram home from the market. How do you carry two 5 kg bags of rice as well? Parcelworks lets you order from Block 69, pick a collection time and meet a robot at your lift lobby.

The setting draws on [Geylang Bahru Market and the surrounding blocks in Kallang](https://www.hdb.gov.sg/managing-my-home/living-in-my-community/exploring-my-neighbourhood/explore-my-town/kallang-whampoa/blocks-66-71-kallang-bahru). This is an independent simulation. The paths, crossings, stalls, prices and travel times are fictional. No payments are taken or robots dispatched.

## Try a delivery

1. Add two bags of jasmine rice and choose Block 66. At checkout, compare the ETA with and without footbridge works. The detour adds 160 metres and four simulated minutes to the immediate delivery.
2. Place the order. The app starts at 6:30 pm. Track your robot on the map or choose **Follow in 3D** to ride along, orbit the camera or switch robots.
3. Confirm collection at the lift lobby. Try ordering milk next and watch the assignment change. Current orders and recent receipts stay in this browser when local storage is available.

![Diagram of a planned delivery](docs/preview.svg)

## How the planner works

The basket selects A1 for light orders up to 6 kg, B2 for heavier loads up to 15 kg and C3 for chilled groceries up to 10 kg. Hot and chilled items require separate orders. The Python planner coordinates the selected load class and two neighbouring deliveries. It uses space-time A* to reserve cells and prevent head-on edge swaps. Each grid step covers 20 m in 30 simulated seconds. Robots can wait for later collections.

The web app selects from 54 plans exported by the same planner used by the ROS 2 node. Three lobbies (66, 68, 71), three robot classes, three collection times and two bridge states determine the plan. The map and 3D view share one clock. A browser needs no running ROS server. WebGL 2 is only required for the optional 3D view, which uses [Three.js r178](docs/vendor/THREE-LICENSE.txt).

The model assumes known paths, fixed speeds and perfectly timed moves. It does not model pedestrians, lift rides or real localisation. Searching robot priority orders is practical here because the fleet is small.

## Run locally

With Python 3.10+ and Node 22, start in the repository root.

```bash
(cd src/parcelworks && python3 -m unittest discover -s test -v)
python3 tools/render.py --check
node --test ci/motion.test.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [the local app](http://127.0.0.1:8080/). Serve the files over HTTP so ES modules load. After changing planner data or the HTML template, run `python3 tools/render.py` and commit the generated files. The estate artwork is tied to the grid layout.

## Run with ROS 2 Jazzy

```bash
source /opt/ros/jazzy/setup.bash
colcon build --packages-select parcelworks
source install/setup.bash
colcon test --packages-select parcelworks
colcon test-result --verbose
ros2 launch parcelworks geylang_bahru.launch.py
```

Source the workspace in a second terminal. Set `lobby` as a string, `service` to A1, B2 or C3, and `meet_minutes` to 0, 10 or 15. Changes restart the simulation.

```bash
ros2 param set /parcelworks lobby "'68'"
ros2 param set /parcelworks service C3
ros2 param set /parcelworks meet_minutes 15
ros2 service call /parcelworks/close_bridge std_srvs/srv/SetBool "{data: true}"
ros2 topic echo /parcelworks/robots --once
ros2 service call /parcelworks/reset std_srvs/srv/Trigger "{}"
```

In RViz, use the `map` frame. Subscribe to `/parcelworks/map` (OccupancyGrid) and `/parcelworks/path/{A1,B2,C3}` (Path) with transient local durability. The PoseArray at `/parcelworks/robots` lists A1, B2 and C3 in order.

GitHub Actions builds the installed package, checks for stale exports and runs [a second ROS process](ci/smoke.py) against a fresh default launch to test poses, routes, closure, rescheduling, reset and parameter rejection. Reproduce this last check with `python3 ci/smoke.py` before changing any parameters.
