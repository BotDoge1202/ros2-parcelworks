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
export function planFor(order){
  const bag=basket(order.cart);
  if(!bag.count||bag.issue)throw Error('Invalid basket');
  if(!['66','68','71'].includes(order.lobby)||![0,10,15].includes(order.slot))throw Error('Invalid drop');
  const run=dispatch({...order,service:bag.service});
  const trip=run.trips.find(t=>t.name===bag.service);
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
