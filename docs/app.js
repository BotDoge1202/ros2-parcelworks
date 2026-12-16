import {canShop,products,basket,planFor,stage,money,clock} from './orders.mjs?v=10';
import {sample,project,world,scenarioFor,advance,step,walkerPose} from './motion.mjs?v=10';

const $=id=>document.getElementById(id);
const newSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const storageKey='parcelworks-kallang-v2';
const initial={cart:{},lobby:'66',closed:false,slot:0,orders:[],active:null};
let state=initial;
try {
  const saved=JSON.parse(localStorage.getItem(storageKey));
  if(saved && Array.isArray(saved.orders) && ['66','68','71'].includes(saved.lobby)){
    basket(saved.cart);
    if(saved.active)planFor(saved.active);
    state=saved;
  }
} catch { /* A session can run without browser storage. */ }
function persist(){try{localStorage.setItem(storageKey,JSON.stringify(state))}catch{/* Session only */}}
const art=id=>'<svg aria-hidden="true"><use href="art.svg#'+id+'"/></svg>';
const line=(a,b)=>'<div class="line"><span>'+a+'</span><span>'+b+'</span></div>';
const weight=g=>Number((g/1000).toFixed(2))+' kg';
const block=n=>'Blk '+n+(n==='68'?' · Geylang Bahru':' · Kallang Bahru');
const handover=n=>n==='71'?'Shopfront':n==='66'?'Market-facing shops':'Market walkway';
const descriptions={A1:'Compact carrier · up to 6 kg',B2:'Heavy load carrier · up to 15 kg',C3:'Refrigerated carrier · up to 10 kg'};
let page='store',category='All',toastTimer,cartVisible=false;
function toast(s){
  clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,3200);
}
function show(id){
  page=id;
  for(const key of ['store','checkout','tracking','complete'])$(key).hidden=key!==id;
  $('toast').hidden=true;
  window.scrollTo(0,0);
  if(id==='store')catalog();
  else $('mobileBasket').hidden=true;
}
function controls(p,n){
  const plus='<button class="add" data-add="'+p.id+'" aria-label="Add '+p.name+'">+</button>';
  return n?'<span class="step"><button data-remove="'+p.id+'" aria-label="Remove '+p.name+'">−</button>'+n+plus+'</span>':plus;
}
function totals(b){
  return '<div class="totals">'+line('Subtotal',money(b.subtotal))+line('Robot delivery',money(b.fee))+line('Total',money(b.total))+'</div>';
}
function bill(order){
  const b=basket(order.cart);
  return b.rows.map(p=>line(p.n+' × '+p.name,money(p.n*p.cents))).join('')+totals(b);
}
function mobile(){
  const b=basket(state.cart);
  $('mobileBasket').hidden=page!=='store'||!b.count||cartVisible;
  $('mobileBasket').textContent='View basket  ('+b.count+')   ·   '+money(b.total);
}
new IntersectionObserver(entries=>{cartVisible=entries[0].isIntersecting;mobile()},{threshold:0.18}).observe($('cart'));
$('mobileBasket').onclick=()=>$('cart').scrollIntoView({block:'start'});
function catalog(){
  const b=basket(state.cart);
  $('address').value=state.lobby;
  $('categories').innerHTML=['All','Hawker','Pantry','Chilled'].map(c=>'<button data-cat="'+c+'" aria-pressed="'+(c===category)+'">'+c+'</button>').join('');
  const list=products.filter(p=>category==='All'||category===p.kind);
  $('count').textContent=list.length+' items';
  $('items').innerHTML=list.map(p=>'<article class="item"><div class="art">'+art(p.id)+'</div><h3>'+p.name+'</h3><div class="unit">'+p.unit+'</div><div class="line"><strong>'+money(p.cents)+'</strong>'+controls(p,state.cart[p.id])+'</div></article>').join('');
  $('contents').innerHTML=b.count?b.rows.map(p=>'<div class="line cartline"><div class="row">'+art(p.id)+'<div><b>'+p.name+'</b><div class="meta">'+money(p.n*p.cents)+'</div></div></div>'+controls(p,p.n)+'</div>').join('')+'<div class="meta">'+weight(b.grams)+' · Robot '+b.service+'</div>':
    '<div class="empty">'+art('logo')+'<h3>What’s for dinner?</h3><p>Add a market favourite to get your delivery started.</p></div>';
  $('totals').innerHTML=b.count?totals(b):'';
  $('review').disabled=!b.count;
  $('clear').hidden=!b.count;
  mobile();persist();
}
$('store').onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const {cat,add,remove}=button.dataset;
  const id=add||remove;
  if(cat)category=cat;
  else if(id){
    const n=(state.cart[id]||0)+(add?1:-1);
    if(n>15)return toast('Limit of 15 per item.');
    const next={...state.cart,[id]:n};
    if(!n)delete next[id];
    const {issue}=basket(next);
    if(issue)return toast(issue);
    state.cart=next;
  }else return;
  const selector=cat?'#categories [data-cat="'+cat+'"]':(button.closest('#cart')?'#contents ':'#items ')+'[data-'+(add?'add':'remove')+'="'+id+'"]';
  catalog();
  document.querySelector(selector)?.focus({preventScroll:true});
};
$('clear').onclick=()=>{state.cart={};catalog()};
$('address').onchange=()=>{state.lobby=$('address').value;persist()};
$('back').onclick=()=>show('store');
$('review').onclick=()=>{
  if(!basket(state.cart).count)return;
  const available=canShop(basket(state.cart));
  $('source').options[1].disabled=!available;
  $('source').value=available&&state.shop?'store':'market';
  $('shopHint').textContent=available?'Simulated pickup locations and indoor layouts.':'Hawker meals and drinks are collected at Block 69 only.';
  $('slot').value=state.slot;$('works').checked=state.closed;
  show('checkout');quote();
};
function quote(){
  state.shop=$('source').value==='store';
  state.slot=Number($('slot').value);state.closed=$('works').checked;persist();
  const {bag,trip,end}=planFor(state);
  const base=planFor({...state,closed:false});
  const delay=(end-base.end)*10;
  const extra=[Math.floor(delay/60)?Math.floor(delay/60)+' min':'',delay%60?(delay%60)+' sec':''].filter(Boolean).join(' ');
  $('receipt').innerHTML='<strong>'+block(state.lobby)+'</strong><p>'+handover(state.lobby)+' · From '+(trip.shop?'Blk 71 FairPrice':'Blk 69 Market')+'</p>'+bill(state);
  $('quote').innerHTML='<strong>Estimated arrival · '+clock(end)+' · '+trip.metres+' m</strong>One robot · '+trip.name+' · '+weight(bag.grams)+' · '+descriptions[trip.name]+
    '<div>Pickup · '+trip.stops.map(s=>s.name).join(' → ')+'</div>'+
    '<div>Arrival updates as the robot avoids pedestrians.</div>'+
    (state.closed?'<div>Walkway works · '+(delay>0?'Adds '+extra:'No extra wait')+'</div>':'');
}
$('source').onchange=$('slot').onchange=$('works').onchange=quote;
$('place').onclick=()=>{
  if(state.active || page!=='checkout')return;
  state.active={cart:state.cart,shop:state.shop,lobby:state.lobby,slot:state.slot,closed:state.closed,id:Date.now(),seed:newSeed(),tick:0};
  state.cart={};persist();track();
};

