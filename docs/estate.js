// Punggol-inspired neighbourhood. The planner's x axis runs east and its y axis north.
import * as T from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { sample, world } from './motion.mjs';

const PI = Math.PI, TAU = 2*PI;
const clamp = T.MathUtils.clamp;
const ivory = 0xfff6df, dark = 0x243c46, teal = 0x007962;
function paint(w,h,draw) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  draw(c.getContext('2d'),w,h);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}
function panel(text,bg,fg='#ffffff',ratio=4) {
  return paint(512,Math.round(512/ratio),(ctx,w,h)=>{
    ctx.fillStyle=bg; ctx.fillRect(0,0,w,h);
    ctx.fillStyle=fg;
    ctx.font='bold '+Math.floor(h*.7)+'px Arial';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(text,w*.5,h*.54,w*.9);
  });
}
function facade(accent,seed) {
  // Recessed windows, louvres, grilles, AC units and drying racks.
  return paint(1536,1024,(ctx,w,h)=>{
    const rect=(x,y,a,b,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,a,b)};
    rect(0,0,w,h,'#fffbec');
    for(let y=0;y<h;y+=128){
      for(let x=0;x<w;x+=128){
        const id = x/128;
        const r=seed();
        const wall=[2,3,8,9].includes(id)?accent:'#f6f2e7';
        rect(x,y,128,128,wall);
        rect(x,y,128,11,'#04264526');
        rect(x+9,y+21,108,77,'#52636c');
        rect(x+10,y+26,105,70,'#b8c9c9');
        for(let p=0;p<4;p++){
          const a=x+13+p*25;
          rect(a,y+28,23,64,r<.17?'#264056':r<.41?'#597888':'#829fac');
          if(seed()<.45) rect(a,y+28,13+Math.round(seed()*8),61,r<.21?'#efd7b4':'#ccd6d7');
          rect(a,y+28,23,8,'#30495b55');
          rect(a,y+66,23,2,'#dde5df');
        }
        rect(x+4,y+96,117,5,'#ffffff');
        rect(x+4,y+101,117,6,'#24364342');
        if(r<.46){
          rect(x+8,y+87,41,29,'#56616a');rect(x+7,y+86,40,27,'#f6f0dd');
          ctx.fillStyle='#73828b';ctx.beginPath();ctx.arc(x+21,y+99,10,0,TAU);ctx.fill();
          for(let n=0;n<5;n++) rect(x+13,y+92+n*3,16,1,'#c9cccc');
        }
        if(r>.76){
          rect(x+10,y+80,105,3,'#53616a');
          for(let n=0;n<3;n++)rect(x+15+n*31,y+81,25,20+seed()*21,['#ffe799','#fc8879','#a6d8d4','#506db5'][Math.floor(seed()*4)]);
        }
        rect(x,y+122,128,6,'#d4d9d2');
      }
    }
  });
}

