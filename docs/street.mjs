// All motion uses the same fractional replay tick. +z is down Geylang Bahru.
import {walks} from './walks.mjs?v=7';
const mod=(x,n)=>((x%n)+n)%n;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>x*x*(3-2*x);

// The ROS 2 package supplies the tracks and first midpoint times.
export const people=walks.map(([x,z,u,v,mid,speed],id)=>{
  const length=Math.hypot(u-x,v-z);
  return {x,z,u,v,id,mid,speed,length,span:length/speed,yaw:Math.atan2(u-x,v-z)};
});

// The extra shopper makes one crossing and stops at the far kerb.
export function extraShopper(crossing){
  const {x,mid,direction,speed,half_time}=crossing.walker;
  const distance=half_time*speed*direction;
  return {x,u:x,z:-51-distance,v:-51+distance,mid,speed,id:people.length,
    span:2*half_time,yaw:direction>0?0:Math.PI,once:true};
}

export function pedestrian(w,t){
  if(w.once)t=clamp(t,w.mid-w.span/2,w.mid+w.span/2);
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
