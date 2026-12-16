# Parcelworks · Geylang Bahru

[Order and track a delivery](https://botdoge1202.github.io/ros2-parcelworks/) · [ROS 2 Jazzy checks](https://github.com/BotDoge1202/ros2-parcelworks/actions/workflows/ros.yml)

You’re pushing a pram home from the market. How do you carry two 5 kg bags of rice as well? Parcelworks lets you order from Geylang Bahru Market at Block 69 or FairPrice at Block 71, pick a collection time and meet a robot near your block.

The setting draws on [Geylang Bahru Market and the surrounding blocks in Kallang](https://www.hdb.gov.sg/managing-my-home/living-in-my-community/exploring-my-neighbourhood/explore-my-town/kallang-whampoa/blocks-66-71-kallang-bahru). This is an independent simulation. Roads, building footprints and main paths follow the local map. Stalls, prices, collection points and travel times are simulated. No payments are taken or robots dispatched.

## Try a delivery

1. Add two bags of jasmine rice and choose Block 66. At checkout, compare the ETA with and without the walkway closure beside the amphitheatre. The estimate updates as the robot meets pedestrians. Leave the walkway open for the first run.
2. Place the order. The app starts at 6:30 pm. B2 carries both 5 kg bags. A1 and C3 pick up separate orders for neighbouring blocks. Choose **Shops 3D** to see the car park entrance, the hawker centre and the pickup corner. Choose **Follow in 3D** and follow B2. Shoppers pause or turn back at random, so even identical orders can take different amounts of time. A teal ring marks a pass. Amber means the robot is waiting for a narrow crossing to clear. The same shoppers appear as orange dots on the map. Switch to **Junction** to see cars and buses follow the signals at Kallang Bahru and Geylang Bahru.
3. Under **Send a shopper across**, choose **From left** or **From right** before the robot reaches the market. Look for the yellow cap. After it passes, select either side to replay the encounter on a magnified map or in 3D. The order clock pauses during replay and continues from the same point.
4. Confirm collection at the marked stop. Try rice, eggs and milk next. C3 visits Rice & Grain, Eggs & Kaya and Chilled Foods. Select **Watch** beside a stop to follow the robot in, see the conveyor feed the order forward and watch the arm transfer it onto the deck. **Replay** shows a completed stop without rewinding your delivery.
5. Repeat this grocery order and change **Pick up from** to **NTUC FairPrice · Blk 71** at checkout. Follow the robot through the shopfront, past the pantry to the chillers and out through a separate aisle. Hawker meals are available at the market only. Current orders and recent receipts stay in this browser when local storage is available.

![Diagram of a planned delivery](docs/preview.svg)

## Geography and credits

[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [local geographic extract](tools/geylang-bahru.json) and the derived map database are available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The software licence does not supersede these terms. [Import script and bounding box](tools/import_osm.py).

Both views use local metres relative to 1.32143° N, 103.87004° E. The grid follows the estate axes, rotated 31.8 degrees from east. The SVG rotates back to north up. Footways 547147033–547147036 guide the grid near the amphitheatre. Entrances, staging bays and the short final approach to the shops at Block 71 are approximate. The app does not need third-party tiles or a location permission.

[Jalan Besar Town Council](https://jbtc.org.sg/publications/gallery/town-improvement-projects-in-fy-2020-2021/) records the covered link from Blocks 67 and 69 to the amphitheatre. [BCA’s 2018 Universal Design awards, page B23](https://www.nas.gov.sg/archivesonline/data/pdfdoc/20180511002/Annex%20C%20-%20UDMA%202018.pdf#page=24) document the colourful facade and sheltered access. The [car park entrance photo](https://sg.style.yahoo.com/11-hawker-stalls-must-check-110051322.html) and [second entrance photo](https://eatshopplay.sg/listing/geylang-bahru-market-food-centre/) guided the stepped signs, cladding, louvres and sheltered dining area. The 3D model uses the length, width, centre and bearing of the mapped Block 69 footprint. Door locations, parking spaces, interior aisles, stalls and the pickup spot are estimates. The Google Maps link opens a separate location page. Dotted lines on the map show modelled shelter segments. Roof lengths, columns, storey heights, trees and shop signs are illustrative. Do not use the app for pedestrian directions or robot navigation.

[FairPrice lists the Kallang Bahru outlet at Block 71](https://www.fairprice.com.sg/events/in-store/protective-mask-advisory/). Its interior, service counters and robotic loading equipment are fictional. This project is independent of FairPrice.

## How the planner works

The basket selects A1 for light orders up to 6 kg, B2 for heavier loads up to 15 kg and C3 for chilled groceries up to 10 kg. Hot and chilled items require separate orders. The Python planner coordinates the selected load class and two neighbouring deliveries. It uses space-time A* to reserve cells and prevent head-on edge swaps. Each grid step covers 3 m in 10 simulated seconds. Robots can wait for later collections.

The [shared controller](src/parcelworks/parcelworks/live.py) groups the order by counter. It connects the market approach to a one-way indoor aisle or routes the supermarket robot via Block 67. Each stop takes four grid steps (40 simulated seconds). The planner reserves the expanded paths again, including time at the counters, and delays departures that would conflict. The [3D loading arm](docs/collection.js) follows route progress, so pausing freezes the transfer and the same cargo stays aboard between stops.

The browser searches the walkway graph at checkout. [Browser dispatch](docs/dispatch.mjs) uses the same priorities and tie breaks as Python. CI compares all 54 combinations of robot, block, time and closure. The browser runs a [compiled copy](docs/controller/live.js) of the Python controller locally. GitHub Pages has no ROS process or external sensor feed. Both views share a simulation clock and one crowd. Only the 3D view needs WebGL 2 and [Three.js r178](docs/vendor/THREE-LICENSE.txt).

### How robots steer around pedestrians

The [controller](src/parcelworks/parcelworks/live.py) receives current positions, velocities, speed limits and pavement bounds for [40 walkers](src/parcelworks/parcelworks/pedestrians.py). The additional people inside the hall are decorative and stay off the robot paths. Each pavement walker can pause or turn back on their path. The simulator draws these decisions **after** the robot chooses its move. A seed lets you reproduce an encounter without revealing future events to the controller.

Eight times per grid step, each moving robot evaluates short steering curves from its current position. It uses velocity to rank passing options and checks the space a pedestrian could reach even if they reverse. On wide sections the robot can move 0.95 or 1.4 m to the side, revise that offset and merge back. At a narrow crossing it yields. Robots behind it respect the original reservation order. The ETA includes new delays and the receipt measures actual distance since pickup.

The simulation models a minimum centre separation of 1.38 m from pedestrians and 1.95 m between robots. Tests check relative motion between observations, map boundaries and successful delivery. The model assumes known walking lanes, limited speed and ideal positioning. It does not control physical robots. Cars and buses use separate carriageways with simulated signals and a short approximate extension at the edge of the map extract.

## Run locally

With Python 3.10+ and Node 22, start in the repository root.

```bash
(cd src/parcelworks && python3 -m unittest discover -s test -v)
python3 tools/render.py --check
node --test ci/motion.test.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [the local app](http://127.0.0.1:8080/). Serve the files over HTTP so ES modules load. After changing planner data or the HTML template, run `python3 tools/render.py` and commit the generated files. The estate artwork is generated from the committed geographic extract.

After editing `live.py`, rebuild the browser module in a Python 3.12 virtual environment. CI checks that the generated files are current and compares 640 controller updates between Python and JavaScript.

```bash
python -m pip install Transcrypt==3.9.4
python tools/compile_live.py
python tools/compile_live.py --check
```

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
ros2 param set /parcelworks seed 77
ros2 param set /parcelworks meet_minutes 15
ros2 service call /parcelworks/close_walkway std_srvs/srv/SetBool "{data: true}"
ros2 topic echo /parcelworks/robots --once
ros2 topic echo /parcelworks/pedestrians --once
ros2 param set /parcelworks pedestrians false
ros2 param set /parcelworks pedestrians true
ros2 service call /parcelworks/reset std_srvs/srv/Trigger "{}"
```

Set `seed` to zero (the default) for a new crowd on reset, or use a positive integer to reproduce a run. The node logs the chosen seed. The accelerated simulation updates every 30 ms.

### Follow a grocery pickup in RViz

```bash
ros2 param set /parcelworks service C3
ros2 param set /parcelworks items rice,eggs,milk
ros2 param set /parcelworks fairprice true
```

With `fairprice` false the robot visits the market stalls. With it enabled the same items lead to three stops inside Block 71. The market crossing challenge only applies to market pickups. Set `items` to `auto` for the default order for each service. The [product groups](src/parcelworks/parcelworks/live.py) use comma-separated IDs. In ROS you choose the robot with `service`. The browser assigns it from the basket. RViz shows the route and loading stops. Use the web app to see the arm and parcels.

### Trigger a crossing during motion

The simulation runs faster than wall time. Use the following pair of commands together in a second terminal with the workspace sourced. The reset opens a fresh approach window. The crossing call itself keeps the fleet moving. Set `data` to `true` to enter from the robot’s left or `false` to enter from its right.

```bash
ros2 service call /parcelworks/reset std_srvs/srv/Trigger "{}" && \
  ros2 service call /parcelworks/add_crossing std_srvs/srv/SetBool "{data: true}"
```

With pedestrians enabled, a successful request queues a 41st shopper who enters `/parcelworks/pedestrians` on the market approach. Late and duplicate requests leave the plan unchanged. For a longer window, use `ros2 param set /parcelworks meet_minutes 15` before running the pair.

In RViz, use the `map` frame. Subscribe to `/parcelworks/map` (OccupancyGrid) and `/parcelworks/path/{A1,B2,C3}` (Path) with transient local durability. Each path begins at the current pose and covers at most eight poses, updated as the robot moves. The PoseArray at `/parcelworks/robots` lists A1, B2 and C3 in order. Add `/parcelworks/pedestrians` as another PoseArray. Toggle `pedestrians` to compare the same delivery with and without a crowd. Each change restarts the scenario.

GitHub Actions builds the installed package, checks for stale generated files and runs [a second ROS process](ci/smoke.py) against a fresh default launch to test a mid-trip crossing, duplicate requests, the crowd toggle, synchronized poses, routes, closure, rescheduling, reset, loading stops in both buildings and parameter rejection. Reproduce this last check with `python3 ci/smoke.py` before changing any parameters.
