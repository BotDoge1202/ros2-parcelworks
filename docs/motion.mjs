// Local metres along the two main streets. The tracking map rotates to true north.
export const world = ([x,y]) => [3*x-60,42-3*y];
const c=Math.cos(31.8*Math.PI/180),s=Math.sin(31.8*Math.PI/180);
export const project=(x,z)=>[374+2.22*(x*c+z*s),261+2.22*(z*c-x*s)];

// The ROS 2 planner exports the same sub-tick positions published to RViz.
// Interpolate on the segment so neither view cuts corners through a shopper.
const cache=new WeakMap();
function prepare(trip){
  const {frames}=trip, distances=[0], headings=[];
  let lastAngle;
  for(let i=0;i<frames.length;i++){
    const [x,z]=frames[i], [a,b]=frames[Math.max(0,i-1)];
    if(i)distances.push(distances[i-1]+Math.hypot(x-a,z-b));
    const [u,v]=frames[Math.min(frames.length-1,i+1)];
    if(u!==a || v!==b)lastAngle=Math.atan2(u-a,v-b);
    headings.push(lastAngle);
  }
  const first=headings.find(h=>h!==undefined)??0;
  const result={distances,headings:headings.map(h=>h??first)};
  cache.set(trip,result);
  return result;
}

export function passing(trip,t){
  const i=Math.floor(t);
  return trip.passes[i]||trip.passes[i-1]||trip.passes[i-2]||0;
}

export function sample(trip,time){
  const {frames,steps,pickup}=trip;
  const {headings,distances}=cache.get(trip)??prepare(trip);
  const last=frames.length-1, t=Math.max(0,Math.min(time*steps,last));
  const i=Math.min(Math.floor(t),last-1), f=t-i;
  const [x,z]=frames[i],[u,v]=frames[i+1];
  const delta=headings[i+1]-headings[i];
  return {x:x+(u-x)*f,z:z+(v-z)*f,
    angle:headings[i]+Math.atan2(Math.sin(delta),Math.cos(delta))*f,
    distance:distances[i]+(distances[i+1]-distances[i])*f,
    loaded:t>=pickup*steps && t<last};
}

export function withCrossing(delivery,side){
  if(side!=='left' && side!=='right')return delivery;
  const {run,trip}=delivery, crossing=run.crossings[side];
  const {start,frames,offset}=crossing;
  const path=trip.frames.slice();
  path.splice(start*trip.steps,frames.length,...frames);
  const changed={...trip,frames:path,passes:{...trip.passes,[start]:offset}};
  return {...delivery,trip:changed,run:{...run,trips:run.trips.map(r=>r===trip?changed:r),
    crossing}};
}
