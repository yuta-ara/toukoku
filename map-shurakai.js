'use strict';
// EX arena, 250x250, design coords NW-origin. Single heightfield.
// The former underground lines (north/south/west trenches, -8m)
// are filled in: the whole basin floor is walkable ground, so
// nobody falls into a hole they cannot jump out of. The east
// bank is notched where the EW road passes, with a deck box
// over the notch.
ToukokuMaps.register('shurakai',d=>{
  const p=(x,z)=>ToukokuMaps.local(d,x,z);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function height(X,Z){
    // East bank +6, ramps at both ends, notch for the EW road.
    const bank=6*clamp((X-179)/2,0,1)*clamp((203-X)/2,0,1)
      *clamp((Z-80)/20,0,1)*clamp((170-Z)/20,0,1)
      *clamp((Math.abs(Z-125)-5)/14,0,1);
    // North-east black-rock hill, top +3.
    const hill=3*clamp((28-Math.hypot(X-193,Z-54))/20,0,1);
    // South-east sunken temple, centre -3 (gentle 9m slopes,
    // walkable in and out; not a pit).
    const q=Math.max(Math.abs(X-191),Math.abs(Z-192));
    const temple=-3*clamp((15-q)/9,0,1);
    return bank+hill+temple;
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
      // ch11_wall_tunnel_blue / ch11_wall_tunnel_red are no
      // longer declared: the underground they lined is filled.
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
    env:{weather:'clear',fog:[0x587080,45,115],bg:0x364c5e,
      hemiSky:0xb4d8de,hemiGround:0x706e62,hemiInt:2.45,
      moon:0xdce8f4,moonInt:2.5,floor:'concrete',toward:.5,kinds:{}},
    // The hero starts at the west edge, centre height, and
    // the roster placement keeps every enemy at least 100m
    // from this point, so the arena never opens surrounded.
    // The boss at the centre is 109m away.
    player:p(16,125),boss:p(125,125),
    enemies:[[50,76],[107,43],[199,60],[214,151],[182,211],[72,193],
      [43,139],[151,84]].map(a=>p(...a)),
    returns:[[125,45],[212,125],[125,215],[38,125]].map(a=>({...p(...a),r:10})),
    dress(api){
      const fogSky=api.material('common_bg_fog_sky',0xcfd8e2,3,1),
        rock=api.material('ch11_wall_black_rock',0xb8b8b8,2,2),
        rockDark=api.material('ch11_wall_black_rock',0x6e7278,3,3),
        torii=api.material('ch11_prop_broken_torii',0xd8c8c0,2,2),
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
      // Road strips following the terrain.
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

      // Broken giant torii over the north road.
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

      // West start garden: gravel, gate pillars at both
      // ends, matching the hero's west-edge start. The old
      // south departure garden moved here with the start.
      {const q=p(16,125);api.plane(24,64,q.x,q.z,gravel,{y:.03});}
      for(const z of [93,157]){
        box(2,4.6,2,16,z,torii,{});
        box(2.8,.7,3,16,z,torii,{y:4.9,collide:false});
      }
      // The return point at the very centre: a gold ring
      // the hero stands in to go back to the story. Four
      // torii pillars and light beams make it read from
      // across the great circle, and the ring itself is
      // flat and open so a boss fight can cross it --
      // leaving is standing in it, not touching it.
      cyl(2.6,2.6,.18,125,125,banner,{y:.09,collide:false,seg:24});
      for(let a=0;a<Math.PI*2;a+=Math.PI/24){
        const x=125+Math.cos(a)*3.1,z=125+Math.sin(a)*3.1;
        box(.85,.22,.5,x,z,bannerRed,{y:.11,ry:-a-Math.PI/2,collide:false});
      }
      for(const [x,z] of [[121.6,121.6],[128.4,121.6],
                          [121.6,128.4],[128.4,128.4]]){
        box(.7,3.4,.7,x,z,torii,{});
        box(1.1,.35,1.1,x,z,banner,{y:3.55,collide:false});
      }
      for(const [x,z] of [[125,122.2],[125,127.8],
                          [122.2,125],[127.8,125]])
        box(.22,7,.22,x,z,banner,{y:3.5,collide:false});

      // Standing stones marking the circle's cardinal entries.
      for(const [x,z] of [[80,112],[170,112],[80,138],[170,138]])
        cyl(1,1.4,3.6,x,z,standing,{collide:true,seg:8});

      // (The underground roof slabs, tunnel pillars and entrance
      // cheek walls that stood here are gone with the trenches:
      // filled ground needs no lining and leaves no hole to
      // fall into. The two white marker stones at the old west
      // junctions stay as plain standing stones.)
      for(const [x,z] of [[104,84],[104,166]])
        cyl(.8,1.1,2.6,x,z,standing,{collide:true,seg:8});
    }
  };
});
