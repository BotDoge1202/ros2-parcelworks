// Local metres along the two main streets. The tracking map rotates to true north.
export const world = ([x,y]) => [3*x-60,42-3*y];
const c=Math.cos(31.8*Math.PI/180),s=Math.sin(31.8*Math.PI/180);
export const project=(x,z)=>[374+2.22*(x*c+z*s),261+2.22*(z*c-x*s)];

export function sample(trip,time) {
  const {path,pickup}=trip;
  const end=path.length-1, t=Math.max(0,Math.min(time,end));
  const i=Math.min(Math.floor(t),end-1), f=t-i;
  const [ax,az]=world(path[i]), [bx,bz]=world(path[i+1]);
  const angle=k=>{
    const [u,v]=path[k], [x,y]=path[k+1];
    return x===u && y===v ? null : Math.atan2(x-u,v-y);
  };
  const heading=k=>{
    for(let j=k;j<end;j++)if(angle(j)!==null)return angle(j);
    for(let j=k-1;j>=0;j--)if(angle(j)!==null)return angle(j);
    return 0;
  };
  // Brake into turns, pickup and arrival. Never round a corner through a blocked cell.
  const yaw=heading(i);
  const brake=k=>k===0||k===pickup||k===end||angle(k)!==angle(k-1);
  const u=f+f*(1-f)*((brake(i+1)?f:0)-(brake(i)?1-f:0));
  const blend=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k*k*(3-2*k);
  let turn=yaw;
  if(f<.2 && i>0)turn=blend(heading(i-1),yaw,.5+f*2.5);
  if(f>.8 && i+1<end)turn=blend(yaw,heading(i+1),(f-.8)*2.5);
  let distance=0;
  for(let j=0;j<i;j++)if(angle(j)!==null)distance+=3;
  return {x:ax+(bx-ax)*u,z:az+(bz-az)*u,angle:turn,
    distance:distance+Math.hypot(bx-ax,bz-az)*u,loaded:t>=pickup && t<end};
}
