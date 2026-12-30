'use strict';
// Chapter 08, "outside the boundary": the camp itself is never entered or
// recreated. It stays a pale roofline in fog beyond a broken embankment,
// while play happens on fictional railway land in front of it and on the
// otherworld turntable disc to the south. No people, belongings, text,
// personal names, train sounds or voices. The phone here is placed but
// does not ring; only its receiver sways (sound/motion live elsewhere).
// Design coordinates are measured from the north-west corner.
ToukokuMaps.register('railway-memory',d=>{
  const p=(x,z)=>ToukokuMaps.local(d,x,z);
  const clamp01=v=>Math.max(0,Math.min(1,v));
  const ramp=(v,a,b)=>clamp01((v-a)/(b-a));
  const band=(v,a,b,f)=>ramp(v,a-f,a)*ramp(b+f-v,0,f);
  const surface=new ToukokuMaps.Surface(d.size,(x,z)=>{
    const X=x+50,Z=z+50;
    // Empty platform (77,40), 14x46, top +1.2, with a 6m ramp at each end
    // (flat z=23-57). The long sides are steep edges, not slopes.
    const platform=1.2*band(X,70,84,1)*ramp(Z,17,23)*ramp(63-Z,0,6);
    // Underpass (26,20)->(48,20)->(68,20), width 5, floor -4.5. Each end
    // descends over 15m (slope 0.3); the flat middle is x=41-53.
    const depth=ramp(X,26,41)*ramp(68-X,0,15);
    const underpass=-4.5*depth*band(Z,17.5,22.5,.8);
    // The turntable disc (49,77), diameter 32, is level with the ground
    // around it; its rim in dress() is what channels entry to W/N/E gaps.
    return platform+underpass;
  },{step:1});
  return {
    surface,
    textures:{
      ch08_bg_fog_railway:'assets/map-textures/ch08_bg_fog_railway.webp',
      ch08_ground_black_water:'assets/map-textures/ch08_ground_black_water.webp',
      ch08_ground_gravel:'assets/map-textures/ch08_ground_gravel.webp',
      ch08_prop_platform_edge:'assets/map-textures/ch08_prop_platform_edge.webp',
      ch08_wall_maintenance_shed:'assets/map-textures/ch08_wall_maintenance_shed.webp',
      common_prop_red_phone:'assets/map-textures/common_prop_red_phone.webp'
    },
    groundTexture:'ch08_ground_gravel',skyTexture:'ch08_bg_fog_railway',
    // White diffuse daylight, fog 22-58: the far roofline never resolves.
    env:{weather:'fog',fog:[0xe2e6e2,40,81],bg:0xeaece8,hemiSky:0xf4f6f2,
      hemiGround:0x7a7c76,hemiInt:2.25,moon:0xf4f4ee,moonInt:1.2,
      floor:'gravel',toward:.5,kinds:{still:1}},
    player:p(88,87),boss:p(49,77),
    enemies:[[21,31],[79,56],[46,20]].map(a=>p(...a)),
    dress(api){
      const gravel=api.material('ch08_ground_gravel',0xbdb8ae,8,8),
        bank=api.material('ch08_ground_gravel',0x8d867a,10,2),
        shedWall=api.material('ch08_wall_maintenance_shed',0xffffff,5,2),
        shedWallLong=api.material('ch08_wall_maintenance_shed',0xe6e2da,8,2),
        platformEdge=api.material('ch08_prop_platform_edge',0xffffff,10,1),
        platformTop=api.material('ch08_prop_platform_edge',0xd9d5cc,4,10),
        blackWater=api.material('ch08_ground_black_water',0xffffff,6,6),
        silhouette=api.material('concrete_wall_008',0xc9cdc9,4,2),
        concrete=api.material('concrete_wall_008',0xa9aaa4,4,2),
        steel=api.material('rusty_metal_02',0x8a7f74,6,1),
        roofMetal=api.material('rusty_metal_02',0x9a938a,6,6),
        timber=api.material('japanese_wooden_wall',0x6e6257,2,2),
        phone=api.material('common_prop_red_phone',0xffffff,1,1);
      const B=(x,z,w,h,dep,mat,opts={})=>{
        const q=p(x,z);return api.box(w,h,dep,q.x,q.z,mat,opts);
      };
      const PL=(x,z,w,dep,mat,y)=>{
        const q=p(x,z);return api.plane(w,dep,q.x,q.z,mat,{y});
      };

      // Perimeter earth banks on all four sides, continuous inside the
      // outer 4m band. North is the broken embankment in front of the fog.
      for(let n=0;n<4;n++){
        const m=12.5+n*25;
        B(m,2,25,4,4,bank);B(m,98,25,3.5,4,bank);
        B(2,m,4,3.5,25,bank);B(98,m,4,3.5,25,bank);
      }
      // Far roofline only: two pale layers of plain masses above the north
      // bank, no windows, no signs, nothing that can be approached.
      for(const [x,w,h] of [[16,18,8],[42,22,10],[70,20,7],[90,14,9]]){
        const wall=B(x,1.5,w,h,3,silhouette,{y:h/2,collide:false,occlude:false,ao:false});
        const roof=B(x,1.5,w+1.5,.7,3.8,concrete,{y:h+.35,collide:false,occlude:false,ao:false});
        if(x===42||x===70){wall.userData.noMerge=roof.userData.noMerge=true;(api.world.cueRoofs||(api.world.cueRoofs=[])).push(wall,roof);}
      }
      // A lower, broken inner embankment; the rails end against a mound.
      B(20,7,32,1.6,3,bank);B(80,7,32,1.6,3,bank);
      B(48.5,8.5,22,1.1,3,bank);

      // Two fictional track beds, x=42 and x=55, z=9-58: ballast, sleepers
      // and rails only. Long sight lines along them are the hazard.
      for(const x of [42,55]){
        B(x,33.5,4,.12,49,gravel,{y:.06,collide:false,low:true});
        for(let z=10.5;z<=57;z+=2.5)
          B(x,z,2.6,.14,.5,timber,{y:.16,collide:false,low:true});
        for(const dx of [-.75,.75])
          B(x+dx,33.5,.14,.18,49,steel,{y:.3,collide:false,low:true});
      }

      // Maintenance shed (21,41), 20x34, opening north, south and east
      // centre (each opening 6 wide). Fictional railway building.
      for(const z of [24,58])for(const x of [14.5,27.5])
        B(x,z,7,4.5,1,shedWall);
      B(11,41,1,4.5,34,shedWallLong);
      for(const z of [31,51])B(31,z,1,4.5,14,shedWallLong);
      B(21,41,22,.6,36,roofMetal,{y:5,collide:false,occlude:true,ao:false});
      B(21,41,4,.5,36,steel,{y:5.55,collide:false,occlude:true,ao:false});
      // Tool shelves split the interior sight line; exits stay on both sides.
      B(19,42,3,2.6,10,timber);
      B(15,30,3,1.1,2,timber,{low:true});
      B(26,52,3,1.1,2,timber,{low:true});

      // Empty platform: edge skirt, pale top, and the waiting wall
      // (77,42) 9x2 with a passable gap at each end.
      for(const x of [70.3,83.7])
        B(x,40,.6,1.2,34,platformEdge,{y:.6,collide:false});
      PL(77,40,13.6,33.6,platformTop,1.23);
      PL(71.6,40,.8,33.6,concrete,1.25);
      B(77,42,9,2.8,2,shedWall,{y:2.6});
      B(77,42,9.6,.4,2.6,roofMetal,{y:4.2,collide:false,ao:false});

      // Underpass: ceiling slab over the flat middle (the track beds pass
      // over it), edge curbs along the open trench so the surface route
      // goes around the mouths or through, and plain support pillars.
      B(48,20,24,.6,7,concrete,{y:-.3,collide:false,occlude:true,ao:false});
      for(const z of [16.8,23.2])
        B(48,z,24,.8,.6,concrete,{y:-.1,collide:false});
      for(const z of [17.3,22.7])
        B(47,z,42,.7,.6,concrete,{y:.35});
      for(const x of [42,54])for(const z of [17.9,22.1]){
        const q=p(x,z);
        api.cylinder(.35,.35,4.5,q.x,q.z,concrete,{y:-2.25,seg:10});
      }

      // Windbreak wall (19,73), 3x18, with both ends open.
      B(19,73,3,3.2,18,concrete);
      for(const z of [66,80])B(19,z,4,1,2,bank,{low:true});

      // Otherworld turntable: a black-water disc level with the ground,
      // radial seams, and a low stone rim everywhere except 8m-class gaps
      // to the west, north and east.
      const cq=p(49,77);
      api.cylinder(16,16,.08,cq.x,cq.z,blackWater,{y:.04,collide:false,seg:48});
      api.cylinder(3,3,.12,cq.x,cq.z,concrete,{y:.06,collide:false,seg:24});
      for(const ry of [0,Math.PI/4,Math.PI/2,3*Math.PI/4])
        B(49,77,26,.06,.35,concrete,{y:.1,collide:false,ry});
      for(let deg=0;deg<360;deg+=12){
        const gap=[0,180,270].some(g=>{
          const t=Math.abs(((deg-g)%360+360)%360);
          return Math.min(t,360-t)<18;
        });
        if(gap)continue;
        const a=deg*Math.PI/180;
        B(49+16*Math.cos(a),77+16*Math.sin(a),3.4,.7,.8,concrete,{ry:-a});
      }
      // Still black puddles on the fictional yard, away from the routes.
      PL(82,70,8,5,blackWater,.03);PL(14,88,9,5,blackWater,.03);

      // The red phone east of the disc, on the otherworld side. Placed
      // only: in this chapter it never rings.
      const pq=p(68,77);
      api.cylinder(.09,.09,1.1,pq.x,pq.z,steel,{y:.55,collide:false,seg:8});
      B(68,77,.7,1.3,.5,phone,{y:1.35,collide:false});
    }
  };
});