function district(scene) {
  let state=328;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  // Batch the static street furniture, building components and foliage by shape.
  const base = new T.MeshLambertMaterial();
  const cube = new T.BoxGeometry(), cylinder=new T.CylinderGeometry(1,1,1,10);
  const leaf = new T.DodecahedronGeometry(1,0);
  const batches=new Map(), dummy=new T.Object3D();
  let frame=new T.Matrix4();
  function local(x,z,angle,draw) {
    const before=frame;
    frame=frame.clone().multiply(new T.Matrix4().makeRotationY(angle).setPosition(x,0,z));
    draw();frame=before;
  }
  function piece(geom,x,y,z,w,h,d,color,rx=0,ry=0,rz=0) {
    dummy.position.set(x,y,z); dummy.rotation.set(rx,ry,rz,'YXZ');
    dummy.scale.set(w,h,d);dummy.updateMatrix();
    if(!batches.has(geom)) batches.set(geom,[]);
    batches.get(geom).push([dummy.matrix.clone().premultiply(frame),color]);
  }
  const box=(...args)=>piece(cube,...args);
  const pole=(x,y,z,r,h,col,...a)=>piece(cylinder,x,y,z,r,h,r,col,...a);
  const crown=(...args)=>piece(leaf,...args);
  const plane=new T.PlaneGeometry();
  function sign(tex,x,y,z,w,h,yaw=0,lit=false){
    const mat = lit?new T.MeshLambertMaterial({map:tex}):new T.MeshBasicMaterial({map:tex});
    const m=new T.Mesh(plane,mat);
    m.scale.set(w,h,1);m.position.set(x,y,z);m.rotation.y=yaw;m.applyMatrix4(frame);
    m.receiveShadow=lit;scene.add(m);return m;
  }
  const shades=['#eaa276','#8ec7c7','#eac45c','#b6ce86'];
  const walls=shades.map(a=>facade(a,rand));
  const blue='#194360';
  function block(x,z,angle,id,style=0,floors=15,near=true){
    local(x,z,angle,()=>{
      const high=3*floors, wall=walls[style];
      const tone=new T.Color(shades[style]).getHex();
      box(0,4+high/2,0,44,high,15,ivory);
      for(const side of [-1,1]){
        const face=side*7.54;
        const tex=wall.clone();
        tex.wrapT=T.RepeatWrapping;tex.repeat.y=floors/8;tex.needsUpdate=true;
        sign(tex,0,4+high/2,face,44,high,side>0?0:PI,true);
        box(0,4+high/2,face,4,high,.8,tone);
        // Tall service spines with alternating plaster bands.
        for(const u of [-21.8,-14.65,-7.34,7.34,14.65,21.8])
          box(u,4+high/2,face,.48,high,1,ivory);
        for(let k=0;k<=floors;k++){
          const y=4+k*3;
          box(0,y,face,44,.2,1.08,0xfff9ed);
          if(near)box(0,y+1.35,side*8.01,2.6,.54,.14,0x668087);
        }
        box(side*21.9,4+high/2,0,.65,high,7,tone);
        box(side*22.21,4+high/2,0,.45,high,4.8,ivory);
        if(near) sign(panel(id,'#fff6df',blue,1.5),side*22.5,high-1,0,4.6,3,side*PI/2);
      }
      box(0,high+4.4,0,45,.9,16.6,ivory);
      box(0,high+5.7,0,9,2.8,10,0xe2dfcf);
      box(0,high+7.2,0,10,.38,11,tone);
      box(0,3.82,0,45,.56,16.6,0xf3edde);
      box(0,-.15,0,47,.28,19,0xc6ccc7);
      for(const a of [-20,-15,-10,-5,5,10,15,20]){
        for(const b of [-6,6]){
          box(a,1.8,b,.9,3.6,1.1,ivory);
          box(a,.42,b,1,.84,1.2,tone);
        }
      }
      box(0,1.8,0,6,3.6,11,0x617e81);
      if(!near) return;
      // Lift core, covered drop-off, light fittings and letter boxes.
      for(const a of [-1.27,1.27]){
        box(a,1.16,5.54,1.95,2.32,.15,0x334854);
        for(const s of [-1,1])box(a+s*.423,1.08,5.66,.832,2.16,.08,0xbfcacc);
        box(a,2.55,5.57,.6,.24,.09,dark);
      }
      box(0,3.24,9.3,10,.32,5.4,ivory);
      box(0,3.5,9.3,10.3,.24,5.65,teal);
      for(const s of [-1,1]){
        box(4.23*s,1.57,11.4,.39,3.14,.39,ivory);
        box(2.59*s,3.04,10.4,2.1,.065,.23,0xfffbe0);
      }
      sign(panel('BLK '+id+'   •   LIFT LOBBY',blue,'white',7.7),0,3.42,12.16,6.2,.81);
      sign(panel(id,blue,'#ffffff',1.5),0,8.2,8.32,3.87,2.6);
      box(7.5,1,6,3.6,2,.5,0x526673);
      for(let j=0;j<5;j++)for(let k=0;k<4;k++)box(6.15+j*.67,.54+k*.39,6.3,.63,.34,.1,0xb1c5cd);
      for(let i=-1;i<=1;i++)box(i*1.1,.012,10.9,.97,.03,.75,0xf0af3a);
    });
  }

  box(0,-3.4,0,1100,1,1100,0x7caf66);
  for(const side of [-1,1]){
    box(side*268,-1.55,0,480,2.95,820,0x8fbd69);
    box(side*28,-1.1,0,1,2.1,800,0xb2a694);
  }
  box(0,-1.75,0,55,.23,790,0x36a7b4);
  for(let i=0;i<440;i++)box(rand()*53-26,-1.62,rand()*390-195,rand()*3+.15,.02,.09,rand()<.7?0x80d3d2:0x4ebac5);
  for(const x of [-160,-60,-40,40,60,160]) {
    box(x,-.037,0,5.2,.06,175,0xd9d5c6);
    for(let i=-87;i<88;i+=2)box(x,-.003,i,5.17,.005,.023,0xaca99d);
  }
  for(const x of [-50,50])for(const z of [-20,20])box(x,-.035,z,20,.06,4.4,0xd9d5c6);
  for(const z of [-80,0,80]){
    box(0,-.19,z,341,.38,6.7,0xe2daca);
    for(const side of [-1,1]){
      box(0,.032,z+side*3.28,340,.09,.19,0xf9f3df);
      box(0,.007,z+side*2.94,342,.015,.41,0xc98762);
    }
    for(let x=-170;x<171;x+=2.5)box(x,.003,z,.026,.006,6.45,0xb1aa9d);
    // Bowstring pedestrian bridges over the waterway.
    for(const side of [-1,1]){
      const edge=z+side*3;
      box(0,-.38,edge,62,.65,.5,dark);
      for(const y of [.24,.55,.9,1.2])box(0,y,edge,60,.068,.072,y>1?0xf9e5cc:0x347978);
      for(let i=-30;i<=30;i+=1.5){
        pole(i,.62,edge,.055,1.25,dark);
        if(i===30)continue;
        const arch=t=>.22+5.3*(1-t*t/900);
        const h=arch(i), next=arch(i+1.5);
        box(i+.75,(h+next)/2,edge+side*.36,Math.hypot(1.5,next-h)+.08,.42,.4,z===0?0xd85337:0xfaf9eb,0,0,Math.atan2(next-h,1.5));
        if(h>1.32) pole(i,h/2,edge+side*.36,.035,h,0xd9ebe7);
      }
    }
  }
  for(const s of [-1,1]){
    for(const k of [-1,1]){
      block(s*92,k*39,k<0?0:PI,(s>0?'219':'217')+(k<0?'A':'B'),(s>0?0:2)+(k>0?1:0),s*k>0?16:13);
      for(let i=0;i<3;i++)block(s*(66+i*62),k*(126+rand()*20),k<0?0:PI,''+(240+i),i,12+Math.floor(rand()*10),false);
    }
    for(let j=-2;j<=2;j++)block(s*240,j*62,-s*PI/2,String(250+j),j+2===4?1:j+2,14+j*2,false);
  }
  block(-177,0,PI/2,'218A',1,16);
  block(177,0,-PI/2,'218B',0,15);
  block(177,80,-PI/2,'220C',2,17);
  block(-177,80,PI/2,'220A',2,14);
  for(const s of [-1,1])block(177*s,-80,-s*PI/2,s>0?'216B':'216A',3,18);

  function shop(x,z,rot,title,col){
    local(x,z,rot,()=>{
      box(0,2,0,19,4,8,ivory);
      box(0,4.15,0,19.5,.4,8.7,0xf9e6cc);
      box(0,1.53,4,18.2,3,.15,dark);
      for(let i=-5;i<=5;i++)box(i*1.63,1.53,4.08,1.53,2.75,.08,i%2?0x75979d:0x5a828a);
      for(let i=-12;i<=12;i++)box(i*.74,2.92,4.8,.745,.17,1.61,i%2?col:ivory,.24);
      sign(panel(title,'#006453','#ffffff',7),0,3.67,4.12,8.7,1.22);
      for(const side of [-1,1])sign(panel(title,'#006453','white',6),9.52*side,2.45,0,7.4,1.27,side*PI/2);
      for(const u of [-6,-4,4,6]){
        box(u,.58,5,1.9,1.16,1,0xba8253);
        for(let j=0;j<10;j++)crown(u+rand()*1.6-.8,1.24,4.67+rand()*.7,.18,.16,.18,u>0?0xf99a26:0x7fc742);
      }
      box(0,-.07,5.8,20,.14,4.3,0xcdc6b9);
    });
  }
  shop(120,-10,0,'WATERWAY   MARKET',0xe54b37);
  shop(-120,10,PI,'FRESH   GROCER',teal);
  shop(-120,90,PI,'PARCEL   POINT',0x7257a6);
  function tree(x,z,scale,palm=false){
    const h=(palm?6.3:4.8)*scale;
    pole(x,h/2,z,.19*scale,h,0x7c6448);
    if(palm){
      for(let i=0;i<10;i++){
        const a=i*TAU/10, tilt=i%2?.48:.13;
        for(let k=0;k<3;k++){
          const r=scale*(k+.54), y=h+scale*(tilt*(k+1)-.38*k*k);
          crown(x+Math.sin(a)*r,y,z+Math.cos(a)*r,scale*(.68-.12*k),.18*scale,scale*.94,i%2?0x428556:0x679b43,.52*k-tilt,a);
        }
      }
    }else{
      for(let i=0;i<6;i++){
        const a=i*TAU/6, r=i===0?0:scale*1.7;
        crown(x+Math.cos(a)*r,h+scale*(i===0?2:rand()),z+Math.sin(a)*r,scale*2.4,scale*2,scale*2.1,
          [0x6fa53d,0x528b43,0x75ab51,0x3e804d,0x599344,0x639f50][i],.1,a);
      }
    }
  }
  function shelter(x,z,rotation,sections){
    local(x,z,rotation,()=>{
      for(let k=0;k<=sections;k++)for(const s of [-1,1]){
        box(5*k,1.46,s*1.55,.16,2.92,.16,0xf6eee1);
        box(5*k,.34,s*1.55,.28,.68,.28,0x527978);
      }
      for(const s of [-1,1]){
        box(2.5*sections,3.13,s*1.02,sections*5+.9,.18,2.18,0x49988c,s*.225);
        box(2.5*sections,2.87,s*2.08,sections*5+1,.22,.13,ivory);
      }
      for(let k=0;k<=sections;k++)box(k*5,2.83,0,.16,.17,3.6,ivory);
      box(sections*2.5,-.052,0,sections*5+.8,.14,4,0xe1dace);
    });
  }
  for(const s of [-1,1]){
    for(const k of [-1,1]){
      shelter(s*92,k*6,-k*PI/2,4);
      box(s*92,-.065,k*4.5,4,.13,3.2,0xe1dace);
      // Playground with climbing hoops and a slide below the blocks.
      local(s*135,k*34,0,()=>{
        pole(0,-.02,0,10,.1,0xde9b78);
        pole(1,0,0,7,.1,0x54aba3);
        for(const a of [-1,1])for(const b of [-1,1])
          pole(a,1.36,b,.091,2.72,0x267b94);
        box(0,1.41,0,2.4,.22,2.4,0xffc03a);
        for(const a of [-1,1]){
          box(a*.64,3,0,1.62,.16,2.92,0xe85036,0,0,-a*.45);
          box(a*.68,.78,2.8,.12,.25,3.97,0xfb8538,.38);
          pole(a*.7,.88,-1.33,.055,1.74,0x347a80);
        }
        box(0,.71,2.8,1.34,.11,3.97,0xf6d64d,.38);
        for(let n=1;n<=5;n++)box(0,n*.27,-1.33,1.4,.09,.22,0xf4b838);
        for(let n=0;n<5;n++){
          const h=.82+n*.28;
          for(const side of [-1,1])pole(-4+n*.55,h/2,side*.65,.058,h,0xc55229);
          box(-4+n*.55,h,0,.13,.11,1.39,0xeabd2a);
        }
      });
      for(let j=0;j<6;j++){
        tree(s*(112+j*6),k*(18+rand()*5),.75+rand()*.34);
        tree(s*(66+j*8),k*(89+rand()*2),.7+rand()*.45);
      }
      shelter(s>0?70:-140,k*68,0,14);
      for(const x of [34,68,78,101,136,149]){
        for(const z of [8,54])tree(s*x,k*z,.86+rand()*.46,x===34||x===78||x===149);
      }
      for(let i=0;i<25;i++)tree(s*(35+rand()*147),k*(90+rand()*20),.8+rand()*.8);
      for(const x of [44,72,108,145]){
        const z=k*4.1;
        pole(s*x,2.3,z,.079,4.6,0x39565d);
        pole(s*x,4.61,z,.46,.18,0x264e58);
        pole(s*x,4.47,z,.35,.14,0xfff7bb);
        for(let i=-3;i<=3;i++){
          crown(s*x+i*.88,.38,k*5.8,.9,.59,.72,rand()<.5?0x67a641:0x44843a);
          if(i%2===0)crown(s*x+i*.88,.88,k*5.6,.32,.18,.36,0xe86f97);
        }
      }
      for(const x of [52,103,132]){
        for(let i=-1;i<=1;i++)box(s*x,.56,k*(3.96+.17*i),2.65,.1,.15,0x9c6642);
        for(const a of [-1,1])box(s*x+a,.26,k*4,.14,.52,.5,dark);
      }
      for(let i=0;i<7;i++){
        tree(s*(48+rand()*102),k*74,.77+rand()*.3,i%2===0);
      }
    }
    for(let i=-120;i<121;i+=12){
      if(Math.abs(i)<7||Math.abs(Math.abs(i)-80)<7)continue;
      tree(s*33,i,.75+rand()*.3,true);
    }
  }
  for(const side of [-1,1]){
    const p=side*151, q=side*4.35;
    pole(p,1.37,q,.069,2.74,dark);
    for(const rot of [PI/2,-PI/2]){
      sign(panel('PUNGGOL   WALK','#126853','white',5.3),p+Math.sin(rot)*.08,2.45,q,3.8,.72,rot);
      sign(panel(side===1?'218B   /   220C':'218A   /   220A',blue,'white',5.6),p+Math.sin(rot)*.08,1.75,q,3.25,.58,rot);
    }
  }
  // Elevated light rail north of the estate.
  box(0,8,-109,465,1.3,5.4,0xaaaead);
  for(let x=-210;x<=210;x+=26)box(x,4,-109,2.1,8,3.6,0xc2c2bf);
  for(let i=0;i<3;i++){
    box(7+i*12,10.4,-109,11.8,3.3,3.2,ivory);
    box(7+i*12,10.54,-109,11.9,1.31,3.24,dark);
    box(7+i*12,9.63,-109,11.9,.45,3.26,teal);
    for(let j=0;j<6;j++)box(2+j*2+i*12,10.6,-109,.23,1.31,3.27,ivory);
  }
  for(const [geom,items] of batches){
    const mesh = new T.InstancedMesh(geom,base,items.length);
    items.forEach(([matrix,col],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(col))});
    mesh.castShadow=true;mesh.receiveShadow=true;
    scene.add(mesh);
  }
  const gate=new T.Group();
  for(const side of [-1,1]){
    const obj=new T.Mesh(new T.BoxGeometry(.3,1.2,5.6),new T.MeshStandardMaterial({color:0xff862b}));
    obj.position.set(side*2,.65,0);gate.add(obj);
    const label=sign(panel('BRIDGE CLOSED','#b32810','white',6),side*2.17,1.03,0,4.9,.86,side*PI/2);
    gate.add(label);
  }
  scene.add(gate);
  return gate;
}

