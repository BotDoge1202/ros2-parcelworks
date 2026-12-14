import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { basket, planFor, stage, clock, money } from "../docs/orders.mjs";
import { sample, world } from "../docs/motion.mjs";

const html = readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");
const runs = JSON.parse(html.match(/<script id="plans" type="application\/json">(.*)<\/script>/)[1]);
assert.equal(runs.length, 54);

for (const run of runs) {
  test("3D follows planner, bridge closed=" + run.closed + " slot=" + run.slot + " Blk " + run.lobby + " " + run.service, () => {
    const lobby = { "66": [-160,0], "68": [-160,-80], "71": [-160,80] };
    const selected = run.trips.find(t=>t.name===run.service);
    assert.equal(selected.lobby,run.lobby);
    assert.deepEqual(selected.path[selected.pickup],[14,5]);
    assert.ok(selected.path.length-1 >= run.slot*2);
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

test("Checkout validates contents and charges delivery once", () => {
  assert.equal(basket({}).total, 0);
  assert.equal(money(basket({rice:2}).total), "S$27.09");
  assert.equal(basket({rice:1, eggs:1}).service, "A1");
  assert.equal(basket({rice:3}).service, "B2");
  assert.equal(basket({milk:1}).service, "C3");
  assert.throws(()=>basket({milk:-1}));
  for (const cart of [{}, {milk:1,kopi:1}, {rice:2,milk:1}, {rice:4}])
    assert.throws(()=>planFor(runs, {cart}), /Invalid basket/);
});

test("Every checkout selects its own route and advances to collection", () => {
  const carts={A1:{toast:1}, B2:{rice:2}, C3:{tofu:1}};
  for (const run of runs) {
    const result=planFor(runs,{...run,cart:carts[run.service]});
    assert.equal(result.run, run);
    assert.equal(stage(result.trip,result.end),4);
    assert.equal(stage(result.trip,result.end-1),3);
    assert.equal(stage(result.trip,result.trip.pickup),2);
  }
});

test("Bridge works delay an immediate heavy order at Block 66", () => {
  const eta=closed=>clock(planFor(runs,{cart:{rice:2},lobby:"66",slot:0,closed}).end);
  assert.equal(eta(false),"6:38 pm");
  assert.equal(eta(true),"6:42 pm");
});
