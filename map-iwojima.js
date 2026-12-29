'use strict';
// Chapter 03: Iwojima. Design coordinates are metres from the north-west
// corner (100x100); p() converts them to the centred game coordinates.
// Single heightfield: the open trench is a dug groove, the underground
// passage is a deeper groove roofed with occluding slabs, and the two
// ground bridges are causeways raised to bridge height in the terrain
// itself (so the trench cannot be walked under a bridge; the trench
// loop and the connecting trench keep every branch reachable).
ToukokuMaps.register('iwojima',d=>{
  const p=(x,z)=>ToukokuMaps.local(d,x,z);
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  // 1 inside a, 0 outside b, linear between.
  const prof=(dist,a,b)=>clamp((b-dist)/(b-a),0,1);
  // Closest point on a polyline: distance, arc length, point, heading.
  function pathInfo(pts,x,z){
    let best={d:1e9,s:0,px:pts[0][0],pz:pts[0][1],ang:0},acc=0;
    for(let i=0;i<pts.length-1;i++){
      const [ax,az]=pts[i],[bx,bz]=pts[i+1];
      const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      const t=clamp(((x-ax)*dx+(z-az)*dz)/(len*len),0,1);
      const px=ax+dx*t,pz=az+dz*t,dist=Math.hypot(x-px,z-pz);
      if(dist<best.d)best={d:dist,s:acc+len*t,px,pz,ang:Math.atan2(dz,dx)};
      acc+=len;
    }
    best.total=acc;return best;
  }
  function samplePath(pts,s){
    let acc=0;
    for(let i=0;i<pts.length-1;i++){
      const [ax,az]=pts[i],[bx,bz]=pts[i+1];
      const len=Math.hypot(bx-ax,bz-az);
      if(s<=acc+len||i===pts.length-2){
        const t=clamp((s-acc)/len,0,1);
        return {x:ax+(bx-ax)*t,z:az+(bz-az)*t,ang:Math.atan2(bz-az,bx-ax),total:acc+len};
      }
      acc+=len;
    }
  }
  const pathLen=pts=>pathInfo(pts,-999,-999).total;

  // --- Design geometry -------------------------------------------------
  // Open trench, width 5, floor -2 (design ch.03).
  const trenchMain=[[20,71],[20,47],[36,47],[36,35],[73,35],[73,61],[57,61],[57,75]];
  const trenchLink=[[36,47],[57,47],[57,61]];
  // Ramps out of the trench: both south ends and (49,35) north, 8 m each
  // for the 2 m rise. The west retreat hollow is a 6 m dead end.
  const ramps=[
    {pts:[[20,71],[20,79]],from:2,to:0},
    {pts:[[57,75],[57,83]],from:2,to:0},
    {pts:[[49,35],[49,27]],from:2,to:0},
    {pts:[[20,52],[14,52]],from:2,to:2}
  ];
  // Underground passage, width 4.5, centre -5.5. Both mouths open in the
  // trench floor (-2); where it crosses the connecting trench at
  // (57,54) the single heightfield makes that crossing a junction at
  // trench depth instead of a pit across the trench. Depth therefore
  // grows from each portal (mouths + crossing) at 0.38 m per metre,
  // reaching -5.5 through the western/central run.
  const under=[[20,60],[36,60],[48,54],[73,54]];
  const underTotal=pathLen(under);              // ~54.4
  const crossS=16+Math.hypot(12,6)+9;           // arc length of (57,54)
  const underDepth=s=>Math.min(5.5,
    2+0.38*Math.min(s,Math.abs(s-crossS),underTotal-s));
  // Ground bridges (width 6): (36,41) east-west, (65,61) north-south.
  const bridges=[
    {cx:36,cz:41,alongX:true,span:[30,42]},
    {cx:65,cz:61,alongX:false,span:[57.5,67]}
  ];

  function heightAtDesign(X,Z){
    let depth=0;
    for(const pts of [trenchMain,trenchLink]){
      const q=pathInfo(pts,X,Z);
      depth=Math.max(depth,2*prof(q.d,1.5,2.5));
    }
    for(const r of ramps){
      const q=pathInfo(r.pts,X,Z);
      const t=q.total?q.s/q.total:0;
      depth=Math.max(depth,(r.from+(r.to-r.from)*t)*prof(q.d,1.5,2.5));
    }
    const u=pathInfo(under,X,Z);
    depth=Math.max(depth,underDepth(u.s)*prof(u.d,1.25,2.25));
    let h=-depth;
    // Bridge causeways: terrain itself rises to bridge height, with a
    // steep face along the trench so the underpass stays closed.
    for(const b of bridges){
      const across=b.alongX?Math.abs(Z-b.cz):Math.abs(X-b.cx);
      const along=b.alongX?X:Z;
      if(along>=b.span[0]&&along<=b.span[1])
        h=h+(0-h)*prof(across,2.6,3.4);
    }
    // South beach shelves gently into the surf.
    h-=0.6*clamp((Z-92)/6,0,1);
    return h;
  }
  const surface=new ToukokuMaps.Surface(d.size,
    (x,z)=>heightAtDesign(x+50,z+50),{step:1});

  return {
    surface,
    textures:{
      ch03_bg_black_beach:'assets/map-textures/ch03_bg_black_beach.webp',
      ch03_ground_black_sand:'assets/map-textures/ch03_ground_black_sand.webp',
      ch03_ground_trench_dirt:'assets/map-textures/ch03_ground_trench_dirt.webp',
      ch03_prop_sandbags:'assets/map-textures/ch03_prop_sandbags.webp',
      ch03_wall_volcanic_rock:'assets/map-textures/ch03_wall_volcanic_rock.webp',
      common_prop_red_phone:'assets/map-textures/common_prop_red_phone.webp'
    },
    groundTexture:'ch03_ground_black_sand',
    skyTexture:'ch03_bg_black_beach',
    env:{weather:'clear',fog:[0xc4c8c0,26,70],bg:0xb6bab2,
      hemiSky:0xe0e4da,hemiGround:0x4c4a44,hemiInt:1.85,
      moon:0xf2f0e4,moonInt:1.9,floor:'gravel',toward:.5,kinds:{}},
    player:p(43,89),boss:p(49,17),
    enemies:[p(20,49),p(83,68),p(49,54)],
    dress(api){
      const rock=api.material('ch03_wall_volcanic_rock',0x9a968e,2,2);
      const rockDark=api.material('ch03_wall_volcanic_rock',0x6e6a63,3,2);
      const sand=api.material('ch03_ground_black_sand',0x8a857c,3,3);
      const dirt=api.material('ch03_ground_trench_dirt',0xa89a84,2,1);
      const bags=api.material('ch03_prop_sandbags',0xb0a58e,2,1);
      const beach=api.material('ch03_bg_black_beach',0x9fb4ba,4,1);
      const phoneMat=api.material('common_prop_red_phone',0xffffff,1,1);
      const wood=api.material('japanese_wooden_wall',0x7a6a52,2,1);
      const bark=api.material('japanese_cedar_bark',0x6b5a44,1,2);
      const pale=api.material('damaged_plaster',0xd8d4c8,1,1);
      const box=(w,h,dep,X,Z,mat,opts)=>{const q=p(X,Z);
        return api.box(w,h,dep,q.x,q.z,mat,opts);};
      const cyl=(rt,rb,h,X,Z,mat,opts)=>{const q=p(X,Z);
        return api.cylinder(rt,rb,h,q.x,q.z,mat,opts);};
      const sph=(r,X,y,Z,mat,opts)=>{const q=p(X,Z);
        return api.sphere(r,q.x,y,q.z,mat,opts);};
      const floorD=(X,Z)=>heightAtDesign(X,Z);
      // Flat strip pieces laid along a polyline (floors, planks).
      function strip(pts,width,mat,yAt,stepLen=4,thick=.1){
        const total=pathLen(pts);
        for(let s=stepLen/2;s<total;s+=stepLen){
          const q=samplePath(pts,s);
          box(stepLen+.3,thick,width,q.x,q.z,mat,
            {y:yAt(s,q),ry:-q.ang,collide:false,ao:false});
        }
      }

      // --- Perimeter: black rock walls N/W/E, reef + surf to the south.
      for(let n=0;n<10;n++){
        const m=5+n*10;
        box(10.4,8,4,m,2,rockDark);
        box(4,8,10.4,2,m,rockDark);
        box(4,8,10.4,98,m,rockDark);
        box(10.4,3,4,m,98,rockDark);
      }
      {const q=p(50,95.5);
       api.plane(100,9,q.x,q.z,beach,{y:-.12});}
      {const q=p(50,91.6);
       api.plane(100,1.4,q.x,q.z,pale,{y:.04});}   // foam line

      // --- Trench floors and revetment.
      strip(trenchMain,3.2,dirt,()=>-1.94,4);
      strip(trenchLink,3.2,dirt,()=>-1.94,4);
      strip([[20,52],[14,52]],3,dirt,()=>-1.94,3);
      for(const r of ramps.slice(0,3))
        strip(r.pts,3.2,dirt,s=>-2+2*(s/8)+.06,2);
      // Timber revetment posts along the trench walls.
      for(const pts of [trenchMain,trenchLink]){
        const total=pathLen(pts);
        for(let s=3;s<total;s+=6){
          const q=samplePath(pts,s);
          const nx=Math.sin(q.ang),nz=-Math.cos(q.ang);
          for(const side of[-1,1]){
            const X=q.x+nx*2.1*side,Z=q.z+nz*2.1*side;
            if(floorD(X,Z)>-0.4)continue;      // bridge causeway / ramp
            box(.35,2.1,.35,X,Z,bark,{y:-1,ry:-q.ang,collide:false,ao:false});
          }
        }
      }
      // Sandbag parapets on the banks (clear of bridges, ramps, mouths).
      const bagRuns=[
        [23.6,55,1,4],[23.6,65,1,4],           // west trench, east bank
        [16.4,62,1,4],                          // west trench, west bank
        [55,38.6,4,1],[65,38.6,4,1],           // north trench, south bank
        [42,31.4,4,1],[60,31.4,4,1],           // north trench, north bank
        [69.4,42,1,4],[69.4,49,1,3],           // east trench, west bank
        [76.6,44,1,4],                          // east trench, east bank
        [45,50.6,4,1],                          // link trench, south bank
        [53.4,68,1,4],[60.6,71,1,3]            // south leg banks
      ];
      for(const [X,Z,w,dep] of bagRuns)
        box(w,1,dep,X,Z,bags,{low:true});
      // White stones marking the ramp edges.
      for(const [X,Z] of [[17.4,75],[22.6,75],[54.4,79],[59.6,79],
                          [46.4,31],[51.6,31],[17.4,79.5],[59.6,83.5],
                          [46.4,26.5],[51.6,26.5]])
        sph(.42,X,floorD(X,Z)+.3,Z,pale);

      // --- Underground passage: floor, roof slabs, supports, mouths.
      strip(under,3,dirt,s=>-underDepth(s)+.06,3);
      for(let s=6;s<underTotal-4;s+=4){
        if(Math.abs(s-crossS)<3.4)continue;     // open junction at link trench
        const q=samplePath(under,s);
        box(4.5,.7,6.4,q.x,q.z,rockDark,
          {y:-.05,ry:-q.ang,collide:false,occlude:true,ao:false});
      }
      for(let s=8;s<underTotal-4;s+=8){
        if(Math.abs(s-crossS)<5)continue;
        const q=samplePath(under,s),fl=-underDepth(s);
        const nx=Math.sin(q.ang),nz=-Math.cos(q.ang);
        for(const side of[-1,1])
          box(.4,-fl-.4,.4,q.x+nx*1.95*side,q.z+nz*1.95*side,bark,
            {y:(fl-.4)/2,ry:-q.ang,collide:false,ao:false});
        box(.45,.4,4.3,q.x,q.z,bark,
          {y:-.62,ry:-q.ang,collide:false,ao:false});   // crossbeam
      }
      for(const s of [2.5,underTotal-2.5]){     // mouth frames in trench
        const q=samplePath(under,s);
        const nx=Math.sin(q.ang),nz=-Math.cos(q.ang);
        for(const side of[-1,1])
          box(.5,3,.5,q.x+nx*2.2*side,q.z+nz*2.2*side,bark,
            {y:-.6,ry:-q.ang,collide:false,ao:false});
        box(.6,.5,5.2,q.x,q.z,wood,{y:.95,ry:-q.ang,collide:false,ao:false});
      }

      // --- Bridges: plank decks on the causeways, rails, piles.
      box(12.4,.22,6,36,41,wood,{y:.12,collide:false,ao:false});
      box(6,.22,10,65,62.2,wood,{y:.12,collide:false,ao:false});
      for(const side of[-1,1]){
        box(12.4,.5,.25,36,41+2.85*side,bark,{y:.55,collide:false,ao:false});
        box(.25,.5,10,65+2.85*side,62.2,bark,{y:.55,collide:false,ao:false});
      }
      for(const [X,Z] of [[33,38.6],[33,43.4],[39,38.6],[39,43.4],
                          [62.6,58.6],[67.4,58.6],[62.6,65.8],[67.4,65.8]])
        cyl(.28,.32,2.4,X,Z,bark,{y:-.9,collide:false});

      // --- Rock blocks and scattered boulders (design cover + dressing).
      box(8,3,5,29,66,rock,{ry:.15});           // design rock block
      box(7,3.6,7,80,31,rock,{ry:-.2});         // design rock block
      box(9,4.5,7,17,15,rockDark,{ry:.3});      // west rock shelf by boss
      box(9,4.5,7,82,14,rockDark,{ry:-.25});    // east rock shelf
      box(10,3,6,86,80,rock,{ry:.4});
      box(8,2.6,6,12,84,rock,{ry:-.3});
      box(7,2.4,5,11,33,rock,{ry:.2});
      box(6,2.2,5,89,52,rock,{ry:-.35});
      for(const [X,Z,r] of [[38,84,1.1],[70,86,1.3],[26,26,.9],[64,24,1],
                            [88,68,.9],[13,70,1],[45,68,.8],[84,40,.8]])
        sph(r,X,floorD(X,Z)+r*.45,Z,rock);
      // Crater-rim stones behind the boss plain.
      for(let n=0;n<7;n++){
        const X=32+n*5.6;
        box(4.5,2.2+(n%3)*.7,3,X,8.5,rockDark,{ry:(n%2?.18:-.14)});
      }
      // Broken posts and sandbag ring on the boss plain (low cover).
      for(const [X,Z] of [[36,20],[62,20],[36,12],[62,12]])
        cyl(.22,.28,2.6,X,Z,bark,{collide:true});
      box(6,1,1,40,25.5,bags,{low:true});
      box(6,1,1,58,25.5,bags,{low:true});

      // --- Red phone in the west retreat hollow (design position).
      box(.3,2.2,.3,15.2,50.1,bark,{y:-.95,collide:false,ao:false});
      box(.75,1.05,.28,15.2,50.45,phoneMat,{y:-.85,collide:false,ao:false});
      // Sandbag seat and a fallen beam in the hollow.
      box(2.4,.8,1,15.5,53.6,bags,{y:-1.6,low:true});
      box(4,.35,.35,16.5,51.2,wood,{y:-1.75,ry:.5,collide:false,ao:false});

      // --- Beach dressing: driftwood, crates, dark sand mounds.
      box(5,.5,.6,30,88,sand,{ry:.4,low:true});
      box(4,.5,.6,62,90,sand,{ry:-.3,low:true});
      box(1.6,1.6,1.6,50,84,wood,{ry:.3});
      box(1.3,1.3,1.3,51.8,84.6,wood,{ry:-.2});
      cyl(.18,.22,3.4,36,86,bark,{collide:true});
    }
  };
});
