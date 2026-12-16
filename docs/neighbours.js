import * as T from './vendor/three.module.min.js';
import {lanesFor,traffic,trafficLight} from './street.mjs?v=8';
import {walkerPose} from './motion.mjs?v=10';

const PI=Math.PI, tau=2*PI;
const ink=0x183141, cream=0xfff7e6;
const shirts=[0xe75737,0x158f86,0xf6ac2e,0x5550a4,0x249dcc,0xdd527a,0xffffff,0x42814e,0x8f93d7];
const skin=[0xe8a674,0x9d5f42,0xefb886,0x81452c,0xca8154];
const paint=[0xf8f6ee,0x277491,0xedb222,0xd35036,0x324954,0x90b3b6,0xf1e7d8];

export function neighbourhood(scene,geo,panel){
  const lanes=lanesFor(geo);
  const groups=[];
  const lambert=new T.MeshLambertMaterial();
  // Instance each primitive once per frame, including articulated limbs and wheels.
  const shape=new T.Object3D(),frame=new T.Object3D(),rgb=new T.Color();
  function batch(geometry,count,mat=lambert){
    const mesh=new T.InstancedMesh(geometry,mat,count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.receiveShadow=mat===lambert;
    groups.push(mesh);scene.add(mesh);
    return (x,y,z,w,h,d,color,rx=0,ry=0,rz=0)=>{
      shape.position.set(x,y,z);shape.scale.set(w,h,d);
      shape.rotation.set(rx,ry,rz,'YXZ');shape.updateMatrix();
      mesh.setMatrixAt(mesh.count,shape.matrix.premultiply(frame.matrix));
      mesh.setColorAt(mesh.count++,rgb.set(color));
    };
  }
  const box=batch(new T.BoxGeometry(),4096);
  const oval=batch(new T.SphereGeometry(.5,10,8),1280);
  const wheel=batch(new T.CylinderGeometry(.5,.5,1,14),1024);
  const shadow=batch(new T.CircleGeometry(.5,18),192,new T.MeshBasicMaterial({
    color:0x212327,transparent:true,opacity:.22,depthWrite:false
  }));
  const display=batch(new T.PlaneGeometry(),64,new T.MeshBasicMaterial({
    map:panel('GEYLANG BAHRU','#101f27','#ffca4a',6)
  }));
  const lamp=batch(new T.BoxGeometry(),256,new T.MeshBasicMaterial());
  function at(x,y,z,yaw,scale=1){
    frame.position.set(x,y,z);frame.rotation.y=yaw;
    frame.scale.setScalar(scale);frame.updateMatrix();
  }
  function limb(x,y,z,ey,ez,r,c){
    const dy=ey-y,dz=ez-z;
    oval(x,(y+ey)/2,(z+ez)/2,r,Math.hypot(dy,dz)+.073,r,c,Math.atan2(dz,dy));
  }
  function walker(w,t){
    const p=walkerPose(w,t);
    person(p,w.id,w.once);
  }
  function person(p,i,extra){
    const top=extra?0xffb01f:shirts[i%shirts.length],tone=skin[i%skin.length];
    const bottom=[0x354259,0x36607a,0x423b3a,0x8e755a][i%4];
    const hair=[0x30251d,0x47302a,0x201c1b,0x665346,0xc4bca8][i%5];
    const scale=.91+(i*7%11)*.013;
    const stride=p.stride/(1.22*scale),swing=p.walking;
    const hip=.845-.033*Math.cos(stride*tau*2)*swing;
    const bob=hip-.845;
    at(p.x,.015,p.z,p.angle,scale);
    shadow(0,.008,0,.7,.54,1,cream,-PI/2);
    oval(0,hip+.24,0,.46,.65,.31,top,.07);
    oval(0,hip,0,.39,.22,.285,bottom);
    oval(0,1.41+bob,.035,.15,.19,.146,tone);
    oval(0,1.59+bob,.04,.318,.38,.305,tone);
    oval(0,1.67+bob,-.004,.343,.277,.34,hair);
    oval(.068,1.73+bob,.114,.21,.102,.14,hair,0,0,-.2);
    if(i%3===1)oval(0,1.43+bob,-.117,.19,.39,.14,hair,-.25);
    if(extra||i%6===0){
      oval(0,1.743+bob,.02,.37,.18,.366,top);
      oval(0,1.71+bob,.209,.31,.035,.25,top);
    }
    if(i%4===2)box(0,1.117+bob,-.188,.35,.43,.18,0x945334,.1);
    for(const side of [-1,1]){
      oval(.064*side,1.594+bob,.181,.026,.041,.022,ink);
      // A planted foot moves backwards in body space at exactly walking speed.
      const phase=(stride+(side>0?.5:0))%1;
      const f=Math.max(0,2*phase-1);
      const footZ=(phase<.5?.305-1.22*phase:.61*f*f*(3-2*f)-.305)*swing;
      const footY=.106+.155*Math.sin(PI*f)*swing;
      const dy=hip-footY, len=Math.hypot(dy,footZ);
      const bend=Math.sqrt(Math.max(0,.419**2-(len/2)**2))/len;
      const kneeY=(hip+footY)/2+footZ*bend,kneeZ=footZ/2+dy*bend;
      const x=side*.105;
      limb(x,hip,0,kneeY,kneeZ,.171,bottom);
      limb(x,kneeY,kneeZ,footY,footZ,.135,i%3?bottom:tone);
      oval(x,footY-.036,footZ+.042,.16,.135,.294,i%3?cream:ink);
      const arm=side*.238,hand=-footZ*.78;
      limb(arm,1.305+bob,0,1.054+bob,hand*.63,.148,top);
      limb(arm,1.055+bob,hand*.63,.826+bob,.067+hand,.093,tone);
      oval(arm,.804+bob,.074+hand,.096,.127,.097,tone);
      if((extra||i%3===0) && side>0){
        box(.302,.546+bob,.067+hand,.145,.354,.323,0xeec38f);
        for(const edge of [-1,1])box(.293,.751+bob,.067+hand+edge*.09,.021,.143,.024,0x935e3a);
        oval(.31,.74+bob,hand,.107,.16,.15,0x528141);
      }
    }
  }
  function vehicle(car){
    const {x,z,angle,bus,travelled}=car;
    const color=bus?0x98ce39:paint[car.color];
    const d=bus?11.8:4.36,w=bus?2.47:1.83,r=bus?.47:.316;
    const approach=Math.max(Math.abs(x-95),Math.abs(z-111));
    at(x,-.045+.09*T.MathUtils.clamp((28-approach)/6,0,1),z,angle);
    shadow(0,.018,0,w*1.26,d*1.24,1,cream,-PI/2);
    if(bus){
      box(0,1.14,0,w,1.54,d,color);
      box(0,2.28,0,w+.01,1.37,d+.014,ink);
      box(0,3,0,w,.245,d,0xf1f3df);
      box(0,3.21,-.74,1.98,.22,6.4,0xd7d9ce);
      box(0,1.375,0,w+.026,.103,d+.038,cream);
      for(let j=-5;j<=5;j++)box(0,2.232,j*1.03,w+.034,1.18,.062,0x47737d);
      for(const j of [-.32,4.68]){
        box(1.242,1.53,j,.045,2.76,1.48,ink);
        box(1.27,1.48,j,.028,2.59,.056,0xb5d7d6);
      }
      for(const s of [-1,1]){
        display(0,2.74,s*5.92,2.23,.358,1,0xffffff,0,s<0?PI:0);
        box(0,1.374,s*5.921,2.28,.58,.035,ink);
        box(s*1.34,2.39,5.8,.194,.352,.24,ink);
      }
    }else{
      box(0,.64,0,w,.77,d,color);
      box(0,1.14,-.17,1.646,.56,2.55,ink);
      box(0,1.447,-.17,1.67,.124,2.5,color);
      box(0,1.147,1.157,1.59,.695,.148,ink,-.48);
      box(0,1.144,-1.53,1.56,.62,.155,ink,.5);
      box(0,1.198,-.275,1.667,.45,.095,color);
      for(const s of [-1,1])box(s*.961,1.092,.862,.178,.13,.18,color);
    }
    for(const s of [-1,1]){
      lamp(s*w*.365,.774,d/2+.019,w*.216,.171,.054,0xfff7cc);
      lamp(s*w*.365,.771,-d/2-.019,w*.17,.17,.056,car.braking?0xff3925:0x9a2327);
      for(const q of [-1,1]){
        const axle=q*d*.3;
        wheel(s*w*.486,r,axle,2*r,.179,2*r,0x182028,0,0,PI/2);
        wheel(s*(w*.486+.094),r,axle,1.2*r,.027,1.2*r,0xb0bac0,0,0,PI/2);
        box(s*(w*.486+.112),r,axle,.017,r*.928,r*.167,0x5d7078,travelled/r);
      }
    }
    box(0,.527,-d/2-.025,.47,.129,.053,0xffc647);
  }
  function signals(t){
    for(const [i,lane] of lanes.entries()){
      const state=trafficLight(lane,t);
      const [x,z]=[[73,99],[117,124],[108,89],[82,133]][i];
      at(x,-.045,z,[ -PI/2,PI/2,PI,0 ][i]);
      box(0,1.79,0,.107,3.6,.107,0x354644);
      box(0,3.86,0,.61,1.61,.4,ink);
      ['red','amber','green'].forEach((c,k)=>{
        oval(0,4.37-.5*k,.202,.367,.367,.16,state===c?[0xff3521,0xffad19,0x1cff90][k]:0x394951);
      });
    }
  }
  return (t,run)=>{
    for(const g of groups)g.count=0;
    for(const w of run.walkers)walker(w,run.fraction);
    // Background patrons stay entirely inside the hall, separate from the
    // pavement crowd sensed by the delivery controller.
    for(let i=0;i<6;i++){
      const distance=t*(.8+.06*i)+i*11;
      const phase=distance%76;
      const z=-31+Math.min(phase,76-phase);
      person({x:i%2?.54:-.97,z,angle:phase>38?PI:0,stride:distance,walking:1},i+43,false);
    }
    for(const car of traffic(lanes,t))vehicle(car);
    for(const [i,z] of geo.market.parking.entries()){
      if(i===2||i===10)continue;
      vehicle({x:25.56,z,angle:i%3?PI/2:-PI/2,color:[0,4,1,5,3,4,0,1,4,3,5,0,4][i],travelled:0});
    }
    signals(t);
    for(const g of groups){
      g.instanceMatrix.needsUpdate=true;
      if(g.instanceColor)g.instanceColor.needsUpdate=true;
    }
  };
}
