'use strict';
// Chapter 04: Fuji Jukai. Design coordinates are metres from the
// north-west corner (100x100); p() converts them to centred game
// coordinates. Single heightfield: the west hollow is a shallow bowl,
// the wind cave is a dug groove roofed with occluding slabs, and the
// east surface road bends around the cave mouth so the two stay
// separated as designed. The white trunk at the centre is the landmark
// visible over the fog from every spoke.
ToukokuMaps.register('jukai',d=>{
  const p=(x,z)=>ToukokuMaps.local(d,x,z);
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const prof=(dist,a,b)=>clamp((b-dist)/(b-a),0,1);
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
        return {x:ax+(bx-ax)*t,z:az+(bz-az)*t,ang:Math.atan2(bz-az,bx-ax)};
      }
      acc+=len;
    }
  }
  const pathLen=pts=>pathInfo(pts,-999,-999).total;
  // Deterministic scatter so the forest is identical every load.
  let seed=20261230;
  const rand=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};

  // --- Design geometry -------------------------------------------------
  // Main loop road (design points; one added bend at (88,34) keeps the
  // east leg clear of the wind-cave groove, which the straight leg
  // (74,22)->(87,58) would have overlapped for ~25 m).
  const road=[[49,87],[17,69],[22,45],[36,19],[74,22],[88,34],[87,58],[69,81],[49,87]];
  // Spokes from the white trunk; the east spoke stops at the cave bank.
  const spokes=[
    [[51,49],[24,47]],[[51,49],[50,24]],
    [[51,49],[50,84]],[[51,49],[74,49]]
  ];
  // Wind cave, width 5, centre -5, 16 m ramps at both ends.
  const cave=[[75,25],[81,48],[71,76]];
  const caveTotal=pathLen(cave);                // ~53.5
  const caveDepth=s=>5*clamp(Math.min(s,caveTotal-s)/16,0,1);
  // West hollow (boss bowl), -1.5, easing back over ~6 m.
  function heightAtDesign(X,Z){
    const q=Math.hypot((X-22)/14,(Z-45)/13);
    let h=-1.5*prof(q,.55,1);
    const c=pathInfo(cave,X,Z);
    h=Math.min(h,-caveDepth(c.s)*prof(c.d,1.5,2.5));
    return h;
  }
  const surface=new ToukokuMaps.Surface(d.size,
    (x,z)=>heightAtDesign(x+50,z+50),{step:1});

  return {
    surface,
    textures:{
      ch04_bg_forest_canopy:'assets/map-textures/ch04_bg_forest_canopy.webp',
      ch04_ground_moss_lava:'assets/map-textures/ch04_ground_moss_lava.webp',
      ch04_prop_white_trunk:'assets/map-textures/ch04_prop_white_trunk.webp',
      ch04_wall_lava_rock:'assets/map-textures/ch04_wall_lava_rock.webp',
      ch04_wall_wind_cave:'assets/map-textures/ch04_wall_wind_cave.webp',
      common_prop_red_phone:'assets/map-textures/common_prop_red_phone.webp'
    },
    groundTexture:'ch04_ground_moss_lava',
    skyTexture:'ch04_bg_forest_canopy',
    // weather 'fog' scales fog to 0.55x/0.72x in applyEnv, so these
    // numbers land on the designed 14-45 m green-grey fog.
    env:{weather:'fog',fog:[0x5c6a5e,25,62],bg:0x39443c,
      hemiSky:0xaebfae,hemiGround:0x2c362a,hemiInt:1.55,
      moon:0xd6e4d2,moonInt:1.35,floor:'leaves',toward:.5,kinds:{}},
    player:p(49,87),boss:p(22,45),
    enemies:[p(18,66),p(68,23),p(80,52)],
    dress(api){
      const lava=api.material('ch04_wall_lava_rock',0x8d8a80,2,2);
      const lavaDark=api.material('ch04_wall_lava_rock',0x5f5c54,3,2);
      const caveWall=api.material('ch04_wall_wind_cave',0x7d7a72,2,1);
      const moss=api.material('ch04_ground_moss_lava',0x9aa88e,2,2);
      const pathMat=api.material('leafy_grass',0x8a9a72,2,2);
      const whiteTrunk=api.material('ch04_prop_white_trunk',0xffffff,1,3);
      const canopyBg=api.material('ch04_bg_forest_canopy',0x6d7f6a,2,1);
      const phoneMat=api.material('common_prop_red_phone',0xffffff,1,1);
      const bark=api.material('japanese_cedar_bark',0x5d4c38,1,2);
      const paleBark=api.material('japanese_cedar_bark',0xa79b84,1,2);
      const leaf=api.material('plant',0x46603e,2,2);
      const leafDark=api.material('ivy',0x33482f,2,2);
      const glow=api.material('ch04_wall_wind_cave',0x9fd8e8,1,1);
      const box=(w,h,dep,X,Z,mat,opts)=>{const q=p(X,Z);
        return api.box(w,h,dep,q.x,q.z,mat,opts);};
      const cyl=(rt,rb,h,X,Z,mat,opts)=>{const q=p(X,Z);
        return api.cylinder(rt,rb,h,q.x,q.z,mat,opts);};
      const sph=(r,X,y,Z,mat,opts)=>{const q=p(X,Z);
        return api.sphere(r,q.x,y,q.z,mat,opts);};
      const floorD=(X,Z)=>heightAtDesign(X,Z);
      function strip(pts,width,mat,yAt,stepLen=4,thick=.09){
        const total=pathLen(pts);
        for(let s=stepLen/2;s<total;s+=stepLen){
          const q=samplePath(pts,s);
          box(stepLen+.3,thick,width,q.x,q.z,mat,
            {y:yAt(s,q),ry:-q.ang,collide:false,ao:false});
        }
      }

      // --- Perimeter: lava-crack rock wall with dense trunks behind it.
      for(let n=0;n<10;n++){
        const m=5+n*10;
        box(10.4,4.2,4,m,2,lavaDark);
        box(10.4,4.2,4,m,98,lavaDark);
        box(4,4.2,10.4,2,m,lavaDark);
        box(4,4.2,10.4,98,m,lavaDark);
      }
      for(let n=0;n<24;n++){
        const m=4+n*4.1,h=8+((n*37)%4);
        for(const [X,Z] of [[m,1.6],[m,98.4],[1.6,m],[98.4,m]]){
          cyl(.34,.5,h,X,Z,n%3?paleBark:bark,{y:h/2-1,collide:false});
          if(n%2===0)sph(2.6,X,h+1.2,Z,leafDark);
        }
      }

      // --- Roads and spokes: pale trodden strips over the moss.
      strip(road,5.6,pathMat,(s,q)=>floorD(q.x,q.z)+.05,4);
      for(const sp of spokes)
        strip(sp,4.4,pathMat,(s,q)=>floorD(q.x,q.z)+.05,4);
      // Thinner moss toward the white trunk (design: pale approach).
      {const q=p(51,49);
       api.plane(17,17,q.x,q.z,moss,{y:.03});}

      // --- The white trunk landmark (51,49), diameter 3, height 13.
      cyl(1.15,1.5,13,51,49,whiteTrunk,{collide:true,seg:14});
      for(const [rx,rz,dx,dz] of [[.7,0,2.2,0],[-.7,0,-2.2,0],
                                   [0,.7,0,2.2],[0,-.7,0,-2.2]])
        cyl(.16,.3,5.5,51+dx,49+dz,whiteTrunk,
          {y:11.4,rx,rz,collide:false});
      sph(3.4,51,14.6,49,leaf);
      sph(2.4,48.4,13.4,47,leafDark);
      sph(2.4,53.6,13.4,51,leafDark);
      // Root flare stones around its base, clear of the spokes.
      for(const [X,Z] of [[47.8,45.8],[54.2,45.8],[47.8,52.2],[54.2,52.2]])
        sph(.8,X,.3,Z,lava);
      // The false white trunk: a single pale board in the north-east
      // trees, no collision (design anomaly, static version).
      box(1.3,9.5,.22,63,30,whiteTrunk,{y:4.75,ry:.5,collide:false,ao:false});

      // --- Wind cave: floor, roof slabs, blue guide lights, mouths.
      strip(cave,3.2,caveWall,s=>-caveDepth(s)+.06,3,.1);
      for(let s=10;s<caveTotal-8;s+=4){
        const q=samplePath(cave,s);
        box(4.5,.7,6.6,q.x,q.z,lavaDark,
          {y:-.05,ry:-q.ang,collide:false,occlude:true,ao:false});
      }
      for(let s=14;s<caveTotal-8;s+=9){
        const q=samplePath(cave,s);
        const nx=Math.sin(q.ang),nz=-Math.cos(q.ang);
        sph(.32,q.x+nx*1.8,-1.5,q.z+nz*1.8,glow);   // blue guide light
        box(.45,-(-caveDepth(s))-.4,.45,q.x-nx*2,q.z-nz*2,caveWall,
          {y:(-caveDepth(s)-.4)/2,ry:-q.ang,collide:false,ao:false});
      }
      for(const s of [3,caveTotal-3]){          // mouth stones
        const q=samplePath(cave,s);
        const nx=Math.sin(q.ang),nz=-Math.cos(q.ang);
        for(const side of[-1,1])
          sph(1.1,q.x+nx*3*side,floorD(q.x+nx*3*side,q.z+nz*3*side)+.5,
            q.z+nz*3*side,lava);
      }

      // --- Design cover: lava ridge, root stump, fallen log.
      for(let n=0;n<5;n++)                      // lava ridge (61,53) 7x15
        box(6.4-(n%2),2.9,3.4,61+(n%2?.5:-.4),47.5+n*2.9,lava,
          {ry:(n%2?.12:-.1)});
      cyl(3,3.4,1.5,36,65,bark,{collide:true,seg:14});   // root stump d6
      for(const [X,Z,ry] of [[32.6,62.6,.8],[39.4,62.6,-.8],
                             [32.6,67.4,-.8],[39.4,67.4,.8]])
        box(3.4,.8,1,X,Z,bark,{y:.35,ry,low:true});
      sph(1.6,36,1.9,65,leafDark);              // moss cap on the stump
      box(12,2.1,3,24,24,bark,{ry:.06});        // fallen log (24,24) 12x3
      cyl(1.05,1.05,.4,18.2,23.6,paleBark,{y:1.05,rz:Math.PI/2,collide:false});
      cyl(1.05,1.05,.4,29.8,24.4,paleBark,{y:1.05,rz:Math.PI/2,collide:false});
      sph(1.4,22,2.5,24,leafDark);
      sph(1.2,27,2.4,24.2,leaf);
      // Boss hollow dressing: lava teeth on the rim, clear of the fight.
      for(const [X,Z] of [[10,36],[12,55],[33,34],[34,56],[22,31.5]])
        box(3.4,2,2.6,X,Z,lava,{ry:X*.13});

      // --- Red phone north of the root stump (design position).
      box(.3,2.2,.3,36,60.6,bark,{collide:false,ao:false});
      box(.75,1.05,.28,36,60.25,phoneMat,{y:1.35,collide:false,ao:false});

      // --- Forest scatter, kept off roads, spokes, cave and spawns.
      const clearOf=(X,Z)=>{
        if(X<6||X>94||Z<6||Z>94)return false;
        if(pathInfo(road,X,Z).d<5)return false;
        if(pathInfo(cave,X,Z).d<6.5)return false;
        for(const sp of spokes)if(pathInfo(sp,X,Z).d<4.2)return false;
        if(Math.hypot(X-51,Z-49)<7)return false;          // white trunk
        if(Math.hypot(X-22,Z-45)<12.5)return false;       // boss hollow
        if(Math.hypot(X-49,Z-87)<7)return false;          // player
        if(Math.hypot(X-18,Z-66)<6)return false;
        if(Math.hypot(X-68,Z-23)<6)return false;
        if(Math.abs(X-61)<6&&Math.abs(Z-53)<10)return false;  // ridge
        if(Math.hypot(X-36,Z-65)<6.5)return false;        // stump+phone
        if(Math.abs(X-24)<8.5&&Math.abs(Z-24)<4.5)return false; // log
        if(Math.hypot(X-63,Z-30)<3.5)return false;        // false trunk
        return true;
      };
      const placed=[];
      let tries=0;
      while(placed.length<78&&tries<900){
        tries++;
        const X=6+rand()*88,Z=6+rand()*88;
        if(!clearOf(X,Z))continue;
        if(placed.some(([px,pz])=>Math.hypot(px-X,pz-Z)<4.6))continue;
        placed.push([X,Z]);
        const h=6.5+rand()*3.5,r=.3+rand()*.28,fl=floorD(X,Z);
        cyl(r*.8,r,h,X,Z,rand()<.28?paleBark:bark,
          {y:fl+h/2,collide:true,seg:9});
        sph(2+rand()*1.4,X,fl+h+1.1,Z,rand()<.5?leaf:leafDark);
        if(rand()<.4)sph(.7+rand()*.6,X+1.1,fl+.45,Z+.7,lava);
      }
      // Undergrowth clumps along the road edges (low, non-blocking).
      for(let s=6;s<pathLen(road);s+=9){
        const q=samplePath(road,s);
        const nx=Math.sin(q.ang),nz=-Math.cos(q.ang),side=(s/9)%2?1:-1;
        const X=q.x+nx*3.6*side,Z=q.z+nz*3.6*side;
        if(X<5||X>95||Z<5||Z>95)continue;
        if(pathInfo(cave,X,Z).d<4)continue;
        sph(.9,X,floorD(X,Z)+.5,Z,leafDark);
      }
      // Canopy-textured shade slabs high in the corners, above head
      // height, so the forest closes overhead without blocking paths.
      for(const [X,Z] of [[14,10],[86,10],[14,90],[86,90]])
        box(22,.4,14,X,Z,canopyBg,{y:10.5,collide:false,ao:false});
    }
  };
});