let delivery,focus,mode,engine,loading,paused,frame,previous,checkpoint;
const labels=['Order received','Heading to the market','On the way','Almost there','Ready to collect'];
const prompts=['Your robot is waiting for its dispatch time.','Your order is being packed at Block 69.','Your order has left the market.','Head to your collection point.','Meet your robot at the marked stop and confirm collection.'];
let mapPoints;
const svg=document.querySelector('.stage>svg');
let zoom=1,offset,drag;
function positionMap(){
  const [x,y]=offset||[384,264];
  svg.setAttribute('viewBox',[x-384/zoom,y-264/zoom,768/zoom,528/zoom].join(' '));
  svg.style.touchAction=zoom>1?'none':'pan-y';
  svg.style.cursor=zoom>1?'grab':'default';
  $('far').disabled=zoom<=1;
  $('near').disabled=zoom>=2.5;
}
$('near').onclick=()=>{zoom+=.5;positionMap()};
$('far').onclick=()=>{zoom-=.5;if(offset)offset=offset.map((n,i)=>{const d=i?264:384;return Math.max(d/zoom,Math.min(n,2*d-d/zoom))});positionMap()};
$('recenter').onclick=()=>{offset=null;zoom=1;positionMap()};
svg.onpointerdown=e=>{
  if(zoom<=1||replay)return;
  svg.setPointerCapture(e.pointerId);
  drag=[e.clientX,e.clientY,...(offset||[384,264])];
};
svg.onpointermove=e=>{
  if(!drag)return;
  const scale=svg.getScreenCTM().a;
  offset=[0,1].map(i=>{
    const d=i?264:384,delta=(i?e.clientY:e.clientX)-drag[i];
    return Math.min(2*d-d/zoom,Math.max(d/zoom,drag[i+2]-delta/scale));
  });
  positionMap();
};
svg.onlostpointercapture=()=>{drag=null};
function makeMap(view){
  svg.classList.toggle('closeup',!!replay);
  if(replay){
    const [x,y]=project(...(replay.stop?[replay.stop.x,replay.stop.z]:[-40.5,-51]));
    svg.setAttribute('viewBox',[x-56,y-38.5,112,77].join(' '));
  }else positionMap();
  svg.querySelector('#deliveryLayer')?.remove();
  const {trip,run}=view;
  const points=trip.path.map(cell=>project(...world(cell)).map(n=>n.toFixed(2)));
  mapPoints=points.map(p=>p.join(','));
  const end=points.at(-1).join(' ');
  const markers=trip.stops.map((s,i)=>'<g transform="translate('+points[s.start].join(' ')+')"><circle r="9" fill="#114c41" stroke="white" stroke-width="2"/><text text-anchor="middle" y="4" font-size="11" font-weight="bold" fill="white">'+(i+1)+'</text></g>').join('');
  const poly=mapPoints.join(' ');
  $('gate').setAttribute('opacity',Number(run.closed));
  svg.insertAdjacentHTML('beforeend','<g id="deliveryLayer"><polyline points="'+poly+'" stroke="white" stroke-width="12" fill="none" stroke-linejoin="round"/><polyline points="'+poly+'" stroke="#0d7657" stroke-width="7" fill="none" stroke-linejoin="round"/><polyline id="covered" stroke="#89ab9c" stroke-width="7" fill="none" stroke-linejoin="round"/>'+
    markers+
    '<g transform="translate('+end+')"><circle r="17" fill="white"/><circle r="12" fill="#de5426"/><path d="M-6 0l6-6 6 6v6H-6Z" fill="white"/></g>'+
    '<g id="walkers" aria-hidden="true" fill="#cd6916" stroke="white" stroke-width="1.45">'+
    run.crowd.walkers.slice(0,40).map(()=>'<circle r="3.2"/>').join('')+'</g>'+
    '<circle id="extraDot" visibility="hidden" r="6" fill="#ffb01f" stroke="#683800" stroke-width="1.7"/>'+
    '<g id="pin"><circle r="26" fill="#106b5030"/><circle r="18" fill="#123d35" stroke="white" stroke-width="4"/><text text-anchor="middle" y="6" fill="white" font-size="16" font-weight="bold">'+trip.name+'</text></g></g>');
}
function updateMap(t,{trip,run}){
  const p=sample(trip,t);
  const [x,y]=project(p.x,p.z);
  const dots=$('walkers').children;
  for(const w of run.walkers){
    const h=walkerPose(w,run.fraction),[u,v]=project(h.x,h.z);
    const dot=w.once?$('extraDot'):dots[w.id];
    if(w.once)dot.setAttribute('visibility','visible');
    dot.setAttribute('cx',u);dot.setAttribute('cy',v);
  }
  $('pin').setAttribute('transform','translate('+x+' '+y+')'+(replay?' scale(.11)':''));
  $('covered').setAttribute('points',trip.frames.slice(0,-1).map(q=>project(q.x,q.z).join(',')).concat(x+','+y).join(' '));
}
const marketAngles={market:'Car park',hall:'Hawker centre',pickup:'Entrance',store:'FairPrice'};
function present(){
  const order=state.active;
  if(!order)return;
  const view=replay?.view??delivery;
  const {trip,run,end}=view;
  const t=replay?.tick??order.tick;
  crossingControls(order,view,t);
  const visible=mode==='street'||mode==='above'?run.trips.find(r=>r.name===focus):trip;
  const action=r=>sample(r,t).state;
  const watchedFrame=sample(visible,t);
  const loadingAt=visible.stops.find(s=>watchedFrame.progress>=s.start && watchedFrame.progress<s.finish);
  const waiting=action(visible);
  const note=(reason,r)=>reason==='pass'?
    ('Steering '+(sample(r,t).dir<0?'left':'right')+' around shopper'):
    reason==='pedestrian'?'Yielding to pedestrian':'Waiting for robot';
  $('givingWay').classList.toggle('passing',waiting==='pass'||waiting==='steer');
  $('givingWay').hidden=(!waiting&&!loadingAt) || mode==='junction' || !!marketAngles[mode];
  $('givingWay').classList.toggle('loading',!!loadingAt);
  if(loadingAt)$('givingWay').textContent='Loading · '+loadingAt.name;
  else if(waiting)$('givingWay').textContent=note(waiting,visible);
  if(mode==='map')updateMap(t,view);
  else{
    engine.draw(t,run);
    const watched=run.trips.find(r=>r.name===focus);
    const status=mode==='store'?'Blk 71 · FairPrice':marketAngles[mode]?'Blk 69 · '+marketAngles[mode]:mode==='junction'?'Kallang Bahru × Geylang Bahru':
      focus+' · '+(watched===trip?'My order':'Neighbour')+' · Blk '+watched.lobby;
    if($('hud').textContent!==status)$('hud').textContent=status;
  }
  const activity=run.walkers.length+' people · '+run.turns+' direction change'+(run.turns===1?'':'s');
  if($('activity').textContent!==activity)$('activity').textContent=activity;
  if(replay)return;
  const n=stage(trip,t);
  const reason=action(trip);
  const progress=sample(trip,t).progress;
  const nextStop=trip.stops.find(s=>progress<s.finish);
  const collecting=nextStop&&progress>=nextStop.start;
  const phase=reason?note(reason,trip):collecting?'Loading at '+nextStop.name:
    nextStop&&progress>trip.hold?'Heading to '+nextStop.name:labels[n];
  trip.stops.forEach((s,i)=>{
    const item=$('stop'+i);
    const status=progress>=s.finish?'Loaded · Replay':progress>=s.start?'Loading':'Watch';
    if(item.textContent!==status)item.textContent=status;
    item.closest('button').classList.toggle('loaded',progress>=s.finish);
  });
  if($('phase').textContent!==phase){
    $('phase').textContent=phase;
    $('next').textContent=reason==='pass'?'Your robot is adjusting its path as people move.':
      reason==='pedestrian'?'Your robot will move once the pedestrian is clear.':
      reason?'Your robot is waiting for the path ahead to clear.':
      nextStop&&progress>trip.hold?nextStop.loads.join(' · '):n===2?'Your robot has collected every item.':prompts[n];
  }
  $('progress').firstElementChild.style.width=(trip.progress/(trip.path.length-1)*100)+'%';
  $('time').textContent=clock(Math.floor(t));
  $('eta').textContent=clock(end);
  $('etaLabel').textContent=n===4?'ARRIVED':('ETA · '+Math.max(1,Math.ceil((end-t)/6))+' MIN LEFT');
  $('collect').hidden=n!==4;
  $('cancel').hidden=progress>=trip.stops[0].start;
  $('pause').disabled=$('skip').disabled=n===4;
  $('pause').textContent=n===4?'Arrived':paused?'Resume':'Pause';
  if(Math.floor(t)!==checkpoint){checkpoint=Math.floor(t);persist()}
}
// A replay has its own clock. The order and its receipt never rewind.
let replay=null;
function crossingControls(order,{run,trip},t){
  $('challenge').hidden=trip.shop&&!replay;
  const started=run.approach!==null,done=trip.progress>=trip.pickup;
  const text=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s};
  text('challengeTitle',replay?replay.stop?.name||'Crossing replay':done?'Replay the crossing':
    run.side?'Shopper from the '+run.side:started?'Passing the market':'Send a shopper across');
  text('challengeHint',replay?replay.stop?'Pickup replay · delivery paused':'Delivery paused · alternate crossing':done?'Try a different approach':
    run.side?'Watch for the yellow cap':started?'Replay available after pickup':trip.name+' · Market approach');
  $('returnToOrder').hidden=!replay;
  $('directions').hidden=!!replay;
  for(const b of $('directions').children){
    if(b.disabled!==(started&&!done))b.disabled=started&&!done;
    b.setAttribute('aria-pressed',!done && b.dataset.side===order.crossing);
  }
}
function playClip(now){
  replay.tick=advance(replay.view,replay.tick+Math.max(0,Math.min(250,now-previous))/1000);
  previous=now;
  if(replay.stop ? replay.view.trip.progress>=replay.stop.finish+1 : replay.view.trip.progress>=replay.view.trip.pickup || replay.tick>=replay.start+10){endClip();return}
  present();frame=requestAnimationFrame(playClip);
}
function endClip(){
  if(!replay)return;
  cancelAnimationFrame(frame);
  focus=replay.focus;
  replay=null;
  for(const id of ['pause','speed','skip','collect','cancel'])$(id).disabled=false;
  makeMap(delivery);
  camera(mode);
  if(!paused)resume();
}
$('returnToOrder').onclick=endClip;
$('stops').onclick=e=>{
  const button=e.target.closest('button[data-stop]');
  if(!button||replay)return;
  const order=state.active, stop=delivery.trip.stops[+button.dataset.stop];
  cancelAnimationFrame(frame);
  // Include the threshold on the first visit, even when the basket skips aisle one.
  const lead=stop===delivery.trip.stops[0]?(delivery.trip.shop?(stop.z-36)/3:(stop.x+27)/3+1):1;
  const start=stop.start-lead;
  if(delivery.trip.progress<stop.start)$('speed').value='1';
  if(delivery.trip.progress<start){
    while(!delivery.finished&&delivery.trip.progress<start&&delivery.run.control.frame<3200)step(delivery);
    order.tick=advance(delivery,delivery.run.control.frame/delivery.trip.steps);
    persist();resume();
  }else if(delivery.trip.progress>=stop.start){
    const view=scenarioFor(order,order.crossing);
    while(!view.finished&&view.trip.progress<start&&view.run.control.frame<3200)step(view);
    replay={view,tick:advance(view,view.run.control.frame/view.trip.steps),stop,focus};
    for(const id of ['pause','speed','skip','collect','cancel'])$(id).disabled=true;
    previous=performance.now();
    frame=requestAnimationFrame(playClip);
  }else resume();
  focus=delivery.trip.name;
  if(replay)makeMap(replay.view);
  $('mapPanel').scrollIntoView({block:'start'});
  camera('street');
};
$('directions').onclick=e=>{
  const side=e.target.dataset.side;
  if(!side||replay)return;
  const order=state.active;
  let view=delivery;
  if(delivery.run.approach===null){
    order.crossing=side;
    delivery.run.side=side;
    persist();
  }else if(delivery.trip.progress>=delivery.trip.pickup){
    view=scenarioFor(order,side);
    cancelAnimationFrame(frame);
    const start=Math.max(0,delivery.run.approach-.75);
    replay={view,tick:advance(view,start),start,focus};
    for(const id of ['pause','speed','skip','collect','cancel'])$(id).disabled=true;
    previous=performance.now();
    frame=requestAnimationFrame(playClip);
  }else return;
  focus=view.trip.name;
  makeMap(view);
  if(replay && !$('mapPanel').classList.contains('expanded'))$('mapPanel').scrollIntoView({block:'start'});
  camera(mode==='junction'||marketAngles[mode]?'street':mode);
};
function animate(now){
  if(!state.active || paused)return;
  const t=state.active.tick+Math.max(0,Math.min(250,now-previous))*Number($('speed').value)/790;
  previous=now;
  state.active.tick=advance(delivery,t);
  present();
  if(!delivery.finished)frame=requestAnimationFrame(animate);
}
function resume(){
  cancelAnimationFrame(frame);
  paused=false;previous=performance.now();present();
  if(!delivery.finished)frame=requestAnimationFrame(animate);
}
$('pause').onclick=()=>{
  if(paused)resume();
  else{paused=true;cancelAnimationFrame(frame);present();persist()}
};
$('skip').onclick=()=>{
  cancelAnimationFrame(frame);
  for(let i=0;i<2500 && !delivery.finished;i++)step(delivery);
  state.active.tick=advance(delivery,delivery.run.control.frame/delivery.trip.steps);
  present();persist();
  if(!delivery.finished)resume();
};
document.addEventListener('visibilitychange',()=>{if(state.active){previous=performance.now();persist()}});
function track(){
  const order=state.active;
  order.seed??=newSeed();
  delivery=scenarioFor(order,order.crossing);
  order.tick=advance(delivery,order.tick);focus=delivery.trip.name;checkpoint=-1;
  $('number').textContent='#'+String(order.id).slice(-6);
  $('bill').innerHTML=bill(order);
  $('to').textContent=block(order.lobby)+' · '+handover(order.lobby);
  const others=delivery.run.trips.filter(r=>r!==delivery.trip).map(r=>r.name).join(' and ');
  $('stops').innerHTML='<strong>'+(delivery.trip.shop?'FairPrice · Blk 71':'Market · Blk 69')+'</strong>'+
    delivery.trip.stops.map((s,i)=>'<button data-stop="'+i+'"><span>'+(i+1)+' · '+s.name+'<small>'+s.loads.join(' · ')+'</small></span><b id="stop'+i+'">Watch</b></button>').join('');
  $('assignment').innerHTML='<strong>'+focus+' carries your entire order · '+weight(delivery.bag.grams)+'</strong>'+descriptions[focus]+'<br>'+delivery.trip.metres+' m from final pickup'+(order.closed?' · Market walkway closed':'')+
    '<small>'+others+' are delivering separate orders to neighbours.</small>';
  $('robots').innerHTML=[delivery.trip,...delivery.run.trips.filter(r=>r!==delivery.trip)].map(r=>
    '<button data-robot="'+r.name+'"><b>'+r.name+(r===delivery.trip?' · My order':' · Neighbour')+'</b><small>Blk '+r.lobby+' · '+(r===delivery.trip?weight(delivery.bag.grams):{A1:'Pantry',B2:'Bulk',C3:'Chilled'}[r.name])+'</small></button>').join('');
  $('fallback').hidden=true;
  show('tracking');$('recenter').onclick();makeMap(delivery);camera('map');resume();
}

