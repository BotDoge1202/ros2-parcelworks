# Parcelworks · Geylang Bahru

[Order and track a delivery](https://botdoge1202.github.io/ros2-parcelworks/) · [ROS 2 Jazzy checks](https://github.com/BotDoge1202/ros2-parcelworks/actions/workflows/ros.yml)

You’re pushing a pram home from the market. How do you carry two 5 kg bags of rice as well? Parcelworks lets you order from Block 69, pick a collection time and meet a robot near your block.

The setting draws on [Geylang Bahru Market and the surrounding blocks in Kallang](https://www.hdb.gov.sg/managing-my-home/living-in-my-community/exploring-my-neighbourhood/explore-my-town/kallang-whampoa/blocks-66-71-kallang-bahru). This is an independent simulation. Roads, building footprints and main paths follow the local map. Stalls, prices, collection points and travel times are simulated. No payments are taken or robots dispatched.

## Try a delivery

1. Add two bags of jasmine rice and choose Block 66. At checkout, compare the ETA with and without the walkway closure beside the amphitheatre. With simulated foot traffic, the detour adds 42 metres. The arrival time shifts from 6:36:20 pm to 6:38:40 pm.
2. Place the order. The app starts at 6:30 pm. Choose **Follow in 3D** and watch B2 stop for a shopper. An amber ring marks the wait. The same shoppers appear as orange dots on the map. Switch to **Junction** to see cars and buses follow the signals at Kallang Bahru and Geylang Bahru.
3. Confirm collection at the marked stop. Try ordering milk next and watch the assignment change. Current orders and recent receipts stay in this browser when local storage is available.

![Diagram of a planned delivery](docs/preview.svg)

## Geography and credits

[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [local geographic extract](tools/geylang-bahru.json) and the derived map database are available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The software licence does not supersede these terms. [Import script and bounding box](tools/import_osm.py).

Both views use local metres relative to 1.32143° N, 103.87004° E. The grid follows the estate axes, rotated 31.8 degrees from east. The SVG rotates back to north up. Footways 547147033–547147036 guide the grid near the amphitheatre. Entrances, staging bays and the short final approach to the shops at Block 71 are approximate. The app does not need third-party tiles or a location permission.

[Jalan Besar Town Council](https://jbtc.org.sg/publications/gallery/town-improvement-projects-in-fy-2020-2021/) records the covered link from Blocks 67 and 69 to the amphitheatre. [BCA’s 2018 Universal Design awards, page B23](https://www.nas.gov.sg/archivesonline/data/pdfdoc/20180511002/Annex%20C%20-%20UDMA%202018.pdf#page=24) document the colourful facade and sheltered access. Dotted lines on the map show modelled shelter segments. Roof lengths, columns, storey heights, trees and shop signs are illustrative. Do not use the app for pedestrian directions or robot navigation.

## How the planner works

The basket selects A1 for light orders up to 6 kg, B2 for heavier loads up to 15 kg and C3 for chilled groceries up to 10 kg. Hot and chilled items require separate orders. The Python planner coordinates the selected load class and two neighbouring deliveries. It uses space-time A* to reserve cells and prevent head-on edge swaps. Each grid step covers 3 m in 10 simulated seconds. Robots can wait for later collections.

The web app selects from 54 plans exported by the same planner used by the ROS 2 node. Three collection blocks (66, 68, 71), three robot classes, three collection times and two walkway states determine the plan. The map and 3D view share one clock. A browser needs no running ROS server. WebGL 2 is only required for the optional 3D view, which uses [Three.js r178](docs/vendor/THREE-LICENSE.txt).

### How robots give way

The browser adds 40 animated pedestrians to the ROS 2 routes. Before quoting an ETA, it checks each proposed 3 m move against the space each person will cover during that tick. If a pedestrian comes within 1.38 m of the segment, the robot brakes at the previous waypoint and checks again on the next tick. Robots waiting for a shared cell keep their place in the original reservation order. Both views replay that schedule, including pickup, waiting and arrival.

Pedestrian paths and signal timing are scripted. Cars and buses use separate carriageways, with an approximate extension where the road extract ends inside the junction. They stay off the delivery paths. The ROS 2 node publishes the base plans. Pedestrian prediction runs in the browser and assumes known trajectories. The simulation omits live sensors, localisation and lift rides.

## Run locally

With Python 3.10+ and Node 22, start in the repository root.

```bash
(cd src/parcelworks && python3 -m unittest discover -s test -v)
python3 tools/render.py --check
node --test ci/motion.test.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [the local app](http://127.0.0.1:8080/). Serve the files over HTTP so ES modules load. After changing planner data or the HTML template, run `python3 tools/render.py` and commit the generated files. The estate artwork is generated from the committed geographic extract.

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
ros2 service call /parcelworks/close_walkway std_srvs/srv/SetBool "{data: true}"
ros2 topic echo /parcelworks/robots --once
ros2 service call /parcelworks/reset std_srvs/srv/Trigger "{}"
```

In RViz, use the `map` frame. Subscribe to `/parcelworks/map` (OccupancyGrid) and `/parcelworks/path/{A1,B2,C3}` (Path) with transient local durability. The PoseArray at `/parcelworks/robots` lists A1, B2 and C3 in order.

GitHub Actions builds the installed package, checks for stale exports and runs [a second ROS process](ci/smoke.py) against a fresh default launch to test poses, routes, closure, rescheduling, reset and parameter rejection. Reproduce this last check with `python3 ci/smoke.py` before changing any parameters.
