# Parcelworks · Meet me at the void deck

[![ROS 2 Jazzy](https://github.com/BotDoge1202/ros2-parcelworks/actions/workflows/ros.yml/badge.svg)](https://github.com/BotDoge1202/ros2-parcelworks/actions/workflows/ros.yml)

**[Follow the robots in 3D](https://botdoge1202.github.io/ros2-parcelworks/)** · No installation needed.

It's 6:30 pm. You've just bought 12 kg of rice and household staples, and you're pushing a pram. You could leave the bags at the supermarket and walk home hands-free. But when should you head downstairs, and what if the footbridge is closed?

Parcelworks explores that question in a fictional Singapore estate. Choose the earliest time you can collect at Block 218A. A ROS 2 dispatcher coordinates three robots, and the browser replays the route, shows the handover time and cues you two minutes before arrival.

![B2 crossing the waterway with groceries as C3 gives way on a path near Block 218A](docs/preview.svg)

## Ride along

Press **Play** to follow B2 from the market to Block 218A. Switch to **C3** for the refrigerated delivery or **A1** for the parcel. Drag across the street view to orbit. Select **Overhead** to track a robot from above or **2D map** to see the whole route. All cameras, the timeline and playback speeds share one simulation clock. **Expand** fills the browser window and Escape restores the layout.

The Three.js scene includes open void decks, lift lobbies, covered linkways, a neighbourhood market, a playground and a waterway with three bridges. The robot positions interpolate along planner edges. A parcel appears on pick-up and disappears at the destination. The camera and scenery are illustrative. They do not change the route calculation.

## Why Punggol?

Singapore has tried robot deliveries from Oasis Terraces to neighbouring HDB blocks. [URA describes the trial](https://www.ura.gov.sg/land-planning/long-term-plan/space-for-our-dreams-exhibition/move/better-efficient-delivery/), and [CNA reports on the void deck collection experience](https://www.channelnewsasia.com/singapore/coming-selected-punggol-residents-robot-delivery-groceries-parcels-5651161). This is an independent simulation. The map, block numbers, shopping orders, footbridge works and timings are invented. No real orders, personal details or telemetry are involved.

## Try a decision

1. Select **ASAP**. Close the central footbridge. B2's trip with your bags grows from 280 m to 440 m. The lobby reminder shifts from 6:36 to 6:40 pm.
2. Select **6:45 pm**. Toggle the bridge again. B2 can now leave its bay at 6:33 instead of 6:37 and still arrive at 6:45. The detour uses time the robot would otherwise spend waiting.
3. Open **Robot fleet**. Only B2 has room for the 12 kg order. A1 takes a parcel to 220C while C3 carries chilled groceries to 218B. Watch the crossings by dragging the timeline.

| Earliest collection | Open bridge | Closed for works | Change to handover |
| --- | --- | --- | --- |
| ASAP | 6:38 pm | 6:42 pm | +4 min |
| 6:40 pm | 6:40 pm | 6:42 pm | +2 min |
| 6:45 pm | 6:45 pm | 6:45 pm | No change |

These are simulated arrivals for the same order, not estimates for a real neighbourhood. The resident still collects the bags at the ground-floor lift lobby. The two-minute reminder is an on-screen example and assumes the resident is nearby.

## How it works

1. **Dispatch.** Check payload and cooling requirements. Try compatible assignments and priority orders, minimising the last arrival and then the sum of arrival ticks.
2. **Timing.** Estimate an initial hold at the bay using the shortest path without other robots. Cap the hold if another robot needs that bay earlier. Enforce the earliest lobby arrival during the search. A resident's selected time is a lower bound, not a guaranteed appointment.
3. **Routing.** Space-time A* searches position, tick and pickup state. Routes reserve cells over time, forbid head-on swaps and keep final lobbies occupied. Robots can move one cell or wait. Each cell represents 20 m and each step 30 simulated seconds.
4. **Simulation.** The Python planner feeds both a ROS 2 node and six stored browser runs. Each change starts a fresh plan from 6:30 pm. ROS publishes poses at 4 Hz for accelerated playback. The browser replays the stored output offline.

The 17 × 11 grid is a schematic. It excludes people, traffic, building interiors, lift travel, charging, weather and real robot dynamics. The planner considers one path per priority decision and a fixed initial hold. It may miss feasible schedules and cannot guarantee optimality. Factorial search limits batches to four robots with one order each and a default horizon of 64 steps.

## Quick start

With ROS 2 Jazzy, ros-base and colcon installed, run

```bash
git clone https://github.com/BotDoge1202/ros2-parcelworks.git
cd ros2-parcelworks
source /opt/ros/jazzy/setup.bash
colcon build --packages-select parcelworks
source install/setup.bash
ros2 launch parcelworks punggol.launch.py
```

From a second terminal in the same directory, close the bridge, request a 6:45 pm handover and inspect the fleet.

```bash
source /opt/ros/jazzy/setup.bash
source install/setup.bash
ros2 service call /parcelworks/close_bridge std_srvs/srv/SetBool "{data: true}"
ros2 param set /parcelworks meet_minutes 15
ros2 topic echo /parcelworks/robots --once
ros2 service call /parcelworks/reset std_srvs/srv/Trigger "{}"
```

Use `{data: false}` to reopen the bridge. Set `meet_minutes` to 0 (ASAP), 10 or 15. Reset keeps both settings. Version 0.2 replaces the original warehouse launch file and aisle service with the estate launch file and bridge service.

| Interface | Type | Purpose |
| --- | --- | --- |
| `/parcelworks/map` | nav_msgs/OccupancyGrid | 20 m cells, 0 free and 100 blocked |
| `/parcelworks/path/{A1,B2,C3}` | nav_msgs/Path | One path per robot, indexed by tick |
| `/parcelworks/robots` | geometry_msgs/PoseArray | Current cell centres in A1, B2, C3 order |
| `/parcelworks/close_bridge` | std_srvs/SetBool | Recompute for the chosen bridge state |
| `/parcelworks/reset` | std_srvs/Trigger | Restart the current plan |

In RViz, set the fixed frame to `map`. Add Map and Path displays with transient local durability, plus a PoseArray display for the robot positions.

## Run without ROS

Python 3.10+ and the standard library are enough. Start in the repository root.

```bash
cd src/parcelworks
python3 -m parcelworks.demo
python3 -m unittest discover -s test -v
cd ../..
python3 tools/render.py --check
```

For 3D, [use GitHub Pages](https://botdoge1202.github.io/ros2-parcelworks/) or serve the repository locally with `python3 -m http.server 8080 --directory docs --bind 127.0.0.1` and visit http://127.0.0.1:8080/. Opening the HTML as a local file or using a browser without WebGL 2 preserves the 2D map. The viewer bundles Three.js r178 and RoundedBoxGeometry under the [MIT licence](docs/vendor/THREE-LICENSE.txt) with a local module import. Run `python3 tools/render.py` to regenerate the replay. The artwork and controls are specific to the six included scenarios. Changing the layout, slots or robot names also requires updating the viewer.

## Validation

Run `node --test ci/motion.test.mjs` with Node 22 to check the camera data against all six planner outputs. GitHub Actions builds the installed package, runs planner tests and checks the replay for drift. A [separate ROS client](ci/smoke.py) checks the map, routes, poses, bridge closure, reset, final positions, invalid time rejection and a new schedule for a 6:45 pm collection. To reproduce it, start a fresh launch with default settings, source the workspace in another terminal and run `python3 ci/smoke.py`.

This project uses synthetic data and sends no commands to physical robots.