$('placeLink').dataset.market=$('placeLink').href;
let desired='map';
async function camera(next){
  desired=next;
  if(next!=='map'&&!engine){
    if(loading)return;
    loading=true;$('followBtn').textContent='Loading…';
    try{
      const {mountEstate}=await import('./estate.js?v=10');
      if(!state.active || desired==='map')return;
      engine=mountEstate($('estate'),delivery.run,unavailable,JSON.parse($('geometry').textContent));
    }catch(error){console.error('Could not load estate',error);unavailable();return}
    finally{loading=false;$('followBtn').textContent='Follow in 3D'}
  }
  mode=desired;
  if(engine)$('fallback').hidden=true;
  const flat=mode==='map';
  $('zoom').hidden=$('compass').hidden=!flat||!!replay;
  svg.style.display=flat?'block':'none';
  $('estate').hidden=$('hud').hidden=$('robots').hidden=$('aboveBtn').hidden=$('junctionBtn').hidden=flat;
  $('placeLink').href=mode==='store'||(!marketAngles[mode]&&delivery.trip.shop)
    ?'https://www.google.com/maps/search/?api=1&query=FairPrice+71+Kallang+Bahru+Singapore'
    :$('placeLink').dataset.market;
  $('marketBtn').setAttribute('aria-pressed',!!marketAngles[mode]);
  $('marketViews').hidden=!marketAngles[mode];
  for(const b of $('marketViews').children)b.setAttribute('aria-pressed',b.dataset.view===mode);
  $('mapBtn').setAttribute('aria-pressed',flat);
  $('followBtn').setAttribute('aria-pressed',mode==='street');
  $('junctionBtn').setAttribute('aria-pressed',mode==='junction');
  $('aboveBtn').setAttribute('aria-pressed',mode==='above');
  for(const b of $('robots').children)b.setAttribute('aria-pressed',b.dataset.robot===focus);
  engine?.show(!flat);
  if(!flat)engine.focus(focus,mode);
  present();
}
function unavailable(){
  engine=null;$('fallback').hidden=false;
  $('fallback').textContent='3D needs WebGL 2. You can keep following your robot on this map.';
  camera('map');
}
$('robots').onclick=e=>{
  const button=e.target.closest('button[data-robot]');
  if(!button)return;
  focus=button.dataset.robot;
  camera(mode==='above'?'above':'street');
};
$('mapBtn').onclick=()=>{focus=delivery.trip.name;camera('map')};
$('followBtn').onclick=()=>{focus=delivery.trip.name;camera('street')};
$('marketBtn').onclick=()=>camera(delivery.trip.shop?'store':'market');
$('marketViews').onclick=e=>{if(e.target.dataset.view)camera(e.target.dataset.view)};
$('junctionBtn').onclick=()=>camera('junction');
$('aboveBtn').onclick=()=>camera('above');
function expand(on){
  $('mapPanel').classList.toggle('expanded',on);
  $('expand').textContent=on?'✕':'⛶';
  $('expand').setAttribute('aria-label',on?'Close expanded view':'Expand view');
  for(const elem of document.querySelectorAll('header,.trip,.foot'))elem.inert=on;
}
$('expand').onclick=()=>expand(!$('mapPanel').classList.contains('expanded'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')expand(false)});
let resumeOnClose=false;
$('cancel').onclick=()=>{
  resumeOnClose=!paused;paused=true;cancelAnimationFrame(frame);$('confirm').showModal();
};
$('confirm').onclose=()=>{if(resumeOnClose&&state.active)resume()};
$('keep').onclick=()=>$('confirm').close();
$('yes').onclick=()=>{
  resumeOnClose=false;$('confirm').close();
  state.cart=state.active.cart;state.active=null;persist();engine?.show(false);show('store');
};
$('collect').onclick=()=>{
  if(!state.active || !delivery.finished)return;
  cancelAnimationFrame(frame);engine?.show(false);
  const order=state.active;
  state.orders=[order,...state.orders].slice(0,10);state.active=null;persist();
  $('complete').innerHTML=art('logo')+'<h1>Order collected!</h1><p>'+block(order.lobby)+' · '+clock(delivery.end)+'<br>Robot '+delivery.trip.name+' carried '+weight(delivery.bag.grams)+' for '+delivery.trip.metres+' m.</p>'+bill(order)+'<button id="again" class="primary">Order again</button><button id="new" class="plain">Back to market</button>';
  $('again').onclick=()=>{state.cart=order.cart;category='All';show('store')};
  $('new').onclick=()=>{category='All';show('store')};
  show('complete');
};
$('historyBtn').onclick=()=>{
  $('past').innerHTML=(state.active?'<p>Current order · Blk '+state.active.lobby+' · '+$('phase').textContent+'</p>':'')+
    (state.orders.length?state.orders.map((o,i)=>'<div class="historic"><b>Collected · Blk '+o.lobby+' · #'+String(o.id).slice(-6)+'</b>'+bill(o)+(!state.active?'<button data-reorder="'+i+'">Reorder</button>':'')+'</div>').join(''):'<p>No past deliveries on this device yet.</p>');
  $('history').showModal();
};
$('closeHistory').onclick=()=>$('history').close();
$('past').onclick=e=>{
  if(e.target.dataset.reorder===undefined||state.active)return;
  const o=state.orders[Number(e.target.dataset.reorder)];
  if(basket(state.cart).count&&!window.confirm('Replace the current basket with this order?'))return;
  state.shop=!!o.shop;state.cart={...o.cart};state.lobby=o.lobby;category='All';
  $('history').close();show('store');
};
if(state.active)track();
else show('store');
