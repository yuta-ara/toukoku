'use strict';
// Chapter 09: a single 18m slope. Design coordinates are NW-origin;
// height/dress helpers convert to centred game coordinates.
ToukokuMaps.register('hill203',d=>{
  const p=(x,z)=>ToukokuMaps.local(d,x,z);
  const baseH=z=>z>=84?0:z<=30?18:(84-z)/3;
  const surface=new ToukokuMaps.Surface(d.size,(x,z)=>baseH(z+50),{step:1});
  return {
    surface,
    textures:{
      ch09_bg_cloud_sea:'assets/map-textures/ch09_bg_cloud_sea.webp',
      ch09_ground_dry_earth:'assets/map-textures/ch09_ground_dry_earth.webp',
      ch09_prop_stone_steps:'assets/map-textures/ch09_prop_stone_steps.webp',
      ch09_wall_exposed_rock:'assets/map-textures/ch09_wall_exposed_rock.webp',
      common_prop_red_phone:'assets/map-textures/common_prop_red_phone.webp',
      common_ground_dark_earth:'assets/map-textures/common_ground_dark_earth.webp',
      common_wall_dark_wood:'assets/map-textures/common_wall_dark_wood.webp'
    },
    groundTexture:'ch09_ground_dry_earth',skyTexture:'ch09_bg_cloud_sea',
    // Fog is a compromise between the valley (18-55) and summit (40-95).
    env:{weather:'clear',fog:[0x9c7e6a,26,82],bg:0x6a584e,
      hemiSky:0xf4d2ac,hemiGround:0x5c4c40,hemiInt:1.85,
      moon:0xffb070,moonInt:2.2,floor:'gravel',toward:.5,kinds:{}},
    player:p(48,88),boss:p(50,17),
    enemies:[p(18,69),p(77,45),p(47,28)],
    dress(api){
      const rock=api.material('ch09_wall_exposed_rock',0xb0a090,2,2),
        rockDark=api.material('ch09_wall_exposed_rock',0x7a6a5c,3,2),
        steps=api.material('ch09_prop_stone_steps',0xc8bca8,2,1),
        earth=api.material('common_ground_dark_earth',0x8a7358,3,1),
        wood=api.material('common_wall_dark_wood',0x6a5540,1,2),
        phone=api.material('common_prop_red_phone',0xffffff,1,1);
      const floor=(x,z)=>baseH(z);
      // Box in design coordinates; y is absolute when given.
      const box=(w,h,dep,x,z,mat,o={})=>{
        const q=p(x,z);return api.box(w,h,dep,q.x,q.z,mat,o);};
      const cyl=(rt,rb,h,x,z,mat,o={})=>{
        const q=p(x,z);return api.cylinder(rt,rb,h,q.x,q.z,mat,o);};

      // Perimeter cliffs in the outer 4m band, following the slope.
      for(let x=5;x<100;x+=10){
        box(10.4,9,4,x,2,rockDark,{y:floor(x,2)+2.5});
        box(10.4,9,4,x,98,rockDark,{y:floor(x,98)+2.5});
      }
      for(let z=5;z<100;z+=10){
        box(4,10,10.4,2,z,rockDark,{y:floor(2,z)+2});
        box(4,10,10.4,98,z,rockDark,{y:floor(98,z)+2});
      }

      // Visual road strips laid as short slabs that follow the slope.
      function road(points,width,mat,step=3){
        for(let i=0;i<points.length-1;i++){
          const [x1,z1]=points[i],[x2,z2]=points[i+1];
          const len=Math.hypot(x2-x1,z2-z1),n=Math.max(1,Math.round(len/step));
          const ry=Math.atan2(x2-x1,z2-z1);
          for(let k=0;k<n;k++){
            const t=(k+.5)/n,x=x1+(x2-x1)*t,z=z1+(z2-z1)*t;
            box(width,.18,len/n+.25,x,z,mat,{y:floor(x,z)+.09,ry,collide:false});
          }
        }
      }
      road([[48,88],[17,70],[33,49],[19,33],[43,24]],6,earth);       // west road
      road([[48,88],[80,79],[77,43],[61,23]],6,earth);               // east road
      road([[8,51],[92,51]],7,earth);                                 // contour road z=51

      // Central stone steps x=46-54, from the foot to the summit.
      for(let z=82.5;z>28;z-=3)
        box(8,.3,3.2,50,z,steps,{y:floor(50,z)+.13,collide:false});
      // Rock cheeks flanking the steps, with 7m gaps at z=51 and z=70.
      for(const x of [44.4,55.6])
        for(let z=30;z<86;z+=4){
          const c=z+2;
          if(Math.abs(c-51)<5.5||Math.abs(c-70)<5.5)continue;
          box(1.6,4.8,4.2,x,c,rock,{y:floor(x,c)+1.2});
        }
      // Step-edge marker posts at the two gaps.
      for(const z of [51,70])for(const x of [43,57])
        cyl(.16,.2,2.2,x,z,wood,{collide:true});

      // Design cover: west rocks, east collapsed berm, ridge rocks.
      box(8,3.2,7,22,58,rock,{ry:.25});
      box(9,3.2,6,35,38,rock,{ry:-.2});
      box(10,1.7,3,70,63,earth,{ry:.15});
      cyl(2.6,3.2,3.8,24,18,rock,{collide:true,seg:9});
      cyl(2.6,3.2,3.8,76,18,rock,{collide:true,seg:9});
      // Extra crags off the roads so the slope reads as broken ground.
      for(const [x,z,r] of [[12,80,2.4],[90,62,2.8],[12,40,2.6],[90,30,2.4],
          [64,72,2],[60,84,1.8],[14,22,2.2],[88,20,2.2],[64,38,1.8],[36,66,1.6]])
        cyl(r*.8,r,3,x,z,rockDark,{collide:true,seg:8});

      // Low earth berm below the ridge, gaps at both shoulders and steps.
      for(const [x1,x2] of [[8,16],[24,42],[58,76],[84,92]])
        box(x2-x1,1.15,2,(x1+x2)/2,30,earth,{y:floor(50,30)+.55});
      // Timber stakes along the berm gaps.
      for(const x of [18,20,80,82])
        cyl(.12,.16,1.6,x,30,wood,{y:floor(x,30)+.8,collide:false});

      // Red phone on the west shoulder, clear of the boss ground.
      cyl(.14,.18,2.4,30,20,wood,{collide:true});
      box(.75,1.15,.4,30,20.55,phone,{y:floor(30,20)+1.55,collide:false});
    }
  };
});
