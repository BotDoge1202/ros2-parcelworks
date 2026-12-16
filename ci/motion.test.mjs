import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { basket, planFor, stage, money } from "../docs/orders.mjs";
import { execFileSync } from "node:child_process";
import { scenarioFor, step, advance, world, project, sample } from "../docs/motion.mjs";
import { lanesFor, traffic, trafficLight } from "../docs/street.mjs";
import { walks } from "../docs/walks.mjs";

const html = readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");
const geo=JSON.parse(html.match(/<script type="application\/json" id="geometry">(.*)<\/script>/)[1]);

test("Two bags use one B2 and the other deliveries serve different blocks",()=>{
  for(const lobby of ["66","68","71"]){
    const {trip,run,bag}=scenarioFor({cart:{rice:2},closed:false,slot:0,lobby,seed:111});
    assert.equal(bag.grams,10000);
    assert.equal(trip.name,"B2");
    assert.equal(run.rice,2);
    assert.equal(run.service,trip.name);
    assert.deepEqual(run.trips.filter(r=>r.lobby===lobby),[trip]);
    assert.equal(new Set(run.trips.map(r=>r.lobby)).size,3);
  }
});

test("The market fits the mapped corners and the parking bays clear the entrance",()=>{
  const {centre:[x,z],bearing,width,length,front,parking}=geo.market;
  const footprint=geo.features.find(f=>f.number==="69").p;
  for(const [u,v] of footprint){
    const a=(u-x)*Math.cos(bearing)+(v-z)*Math.sin(bearing);
    const b=(v-z)*Math.cos(bearing)-(u-x)*Math.sin(bearing);
    assert.ok(Math.abs(Math.abs(a)-width/2)<.3);
    assert.ok(Math.abs(Math.abs(b)-length/2)<.3);
  }
  for(const bay of parking)assert.ok(Math.abs(bay-z-front)>2.8);
});

const orders=[];
for(const closed of [false,true])for(const lobby of ["66","68","71"])
  for(const slot of [0,10,15])for(const cart of [{rice:1},{rice:2},{milk:1}])
    orders.push({closed,lobby,slot,cart});

test("On-demand dispatch matches Python across all 54 orders and steering agrees frame by frame",()=>{
  assert.ok(!html.includes('id="plans"'));
  const expected=JSON.parse(execFileSync(process.platform==="win32"?"python":"python3",["-B","-c",`
import json
from itertools import product
from parcelworks.demo import scenario
from parcelworks.avoidance import world
from parcelworks.live import Controller, Crowd
from parcelworks.pedestrians import PEOPLE
orders = product((False,True), ("66","68","71"), (0,10,15), ("A1","B2","C3"))
plans = [[t.path for t in scenario(c,s,l,r)[1]] for c,l,s,r in orders]
crowd = Crowd(PEOPLE, 77)
control = Controller([[world(p) for p in path] for path in plans[1]])
frames = []
for _ in range(400):
    control.step(crowd.observations())
    crowd.step()
    frames.append([sum(w.turns for w in crowd.walkers), [[*b.pos, b.state] for b in control.bots]])
print(json.dumps([plans,frames]))
`],{cwd:new URL("../src/parcelworks/",import.meta.url),encoding:"utf8"}));
  assert.deepEqual(orders.map(o=>planFor(o).run.trips.map(t=>t.path)),expected[0]);
  const v=scenarioFor({...orders[1],seed:77});
  for(const [turns,bots] of expected[1]){
    step(v);
    assert.equal(v.run.turns,turns);
    for(const [i,[x,z,state]] of bots.entries()){
      const b=v.run.control.bots[i];
      assert.ok(Math.hypot(x-b.pos[0],z-b.pos[1])<1e-8);
      assert.equal(b.state,state);
    }
  }
});

