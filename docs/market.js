// Block 69. Local x runs across the short edge, z runs along the hall.
// Measured footprint in geo.market, architectural details estimated from photos.
export function buildMarket(m,{box,pole,crown,local,sign,paint,panel}){
  const half=m.width/2, end=m.length/2, pi=Math.PI;
  const white=0xf9f5ea,steel=0x91a1ab,red=0xc23d32,ink=0x263842;
  const [cx,cz]=m.centre;

  function letters(title,x,y,z,w,h,gold=false){
    const tex=paint(1536,196,(c,W,H)=>{
      c.textAlign='center';c.textBaseline='middle';c.font='bold 163px Arial';
      for(let i=9;i>=0;i--){
        c.fillStyle=i===0?'#fffef4':i>6?'#3a251e':gold?'#e79b2f':'#455567';
        c.fillText(title,W/2+i,H*.48+i,W*.97);
      }
    });
    const label=sign(tex,x,y,z,w,h);
    label.material.alphaTest=.4;
  }
  function slats(x,y,z,w,h,d,col,n){
    box(x,y,z,w,h,d,col);
    for(let i=0;i<n;i++)box(x,y-h/2+(i+.5)*h/n,z+d/2,w,.05,.105,col,.36);
  }
  function portal(carPark){
    const width=carPark?10:12;
    const depth=carPark?1.72:1.07;
    slats(0,carPark?3.79:4.92,depth/2,width,carPark?1.12:2.26,depth,red,carPark?7:14);
    for(const side of [-1,1]){
      const x=side*(width/2-.71);
      pole(x,1.65,depth-.23,.118,3.3,white);
      box(x,3.18,0,.2,.21,depth*2,white);
      if(carPark){
        box(side*2.6,1.37,.67,.56,2.74,.55,white);
        box(side*2.6,.24,.68,.57,.4,.57,ink);
        sign(panel('♿','#245a9a','#fff',1),side*2.6,2.38,.96,.56,.56);
        for(let i=0;i<5;i++)pole(side*.97,.48,1+i*.84,.027,.91,steel);
        for(const h of [.59,.93])pole(side*.97,h,2.64,.037,3.6,steel,pi/2);
      }
    }
    if(carPark){
      slats(-1.5,5.37,.45,10.7,.92,.53,0x697987,6);
      slats(2.88,4.56,.9,8.77,.98,.58,0xffb51d,7);
      letters('Geylang Bahru',-1.5,5.58,.8,7.57,1.15,true);
      letters('Market & Food Centre',2.88,4.6,1.3,8.04,.88);
    }else{
      letters('Geylang Bahru',0,5.47,1.18,8.65,1.22,true);
      letters('Market & Food Centre',0,4.41,1.18,8.92,.94);
    }
  }

  // Split-height cladding panels, shallow corrugations and green drip edges.
  function frontage(len,door=null,carPark=false){
    const palette=[0xc83829,0xe4e6e4,0x939fa9,0xffb715,0xf7f5ec,0xc43b31,0x97a3a9,0xe9ece9];
    const n=Math.round(len/.96),span=len/n;
    for(let i=0;i<n;i++){
      const x=-len/2+(i+.5)*span;
      if(door!==null && Math.abs(x-door)<4.8)continue;
      for(let j=0;j<2;j++){
        const col=palette[(i+(i%3===0?2*j:0)+Math.floor(i/8))%palette.length];
        box(x,3.955+j*1.57,0,span+.01,1.57,.17,col);
        for(let k=-2;k<=2;k++)box(x+k*span/5,3.955+j*1.57,.095,.049,1.57,.063,col);
      }
    }
    box(0,6.34,0,len+.12,.12,.27,steel);
    box(0,3.16,.02,len,.19,.3,white);
    const posts=Math.round(len/4.5);
    for(let i=0;i<=posts;i++){
      const x=(i/posts-.5)*(len-.64);
      if(door!==null && Math.abs(x-door)<4.9)continue;
      if((len===m.width && Math.abs(x+9.3)<1.3) || (len===m.length && Math.abs(x+39.5)<1.4))continue;
      pole(x,1.64,-.18,.112,3.27,white);
      pole(x,.25,-.18,.139,.46,0x485862);
      box(x,3.08,-.7,.15,.18,3.4,white,.1);
      for(const s of [-1,1])box(x+s*.31,2.86,-.16,.10,.85,.10,white,0,0,-s*.82);
    }
    box(0,3.115,.42,len,.09,1.25,0x517d76,.14);
    box(0,3.03,1.04,len,.11,.09,white);
    if(door!==null)local(door,0,0,()=>portal(carPark));
  }

  function stallBoard([title,cn,bg]){
    return paint(640,134,(c,W,H)=>{
      c.fillStyle=bg;c.fillRect(0,0,W,H);
      c.fillStyle='#fff2bb';c.textAlign='center';c.font='bold 58px sans-serif';
      c.fillText(cn,320,62,345);
      c.font='bold 37px Arial';c.fillStyle='#fff';c.fillText(title,320,110,370);
      for(const x of [68,572]){
        for(const [radius,col] of [[56,'#eee9de'],[44,'#e8ba72'],[35,'#ffd887']]){
          c.fillStyle=col;c.beginPath();c.arc(x,67,radius,0,2*pi);c.fill();
        }
        for(let j=0;j<10;j++){
          c.fillStyle=['#7d321d','#c0481f','#458446'][j%3];
          c.beginPath();c.ellipse(x+22*Math.cos(j*2.4),67+23*Math.sin(j*2.4),13,6,j,0,2*pi);c.fill();
        }
      }
    });
  }
  const menus=[['Chicken Rice','海南鸡饭','#ad3026'],['Braised Duck','卤鸭饭','#9a4721'],
    ['Fishball Noodles','鱼圆面','#106679'],['Kopi & Teh','咖啡茶水','#29694b'],
    ['Prawn Mee','虾面','#c23a21'],['Fresh Fruit','鲜果','#387347'],
    ['Vegetables','新鲜蔬菜','#297862'],['Rice & Grain','五谷杂粮','#b34227']].map(stallBoard);
  function counter(i){
    const id=i%menus.length;
    box(0,1.69,-1.1,4.28,3.38,1.7,0xd1d4c9);
    box(0,1.59,-.24,3.94,2.37,.1,0x28414a);
    box(0,.55,.23,3.85,1.06,1.02,steel);
    box(0,1.08,.3,3.94,.08,1.16,0xd6dede);
    box(0,.79,.76,3.84,.17,.04,i%2?0xd55531:0x157578);
    box(0,2.73,.08,4.26,.99,.71,white);
    sign(menus[id],0,2.75,.445,4.04,.83);
    box(0,2.23,.4,3.79,.065,.25,0xffecaf);
    for(const x of [-1.69,-.65,.34,1.62])box(x,1.59,.48,.052,1,.06,0xb8c5bf);
    for(const y of [1.46,1.98])box(0,y,.37,3.4,.047,.62,0xb8c5bf);
    for(let j=-3;j<=3;j++){
      const x=j*.47;
      box(x,1.16,.32,.43,.1,.62,0xd6d7c8);
      crown(x,1.29,.37,.215,.137,.2,[0x9d4420,0xffba4c,0x689432,0xd68638][(j+3+i)%4]);
    }
  }
  function dining(x,z,i){
    const col=[0xf2b933,0xcb4735,0x597c86][i%3];
    pole(x,.44,z,.069,.74,steel);
    pole(x,.839,z,.604,.066,0xe7e4d7);
    pole(x,.8,z,.609,.023,steel);
    for(let k=0;k<4;k++){
      const a=k*pi/2, u=x+Math.cos(a)*.91,v=z+Math.sin(a)*.91;
      pole(u,.29,v,.052,.42,steel);pole(u,.527,v,.188,.065,col);
      if((k+i)%5===0){
        const shirt=[0x587d9b,0xc1b79a,0xc35132,0x26766d][i%4];
        const skin=[0xde9973,0xb37449,0xffc198][i%3];
        local(u,v,-pi/2-a,()=>{
          crown(0,.89,0,.24,.39,.17,shirt);
          crown(0,1.35,.04,.153,.195,.155,skin);
          crown(0,1.44,.017,.16,.14,.16,i%3?ink:0xaaaaa4);
          for(const s of [-1,1]){
            box(s*.109,.62,.14,.15,.15,.41,ink);
            box(s*.109,.383,.29,.139,.46,.15,ink);
            box(s*.109,.144,.34,.134,.11,.24,0x533e33);
            pole(s*.199,1.01,.16,.064,.42,skin,2.16);
          }
          pole(0,.92,.62,.106,.096,white);
          pole(.21,.95,.65,.04,.154,0xb64432);
        });
      }
    }
  }

  local(cx,cz,-m.bearing,()=>{
    box(0,.01,0,m.width,.14,m.length,0xb9b9ad);
    for(let x=-21;x<=21;x+=1.5)box(x,.082,0,.016,.004,m.length,0x969d97);
    for(let z=-42;z<=42;z+=1.5)box(0,.082,z,m.width,.004,.016,0x969d97);
    // Silver clerestory set back behind the lower eaves.
    box(0,6.48,0,m.width+.27,.24,m.length+.27,0xe1e5e4);
    box(0,7.53,-3,m.width-6,2.18,50,0x99a8b4);
    box(0,8.82,-3,m.width-3,.49,53.2,0xcbd5dc);
    for(const side of [-1,1]){
      local(side*half,0,side*pi/2,()=>frontage(m.length,side>0?-m.front:m.side,side>0));
      local(0,side*end,side===1?0:pi,()=>frontage(m.width));
      local(side*(half-3),-3,side*pi/2,()=>{
        slats(0,7.8,0,50,1.47,.2,0x6f8290,14);
        for(let j=-25;j<=25;j+=2.5)box(j,7.81,.15,.068,1.5,.08,0xcbd7de);
      });
      // Stalls face the perimeter dining aisles and the central aisle.
      for(const outside of [true,false]){
        for(let j=0;j<19;j++){
          if(j<2||j===4||j===11||j===12)continue;
          local(side*(outside?10:6.1),(j-9)*4.3,side*(outside?1:-1)*pi/2,
            ()=>counter((j+(side>0?2:0)+(outside?3:0))%8));
        }
      }
      for(let j=-10;j<=10;j++){
        const z=j*3.7;
        if(z< -33||Math.abs(z-m.front)<2.6||Math.abs(z-m.side)<2.6)continue;
        dining(side*19.7,z,10+j);
        if(side>0||Math.abs(z+24.2)>3.2)dining(side*15.8,z,11+j);
        dining(side*2.58,z,12+j);
      }
      for(let j=-9;j<=9;j+=2){
        const z=j*4.2;
        box(0,5.47,z,m.width,.32,.23,white);
        for(const x of [side*11.9,side*20.9]){
          if(z< -35)continue;
          box(x,2.77,z,.3,5.54,.3,white);
          for(const y of [.6,1.72])box(x,y,z,.31,.46,.31,red);
          box(x,.25,z,.33,.48,.33,0x677179);
        }
        for(const x of [side*4.2,side*16]){
          pole(x,4.97,z,.044,1,ink);
          pole(x,4.45,z,.26,.18,ink);
          for(let a=0;a<3;a++)box(x,4.46,z,3.73,.056,.127,0x67747a,0,a*pi/3);
          box(x,5.27,z+1.9,2.3,.08,.25,0xfff7d4);
        }
      }
      for(const x of [side*8,side*14]){
        box(x,5.98,0,1.12,.68,m.length-.8,steel);
        for(let i=-10;i<=10;i++)box(x,5.98,i*4,1.16,.73,.096,0x536575);
      }
    }
    // Toilets on the Block 67 side, near the mapped amenity.
    box(-15,1.79,-24.2,4.7,3.43,4.4,0xdddcd3);
    sign(panel('WC    →','#225b7b'),-17.38,2.53,-24.2,2.8,.68,-pi/2);
    sign(panel('69','#215982','white',1.2),-19,4.83,-end-.14,2.32,1.93,pi);
  });
  // Forecourt facing the service loop. Keep a gap for the accessible ramp.
  box(25.59,-.063,1.6,4.96,.052,40.6,0x847f7a);
  for(const z of m.parking){
    for(const s of [-1,1])box(25.59,-.032,z+s*1.26,4.89,.009,.06,white);
    box(23.73,.02,z,.19,.16,1.46,0x464c52);
  }
  box(25.5,.014,8.1,5.6,.116,2.67,0xddd4be);
  for(let i=0;i<9;i++)box(27.9,.077,7.08+i*.25,.58,.034,.145,0xe7a81d);
}
