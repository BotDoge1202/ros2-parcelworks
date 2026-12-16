import * as T from './vendor/three.module.min.js';
import {MARKET_STOPS,STORE_STOPS} from './controller/live.js?v=10';
import {counterNames} from './orders.mjs?v=10';

const PI=Math.PI;
const milk=0xf9f5e9,navy=0x153b54,steel=0x899fa9,blue=0x135393,red=0xba342a;
const goods=[0x89ad52,0xebb64c,0xce4839,0x55a4ab,0xf8f0d4];

// The apron behind each service counter is on the same side of the vehicle
// at both locations. The arm reaches to the left in the robot's local frame.
export function shops({local,box,pole,crown,sign,panel}){
  function display(kind,side){
    const x=side*1.83;
    if(kind==='rice'){
      for(let row=0;row<3;row++)for(let i=0;i<3-row;i++){
        const a=x+(i-1+row/2)*.5,y=1.18+row*.165;
        box(a,y,-1.89,.48,.15,.56,milk);
        box(a,y,-1.89,.13,.157,.575,side===1?red:navy);
      }
    }else if(kind==='milk'){
      for(let i=-2;i<=2;i++){
        const a=x+i*.29;
        box(a,1.33,-1.9,.26,.48,.26,milk);
        box(a,1.28,-1.899,.264,.21,.27,side===1?blue:0x478365);
        pole(a,1.59,-1.9,.061,.074,blue);
      }
    }else if(kind==='eggs'){
      for(let row=0;row<2;row++){
        box(x,1.13+row*.17,-1.89,1.48,.09,.53,0xb28a60);
        for(let i=-3;i<=3;i++)for(let k of [-1,1])
          crown(x+i*.199,1.22+row*.17,-1.89+k*.12,.089,.122,.09,(i+row)%3?milk:0xc28446);
      }
    }else if(kind==='kopi'){
      for(let i=-2;i<=2;i++){
        pole(x+i*.3,1.27,-1.89,.124,.33,0x348369);
        pole(x+i*.3,1.45,-1.89,.139,.052,milk);
      }
    }else{
      box(x,1.13,-1.95,1.45,.07,.57,steel);
      for(let i=-1;i<=1;i++){
        crown(x+i*.46,1.35,-1.94,.207,.24,.18,0xc86724);
        pole(x+i*.46,1.72,-1.94,.023,.38,steel);
      }
      box(x,1.94,-1.94,1.5,.07,.07,steel);
    }
  }
  function rack(x,z,n){
    box(x,1.07,z,n,2.14,.19,navy);
    for(let j=0;j<4;j++){
      const y=.33+j*.44;
      box(x,y,z+.19,n,.054,.43,milk);
      for(let i=0;i<Math.floor(n/.3);i++){
        const u=x-n/2+.17+.3*i;
        const c=goods[(j+Math.floor(i/3))%5];
        box(u,y+.19,z+.22,.255,.31,.24,c);
        box(u,y+.18,z+.346,.235,.11,.015,milk);
      }
    }
  }
  for(const shop of [false,true]){
    const names=counterNames(shop);
    (shop?STORE_STOPS:MARKET_STOPS).forEach(([x,z],i)=>{
      local(x,z,shop?PI/2:PI,()=>{
        const color=shop?blue:[0xb4482c,0x1b7659,0x996128,0xb72922,0x146792][i];
        box(0,1.65,-3.58,5.77,3.3,.15,0x496471);
        rack(0,-3.38,5.4);
        for(const side of [-1,1]){
          box(side*2.79,1.67,-2.46,.18,3.34,2.2,milk);
          box(side*1.83,1.37,-2,.08,.66,.08,steel);
        }
        box(0,.51,-2.07,5.36,1.02,.91,color);
        box(0,1.038,-2.02,5.47,.102,1.23,0xd5dedf);
        box(0,1.09,-2.27,1.1,.024,1.64,navy);
        for(let i=0;i<10;i++)box(0,1.106,-1.55-i*.16,1.05,.009,.047,steel);
        box(0,.14,-1.59,5.36,.16,.07,navy);
        box(0,2.81,-1.93,5.66,.94,.69,milk);
        sign(panel(names[i], '#'+color.toString(16).padStart(6,'0'),'#fff9e8',6),0,2.81,-1.57,5.47,.83);
        sign(panel('PICKUP   '+(i+1),'#183b47','#fef7d1',5),0,.62,-1.59,1.84,.38);
        box(0,2.302,-1.93,4.74,.05,.24,0xfff4cd);
        const kind=(shop?['rice','eggs','milk']:['rice','kopi','eggs','chicken','milk'])[i];
        for(const side of [-1,1])display(kind,side);
        if(shop){
          box(0,2.33,-1.56,5.56,.09,.05,red);
          sign(panel('FairPrice   /   0'+(i+1),'#123a66','#fffffa',5),0,.28,-1.56,1.69,.27);
          for(const k of [-1,1])for(let j=0;j<2;j++){
            const x=k*(1.2+.99*j);
            box(x,1.015,-1.38,.83,.19,.045,0xffc324);
            sign(panel(['5 kg','10 pcs','1 L'][i],'#ffc840','#3d2815',3),x,1.015,-1.35,.51,.176);
          }
        }
      });
    });
  }

  // Block 71. Open north-facing shopfront with a separate outbound aisle.
  box(-11,.001,55,22,.08,25,0xe2e3db);
  box(-11,3.57,55,22,.12,25,0xd9d9cf);
  box(-11,1.8,67,22,3.6,.3,milk);
  // Refrigerated cabinets and a continuous fascia at the back of the shop.
  box(-11,2.85,66.72,21.5,.66,.14,blue);
  box(-11,2.48,66.72,21.5,.09,.16,red);
  sign(panel('FairPrice    /    Fresh & chilled','#144f94','#ffffff',10),-12,2.85,66.62,6.2,.6,PI);
  for(let x=-20;x<=-2;x+=3){
    local(x,66.48,PI,()=>rack(0,0,2.85));
    for(let k=-1;k<=1;k++)box(x+1.41*k,1.1,66,.06,2.2,.06,steel);
  }
  for(const x of [-21.9,-1])box(x,1.8,55,.24,3.6,24,milk);
  for(let z=43;z<67;z++)box(-11,.045,z,22,.006,.019,0xbbc9c9);
  for(const x of [-20,-17.15,-10,-7,-4,-1]){
    box(x,1.75,42.68,.22,3.5,.34,steel);
    box(x,1.31,42.68,.25,.13,.36,red);
  }
  for(const z of [48,54,60]){
    local(-9,z,PI,()=>rack(-3,0,7));
    local(-9,z,0,()=>rack(3,0,7));
    for(const x of [-15,-12,-6])box(x,3.44,z,.34,.06,3.6,0xfffceb);
  }
  box(-13.6,3.07,42.41,10.2,1.12,.57,blue);
  box(-13.6,2.54,42.37,10.22,.13,.66,red);
  sign(panel('NTUC  FairPrice','#145699','#ffffff',8),-13.6,3.11,42.1,7.4,.91,PI);
  for(const x of [-16.9,-10.25])pole(x,.53,42,.09,1,red);
}