test("Checkout validates contents and charges delivery once", () => {
  assert.equal(basket({}).total, 0);
  assert.equal(money(basket({rice:2}).total), "S$27.09");
  assert.equal(basket({rice:1, eggs:1}).service, "A1");
  assert.equal(basket({rice:3}).service, "B2");
  assert.equal(basket({milk:1}).service, "C3");
  assert.throws(()=>basket({milk:-1}));
  for (const cart of [{}, {milk:1,kopi:1}, {rice:2,milk:1}, {rice:4}])
    assert.throws(()=>planFor({cart}), /Invalid basket/);
});

test("Movement history grows on demand and reload restores the same encounter",()=>{
  const order={...orders[1],seed:1};
  const view=scenarioFor(order,"left");
  assert.equal(view.trip.frames.length,1);
  advance(view,10);
  const history=view.trip.frames.slice();
  advance(view,14);
  assert.deepEqual(view.trip.frames.slice(0,history.length),history);
  const restored=scenarioFor(order,"left");
  advance(restored,14);
  assert.deepEqual(view.trip.frames,restored.trip.frames);
  assert.equal(view.run.walkers.length,41);
  assert.ok(view.end>planFor(order).end);
  assert.equal(sample(view.trip,12).z,-52.4);
  const other=scenarioFor({...order,seed:2},"left");
  advance(other,14);
  assert.notDeepEqual(other.run.walkers,view.run.walkers);
});

test("Live navigation clears mapped buildings, walkers and robots for 162 deliveries",()=>{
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
  const points=new Map(), states=new Set();
  let seed=1090;
  for(const order of orders)for(const side of ["left","right",null]){
    const v=scenarioFor({...order,seed:seed++},side);
    const {trip,run}=v;
    assert.equal(trip.lobby,order.lobby);
    assert.deepEqual(trip.path[trip.pickup],[11,31]);
    const bots=run.control.bots;
    for(let frame=0;frame<1600;frame++){
      step(v);
      for(const b of bots){
        const [x,z]=b.pos;
        points.set(x+","+z,b.pos);
        states.add(b.state);
        for(const h of run.walkers)assert.ok(Math.hypot(x-h.now.x,z-h.now.z)>=1.38);
        for(const o of bots)if(o!==b)assert.ok(Math.hypot(x-o.pos[0],z-o.pos[1])>=1.95);
      }
      if(bots.every(b=>b.done()))break;
    }
    assert.ok(run.turns>0);
    assert.equal(run.walkers.length,side?41:40);
    assert.ok(v.finished && v.end>=order.slot*6);
    assert.equal(stage(trip,v.end),4);
    for(const r of run.trips){
      assert.ok(r.bot.done());
      assert.deepEqual(r.bot.pos,world(r.path.at(-1)));
      const block=blocks.find(b=>b.number===r.lobby);
      assert.ok(clearance(r.bot.pos,block.p)<6);
      const pickup=r.frames.find(f=>f.loaded);
      assert.deepEqual([pickup.x,pickup.z],[-27,-51]);
      assert.ok(Math.abs(r.bot.distance-pickup.distance-r.metres)<.051);
      assert.ok(r.frames.every(p=>Number.isFinite(p.angle) && Math.abs(p.lateral)<=1.401));
    }
  }
  for(const label of ["pass","pedestrian","queue"])assert.ok(states.has(label));
  for(const [x,z,a,b] of [...walks,[-40.5,-54.375,-40.5,-47.625]]){
    const n=Math.ceil(Math.hypot(a-x,b-z)*2);
    for(let i=0;i<=n;i++)for(const block of blocks)
      assert.ok(clearance([x+(a-x)*i/n,z+(b-z)*i/n],block.p)>.2);
  }
  for(const point of points.values()){
    const [east,south]=project(...point);
    assert.ok(east>0 && east<768 && south>0 && south<528);
    for(const b of blocks)assert.ok(clearance(point,b.p)>.72,'Footprint '+b.id+' at '+point);
  }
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
