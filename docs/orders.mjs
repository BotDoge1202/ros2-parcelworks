import {collection_routes,MARKET_STOPS,STORE_STOPS,MARKET_ITEMS,STORE_ITEMS,TRANSFER} from './controller/live.js?v=10';
import {dispatch} from './dispatch.mjs?v=8';
export const products = [
  ['Jasmine rice','5 kg bag',1280,5000,'Pantry','rice'],
  ['Kaya toast set','Kopi & two eggs',420,650,'Hawker','toast'],
  ['Fresh milk','1 litre',395,1000,'Chilled','milk'],
  ['Chicken rice','Roasted · 1 pack',480,600,'Hawker','chicken'],
  ['Kopi O','Less sweet · 300 ml',150,300,'Hawker','kopi'],
  ['Kampung eggs','Tray of 10',360,600,'Pantry','eggs'],
  ['Pandan kaya','200 g jar',340,200,'Pantry','kaya'],
  ['Silken tofu','300 g pack',180,300,'Chilled','tofu'],
  ['Fish balls','Fresh · 250 g',325,250,'Chilled','fish']
].map(([name,unit,cents,grams,kind,id])=>({name,unit,cents,grams,kind,id}));
export function basket(cart) {
  let grams=0,subtotal=0,count=0,cold=false,hot=false;
  const rows=[];
  for(const p of products) {
    const n=cart[p.id]??0;
    if(!Number.isInteger(n)||n<0||n>15)throw Error("Invalid quantity");
    if(!n)continue;
    count+=n;grams+=p.grams*n;subtotal+=p.cents*n;
    cold ||= p.kind==='Chilled';hot ||= p.kind==='Hawker';
    rows.push({...p,n});
  }
  const service=cold?'C3':grams>6000?'B2':'A1';
  const limit=cold?10000:15000;
  const issue=hot&&cold?'Order hot food and chilled groceries separately.':
    grams>limit?'Remove an item to stay within the '+limit/1000+' kg limit.':'';
  const fee=count?149:0;
  return {grams,subtotal,count,service,fee,total:subtotal+fee,issue,rows};
}
const market=['Rice & Grain','Kopi & Toast','Eggs & Kaya','Chicken Rice','Chilled Foods']
  .map((name,i)=>[name,MARKET_ITEMS[i]]);
const store=['Rice aisle','Pantry','Chillers'].map((name,i)=>[name,STORE_ITEMS[i]]);
export const counterNames=shop=>(shop?store:market).map(([name])=>name);
export function canShop(bag){return bag.rows.every(p=>p.kind!=='Hawker')}

export function planFor(order){
  const bag=basket(order.cart);
  if(!bag.count||bag.issue)throw Error('Invalid basket');
  if(!['66','68','71'].includes(order.lobby)||![0,10,15].includes(order.slot))throw Error('Invalid drop');
  const run=dispatch({...order,service:bag.service});
  const trip=run.trips.find(t=>t.name===bag.service);
  const shop=order.shop===true;
  if(shop&&!canShop(bag))throw Error("Hawker meals need the market");
  const ids=(shop?store:market).map(([,items],j)=>items.some(k=>order.cart[k])?j:-1).filter(j=>j>=0);
  const outdoor=run.trips.map(r=>r.path.map(([x,y])=>[x*3-60,42-y*3]));
  const routes=collection_routes(outdoor,run.trips.indexOf(trip),ids,shop,!!order.closed,order.slot*6);
  run.trips.forEach((r,i)=>{
    r.shop=r===trip&&shop;
    const targets=r.shop?STORE_STOPS:MARKET_STOPS;
    const route=routes[i];
    r.hold=route.findIndex(([x,z])=>x!==route[0][0]||z!==route[0][1])-1;
    r.path=route.map(([x,z])=>[(x+60)/3,(42-z)/3]);
    r.stops=(r===trip?ids:[[1],[0],[4]][i]).map(j=>{
      const [x,z]=targets[j],start=route.findIndex(p=>p[0]===x&&p[1]===z);
      const [name,items]=(r.shop?store:market)[j];
      const loads=r===trip?bag.rows.filter(row=>items.includes(row.id)).map(row=>row.n+' × '+row.name):[name];
      const rice=items.includes('rice')?(r===trip?order.cart.rice:2):0;
      return {x,z,name,start,finish:start+TRANSFER,loads,rice};
    });
    r.pickup=r.stops.at(-1).finish;
    r.metres=3*(route.length-1-r.pickup);
  });
  return {bag,run,trip,end:trip.path.length-1};
}
export function stage(trip,t){
  const progress=trip.progress??t;
  const left=trip.path.length-1-progress;
  return left<=0?4:left<=4?3:progress>=trip.pickup?2:progress>trip.hold?1:0;
}
export const money=cents=>'S$'+(cents/100).toFixed(2);
export function clock(t){
  const secs=30*60+Math.floor(t)*10;
  return (6+Math.floor(secs/3600))+':'+String(Math.floor(secs/60)%60).padStart(2,'0')+
    (secs%60?':'+secs%60:'')+' pm';
}
