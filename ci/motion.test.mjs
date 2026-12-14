import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { basket, planFor, stage, clock, money } from "../docs/orders.mjs";
import { sample, world, project } from "../docs/motion.mjs";

const html = readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");
const runs = JSON.parse(html.match(/<script id="plans" type="application\/json">(.*)<\/script>/)[1]);
assert.equal(runs.length, 54);

for (const run of runs) {
  test("3D follows planner, walkway closed=" + run.closed + " slot=" + run.slot + " Blk " + run.lobby + " " + run.service, () => {
    const lobby = { "66": [-39,-12], "68": [12,-51], "71": [-9,39] };
    const selected = run.trips.find(t=>t.name===run.service);
    assert.equal(selected.lobby,run.lobby);
    assert.deepEqual(selected.path[selected.pickup],[11,31]);
    assert.ok(selected.path.length-1 >= run.slot*6);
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
        if (run.closed) assert.ok(p.x!==-27 || Math.abs(p.z+27)>=3);
        const [east,south]=project(p.x,p.z);
        assert.ok(east>0 && east<768 && south>0 && south<528);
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

test("Walkway works delay an immediate heavy order at Block 66", () => {
  const eta=closed=>clock(planFor(runs,{cart:{rice:2},lobby:"66",slot:0,closed}).end);
  assert.equal(eta(false),"6:35:40 pm");
  assert.equal(eta(true),"6:38:10 pm");
});

test("Routes remain outside mapped buildings and finish at the selected frontage",()=>{
  const geo=JSON.parse(html.match(/<script type="application\/json" id="geometry">(.*)<\/script>/)[1]);
  const blocks=geo.features.filter(f=>f.kind==='block' && !f.shelter);
  const clearance=([x,z],poly)=>{
    let inside=false, nearest=Infinity;
    for(let i=1;i<poly.length;i++){
      const [u,v]=poly[i-1],[a,b]=poly[i],dx=a-u,dz=b-v;
      if((v>z)!==(b>z) && x<u+dx*(z-v)/dz)inside=!inside;
      const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)));
      nearest=Math.min(nearest,Math.hypot(x-u-dx*t,z-v-dz*t));
    }
    return inside ? -nearest : nearest;
  };
  const points=new Map();
  for(const run of runs)for(const t of run.trips){
    const block=blocks.find(b=>b.number===t.lobby);
    assert.ok(clearance(world(t.path.at(-1)),block.p)<6);
    for(let i=0;i<t.path.length-1;i++)for(let j=0;j<6;j++){
      const {x,z}=sample(t,i+j/6);
      points.set(x+','+z,[x,z]);
    }
  }
  for(const point of points.values())for(const b of blocks)
    assert.ok(clearance(point,b.p)>.72,'Footprint '+b.id+' at '+point);
});
