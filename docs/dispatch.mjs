// Browser space-time A*. The map, job classes and docks come from demo.py.
// Search only the requested job at checkout. No paths are shipped with the page.
import {layout} from './layout.mjs?v=8';

const id=([x,y])=>x*100+y;
const cell=p=>[Math.floor(p/100),p%100];
const at=(route,t)=>route[Math.min(t,route.length-1)];
const distance=(a,b)=>Math.abs(Math.floor(a/100)-Math.floor(b/100))+Math.abs(a%100-b%100);
const market=id(layout.market);

function plan(floor,start,drop,earliest,reserved){
  const direct=earliest?plan(floor,start,drop,0,[]):null;
  const hold=earliest?Math.max(0,earliest-direct.length+1):0;
  const last=Math.max(-1,...reserved.map(r=>r.lastIndexOf(drop)));
  const queue=[{p:start,t:hold,loaded:false,rank:0,prev:null}];
  const seen=new Set();
  while(queue.length){
    const current=queue.pop(),{p,t,loaded}=current;
    if(loaded && p===drop && t>last && t>=earliest){
      const route=[];
      for(let r=current;r;r=r.prev)route.push(r.p);
      return Array(hold).fill(start).concat(route.reverse());
    }
    const next=t+1;
    for(const dest of [p+100,p-100,p+1,p-1,p]){
      if(!floor.has(dest))continue;
      const carrying=loaded||dest===market;
      const key=(next*10000+dest)*2+Number(carrying);
      if(seen.has(key)||(carrying && dest===drop && next<earliest))continue;
      const bound=next+(carrying?distance(dest,drop):distance(dest,market)+distance(market,drop));
      if(bound>120 || reserved.some(r=>at(r,next)===dest||(at(r,t)===dest&&at(r,next)===p)))continue;
      seen.add(key);
      // Same tie order as the ROS heap (bound, -t, cell, loaded).
      const rank=((bound*128-next)*10000+dest)*2+Number(carrying);
      let lo=0,hi=queue.length;
      while(lo<hi){const m=(lo+hi)>>1;if(queue[m].rank>rank)lo=m+1;else hi=m}
      queue.splice(lo,0,{p:dest,t:next,loaded:carrying,rank,prev:current});
    }
  }
  return null;
}

export function dispatch({closed,slot,lobby,service}){
  const floor=new Set(layout.floor.map(id));
  if(closed)floor.delete(id(layout.closure));
  const offset=layout.lobbies.findIndex(l=>l.name===lobby)-layout.jobs.indexOf(service);
  const jobs=layout.robots.map(r=>layout.lobbies[(layout.jobs.indexOf(r.name)+offset+3)%3]);
  let best,score=Infinity;
  for(const priority of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
    const paths=[],reserved=[];
    for(const i of priority){
      const robot=layout.robots[i];
      const path=plan(floor,id(robot.start),id(jobs[i].drop),robot.name===service?slot*6:0,reserved);
      if(!path)break;
      paths[i]=path;reserved.push(path);
    }
    if(reserved.length!==3)continue;
    const lengths=paths.map(r=>r.length);
    const value=Math.max(...lengths)*1000+lengths.reduce((a,b)=>a+b);
    if(value<score){best=paths;score=value}
  }
  if(!best)throw Error('No route to this block');
  const trips=best.map((r,i)=>{
    const pickup=r.indexOf(market);
    const metres=3*r.slice(pickup+1).filter((p,j)=>p!==r[pickup+j]).length;
    return {...layout.robots[i],lobby:jobs[i].name,path:r.map(cell),pickup,metres,
      hold:r.findIndex(p=>p!==r[0])-1};
  });
  return {closed,slot,lobby,service,trips};
}