function robot(t) {
  const rig=new T.Group(), parcel=new T.Group(), wheels=[];
  const cache=new Map();
  function part(parent,geo,color,x,y,z){
    if(!cache.has(color))cache.set(color,new T.MeshStandardMaterial({color,roughness:.62}));
    const m=new T.Mesh(geo,cache.get(color));m.position.set(x,y,z);parent.add(m);return m;
  }
  const box=(x,y,z,w,h,d,c,r=.035,parent=rig)=>part(parent,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z);
  const disc=(parent,x,y,z,r,h,col)=>part(parent,new T.CylinderGeometry(r,r,h,18),col,x,y,z);
  const white=0xfaf6e5, rubber=0x162535, paintColor=t.color;
  const ground=new T.Mesh(new T.PlaneGeometry(2.15,2.8),new T.MeshBasicMaterial({
    map:paint(128,128,ctx=>{
      const grad=ctx.createRadialGradient(64,64,15,64,64,63);
      grad.addColorStop(0,'#151619ba');grad.addColorStop(1,'#15161900');
      ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
    }),transparent:true,depthWrite:false}));
  ground.rotation.x=-PI/2;ground.position.y=.046;rig.add(ground);
  box(0,.39,0,.96,.38,1.53,rubber,.14);
  box(0,.79,0,1.04,.78,1.42,white,.19);
  box(0,1.05,0,1.075,.29,1.46,paintColor,.11);
  box(0,1.2,0,1.01,.1,1.39,white);
  box(0,1.26,0,.86,.06,1.19,rubber);
  for(const side of [-1,1]){
    for(const z of [-.54,0,.54]){
      const wheel=new T.Group();wheel.position.set(side*.49,.235,z);rig.add(wheel);wheels.push(wheel);
      disc(wheel,0,0,0,.23,.18,rubber).rotation.z=PI/2;
      disc(wheel,side*.096,0,0,.144,.025,white).rotation.z=PI/2;
      disc(wheel,side*.113,0,0,.089,.023,paintColor).rotation.z=PI/2;
      box(side*.128,0,0,.02,.025,.135,rubber,.006,wheel);
    }
    box(0,.74,side*.7,.87,.35,.085,rubber,.08);
    for(const a of [-1,1])box(.31*a,.76,side*.751,.063,.129,.04,side===1?0x64fff2:0xff6046,.018);
    const label=new T.Mesh(new T.PlaneGeometry(.42,.23),new T.MeshBasicMaterial({map:panel(t.name,'#122131','#ffffff',1.8)}));
    label.position.set(0,.745,side*.753);label.rotation.y=side>0?0:PI;rig.add(label);
    const stripe=new T.Mesh(new T.PlaneGeometry(.85,.19),new T.MeshBasicMaterial({map:panel('PARCELWORKS',paintColor,'#ffffff',4.6)}));
    stripe.position.set(side*.541,1.04,0);stripe.rotation.y=side*PI/2;rig.add(stripe);
  }
  disc(rig,-.44,1.48,.55,.022,.62,rubber);
  disc(rig,-.44,1.81,.55,.064,.12,0xffae13);
  rig.add(parcel);
  if(t.name==='A1'){
    box(0,1.47,0,.76,.38,.89,0xc99053,.02,parcel);
    box(0,1.47,0,.14,.39,.9,0xe6c183,.01,parcel);
  }else if(t.name==='C3'){
    box(0,1.46,0,.78,.4,1.04,0xdaf4fb,.06,parcel);
    box(0,1.7,0,.84,.1,1.08,paintColor,.04,parcel);
  }else{
    for(const z of [-.27,.27]){
      box(0,1.48,z,.73,.42,.48,0xc69254,.016,parcel);
      for(const x of [-.24,.24]){
        const handle=part(parcel,new T.TorusGeometry(.103,.023,6,14,PI),0xf1cc89,x,1.69,z);
        handle.rotation.y=PI/2;
      }
    }
    box(.15,1.72,.29,.18,.37,.18,0xece9d6,.01,parcel);
    for(let k=0;k<6;k++){
      const p=part(parcel,new T.DodecahedronGeometry(.15),k%2?0x68a72e:0x36803f,-.07,1.77,-.24);
      p.scale.set(.5,1.48,.48);p.rotation.z=(k-2.5)*.44;
    }
  }
  return {rig,parcel,wheels};
}

