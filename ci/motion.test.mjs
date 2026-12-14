import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { basket, planFor, stage, clock, money } from "../docs/orders.mjs";
import { sample, world, project, passing } from "../docs/motion.mjs";
import { people, pedestrian, lanesFor, traffic, trafficLight } from "../docs/street.mjs";

const html = readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");
const geo=JSON.parse(html.match(/<script type="application\/json" id="geometry">(.*)<\/script>/)[1]);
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
        const lateral = passing(trip,t);
        if(lateral){
          const [along,cross]=x===nextX?[p.z-z,p.x-x]:[p.x-x,p.z-z];
          assert.ok(along*(x===nextX?nextZ-z:nextX-x)>=0 && Math.abs(along)<=3);
          assert.ok(cross*lateral>=0 && Math.abs(cross)<=1.401);
          assert.ok(geo.bays.some(([a,b,u,v,sides])=>x>=a && x<=u && z>=b && z<=v &&
            sides.includes(Math.sign(lateral))));
        }else{
          assert.ok((p.x-x)*(p.x-nextX)<=0 && (p.z-z)*(p.z-nextZ)<=0);
          if (Number.isInteger(t)) assert.deepEqual([p.x,p.z], [x,z]);
        }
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

test("Routes remain outside mapped buildings and finish at the selected frontage",()=>{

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
  for(const person of people)for(let i=0;i<=person.length*2;i++){
    const {x,z}=pedestrian(person,person.mid-person.span/2+i/(2*person.speed));
    for(const b of blocks)assert.ok(clearance([x,z],b.p)>.2,'Walker '+person.id+' near '+b.id);
  }
  for(const point of points.values())for(const b of blocks)
    assert.ok(clearance(point,b.p)>.72,'Footprint '+b.id+' at '+point);
});

test("The browser replays ROS substeps with space for walkers and other robots",()=>{
  let passes=0,yields=0,queues=0;
  for(const run of runs){
    for(const trip of run.trips){
      const last=trip.path.length-1;
      assert.equal(trip.frames.length,last*trip.steps+1);
      assert.deepEqual(trip.frames[trip.pickup*trip.steps],[-27,-51]);
      const length=sample(trip,last).distance-sample(trip,trip.pickup).distance;
      assert.ok(Math.abs(length-trip.metres)<=.051);
      for(const [tick,reason] of Object.entries(trip.waits)){
        assert.deepEqual(trip.path[tick],trip.path[+tick+1]);
        if(reason==="pedestrian")yields++;
        else if(reason==="queue")queues++;
      }
      for(const key of Object.keys(trip.passes)){
        const t=Number(key);
        const start=sample(trip,t),end=sample(trip,t+3);
        assert.deepEqual([start.x,start.z],world(trip.path[t]));
        assert.deepEqual([end.x,end.z],world(trip.path[t+3]));
        assert.ok(end.distance-start.distance>9);
        passes++;
      }
    }
    for(let step=0;step<=run.end*16;step++){
      const t=step/16, walkers=people.map(w=>pedestrian(w,t));
      const fleet=run.trips.map(trip=>sample(trip,t));
      for(const bot of fleet){
        for(const person of walkers)assert.ok(Math.hypot(bot.x-person.x,bot.z-person.z)>=1.38);
        for(const other of fleet)if(bot!==other)
          assert.ok(Math.hypot(bot.x-other.x,bot.z-other.z)>1.95);
      }
    }
  }
  assert.ok(passes>0 && yields>0 && queues>0);
});

test("B2 executes a pass on the way to the market and another while loaded",()=>{
  const order={cart:{rice:2},lobby:'66',slot:0,closed:false};
  const {end,trip}=planFor(runs,order);
  assert.equal(clock(end),'6:36:20 pm');
  assert.equal(clock(planFor(runs,{...order,closed:true}).end),'6:38:10 pm');
  assert.equal(sample(trip,9.5).z,-49.6);
  assert.equal(sample(trip,22.5).x,-25.6);
  assert.ok(sample(trip,22.5).loaded);
  assert.equal(sample(trip,27.5).x,-28.4);
  assert.equal(trip.waits[32],'pedestrian');
  assert.equal(sample(trip,32).distance,sample(trip,36).distance);
  assert.ok(sample(trip,37).distance>sample(trip,36).distance);
  assert.equal(stage(trip,end),4);
});

test("Cars and buses clear the junction on separate phases with room to queue",()=>{
  const lanes=lanesFor(geo);
  for(const lane of lanes){
    assert.ok(lane.nodes[0][0]<lane.centre-100 && lane.nodes.at(-1)[0]>lane.centre+100);
  }
  const crossings=new Set();
  for(let t=0;t<64;t+=.125){
    const cars=traffic(lanes,t);
    assert.ok(cars.length<=64);
    const axes=new Set();
    for(const car of cars){
      const lane=lanes[car.index];
      if(Math.abs(car.travelled)<15)axes.add(lane.axis);
      if(Math.abs(car.travelled)<1){
        crossings.add(car.index+'-'+car.bus);
        assert.notEqual(trafficLight(lane,t),'red');
      }
      for(const other of cars)if(other!==car && car.index===other.index)
        assert.ok(Math.abs(car.travelled-other.travelled)>14.9);
    }
    assert.ok(axes.size<=1);
  }
  assert.equal(crossings.size,8);
});
