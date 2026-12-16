// Georeferenced district in local metres. Geometry © OpenStreetMap contributors, ODbL.
import {buildMarket} from './market.js?v=9';
import {neighbourhood} from './neighbours.js?v=9';
import * as T from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { sample, world, passing } from './motion.mjs?v=9';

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

function district(scene,geo) {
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
  // One footprint source for the north-up SVG and this metre-scale district.
  const features=geo.features;
  const shaded=['#77b0d1','#81bbb8','#f0c598','#94b6c6'].map(color=>{
    const map=facade(color,rand);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    return map;
  });

  function segment([x,z],[u,v],build){
    const len=Math.hypot(u-x,v-z);
    if(len>.01)local((x+u)/2,(z+v)/2,Math.atan2(z-v,u-x),()=>build(len));
  }
  function edges(p,draw){
    for(let i=1;i<p.length;i++)segment(p[i-1],p[i],draw);
  }
  box(0,-.32,0,1100,.4,1100,0x9fbe78);
  box(-1,-.105,-11,154,.045,197,0xe4dbcb);
  box(-100,-.105,52,52,.045,74,0xe4dbcb);
  // Kerb lines, service drives and the divided arterial roads.
  for(const {kind,p} of features){
    if(!['drive','road','walk'].includes(kind))continue;
    const road=kind==='road',walk=kind==='walk',w=road?10.4:walk?2.3:5.1;
    edges(p,len=>{
      const y=walk?-.053:road?-.07:-.08;
      box(0,y,0,len+.15,.03,w,walk?0xe2daca:road?0x54616a:0x90948c);
      for(const side of [-1,1]){
        if(road){
          box(0,y+.018,side*4.9,len,.005,.13,0xffc742);
          box(0,y+.018,side*4.64,len,.005,.1,0xffc742);
          for(let j=1;j<len;j+=5)box(j-len/2,y+.018,side*1.65,1.8,.006,.1,ivory);
        }
        if(!walk)box(0,y+.035,side*w/2,len,.09,.18,0xdbd8d1);
      }
    });
  }
  // The grid's docking bays and last few metres to the shops are simulated.
  for(const [a,b] of geo.tracks)segment(a,b,len=>{
    box(0,-.035,0,len+3.5,.07,3.7,0xd7cebc);
    for(let j=0;j<len;j+=1.5)box(j-len/2,.002,0,.017,.003,3.68,0xb9b4a8);
    for(const s of [-1,1])box(0,.004,s*1.72,len,.008,.19,0xbda893);
  });
  for(const z of [-39,-33,-27])box(-59,-.036,z,4.7,.07,3,0xc5bcab);
  // Stitch exterior faces into a few textured meshes, with UVs in storeys.
  const groups=new Map();
  function surface(key,vertices,uvs){
    if(!groups.has(key))groups.set(key,{xyz:[],uv:[]});
    const g=groups.get(key);
    g.xyz.push(...vertices);g.uv.push(...uvs);
  }
  function roof(p,h,key){
    const outline=p.slice(0,-1).map(([x,z])=>new T.Vector2(x,z));
    for(const tri of T.ShapeUtils.triangulateShape(outline,[])){
      const xyz=tri.flatMap(i=>[outline[i].x,h,outline[i].y]);
      surface(key,xyz,[0,0,1,0,0,1]);
    }
  }
  const colors={ground:0x60737b,roof:0xeee8d7,shelter:0x679aa4};
  const shopNames=['KOPI  •  TEH','FRESH FRUIT','BAKERY','PROVISION SHOP','NOODLES','KAYA TOAST'];
  const shopColors=['#19716a','#9d392c','#ca6c31','#275684','#aa4937','#407c63'];
  const shops=shopNames.map((n,i)=>panel(n,shopColors[i],'#fff7df',7));
  function stalls(x,z,yaw,len){
    local(x,z,yaw,()=>{
      const count=Math.floor(len/5.5), span=len/count;
      for(let k=0;k<count;k++){
        const u=-len/2+(k+.5)*span;
        const idx=Math.floor(rand()*shops.length);
        box(u,1.55,0,span-.18,3.1,.2,0x243940);
        box(u,1.65,.13,span-.5,2.5,.12,0x49676b);
        box(u,2.91,.36,span,.74,.52,0xfdf9ed);
        sign(shops[idx],u,2.91,.63,span-.14,.63);
        box(u,2.47,.43,span-.48,.05,.16,0xfff4bc);
        box(u+span/2,1.84,.29,.25,3.68,.64,ivory);
        box(u,3.42,.67,span+.03,.13,1.42,0x4285ab,.11);
        if(k%3===1){
          for(let j=-6;j<=6;j++)box(u+j*.35,1.31,.28,.32,2.29,.045,0x79909a);
          continue;
        }
        box(u,.51,.57,span*.68,1.02,.86,0xcdb191);
        box(u,1.06,.57,span*.72,.08,.92,0xf6e9d5);
        for(let j=0;j<4;j++){
          const a=u+(j-1.5)*.83;
          box(a,1.17,.55,.78,.14,.62,0x8b633c);
          for(let m=-1;m<=1;m++)crown(a+m*.21,1.31,.63,.135,.135,.16,
            [0xffb435,0xdf5930,0x8db443,0xecc451][j]);
        }
        for(let j=0;j<3;j++)box(u,1.38+.32*j,.25,span*.65,.05,.25,0xc6c3a8);
      }
    });
  }
  for(const f of features.filter(w=>w.kind==='block')){
    const {p,number:id}=f;
    if(id==='69')continue;
    if(f.shelter){
      roof(p,4.1,'shelter');
      if(f.id===930113511){
        // Amphitheatre beside Blocks 67 and 69.
        pole(-41,.02,-33,11.9,.12,0xc4ac91);
        for(let tier=0;tier<4;tier++){
          for(let j=-5;j<=5;j++){
            const a=j*.24,r=6.5+tier;
            box(-41+r*Math.sin(a),.21+tier*.14,-33+r*Math.cos(a),1.52,.38+tier*.28,.87,
              tier%2?0xd5b18b:0xece6cc,0,a);
          }
        }
        for(let j=0;j<12;j++){
          const a=j*TAU/12;
          pole(-41+11.45*Math.sin(a),2,-33+11.45*Math.cos(a),.17,4,ivory);
          box(-41+5.9*Math.sin(a),4,-33+5.9*Math.cos(a),.18,.18,11.9,ivory,0,a);
        }
        pole(-41,4.21,-33,6,.28,0x54858a);
        pole(-41,4.51,-33,3.7,.33,0xf4e7cf);
      }else edges(p,len=>pole(-len/2,2,0,.14,4,ivory));
      continue;
    }
    const levels=Number(f.floors)||({'66':5,'70':4,'70A':2,'60':18,'59C':18}[id]||2);
    const h=3.65+3*(levels-1);
    const style=['66','67','68'].includes(id)?0:f.id%4;
    roof(p,h,'roof');
    for(let k=1;k<p.length;k++){
      const [x,z]=p[k-1],[u,v]=p[k],length=Math.hypot(u-x,v-z);
      const quad=(a,b)=>[x,a,z,u,a,v,u,b,v,x,a,z,u,b,v,x,b,z];
      surface('ground',quad(-.15,3.65),Array(12).fill(0));
      const s=length/39,t=(levels-1)/8;
      if(t)surface(style,quad(3.65,h),[0,0,s,0,s,t,0,0,s,t,0,t]);
      segment(p[k-1],p[k],len=>{
        box(0,h+.11,0,len+.18,.28,.26,ivory);
        box(0,3.66,0,len,.19,.54,ivory);
        if(len>6){
          for(let j=0;j<len;j+=4.6)box(j-len/2,1.78,0,.37,3.8,.54,ivory);
          if(['66','67','68','71'].includes(id)){
            for(let i=1;i<levels;i++){
              box(0,3.68+3*i,0,len,.17,.6,0xf6f6eb);
              box(0,3.43+3*i,0,len,.25,.27,0x599bc3);
            }
          }
        }
      });
    }
  }
  for(const [key,g] of groups){
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(g.xyz,3));
    mesh.setAttribute('uv',new T.Float32BufferAttribute(g.uv,2));
    mesh.computeVertexNormals();
    const obj=new T.Mesh(mesh,new T.MeshLambertMaterial({side:T.DoubleSide,
      ...(typeof key==='number'?{map:shaded[key]}:{color:colors[key]})}));
    obj.receiveShadow=true;obj.castShadow=true;scene.add(obj);
  }
  for(const [x,z,rot,w] of [[-53,-6.56,PI,43],[-31,29,PI/2,68],[-61.2,-64,PI/2,32],
    [-1,-53.61,0,42],[-9.8,-81,PI/2,23],[7,42.12,PI,58],[38.6,62,PI/2,33]]){
    stalls(x,z,rot,w);
  }
  for(const [id,x,z,yaw] of [['66',-43,-6.72,PI],['66',-30.7,12,PI/2],
    ['68',12,-53.36,0],['67',-60.86,-37,PI/2],['71',-10,41.94,PI],['70',36.65,-19,-PI/2]]){
    sign(panel(id,'#155986','white',1.25),x,5.18,z,3.58,2.68,yaw);
  }
  // Two shop units left open at the dispatch bays along Block 67.
  sign(panel('67   •   KALLANG BAHRU','#075967','#ffffff',7),-60.81,3.12,-32,6.1,.78,PI/2);
  buildMarket(geo.market,{box,pole,crown,local,sign,paint,panel});
  // Pave the planner's passing bays and keep canopy columns outside them.
  for(const [x,z,u,v,signs] of geo.bays)segment([x,z],[u,v],len=>{
    for(const side of signs){
      const lateral=side*(x===u?-1:1);
      box(0,-.019,lateral*2.18,len,.057,1.7,0xe2d7c2);
      box(0,.011,lateral*2.97,len,.009,.1,0xbda893);
    }
  });
  // Covered routes use the same segments as the dotted shelter layer on the map.
  for(const [x,z,u,v] of geo.canopies)segment([x,z],[u,v],len=>{
    for(const side of [-1,1]){
      const wide=geo.bays.some(([a,b,c,d,signs])=>a===x && c===u && b<v && d>z && signs.includes(-side));
      const width=wide?3.25:1.64;
      box(0,3.65,side*width/2,len,.115,width+.04,0x678791,side*.19/width);
      box(0,3.49,side*width,len,.17,.11,ivory);
      const n=Math.ceil(len/5);
      for(let i=0;i<=n;i++){
        const a=len*i/n-len/2;
        // Leave the three dispatch bays open to the walkway.
        if(x===-57 && [-39,-33,-27].some(bay=>Math.abs((z+v)/2+a-bay)<1.3))continue;
        pole(a,1.73,side*(width-.18),.076,3.46,0xe8e4d9);
        pole(a,.22,side*(width-.18),.11,.44,0x426077);
        box(a,3.39,side*width/2,.13,.14,width-.02,ivory);
      }
    }
    for(let i=2;i<len;i+=5)box(i-len/2,3.57,0,1.5,.044,.18,0xfffadc);
  });
  for(const [x,z] of geo.trees)tree(x,z,.84+rand()*.42,rand()<.17);
  for(let i=-6;i<=6;i++){
    if(i===5)continue;
    pole(84,4,i*19,.092,8,0x647680);
    box(85.1,7.93,i*19,2.38,.11,.26,0x5c6976);
    pole(i*19,4,100,.095,8,0x5b7176);
    box(i*19,7.93,101,.26,.11,2.38,0x647680);
  }
  // Bridge the individual kerbs and path segments with continuous asphalt.
  box(95,.012,111,43,.044,43,0x54616a);
  for(const side of [-1,1]){
    box(95+side*12.5,.04,111,.2,.009,25,0xffca32);
    box(95,.04,111+side*12.5,25,.009,.2,0xffca32);
    box(95,.04,111,.18,.009,25*Math.SQRT2,0xffca32,0,side*PI/4);
    for(let i=-12;i<=12;i++){
      box(95+i,.04,111+side*17,.43,.009,3.2,ivory);
      box(95+side*17,.04,111+i,3.2,.009,.43,ivory);
    }
  }
  // Stop lines on the four approaches.
  for(const [x,z,yaw] of [[73,105,-PI/2],[117,118,PI/2],[102,89,PI],[88,133,0]]){
    local(x,z,yaw,()=>box(0,-.038,0,9.4,.014,.33,ivory));
  }
  for(const [x,z,yaw,txt] of [[75,90,0,'Kallang Bahru'],[79,82,PI/2,'Geylang Bahru'],[47,37,PI,'GB POINT']]){
    pole(x,1.55,z,.07,3.1,dark);
    sign(panel(txt,'#00795d','#ffffff',6),x,3,z,4.3,.78,yaw);
  }
  for(const [geom,items] of batches){
    const mesh = new T.InstancedMesh(geom,base,items.length);
    items.forEach(([matrix,col],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(col))});
    mesh.castShadow=true;mesh.receiveShadow=true;
    scene.add(mesh);
  }
  const gate=new T.Group();
  const barrier=new T.Mesh(new T.BoxGeometry(2.65,1.02,.29),new T.MeshStandardMaterial({color:0xfb883c}));
  barrier.position.y=.51;gate.add(barrier);
  for(const side of [-1,1])gate.add(sign(panel('PATH CLOSED','#af3922','white',5),0,.68,side*.16,2.52,.55,side===1?0:PI));
  gate.position.set(geo.closure[0],0,geo.closure[1]);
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
  const sacks=new T.Group();
  if(t.name!=='C3'){
    const graphic=paint(256,256,(c,w,h)=>{
      c.fillStyle='#fff6dd';c.fillRect(0,0,w,h);
      c.fillStyle='#ac3327';c.fillRect(0,0,w,44);c.fillRect(0,h-46,w,46);
      c.textAlign='center';c.fillStyle='#fff';c.font='bold 34px Arial';
      c.fillText('JASMINE',128,34);c.fillText('5 kg',128,244);
      c.fillStyle='#8e221a';c.font='bold 70px Arial';c.fillText('RICE',128,135);
      c.fillStyle='#186247';c.font='bold 37px sans-serif';c.fillText('香米',128,185);
    });
    const label=new T.MeshBasicMaterial({map:graphic});
    for(let i=0;i<3;i++){
      const bag=new T.Group();sacks.add(bag);
      box(0,0,0,.344,.52,.232,0xf7eed6,.072,bag);
      box(0,.257,0,.321,.034,.04,0xae3628,.012,bag);
      for(const side of [-1,1]){
        const tag=new T.Mesh(new T.PlaneGeometry(.255,.37),label);
        tag.position.set(0,0,side*.118);tag.rotation.y=side<0?PI:0;
        bag.add(tag);
      }
    }
    rig.add(sacks);
  }
  return {rig,parcel,wheels,sacks};
}