// There is no second simulation. The timeline drives every object, including during scrubs.
export function mountEstate(canvas, initialRun, onLost) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio||1));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(56,1,.08,820);
  scene.background=new T.Color(0xa7daf8);scene.fog=new T.FogExp2(0xd7e8ee,.0056);
  const sky=new T.Mesh(new T.SphereGeometry(650,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 p;
      void main(){
        float h=clamp(normalize(p).y,0.,1.);
        gl_FragColor=vec4(mix(vec3(.88,.94,1.),vec3(.09,.50,.92),pow(h,.45)),1.);
        #include <colorspace_fragment>
      }`
  }));
  scene.add(sky);
  scene.add(new T.HemisphereLight(0xf2f7ff,0xf2d5ba,1.82));
  const sun=new T.DirectionalLight(0xfff3d6,2.04);
  sun.position.set(105,212,90);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-205,right:205,top:205,bottom:-205,near:10,far:560});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00023;sun.shadow.normalBias=.07;
  scene.add(sun);
  const gate=district(scene);
  const actors=initialRun.trips.map(robot);
  for(const actor of actors)scene.add(actor.rig);
  const locator=new T.Mesh(new T.RingGeometry(.7,1,40),new T.MeshBasicMaterial({depthTest:false,depthWrite:false,transparent:true}));
  locator.rotation.x=-PI/2;locator.renderOrder=5;scene.add(locator);
  const routeMat=new T.MeshBasicMaterial({color:0xf08a34});
  const route=new T.InstancedMesh(new T.BoxGeometry(.16,.016,.66),routeMat,512);
  route.frustumCulled=false;scene.add(route);
  let run=initialRun, t=0, active='B2', mode='street', trailKey, enabled=true;
  let azimuth=.22, elevation=.33, zoom=1, drag;
  function trail(trip){
    let n=0;
    const transform=new T.Object3D();
    for(let i=1;i<trip.path.length;i++){
      const [x,z]=world(trip.path[i-1]), [u,v]=world(trip.path[i]);
      if(x===u && v===z)continue;
      for(let j=0;j<10;j++){
        transform.position.set(x+(u-x)*(j+.5)/10,.048,z+(v-z)*(j+.5)/10);
        transform.rotation.y=x===u?0:PI/2;
        transform.updateMatrix();
        route.setMatrixAt(n++,transform.matrix);
      }
    }
    route.count=n;route.instanceMatrix.needsUpdate=true;
    routeMat.color.set(trip.color);
  }
  function render(){
    if(!enabled || !canvas.clientWidth)return;
    const selected=run.trips.find(trip=>trip.name===active);
    if(trailKey!==selected){trail(selected);trailKey=selected}
    gate.visible=run.closed;
    let target;
    run.trips.forEach((trip,i)=>{
      const p=sample(trip,t);
      const {rig,parcel,wheels}=actors[i];
      rig.position.set(p.x,.018,p.z);rig.rotation.y=p.angle;
      parcel.visible=p.loaded;
      for(const wheel of wheels)wheel.rotation.x=p.distance/.23;
      if(trip===selected)target=p;
    });
    const {x,z,angle}=target;
    const a=angle+azimuth;
    // Orbit close to the robot at street height. The overhead view clears the roofs.
    locator.visible=mode==='above';
    locator.material.color.set(selected.color);
    locator.position.set(x,1,z);
    locator.scale.setScalar(3.5*zoom);
    if(mode==='above'){
      const high=clamp(85*zoom,73,160);
      camera.position.set(x+Math.sin(azimuth)*high*.11,high,z+Math.cos(azimuth)*high*.11);
      camera.lookAt(x,0,z);
    }else{
      // When orbiting sideways on a bridge, raise the eye above the rail.
      // Keep the default chase distance constant at both bridge ends.
      const nearBridge=1-T.MathUtils.smoothstep(Math.abs(x),30,37);
      const sideView=T.MathUtils.smoothstep(Math.abs(Math.cos(a)),.45,.91);
      const pitch=Math.max(elevation,nearBridge*sideView*.78);
      const radius=4.9;
      camera.position.set(x-Math.sin(a)*radius*Math.cos(pitch),
        .82+radius*Math.sin(pitch),z-Math.cos(a)*radius*Math.cos(pitch));
      const lead=1.7*Math.cos(pitch);
      camera.lookAt(x+lead*Math.sin(a),1.18,z+lead*Math.cos(a));
    }
    sky.position.copy(camera.position);
    renderer.render(scene,camera);
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);render();
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();enabled=false;onLost()});
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,azimuth,elevation,zoom};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    azimuth=drag.azimuth-(e.clientX-drag.x)*.009;
    if(mode==='street')elevation=clamp(drag.elevation+(e.clientY-drag.y)*.006,.14,1.32);
    else zoom=clamp(drag.zoom+(e.clientY-drag.y)*.005,.88,1.88);
    render();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null});
  resize();
  return {
    draw(value,next){run=next;t=value;render()},
    focus(name,style){
      mode=style;active=name;azimuth=mode==='street' ? .22 : 0;elevation=.33;zoom=1;
      render();
    },
    show(visible){enabled=visible;if(visible)resize()},
  };
}
