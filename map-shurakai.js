'use strict';
// First live consumer of the common map API. This is the playable base
// layout, not the final art pass in MAP_DESIGN.md.
ToukokuMaps.register('shurakai',d=>{
  const p=(x,z)=>ToukokuMaps.local(d,x,z);
  const slope=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
  const surface=new ToukokuMaps.Surface(d.size,(x,z)=>{
    // Open-ended below-grade passage. Its side banks are steep, while
    // both ends are continuous ramps (8m over 24m). Roof over the middle.
    const depth=Math.min(slope(x,-72,-48),slope(-x,-72,-48));
    const cross=1-slope(Math.abs(z+50),4,6);
    const hill=Math.max(0,1-Math.abs(x-66)/24)*Math.max(0,1-Math.abs(z-20)/28);
    return -8*depth*cross+6*hill;
  },{step:1});
  return {
    surface,
    textures:{
      ch11_ground_arena_stone:'assets/map-textures/ch11_ground_arena_stone.webp',
      ch11_wall_black_rock:'assets/map-textures/ch11_wall_black_rock.webp',
      ch11_wall_tunnel_blue:'assets/map-textures/ch11_wall_tunnel_blue.webp',
      ch11_bg_shura_sky:'assets/map-textures/ch11_bg_shura_sky.webp'
    },
    groundTexture:'ch11_ground_arena_stone',skyTexture:'ch11_bg_shura_sky',
    env:{...{weather:'clear',fog:[0x26353e,45,115],bg:0x111b26,hemiSky:0x9fc8d0,hemiGround:0x45443e,hemiInt:1.9,moon:0xdce8f4,moonInt:2.1,floor:'concrete',toward:.5,kinds:{}}},
    player:p(125,199),boss:p(125,125),
    enemies:[[50,76],[107,43],[199,60],[214,151],[182,211],[72,193],[43,139],[151,84]].map(a=>p(...a)),
    returns:[[125,45],[212,125],[125,215],[38,125]].map(a=>({...p(...a),r:10})),
    dress(api){
      const {box,material}=api;
      const wall=material('ch11_wall_black_rock',0xb8b8b8,2,2),
        wood=material('japanese_wooden_wall',0x67615a,2,2),
        brick=material('damaged_plaster',0x817c75,2,2),
        roof=material('ch11_wall_tunnel_blue',0xbac1cc,3,2);
      function block(x,z,w,h,length,mat=wall,opts={}){
        const q=p(x,z);
        return box(w,h,length,q.x,q.z,mat,opts);
      }
      // Four sides have continuous physical barriers. No sector fence.
      for(let n=0;n<10;n++){
        const m=12.5+n*25;
        block(m,2,25,8,4);block(m,248,25,8,4);
        block(2,m,4,8,25);block(248,m,4,8,25);
      }
      for(const [x,z] of [[89,89],[161,89],[89,161],[161,161]])
        block(x,z,10,3,4,wall);
      // The west area has parallel cover with gaps and paths to the centre.
      for(const x of [49,65])for(const z of [90,108,142,160])
        block(x,z+(x===65?3:0),2,3,10,wood);
      for(const [x,z] of [[51,183],[69,205],[49,199],[193,54]]){
        block(x,z,6,4,5,wall,{ry:.4});
      }
      // Northwestern ruin, each wall split to make two exits per axis.
      for(const side of [-1,1]){
        for(const offset of [-8,8]){
          block(54+offset,55+side*12,8,4,1,brick);
          block(54+side*12,55+offset,1,4,8,brick);
        }
      }
      // The passage floor is at -8 here. Do not put a second walkable
      // floor on this roof until the game uses floor-tagged actors.
      block(125,75,34,.6,12,roof,{y:-.3,collide:false,occlude:true,ao:false});
      for(const x of [109,141]){
        for(const z of [70,80])block(x,z,1.4,8,1.4,wall,{y:-4,ao:false,collide:false});
      }
    }
  };
});
