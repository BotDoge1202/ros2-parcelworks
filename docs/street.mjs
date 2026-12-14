// All motion uses the same fractional replay tick. +z is down Geylang Bahru.
import {world} from './motion.mjs?v=4';
const mod=(x,n)=>((x%n)+n)%n;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>x*x*(3-2*x);

// Authored walks through the market, between the canopies and around the shops.
// The fifth field is when a walker reaches the midpoint on the first pass.
// Crossings fall halfway between adjacent robot stopping points (3 m pitch).
const walks=[
  [-49.5,-61,-49.5,-45,8.5,1.06],
  [-34.5,-46,-34.5,-60,14,1.13],
  [-31.1,-34.5,-23.3,-34.5,24,1.05],
  [-23.5,-19.5,-30.5,-19.5,29,.87],
  [-34.5,-16,-34.5,-8,34,1.01],
  [-13.5,-53.1,-13.5,-48.9,23,.91],
  [-30.1,4.5,-23.5,4.5,38,1.13],
  [-23.4,25.5,-30.1,25.5,47,.97],
  [-19.5,41.4,-19.5,37.7,53,.98],
  // Parallel shoppers, out of the running lane.
  [-59.2,-37.5,-59.2,-34.5,5,.91],
  [-54.7,-21,-54.7,-46,8,.99],
  [-59.15,-24,-59.15,-14,3,1.16],
  [-29.25,-45,-29.25,-39,1,1.1],
  [-24.55,-44,-24.55,-14,4,1.02],
  [-29.5,-17,-29.5,-27,5,1.26],
  [-45,-9.5,-33,-9.5,9,.83],
  [-54,-9.2,-47,-9.2,1,1.16],
  [-18,-48.98,16,-48.98,9,1.22],
  [19,-53,-16,-53,2,1.07],
  [-29.4,-3,-29.4,22,3,1.12],
  [-24.6,2,-24.6,31,14,.91],
  [-29.7,35,-29.7,24,4,1.25],
  [-6,40.95,29,40.95,6,.99],
  [31,38.4,5,38.4,1,1.09],
  [-52.2,-73,-52.2,-58,5,.92],
  [-47,-60,-33,-60,1,.89],
  [-78,-84,-78,-33,21,1.12],
  [-80,-35,-80,-78,7,1.05],
  [81,-49,81,10,30,1.16],[82,88,82,22,14,1.05],
  [81,13,81,89,13,.92],[82,19,82,-51,4,.98],
  [34,96,-75,96,45,1.15],[-58,97,36,97,12,1.22],
  [37,96,67,96,4,1.01],[76,97,40,97,12,1.09],
  [41,45,41,74,3,1.03],[43,72,43,42,19,.82],
  [-43,-8.15,-59,-8.15,7,1.13],[24,-51,47,-51,9,.89]
];
export const people=walks.map(([x,z,u,v,mid,speed],id)=>{
  const length=Math.hypot(u-x,v-z);
  return {x,z,u,v,id,mid,speed,length,span:length/speed,yaw:Math.atan2(u-x,v-z)};
});

export function pedestrian(w,t){
  const pass=w.span+2.4;
  const phase=mod(t-w.mid+w.span/2,pass*2);
  const back=phase>=pass;
  const time=back?phase-pass:phase;
  const f=Math.min(time/w.span,1);
  const amount=back?1-f:f;
  const turn=smooth(clamp((time-w.span-.6)/1.2,0,1));
  return {x:w.x+(w.u-w.x)*amount,z:w.z+(w.v-w.z)*amount,
    angle:w.yaw+Math.PI*(Number(back)+turn),
    stride:Math.min(time,w.span)*w.speed,
    walking:clamp(Math.min(time,w.span-time)*4,0,1)};
}

// Test the whole next edge against each person's swept segment for this tick.
// Walks and edges are axis-aligned. Turn pauses exceed one tick, so endpoints
// bound the swept interval, even when someone reaches a shop and stops there.
function conflicts(a,b,human,next){
  const dx=Math.max(0,Math.min(a[0],b[0])-Math.max(human.x,next.x),
    Math.min(human.x,next.x)-Math.max(a[0],b[0]));
  const dz=Math.max(0,Math.min(a[1],b[1])-Math.max(human.z,next.z),
    Math.min(human.z,next.z)-Math.max(a[1],b[1]));
  return dx*dx+dz*dz<1.38**2;
}

