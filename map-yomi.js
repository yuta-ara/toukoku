'use strict';
// Chapter 10: black river z=34-66 crossed only by the west stone bed
// (-2), the central bridge (0) and the east corridor (+6), plus the
// stair from the bridge up to the corridor. Design coords are NW-origin.
ToukokuMaps.register('yomi',d=>{
  const p=(x,z)=>ToukokuMaps.local(d,x,z);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const segDist=(x,z,x1,z1,x2,z2)=>{
    const dx=x2-x1,dz=z2-z1,t=clamp(((x-x1)*dx+(z-z1)*dz)/(dx*dx+dz*dz),0,1);
    return Math.hypot(x-(x1+dx*t),z-(z1+dz*t));};
  const WEST=[[22,69],[14,55],[29,43],[21,31]];
  const westDist=(x,z)=>Math.min(...WEST.slice(0,-1).map((a,i)=>
    segDist(x,z,a[0],a[1],WEST[i+1][0],WEST[i+1][1])));
  const eastH=z=>z>=83?0:z>=65?(83-z)/18*6:z>=35?6:z>=17?(z-17)/18*6:0;
  function height(X,Z){
    // River bed, with steep banks; crossings are raised back over it.
    const river=clamp((Z-31)/4,0,1)*clamp((69-Z)/4,0,1);
    let h=-3.5*river;
    const raise=(target,alpha)=>{h=Math.max(h,target*alpha+h*(1-alpha));};
    // West stone bed: -2 in the middle, 8m ramps at both ends.
    const dw=westDist(X,Z);
    if(dw<7)raise(-2*clamp((69-Z)/8,0,1)*clamp((Z-31)/8,0,1),
      clamp((7-dw)/3,0,1));
    // Central bridge x=45-55 at 0.
    const dc=Math.abs(X-50);
    if(dc<6.5)raise(0,clamp((6.5-dc)/1.5,0,1));
    // East corridor x=75-83, +6 over the river.
    const de=Math.abs(X-79);
    if(de<5.5)raise(eastH(Z),clamp((5.5-de)/1.5,0,1));
    // Stair from the bridge (50,50) east up to the corridor.
    if(X>50&&X<82&&Math.abs(Z-50)<4.5)
      raise(clamp((X-55)/20,0,1)*6,clamp((4.5-Math.abs(Z-50))/1.5,0,1));
    return h;
  }
  const surface=new ToukokuMaps.Surface(d.size,(x,z)=>height(x+50,z+50),{step:1});
  return {
    surface,
    textures:{
      ch10_bg_sky_purple:'assets/map-textures/ch10_bg_sky_purple.webp',
      ch10_bg_yomi_river:'assets/map-textures/ch10_bg_yomi_river.webp',
      ch10_ground_stone_floor:'assets/map-textures/ch10_ground_stone_floor.webp',
      ch10_prop_standing_stone:'assets/map-textures/ch10_prop_standing_stone.webp',
      ch10_wall_white_plaster:'assets/map-textures/ch10_wall_white_plaster.webp',
      ch10_water_black_river:'assets/map-textures/ch10_water_black_river.webp',
      common_prop_red_phone:'assets/map-textures/common_prop_red_phone.webp',
      common_ground_dark_earth:'assets/map-textures/common_ground_dark_earth.webp'
    },
    groundTexture:'ch10_ground_stone_floor',skyTexture:'ch10_bg_sky_purple',
    env:{weather:'fog',fog:[0x8a74a8,51,114],bg:0x5c4a78,
      hemiSky:0xc8b8e4,hemiGround:0x5e5470,hemiInt:2.4,
      moon:0xd8ccf0,moonInt:2.4,floor:'water',toward:.5,kinds:{}},
    player:p(50,89),boss:p(50,19),
    enemies:[p(14,55),p(79,49),p(32,27)],
    dress(api){
      const stone=api.material('ch10_prop_standing_stone',0xc4c0cc,2,2),
        plaster=api.material('ch10_wall_white_plaster',0xe8e2d4,2,2),
        floorMat=api.material('ch10_ground_stone_floor',0xbcb8c8,2,1),
        water=api.material('ch10_water_black_river',0xa8a2c4,10,4),
        mural=api.material('ch10_bg_yomi_river',0xffffff,1,1),
        dark=api.material('common_ground_dark_earth',0x6e6478,3,3),
        bark=api.material('japanese_cedar_bark',0x5a4a3e,1.5,2.5),
        phone=api.material('common_prop_red_phone',0xffffff,1,1);
      const box=(w,h,dep,x,z,mat,o={})=>{
        const q=p(x,z);return api.box(w,h,dep,q.x,q.z,mat,o);};
      const cyl=(rt,rb,h,x,z,mat,o={})=>{
        const q=p(x,z);return api.cylinder(rt,rb,h,q.x,q.z,mat,o);};
      const fl=(x,z)=>height(x,z);

      // Perimeter: vertical rock walls in the outer 4m band, with
      // giant roots standing inside them.
      for(let x=5;x<100;x+=10){
        box(10.4,9,4,x,2,stone,{y:3});
        box(10.4,9,4,x,98,stone,{y:3});
      }
      for(let z=5;z<100;z+=10){
        box(4,9,10.4,2,z,stone,{y:3});
        box(4,9,10.4,98,z,stone,{y:3});
      }
      for(const [x,z] of [[7,14],[7,86],[93,32],[93,72],[14,93],[86,93],[30,7],[64,7]])
        cyl(.9,1.5,11,x,z,bark,{collide:true,seg:8});

      // Black water below the west bed (-2) and above the river bed.
      {const q=p(50,50);api.plane(94,33,q.x,q.z,water,{y:-2.6});}
      // Mirror pool on the south-west bank.
      {const q=p(17,83);api.plane(18,12,q.x,q.z,water,{y:.04});}

      // Stone lips sealing both banks except at the three crossings.
      for(const [z,gaps] of [[33.5,[[17,25],[45,55],[75,83]]],
                             [66.5,[[18,26],[45,55],[75,83]]]]){
        let x=4;
        for(const [g1,g2] of [...gaps,[96,96]]){
          if(g1>x)box(g1-x,1.25,1.6,(x+g1)/2,z,stone,{y:.45});
          x=Math.max(x,g2);
        }
      }

      // West bed slabs and its two standing stones.
      for(let i=0;i<WEST.length-1;i++){
        const [x1,z1]=WEST[i],[x2,z2]=WEST[i+1];
        const len=Math.hypot(x2-x1,z2-z1),n=Math.round(len/3);
        const ry=Math.atan2(x2-x1,z2-z1);
        for(let k=0;k<n;k++){
          const t=(k+.5)/n,x=x1+(x2-x1)*t,z=z1+(z2-z1)*t;
          box(8,.25,len/n+.3,x,z,floorMat,{y:fl(x,z)+.1,ry,collide:false});
        }
      }
      cyl(2.2,2.7,4.6,20,53,stone,{collide:true,seg:9});
      cyl(2.2,2.7,4.6,23,42,stone,{collide:true,seg:9});

      // Central bridge rails (gap on the east side for the stair),
      // deck slabs and piers.
      for(let z=36;z<=64;z+=4)box(10,.22,4.2,50,z,floorMat,{y:.08,collide:false});
      box(1,1.05,32,44.6,50,stone,{y:.5});
      box(1,1.05,13,55.4,40.5,stone,{y:.5});
      box(1,1.05,13,55.4,59.5,stone,{y:.5});
      for(const z of [42,58])cyl(1.3,1.7,4,50,z,stone,{y:-1.6,collide:false,seg:9});

      // Stair to the east corridor: treads and side rails.
      for(let x=56;x<76;x+=2)
        box(2.2,.25,6,x+1,50,floorMat,{y:fl(x+1,50)+.1,collide:false});
      for(const z of [46.6,53.4])for(let x=57;x<76;x+=4)
        box(4.2,1,0.9,x,z,stone,{y:fl(x,50)+.45});

      // East corridor rails following the ramps, and its piers.
      for(const x of [74.6,83.4])for(let z=20;z<=80;z+=4)
        box(.9,1.05,4.2,x,z,stone,{y:eastH(z)+.5});
      for(const z of [40,50,60])
        cyl(1.2,1.6,9.6,79,z,stone,{y:1.2,collide:false,seg:9});

      // Stone gate over the west exit on the north bank.
      box(2.2,6.5,2.2,15.5,24,plaster,{});
      box(2.2,6.5,2.2,26.5,24,plaster,{});
      box(14,1.3,2.6,21,24,stone,{y:7});
      // Screen rock on the south bank.
      box(10,3.1,2,37,76,stone,{ry:.3});
      // White plaster shore walls flanking the boss ground.
      box(14,2.8,1.2,36,10,plaster,{});
      box(10,2.8,1.2,64,10,plaster,{});

      // Tunnel-mouth mural on the north-east bank (depth-5 picture).
      box(12.5,7.5,.7,87,7.5,mural,{y:3.4});
      box(1.8,8.5,2,80.2,8,plaster,{});
      box(1.8,8.5,2,93.8,8,plaster,{});
      box(15.5,1.5,2.4,87,8,plaster,{y:8.6});
      box(13,1,3,87,10.5,dark,{y:.4});

      // Red phone on the north bank at (68,29), on a plaster stub wall.
      box(6,3,1,68,27.2,plaster,{});
      box(.75,1.15,.4,68,28.1,phone,{y:1.55,collide:false});
    }
  };
});
