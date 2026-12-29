'use strict';
// EX arena, 250x250, design coords NW-origin. Single heightfield:
// the underground lines are roofed trenches. Where a surface road
// crosses a trench the floor rises to a -1m saddle so both the road
// and the tunnel stay passable (instead of a bridge splitting the
// tunnel). The east bank is notched where the EW road passes, with
// a deck box over the notch.
ToukokuMaps.register('shurakai',d=>{
  const p=(x,z)=>ToukokuMaps.local(d,x,z);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const segDist=(x,z,x1,z1,x2,z2)=>{
    const dx=x2-x1,dz=z2-z1,t=clamp(((x-x1)*dx+(z-z1)*dz)/(dx*dx+dz*dz),0,1);
    return Math.hypot(x-(x1+dx*t),z-(z1+dz*t));};
  const lineDist=(x,z,pts)=>Math.min(...pts.slice(0,-1).map((a,i)=>
    segDist(x,z,a[0],a[1],pts[i+1][0],pts[i+1][1])));
  const NORTH=[[64,75],[88,75],[125,88],[162,75],[186,75]];
  const SOUTH=[[64,175],[88,175],[125,162],[162,175],[186,175]];
  const WEST=[[100,79.2],[94,110],[94,140],[100,170.8]];
  // Road/tunnel crossings raised to a saddle.
  const CROSS=[[125,88],[125,162],[94,125],[75,75],[175,75],[75,175],
    [175,175],[96.6,96.6],[96.6,153.4]];
  const rampX=x=>clamp((x-64)/24,0,1)*clamp((186-x)/24,0,1);
  function height(X,Z){
    // East bank +6, ramps at both ends, notch for the EW road.
    const bank=6*clamp((X-179)/2,0,1)*clamp((203-X)/2,0,1)
      *clamp((Z-80)/20,0,1)*clamp((170-Z)/20,0,1)
      *clamp((Math.abs(Z-125)-5)/14,0,1);
    // North-east black-rock hill, top +3.
    const hill=3*clamp((28-Math.hypot(X-193,Z-54))/20,0,1);
    // South-east sunken temple, centre -3.
    const q=Math.max(Math.abs(X-191),Math.abs(Z-192));
    const temple=-3*clamp((15-q)/9,0,1);
    let h=bank+hill+temple;
    // Underground trenches: flat core, linear banks (steep at -8,
    // walkable where a saddle raises the floor to -1).
    const base=h;
    const trench=(dist,half,depth)=>{
      const f=clamp((half+1.5-dist)/1.5,0,1);
      return f>0?base-8*depth*f:1e9;};
    const dN=lineDist(X,Z,NORTH),dS=lineDist(X,Z,SOUTH),dW=lineDist(X,Z,WEST);
    h=Math.min(h,trench(dN,3,rampX(X)));
    h=Math.min(h,trench(dS,3,rampX(X)));
    h=Math.min(h,trench(dW,2.5,1));
    // Saddles at road crossings: blend the trench floor up to a
    // -1m profile that ramps to 0 away from the trench centreline,
    // so both the road and the tunnel stay walkable.
    let w=0;
    for(const [cx,cz] of CROSS){
      const dist=Math.hypot(X-cx,Z-cz);
      if(dist<26){
        const t=clamp((dist-7)/19,0,1);
        w=Math.max(w,1-t*t*(3-2*t));
      }
    }
    if(w>0){
      const prox=clamp((8-Math.min(dN,dS,dW))/8,0,1);
      // Blend toward the saddle profile (-0.8 on the centreline,
      // 0 away from the trench): continuous across the mouth,
      // along the tunnel and out of the ramp exits.
      h=h*(1-w)-0.8*prox*w;
    }
    return h;
  }
  const surface=new ToukokuMaps.Surface(d.size,(x,z)=>height(x+125,z+125),{step:1});
  const T=id=>'assets/map-textures/'+id+'.webp';
  return {
    surface,
    textures:{
      ch11_bg_shura_sky:T('ch11_bg_shura_sky'),
      ch11_ground_arena_stone:T('ch11_ground_arena_stone'),
      ch11_prop_broken_torii:T('ch11_prop_broken_torii'),
      ch11_wall_black_rock:T('ch11_wall_black_rock'),
      ch11_wall_tunnel_blue:T('ch11_wall_tunnel_blue'),
      ch11_wall_tunnel_red:T('ch11_wall_tunnel_red'),
      ch02_wall_red_brick:T('ch02_wall_red_brick'),
      ch04_prop_white_trunk:T('ch04_prop_white_trunk'),
      ch04_wall_lava_rock:T('ch04_wall_lava_rock'),
      ch05_prop_blank_banner:T('ch05_prop_blank_banner'),
      ch10_prop_standing_stone:T('ch10_prop_standing_stone'),
      common_ground_dark_earth:T('common_ground_dark_earth'),
      common_wall_dark_wood:T('common_wall_dark_wood'),
      common_bg_fog_sky:T('common_bg_fog_sky')
    },
    groundTexture:'ch11_ground_arena_stone',skyTexture:'ch11_bg_shura_sky',
    env:{weather:'clear',fog:[0x26353e,45,115],bg:0x111b26,
      hemiSky:0x9fc8d0,hemiGround:0x45443e,hemiInt:1.9,
      moon:0xdce8f4,moonInt:2.1,floor:'concrete',toward:.5,kinds:{}},
    player:p(125,199),boss:p(125,125),
    enemies:[[50,76],[107,43],[199,60],[214,151],[182,211],[72,193],
      [43,139],[151,84]].map(a=>p(...a)),
    returns:[[125,45],[212,125],[125,215],[38,125]].map(a=>({...p(...a),r:10})),
    dress(api){
      const fogSky=api.material('common_bg_fog_sky',0xcfd8e2,3,1),
        rock=api.material('ch11_wall_black_rock',0xb8b8b8,2,2),
        rockDark=api.material('ch11_wall_black_rock',0x6e7278,3,3),
        torii=api.material('ch11_prop_broken_torii',0xd8c8c0,2,2),
        blue=api.material('ch11_wall_tunnel_blue',0xbac8dc,3,1),
        red=api.material('ch11_wall_tunnel_red',0xdcb8b0,3,1),
        brick=api.material('ch02_wall_red_brick',0xb8a8a0,3,2),
        banner=api.material('ch05_prop_blank_banner',0xe8c878,1,1),
        bannerRed=api.material('ch05_prop_blank_banner',0xc86858,1,1),
        trunk=api.material('ch04_prop_white_trunk',0xcac2b2,2,2),
        lava=api.material('ch04_wall_lava_rock',0x8a8078,2,2),
        standing=api.material('ch10_prop_standing_stone',0xa8aeb8,2,2),
        boards=api.material('common_wall_dark_wood',0x8a7458,2,2),
        earth=api.material('common_ground_dark_earth',0x7a6c58,4,4),
        roadMat=api.material('ch11_ground_arena_stone',0xd8d4c8,4,1),
        grass=api.material('leafy_grass',0x5a7050,8,4),
        gravel=api.material('gravel',0xa8a094,8,4);
      const box=(w,h,dep,x,z,mat,o={})=>{
        const q=p(x,z);return api.box(w,h,dep,q.x,q.z,mat,o);};
      const cyl=(rt,rb,h,x,z,mat,o={})=>{
        const q=p(x,z);return api.cylinder(rt,rb,h,q.x,q.z,mat,o);};
      const fl=(x,z)=>height(x,z);

      // Perimeter black-rock walls in the outer 4m band.
      for(let n=0;n<10;n++){
        const m=12.5+n*25;
        box(25.4,10,4,m,2,rockDark,{y:3.4});
        box(25.4,10,4,m,248,rockDark,{y:3.4});
        box(4,10,25.4,2,m,rockDark,{y:3.4});
        box(4,10,25.4,248,m,rockDark,{y:3.4});
      }

      box(220,26,1,125,6,fogSky,{y:12,collide:false,occlude:false,ao:false,cast:false});
      // Road strips following the terrain; skipped over open trench.
      function road(points,width,mat=roadMat,step=6){
        for(let i=0;i<points.length-1;i++){
          const [x1,z1]=points[i],[x2,z2]=points[i+1];
          const len=Math.hypot(x2-x1,z2-z1),n=Math.max(1,Math.round(len/step));
          const ry=Math.atan2(x2-x1,z2-z1);
          for(let k=0;k<n;k++){
            const t=(k+.5)/n,x=x1+(x2-x1)*t,z=z1+(z2-z1)*t,f=fl(x,z);
            if(f<-.45)continue;
            box(width,.12,len/n+.3,x,z,mat,{y:f+.05,ry,collide:false});
          }
        }
      }
      road([[125,33],[125,217]],16);                    // NS main road
      road([[33,125],[217,125]],16);                    // EW main road
      road([[33,33],[217,33],[217,217],[33,217],[33,33]],14); // outer ring
      road([[125,125],[33,33]],9);road([[125,125],[217,33]],9);
      road([[125,125],[33,217]],9);road([[125,125],[217,217]],9);
      // Inner ring r=51, splitting to r=44/58 around the diagonal gates.
      for(let a=0;a<Math.PI*2;a+=Math.PI/60){
        const diag=Math.min(...[45,135,225,315].map(g=>
          Math.abs(((a*180/Math.PI-g+540)%360)-180)));
        const radii=diag<11?[44,58]:[51];
        for(const r of radii){
          const x=125+Math.cos(a)*r,z=125+Math.sin(a)*r,f=fl(x,z);
          if(f<-.45)continue;
          box(r*.105+.3,.12,radii.length>1?6:10,x,z,roadMat,
            {y:f+.05,ry:-a-Math.PI/2,collide:false});
        }
      }
      // Great-circle paving rings.
      for(const r of [18,28,38])for(let a=0;a<Math.PI*2;a+=Math.PI/48){
        const x=125+Math.cos(a)*r,z=125+Math.sin(a)*r,f=fl(x,z);
        if(f<-.45)continue;
        box(r*.132+.3,.1,2.4,x,z,roadMat,{y:f+.04,ry:-a-Math.PI/2,collide:false});
      }

      // Broken gates on the diagonals (detour either side).
      for(const [x,z,ry] of [[89,89,Math.PI/4],[161,89,-Math.PI/4],
                             [89,161,-Math.PI/4],[161,161,Math.PI/4]]){
        box(10,3,4,x,z,brick,{ry});
        box(11,.7,4.6,x,z,torii,{y:3.3,ry,collide:false});
      }

      // Broken giant torii over the north road, before the trench.
      cyl(1.1,1.4,13,114,68,torii,{collide:true,seg:10});
      cyl(1.1,1.4,10.5,136,68,torii,{collide:true,seg:10});
      box(17,1.2,1.6,119,68,torii,{y:13.2,collide:false});
      box(9,1.1,1.5,136.5,68,torii,{y:11,collide:false});
      box(24,.9,1.2,125,68,torii,{y:9.4,collide:false});

      // West board-fence alley.
      for(const x of [49,65])for(const z of [90,108,142,160])
        box(2,3,10,x,z+(x===65?3:0),boards,{});

      // North flag plain: grass, flags at the corners only.
      {const q=p(125,54);api.plane(72,30,q.x,q.z,grass,{y:.03});}
      for(const [x,z,mat] of [[92,42,banner],[158,42,bannerRed],
                              [92,66,bannerRed],[158,66,banner]]){
        cyl(.14,.2,7.5,x,z,boards,{collide:true});
        box(3,4.2,.16,x+1.6,z,mat,{y:5.2,collide:false});
      }

      // North-west ruined block: brick courtyard, 8m openings,
      // collapsed north-east corner.
      for(const [x,z,w,dep,h] of [
        [46,43,8,1.2,4],[62,43,8,1.2,1.3],       // north wall
        [46,67,8,1.2,4],[62,67,8,1.2,4],         // south wall
        [42,47,1.2,8,4],[42,63,1.2,8,4],         // west wall
        [66,47,1.2,8,1.3],[66,63,1.2,8,4]])      // east wall
        box(w,h,dep,x,z,brick,{});
      box(6,1.1,5,54,55,earth,{ry:.4});          // rubble in courtyard

      // North-east hill rock and scattered lava crags.
      cyl(2.2,2.8,3.2,193,49,standing,{collide:true,seg:9});
      for(const [x,z] of [[178,40],[208,66],[176,62]])
        cyl(1.4,2,2.4,x,z,lava,{collide:true,seg:8});

      // East bank: stone fences on the west lip, deck over the road
      // notch, and the outer stair up the north lobe.
      box(1,1,8,182,105,standing,{});
      box(1,1,8,182,145,standing,{});
      box(22,.8,17,191,125,rock,{y:6.1,collide:false,occlude:true});
      for(const z of [116.5,133.5])
        box(20,6,1.4,191,z,rock,{y:3,collide:false,occlude:true});
      for(let i=0;i<8;i++){
        const t=(i+.5)/8,x=203-8*t,z=121-17*t;
        box(6,.3,3,x,z,standing,{y:fl(x,z)+.12,ry:Math.atan2(-8,-17),
          collide:false});
      }

      // South-west root maze: three root stumps with radiating roots.
      for(const [x,z] of [[51,183],[69,205],[49,199]]){
        cyl(3.2,4.2,3.6,x,z,trunk,{collide:true,seg:10});
        for(let k=0;k<5;k++){
          const a=k/5*Math.PI*2+x;
          box(5.5,.8,1.1,x+Math.cos(a)*5,z+Math.sin(a)*5,lava,
            {y:.35,ry:-a,collide:false});
        }
      }

      // South-east sunken temple: corner pillars and centre slab.
      for(const [x,z] of [[176,177],[206,177],[176,207],[206,207]])
        cyl(1.5,1.8,5.5,x,z,standing,{collide:true,seg:10});
      box(12,.25,12,191,192,roadMat,{y:-2.9,collide:false});
      box(4,1.6,2,191,192,standing,{ry:.2});

      // South start garden: gravel, gate pillars at both ends.
      {const q=p(125,199);api.plane(64,32,q.x,q.z,gravel,{y:.03});}
      for(const x of [93,157]){
        box(2,4.6,2,x,199,torii,{});
        box(3,.7,2.8,x,199,torii,{y:4.9,collide:false});
      }
      // Standing stones marking the circle's cardinal entries.
      for(const [x,z] of [[80,112],[170,112],[80,138],[170,138]])
        cyl(1,1.4,3.6,x,z,standing,{collide:true,seg:8});

      // Underground: roof slabs, wall pillars and entrance cheeks.
      // Roof is skipped over ramps and saddle crossings (open there).
      function tunnel(pts,mat,half,depthFn){
        for(let i=0;i<pts.length-1;i++){
          const [x1,z1]=pts[i],[x2,z2]=pts[i+1];
          const len=Math.hypot(x2-x1,z2-z1),n=Math.max(1,Math.round(len/6));
          const ry=Math.atan2(x2-x1,z2-z1);
          for(let k=0;k<n;k++){
            const t=(k+.5)/n,x=x1+(x2-x1)*t,z=z1+(z2-z1)*t;
            if(depthFn(x,z)<.8)continue;
            if(CROSS.some(([cx,cz])=>Math.hypot(x-cx,z-cz)<8))continue;
            // Roof rises with the saddle floor near crossings.
            const ry2=Math.max(-2.3,Math.min(1.2,fl(x,z)+3.4));
            box(half*2+5,.6,len/n+.4,x,z,mat,
              {y:ry2,ry,collide:false,occlude:true,ao:false});
          }
          // Pillars along both walls.
          const m=Math.max(1,Math.round(len/14));
          for(let k=0;k<=m;k++){
            const t=k/m,x=x1+(x2-x1)*t,z=z1+(z2-z1)*t;
            if(fl(x,z)>-6)continue;
            const px=Math.cos(ry),pz=-Math.sin(ry);
            for(const s of [-1,1])
              box(1.2,5.6,1.2,x+px*s*(half+.4),z+pz*s*(half+.4),mat,
                {y:-5.2,ry});
          }
        }
      }
      tunnel(NORTH,blue,3,x=>rampX(x));
      tunnel(SOUTH,red,3,x=>rampX(x));
      tunnel(WEST.slice(0,3),blue,2.5,()=>1);
      tunnel(WEST.slice(2),red,2.5,()=>1);
      // Entrance cheek walls flanking the four ramps, gap where the
      // diagonal road crosses each ramp.
      for(const zc of [75,175])for(const x0 of [64,186]){
        const dir=x0===64?1:-1;
        for(const s of [-1,1])for(let k=0;k<3;k++){
          const x=x0+dir*(4+k*8);
          if(Math.abs(x-(x0===64?75:175))<6)continue;
          const depth=-8*rampX(x);
          box(8.2,4.5,1.2,x,zc+s*5.6,rock,{y:depth+1.4});
        }
      }
      // White marker stones at the west junctions.
      for(const [x,z] of [[104,84],[104,166]])
        cyl(.8,1.1,2.6,x,z,standing,{collide:true,seg:8});
    }
  };
});