const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export function withFootTraffic(run,crowd=people){
  const fleet=run.trips.map(trip=>({trip,index:0,path:[trip.path[0]],waits:[]}));
  let walkers=crowd.map(w=>pedestrian(w,0));
  for(let tick=0;fleet.some(r=>r.index<r.trip.path.length-1);tick++){
    if(tick>run.end+300)throw Error('No clear passage through the market');
    const future=crowd.map(w=>pedestrian(w,tick+1));
    for(const r of fleet){
      const i=r.index,p=r.trip.path;
      r.next=p[i+1];r.reason=null;
      if(!r.next||same(p[i],r.next))continue;
      const a=world(p[i]),b=world(r.next);
      if(walkers.some((h,j)=>conflicts(a,b,h,future[j])))r.reason='pedestrian';
    }
    // Preserve the original reservation order. A delayed leader may still
    // need a cell before the next robot, even if it has not reached it yet.
    let changed;
    do{
      changed=false;
      for(const r of fleet){
        if(!r.next||r.reason||same(r.trip.path[r.index],r.next))continue;
        for(const other of fleet){
          if(other===r)continue;
          const path=other.trip.path;
          for(let k=other.index;k<=r.index && k<path.length;k++){
            if(!same(path[k],r.next))continue;
            const vacating=k===other.index&&other.next&&!other.reason&&!same(path[k],other.next);
            if(!vacating){r.reason='queue';changed=true;break}
          }
        }
      }
    }while(changed);
    for(const r of fleet){
      if(!r.next)continue;
      if(r.reason)r.waits.push([tick,r.reason]);
      else r.index++;
      if(r.index===r.trip.pickup&&r.pickup===undefined)r.pickup=tick+1;
      r.path.push(r.trip.path[r.index]);
    }
    walkers=future;
  }
  const trips=fleet.map(({trip,path,pickup,waits})=>({...trip,path,pickup,
    waits:Object.fromEntries(waits),delay:waits.length}));
  return {...run,trips,end:Math.max(...trips.map(r=>r.path.length-1))};
}

// Left-hand traffic. Join the two carriageways of each mapped road by
// longitudinal coordinate, including short segments inside the intersection.
export function lanesFor(geo){
  return [0,1,2,3].map(i=>{
    const axis=i<2?0:1, dir=i%2?-1:1;
    const name=axis?'Geylang Bahru':'Kallang Bahru';
    const target=[105,118,102,88][i];
    const data=new Map();
    for(const f of geo.features){
      if(f.kind!=='road'||f.name!==name)continue;
      for(const p of f.p)if(Math.abs(p[1-axis]-target)<4)
        data.set(p[axis],p[1-axis]);
    }
    const nodes=[...data].sort((a,b)=>a[0]-b[0]);
    return {axis,dir,nodes,centre:axis?111:95,offset:axis?16:0};
  });
}
export const trafficLight=(lane,t)=>{
  const phase=mod(t-lane.offset,32);
  return phase<11?'green':phase<14?'amber':'red';
};

// Each platoon eases into its queue, waits through red, then accelerates
// together. Integrating the speed ramp keeps vehicles continuous at the stop.
const ramp=t=>t<=0?0:t<2?t*t/4:t-1;
export function traffic(lanes,t){
  const cars=[];
  for(const [index,lane] of lanes.entries()){
    const {axis,dir,nodes,centre,offset}=lane;
    const cycle=Math.floor((t-offset)/32);
    for(let wave=cycle-2;wave<=cycle+2;wave++){
      for(let j=0;j<5;j++){
        const bus=j===1;
        const time=t-offset-32*wave;
        const travelled=-25-j*15+9*(ramp(time)-ramp(-time-9+j*1.4));
        const u=centre+dir*travelled;
        if(u<nodes[0][0]||u>nodes.at(-1)[0])continue;
        const k=Math.max(1,nodes.findIndex(p=>p[0]>=u));
        const [a,b]=nodes[k-1],[c,d]=nodes[k];
        const slope=(d-b)/(c-a);
        const v=b+slope*(u-a);
        cars.push({x:axis?v:u,z:axis?u:v,
          angle:Math.atan2(dir*(axis?slope:1),dir*(axis?1:slope)),
          bus,color:mod(index*3+wave*5+j,7),index,wave,j,travelled,
          braking:time<0&&time> -11+j*1.4});
      }
    }
  }
  return cars;
}
