import {Controller,Crowd,STEPS,approach} from './controller/live.js?v=10';
import {walks} from './walks.mjs?v=10';
import {planFor} from './orders.mjs?v=10';

// Local metres along the two main streets. The tracking map rotates to true north.
export const world = ([x,y]) => [3*x-60,42-3*y];
const c=Math.cos(31.8*Math.PI/180),s=Math.sin(31.8*Math.PI/180);
export const project=(x,z)=>[374+2.22*(x*c+z*s),261+2.22*(z*c-x*s)];

const blend=(a,b,f)=>a+(b-a)*f;
const turn=(a,b,f)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*f;
const heading=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1]);

export function scenarioFor(order,side){
  const result=planFor(order);
  const {run,trip}=result;
  const paths=run.trips.map(r=>r.path.map(world));
  run.control=Controller(paths);
  run.crowd=Crowd(walks,order.seed);
  run.rice=order.cart.rice??0;
  run.side=side;
  run.turns=0;
  run.approach=null;
  run.trips.forEach((r,i)=>{
    r.bot=run.control.bots[i];
    r.progress=0;
    r.steps=STEPS;
    r.frames=[{x:paths[i][0][0],z:paths[i][0][1],distance:0,state:'',loaded:false,
      angle:heading(paths[i][0],paths[i][r.hold+1]),index:0,lateral:0,progress:0}];
  });
  run.walkers=[];
  observe(run);
  return result;
}

function observe(run){
  let count=0;
  for(const [id,w] of run.crowd.walkers.entries()){
    const prev=run.walkers[id]?.now;
    const yaw=Math.atan2(w.ax*w.sign,w.az*w.sign);
    const now={x:w.x,z:w.z,angle:!w.sign?prev.angle:prev?turn(prev.angle,yaw,.55):yaw,
      stride:w.stride,walking:w.pause||!w.sign?0:1};
    run.walkers[id]={id,once:w.once,prev:prev??now,now};
    count+=w.turns;
  }
  run.turns=count;
}

export function walkerPose(w,f){
  const a=w.prev,b=w.now;
  return {x:blend(a.x,b.x,f),z:blend(a.z,b.z,f),angle:turn(a.angle,b.angle,f),
    walking:blend(a.walking,b.walking,f),stride:blend(a.stride,b.stride,f)};
}

export function step(view){
  const {run,trip}=view;
  const {control,crowd}=run;
  if(run.approach===null && approach(trip.bot)){
    run.approach=control.frame/STEPS;
    if(run.side)crowd.cross(-40.5,run.side==='left'?1:-1);
  }
  control.step(crowd.observations());
  crowd.step();
  observe(run);
  for(const r of run.trips){
    const b=r.bot,prev=r.frames.at(-1);
    const [x,z]=b.pos;
    const angle=(prev.x===x&&prev.z===z)?prev.angle:heading([prev.x,prev.z],b.pos);
    const loaded=b.index>=r.pickup&&!b.done();
    if(loaded && !prev.loaded)r.atMarket=b.distance;
    if(b.done())r.metres=Math.round((b.distance-r.atMarket)*10)/10;
    r.progress=b.index+((b.moving||(!b.wait&&b.index>=r.hold&&!b.done()))?control.frame%STEPS/STEPS:0);
    const forward=Math.abs(x-prev.x)>Math.abs(z-prev.z)?x-prev.x:prev.z-z;
    r.frames.push({x,z,distance:b.distance,angle,state:b.state,loaded,
      index:b.index,progress:r.progress,lateral:b.lateral,dir:(b.target||b.lateral)*Math.sign(forward)});
  }
  view.end=trip.path.length-1+trip.bot.extra;
  view.finished=trip.bot.done();
}

export function advance(view,time){
  const {run}=view;
  while(!view.finished && run.control.frame<time*STEPS)step(view);
  const t=view.finished?run.control.frame/STEPS:Math.min(time,run.control.frame/STEPS);
  run.fraction=Math.max(0,Math.min(1,t*STEPS-run.control.frame+1));
  return t;
}

export function sample(trip,time){
  const last=trip.frames.length-1,t=Math.min(last,Math.max(0,time*STEPS));
  const i=Math.floor(t), f=t-i;
  const a=trip.frames[i],b=trip.frames[Math.min(i+1,last)];
  return {...a,progress:blend(a.progress,b.progress,f),x:blend(a.x,b.x,f),z:blend(a.z,b.z,f),
    angle:turn(a.angle,b.angle,f),distance:blend(a.distance,b.distance,f)};
}

export function passing(trip,t){
  const p=sample(trip,t);
  return p.state==='pass'?p.dir:0;
}
