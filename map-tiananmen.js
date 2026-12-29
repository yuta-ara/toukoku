'use strict';
// Chapter 07: an empty, rain-washed plaza between two raised corridors.
// No people, crowds, text or re-enacted scenes: only stone, pillars,
// water and a distant gate silhouette. Design coordinates are measured
// from the north-west corner; p() converts them to centred game space.
ToukokuMaps.register('tiananmen',d=>{
  const p=(x,z)=>ToukokuMaps.local(d,x,z);
  const clamp01=v=>Math.max(0,Math.min(1,v));
  const ramp=(v,a,b)=>clamp01((v-a)/(b-a));
  // 1 inside [a,b], feathering to 0 just outside it. A short feather on a
  // 2m rise is a deliberate wall edge; the stairs use a long ramp instead.
  const band=(v,a,b,f)=>ramp(v,a-f,a)*ramp(b+f-v,0,f);
  const STAIRS=[22,50,78];
  const surface=new ToukokuMaps.Surface(d.size,(x,z)=>{
    const X=x+50,Z=z+50;
    // East and west corridors, x=14 and x=86, width 12, z=15-85, floor +2.
    const corridor=2*Math.max(band(X,8,20,1.2),band(X,80,92,1.2))*band(Z,15,85,1.2);
    // North terrace joining the corridors, widened around the stone screen.
    const terrace=2*band(X,14,86,1.2)*band(Z,12,18,1.2);
    const screenBay=2*band(X,43,57,1.2)*band(Z,9,21,1.2);
    // Stairs: width 8, run 8 for a 2m rise, at z=22, 50 and 78.
    let stairs=0;
    for(const c of STAIRS){
      const across=band(Z,c-4,c+4,1);
      stairs=Math.max(stairs,
        2*clamp01((28-X)/8)*ramp(X,18,20)*across,
        2*clamp01((X-72)/8)*ramp(82-X,0,2)*across);
    }
    return Math.max(corridor,terrace,screenBay,stairs);
  },{step:1});
  return {
    surface,
    textures:{
      ch07_bg_empty_plaza:'assets/map-textures/ch07_bg_empty_plaza.webp',
      ch07_ground_stone_pavement:'assets/map-textures/ch07_ground_stone_pavement.webp',
      ch07_roof_tile_far:'assets/map-textures/ch07_roof_tile_far.webp',
      ch07_wall_red_pillar:'assets/map-textures/ch07_wall_red_pillar.webp',
      common_prop_red_phone:'assets/map-textures/common_prop_red_phone.webp'
    },
    groundTexture:'ch07_ground_stone_pavement',skyTexture:'ch07_bg_empty_plaza',
    // Rain has just stopped: thin blue light, fog 48-95, long sight lines.
    env:{weather:'fograin',fog:[0xbccdd8,87,132],bg:0xaec2d0,hemiSky:0xd0e0ea,
      hemiGround:0x5a626a,hemiInt:2.05,moon:0xdfeaf2,moonInt:1.7,
      floor:'concrete',toward:.5,kinds:{still:1}},
    player:p(50,88),boss:p(50,49),
    enemies:[[14,35],[86,66],[51,24]].map(a=>p(...a)),
    dress(api){
      const red=api.material('ch07_wall_red_pillar',0xffffff,1,2),
        redWall=api.material('ch07_wall_red_pillar',0xd8c8c4,6,2),
        tile=api.material('ch07_roof_tile_far',0xffffff,8,3),
        tileSmall=api.material('ch07_roof_tile_far',0xe8ecee,4,1),
        stone=api.material('ch07_ground_stone_pavement',0xcfd4d8,6,6),
        screenStone=api.material('mossy_stone_wall',0xb9beb9,4,1),
        outerWall=api.material('concrete_wall_008',0x9aa4ac,10,2),
        water=api.material('ch07_bg_empty_plaza',0xbdd2e2,2,2),
        phone=api.material('common_prop_red_phone',0xffffff,1,1);
      // Box in design coordinates.
      const B=(x,z,w,h,dep,mat,opts={})=>{
        const q=p(x,z);return api.box(w,h,dep,q.x,q.z,mat,opts);
      };
      const PL=(x,z,w,dep,mat,y)=>{
        const q=p(x,z);return api.plane(w,dep,q.x,q.z,mat,{y});
      };

      // Perimeter: a continuous alien wall on all four sides, inside the
      // outer 4m band, so the visible barrier matches the map limit.
      for(let n=0;n<4;n++){
        const m=12.5+n*25;
        B(m,2,25,7,4,outerWall);B(m,98,25,7,4,outerWall);
        B(2,m,4,7,25,outerWall);B(98,m,4,7,25,outerWall);
      }
      // Water basins between the outer wall and each corridor, with a low
      // curb so the drop from the corridor edge reads as a boundary.
      for(const x of [6,94])PL(x,50,3.6,70,water,.04);
      for(const x of [7.9,92.1])B(x,50,.4,.5,70,screenStone);
      for(const x of [24,76])PL(x,7,14,6,water,.04);

      // Corridor floors and roofs. The roof occludes sight and shots from
      // above but never blocks the walkway underneath it.
      for(const x of [14,86]){
        PL(x,50,11.6,69.6,stone,2.03);
        B(x,50,14.5,.7,72,tile,{y:8,collide:false,occlude:true,ao:false});
        B(x,50,3,.6,72,tileSmall,{y:8.6,collide:false,occlude:true,ao:false});
        // Solid outer wall: the corridor is a hiding place, not a shortcut
        // out of the map.
        B(x===14?8.6:91.4,50,1.2,4.6,70,redWall);
        // Inner colonnade, opened wide at each stair landing.
        for(let z=18;z<=82;z+=7){
          if(STAIRS.some(c=>Math.abs(z-c)<6))continue;
          B(x===14?19.6:80.4,z,1,4.6,1,red);
        }
        // 3x3 corner pillars on the corridor centre line; both sides pass.
        for(const z of [32,42,60,70]){
          B(x,z,3,5.4,3,red);
          B(x,z,3.6,.5,3.6,tileSmall,{y:7.65,collide:false,ao:false});
        }
      }

      // North terrace floor, its stone screen, and a low curb marking the
      // drop to the plaza (the steep edge itself is the barrier).
      PL(50,15,71.6,5.6,stone,2.03);
      PL(50,15,13.6,11.6,stone,2.04);
      B(50,15,12,3.4,2,screenStone);
      B(50,15,13,.5,2.8,tileSmall,{y:5.65,collide:false,ao:false});
      for(const x of [33,67])B(x,18.6,18,.45,.6,screenStone,{y:2.22,collide:false});

      // Distant gate silhouette behind the terrace: plain masses only,
      // no lettering, no figures, nothing to interact with.
      B(50,6,30,6,2.5,redWall);
      for(const x of [36,64])B(x,6,4,9,4,red);
      for(const x of [40,45,55,60]){
        const q=p(x,7.6);
        api.cylinder(.7,.7,7,q.x,q.z,red,{y:3.5,collide:false,seg:10});
      }
      B(50,6,36,1,7,tile,{y:9.8,collide:false,occlude:true,ao:false});
      B(50,6,26,.9,6,tileSmall,{y:11.6,collide:false,occlude:true,ao:false});

      // Puddles on the open stone: fixed sky-coloured planes, walkable.
      // The boss ground itself stays empty of obstacles on all four sides.
      PL(35,35,10,6,water,.03);PL(65,62,12,7,water,.03);
      PL(50,82,14,5,water,.03);PL(38,68,8,5,water,.03);
      PL(64,30,9,5,water,.03);

      // South stone gate frame behind the start, for orientation only.
      for(const x of [38,62]){
        B(x,92,2,4.4,2,screenStone);
        B(x,92,2.6,.5,2.6,tileSmall,{y:4.65,collide:false,ao:false});
      }

      // The red phone under the east eaves, clear of the south stair.
      const pq=p(89,84);
      api.cylinder(.09,.09,1.1,pq.x,pq.z,red,{y:2.55,collide:false,seg:8});
      B(89,84,.7,1.3,.5,phone,{y:3.35,collide:false});
    }
  };
});