const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
export function transferRig(rig,box,panel){
  const arm=new T.Group();
  rig.add(arm);
  const mast=box(-.405,1.67,-.54,.094,.92,.09,navy,.014,rig);
  const rail=box(0,2.12,-.54,1,.075,.095,0xe7a731,.012,arm);
  const slide=box(0,2.12,0,.082,.085,1,navy,.014,arm);
  const wrist=box(0,1.9,0,.055,1,.055,steel,.012,arm);
  const grip=box(0,1.87,0,.47,.056,.11,0xffb634,.012,arm);
  const packs=[];
  const labels=new Map();
  function label(name,rice,chilled){
    if(!labels.has(name)){
      const map=panel(name,rice?'#a83329':chilled?'#17628b':'#17614f','#fff',2.8);
      labels.set(name,new T.MeshBasicMaterial({map}));
    }
    return labels.get(name);
  }
  for(let j=0;j<5;j++){
    const pack=new T.Group();
    rig.add(pack);
    const cartons=[];
    for(let k=0;k<3;k++){
      const group=new T.Group();
      pack.add(group);
      const body=box(0,.18,0,.315,.36,.245,milk,.035,group);
      const band=box(0,.36,0,.315,.028,.24,red,.012,group);
      const tags=[0,PI].map(yaw=>{
        const tag=new T.Mesh(new T.PlaneGeometry(.294,.103),label('RICE 5kg',true,false));
        tag.position.set(0,.19,.124*Math.cos(yaw));tag.rotation.y=yaw;group.add(tag);
        return tag;
      });
      cartons.push({group,body,band,tags});
    }
    packs.push({pack,cartons});
  }
  const relative=new T.Vector3();
  let previous;
  return (trip,p)=>{
    // Fold the lift into the upright between transfers.
    arm.visible=false;
    let extension=0;
    if(previous!==trip){
      previous=trip;
      packs.forEach(({pack,cartons},j)=>{
        const stop=trip.stops[j];
        pack.visible=!!stop;
        if(!stop)return;
        const count=stop.rice||1;
        const chilled=stop.name.startsWith('Chill');
        const caption=stop.rice?'RICE 5kg':stop.name.toUpperCase();
        cartons.forEach(({group,body,band,tags},k)=>{
          group.visible=k<count;
          group.position.x=(k-(count-1)/2)*.36;
          body.material=materials[stop.rice?0:chilled?1:2];
          band.material=materials[stop.rice?3:chilled?4:5];
          for(const tag of tags)tag.material=label(caption,stop.rice,chilled);
        });
        pack.scale.x=count===3?.84:count===2?1:1.67;
      });
    }
    trip.stops.forEach((stop,j)=>{
      const {pack}=packs[j];
      const f=(p.progress-stop.start)/(stop.finish-stop.start);
      const slot=(j-(trip.stops.length-1)/2)*.278;
      const feed=smooth((p.progress-stop.start+2)/1.5);
      pack.visible=feed>0;
      if(!pack.visible)return;
      if(f<0){
        // Keep each parcel fixed on its counter even while the robot turns.
        const yaw=trip.shop?0:PI/2,depth=2.78-.87*feed;
        relative.set(stop.x-(trip.shop?depth:0)-p.x,1.11-rig.position.y,
                     stop.z+(trip.shop?0:depth)-p.z).applyAxisAngle(up,-p.angle);
        pack.position.copy(relative);pack.rotation.y=yaw-p.angle;
        return;
      }
      pack.rotation.y=0;
      const slideIn=smooth((f-.41)/.33);
      const lift=smooth((f-.25)/.16),down=smooth((f-.74)/.14);
      const h=1.11-rig.position.y;
      pack.position.set(-1.91*(1-slideIn),h+(1.59-h)*lift-.3*down,slideIn*slot);
      if(f>=1)return;
      arm.visible=f>.035&&f<.965;
      const reach=smooth((f-.045)/.115),release=smooth((f-.88)/.075);
      const x=-.405+(pack.position.x+.405)*reach*(1-release);
      const z=-.54+(pack.position.z+.54)*reach*(1-release);
      const y=2.04+(pack.position.y+.401-2.04)*smooth((f-.16)/.09)*(1-release);
      extension=smooth(f/.045)*smooth((1-f)/.045);
      rail.scale.x=Math.abs(x+.405)+.09;rail.position.x=(x-.405)/2;
      slide.position.set(x,2.12,(z-.54)/2);slide.scale.z=z+.63;
      wrist.position.set(x,(y+2.12)/2,z);wrist.scale.y=2.12-y;
      grip.position.set(x,y,z);
    });
    mast.scale.y=.3+.7*extension;
    mast.position.y=1.21+.46*mast.scale.y;
  };
}
const up=new T.Vector3(0,1,0);
const materials=[milk,0xc8ecfd,0xe4b676,red,blue,0x157358].map(color=>new T.MeshStandardMaterial({color}));