// There is no second simulation. The timeline drives every object, including during scrubs.
export function mountEstate(canvas, initialRun, onLost, geo) {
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
  Object.assign(sun.shadow.camera,{left:-110,right:110,top:110,bottom:-110,near:10,far:560});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00023;sun.shadow.normalBias=.07;
  scene.add(sun);
  const gate=district(scene,geo);
  const animateStreet=neighbourhood(scene,geo,panel);
  // Always face the viewer. Keep these navigation labels out of the street view.
  const labels=new T.Group();
  for(const [title,x,y,z] of [['66',-39,17,25],['67',-68,17,-62],['68',3,56,-61],
      ['69 Market',0,8,-4],['71',9,8,61],['70',52,14,-20],['GB Point',59,12,55]]){
    const wide=title.length>3;
    const tag=new T.Sprite(new T.SpriteMaterial({
      map:panel(title,title.startsWith('69')?'#a23216':'#1b4044','#ffffff',wide?4:1.6),
      fog:false,depthTest:false,depthWrite:false
    }));
    tag.position.set(x,y,z);
    tag.scale.set(wide?24:9.2,5.9,1);
    tag.renderOrder=8;labels.add(tag);
  }
  scene.add(labels);
  const actors=initialRun.trips.map(robot);
  for(const actor of actors)scene.add(actor.rig);
  const locator=new T.Mesh(new T.RingGeometry(.7,1,40),new T.MeshBasicMaterial({depthTest:false,depthWrite:false,transparent:true}));
  locator.rotation.x=-PI/2;locator.renderOrder=5;scene.add(locator);
  const routeMat=new T.MeshBasicMaterial({color:0xf08a34});
  const route=new T.InstancedMesh(new T.BoxGeometry(.18,.016,.68),routeMat,512);
  route.frustumCulled=false;scene.add(route);
  let run=initialRun, t=0, active='B2', mode='street', trailKey, enabled=true;
  let azimuth=.07, elevation=.32, zoom=1, drag;
  function trail(trip){
    let n=0;
    const transform=new T.Object3D();
    // The immediate steering intent is revised on every observation.
    const b=trip.bot;
    const nextCell=b.index+(b.moving && run.control.frame%trip.steps ? 2 : 1);
    const points=[b.pos,...b.intent.slice(2),...trip.path.slice(nextCell).map(world)];
    let next=.55;
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i],d=Math.hypot(u-x,v-z);
      while(next<d){
        transform.position.set(x+(u-x)*next/d,.055,z+(v-z)*next/d);
        transform.rotation.y=Math.atan2(u-x,v-z);
        transform.updateMatrix();route.setMatrixAt(n++,transform.matrix);
        next+=1.5;
      }
      next-=d;
    }
    route.count=n;route.instanceMatrix.needsUpdate=true;
    routeMat.color.set(trip.color);
  }
  function render(){
    if(!enabled || !canvas.clientWidth)return;
    const selected=run.trips.find(trip=>trip.name===active);
    if(trailKey!==selected || route.userData.frame!==run.control.frame){
      trail(selected);trailKey=selected;route.userData.frame=run.control.frame;
    }
    gate.visible=run.closed;
    animateStreet(t,run);
    let target;
    run.trips.forEach((trip,i)=>{
      const p=sample(trip,t);
      const {rig,parcel,wheels,sacks}=actors[i];
      rig.position.set(p.x,.018,p.z);rig.rotation.y=p.angle;
      const rice=trip.name===run.service && trip.name!=='C3'?run.rice:0;
      parcel.visible=p.loaded && !rice;
      sacks.visible=p.loaded && rice>0;
      if(sacks.visible)sacks.children.forEach((bag,j)=>{
        bag.visible=j<rice;
        bag.position.set(j===2||rice===1?0:j===0?-.187:.187,1.55,j===2?.2:-.15);
      });
      for(const wheel of wheels)wheel.rotation.x=p.distance/.23;
      if(trip===selected)target=p;
    });
    const {x,z,angle}=target;
    // Keep the camera looking down the path as the robot steers across it.
    const passingNow=passing(selected,t);
    const i=Math.min(target.index,selected.path.length-2);
    const [ax,az]=world(selected.path[i]), [bx,bz]=world(selected.path[i+1]);
    // Look diagonally into the corner at pickup, easing between the two paths.
    const corner=clamp(1-Math.hypot(x+27,z+51)/6,0,1);
    const bearing=passingNow?Math.atan2(bx-ax,bz-az):angle;
    const a=bearing+azimuth+(PI/4-bearing)*corner*corner*(3-2*corner);
    // Orbit close to the robot at street height. The overhead view clears the roofs.
    routeMat.depthTest=mode!=='above';
    routeMat.transparent=mode==='above';
    route.renderOrder=mode==='above'?4:0;
    labels.visible=mode==='above';
    const yielding=target.state==='pedestrian';
    locator.visible=labels.visible || (!!(yielding||passingNow) && mode==='street');
    scene.fog.density=labels.visible ? .0022 : .0056;
    locator.material.color.set(passingNow?0x10cda4:yielding?0xffb21c:selected.color);
    locator.position.set(x,labels.visible?1:.055,z);
    locator.material.depthTest=!labels.visible;
    locator.scale.setScalar(labels.visible?2.8*zoom:1.2+.08*Math.sin(t*5));
    if(mode==='market'){
      const z=geo.market.centre[1]+geo.market.front;
      const distance=clamp(12.6*zoom,7.8,15);
      camera.position.set(22+Math.cos(azimuth)*distance,2.22,z+Math.sin(azimuth)*distance);
      camera.lookAt(22,4.15,z);
    }else if(mode==='hall'){
      camera.position.set(-.27,1.64,9);
      camera.lookAt(-.27+Math.sin(azimuth)*10,1.93+(zoom-1)*4,9-10*Math.cos(azimuth));
    }else if(mode==='pickup'){
      const d=clamp(13*zoom,8,16);
      camera.position.set(-25-d*Math.cos(azimuth),4.46,-43-d*Math.sin(azimuth));
      camera.lookAt(-25,2.2,-43);
    }else if(mode==='junction'){
      const distance=29*zoom;
      camera.position.set(95+Math.sin(azimuth)*distance,13*zoom,111+Math.cos(azimuth)*distance);
      camera.lookAt(95,1,111);
    }else if(mode==='above'){
      const high=clamp(145*zoom,95,275);
      camera.position.set(x+Math.sin(azimuth)*high*.48,high,z+Math.cos(azimuth)*high*.48);
      camera.lookAt(x,0,z);
    }else{
      // Keep the lens below the shelter roof and in front of nearby walls.
      const pitch=Math.min(.49,elevation);
      const dx=-Math.sin(a), dz=-Math.cos(a);
      let radius=4.35;
      for(const f of geo.features){
        if(f.kind!=='block'||f.shelter)continue;
        for(let j=1;j<f.p.length;j++){
          const [ax,az]=f.p[j-1],[bx,bz]=f.p[j];
          const ux=bx-ax,uz=bz-az,den=dx*uz-dz*ux;
          if(Math.abs(den)<1e-5)continue;
          const k=((ax-x)*dz-(az-z)*dx)/den;
          const dist=((ax-x)*uz-(az-z)*ux)/den;
          if(k>=0&&k<=1&&dist>0)radius=Math.min(radius,Math.max(1.15,dist-.55));
        }
      }
      camera.position.set(x+dx*radius,.98+4.25*Math.sin(pitch),z+dz*radius);
      const lead=1.12*Math.cos(pitch)+corner*1.4;
      camera.lookAt(x+lead*Math.sin(a),1.04+corner*1.31,z+lead*Math.cos(a));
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
    if(mode==='market')azimuth=clamp(azimuth,-1.12,1.12);
    if(mode==='pickup')azimuth=clamp(azimuth,.72,1.04);
    if(mode==='street')elevation=clamp(drag.elevation+(e.clientY-drag.y)*.006,.14,.49);
    else zoom=clamp(drag.zoom+(e.clientY-drag.y)*.005,.66,1.9);
    render();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null});
  resize();
  return {
    draw(value,next){run=next;t=value;render()},
    focus(name,style){
      mode=style;active=name;
      azimuth=({street:.07,junction:.8,market:.064,hall:-.44,pickup:.92})[mode]??-geo.degrees*PI/180;
      elevation=.32;zoom=1;
      render();
    },
    show(visible){enabled=visible;if(visible)resize()},
  };
}
