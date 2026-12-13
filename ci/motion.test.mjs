import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sample, world } from "../docs/motion.mjs";

const html = readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");
const runs = JSON.parse(html.match(/const runs = (.*);/)[1]);
assert.equal(runs.length, 6);

for (const run of runs) {
  test("3D follows planner, bridge closed=" + run.closed + " slot=" + run.slot, () => {
    const lobby = { "218A": [-160,0], "218B": [160,0], "220C": [160,80] };
    for (const trip of run.trips) {
      const last = trip.path.length - 1;
      let distance = 0;
      for (let step = 0; step <= run.end * 8; step++) {
        const t = step / 8, i = Math.min(last, Math.floor(t));
        const [x,z] = world(trip.path[i]);
        const [nextX,nextZ] = world(trip.path[Math.min(last,i+1)]);
        const p = sample(trip,t);
        assert.ok(Number.isFinite(p.angle));
        assert.equal(p.loaded, t>=trip.pickup && t<last);
        assert.ok(p.distance >= distance);
        distance = p.distance;
        assert.ok((p.x-x)*(p.x-nextX)<=0 && (p.z-z)*(p.z-nextZ)<=0);
        if (Number.isInteger(t)) assert.deepEqual([p.x,p.z], [x,z]);
        if (t>=last) assert.deepEqual([p.x,p.z],lobby[trip.lobby]);
        if (t<=trip.hold) assert.equal(distance,0);
        if (run.closed && Math.abs(p.x)<20) assert.equal(Math.abs(p.z),80);
      }
    }
  });
}
