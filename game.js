
"use strict";
const surfacePaths={},soundPaths={},BGM_TRACKS={};
surfacePaths.fusion="assets/textures/fusion_diff.webp";
for(const el of document.getElementById('mediaPaths').content.querySelectorAll('[src]')){
 const id=el.dataset.key, path=el.getAttribute('src');
 if(el.tagName==='IMG')surfacePaths[id.replace(/_diff$/,'')]=path;
 else if(['clang','slice','wail'].includes(id))soundPaths[id]=path;
 else BGM_TRACKS[id]=path;
}
const images=new Map(),materialsByName=new Map(),inFlight=new Map();
const nextPaint=()=>new Promise(ok=>{
 const frame=requestAnimationFrame(()=>{clearTimeout(timer);ok()});
 const timer=setTimeout(()=>{cancelAnimationFrame(frame);ok()},32)
});
let preparedMap=false, startup,booting=false,finished=0,bootError;
function issue(e){
 const b=document.getElementById('errBox');
 b.style.cssText='display:block;position:fixed;inset:10px 10px auto;z-index:99999;background:#270909;color:white;padding:12px;overflow-wrap:anywhere';
 b.textContent='読み込みエラー　'+(e.message||e)+'　ページを再読み込みしてください';
}
window.addEventListener('unhandledrejection',e=>issue(e.reason));
/* Loading shows one line and a bar, never what is being loaded:
   the player only needs to know it is loading and how far along. */
function showLoading(){
 const box=document.getElementById('loading');
 const fill=document.getElementById('loadFill'),pct=document.getElementById('loadPct');
 if(fill)fill.style.width='0%';
 if(pct)pct.textContent='0%';
 box.classList.add('on');
}
async function phase(n){
 if([29,53,76,88,97,100].includes(n))performance.mark('boot'+n);
 const fill=document.getElementById('loadFill'),pct=document.getElementById('loadPct');
 const v=Math.max(0,Math.min(100,Math.round(n)));
 if(fill)fill.style.width=v+'%';
 if(pct)pct.textContent=v+'%';
 await nextPaint();
}
function loadSurface(name){
 if(!inFlight.has(name))inFlight.set(name,(async()=>{
   const url=surfacePaths[name]||surfacePaths.shroud||surfacePaths.silk;if(!url)throw Error('画像未登録 '+name);if(!surfacePaths[name])console.warn('画像未登録のため代替使用',name);
   const img=new Image();img.crossOrigin='anonymous';img.src=url;
   await timed(img.decode(),name+'.webp');
   images.set(name,img);
   for(const t of materialsByName.get(name)||[]){t.image=img;t.needsUpdate=true}
 })());
 return inFlight.get(name)
}
async function timed(task,label){
 let id;
 try{return await Promise.race([task,new Promise((_,fail)=>id=setTimeout(()=>fail(Error('タイムアウト')),15000))])}
 catch(e){throw Error(label+' '+e.message)}finally{clearTimeout(id)}
}
let firstMusic;
async function prepare(){
 const names='fusion enemy_normal_cloth enemy_normal_skin enemy_normal_hair enemy_swift_cloth enemy_swift_skin enemy_swift_hair enemy_still_cloth enemy_still_skin enemy_still_hair enemy_screamer_cloth enemy_screamer_skin enemy_screamer_hair enemy_brute_cloth enemy_brute_skin enemy_brute_hair enemy_tough_cloth enemy_tough_skin enemy_tough_hair enemy_god_cloth enemy_god_skin enemy_god_hair enemy_god_accent tunnel wet ceiling cabinet door2 storm blade silk shroud normal brute swift tough screamer still inu_rear inu_sliding inu_closed inu_prayers rusty_metal_02 brown_leather denim_fabric concrete_block_wall concrete_wall_008 rusted_shutter damaged_plaster asphalt_02'.split(' ');
 const decoder=new OfflineAudioContext(2,1,44100);
 const audio=async path=>timed((async()=>{
   const res=await fetch(path);if(!res.ok)throw Error('HTTP '+res.status);
   return decoder.decodeAudioData(await res.arrayBuffer())
 })(),path);
 const jobs=[async()=>{firstMusic=await audio(BGM_TRACKS.area0)},...names.map(n=>()=>loadSurface(n)),
 ...Object.entries(soundPaths).map(([key,path])=>async()=>{_sfxBufs[key]=await audio(path);_sfxReady++})];
 const count=jobs.length;
 await Promise.all(Array.from({length:4},async()=>{
   while(jobs.length){const job=jobs.shift();
     try{await job()}catch(e){console.warn('素材読み込み失敗、続行',e.message);
       inFlight.forEach((v,k)=>{if(!images.has(k))inFlight.delete(k)});
       try{await job()}catch(e2){console.warn('素材再試行も失敗、続行',e2.message)}}
     finished++;
     if(booting)await phase(2+Math.floor(26*finished/count),'素材');
     else await nextPaint()
   }
 }));
}
async function titleSetup(){
 await prepare();
 await nextPaint();
 await loadMap("world");preparedMap=true;
}
async function restOfWorld(){
 for(const name of Object.keys(surfacePaths)){
   if(images.has(name))continue;
   await nextPaint();
   try{await loadSurface(name)}catch(e){issue(e)}
 }
}
function firstDeck(){
 const gain=AC.createGain();gain.gain.value=0;gain.connect(AC.destination);
 let node,offset=0,at;
 return {paused:true,get volume(){return gain.gain.value},set volume(v){gain.gain.value=v},
 getAttribute(){return 'area0'},play(){
   if(!this.paused)return;
   if(!firstMusic)return;node=AC.createBufferSource();node.buffer=firstMusic;node.loop=true;node.connect(gain);
   at=AC.currentTime;node.start(0,offset);this.paused=false;
 },pause(){if(this.paused)return;offset=firstMusic?(offset+AC.currentTime-at)%firstMusic.duration:0;node.stop();node.disconnect();this.paused=true}}
}
async function warm(){
 camera.position.set(player.x,player.camH+player.groundH,player.z);
 camera.rotation.set(player.pitch,player.yaw,0,'YXZ');camera.updateMatrixWorld();
 const maps=new Set();
 scene.traverseVisible(o=>{for(const m of [].concat(o.material||[]))if(m.map?.image?.width)maps.add(m.map)});
 let i=0;
 for(const map of maps){
   if(i%4===0)await phase(76+Math.floor(i*11/maps.size),'画像転送');
   renderer.initTexture?.(map);i++;
 }
 await phase(88,'光と影');
 if(renderer.compileAsync){
   const layer=new THREE.Group(),byType=new Map();
   scene.traverseVisible(o=>{if(o.isMesh&&!Array.isArray(o.material)){
    const m=o.material,k=[m.type,!!m.map,!!m.alphaTest,!!m.emissiveMap,!!m.vertexColors,!!o.isInstancedMesh,m.side].join();
    byType.set(k,o)
   }});
   const samples=Array.from(byType.values());
   for(let j=0;j<samples.length;j+=5){
     layer.children=samples.slice(j,j+5);
     await timed(renderer.compileAsync(layer,camera,scene),'シェーダー');
     await phase(89+Math.floor(7*j/samples.length),'描画準備')
   }
 }
 await phase(97,'初回描画');renderScene();await phase(100,W?.mapRuntime?.definition.name||'犬鳴トンネル');
}

window.addEventListener("error",function(e){
  /* an error is shown, never swallowed to keep the screen
     clean: hiding it would only hide a crash */
  try{console.error(e.message||e.type);}catch(err){}
  var b=document.getElementById("errBox"); b.style.display="block";
  b.textContent="エラー: "+(e.message||e.type);
});
var _elCache={};
var $=function(id){
  var el=_elCache[id];
  if(el&&el.isConnected)return el;
  el=document.getElementById(id);
  if(el)_elCache[id]=el;
  return el;
};
var clamp=function(v,a,b){return Math.max(a,Math.min(b,v));};
var lerp=function(a,b,t){return a+(b-a)*t;};
var rand=function(a,b){return a+Math.random()*(b-a);};
/* deterministic 0..1 from position: stage dressing (lit windows,
   trees, rocks, texture offsets) must rebuild identically every
   load, or the same street changes brightness between visits */
var hash01=function(a,b,c){
  var x=Math.sin(a*127.1+b*311.7+(c||0)*74.7)*43758.5453;
  return x-Math.floor(x);};
var dist2d=function(ax,az,bx,bz){var dx=ax-bx,dz=az-bz;return Math.sqrt(dx*dx+dz*dz);};
function angLerp(a,b,t){var d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return a+d*clamp(t,0,1);}
var reducedMotion=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/* Exact operation counters, and no per-frame section timers.
   In the audit browser performance.now() is quantized to 16ms
   steps and each call advances that clock, so timing every
   section every frame both reported multiples of 16ms and made
   the frame itself hundreds of ms longer: the measurement was
   the cost. Counters are exact and free; per-call costs come
   from the slope microbenchmark in the perf scene (time N and
   2N iterations, divide the difference), which cancels the
   timer quantum and any per-call clock advance. */
var perfCounters={frames:0,substeps:0,repathMain:0,repathExtra:0,
  repathSkipped:0,directPath:0,astarCalls:0,astarExpanded:0,
  astarMs:0,losCalls:0,losCandidates:0,colQueries:0,colCandidates:0,
  pointBlocked:0,resolveCalls:0,hudCalls:0,minimapDraws:0,
  ghostVisualCalls:0,safeVisualCalls:0,lampCullCalls:0,
  lampCullChildren:0,domWrites:0};
var perfSections={};
function perfSectionMs(name,ms){
  var sec=perfSections[name]||(perfSections[name]={ms:0,n:0,max:0});
  sec.ms+=ms;sec.n++;if(ms>sec.max)sec.max=ms;
}
function perfSection(name,t0){perfSectionMs(name,performance.now()-t0);}
function perfResetCounters(){
  for(var k in perfCounters)perfCounters[k]=0;
  perfSections={};
}

/* ================= tuning constants ================= */
var CFG={
  gameTime:99999, worldR:38,
  walkSpeed:3.05, crouchRatio:0.48, dashRatio:1.55,
  sightBase:{school:23,forest:19,station:26,library:18,gym:27,arcade:22,housing:23,shrine:20,factory:22,town:24},
  sightLightBonus:10, sightCrouchPenalty:6, sightDashBonus:4,
  safeRadius:3.3, safeDrain:8.5, safeCooldown:35, safeRegen:3.5, safeWarnAt:30,
  breathMax:15, breathRegen:1.25,
  catchRadius:1.35, catchRadiusHidden:0.75,
  graceTime:3
};
var MAPS={
  school:{name:"犬鳴トンネル",shape:"linear",weather:"fog",ghost:"chaser",fog:[0x101a26,7,68],bg:0x0a121e,hemiSky:0x7e96b4,hemiGround:0x1e2832,hemiInt:1.22,moon:0xd4e4f4,moonInt:1.5,floor:"gravel",toward:0.62,kinds:{normal:1}},
  forest:{name:"青木ヶ原樹海",shape:"maze",weather:"fograin",ghost:"ambusher",fog:[0x0e2016,4,48],bg:0x08140d,hemiSky:0x6e9a7c,hemiGround:0x16281a,hemiInt:1.6,moon:0xb8d4c2,moonInt:1.25,floor:"leaves",toward:0.42,kinds:{still:1}},
  gym:{name:"恐山",shape:"plaza",weather:"sulfur",ghost:"approacher",fog:[0x2a2c22,10,88],bg:0x1a1e20,hemiSky:0xb4b498,hemiGround:0x3a3828,hemiInt:1.85,moon:0xf2ecd2,moonInt:2.7,floor:"gravel",toward:0.55,kinds:{brute:1}},
  arcade:{name:"軍艦島",shape:"alley",weather:"rain",ghost:"predictor",fog:[0x16222e,7,64],bg:0x0c1620,hemiSky:0x7e9ab4,hemiGround:0x1e2c36,hemiInt:1.5,moon:0xcfe2f2,moonInt:1.35,floor:"concrete",toward:0.52,kinds:{screamer:1}},
  housing:{name:"犬鳴村",shape:"village",weather:"fog",ghost:"obsessed",fog:[0x22222a,6,60],bg:0x161820,hemiSky:0xb8b0a0,hemiGround:0x38342c,hemiInt:1.8,moon:0xece2cc,moonInt:1.6,floor:"leaves",toward:0.5,kinds:{swift:1}},
  factory:{name:"チェルノブイリ",shape:"block",weather:"moon",ghost:"boss",fog:[0x1c2420,8,72],bg:0x121814,hemiSky:0x94a894,hemiGround:0x2a332a,hemiInt:1.45,moon:0xdce8d2,moonInt:1.35,floor:"water",toward:0.54,kinds:{tough:1}},
  world:{name:"逃刻の世界",shape:"world",weather:"clear",ghost:"chaser",fog:[0x1c3038,9,78],bg:0x0d1620,hemiSky:0x9fc8d0,hemiGround:0x384349,hemiInt:1.9,moon:0xdce8f4,moonInt:2.15,floor:"concrete",toward:0.5,kinds:{}}
};
var STAGE_ORDER=["school","housing","arcade","gym","forest","factory"];

/* ================= protagonist & ghost types =================
/* One protagonist, concentrated: Asakura Shizu, a local reporter
   who borrowed three minutes on the night the town clock stopped.
   Every episode is her returning to a place where 2:17 never ended.
   No roster, no thin differences, and no special button: hiding,
   barriers, light and sound are the whole game. */
var CHARACTERS=[
 {name:"朝倉 静",role:"地方記者",trait:"暗部が見やすく息止めが長い。ダッシュは遅い。",
  move:1,dash:0.94,crouch:1.05,noise:0.92,breath:1.3,
  safeDrain:0.95,safeRegen:1.1,light:1.05,lightDetect:1.05,detect:0.88,hearGhost:1.15,fovAdd:0,
  darkAdapt:1.15,flicker:0.8,vault:1,heart:0.7,
  fig:{hair:"long",hairColor:"#201812",cloth:"#565048",cloth2:"#2e3238",
       acc:"glasses",build:0.96,h:1.02,skin:"#cbb8a4",outfit:"coat",pose:-1}}
];
var GHOST_TYPES=[
 {id:"chaser",name:"卒業した先輩",trait:"足が速い",
  hear:1,sight:1,fov:1.22,wander:0.85,chase:1.13,search:0.85,alert:1,searchTime:1,
  stepVol:0.92,stalk:0,ambush:0,hideCheck:1,predict:0,safeWait:false,
  rediscover:1,rediscoverTime:0,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}},
 {id:"listener",name:"卒業した先輩",trait:"耳が鋭い",
  hear:1.65,sight:0.72,fov:0.95,wander:1,chase:1,search:1,alert:1.1,searchTime:1,
  stepVol:0.92,stalk:0,ambush:0,hideCheck:1,predict:0,safeWait:false,
  rediscover:1,rediscoverTime:0,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}},
 {id:"ambusher",name:"卒業した先輩",trait:"結界の出口で待つ",
  hear:1,sight:1,fov:1.22,wander:0.82,chase:1,search:1,alert:1,searchTime:1,
  stepVol:0.92,stalk:0,ambush:0.55,hideCheck:1,predict:0,safeWait:true,
  rediscover:1,rediscoverTime:0,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}},
 {id:"watcher",name:"卒業した先輩",trait:"光に反応する",
  hear:0.52,sight:1.36,fov:1.5,wander:1,chase:1,search:1,alert:1,searchTime:1,
  stepVol:0.92,stalk:0,ambush:0,hideCheck:1,predict:0,safeWait:false,
  rediscover:1,rediscoverTime:0,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}},
 {id:"silent",name:"卒業した先輩",trait:"足音を消して近づく",
  hear:1,sight:1,fov:1.22,wander:0.9,chase:0.92,search:0.9,alert:0.92,searchTime:1,
  stepVol:0.92,stalk:0,ambush:0,hideCheck:1,predict:0,safeWait:false,
  rediscover:1,rediscoverTime:0,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}},
 {id:"searcher",name:"卒業した先輩",trait:"隠れ場所を探す",
  hear:1,sight:1,fov:1.22,wander:1,chase:0.92,search:1.12,alert:1,searchTime:1.5,
  stepVol:0.92,stalk:0,ambush:0,hideCheck:2,predict:0,safeWait:false,
  rediscover:1,rediscoverTime:0,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}},
 {id:"predictor",name:"卒業した先輩",trait:"逃げ道を読む",
  hear:1,sight:0.82,fov:1.1,wander:1,chase:1,search:1,alert:1.05,searchTime:1,
  stepVol:0.92,stalk:0,ambush:0.5,hideCheck:1,predict:0.55,safeWait:false,
  rediscover:1,rediscoverTime:0,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}},
 {id:"obsessed",name:"卒業した先輩",trait:"なかなか諦めない",
  hear:1.08,sight:1.05,fov:1.22,wander:1,chase:1,search:1.05,alert:1,searchTime:1.8,
  stepVol:0.92,stalk:0,ambush:0,hideCheck:1.5,predict:0,safeWait:false,
  rediscover:0.42,rediscoverTime:13,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}},
 {id:"approacher",name:"卒業した先輩",trait:"気配が近づく",
  hear:1,sight:1,fov:1.22,wander:1,chase:0.9,search:1,alert:1,searchTime:1,
  stepVol:0.92,stalk:0.78,ambush:0,hideCheck:1,predict:0,safeWait:false,
  rediscover:1,rediscoverTime:0,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}},
 {id:"boss",name:"卒業した先輩",trait:"すべてが鋭い",boss:true,
  hear:1.45,sight:1.3,fov:1.42,wander:1,chase:1.08,search:1.12,alert:1.12,searchTime:1.6,
  stepVol:0.92,stalk:0.35,ambush:0.3,hideCheck:1.6,predict:0.3,safeWait:true,
  rediscover:0.7,rediscoverTime:8,
  vis:{w:1,h:1.04,hair:1.15,tilt:0.34,gait:1,dress:0x9fb0c2}}
];
/* Per-ghost body language. style: "smooth" glides unnaturally,
   "jerky" moves in snapped, uneven steps. This is what makes the
   ten ghosts different bodies, not one skeleton with new numbers. */
/* One ghost, one body. The ten internal ids are behaviour stages
   of the same woman (speed and senses sharpen by place); her
   figure, dress, hair and footstep voice never change. */
var GHOST_BODY=(function(){
  var body={style:"jerky",lean:0.30,armLen:1.12,armReach:-0.34,
    headScale:0.96,shoulderDrop:0.05,neckY:0,hairLag:0.7,hemSway:0.5,
    freezeMul:0.5,stepPitch:1,stepWet:1.0,eyeGlow:1.0,headDown:0.06,
    shoulderW:1.08,armSpread:0.2,hemFlare:0.94,hairW:0.92,
    stepStride:0.82,drag:0.25};
  var out={};
  ["chaser","listener","ambusher","watcher","silent","searcher",
   "predictor","obsessed","approacher","boss"].forEach(function(id){
    out[id]=body;});
  return out;
})();
function ghostBody(){return GHOST_BODY[ghostTypeOf().id]||GHOST_BODY.chaser;}
function ghostTypeById(id){
  for(var i=0;i<GHOST_TYPES.length;i++)if(GHOST_TYPES[i].id===id)return GHOST_TYPES[i];
  return GHOST_TYPES[0];
}
function charOf(){return (typeof player!=="undefined"&&player.char)||CHARACTERS[0];}
function ghostTypeOf(){return (typeof game!=="undefined"&&game.ghostType)||GHOST_TYPES[0];}

/* ================= three setup ================= */
/* detect software rendering before creating the renderer:
   antialiasing there costs more than everything else combined */
var softwareGL=false;
try{
  var probeCanvas=document.createElement("canvas");
  var probeGL=probeCanvas.getContext("webgl2")||
    probeCanvas.getContext("webgl");
  var dbg0=probeGL&&probeGL.getExtension("WEBGL_debug_renderer_info");
  var rname0=dbg0?String(probeGL.getParameter(
    dbg0.UNMASKED_RENDERER_WEBGL)):"";
  softwareGL=/swiftshader|software|llvmpipe/i.test(rname0);
}catch(e){}
function canvasRenderer(){
 softwareGL=true;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false}),cache=new WeakMap();
 let w,h,img,depth,F,pr=1,activeCamera;
 const vp=new THREE.Matrix4(),mv=new THREE.Matrix4(),fr=new THREE.Frustum();
 function tex(t){
   if(!t||!t.image||!t.image.width||t.isDataTexture)return null;
   if(!cache.has(t.image)){
    const b=document.createElement('canvas');b.width=b.height=512;
    let q=b.getContext('2d');try{q.drawImage(t.image,0,0,512,512);cache.set(t.image,q.getImageData(0,0,512,512).data)}catch{return null}
   }
   return cache.get(t.image)
 }
 function cut(a,b){
   let r=(.055-a.z)/(b.z-a.z);return {x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r,z:.055,u:a.u+(b.u-a.u)*r,v:a.v+(b.v-a.v)*r}
 }
 function tri(a,b,c,m,t,s){
  if(a.z<.055||b.z<.055||c.z<.055){
   let p=[],v=[a,b,c];for(let i=0;i<3;i++){let j=v[i],k=v[(i+1)%3];if(j.z>=.055)p.push(j);if((j.z>=.055)!=(k.z>=.055))p.push(cut(j,k))}
   for(let i=2;i<p.length;i++)tri(p[0],p[i-1],p[i],m,t,s);return
  }
  let az=1/a.z,bz=1/b.z,cz=1/c.z,ax=w/2+a.x*F*az,ay=h/2-a.y*F*az,bx=w/2+b.x*F*bz,by=h/2-b.y*F*bz,cx=w/2+c.x*F*cz,cy=h/2-c.y*F*cz;
  let x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.max(ax,bx,cx)),y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.max(ay,by,cy));
  if(x0>x1||y0>y1)return;
  let det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(det)<.04)return;
  let ix=(by-cy)/det,iy=(cx-bx)/det,jx=(cy-ay)/det,jy=(ax-cx)/det;
  let col=m.color,light=m.name==="visage"?1.26*s:m.isMeshBasicMaterial?1.25:s;
  let R=Math.sqrt(col.r)*light*.76,G=Math.sqrt(col.g)*light*.92,B=Math.sqrt(col.b)*light;
  let pix=img.data;
  for(let y=y0;y<=y1;y++){
   let i=ix*(x0-cx)+iy*(y-cy),j=jx*(x0-cx)+jy*(y-cy);
   for(let x=x0;x<=x1;x++,i+=ix,j+=jx){
    let k=1-i-j;if(i<-.00001||j<-.00001||k<-.00001)continue;
    let z=i*az+j*bz+k*cz,pos=y*w+x;if(z<=depth[pos])continue;
    let r=255,g=255,bv=255;
    if(t){let u=(a.u*i*az+b.u*j*bz+c.u*k*cz)/z,v=(a.v*i*az+b.v*j*bz+c.v*k*cz)/z,idx=((u&511)+((v&511)<<9))*4;if(t[idx+3]<100)continue;r=t[idx];g=t[idx+1];bv=t[idx+2]}
    depth[pos]=z;let f=Math.min(.99,1/(1+.0019/(z*z))),l=1-f;pos*=4;
    pix[pos]=R*r*f+47*l;pix[pos+1]=G*g*f+80*l;pix[pos+2]=B*bv*f+85*l;
   }
  }
 }
 function draw(o){
  if(!o.isMesh||o.isInstancedMesh||!o.material.color||o.material.opacity<.49||!fr.intersectsObject(o))return;
  let geo=o.geometry,a=geo.attributes.position;if(!a||a.count>32000)return;
  mv.multiplyMatrices(activeCamera.matrixWorldInverse,o.matrixWorld);
  let e=mv.elements,m=o.material,idx=geo.index&&geo.index.array,uv=geo.attributes.uv,nn=geo.attributes.normal,t=tex(m.map),rx=t?512*m.map.repeat.x:0,ry=t?512*m.map.repeat.y:0;
  let p=[];
  for(let k=0;k<a.count;k++){
   let x=a.getX(k),y=a.getY(k),z=a.getZ(k);
   p.push({x:e[0]*x+e[4]*y+e[8]*z+e[12],y:e[1]*x+e[5]*y+e[9]*z+e[13],z:-(e[2]*x+e[6]*y+e[10]*z+e[14]),u:uv?uv.getX(k)*rx:0,v:uv?(1-uv.getY(k))*ry:0})
  }
  for(let i=0,n=idx?idx.length:a.count;i<n;i+=3){
   let l=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2;
   let shade=nn?.83+.26*nn.getY(l)+.14*nn.getX(l)+.14*nn.getZ(l):.83;
   tri(p[l],p[b],p[c],m,t,m.name==="visage"?geo.attributes.color.getX(l):shade)
  }
 }
 function render(scene,camera){
  activeCamera=camera;
  camera.updateMatrixWorld(true);vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);fr.setFromProjectionMatrix(vp);
  F=h*.5*camera.projectionMatrix.elements[5];depth.fill(0);
  if(scene.name==='toukoku-study'){
    scene.updateMatrixWorld(true);const p=img.data;
    for(let i=0;i<p.length;i+=4){p[i]=19;p[i+1]=25;p[i+2]=30;p[i+3]=255;}
    scene.traverseVisible(draw);ctx.putImageData(img,0,0);return;
  }
  if(camera.layers.mask===1){
   scene.updateMatrixWorld();let p=img.data;
   for(let y=0;y<h;y++){let k=Math.min(1,.13+y/h*1.7);for(let i=y*w*4;i<(y+1)*w*4;i+=4){p[i]=47*k;p[i+1]=80*k;p[i+2]=85*k;p[i+3]=255}}
   if(W.skyMat.map.image?.width&&!(player.z<-89&&Math.abs(player.x)<4.9&&Math.abs(player.pitch)<.3)){
     ctx.fillStyle="#1c3038";ctx.fillRect(0,0,w,h);
     const sky=W.skyMat.map.image,tw=Math.floor(F*Math.PI),th=tw*.50,offset=((camera.rotation.y/(2*Math.PI)*2)%1)*tw;
     ctx.drawImage(sky,offset-tw,h/2-th*.79+camera.rotation.x*F,tw,th);
     ctx.drawImage(sky,offset,h/2-th*.79+camera.rotation.x*F,tw,th);
     ctx.drawImage(sky,offset+tw,h/2-th*.79+camera.rotation.x*F,tw,th);
     const skyData=ctx.getImageData(0,0,w,h).data;
     for(let i=0;i<w*h*4;i+=4){p[i]=skyData[i]*.72;p[i+1]=skyData[i+1]*.76;p[i+2]=skyData[i+2]*.78}
   }
   W.group.traverseVisible(o=>{if(!o.isMesh||o.material.transparent)return;
    if(o.geometry.type==="SphereGeometry"&&o.geometry.parameters.radius>10)return;
    if(o.geometry.type!=="RingGeometry"&&o.geometry.type!=="CircleGeometry"&&Math.abs(o.position.x-player.x)+Math.abs(o.position.z-player.z)>67)return;
    draw(o)});
   if(hunt?.layer)for(let batch of hunt.layer.children){
     const proxy=batch.userData.proxy||(batch.userData.proxy=new THREE.Mesh(batch.geometry,batch.material));
     for(let j=0;j<batch.count;j++){
       batch.getMatrixAt(j,proxy.matrixWorld);batch.getColorAt(j,proxy.material.color);draw(proxy)
     }
   }
   for(let g of challenge.ghosts)if(!g.dead&&g.obj&&Math.hypot(g.x-player.x,g.z-player.z)<41)g.obj.traverseVisible(draw);
   for(let sh of _shikiList)if(sh.grp&&sh.grp.visible)sh.grp.traverseVisible(draw)
  }else {weaponGroup.traverseVisible(draw)}
  if(camera.layers.mask===2||!weaponGroup.visible)ctx.putImageData(img,0,0);
  if(camera.layers.mask===2){
   let v=new THREE.Vector3();
   for(let p of challengeGear.projectiles){v.set(p.x,p.y,p.z).project(camera);if(v.z<1){ctx.fillStyle='#ffd790';ctx.fillRect((1+v.x)*w/2,(1-v.y)*h/2,4,2)}}
   let shade=ctx.createRadialGradient(w/2,h/2,h*.14,w/2,h/2,w*.61);shade.addColorStop(0,'#0000');shade.addColorStop(1,'#010213a0');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h)
  }
 }
 return {domElement:canvas,capabilities:{getMaxAnisotropy:()=>1},shadowMap:{},info:{reset(){},render:{calls:0,triangles:0}},setPixelRatio(p){pr=p},getPixelRatio(){return pr},setSize(x,y){w=canvas.width=Math.min(1920,Math.round(x*pr));h=canvas.height=Math.round(w*y/x);depth=new Float32Array(w*h);img=ctx.createImageData(w,h)},render,clearDepth(){}}
}

var renderer;try{renderer=!probeGL||!probeGL.texStorage2D?canvasRenderer():new THREE.WebGLRenderer({antialias:!softwareGL,
  stencil:false,powerPreference:"high-performance"});}catch(ex){probeGL=null;renderer=canvasRenderer()}
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.25));
renderer.shadowMap.enabled=true;
renderer.shadowMap.autoUpdate=false;
renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=softwareGL?1.95:1.86;
if(THREE.SRGBColorSpace!==undefined)renderer.outputColorSpace=THREE.SRGBColorSpace;
$("gl").appendChild(renderer.domElement);
var scene=new THREE.Scene();
/* No image-based lighting: at night it taxed every fragment
   for reflections the fog mostly hides. Hemisphere + moon +
   the nearest lamps carry the scene. */
var camera=new THREE.PerspectiveCamera(63,1,0.1,180);
scene.add(camera);
var hemi=new THREE.HemisphereLight(0x7286a6,0x11161d,0.34); scene.add(hemi);
var moon=new THREE.DirectionalLight(0xd7e2f2,1.05); moon.position.set(30,46,-22);
moon.castShadow=true;
moon.shadow.mapSize.set(512,512);
moon.shadow.camera.left=-28;moon.shadow.camera.right=28;
moon.shadow.camera.top=28;moon.shadow.camera.bottom=-28;
moon.shadow.camera.near=8;moon.shadow.camera.far=150;
moon.shadow.bias=-0.0006;moon.shadow.normalBias=0.035;
/* the shadow frustum rides with the camera, snapped to a coarse
   grid so edges do not swim: a fixed frustum at the origin left
   most of the 760m town with no cast shadow at all, which is
   most of why buildings floated on the asphalt */
function followMoonShadow(){
  var gx=Math.round(camera.position.x/4)*4;
  var gz=Math.round(camera.position.z/4)*4;
  moon.position.set(gx+34,52,gz-25);
  moon.target.position.set(gx,0,gz);
  moon.target.updateMatrixWorld();
}
scene.add(moon); scene.add(moon.target);
var menuFill=new THREE.DirectionalLight(0xb4c8de,0);
menuFill.position.set(-46,58,64);
menuFill.target.position.set(6,0,-34);
scene.add(menuFill); scene.add(menuFill.target);
/* Two-pass render: the world on layer 0, then the hands/weapon/
   torch viewmodel on layer 1 with only its own small lights.
   The flashlight sits at the camera, so in a single pass its
   cone hit the katana hands at half a metre and blew them
   white; layering by camera mask keeps the cone on the street
   and the hands in their own steady light. Depth is cleared
   between passes so the viewmodel never clips into a wall. */
renderer.info.autoReset=false;
function renderScene(){
  followMoonShadow();
  renderer.info.reset();
  var vm=(typeof weaponGroup!=="undefined"&&weaponGroup.visible);
  camera.layers.set(0);
  renderer.render(scene,camera);
  if(vm){
    var ac=renderer.autoClear;renderer.autoClear=false;
    /* scene.background would repaint the whole frame over the
       world pass; the viewmodel pass must add, not replace */
    var bg=scene.background;scene.background=null;
    renderer.clearDepth();
    camera.layers.set(1);
    renderer.render(scene,camera);
    scene.background=bg;
    renderer.autoClear=ac;
  }
  camera.layers.set(0);camera.layers.enable(1);
}
// Keep the same framebuffer. Reduce secondary animation and distant geometry first.
var QUALITY={high:{pixelCap:2,pixelBudget:4200000,shadow:1024,shadowEvery:4,shadowSpan:32,lamps:3,aniso:8,particles:.7,fog:1,precip:280,cullPad:5,detail:7,lod:24,lodDist:54,ghostStep:1,grain:false,viewFar:1,hudHz:10,renderEvery:.17}};
var profiles=[0,1,2,3].map(k=>({...QUALITY.high,detail:7-k,lod:24-4*k,lodDist:54-4*k,shadowEvery:4+3*k,ghostStep:1+k,particles:.7-.14*k,precip:280-58*k,fog:k>=2?.5:1,renderEvery:.17+.04*k}));
function qualityProfile(){
  return profiles[softwareGL?3:(typeof perfStats!=='undefined'&&perfStats.autoStage)||0]
}
var pixelCap=2;
/* Logical stage size: always landscape. In portrait the stage is the
   viewport with width/height swapped and #app is rotated 90deg clockwise
   around the screen center, so it fills the screen exactly. No orientation
   lock / fullscreen (unavailable in the app webview). */
var view={w:0,h:0,rotated:null};
function layout(){
  var W=window.innerWidth,H=window.innerHeight;
  var rot=H>W;
  var flipped=view.rotated!==null&&view.rotated!==rot;
  view.rotated=rot; view.w=rot?H:W; view.h=rot?W:H;
  var app=$("app");
  if(rot){
    app.style.width=H+"px"; app.style.height=W+"px";
    app.style.left=((W-H)/2)+"px"; app.style.top=((H-W)/2)+"px";
    app.style.transform="rotate(90deg)";
  }else{
    app.style.width=""; app.style.height="";
    app.style.left=""; app.style.top=""; app.style.transform="";
  }
  document.body.classList.toggle("rotated",rot);
  document.body.classList.toggle("compact",view.h<=480);
  document.body.classList.toggle("wide",view.w>=720);
  document.documentElement.style.setProperty("--u",(view.w/100)+"px");
  document.documentElement.style.setProperty("--v",(view.h/100)+"px");
  var qp=qualityProfile();
  var ratio=Math.min(window.devicePixelRatio||1,2,qp.pixelCap,Math.sqrt(qp.pixelBudget/Math.max(1,view.w*view.h)));
  pixelCap=qp.pixelCap;
  renderer.setPixelRatio(Math.max(0.4,ratio));
  renderer.setSize(view.w,view.h);
  camera.aspect=view.w/view.h; camera.updateProjectionMatrix();
  if(flipped){
    /* a finger held across the flip would jump: drop stick/look state */
    if(typeof joy!=="undefined"&&joy){joy.id=null;joy.x=0;joy.y=0;joy.mag=0;}
    if(typeof look!=="undefined"&&look)look.id=null;
    var knob=$("joyKnob"); if(knob)knob.style.transform="translate(-50%,-50%)";
    var base=$("joyBase");
    if(base){base.style.left="";base.style.top="";base.style.bottom="";
      base.classList.remove("dashing");}
    if(typeof player!=="undefined"&&player)player.lookBack=false;
  }
  /* rotation, resize and quality changes repaint the HUD at
     once: the map, tally, life, level and experience are
     never left blank waiting for the next play tick */
  if(typeof ensureHudVisible==="function")ensureHudVisible();
  var hudEl=$("hud");
  if(hudEl&&hudEl.classList.contains("on")&&
     typeof drawMinimap==="function"){
    try{drawMinimap();}catch(err){}
    if(typeof updateKillTally==="function")updateKillTally();
    if(typeof updateHeroUI==="function"&&
       typeof hero!=="undefined")updateHeroUI();
  }
}
function resize(){layout();}
/* Physical client coords -> logical stage coords. Buttons are hit-tested by
   the browser through the transform, but pointer clientX/Y stay physical.
   Rotated 90deg CW about the center: logical x = clientY,
   logical y = viewportWidth - clientX. */
function toLogical(e){
  if(!view.rotated)return {x:e.clientX,y:e.clientY};
  return {x:e.clientY,y:window.innerWidth-e.clientX};
}
window.addEventListener("resize",layout);
window.addEventListener("orientationchange",function(){
  layout(); setTimeout(layout,60); setTimeout(layout,300);
});
if(window.visualViewport)window.visualViewport.addEventListener("resize",layout);
layout();

/* ================= textures / materials ================= */
/* ---- external CC0 PBR textures and models (Poly Haven) ----
   Bundled under assets/ so the game never depends on the
   source site at play time. See assets/licenses/. */
var _pbrCache={};
function pbrTex(name,kind,rx,ry){
  var key=name+"_"+kind+"_"+(rx||1)+"_"+(ry||1);
  if(_pbrCache[key])return _pbrCache[key];
  const tex=new THREE.Texture(images.get(name)||null);
  if(tex.image)tex.needsUpdate=true;
  if(!materialsByName.has(name))materialsByName.set(name,new Set());
  materialsByName.get(name).add(tex);
  tex.addEventListener('dispose',()=>materialsByName.get(name).delete(tex));
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.repeat.set(rx||1,ry||1);
  tex.anisotropy=Math.min(qualityProfile().aniso,
    renderer.capabilities.getMaxAnisotropy());
  tex.userData.shared=true;
  if(kind==="diff"&&THREE.SRGBColorSpace!==undefined)
    tex.colorSpace=THREE.SRGBColorSpace;
  _pbrCache[key]=tex;return tex;
}
function pbrMat(name,color,rough,metal,rx,ry){
  /* diffuse-only Lambert: the normal+roughness pair cost two
     extra texture fetches and a Standard shader on every wall
     and street, for relief the night fog erased anyway */
  return new THREE.MeshLambertMaterial({
    map:pbrTex(name,"diff",rx,ry),
    color:color==null?0xffffff:color});
}
var _extTexCache={};
function canvasTex(w,h,draw,rx,ry){
  var c=document.createElement("canvas"); c.width=w; c.height=h;
  /* seeded by the drawing code itself: the same surface gets the
     same speckle/blotch pattern on every load and every device,
     so night grading does not drift between sessions */
  var seed=2166136261,src=String(draw)+w+"x"+h;
  for(var si=0;si<src.length;si++){
    seed^=src.charCodeAt(si);seed=Math.imul(seed,16777619);}
  var state=seed>>>0,realRandom=Math.random;
  Math.random=function(){
    state=(state+0x6D2B79F5)>>>0;
    var z=state;z=Math.imul(z^(z>>>15),z|1);
    z^=z+Math.imul(z^(z>>>7),z|61);
    return ((z^(z>>>14))>>>0)/4294967296;};
  try{draw(c.getContext("2d"),w,h);}finally{Math.random=realRandom;}
  var t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(rx||1,ry||1);
  try{t.anisotropy=softwareGL?1:Math.min(qualityProfile().aniso,
    renderer.capabilities.getMaxAnisotropy());}catch(e){}
  if(THREE.SRGBColorSpace!==undefined)t.colorSpace=THREE.SRGBColorSpace;
  return t;
}
function speckle(g,w,h,n,colors,rMin,rMax){
  for(var i=0;i<n;i++){ g.fillStyle=colors[(Math.random()*colors.length)|0];
    g.globalAlpha=rand(0.1,0.42); var r=rand(rMin,rMax);
    g.beginPath(); g.arc(rand(0,w),rand(0,h),r,0,7); g.fill(); }
  g.globalAlpha=1;
}
function blotches(g,w,h,n,colors,rMin,rMax,aMax){
  for(var i=0;i<n;i++){ g.fillStyle=colors[(Math.random()*colors.length)|0];
    g.globalAlpha=rand(0.05,aMax||0.22);
    g.beginPath();g.ellipse(rand(0,w),rand(0,h),rand(rMin,rMax),rand(rMin,rMax)*rand(0.4,0.9),rand(0,3.14),0,7);g.fill(); }
  g.globalAlpha=1;
}
function streaks(g,w,h,n,color,aMax,lenMax){
  for(var i=0;i<n;i++){ var x=rand(0,w),y=rand(0,h*0.55),len=rand(30,lenMax||170),wd=rand(2,13);
    var gr=g.createLinearGradient(0,y,0,y+len);
    gr.addColorStop(0,color);gr.addColorStop(1,"rgba(0,0,0,0)");
    g.globalAlpha=rand(0.05,aMax||0.3);g.fillStyle=gr;
    g.fillRect(x-wd/2,y,wd,len); }
  g.globalAlpha=1;
}
function cracks(g,w,h,n,color,aMax){
  g.strokeStyle=color;g.lineCap="round";
  for(var i=0;i<n;i++){ var x=rand(0,w),y=rand(0,h);
    g.globalAlpha=rand(0.14,aMax||0.5);g.lineWidth=rand(0.6,1.8);
    g.beginPath();g.moveTo(x,y);
    var steps=4+(Math.random()*6|0);
    for(var k=0;k<steps;k++){x+=rand(-46,46);y+=rand(-14,52);g.lineTo(x,y);}
    g.stroke(); }
  g.globalAlpha=1;
}
function baseShade(g,w,h,frac,alpha){
  var gr=g.createLinearGradient(0,h*(1-frac),0,h);
  gr.addColorStop(0,"rgba(0,0,0,0)");gr.addColorStop(1,"rgba(0,0,0,"+(alpha||0.55)+")");
  g.fillStyle=gr;g.fillRect(0,h*(1-frac),w,h*frac);
}
var TEX={
  asphalt:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#333b45";g.fillRect(0,0,w,h);
    blotches(g,w,h,52,["#3d4652","#2b333d","#454f5a","#262e37"],22,104,0.24);
    blotches(g,w,h,20,["#232a33","#1d242d"],18,84,0.3); /* damp */
    for(var i=0;i<7;i++){ /* patched rectangles, tarred edges */
      var px=rand(0,w-150),py=rand(0,h-110),pw=rand(70,170),ph=rand(46,120);
      g.fillStyle="rgba(24,29,36,.55)";g.fillRect(px,py,pw,ph);
      g.strokeStyle="rgba(10,12,16,.8)";g.lineWidth=rand(2,4);
      g.strokeRect(px,py,pw,ph);
      g.strokeStyle="rgba(160,172,186,.07)";g.lineWidth=1;
      g.strokeRect(px+2,py+2,pw-4,ph-4);
    }
    blotches(g,w,h,12,["#14181e","#10141a"],10,44,0.42); /* oil */
    speckle(g,w,h,3400,["#454f5c","#232a33","#525c68","#171c23","#5c6672"],0.5,1.7);
    speckle(g,w,h,500,["#6a7480","#39424d"],0.4,1.0);
    cracks(g,w,h,10,"#0b0e13",0.7);
    cracks(g,w,h,5,"#05070a",0.8);
    g.strokeStyle="rgba(8,10,14,.5)";g.lineWidth=3;
    g.beginPath();g.moveTo(0,256);g.lineTo(w,256);g.moveTo(256,0);g.lineTo(256,h);g.stroke();
    g.strokeStyle="rgba(190,200,214,.06)";g.lineWidth=1;
    g.beginPath();g.moveTo(0,259);g.lineTo(w,259);g.moveTo(259,0);g.lineTo(259,h);g.stroke();
  },20,20);},
  grass:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#26362a";g.fillRect(0,0,w,h);
    blotches(g,w,h,64,["#304434","#202e24","#384c3a","#1c2a20"],20,92,0.3);
    blotches(g,w,h,26,["#23231a","#2c2a20"],18,80,0.2); /* bare earth */
    for(var i=0;i<520;i++){ /* fallen leaves, desaturated */
      g.fillStyle=["#2e2c20","#3a3426","#24301f","#33302a","#1c2b1a"][(Math.random()*5)|0];
      g.globalAlpha=rand(0.35,0.85);
      g.beginPath();g.ellipse(rand(0,w),rand(0,h),rand(2.5,6.5),rand(1.4,3.2),rand(0,3.14),0,7);g.fill(); }
    g.globalAlpha=1;
    speckle(g,w,h,900,["#34483a","#1c2c20","#40543f"],0.6,2.4);
    g.strokeStyle="rgba(24,20,14,.6)";
    for(var j=0;j<40;j++){g.lineWidth=rand(0.8,2);g.beginPath();
      var x=rand(0,w),y=rand(0,h);g.moveTo(x,y);g.lineTo(x+rand(-36,36),y+rand(-12,12));g.stroke();}
  },24,24);},
  dirt:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#373025";g.fillRect(0,0,w,h);
    blotches(g,w,h,44,["#453b2e","#2a241c","#51463a","#211c16"],26,110,0.36);
    blotches(g,w,h,14,["#14161a","#1a1e20"],20,80,0.3); /* damp patches */
    speckle(g,w,h,1300,["#51463a","#2a241c","#5f5242","#1c1812"],0.6,2.6);
    for(var i=0;i<90;i++){g.fillStyle=["#4a4d4a","#3c403e","#565a54"][(Math.random()*3)|0];
      g.globalAlpha=rand(0.4,0.9);g.beginPath();
      g.ellipse(rand(0,w),rand(0,h),rand(2,6),rand(1.5,4),rand(0,3.14),0,7);g.fill();}
    g.globalAlpha=1;cracks(g,w,h,5,"#120f0b",0.5);
  },9,9);},
  tile:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#3c4345";g.fillRect(0,0,w,h); var s=64;
    for(var y=0;y<8;y++)for(var x=0;x<8;x++){
      var v=rand(-11,11)|0;
      g.fillStyle="rgb("+(82+v)+","+(90+v)+","+(88+v)+")";
      g.fillRect(x*s+2,y*s+2,s-4,s-4);
      g.fillStyle="rgba(255,255,255,.05)";g.fillRect(x*s+2,y*s+2,s-4,5);
      g.fillStyle="rgba(0,0,0,.16)";g.fillRect(x*s+2,y*s+s-8,s-4,6);
      if(Math.random()<0.16){g.fillStyle="rgba(20,24,26,.28)";
        g.fillRect(x*s+rand(6,30),y*s+rand(6,30),rand(10,30),rand(8,24));}
    }
    blotches(g,w,h,40,["#333b3a","#2a3130","#3f4744"],12,66,0.24);
    blotches(g,w,h,12,["#2e2c24","#26281f"],8,44,0.3);
    speckle(g,w,h,1500,["#5c6662","#3a4240","#2c3331","#6a726c"],0.5,1.8);
    cracks(g,w,h,6,"#1e2423",0.6);
    g.strokeStyle="#272e2c";g.lineWidth=4;
    for(var k=0;k<=8;k++){g.beginPath();g.moveTo(k*s,0);g.lineTo(k*s,h);g.stroke();
      g.beginPath();g.moveTo(0,k*s);g.lineTo(w,k*s);g.stroke();}
  },18,18);},
  schoolWall:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#5f666e";g.fillRect(0,0,w,h);
    blotches(g,w,h,52,["#4e565e","#5c646a","#454d55","#565c58"],16,84,0.2);
    speckle(g,w,h,2200,["#525a63","#6e757d","#454c55","#7a8087"],0.5,2.2);
    /* formwork panel seams */
    g.strokeStyle="rgba(26,31,38,.45)";g.lineWidth=2;
    for(var i=0;i<=4;i++){g.beginPath();g.moveTo(i*128,0);g.lineTo(i*128,h);g.stroke();}
    g.beginPath();g.moveTo(0,h*0.34);g.lineTo(w,h*0.34);g.stroke();
    g.beginPath();g.moveTo(0,h*0.67);g.lineTo(w,h*0.67);g.stroke();
    g.strokeStyle="rgba(200,210,220,.07)";g.lineWidth=1;
    for(var i2=0;i2<=4;i2++){g.beginPath();g.moveTo(i2*128+2,0);g.lineTo(i2*128+2,h);g.stroke();}
    /* formwork tie holes with rust weep under each */
    for(var ty=0;ty<3;ty++)for(var tx=0;tx<4;tx++){
      var hx=64+tx*128,hy=86+ty*170;
      g.fillStyle="rgba(18,22,28,.85)";
      g.beginPath();g.arc(hx,hy,5,0,7);g.fill();
      g.fillStyle="rgba(190,200,210,.18)";
      g.beginPath();g.arc(hx,hy+4,5,0.2,2.9);g.fill();
      var rg=g.createLinearGradient(0,hy,0,hy+rand(50,110));
      rg.addColorStop(0,"rgba(84,66,48,.5)");rg.addColorStop(1,"rgba(84,66,48,0)");
      g.fillStyle=rg;g.fillRect(hx-3,hy+4,6,rand(50,110));
    }
    streaks(g,w,h,30,"rgba(24,28,36,1)",0.36,320);
    streaks(g,w,h,12,"rgba(48,56,46,1)",0.24,240);
    blotches(g,w,h,10,["#8a8f8c","#7c827e"],10,44,0.16); /* efflorescence */
    cracks(g,w,h,7,"#2e343c",0.55);
    baseShade(g,w,h,0.3,0.66);
    blotches(g,w,h,16,["#2a362c","#212b24"],10,54,0.38); /* moss at base */
    g.fillStyle="rgba(14,18,24,.8)";g.fillRect(0,h-16,w,16);
  },4,1);},
  hospWall:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#6e777d";g.fillRect(0,0,w,h);
    blotches(g,w,h,42,["#646d73","#7a8287","#596268"],16,74,0.17);
    speckle(g,w,h,700,["#6a7379","#939a9e","#596166"],0.7,3);
    streaks(g,w,h,22,"rgba(34,40,44,1)",0.32,280);
    streaks(g,w,h,7,"rgba(74,62,50,1)",0.2,180); /* rust weep, desaturated */
    cracks(g,w,h,7,"#3c4348",0.6);
    g.fillStyle="#4c565c";g.fillRect(0,h*0.55,w,h*0.45);
    blotches(g,w,h,20,["#424c52","#576268","#394147"],20,90,0.3);
    g.fillStyle="rgba(210,220,226,.16)";g.fillRect(0,h*0.55,w,3);
    g.fillStyle="rgba(16,20,24,.5)";g.fillRect(0,h*0.55+3,w,5);
    for(var i=0;i<30;i++){g.strokeStyle="rgba(18,22,26,.45)";g.lineWidth=rand(1,3);
      g.globalAlpha=rand(0.2,0.6);g.beginPath();
      var y=rand(h*0.58,h*0.96);g.moveTo(rand(0,w),y);g.lineTo(rand(0,w),y+rand(-6,6));g.stroke();}
    g.globalAlpha=1;
    baseShade(g,w,h,0.22,0.66);
    g.fillStyle="rgba(12,16,20,.8)";g.fillRect(0,h-14,w,14);
  },3,1);},
  ceiling:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#5d6468";g.fillRect(0,0,w,h);
    speckle(g,w,h,500,["#52585c","#6a7074","#454b4f"],0.6,2);
    blotches(g,w,h,9,["#4a4438","#3e3a30"],14,54,0.18); /* water damage */
    g.strokeStyle="rgba(52,46,36,.28)";g.lineWidth=2;
    for(var i=0;i<5;i++){g.beginPath();g.arc(rand(0,w),rand(0,h),rand(18,52),0,7);g.stroke();}
    g.strokeStyle="#31373b";g.lineWidth=4;
    g.strokeRect(0,0,w,h);g.beginPath();g.moveTo(128,0);g.lineTo(128,h);
    g.moveTo(0,128);g.lineTo(w,128);g.stroke();
  },16,16);},
  wood:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#42352a";g.fillRect(0,0,w,h);
    var ph=86;
    for(var p=0;p<6;p++){
      var v=rand(-9,9)|0;
      g.fillStyle="rgb("+(68+v)+","+(55+v)+","+(43+v)+")";
      g.fillRect(0,p*ph,w,ph-3);
      for(var i=0;i<30;i++){
        g.strokeStyle="rgba("+(30+rand(0,40)|0)+","+(21+rand(0,26)|0)+",13,"+rand(0.3,0.65)+")";
        g.lineWidth=rand(0.6,2);g.beginPath();var y=p*ph+rand(3,ph-7);
        g.moveTo(0,y);g.bezierCurveTo(w*0.3,y+rand(-4,4),w*0.7,y+rand(-4,4),w,y);g.stroke(); }
      for(var i2=0;i2<7;i2++){ /* pale grain lines */
        g.strokeStyle="rgba(150,124,94,"+rand(0.1,0.26)+")";
        g.lineWidth=rand(0.6,1.4);g.beginPath();var y2=p*ph+rand(4,ph-8);
        g.moveTo(0,y2);g.bezierCurveTo(w*0.35,y2+rand(-3,3),w*0.65,y2+rand(-3,3),w,y2);g.stroke(); }
      if(Math.random()<0.85){var kx=rand(40,w-40),ky=p*ph+rand(16,ph-20);
        g.strokeStyle="rgba(26,17,10,.7)";g.lineWidth=2;
        g.beginPath();g.ellipse(kx,ky,rand(5,10),rand(3,5.5),0,0,7);g.stroke();
        g.beginPath();g.ellipse(kx,ky,2.6,1.7,0,0,7);g.stroke();
        g.fillStyle="rgba(20,13,8,.8)";
        g.beginPath();g.ellipse(kx,ky,1.6,1.1,0,0,7);g.fill();}
      g.fillStyle="rgba(10,7,5,.9)";g.fillRect(0,p*ph+ph-3,w,3);
      g.fillStyle="rgba(190,160,124,.1)";g.fillRect(0,p*ph,w,2);
    }
    blotches(g,w,h,20,["#2e241a","#20180f","#4e4032"],20,96,0.32);
    speckle(g,w,h,800,["#544636","#31261a"],0.5,1.8);
  },1.6,1.6);},
  bark:function(){return canvasTex(256,512,function(g,w,h){
    g.fillStyle="#3d342a";g.fillRect(0,0,w,h);
    for(var i=0;i<70;i++){var x=rand(0,w);
      g.strokeStyle=Math.random()<0.55?"rgba(14,11,8,.8)":"rgba(84,72,58,.5)";
      g.lineWidth=rand(1.5,5);g.beginPath();g.moveTo(x,0);
      g.bezierCurveTo(x+rand(-14,14),h*0.33,x+rand(-14,14),h*0.66,x+rand(-10,10),h);g.stroke();}
    blotches(g,w,h,16,["#2e3a2a","#24301f"],12,54,0.34); /* moss */
    speckle(g,w,h,400,["#3a322a","#1c1712"],0.6,2.2);
    baseShade(g,w,h,0.24,0.6);
  },2,1.6);},
  stone:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#565c58";g.fillRect(0,0,w,h);
    blotches(g,w,h,30,["#4a504c","#646a64","#3e4440","#5c6058"],16,80,0.34);
    speckle(g,w,h,900,["#6a706a","#424842","#313632"],0.6,2.4);
    cracks(g,w,h,6,"#2c312e",0.6);
    blotches(g,w,h,18,["#33402f","#2a3628","#3d4a36"],10,52,0.4); /* moss */
    streaks(g,w,h,10,"rgba(30,36,32,1)",0.3,160);
  },1.4,1.4);},
  canopy:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#223c2a";g.fillRect(0,0,w,h);
    for(var i=0;i<700;i++){
      g.fillStyle=["#2e4f36","#1c3424","#3a6144","#24402c","#466e4e"][(Math.random()*5)|0];
      g.globalAlpha=rand(0.4,0.95);g.beginPath();
      g.ellipse(rand(0,w),rand(0,h),rand(3,9),rand(2,5),rand(0,3.14),0,7);g.fill();}
    g.globalAlpha=1;
  },2.2,2.2);},
  fabric:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#c9ced0";g.fillRect(0,0,w,h);
    for(var x=0;x<w;x+=3){g.fillStyle=(x/3)%2?"rgba(90,100,104,.13)":"rgba(255,255,255,.07)";
      g.fillRect(x,0,2,h);}
    for(var i=0;i<9;i++){var fx=rand(0,w),fw=rand(14,44);
      var gr=g.createLinearGradient(fx,0,fx+fw,0);
      gr.addColorStop(0,"rgba(40,48,52,0)");gr.addColorStop(0.5,"rgba(40,48,52,.24)");
      gr.addColorStop(1,"rgba(40,48,52,0)");g.fillStyle=gr;g.fillRect(fx,0,fw,h);}
    blotches(g,w,h,14,["#9aa2a4","#878f92","#a8a49a"],12,60,0.3);
    speckle(g,w,h,350,["#b4babd","#98a0a3"],0.5,1.6);
    baseShade(g,w,h,0.18,0.4);
  },2,1.4);},
  metal:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#78828a";g.fillRect(0,0,w,h);
    for(var y=0;y<h;y+=2){g.fillStyle=Math.random()<0.5?"rgba(255,255,255,.055)":"rgba(26,32,38,.07)";
      g.fillRect(0,y,w,1);}
    for(var x=0;x<w;x+=3){g.fillStyle=Math.random()<0.4?"rgba(255,255,255,.025)":"rgba(26,32,38,.03)";
      g.fillRect(x,0,1,h);}
    blotches(g,w,h,20,["#68727a","#868f96","#5a646c"],16,84,0.32);
    g.strokeStyle="rgba(226,234,240,.4)";
    for(var i=0;i<34;i++){g.lineWidth=rand(0.5,1.3);g.globalAlpha=rand(0.14,0.55);
      g.beginPath();var sx=rand(0,w),sy=rand(0,h);
      g.moveTo(sx,sy);g.lineTo(sx+rand(-84,84),sy+rand(-18,18));g.stroke();}
    g.strokeStyle="rgba(16,20,26,.5)";
    for(var i2=0;i2<16;i2++){g.lineWidth=rand(0.6,1.6);g.globalAlpha=rand(0.2,0.5);
      g.beginPath();var sx2=rand(0,w),sy2=rand(0,h);
      g.moveTo(sx2,sy2);g.lineTo(sx2+rand(-60,60),sy2+rand(-30,30));g.stroke();}
    g.globalAlpha=1;
    blotches(g,w,h,10,["#54483c","#443c32"],6,34,0.36);
    streaks(g,w,h,10,"rgba(64,54,42,1)",0.26,140);
    speckle(g,w,h,600,["#8a939a","#565f66"],0.5,1.6);
  },1.4,1.4);},
  locker:function(){return canvasTex(256,512,function(g,w,h){
    g.fillStyle="#6d7985";g.fillRect(0,0,w,h);
    blotches(g,w,h,18,["#626e7a","#7a8692","#565f6a"],18,80,0.3);
    speckle(g,w,h,400,["#7e8a96","#525b66"],0.5,1.8);
    g.strokeStyle="rgba(22,28,34,.75)";g.lineWidth=5;g.strokeRect(12,12,w-24,h-24);
    g.strokeStyle="rgba(200,212,224,.18)";g.lineWidth=2;g.strokeRect(18,18,w-36,h-36);
    g.fillStyle="rgba(14,18,24,.88)";
    for(var i=0;i<5;i++)g.fillRect(52,52+i*17,w-104,8); /* vents */
    g.fillStyle="rgba(200,212,224,.14)";
    for(var j=0;j<5;j++)g.fillRect(52,60+j*17,w-104,2);
    g.fillStyle="rgba(20,26,32,.8)";g.fillRect(w-62,h*0.44,26,74); /* handle recess */
    g.fillStyle="#39424c";g.fillRect(w-56,h*0.44+8,8,58);
    streaks(g,w,h,6,"rgba(70,60,48,1)",0.26,150);
    g.strokeStyle="rgba(215,224,234,.3)";
    for(var k=0;k<14;k++){g.lineWidth=rand(0.5,1.4);g.globalAlpha=rand(0.15,0.45);
      g.beginPath();var sx=rand(20,w-20),sy=rand(20,h-20);
      g.moveTo(sx,sy);g.lineTo(sx+rand(-40,40),sy+rand(10,90));g.stroke();}
    g.globalAlpha=1;baseShade(g,w,h,0.16,0.55);
  },1,1);},
  blackboard:function(){return canvasTex(512,256,function(g,w,h){
    g.fillStyle="#1d2a2b";g.fillRect(0,0,w,h);
    blotches(g,w,h,26,["#243638","#182224","#2a3e3e"],24,110,0.34);
    for(var i=0;i<44;i++){ /* chalk smears */
      g.strokeStyle="rgba(225,232,230,"+rand(0.04,0.16)+")";
      g.lineWidth=rand(3,13);g.beginPath();
      var x=rand(0,w),y=rand(0,h);g.moveTo(x,y);
      g.quadraticCurveTo(x+rand(-70,70),y+rand(-16,16),x+rand(-130,130),y+rand(-10,10));g.stroke();}
    for(var r=0;r<5;r++)for(var c=0;c<26;c++){ /* erased writing traces */
      if(Math.random()<0.42)continue;
      g.strokeStyle="rgba(225,232,230,"+rand(0.1,0.3)+")";g.lineWidth=rand(1.4,2.6);
      var gx=34+c*17,gy=38+r*42;g.beginPath();g.moveTo(gx,gy+rand(-4,4));
      g.lineTo(gx+rand(5,12),gy+rand(-5,5));g.stroke();}
    var gr=g.createLinearGradient(0,h-42,0,h);
    gr.addColorStop(0,"rgba(225,232,230,0)");gr.addColorStop(1,"rgba(225,232,230,.2)");
    g.fillStyle=gr;g.fillRect(0,h-42,w,42);
  },1,1);},
  windowDark:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#323c46";g.fillRect(0,0,w,h);
    var gr=g.createLinearGradient(0,0,w,h);
    gr.addColorStop(0,"#2e4054");gr.addColorStop(0.45,"#182635");
    gr.addColorStop(0.62,"#26384a");gr.addColorStop(1,"#0f1a28");
    g.fillStyle=gr;g.fillRect(14,14,w-28,h-28);
    g.fillStyle="rgba(196,214,232,.15)"; /* sky reflection wedge */
    g.beginPath();g.moveTo(30,h-14);g.lineTo(120,14);g.lineTo(168,14);
    g.lineTo(78,h-14);g.closePath();g.fill();
    g.fillStyle="rgba(10,14,20,.5)"; /* interior mass: shelf, plant */
    g.fillRect(150,120,78,108);g.fillRect(30,170,64,58);
    g.beginPath();g.arc(196,104,26,0,7);g.fill();
    blotches(g,w,h,12,["#263442","#0c141f"],16,74,0.3);
    streaks(g,w,h,12,"rgba(160,180,205,1)",0.13,190);
    g.fillStyle="#4e5a66";
    g.fillRect(w/2-5,10,10,h-20);g.fillRect(10,h/2-5,w-20,10);
    g.fillRect(0,0,w,12);g.fillRect(0,h-12,w,12);g.fillRect(0,0,12,h);g.fillRect(w-12,0,12,h);
    g.fillStyle="rgba(200,214,230,.15)";g.fillRect(0,h-12,w,3);
    g.fillStyle="rgba(12,16,22,.5)";g.fillRect(0,h-20,w,8);
  },1,1);},
  windowLit:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#323c46";g.fillRect(0,0,w,h);
    var gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,"#d9c8a8");gr.addColorStop(0.55,"#bfa87f");gr.addColorStop(1,"#8f7a58");
    g.fillStyle=gr;g.fillRect(14,14,w-28,h-28);
    g.fillStyle="rgba(84,70,52,.5)"; /* curtain, one side drawn */
    g.fillRect(14,14,52,h-28);
    for(var i=0;i<7;i++){g.fillStyle="rgba(60,48,36,.4)";
      g.fillRect(18+i*7,14,3,h-28);}
    g.fillStyle="rgba(70,58,44,.55)"; /* shelf and plant silhouettes */
    g.fillRect(150,96,80,10);g.fillRect(150,150,80,10);
    for(var b=0;b<9;b++)g.fillRect(154+b*9,72+((b*13)%9),6,24-((b*13)%9));
    g.beginPath();g.arc(196,196,30,0,7);g.fill();
    g.fillRect(186,214,20,28);
    blotches(g,w,h,10,["#c9b48c","#a8906a"],18,84,0.3);
    g.fillStyle="#4e5a66";
    g.fillRect(w/2-5,10,10,h-20);g.fillRect(10,h/2-5,w-20,10);
    g.fillRect(0,0,w,12);g.fillRect(0,h-12,w,12);g.fillRect(0,0,12,h);g.fillRect(w-12,0,12,h);
    g.fillStyle="rgba(230,220,196,.2)";g.fillRect(0,h-12,w,3);
  },1,1);},
  dress:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#7c868f";g.fillRect(0,0,w,h);
    for(var i=0;i<17;i++){var fx=rand(0,w),fw=rand(22,84);
      var gr=g.createLinearGradient(fx,0,fx+fw,0);
      gr.addColorStop(0,"rgba(64,76,92,0)");gr.addColorStop(0.5,"rgba(32,42,56,.5)");
      gr.addColorStop(1,"rgba(64,76,92,0)");g.fillStyle=gr;g.fillRect(fx,0,fw,h);}
    for(var j=0;j<9;j++){var hx=rand(0,w),hw=rand(10,34);
      var hg=g.createLinearGradient(hx,0,hx+hw,0);
      hg.addColorStop(0,"rgba(210,220,230,0)");hg.addColorStop(0.5,"rgba(210,220,230,.13)");
      hg.addColorStop(1,"rgba(210,220,230,0)");g.fillStyle=hg;g.fillRect(hx,0,hw,h);}
    blotches(g,w,h,42,["#707c88","#586470","#828c96","#4c5866"],16,96,0.5);
    blotches(g,w,h,32,["#45433c","#36342e","#514e44"],10,76,0.54);
    streaks(g,w,h,22,"rgba(78,80,74,1)",0.34,330);
    streaks(g,w,h,10,"rgba(40,44,50,1)",0.3,260);
    speckle(g,w,h,1100,["#9aa4ae","#76828e","#646a62"],0.5,2.2);
    /* water tide lines */
    for(var t2=0;t2<4;t2++){var ty=h*rand(0.55,0.92);
      g.strokeStyle="rgba(52,54,48,"+rand(0.2,0.42)+")";g.lineWidth=rand(2,5);
      g.beginPath();g.moveTo(0,ty);
      for(var tx=0;tx<=w;tx+=32)g.lineTo(tx,ty+Math.sin(tx*0.05+t2*7)*4);
      g.stroke();}
    g.strokeStyle="rgba(80,92,110,.5)";g.lineWidth=2;
    g.beginPath();g.moveTo(0,h*0.34);g.lineTo(w,h*0.34);g.stroke();
    g.strokeStyle="rgba(200,210,220,.28)";g.lineWidth=1;g.setLineDash([5,5]);
    g.beginPath();g.moveTo(0,h*0.34+5);g.lineTo(w,h*0.34+5);g.stroke();
    g.setLineDash([]);
    for(var t=0;t<16;t++){
      var tx2=rand(0,w),ty2=rand(h*0.78,h*0.98),tw=rand(6,28),th=rand(20,72);
      g.fillStyle="rgba(20,22,27,.85)";g.beginPath();
      g.moveTo(tx2,ty2);g.lineTo(tx2+tw,ty2+rand(-6,10));g.lineTo(tx2+tw*rand(0.2,0.7),ty2+th);
      g.closePath();g.fill();}
    var wet=g.createLinearGradient(0,h*0.72,0,h);
    wet.addColorStop(0,"rgba(16,22,30,0)");wet.addColorStop(1,"rgba(16,22,30,.62)");
    g.fillStyle=wet;g.fillRect(0,h*0.72,w,h*0.28); /* soaked hem */
    baseShade(g,w,h,0.36,0.6);
  },2,1);},
  skin:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#8b99a8";g.fillRect(0,0,w,h);
    blotches(g,w,h,30,["#a8b6c4","#c2ccd6","#9fb0c2","#aeb8bc"],14,70,0.42);
    blotches(g,w,h,14,["#8fa2b8","#7e94ac","#96a4ae"],8,40,0.36);
    for(var i=0;i<26;i++){ /* vein-like mottling */
      g.strokeStyle="rgba(96,118,150,"+rand(0.14,0.4)+")";
      g.lineWidth=rand(0.6,1.8);g.beginPath();
      var x=rand(0,w),y=rand(0,h);g.moveTo(x,y);
      g.bezierCurveTo(x+rand(-40,40),y+rand(10,50),x+rand(-50,50),y+rand(40,90),
                      x+rand(-60,60),y+rand(70,130));g.stroke();}
    speckle(g,w,h,140,["#9fb0c0","#b4c0ca"],0.4,1.1);
  },1.6,1.6);},
  hair:function(){return canvasTex(256,512,function(g,w,h){
    var bg=g.createLinearGradient(0,0,w,0);
    bg.addColorStop(0,"#090d13");bg.addColorStop(0.5,"#141b25");
    bg.addColorStop(1,"#080b10");
    g.fillStyle=bg;g.fillRect(0,0,w,h);
    for(var c2=0;c2<26;c2++){ /* wet clump masses under the strands */
      var cx=rand(0,w),cw=rand(14,44);
      var cg=g.createLinearGradient(cx,0,cx+cw,0);
      cg.addColorStop(0,"rgba(0,0,0,0)");
      cg.addColorStop(0.5,"rgba(52,66,84,"+rand(0.12,0.3)+")");
      cg.addColorStop(1,"rgba(0,0,0,0)");
      g.fillStyle=cg;g.fillRect(cx,0,cw,h);}
    for(var i=0;i<1150;i++){
      var x=rand(-6,w+6),edge=Math.abs(x-w/2)/(w/2);
      var len=h*rand(0.7,1.0)*(1-edge*0.22);
      var shade=rand(12,52)|0;
      g.strokeStyle="rgba("+shade+","+(shade+6)+","+(shade+18)+","+rand(0.45,1)+")";
      g.lineWidth=rand(1.1,3.6);g.beginPath();g.moveTo(x,-6);
      g.bezierCurveTo(x+rand(-15,15),len*0.36,x+rand(-21,21),len*0.72,
                      x+rand(-25,25),len);g.stroke();}
    for(var j=0;j<26;j++){
      var sx=rand(0,w);
      g.strokeStyle="rgba(120,142,170,"+rand(0.03,0.09)+")";
      g.lineWidth=rand(0.5,1.0);g.beginPath();g.moveTo(sx,0);
      g.bezierCurveTo(sx+rand(-11,11),h*0.4,sx+rand(-17,17),h*0.75,sx+rand(-19,19),h*rand(0.8,1));
      g.stroke();}
  },1,1);},
  books:function(){return canvasTex(512,128,function(g,w,h){
    g.fillStyle="#20242a";g.fillRect(0,0,w,h);
    var x=0;
    while(x<w){
      var bw=rand(14,34),bh=h*rand(0.72,0.97);
      var cols=["#4a5058","#3c4650","#565a52","#46484e","#52565e","#3e4a4a","#5a5450"];
      g.fillStyle=cols[(Math.random()*cols.length)|0];
      g.fillRect(x,h-bh,bw-2,bh);
      g.fillStyle="rgba(220,228,236,.16)";
      g.fillRect(x+2,h-bh+6,bw-6,2);g.fillRect(x+2,h-14,bw-6,2);
      g.fillStyle="rgba(0,0,0,.4)";g.fillRect(x+bw-3,h-bh,2,bh);
      if(Math.random()<0.14){g.save();g.translate(x+bw/2,h);
        g.rotate(rand(-0.1,0.1));g.fillStyle="#424a52";
        g.fillRect(-bw/2,-bh*0.9,bw-2,bh*0.9);g.restore();}
      x+=bw;
    }
    blotches(g,w,h,10,["#2c3138","#1c2026"],10,50,0.3);
  },1,1);},
  facade:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#5e656d";g.fillRect(0,0,w,h);
    blotches(g,w,h,48,["#4e565e","#5c636a","#454e56","#565c58"],18,92,0.22);
    speckle(g,w,h,1800,["#586069","#6e767e","#464e56"],0.5,2.2);
    g.strokeStyle="rgba(26,31,38,.4)";g.lineWidth=2;
    for(var i=0;i<=4;i++){g.beginPath();g.moveTo(i*128,0);g.lineTo(i*128,h);g.stroke();}
    g.beginPath();g.moveTo(0,h*0.5);g.lineTo(w,h*0.5);g.stroke();
    streaks(g,w,h,22,"rgba(26,32,40,1)",0.32,300);
    cracks(g,w,h,5,"#323a42",0.5);
    for(var r=0;r<4;r++)for(var c=0;c<4;c++){
      var x=34+c*122,y=26+r*122,roll=Math.random();
      var lit=roll<0.17,warm=roll<0.1;
      g.fillStyle="#313a44";g.fillRect(x-5,y-5,86,92);
      var gr=g.createLinearGradient(x,y,x+76,y+82);
      if(lit&&warm){gr.addColorStop(0,"#d8c4a0");gr.addColorStop(0.6,"#b89c74");gr.addColorStop(1,"#8a7350");}
      else if(lit){gr.addColorStop(0,"#c2d0dc");gr.addColorStop(1,"#76889c");}
      else{gr.addColorStop(0,"#2c3a4c");gr.addColorStop(0.5,"#141f2c");gr.addColorStop(1,"#22303f");}
      g.fillStyle=gr;g.fillRect(x,y,76,82);
      if(lit){ /* curtain edge and a dark interior shape */
        g.fillStyle="rgba(52,46,38,.55)";g.fillRect(x+4,y+4,20,74);
        g.fillStyle="rgba(40,36,30,.4)";g.fillRect(x+44,y+38,28,40);
      }else if(Math.random()<0.55){ /* blinds, half down */
        g.fillStyle="rgba(150,158,164,.4)";
        var bh=rand(24,58);g.fillRect(x+3,y+3,70,bh);
        g.fillStyle="rgba(30,36,42,.35)";
        for(var bl=0;bl<bh;bl+=6)g.fillRect(x+3,y+3+bl,70,2);
      }
      if(Math.random()<0.4){ /* diagonal sky reflection on glass */
        g.fillStyle="rgba(190,208,226,.13)";
        g.beginPath();g.moveTo(x+10,y+82);g.lineTo(x+44,y);
        g.lineTo(x+62,y);g.lineTo(x+28,y+82);g.closePath();g.fill();
      }
      g.fillStyle="#454f59";g.fillRect(x+35,y,6,82);g.fillRect(x,y+38,76,5);
      g.fillStyle="rgba(210,222,234,.18)";g.fillRect(x-5,y+87,86,4);
      var sg=g.createLinearGradient(0,y+90,0,y+122);
      sg.addColorStop(0,"rgba(20,26,32,.55)");sg.addColorStop(1,"rgba(20,26,32,0)");
      g.fillStyle=sg;g.fillRect(x-2,y+90,80,32); /* sill stain */
      if(Math.random()<0.42){ /* outdoor AC unit under the window */
        var ax=x+rand(2,34),ay=y+94;
        g.fillStyle="#6a7278";g.fillRect(ax,ay,42,26);
        g.fillStyle="rgba(20,26,32,.6)";
        g.beginPath();g.arc(ax+13,ay+13,8,0,7);g.fill();
        g.strokeStyle="rgba(20,26,32,.5)";g.lineWidth=1.5;
        for(var sl=0;sl<4;sl++){g.beginPath();g.moveTo(ax+26,ay+5+sl*5);
          g.lineTo(ax+39,ay+5+sl*5);g.stroke();}
        g.fillStyle="rgba(210,220,230,.14)";g.fillRect(ax,ay,42,3);
      }
    }
    baseShade(g,w,h,0.16,0.62);
  },1,1);},
  shutter:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#5f676e";g.fillRect(0,0,w,h);
    for(var y=0;y<h;y+=16){
      var lg=g.createLinearGradient(0,y,0,y+16);
      lg.addColorStop(0,"rgba(225,233,240,.2)");
      lg.addColorStop(0.35,"rgba(140,150,158,.12)");
      lg.addColorStop(0.78,"rgba(28,34,42,.34)");
      lg.addColorStop(1,"rgba(10,14,20,.62)");
      g.fillStyle=lg;g.fillRect(0,y,w,16);}
    blotches(g,w,h,24,["#525a61","#6a7278","#454e55"],14,74,0.32);
    streaks(g,w,h,16,"rgba(84,66,48,1)",0.34,210);
    streaks(g,w,h,8,"rgba(24,30,38,1)",0.3,190);
    speckle(g,w,h,900,["#767f86","#4c545b","#8a9298"],0.5,1.7);
    for(var d=0;d<7;d++){ /* dents */
      g.strokeStyle="rgba(18,24,30,.4)";g.lineWidth=rand(1,2.4);
      g.beginPath();g.arc(rand(0,w),rand(0,h),rand(8,30),rand(0,3),rand(3,6));g.stroke();}
    g.fillStyle="rgba(70,54,40,.4)";g.fillRect(0,h-22,w,22); /* rust foot */
    blotches(g,w,h,10,["#5c4a38","#4c3e30"],6,30,0.4);
    baseShade(g,w,h,0.2,0.64);
  },2,1.4);},
  roofTile:function(){return canvasTex(512,512,function(g,w,h){
    g.fillStyle="#3a424c";g.fillRect(0,0,w,h);
    var rh=64,tw=64;
    for(var r=0;r<9;r++){
      for(var c=-1;c<9;c++){
        var x=c*tw+(r%2?tw/2:0),y=r*rh;
        var v=rand(-8,10)|0;
        var gr=g.createLinearGradient(x,y,x+tw,y);
        gr.addColorStop(0,"rgb("+(44+v)+","+(52+v)+","+(62+v)+")");
        gr.addColorStop(0.42,"rgb("+(78+v)+","+(88+v)+","+(100+v)+")");
        gr.addColorStop(0.58,"rgb("+(62+v)+","+(72+v)+","+(84+v)+")");
        gr.addColorStop(1,"rgb("+(36+v)+","+(44+v)+","+(54+v)+")");
        g.fillStyle=gr;g.fillRect(x,y,tw,rh);
        g.fillStyle="rgba(8,11,16,.55)";g.fillRect(x,y+rh-7,tw,7);
        g.fillStyle="rgba(210,222,234,.12)";g.fillRect(x+tw*0.36,y,4,rh-7);
      }
    }
    blotches(g,w,h,26,["#2e3830","#26302a","#3c4a3a"],12,64,0.34); /* moss */
    blotches(g,w,h,16,["#2a3138","#454f58"],16,80,0.26);
    speckle(g,w,h,1200,["#525c66","#2c343c","#626c74"],0.5,1.8);
    streaks(g,w,h,12,"rgba(20,26,24,1)",0.3,220);
  },3,3);},
  vending:function(){return canvasTex(256,384,function(g,w,h){
    g.fillStyle="#2c343c";g.fillRect(0,0,w,h);
    var gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,"#dfe9f0");gr.addColorStop(0.5,"#b9c9d6");gr.addColorStop(1,"#8fa4b4");
    g.fillStyle=gr;g.fillRect(10,10,w-86,h-96);
    g.fillStyle="#e8f0f4";g.fillRect(10,10,w-86,34); /* lit header */
    g.fillStyle="rgba(70,96,120,.75)";
    g.font="700 24px 'Hiragino Mincho ProN','Yu Mincho',serif";
    g.textAlign="center";g.fillText("飲料",10+(w-86)/2,36);
    var cols=["#7e4a44","#4a5e6e","#6e6a4a","#54685a","#7a6248","#5a5468","#86604e","#48626a"];
    for(var shelf=0;shelf<3;shelf++){
      var sy=64+shelf*72;
      g.fillStyle="rgba(40,52,64,.5)";g.fillRect(14,sy+44,w-94,5);
      for(var i=0;i<6;i++){
        var cx=22+i*26;
        g.fillStyle=cols[(Math.random()*cols.length)|0];
        if(Math.random()<0.5){g.fillRect(cx,sy+8,17,36);
          g.fillStyle="rgba(235,240,244,.65)";g.fillRect(cx,sy+20,17,9);}
        else{g.fillRect(cx+2,sy+14,13,30);
          g.fillRect(cx+6,sy+4,5,10);
          g.fillStyle="rgba(235,240,244,.55)";g.fillRect(cx+2,sy+24,13,8);}
      }
      g.fillStyle="rgba(244,248,250,.85)";g.fillRect(14,sy+50,w-94,9);
      g.fillStyle="rgba(60,72,84,.8)";
      for(var pr=0;pr<6;pr++)g.fillRect(24+pr*26,sy+53,14,3);
    }
    g.fillStyle="rgba(20,28,36,.28)"; /* glass reflection */
    g.beginPath();g.moveTo(30,h-86);g.lineTo(96,10);g.lineTo(132,10);
    g.lineTo(66,h-86);g.closePath();g.fill();
    g.fillStyle="#39434c";g.fillRect(w-68,10,58,h-96); /* side panel */
    g.fillStyle="#141a20";g.fillRect(w-58,44,38,54);
    g.fillStyle="#c8d6e0";g.fillRect(w-52,52,26,16);
    g.fillStyle="#8a949c";g.beginPath();g.arc(w-39,124,9,0,7);g.fill();
    g.fillStyle="#20262e";g.fillRect(w-56,150,34,7);
    for(var bt=0;bt<4;bt++){g.fillStyle=bt?"#5c666e":"#a8544c";
      g.beginPath();g.arc(w-52+bt*10,182,3.4,0,7);g.fill();}
    g.fillStyle="#1c232b";g.fillRect(10,h-78,w-20,62); /* pickup flap */
    g.fillStyle="rgba(200,214,226,.16)";g.fillRect(10,h-78,w-20,4);
    g.fillStyle="rgba(200,214,226,.1)";g.fillRect(16,h-52,w-32,3);
  },1,1);},
  tactile:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#6e6248";g.fillRect(0,0,w,h);
    blotches(g,w,h,24,["#5e543e","#7c7054","#4e4634"],14,66,0.34);
    speckle(g,w,h,900,["#7c7054","#544c38","#8a7e60"],0.5,1.8);
    for(var y=0;y<4;y++)for(var x=0;x<4;x++){
      var cx=32+x*64,cy=32+y*64;
      var gr=g.createRadialGradient(cx-4,cy-5,2,cx,cy,17);
      gr.addColorStop(0,"#a2946e");gr.addColorStop(0.7,"#7c7054");
      gr.addColorStop(1,"#4e4634");
      g.fillStyle=gr;g.beginPath();g.arc(cx,cy,16,0,7);g.fill();
    }
    g.strokeStyle="rgba(24,22,16,.6)";g.lineWidth=4;g.strokeRect(0,0,w,h);
  },1,8);},
  marking:function(){return canvasTex(256,256,function(g,w,h){
    g.clearRect(0,0,w,h);
    g.fillStyle="rgba(226,232,238,.92)";g.fillRect(0,0,w,h);
    for(var i=0;i<260;i++){ /* worn through to the asphalt */
      g.globalCompositeOperation="destination-out";
      g.globalAlpha=rand(0.25,0.95);
      g.beginPath();g.ellipse(rand(0,w),rand(0,h),rand(2,17),rand(1,6),rand(0,3.14),0,7);g.fill();}
    g.globalCompositeOperation="source-over";g.globalAlpha=1;
    blotches(g,w,h,18,["#8a9298","#6a7278"],8,42,0.3);
    speckle(g,w,h,500,["#9aa2a8","#5c646a"],0.5,1.6);
  },1,1);},
  blade:function(){return canvasTex(128,512,function(g,w,h){
    var gr=g.createLinearGradient(0,0,w,0);
    gr.addColorStop(0,"#5c6c7c");gr.addColorStop(0.34,"#93a8ba");
    gr.addColorStop(0.55,"#c3d2de");gr.addColorStop(0.78,"#7e94a8");
    gr.addColorStop(1,"#e6eef4");
    g.fillStyle=gr;g.fillRect(0,0,w,h);
    g.fillStyle="rgba(38,50,64,.55)";g.fillRect(w*0.3,0,7,h); /* fuller */
    g.fillStyle="rgba(240,246,250,.8)"; /* hamon: wavy temper line */
    g.beginPath();g.moveTo(w,0);
    for(var y=0;y<=h;y+=16)g.lineTo(w*0.8+Math.sin(y*0.09)*9+Math.sin(y*0.023)*6,y);
    g.lineTo(w,h);g.closePath();g.fill();
    for(var i=0;i<40;i++){g.strokeStyle="rgba(240,246,250,"+rand(0.08,0.3)+")";
      g.lineWidth=rand(0.5,1.2);g.beginPath();
      var sx=rand(0,w),sy=rand(0,h);g.moveTo(sx,sy);
      g.lineTo(sx+rand(-14,14),sy+rand(30,120));g.stroke();}
    blotches(g,w,h,8,["#6a7c8c","#54626e"],6,30,0.3);
  },1,1);},
  wrap:function(){return canvasTex(128,256,function(g,w,h){
    g.fillStyle="#232a34";g.fillRect(0,0,w,h);
    g.fillStyle="#39434f";
    for(var y=0;y<8;y++)for(var x=0;x<4;x++){
      var cx=x*32+((y%2)?16:0),cy=y*32;
      g.beginPath();g.moveTo(cx,cy-15);g.lineTo(cx+15,cy);
      g.lineTo(cx,cy+15);g.lineTo(cx-15,cy);g.closePath();g.fill();
      g.fillStyle="#141a21";
      g.beginPath();g.moveTo(cx,cy-7);g.lineTo(cx+7,cy);
      g.lineTo(cx,cy+7);g.lineTo(cx-7,cy);g.closePath();g.fill();
      g.fillStyle="#39434f";
    }
    for(var m=0;m<5;m++){g.fillStyle="rgba(176,148,96,.85)";
      g.beginPath();g.arc(32+(m%2)*64,32+m*48,4,0,7);g.fill();}
    speckle(g,w,h,300,["#2e3742","#1a212a"],0.5,1.4);
  },2,2);},
  shaft:function(){return canvasTex(128,512,function(g,w,h){
    g.fillStyle="#4c3a28";g.fillRect(0,0,w,h);
    for(var i=0;i<46;i++){
      g.strokeStyle="rgba("+(28+rand(0,36)|0)+","+(19+rand(0,24)|0)+",11,"+rand(0.35,0.7)+")";
      g.lineWidth=rand(0.7,2.4);g.beginPath();var x=rand(0,w);
      g.moveTo(x,0);g.bezierCurveTo(x+rand(-5,5),h*0.33,x+rand(-5,5),h*0.66,x+rand(-4,4),h);g.stroke();}
    for(var j=0;j<12;j++){
      g.strokeStyle="rgba(168,134,94,"+rand(0.1,0.28)+")";
      g.lineWidth=rand(0.6,1.4);g.beginPath();var x2=rand(0,w);
      g.moveTo(x2,0);g.lineTo(x2+rand(-6,6),h);g.stroke();}
    blotches(g,w,h,12,["#3a2c1e","#5c4630"],10,44,0.3);
    speckle(g,w,h,400,["#5c4630","#33261a"],0.5,1.6);
  },1,2);},
  handSkin:function(){return canvasTex(256,256,function(g,w,h){
    g.fillStyle="#a87f63";g.fillRect(0,0,w,h);
    blotches(g,w,h,36,["#b8916f","#97755a","#c09a76","#8a6a52"],14,66,0.4);
    blotches(g,w,h,14,["#96685a","#a87668"],8,36,0.3);
    for(var i=0;i<26;i++){ /* creases */
      g.strokeStyle="rgba(96,64,48,"+rand(0.16,0.4)+")";
      g.lineWidth=rand(0.7,1.8);g.beginPath();
      var x=rand(0,w),y=rand(0,h);g.moveTo(x,y);
      g.quadraticCurveTo(x+rand(-34,34),y+rand(-12,12),x+rand(-60,60),y+rand(-18,18));g.stroke();}
    speckle(g,w,h,900,["#b8916f","#8a6a52","#c4a07c"],0.4,1.3);
  },1.4,1.4);},
  seal:function(){return canvasTex(256,256,function(g,w,h){
    g.clearRect(0,0,w,h);
    g.strokeStyle="rgba(190,235,255,.95)";g.lineWidth=5;
    g.beginPath();g.arc(128,128,112,0,7);g.stroke();
    g.lineWidth=2.5;g.beginPath();g.arc(128,128,88,0,7);g.stroke();
    g.beginPath();g.arc(128,128,44,0,7);g.stroke();
    for(var i=0;i<12;i++){
      var a=i/12*Math.PI*2;
      g.save();g.translate(128+Math.cos(a)*100,128+Math.sin(a)*100);g.rotate(a);
      g.fillStyle="rgba(190,235,255,.9)";g.fillRect(-2,-9,4,18);g.restore();
    }
    g.beginPath();
    for(var k=0;k<=5;k++){var a2=-Math.PI/2+k*4*Math.PI/5;
      var px=128+Math.cos(a2)*80,py=128+Math.sin(a2)*80;
      if(k===0)g.moveTo(px,py);else g.lineTo(px,py);}
    g.stroke();
  },1,1);}
};

/* shop sign boards: real glyphs, muted glow. A blank emissive bar
   is the fastest way to read "box"; two kanji make it a street. */
function signTex(chars,bg,fg,vertical){
  return canvasTex(vertical?128:512,vertical?512:128,function(g,w,h){
    g.fillStyle=bg;g.fillRect(0,0,w,h);
    blotches(g,w,h,14,["rgba(0,0,0,.35)","rgba(255,255,255,.06)"],10,60,0.3);
    g.strokeStyle=fg;g.globalAlpha=0.55;g.lineWidth=3;
    g.strokeRect(7,7,w-14,h-14);g.globalAlpha=1;
    g.fillStyle=fg;g.textAlign="center";g.textBaseline="middle";
    g.shadowColor=fg;g.shadowBlur=17;
    var n=chars.length;
    if(vertical){
      g.font="700 "+Math.min(88,(h-40)/n*0.92)+"px 'Hiragino Mincho ProN','Yu Mincho','Noto Serif JP',serif";
      for(var i=0;i<n;i++)g.fillText(chars[i],w/2,h*(i+0.5)/n);
    }else{
      g.font="700 "+Math.min(84,(w-60)/n*0.92)+"px 'Hiragino Mincho ProN','Yu Mincho','Noto Serif JP',serif";
      for(var j=0;j<n;j++)g.fillText(chars[j],w*(j+0.5)/n,h/2+3);
    }
    g.shadowBlur=0;
    streaks(g,w,h,7,"rgba(10,12,16,1)",0.3,90);
  },1,1);
}
TEX.signA=function(){return signTex("酒食","#2e2620","#e8c898",false);};
TEX.signB=function(){return signTex("薬局","#1e2c34","#b8d8e8",false);};
TEX.signC=function(){return signTex("麺茶","#32262a","#e0b0b8",false);};
TEX.signD=function(){return signTex("本屋","#22302a","#a8ccb0",false);};
TEX.signE=function(){return signTex("旅館","#2a2c34","#c8d4e4",false);};
TEX.signV=function(){return signTex("居酒屋","#2e2620","#e8c898",true);};
TEX.signV2=function(){return signTex("食堂","#223038","#b8d8e8",true);};
TEX.stationSign=function(){return signTex("駅","#242c34","#d4e2ee",false);};
TEX.convSign=function(){return signTex("食品・酒","#26323a","#cfe0ea",false);};
(function(){var cache={};
  ["signA","signB","signC","signD","signE","signV","signV2",
   "stationSign","convSign"].forEach(function(k){
    var f=TEX[k];TEX[k]=function(){
      if(!cache[k]){cache[k]=f();cache[k].userData.shared=true;}
      return cache[k];};});
})();
/* same texture, different offset and scale, so walls and floors do
   not repeat in lockstep where the eye can catch the pattern */
function texVariant(tex,rx,ry){
  var t=tex.clone();
  t.needsUpdate=true;
  t.repeat.set(rx,ry);
  /* offset/rotation derived from the repeat, not rolled fresh:
     a facade must not slide its lit windows between loads */
  t.offset.set(hash01(rx*13.7,ry*7.9,3),hash01(rx*5.3,ry*17.1,9));
  t.center.set(0.5,0.5);
  t.rotation=(hash01(rx*3.1,ry*11.3,5)-0.5)*0.06;
  return t;
}
/* procedural textures are generated once and cloned: rebuilding
   the same 512px canvas for every prop was pure load time */
(function(){
  var cache={};
  Object.keys(TEX).forEach(function(k){
    var orig=TEX[k];
    TEX[k]=function(){
      if(!cache[k])cache[k]=orig();
      var t=cache[k].clone();t.needsUpdate=true;return t;
    };
  });
})();
function physMat(opts){
  var o={};for(var k in opts){
    if(k==="sheen"||k==="sheenRoughness"||k==="sheenColor"||
       k==="clearcoat"||k==="clearcoatRoughness"||
       k==="envMapIntensity"||k==="bumpMap"||k==="bumpScale")continue;
    o[k]=opts[k];}
  return new THREE.MeshStandardMaterial(o);
}
function mat(color,rough,opts){
  var m=new THREE.MeshLambertMaterial({color:color});
  /* a whisper of the colour itself, so unlit faces keep their
     material identity instead of collapsing to black slabs */
  m.emissive=new THREE.Color(color).multiplyScalar(0.19);
  if(opts)for(var k in opts)m[k]=opts[k];
  return m;
}
var _softTex=null;
function softDotTexture(){
  if(_softTex)return _softTex;
  _softTex=canvasTex(128,128,function(g){
    var gr=g.createRadialGradient(64,64,2,64,64,62);
    gr.addColorStop(0,"rgba(255,255,255,1)");gr.addColorStop(0.35,"rgba(255,255,255,.6)");
    gr.addColorStop(0.7,"rgba(255,255,255,.18)");gr.addColorStop(1,"rgba(255,255,255,0)");
    g.fillStyle=gr;g.fillRect(0,0,128,128);
  },1,1);
  _softTex.userData.shared=true;
  return _softTex;
}
var _unitPlane=null,_aoMats={},_poolMats={};
function groundDecal(x,z,w,d,material,y,ry,order){
  if(!_unitPlane){_unitPlane=new THREE.PlaneGeometry(1,1);
    _unitPlane.userData.shared=true;}
  var m=new THREE.Mesh(_unitPlane,material);
  m.rotation.x=-Math.PI/2; if(ry)m.rotation.z=ry;
  m.scale.set(w,d,1); m.position.set(x,y,z);
  m.renderOrder=order||1; W.group.add(m);
  return m;
}
/* fake AO: a soft dark pool under anything that stands on the ground,
   so props and walls sit in the scene instead of floating on it */
function contactShadow(x,z,w,d,op,ry){
  var key=Math.round((op||0.34)*20);
  if(!_aoMats[key]){_aoMats[key]=new THREE.MeshBasicMaterial({map:softDotTexture(),
    color:0x000000,transparent:true,opacity:key/20,depthWrite:false});
    _aoMats[key].userData.shared=true;}
  return groundDecal(x,z,w,d,_aoMats[key],0.045,ry,1);
}
function lightPool(x,z,w,d,color,op,ry,y){
  var key=color+"_"+Math.round((op||0.1)*50);
  if(!_poolMats[key]){_poolMats[key]=new THREE.MeshBasicMaterial({map:softDotTexture(),
    color:color,transparent:true,opacity:op||0.1,depthWrite:false,
    blending:THREE.AdditiveBlending});
    _poolMats[key].userData.shared=true;}
  return groundDecal(x,z,w,d,_poolMats[key],y||0.055,ry,2);
}
function stainDecal(x,z,w,d,op,ry){
  return contactShadow(x,z,w,d,op||0.3,ry);
}
/* ================= world building ================= */
var W=null;
function newWorld(){
  if(W)resetStageCues();
  if(W){
    scene.remove(W.group);
    var seenGeo=new Set(),seenMat=new Set(),seenTex=new Set();
    W.group.traverse(function(o){
      if(o.geometry&&!seenGeo.has(o.geometry)){
        seenGeo.add(o.geometry);
        if(!(o.geometry.userData&&o.geometry.userData.shared))
          o.geometry.dispose();
      }
      var mats=Array.isArray(o.material)?o.material:
        (o.material?[o.material]:[]);
      mats.forEach(function(m){
        if(seenMat.has(m))return;seenMat.add(m);
        if(m.userData&&m.userData.shared)return;
        ["map","normalMap","roughnessMap","metalnessMap","bumpMap",
         "emissiveMap","alphaMap","aoMap"].forEach(function(slot){
          var t=m[slot];
          if(t&&!seenTex.has(t)){seenTex.add(t);
            if(!(t.userData&&t.userData.shared))t.dispose();}
        });
        m.dispose();
      });
    });
  }
  W={group:new THREE.Group(),colliders:[],hideZones:[],safeZones:[],doors:[],
     openGaps:[],
     floorZones:[],flickers:[],lampLights:[],curtains:[],fireflies:null,fogPatches:[],
     playerSpawns:[{x:0,z:34}],ghostSpawns:[{x:0,z:-24}],grid:null};
  scene.add(W.group);
  return W;
}
/* colliders keep the shape of the thing they stand
   for: a rotated box is tested as a rotated box, a
   trunk or a rock as a circle. The old axis-aligned
   bounding box of a rotated building reached metres
   past its walls at the corners, so alleys that
   looked open were sealed by invisible corners and
   roofs (colliders at ground level, wider than the
   walls under them) blocked streets they never
   touched. x1..z2 remains as the bounding box for
   the spatial hash, the nav grid bounds and the
   minimap; the exact tests use cx/cz/hw/hd/rot or
   the circle radius. */
function addCollider(x,z,w,d,o){
  o=o||{};
  var rot=o.ry||0;
  var hw=w/2,hd=d/2;
  var ex=hw,ez=hd;
  if(rot){
    var c=Math.abs(Math.cos(rot)),sn=Math.abs(Math.sin(rot));
    ex=hw*c+hd*sn;ez=hw*sn+hd*c;
  }
  if(o.circleR){hw=hd=o.circleR;ex=ez=o.circleR;rot=0;}
  W.colliders.push({x1:x-ex,x2:x+ex,z1:z-ez,z2:z+ez,
    cx:x,cz:z,hw:hw,hd:hd,rot:rot,
    circleR:o.circleR||0,
    tall:o.low?false:(o.tall!==false),
    ghostBlock:o.low?false:(o.ghostBlock!==false),
    low:!!o.low,step:!!o.step,topY:o.topY??Infinity,bottomY:o.bottomY??-Infinity,occlude:!!o.occlude});
}
function B(w,h,d,x,z,material,o){
  o=o||{};
  var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  m.position.set(x,(o.y!=null?o.y:groundHeightAt(x,z)+h/2),z);
  if(o.ry)m.rotation.y=o.ry; if(o.rx)m.rotation.x=o.rx; if(o.rz)m.rotation.z=o.rz;
  m.castShadow=o.cast!==false; m.receiveShadow=o.receive!==false;
  W.group.add(m);
  var bottomY=m.position.y-h/2;
  if(o.ao!==false&&!W.mapRuntime&&bottomY<0.3&&h>0.45&&w*d>0.5)
    contactShadow(x,z,w+0.9,d+0.9,clamp(0.15+h*0.04,0.18,0.37),o.ry?-o.ry:0);
  /* what she can walk under never blocks her feet:
     roofs, lintels and torii beams hang above head
     height, so they carry no ground collider (they
     used to, wider than the walls beneath them).
     What she can step over (top at 0.4m or below)
     is low: no blocking, a small vault instead. */
  const base=groundHeightAt(x,z);
  if(o.occlude||(o.collide!==false&&(W.mapRuntime||bottomY<1.9))){
    o.topY=m.position.y+h/2;o.bottomY=bottomY;
    if(o.topY<=base+0.4)o.low=true;
    if(o.collide===false){o.ghostBlock=false;o.low=false;o.occlude=true;}
    addCollider(x,z,w,d,o);
  }
  return m;
}
function CYL(rt,rb,h,x,z,material,o){
  o=o||{};
  var m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,o.seg||12),material);
  m.position.set(x,(o.y!=null?o.y:groundHeightAt(x,z)+h/2),z);
  if(o.rx)m.rotation.x=o.rx; if(o.rz)m.rotation.z=o.rz; if(o.ry)m.rotation.y=o.ry;
  m.castShadow=o.cast!==false; m.receiveShadow=true;
  W.group.add(m);
  if(o.ao!==false&&!W.mapRuntime&&o.collide&&h>0.9&&Math.max(rt,rb)>0.06)
    contactShadow(x,z,Math.max(rt,rb)*5.2,Math.max(rt,rb)*5.2,0.4);
  if(o.collide){
    o.topY=m.position.y+h/2;o.bottomY=m.position.y-h/2;
    const base=groundHeightAt(x,z);
    if(o.topY<=base+0.4)o.low=true;
    if(W.mapRuntime||o.bottomY<1.9)
      addCollider(x,z,0,0,Object.assign({},o,
        {circleR:Math.max(rt,rb)}));
  }
  return m;
}
function SPH(r,x,y,z,material,o){
  o=o||{};
  var m=new THREE.Mesh(new THREE.SphereGeometry(r,o.seg||14,Math.max(8,(o.seg||14)*0.7|0)),material);
  m.position.set(x,y,z);
  if(o.sx||o.sy||o.sz)m.scale.set(o.sx||1,o.sy||1,o.sz||1);
  m.castShadow=o.cast!==false; m.receiveShadow=true;
  W.group.add(m);
  return m;
}
function PLANE(w,d,x,z,material,o){
  o=o||{};
  var m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),material);
  m.rotation.x=-Math.PI/2; if(o.rz)m.rotation.z=o.rz;
  m.position.set(x,o.y||0.02,z); m.receiveShadow=true;
  W.group.add(m);
  return m;
}
function hideZone(){}
function safeZone(){}
function floorZone(x1,x2,z1,z2,floor){W.floorZones.push({x1:x1,x2:x2,z1:z1,z2:z2,floor:floor});}
function syncSky(){
  if(W&&W.skyGroup){W.skyGroup.position.x=camera.position.x;
    W.skyGroup.position.z=camera.position.z;}
}
function skyExtras(textureName="storm"){
  /* gradient dome: horizon keeps a breath of blue-grey so roofs
     and the perimeter wall separate from the sky instead of
     merging into one black field. Radius stays inside every
     stage's far plane. */
  var skyTex=pbrTex(textureName,"diff",1,1);
  skyTex.wrapT=THREE.ClampToEdgeWrapping;skyTex.repeat.set(2,2.42);skyTex.offset.set(0,-1.06);
  var dome=new THREE.Mesh(new THREE.SphereGeometry(51,48,24),
    new THREE.MeshBasicMaterial({map:skyTex,side:THREE.BackSide,
      fog:false,depthWrite:false}));
  W.skyMat=dome.material;
  var skyGroup=new THREE.Group();skyGroup.userData.noExpand=1;
  W.skyGroup=skyGroup;W.group.add(skyGroup);
  dome.renderOrder=-2;dome.position.y=2;skyGroup.add(dome);
  W.moonParts=null;W.townGlowParts=null;
}

function stageMats(){
  var mats={
    wall:pbrMat("damaged_plaster",0xc2c4bc,0.94,0,3,2),
    wallB:pbrMat("concrete_block_wall",0xb4bcc2,0.94,0,3.4,1.4),
    hosp:pbrMat("concrete_wall_008",0xb8c0c2,0.9,0,3,2),
    wood:pbrMat("japanese_wooden_wall",0x6e6252,0.92,0,2,2),
    metal:pbrMat("rusty_metal_02",0x5e666e,0.62,0.45,1.5,1.5),
    darkMetal:pbrMat("rusted_shutter",0x7c8894,0.55,0.5,1.5,1.5),
    stone:pbrMat("mossy_stone_wall",0xa8b0a2,0.97,0,2.5,2),
    locker:pbrMat("rusted_shutter",0x9aa8ae,0.55,0.35,1,2),
    fabric:pbrMat("denim_fabric",0x7e868c,0.98,0,2,2),
    leaf:pbrMat("leafy_grass",0x42564a,1,0,2.5,2.5),
    leaf2:pbrMat("leafy_grass",0x4e6254,1,0,2.8,2.8),
    trunk:pbrMat("japanese_cedar_bark",0xa89888,1,0,1.5,2.5),
    lit:new THREE.MeshStandardMaterial({map:TEX.windowLit(),color:0xb9c2ca,emissive:0x6d7f92,emissiveIntensity:0.3,roughness:0.4}),
    dark:new THREE.MeshStandardMaterial({map:TEX.windowDark(),roughness:0.28,metalness:0.22,emissive:0x141e2a,emissiveIntensity:0.5})
  };
  mats.leaf.flatShading=true;mats.leaf2.flatShading=true;
  return mats;
}
function crateStack(x,z,M,n){
  if(!crateStack._mat){
    crateStack._mat=pbrMat("japanese_wooden_wall",0x4c463e,0.97,0,1,1);
    crateStack._mat2=pbrMat("denim_fabric",0x3e4448,0.98,0,1,1);}
  for(var i=0;i<(n||3);i++){
    var s=rand(0.72,1.05);
    B(s,s*0.82,s,x+rand(-0.55,0.55),z+rand(-0.55,0.55),
      i%2?crateStack._mat:crateStack._mat2,
      {y:s*0.41+(i>1?s*0.7:0),ry:rand(-0.3,0.3),low:i>1});
  }
  hideZone(x,z,2.1,"荷物の陰",x+1.5,z+0.6,-Math.PI/2);
}
var CHALLENGE_DENSITIES={
  low:{id:"low",label:"少ない",ghosts:120,areaGhosts:50,
    scoreMul:0.8,cols:11,rows:11},
  normal:{id:"normal",label:"普通",ghosts:180,areaGhosts:100,
    scoreMul:1,cols:14,rows:13},
  high:{id:"high",label:"多い",ghosts:240,areaGhosts:150,
    scoreMul:1.5,cols:16,rows:15}};
var selectedChallengeDensity="normal";
function challengeDensity(id){
  return CHALLENGE_DENSITIES[id]||CHALLENGE_DENSITIES.normal;
}
/* base heal chance for an ordinary ghost; tough kinds and
   high respawn multipliers drop far more (enemyDropChance) */
var CHALLENGE_DROP_CHANCE=0.12;
/* no limit on simultaneous attacks: every ghost who
   reaches her lands her hit. Only the same ghost waits
   this long before striking again, so one body cannot
   drain her in consecutive frames */
var CHALLENGE_HIT_INTERVAL=0.9;
var CHALLENGE_DETAIL_POOL=10;
var CHALLENGE_LOD_POOL=96;
/* the hero may come back three times in a run; the
   fourth death ends it */
var HERO_REVIVE_MAX=3;
// One shared timer starts when the training boss dies.
var ARENA_RETURN_DELAY=3;
/* the centre rank is shared by the whole arena, boss
   included. It rises by one when the boss falls, and
   the rise lands on the returning wave: the boss and
   the fallen come back at the new rank (arenaFactor:
   2^rank x 1.20^rank, twenty percent compound per rank), and
   the survivors are re-spec'd at that same moment so
   the label never lies. Kill counts play no part, so
   the enemy-count setting cannot move the timing.
   Death drops one rank, down to zero. The arena
   always fields ARENA_GHOSTS ordinary ghosts plus
   the one boss, whatever the density setting says;
   the setting still governs the story areas. */
var ARENA_RANK_MAX=HuntRules.arenaMax,ARENA_GHOSTS=300;
var challenge={ghosts:[],score:0,bonusSec:0,safeTimer:8,safeLife:0,
  density:"normal",densityLabel:"普通",ghostTotal:18,scoreMul:1,
  life:100,lifeMax:100,invulnT:0,hitsTaken:0,deaths:0,
  revivesLeft:HERO_REVIVE_MAX,weaponTime:0,
  active:false,safeStepped:false,noiseEvents:0,gathered:0,
  detailPool:[],lodPool:[],renderT:0,near35:0,near60:0,near90:0,
  drops:[],dropsSpawned:0,dropsPicked:0,
  killClock:0,killStreak:0,lastKillClock:-99,kindKills:{},
  arenaRank:0,bossCycle:1,
  detailCount:0,lodCount:0,nearestD:0,
  wanderChoices:0,wanderTowardChoices:0};
/* the score is seconds, nothing else: survival time plus a kill
   bonus that grows by two seconds every kill (10, 12, 14, ...),
   the whole multiplied by the chosen density (0.8, 1 or 1.5).
   Killing never makes her faster; only time does (below). */

function challengeScoreNow(){return Math.floor(game.elapsed)}
function updateLifeUI(){
  var max=(typeof challenge!=="undefined"&&challenge.active)?
    Math.max(1,challenge.lifeMax||heroLifeMax()):heroLifeMax();
  var cur=(typeof challenge!=="undefined"&&challenge.active)?
    clamp(Math.round(challenge.life),0,max):max;
  var key=cur+"/"+max+"/"+((typeof challenge!=="undefined"&&
    challenge.revivesLeft!=null)?challenge.revivesLeft:HERO_REVIVE_MAX);
  if(updateLifeUI._key===key)return;
  updateLifeUI._key=key;
  var fill=$("hpFill"),num=$("hpNum");
  if(fill)fill.style.width=(cur/max*100).toFixed(1)+"%";
  if(num)num.textContent="体力 "+fmtNum(cur)+"/"+fmtNum(max);
  var rv=$("reviveNum");
  if(rv){
    var left=(typeof challenge!=="undefined"&&
      challenge.revivesLeft!=null)?
      clamp(challenge.revivesLeft,0,HERO_REVIVE_MAX):
      HERO_REVIVE_MAX;
    rv.textContent="復活 残り"+left+"回";
    rv.classList.toggle("none",left<=0);
  }
}
function showDeathBanner(main,sub){
  var el=$("deathBanner");if(!el)return;
  el.innerHTML="";
  el.appendChild(document.createTextNode(main));
  if(sub){
    var sm=document.createElement("small");
    sm.textContent=sub;el.appendChild(sm);}
  el.classList.remove("show");void el.offsetWidth;
  el.classList.add("show");
  var rv=$("reviveNum");
  if(rv){rv.classList.remove("changed");void rv.offsetWidth;
    rv.classList.add("changed");}
}
var weapon={kind:"katana",cd:0,swingT:0,recoil:0,switchT:0,level:1,
  kills:0,shots:0,hits:0,slashes:0,flashT:0,
  combo:0,comboT:0,comboMax:3,buffered:false,
  swingStage:0,swingDir:1};
/* the hero grows by killing: experience raises her level, and
   level raises life, attack and the weapon together.
   Movement speed never rises: being surrounded must stay
   frightening at Lv500 exactly as at Lv1.
   Stronger ghosts pay more; the area boss pays most. Enemy
   strength rises by area and with each return, so
   levelling never makes her untouchable. */
var hero={level:1,xp:0};
/* debug mode (settings toggle): life and attack become
   ~9.9999999999e30 so the tester cannot die and one hit
   ends anything. It never writes into saves: snapshots
   clamp life to the normal maximum, and turning it off
   restores the normal life pool at once. */
var DEBUG_STAT=9.9999999999e30;
var DEBUG_MODE=false;
try{DEBUG_MODE=localStorage.toukokuDebug==='on'}catch{}
function heroGrow(){
  return Math.max(0,(hero.level-1)/98);}
function xpNeed(lv){return HuntRules.levelCost(lv,1)}
/* big numbers for the HUD, in Japanese units, so a
   seven-figure life or a nine-figure need never
   pushes the level box across the screen:
   9999, 1.23万, 50万, 2.01億, 200億, 1兆.
   Truncated, never rounded up past the truth. */
function fmtNum(v){
  if(!Number.isFinite(v))return v===Infinity?'∞':'0';
  const sign=v<0?'-':'',a=Math.abs(v);
  if(a<10000)return sign+Math.floor(a);
  const [mantissa,raw]=a.toExponential().split('e');
  const exp=Number(raw),digits=mantissa.replace('.','');
  if(exp>60){
    const value=digits.slice(0,3).padEnd(3,'0');
    const fraction=value.slice(1).replace(/0+$/,'');
    const lead=value[0]+(fraction?'.'+fraction:'');
    return sign+(lead==='1'?'':lead+'×')+'10'+String(exp).replace(/\d/g,x=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[x]);
  }
  const units=['','万','億','兆','京','垓','秭','穣','溝','澗','正','載','極','恒河沙','阿僧祇','那由他'];
  const places=exp%4+1,whole=digits.slice(0,places).padEnd(places,'0');
  const fraction=digits.slice(places,3).replace(/0+$/,'');
  return sign+whole+(fraction?'.'+fraction:'')+units[Math.floor(exp/4)];
}
function heroAtkMul(){return 1;}
/* fixed at every level: walk 3.05m/s, dash 4.45m/s.
   A normal ghost chases at ~3.0-3.2m/s, about walking
   pace (the dash clearly escapes her), while the swift
   kind at ~4.4-4.6m/s still runs the dash down, so a
   crowd with a swift in it can always close the ring. */
function heroSpeedMul(){return 1.03**(hunt?.haste||0);}
/* growth is L x P for every hero (Lv10 = 10P):
   侍 life100 katana28 bow8 / レンジャー life90 gun8 /
   忍者 life70 shuriken9 kama22 /
   陰陽師 life60 ofuda6 shikigami20.
   Movement scales only with the speed blessing. */
var HERO_PARAMS={
  samurai:{life:100,katana:28,bow:8,walk:3.05,dash:4.44},
  gun:{life:90,gun:8,walk:2.9,dash:4.2},
  ninja:{life:70,shuriken:9,kama:22,walk:4.25,dash:6.25},
  onmyo:{life:60,ofuda:6,shikigami:20,walk:2.8,dash:4.0}};
function heroWalk(){
  return (HERO_PARAMS[selectedHero]||HERO_PARAMS.samurai).walk*heroSpeedMul();}
function heroDash(){
  return (HERO_PARAMS[selectedHero]||HERO_PARAMS.samurai).dash*heroSpeedMul();}
function heroParam(key){
  if(DEBUG_MODE&&key!=="life")return DEBUG_STAT;
  var hp=HERO_PARAMS[selectedHero]||HERO_PARAMS.samurai;
  return (hp[key]||0)*hero.level;}
function heroLifeMaxNormal(){
  var hp=HERO_PARAMS[selectedHero]||HERO_PARAMS.samurai;
  return hp.life*hero.level;}
function heroLifeMax(){
  return DEBUG_MODE?DEBUG_STAT:heroLifeMaxNormal();}
function katanaAtk(lv=hero.level){
  return DEBUG_MODE?DEBUG_STAT:HERO_PARAMS.samurai.katana*lv;}
/* counts grow on a straight line with level and are
   capped at 9999 for performance; damage numbers are
   coefficient x level with no ceiling. Talismans:
   1+floor((Lv-1)/2) a throw (Lv100=50, Lv1000=500),
   each 6xLv, at most 9999 dealt to one ghost
   (OFUDA_ASSIGN_CAP) and at most ofudaVolleyCap
   (594xLv, i.e. 99 talismans' worth of damage) taken
   by one enemy per throw.
   Past 600 in one throw they bundle into sheaves. */
function onmyoCount(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return Math.min(9999,1+Math.floor((lv-1)/2));}
/* shuriken 1+floor((Lv-1)/2), gun pellets
   1+floor((Lv-1)/10), grenades 1+floor((Lv-1)/20),
   all capped at 9999. Single-enemy volley caps are
   coefficient x level (see below); the crowd pays the
   full linear count, bundled into sheaves past a few
   dozen projectiles so the frame only pays for sheaves. */
function shurikenCount(lv){return onmyoCount(lv);}
/* the shikigami batch: 1+floor(Lv/100) bodies a
   summoning, +1 per 100 levels, capped at 999
   (Lv1=1, Lv100=2, Lv1000=11, Lv99800+=999).
   Each body is plain coefficient x level, like every
   other hero line: attack 20xLv, life 100xLv (times
   the form's hpMul), no second level factor. No
   lifespan: a body stays
   until it falls or a newer summoning pushes the army
   past 999 alive and the oldest return. */
function shikigamiCount(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return Math.min(HuntRules.ALLY_CAP,1+Math.floor(lv/100));}
/* every hero's single-body line is coefficient x level:
   counts grow on their own line (capped at 9999 for
   performance), damage numbers have no ceiling, and no
   second level factor is multiplied in. Enemy HP in
   rules.js is likewise coefficient x enemy level, so
   the damage/HP ratio holds at every level. */
function gunVolleyCap(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return DEBUG_MODE?DEBUG_STAT:15*lv;}
function grenadeVolleyCap(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return DEBUG_MODE?DEBUG_STAT:60*lv;}
function shurikenVolleyCap(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return DEBUG_MODE?DEBUG_STAT:18*lv;}
/* one sweep lands once on a body: 22xLv, every enemy
   in the sweep taking the same. Reach grows on its
   own line with a cap. */
function kamaAtk(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return DEBUG_MODE?DEBUG_STAT:HERO_PARAMS.ninja.kama*lv;}
function shikiAtk(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return DEBUG_MODE?DEBUG_STAT:20*lv;}
function shikiLife(lv,form){
  if(typeof lv==="string"){form=lv;lv=null;}
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  var hpMul=(typeof SHIKI_CFG!=="undefined"&&form&&
    SHIKI_CFG[form])?SHIKI_CFG[form].hpMul:1;
  return 100*lv*hpMul;}
function gunPelletCount(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return Math.min(9999,1+Math.floor((lv-1)/10));}
function grenadeCount(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return Math.min(9999,1+Math.floor((lv-1)/20));}
function kamaRadius(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return Math.min(48,9+0.12*(lv-1));}
function kamaAngleDeg(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return 240+120*Math.min(1,(lv-1)/149);}
/* the bow grows by count: Lv arrows a volley, capped
   at 9999, fanned across 90 degrees, each arrow a
   fixed 8 and repeated hits on one body decaying
   (1, 0.71, 0.58, ...). The volley cap on one enemy
   is 6.4xLv. Katana waves are 1+floor(Lv/100),
   capped at 9999; waves widen coverage, and one
   enemy takes at most katanaAtk (28xLv) a swing. */
function samuraiWaveCount(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return Math.min(9999,1+Math.floor(lv/100));}
function bowAtk(){return DEBUG_MODE?DEBUG_STAT:8;}
function bowVolleyCap(){
  return DEBUG_MODE?DEBUG_STAT:Math.max(8,Math.round(6.4*hero.level));}
function bowCd(){return .22}
var CAST_SPEED_MUL=0.12;
function bowHitMul(hitIndex){
  return 1/Math.sqrt(hitIndex+1);}
function arrowCount(){return Math.min(9999,hero.level);}
function arrowSpeed(){return 120;}
function arrowPierce(){return 1;}
function katanaRange(lv=hero.level){
  return HuntRules.technique("samurai",lv).reach;}
function challengeRawSeconds(){
  return Math.floor((challenge.elapsedBase||0)+game.elapsed)+
    (challenge.bonusSec||0);}
function weaponLevel(){return arrowCount();}
function updateHeroUI(pulse){
  var need=xpNeed(hero.exact?.level??hero.level);
  var key=hero.level+"/"+Math.round(hero.xp*100)+"/"+need;
  if(updateHeroUI._key!==key){
    updateHeroUI._key=key;
    var lvEl=$("weaponLv"),fill=$("xpFill");
    if(lvEl)lvEl.textContent="Lv "+fmtNum(hero.level);
    var xpEl=$("xpNum");
    if(xpEl)xpEl.textContent="経験値 "+
      (need<1000000?Number(hero.xp.toFixed(2)):fmtNum(hero.xp))+"/"+(need<1000000?Number(need.toFixed(2)):fmtNum(need));
    if(fill)fill.style.width=
      clamp(hero.xp/need*100,0,100).toFixed(1)+"%";
  }
  var bar=$("xpBar");
  if(pulse&&bar){
    bar.classList.add("pulse");
    setTimeout(function(){bar.classList.remove("pulse");},380);}
  updateLifeUI();
}
function resetHero(){
  hero.level=1;hero.xp=0;hero.exact=null;
  challenge.lifeMax=heroLifeMax();
  updateHeroUI();
}
var _levelSndAt=0;
function xpCostLevels(L,n){return HuntRules.levelCost(L,n)}
function gainXp(amount){
  if(!(amount>0)||!isFinite(amount))return;
  const before=BigInt(hero.exact?.level??hero.level);
  const total=BigInt(hero.exact?.xp??hero.xp)+BigInt(Math.floor(amount));
  const result=HuntRules.awardXp(before,total);
  const leveled=Number(result.level-before);
  hero.level=Number(result.level);hero.xp=Number(result.xp);
  hero.exact=Number.isSafeInteger(hero.level)&&Number.isSafeInteger(hero.xp)?null:
    {level:String(result.level),xp:String(result.xp)};
  if(leveled){
    // Level gains increase capacity only. Healing has its own events.
    challenge.lifeMax=heroLifeMax();
    weapon.level=weaponLevel();
    updateLifeUI();updateWeaponUI();
    var nowMs=(typeof performance!=="undefined"?
      performance.now():0);
    if(nowMs-_levelSndAt>350){
      _levelSndAt=nowMs;sndChime();sndBell();}
    game.fovPulse=Math.max(game.fovPulse||0,0.65);
    game.shock=Math.max(game.shock,0.3);
    ensureAimMarkers();
    shockMaxR=5.5+Math.min(6,leveled*1.5);shockT=0.5;shockWaves=1;
    shockMesh.position.set(player.x,
      groundHeightAt(player.x,player.z)+0.14,player.z);
    shockMesh.rotation.z=camYawNow()+Math.PI/2;
    shockMesh.visible=true;
    spawnHitBurst(player.x,
      groundHeightAt(player.x,player.z)+1.2,player.z,14);
  }
  updateHeroUI(true);
}
function meleeName(){
  return {bow:"弓",gun:"銃",ninja:"手裏剣",
    onmyo:"札"}[weapon.kind]||"刀";}
/* she gets a little faster with time alone, never with kills:
   +1% every minute survived, capped at +18%, so a long run
   tightens slowly and fighting back is never punished */
function challengeSpeedMul(seconds){
  /* story keeps its original level: time never speeds her up */
  if(challenge.areaMode)return 1;
  var t=seconds==null?
    ((typeof game!=="undefined"&&game.elapsed)||0):seconds;
  return 1+Math.min(0.18,Math.floor(Math.max(0,t)/60)*0.01);
}
function challengeBound(){
  if(W&&W.town)return 362;
  if(W?.mapRuntime)return W.mapRuntime.surface.half-4;
  return Math.max(30,((W&&W.worldR)||76)-5);
}
/* the world is 228m wide and 276m deep now: the six
   areas, then the arena below them (z 114..162) */
function mapHalf(){return W?.mapRuntime?.surface.half||WORLD_R;}
function outsideMap(x,z,pad=0){
  return W?.mapRuntime?!W.mapRuntime.surface.contains(x,z,pad):Math.hypot(x,z)>WORLD_R-pad;
}
function clampBoundX(v){return clamp(v,-mapHalf(),mapHalf());}
function clampBoundZ(v){return clamp(v,-mapHalf(),mapHalf());}
function terrainStep(x,z,nx,nz,r=0,layer){
  return !W?.mapRuntime||layerSurface(layer).canWalk(x,z,nx,nz,r);
}
function terrainWalkable(x,z,r=0,layer){
  const f=layerSurface(layer);
  if(!f)return true;
  if(!f.contains(x,z,r))return false;
  const d=Math.max(.35,r);
  return f.canWalk(x,z,x+d,z)&&f.canWalk(x,z,x-d,z)&&
    f.canWalk(x,z,x,z+d)&&f.canWalk(x,z,x,z-d);
}
function activeCollider(c,x,z,forGhost,layer){
  if(!W?.mapRuntime)return forGhost?c.ghostBlock:!c.low;
  if(c.occlude)return false;
  const floor=groundHeightAt(x,z,layer);
  if(c.bottomY>floor+1.9||c.topY<=floor+.4)return false;
  return forGhost?c.ghostBlock:!c.low;
}
function challengeDashSpeed(){
  /* the Lv1 dash: ghost speed is fixed by area and kind, so
     levelling is what eventually lets her outrun them */
  return CFG.walkSpeed*CFG.dashRatio*charOf().dash;
}
/* found, an ordinary ghost is slower than the dash and
   about as fast as a walk: running away works, walking
   away barely holds the gap, and the noise of the dash
   is its price. Only the swift kind (speed 1.45) and a
   lunging boss outrun the dash. */
function challengeChaseSpeed(gt){
  return CFG.walkSpeed*1.13*
    (0.94+Math.max(0,(gt?gt.chase:1)-0.9)*0.22);
}
/* ---- kinds: the same woman, wrong in different ways ----
   Challenge only; the named ghost of story/free keeps her one
   body and quality. A kind is read from the body and the walk,
   never from a label: size, posture, arm weight, cloth and hair
   tint kept muted, footstep pitch and weight, how hard she hits
   and how much she can take. Discovery is untouched for every
   kind: sight and sound only, exactly as before.
   normal: the baseline. swift: small, quick, fragile.
   still: tall, broken-necked, sees farther than any other
   kind; she stops dead only while held in the centre of
   your view, and comes on the moment you look away.
   screamer: her cry pulls the
   street toward her. brute: slow, huge, thick arms, a punch
   that takes three life and throws you. tough: ordinary pace
   or slower, but shot after shot barely makes her flinch. */
var CHALLENGE_KINDS={
  /* normal: the baseline woman. swift: small, thin, short
     hair, narrow hem, hunched forward, arms pumping fast,
     bouncing gait. still: tall and thin as a statue, very
     long hair and arms, head cocked hard, almost no sway
     or arm swing, gliding. screamer: big head, wild wide
     hair, arched back, arms thrown wide, mouth open.
     brute: huge and wide, hunched, enormous arms, wide
     hem, heavy side-to-side roll. tough: tall, upright,
     solid, steady, barely swaying. The kind is read from
     the silhouette and the walk at a glance; the rank
     colour (below) is layered over it. */
  /* silhouettes first: every kind is a different outline
     from across the street, not a thicker or thinner copy.
     normal upright long hair; swift a small child in a
     back-bridge spider crawl, head inverted, arms and bent
     legs planted; still tall and twisted, neck cocked hard,
     one arm dragging to the ground, hair over the face;
     screamer no arms at all, a huge screaming face with
     radial hair on a wriggling worm body; brute a wide
     giant, humped, thick arms dragging, head sunk low;
     tough a tall narrow pillar with wide armoured
     shoulders and short hair. */
  normal:{id:"normal",name:"白装束",mark:"●",hpMul:1,atkMul:1,xpBase:1,knock:1,speed:1,wanderSpeed:0.9,chaseSpeed:3.2,sight:18,
    scaleX:1,scaleY:1,arm:1,armLen:1,head:1,lean:0,neck:0.3,reach:0,
    hairLen:1.15,hairW:1,frontHair:1,hairClump:1.05,hem:1,swing:1,sway:1,bob:1,
    kit:{sash:1,wet:1},
    armSpread:0.22,mouth:1,mouthW:1,
    stagger:1,catchR:1.35,stepPitch:1,stepVol:1,stepRate:1,
    dress:[1.55,1.55,1.55],hair:[0.32,0.32,0.38],skin:[1.12,1.12,1.12],
    accent:0xf6f8fa,dressVal:1.18,rim:0x9fc8ee},
  /* swift reworked as a thin human in a back-bridge:
     same overall size, speed and stats, but a narrow
     dress, thin over-long arms and a face that never
     stops tracking the player (see the pose code) */
  swift:{id:"swift",name:"焚児",mark:"▲",hpMul:0.5,atkMul:0.7,xpBase:0.8,knock:0.8,speed:1.5,wanderSpeed:1.35,chaseSpeed:4.8,sight:22,
    scaleX:0.82,scaleY:0.57,arm:0.42,armLen:1.78,head:0.92,lean:1.16,
    neck:0.15,neckDrop:-0.2,headPitch:1.42,reach:0.25,shoulderW:0.78,
    dressW:0.58,
    armBase:-0.72,armChase:-0.92,
    hairLen:0.32,hairW:0.8,frontHair:0.28,hairClump:0.3,hem:0.56,
    swing:1.2,sway:1.0,bob:1.4,kit:{cap:1,arch:1,bridge:1},
    armSpread:0.62,mouth:1.05,mouthW:1.2,
    stagger:1.25,catchR:1.2,stepPitch:1.38,stepVol:0.72,stepRate:0.68,
    dress:[0.3,0.28,0.32],hair:[1.25,0.55,0.18],skin:[0.92,0.8,0.72],
    accent:0xff8a2a,dressVal:0.4,rim:0xbdd8f2},
  /* still reworked taller and more broken: height up
     from 1.56 to 1.95 so she reads at a glance, body
     narrower, shoulders dropped unevenly, neck set
     low and off to one side with the head hanging.
     Width is unchanged, so the horizontal hit radius
     (1.05, as every ordinary kind) still matches the
     body; the hit height follows scaleY automatically
     (3.1*scaleY in the projectile tests). Speed, stats
     and skills are untouched. Melted skin hangs from
     her neck, arms and hands (kitMelt below), and the
     pose code locks every joint at a wrong angle. */
  still:{id:"still",name:"嫻死",mark:"◆",hpMul:3,atkMul:6,xpBase:6,knock:1,speed:1.1875,wanderSpeed:1.05,chaseSpeed:3.8,sight:38,
    scaleX:0.6,scaleY:1.95,arm:0.58,armLen:1.8,armLenR:0.42,armR:0.72,
    head:0.95,lean:-0.08,neck:1.45,neckDrop:-0.24,neckSide:-0.3,
    headPitch:0.58,reach:0.45,
    shoulderW:0.9,shoulderDropL:-0.52,shoulderDropR:0.3,dressW:0.74,
    hairLen:1.65,hairW:1.05,frontHair:1.45,hairClump:1.3,hem:0.8,
    swing:0.18,sway:0.12,bob:0.15,kit:{curtain:1,twist:1,eyes:1,melt:1},
    armSpread:0.1,spreadR:1.08,mouth:0.7,mouthW:0.8,
    stagger:0.9,catchR:1.35,stepPitch:0.85,stepVol:0.45,stepRate:1.15,
    dress:[1.18,1.2,1.34],hair:[0.14,0.16,0.28],skin:[1.18,1.18,1.24],
    accent:0x10131f,dressVal:0.98,rim:0xaec6e2},
  screamer:{id:"screamer",name:"忌蟲",mark:"◎",hpMul:0.8,atkMul:0.7,xpBase:1.2,knock:1,speed:0.8125,wanderSpeed:0.75,chaseSpeed:2.6,sight:35,
    scaleX:1.12,scaleY:1.0,arm:0.9,armLen:1.08,noArms:true,
    head:2.3,headX:2.25,headY:2.35,lean:0.98,neck:-0.08,headPitch:-0.9,
    reach:0.1,kit:{spikes:1,worm:1,cluster:1},wriggle:1,
    hairLen:0.75,hairW:1.5,frontHair:0.5,hairClump:0.42,hairClumpW:1.5,
    hem:1.25,swing:0,sway:2.0,bob:1.7,
    armSpread:0.58,mouth:1.55,mouthW:5.5,
    stagger:0.95,catchR:1.35,stepPitch:1.12,stepVol:0.95,stepRate:0.95,
    dress:[0.52,0.38,0.36],hair:[0.38,0.16,0.13],skin:[1.4,1.24,1.14],
    accent:0x57130d,dressVal:0.58,rim:0xd8b8ae},
  /* brute reworked: the two men still embrace, but the
     pair is slim now -- narrow width, long arms, a head
     too small for the body -- and it comes at you with a
     titan's slow, heavy, wrong-proportioned gait.
     Stats, speed, skill, height and hit radius unchanged. */
  brute:{id:"brute",name:"混漢",mark:"■",hpMul:1.5,atkMul:4,xpBase:2.5,knock:2.25,speed:0.6875,wanderSpeed:0.62,chaseSpeed:2.2,sight:14,
    scaleX:1.32,scaleY:1.18,arm:1.55,armLen:1.95,head:0.72,lean:0.3,
    neck:0.12,neckDrop:-0.38,neckSide:-0.14,headPitch:0.22,
    reach:0,shoulderW:0.95,
    shoulderDropL:-0.25,shoulderDropR:-0.25,dressW:0.8,
    kit:{hump:1,cap:1,duo:1,duoExtra:1},armBase:-0.38,armChase:-0.62,
    spreadR:0.85,
    hairLen:0.45,hairW:1.1,frontHair:0.45,hairClump:0.42,hem:1.25,
    swing:1.5,sway:1.6,bob:0.9,
    armSpread:0.55,mouth:1.3,mouthW:2.2,
    stagger:0.45,catchR:1.85,stepPitch:0.52,stepVol:1.75,stepRate:1.55,
    dress:[0.32,0.28,0.24],hair:[0.18,0.16,0.14],skin:[0.98,0.86,0.72],
    accent:0xc9a877,dressVal:0.44,rim:0xc4a49a,strong:true},
  /* tough reworked as a nurikabe: not a woman in armour
     but a plastered wall that comes at you -- tall, wide
     and thin, a tiled cap, cracks, and some ten people
     packed inside it, heads and arms pushing out of
     holes in the plaster, each wriggling on its own
     cycle like maggots, only human. Stats, speed and
     skill are exactly as before; the hit radius now
     matches the wide slab (see applyKindToGhost). */
  tough:{id:"tough",name:"肉壁",mark:"⬟",hpMul:5,atkMul:0.7,xpBase:3,knock:1.45,speed:0.5625,wanderSpeed:0.5,chaseSpeed:1.8,sight:12,
    scaleX:1.15,scaleY:1.35,arm:1.5,armLen:0.85,
    head:0.62,headX:0.55,headY:0.72,lean:0.02,neck:0.02,
    neckDrop:-0.42,reach:0.05,
    shoulderW:2.2,dressW:1.5,kit:{wall:1,wallFace:1,wallCrowd:1},
    hairLen:0.22,hairW:0.7,frontHair:0.15,hairClump:0.2,hem:1.3,
    swing:0.3,sway:0.15,bob:0.15,
    armSpread:0.5,mouth:0.8,mouthW:0.9,
    stagger:0.22,catchR:1.65,stepPitch:0.68,stepVol:1.35,stepRate:1.3,
    dress:[0.28,0.34,0.3],hair:[0.22,0.28,0.24],skin:[0.96,1.0,0.96],
    accent:0xaeb8bf,dressVal:0.42,rim:0xaec8b4,strong:true},
  /* god: arena only. Boss-sized (per-rank height set in
     applyKindToGhost), upright and still, white-gold
     dress, a halo ring over the head and two slab wings
     behind the shoulders; read at a glance as not-a-ghost.
     Base stats come from the profile rows. */
  god:{id:"god",name:"名もなき神",mark:"✦",hpMul:7.5,atkMul:15,xpBase:20,knock:2,
    speed:1.22,wanderSpeed:1.0,chaseSpeed:3.9,sight:30,
    scaleX:0.85,scaleY:1.9,arm:0.8,armLen:1.35,head:0.9,lean:-0.04,
    neck:0.5,reach:0.3,shoulderW:1.15,dressW:0.9,
    hairLen:1.4,hairW:1.1,frontHair:0.6,hairClump:0.8,hem:1.1,
    swing:0.25,sway:0.15,bob:0.2,kit:{halo:1,wings:1},
    armSpread:0.35,mouth:0.6,mouthW:0.7,
    stagger:0.3,catchR:1.6,stepPitch:0.7,stepVol:1.3,stepRate:1.1,
    dress:[2.2,2.0,1.55],hair:[1.5,1.25,0.55],skin:[1.45,1.38,1.2],
    accent:0xffd76a,dressVal:1.6,rim:0xffe9a8,strong:true},
  /* the red boss: over three times an ordinary ghost in
     every dimension (inside the asked 2-4x), so she fills
     the frame and towers over the street; a smaller head
     against that body, long thick arms and a deep voice
     keep her from reading as a scaled doll */
  areaBoss:{id:"areaBoss",name:"世の理の外れしモノ",mark:"◉",hpMul:50,atkMul:3,xpBase:50,knock:2.6,
    speed:1.0625,wanderSpeed:0.95,chaseSpeed:3.4,sight:28,
    scaleX:3.2,scaleY:3.2,arm:2.2,armLen:1.25,head:0.95,lean:0.16,
    neck:0.5,reach:0.6,
    hairLen:1.3,hairW:1.4,hem:1.3,swing:0.8,sway:1.2,bob:0.7,
    armSpread:0.45,mouth:1.4,
    stagger:0.18,catchR:3.6,
    stepPitch:0.34,stepVol:2.4,stepRate:1.7,
    /* truly red, not tinted: dress, hair and skin are
       all pushed to saturated red so she reads as the
       boss at any distance, before the flame mantle */
    dress:[3.6,0.09,0.07],hair:[0.85,0.05,0.04],
    skin:[1.7,0.4,0.36],accent:0xff1a08,rim:0xff1a08,strong:true,bossKind:true}
};
function kindOf(g){return (g&&g.kindDef)||CHALLENGE_KINDS.normal;}
/* the seven names, in the order they are tallied under
   the map: 白装束 焚児 混漢 肉壁 忌蟲 嫻死, and the boss */
var KIND_ORDER=["normal","swift","brute","tough",
  "screamer","still","god","areaBoss"];
/* one colour per area, fixed: the ghosts themselves wear
   it from the first frame, and the map frame, boundary
   posts, entry gate and ground strip wear the same, so
   the area is read by colour the moment you arrive.
     1 犬鳴トンネル 白青   2 犬鳴村 緑   3 軍艦島 黄
     4 恐山 橙   5 青木ヶ原樹海 青緑   6 チェルノブイリ 紫
   The boss alone stays pure red with flame in every area. */
var AREA_COLORS=[0x2f7fff,0x22e05a,0xffd21f,0xff7d1f,
  0x00d8c0,0xa64dff,0xe8e8e8];
var AREA_CSS=["#2f7fff","#22e05a","#ffd21f","#ff7d1f",
  "#00d8c0","#a64dff","#e8e8e8"];
/* one kind per area, and the arena below them all mixed:
     1 犬鳴トンネル 白装束   2 犬鳴村 焚児
     3 軍艦島 忌蟲           4 恐山 混漢
     5 青木ヶ原樹海 嫻死     6 チェルノブイリ 肉壁
     7 乱戦場 全種類 */
/* god is appended last for the arena minion pool only:
   story areas index 0-5, and the arena boss rotation
   below also stops at the six ghost families, so a god
   is never the boss (minion gods still appear). */
var AREA_KIND=["normal","swift","screamer","brute",
  "still","tough","god"];
var ARENA_INDEX=6;
function areaColorHex(idx){
  return (idx!=null&&idx>=0&&idx<AREA_COLORS.length)?
    AREA_COLORS[idx]:0x2f7fff;}
function showAreaBanner(index){
  var el=$("areaBanner");if(!el)return;
  if(index===ARENA_INDEX){
    el.textContent=W?.mapRuntime?.definition.name||"乱戦場";
  }else{
    var key=STAGE_ORDER[clamp(index,0,STAGE_ORDER.length-1)];
    el.textContent="第"+(hunt.chapter+1)+"面　"+
      routeName();
  }
  el.style.color=AREA_CSS[index]||"#f2f5f8";
  el.classList.remove("show");void el.offsetWidth;
  el.classList.add("show");
}
/* boundary you can see: coloured posts around the whole
   square, a ground strip on the line, and a gate with a
   name sign at the entry. No colliders: it marks the
   edge, it does not change where anyone can walk */
function buildAreaBoundaryMarkers(){
  if(!challenge.areaMode||!W||!W.group)return;
  var idx=clamp(challenge.areaIndex||0,0,5);
  var col=AREA_COLORS[idx];
  var B=challengeBound()+3;
  var grp=new THREE.Group();grp.name="areaBoundary";
  var postMat=new THREE.MeshBasicMaterial({color:col,
    transparent:true,opacity:0.85});
  var postGeo=new THREE.BoxGeometry(0.32,3.4,0.32);
  var positions=[];
  for(var t=-B;t<=B;t+=B/4){
    positions.push([t,-B],[t,B],[-B,t],[B,t]);}
  var posts=new THREE.InstancedMesh(postGeo,postMat,
    positions.length);
  var m4=new THREE.Matrix4();
  positions.forEach(function(pt,i){
    m4.makeTranslation(pt[0],
      groundHeightAt(pt[0],pt[1])+1.7,pt[1]);
    posts.setMatrixAt(i,m4);});
  posts.instanceMatrix.needsUpdate=true;
  grp.add(posts);
  var stripMat=new THREE.MeshBasicMaterial({color:col,
    transparent:true,opacity:0.34,depthWrite:false});
  [[0,-B,2*B,0.7],[0,B,2*B,0.7],
   [-B,0,0.7,2*B],[B,0,0.7,2*B]].forEach(function(st){
    var strip=new THREE.Mesh(
      new THREE.PlaneGeometry(st[2],st[3]),stripMat);
    strip.rotation.x=-Math.PI/2;
    strip.position.set(st[0],
      groundHeightAt(st[0],st[1])+0.09,st[1]);
    strip.renderOrder=2;grp.add(strip);});
  /* entry gate with the area name, a few steps ahead of
     where the player stands, facing her */
  var fx=-Math.sin(player.yaw),fz=-Math.cos(player.yaw);
  var rx=-fz,rz=fx;
  var gx=player.x+fx*11,gz=player.z+fz*11;
  var gy=groundHeightAt(gx,gz);
  var gateMat=new THREE.MeshLambertMaterial({color:0x23272c,
    emissive:col,emissiveIntensity:0.1});
  [-3.4,3.4].forEach(function(off){
    var pillar=new THREE.Mesh(
      new THREE.BoxGeometry(0.45,4.4,0.45),gateMat);
    pillar.position.set(gx+rx*off,gy+2.2,gz+rz*off);
    grp.add(pillar);});
  var lintel=new THREE.Mesh(
    new THREE.BoxGeometry(7.6,0.45,0.5),gateMat);
  lintel.position.set(gx,gy+4.35,gz);
  lintel.rotation.y=Math.atan2(rx,rz)+Math.PI/2;
  grp.add(lintel);
  var signCv=document.createElement("canvas");
  signCv.width=512;signCv.height=128;
  var sc=signCv.getContext("2d");
  sc.fillStyle="rgba(6,9,14,0.92)";sc.fillRect(0,0,512,128);
  sc.strokeStyle=AREA_CSS[idx];sc.lineWidth=6;
  sc.strokeRect(4,4,504,120);
  sc.fillStyle="#f2f5f8";sc.textAlign="center";
  sc.textBaseline="middle";
  sc.font="52px 'Hiragino Mincho ProN','Yu Mincho',serif";
  sc.fillText("エリア"+(idx+1)+" "+
    ((MAPS[STAGE_ORDER[idx]]||{}).name||""),256,66);
  var signTex=new THREE.CanvasTexture(signCv);
  var sign=new THREE.Mesh(new THREE.PlaneGeometry(4.4,1.1),
    new THREE.MeshBasicMaterial({map:signTex,
      side:THREE.DoubleSide}));
  sign.position.set(gx,gy+3.55,gz);
  sign.rotation.y=Math.atan2(-fx,-fz);
  grp.add(sign);
  W.group.add(grp);
}
var _killBannerPending=null,_killBannerAt=0;
function drawEnemyHealth(c,w,h){
  const v=new THREE.Vector3(),now=game.elapsed;
  c.save();c.globalCompositeOperation='source-over';
  c.textAlign='center';c.textBaseline='bottom';c.lineJoin='round';c.lineWidth=3;c.strokeStyle='#07070bef';
  for(const g of challenge.ghosts){
    if(g.dead||!g.obj?.visible||!(g.maxHp>0)||(softwareGL&&g.distNow>=41))continue;
    const face=apparitions.focus.get(g)||g.obj.faceRig?.face;
    if(face){
      v.setFromMatrixPosition(face.matrixWorld);
      v.y+=.14+.47*(g.scaleY||1)*Math.max(1,face.scale.y);
    }else v.set(g.x,groundHeightAt(g.x,g.z)+2.7*(g.scaleY||1),g.z);
    v.project(camera);
    if(v.z<0||v.z>1||Math.abs(v.x)>1||v.y< -1||v.y>1)continue;
    if(!(g.barUntil>now)||g.barAt>now){
      g.barVisible=hasLOS(player.x,player.z,g.x,g.z);g.barAt=now;g.barUntil=now+.1;
    }
    if(!g.barVisible)continue;
    const width=g.isBoss?66:Math.round(clamp(470/Math.max(1,g.distNow),20,44)),height=g.isBoss?5:3;
    const x=Math.round((1+v.x)*w/2-width/2),y=Math.round((1-v.y)*h/2)-height;
    const label='Lv '+fmtNum(g.monsterLevel||1),cx=x+width/2;
    c.font=g.isBoss?'bold 13px sans-serif':'bold 11px sans-serif';
    c.strokeText(label,cx,y-3);
    c.fillStyle=g.isBoss?'#ffbaa0':'#fff5e0';c.fillText(label,cx,y-3);
    c.fillStyle='#080608de';c.fillRect(x-1,y-1,width+2,height+2);
    c.fillStyle=g.isBoss?'#ff4134':'#ff8870';
    c.fillRect(x,y,Math.max(1,Math.round(width*clamp(g.hp/g.maxHp,0,1))),height);
  }
  c.restore()
}
function recordKill(g){
 const key=g.isBoss?'boss':g.profile.name;
 const counts=challenge.kindKills;
 return counts[key]=(counts[key]||0)+1;
}
function updateKillTally(){
 if(!game||game.mode!=='paused')return;
 const counts=challenge.kindKills||{},boss=counts.boss||0;
 let total=boss;
 $('killTally').innerHTML=HuntRules.enemies.map(e=>{
   const n=counts[e.name]||0;total+=n;
   return '<div class="'+(n?'scored':'empty')+'"><span>'+e.name+'</span><b>'+n+'</b></div>'
 }).join('');
 $('killTotal').textContent='合計 '+total+' 体';$('bossCount').textContent=boss;
}
/* a kill is named, large and brief, with that kind's
   running count; rapid kills just replace the name, so
   a bow fan never queues a backlog of banners */
var bossBannerUntil=0;
function showKillBanner(kd,count){
  var el=$("killBanner");if(!el)return;
  /* a fan killing fifty at once used to rebuild this
     banner (and force a reflow) fifty times in a frame */
  var nowMs=(typeof performance!=="undefined"?
    performance.now():0);
  if(!kd.bossKind&&nowMs-_killBannerAt<140){
    _killBannerPending={kd:kd,count:count};return;}
  _killBannerAt=nowMs;_killBannerPending=null;
  /* the boss's name is never buried under a fan of
     ordinary kills landing in the same second */
  if(!kd.bossKind&&Date.now()<bossBannerUntil)return;
  if(kd.bossKind)bossBannerUntil=Date.now()+2300;
  $("killBannerName").textContent=kd.name;
  $("killBannerCount").textContent="+"+fmtNum(kd.bossKind?challenge.lastBossXp:challenge.lastTargetXp)+" EXP";
  el.classList.toggle("boss",!!kd.bossKind);
  el.classList.toggle("reward",!!kd.bossKind);
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
}
/* the boss is announced, not discovered by accident:
   her name in red on entering the area (with where to
   look), and again the first time she is actually seen */
function showBossBanner(sub){
  var el=$("killBanner");if(!el)return;
  bossBannerUntil=Date.now()+2300;
  $("killBannerName").textContent=
    CHALLENGE_KINDS.areaBoss.name;
  $("killBannerCount").textContent=sub||"";
  el.classList.remove("reward");el.classList.add("boss");
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
}
updateKillTally();
/* the six areas in one fixed layout — 1 2 3 / 4 5 6, the
   tunnel top-left — on the HUD and on the select screen:
   number, name and area-colour frame in every cell, the
   current area lit with your position as a dot */
function updateAreaOverview(){}
var bossesDown={};
function allBossesDown(){
  for(var i=0;i<10;i++)
    if(!bossesDown[i])return false;
  return true;
}
/* the strong ones stay rare; as the run lengthens their share
   of the returning dead grows a little (time only, like speed) */
function strongShare(){
  var t=(typeof game!=="undefined"?game.elapsed:0)||0;
  return Math.min(0.1,0.025+t/9000);
}
function rollChallengeKind(){
  var strong=strongShare(),r=Math.random();
  if(r<strong*0.42)return "brute";
  if(r<strong)return "tough";
  /* each place breeds its own kind of her */
  var weights=(MAPS[game.mapKey]||{}).kinds||{};
  var table=[["normal",5],["swift",0.7],["still",0.45],
    ["screamer",0.4]];
  var total=0;
  table.forEach(function(e){
    e[1]*=(weights[e[0]]||1);total+=e[1];});
  r=Math.random()*total;
  for(var i=0;i<table.length;i++){
    r-=table[i][1];
    if(r<=0)return table[i][0];
  }
  return "normal";
}
/* initial placement follows the same mix as respawn
   (RESPAWN_MIX below): the area's kind heaviest, the
   strong kinds rare, exact shares per hundred */
/* the mix, initial placement and respawn alike: per
   100, normal 44 / swift 20 / brute 15 / tough 6 /
   screamer 10 / still 5, with the area's own kind
   +10 points and each other kind -2 (so tough is
   16 in her own district, 4 everywhere else). The
   arena has no main kind and rolls the plain base
   mix. Initial placement quotas and respawn rolls
   read this one table, so the shares cannot drift
   apart between the opening and the returns. */
var RESPAWN_MIX=[
  {normal:54,swift:18,brute:13,tough:4,screamer:8,still:3},
  {normal:42,swift:30,brute:13,tough:4,screamer:8,still:3},
  {normal:42,swift:18,brute:13,tough:4,screamer:20,still:3},
  {normal:42,swift:18,brute:25,tough:4,screamer:8,still:3},
  {normal:42,swift:18,brute:13,tough:4,screamer:8,still:15},
  {normal:42,swift:18,brute:13,tough:16,screamer:8,still:3},
  {normal:44,swift:20,brute:15,tough:6,screamer:10,still:5}];
function rollRespawnKind(areaIdx){
  var mix=RESPAWN_MIX[clamp(areaIdx==null?6:areaIdx,0,6)];
  var r=Math.random()*100;
  for(var id in mix){r-=mix[id];if(r<=0)return id;}
  return "normal";
}
function mixQuota(total,areaIdx){
  var mix=RESPAWN_MIX[clamp(areaIdx,0,6)];
  var counts={},assigned=0;
  for(var id in mix){
    counts[id]=Math.round(total*mix[id]/100);
    assigned+=counts[id];}
  counts.normal+=(total-assigned);
  var list=[];
  for(var id2 in counts)
    for(var i=0;i<counts[id2];i++)list.push(id2);
  for(var j=list.length-1;j>0;j--){
    var t=(Math.random()*(j+1))|0,tmp=list[j];
    list[j]=list[t];list[t]=tmp;}
  return list;
}
function challengeKindQuota(total,mapKey){
  var areaIdx=STAGE_ORDER.indexOf(mapKey||game.mapKey);
  if(areaIdx<0)areaIdx=clamp(challenge.areaIndex||0,0,5);
  return mixQuota(total,areaIdx);
}
function arenaKindQuota(total){
  return mixQuota(total,ARENA_INDEX);
}
/* does this ghost come back on her own? Only the
   centre arena's do (and a ghost with no district,
   in the legacy modes). Outer-area ghosts stay down
   until the next cycle. */
function ghostRespawns(g){
  return !g.isBoss&&(g.areaIdx===ARENA_INDEX||
    g.areaIdx==null||g.areaIdx<0);}
var RESPAWN_RANK_MAX=24;
function ghostLevel(g){
  if(g&&g.areaIdx===ARENA_INDEX)
    return HuntRules.arenaLevel(stageNo()-1,challenge.arenaRank||0);
  return g.monsterLevel||1;}
function powerRank(g){
  if(!g)return 0;
  if(g.areaIdx===ARENA_INDEX)
    return Math.max(0,challenge.arenaRank||0);
  return g.isBoss?0:Math.max(0,g.respawnCount||0);}
/* colour says two things at once: the hue is the area
   (AREA_COLORS, worn from the first frame), and the
   respawn rank is read in depth, glow and size within
   that hue — each return deeper, brighter and larger.
   Outside the areas the base hue is pale white-blue.
   The boss alone is pure red. */
function bossEnraged(g){
  return !!(g&&g.isBoss&&g.maxHp>0&&g.hp<=g.maxHp*0.5);}
/* healing comes from the hard fights: an ordinary ghost
   rarely leaves any, a tough or brute often does, and every
   respawn rank adds to the chance. Low life adds a little
   pity. Roll the item type separately after a successful drop. */
function enemyDropChance(g){
  var kd=kindOf(g);
  if(kd.bossKind||kd.id==="god")return 1;
  var base=kd.id==="tough"?0.45:kd.id==="brute"?0.38:
    (kd.id==="screamer"||kd.id==="still")?0.16:
    kd.id==="swift"?0.10:CHALLENGE_DROP_CHANCE;
  var c=base+Math.min(0.36,powerRank(g)*0.09);
  if(challenge.lifeMax>0&&
     challenge.life/challenge.lifeMax<0.35)c+=0.10;
  return Math.min(0.85,c);
}

/* ---- species visuals: all 35 species, one row each ----
   accent colour, ornament pieces (shared kit), and small
   hair/dress tint multipliers over the family base. Size,
   hitbox, stats and skills are untouched: this is purely
   how each species reads at a glance. */
/* species rank colours: rank 1-5, the same five muted
   colours for every family -- pale blue, green, yellow,
   orange, red, warming as rank climbs. Saturation kept
   low so nothing is garish or tires the eye; the family
   reads in silhouette and motion, the rank reads in
   this colour alone. Gods are exempt (gold). */
var RANK_COLORS=[0x9fb4c4,0x93a88f,0xc2b280,0xc08a5e,0xa85a52];
var SPECIES_VIS={
  /* normal: white mourning line, deepening to the torii */
  "白装束":{orn:[]},
  "縫い女":{orn:["kitBeads","kitVeil"]},
  "釘打ち":{orn:["kitBackSpikes"]},
  "喪主":{orn:["kitVeil","kitBeads"]},
  "鳥居守":{orn:["kitBanner","kitBeads"]},
  /* swift: ember child to the burning wheel */
  "焚児":{orn:[]},
  "這い影":{orn:["kitTail"]},
  "針鼠":{orn:["kitBackSpikes"]},
  "糸引き":{orn:["kitBeads","kitOrb"]},
  "火車":{orn:["kitHorns","kitTail"]},
  /* brute: merged uncles to the head-hunter */
  "混漢":{orn:[]},
  "骨砕き":{orn:["kitHorns"]},
  "墓掘り":{orn:["kitBanner"]},
  "背負い鬼":{orn:["kitExtraArms"]},
  "首狩り":{orn:["kitChains","kitBeads"]},
  /* tough: flesh wall to the furnace heart */
  "肉壁":{orn:[]},
  "錆鎧":{orn:["kitChains"]},
  "骨塔":{orn:["kitCrown","kitBackSpikes"]},
  "石棺":{orn:["kitVeil"]},
  "炉心":{orn:["kitOrb","kitChains"]},
  /* screamer: insect to the hanging flower */
  "忌蟲":{orn:[]},
  "呼子":{orn:["kitWreath"]},
  "産声":{orn:["kitVeil"]},
  "空洞":{orn:["kitOrb"]},
  "絞首花":{orn:["kitWreath","kitTail"]},
  /* still: statue bride line to the eclipse */
  "嫻死":{orn:[]},
  "逆さ姫":{orn:["kitCrown"]},
  "花嫁":{orn:["kitVeil","kitWreath"]},
  "星喰い":{orn:["kitOrb","kitBeads"]},
  "日蝕":{orn:["kitCrown","kitOrb"]},
  /* god: rank grade (halo/wings/dress) plus one emblem */
  "名もなき神":{orn:[]},
  "ティタン":{orn:[]},
  "オリンポスの神々":{orn:[]},
  "創造神":{orn:[]},
  "始源神":{orn:[]}
};
function applyKindToGhost(g,kindId,keepTier){
  var k=CHALLENGE_KINDS[kindId]||CHALLENGE_KINDS.normal;
  if(!k.bossKind){
    const profile=g.profile?.family===kindId&&g.profile.rank===HuntRules.cycleRank(challenge.bossCycle)?g.profile:HuntRules.profileForFamily(kindId,challenge.bossCycle);
    g.profile=profile;
    const form=HuntRules.enemies.filter(e=>e.family===kindId).indexOf(profile);
    const extras=[{}, {sash:true}, {armor:true}, {pauldron:true}, {hump:true,sash:true}][form];
    const vis=SPECIES_VIS[profile.name]||{};
    k={...k,name:profile.name,hpMul:profile.hp/40,atkMul:profile.atk/12,
      chaseSpeed:profile.speed,xpBase:profile.xp,form,kit:{...k.kit,...extras},
      /* upper species differ by colour alone: same size,
         same head, same texture as rank 1 of the family */
      headX:(k.headX||k.head),headY:(k.headY||k.head),
      scaleX:k.scaleX,scaleY:k.scaleY,
      ornaments:vis.orn||[]};
    if(kindId!=="god"){
      k.rankColor=RANK_COLORS[form]||RANK_COLORS[0];
      k.accent=k.rankColor;k.rim=k.rankColor;
    }
    /* god bodies are all one size, boss-sized: height 3.3x
       an ordinary ghost, width in proportion, whatever the
       rank -- a body that big must also be hit like one
       (g.hitR below). Rank reads in the visual grade only:
       dress and accent climb from dull grey-gold to white-
       gold, the halo and wings grow in applyKindShape.
       Overridden per ghost here, not in the kind row, so a
       god boss keeps its old giant-derived size. Stats,
       range and speed are untouched. */
    if(kindId==="god"){
      k.scaleY=3.3;k.scaleX=3.3*0.45;k.godForm=form;
      k.dress=[[1.1,1.05,0.9],[1.5,1.35,0.95],[1.9,1.7,1.2],
        [2.3,2.05,1.5],[2.8,2.5,1.9]][form];
      k.accent=[0x9a8a5a,0xc9a44a,0xffd76a,0xffe9a8,
        0xfff6d8][form];
      k.rim=k.accent;
      k.dressVal=[0.9,1.1,1.35,1.6,1.9][form];
      /* faceless golden humanoid: the plainest silhouette
         (like 白装束) rendered in glowing gold, no face,
         no hair colour of its own */
      k.skin=[2.4,2.0,1.2];k.hair=[2.2,1.85,1.0];
      k.ornaments=[];
    }
  }
  g.kind=k.id;g.kindDef=k;
  g.isBoss=!!k.bossKind;
  if(g.isBoss){
    /* the boss is her area's main kind, giant and red:
       犬鳴トンネル a huge 白装束, チェルノブイリ a huge
       肉壁. Shape, kit and attack pattern follow the
       main kind; stats, sight, speed and the red stay
       the boss's. The arena boss rotates kinds by rank. */
    var ai2=(g.areaIdx==null||g.areaIdx<0)?
      (challenge.areaIndex||0):g.areaIdx;
    g.bossKindId=ai2===ARENA_INDEX?
      AREA_KIND[(challenge.arenaRank||0)%6]:
      (extraRoad()?.kind||AREA_KIND[clamp(ai2,0,5)]);
    var main=CHALLENGE_KINDS[g.bossKindId];
    var merged={};
    for(var mk in k)merged[mk]=k[mk];
    ["kit","arm","armLen","armLenR","armR","head","headX",
     "headY","lean","neck","neckDrop","neckSide","headPitch",
     "hairLen","hairW","frontHair","hairClump","hem","swing",
     "sway","bob","noArms","wriggle","armSpread","spreadR",
     "mouth","mouthW","armBase","armChase","shoulderW",
     "shoulderDropL","shoulderDropR","dressW"].forEach(
      function(f){if(main[f]!=null)merged[f]=main[f];});
    g.kindDef=merged;
  }
  if(g.areaIdx==null||g.areaIdx<0)
    g.areaIdx=challenge.areaMode?(challenge.areaIndex||0):-1;
  if(g.areaIdx===ARENA_INDEX)
    g.respawnCount=Math.max(0,challenge.arenaRank||0);
  /* one rule for every enemy: strength is the displayed
     enemy level times the species base values, the boss
     ten times its species. No hidden internal level. */
  const zone=hunt.chapter;
  const n=((challenge.bossCycle||1)-1)*10+zone;
  g.monsterLevel=HuntRules.enemyLevel(n,challenge.arenaRank,g.areaIdx===6);
  g.powerMul=g.monsterLevel;
  if(k.bossKind)
    g.profile=HuntRules.profileForFamily(g.bossKindId||"normal",challenge.bossCycle);
  const spec=HuntRules.stats(g.profile,g.monsterLevel,k.bossKind);
  g.maxHp=spec.hp;g.atkValue=spec.atk;
  g.variant=(!g.isBoss&&g.areaIdx!==6&&n>=1&&g.index%(n>=5?4:7)===2)?(n>=2&&Math.floor(g.index/4)%2?'echo':'hunter'):'';
  g.exposed=0;
  if(g.variant)g.maxHp=Math.round(g.maxHp*1.22);
  g.xpValue=HuntRules.yieldXp(n,challenge.arenaRank,g.areaIdx===6,g.isBoss,g.isBoss?50:HuntRules.xpWeight(g.profile,n+1,g.areaIdx===6,g.reinforcement));
  g.hp=g.maxHp;
  g.speedBase=g.isBoss?1:HuntRules.speedScale(g.monsterLevel);
  g.bossCd=2.5;g.lungeCd=2;g.lungeT=0;g.flameChargeT=0;
  g.bossSeen=false;
  g.flameChargeMax=0.92;g.enraged=false;g.stealthUntil=0;
  var v=(g.sizeVar||1);
  /* every return she is visibly larger: +9% a rank, capped,
     so an 8x ghost is about a quarter again her old size.
     Gods are exempt: one fixed boss size at every rank. */
  if(!k.bossKind&&kindId!=="god")
    v*=1+Math.min(0.45,Math.max(0,g.respawnCount||0)*0.09);
  if(kindId==="god")v=1;
  /* hit radius matches the body on screen: boss and god
     bodies take hits across their full width, and the
     wall is wide enough that its edges must count too
     (slab half-width about 1.63m, catchR already 1.65) */
  g.hitR=(k.bossKind||kindId==="god")?3.0:
    kindId==="tough"?1.65:1.05;
  if(k.bossKind){
    var mainK=CHALLENGE_KINDS[g.bossKindId||"normal"];
    var giant=clamp(3.3/(mainK.scaleY||1),2.1,4.4);
    g.scaleX=mainK.scaleX*giant*0.92*v;
    g.scaleY=mainK.scaleY*giant*v*
      (0.98+((g.index*53)%7)*0.012);
  }else{
    g.scaleX=k.scaleX*v;
    g.scaleY=k.scaleY*v*(0.98+((g.index*53)%7)*0.012);
  }
  if(g.teleSlot)hideTelegraph(g);
  g.atkPhase=0;g.atkT=0;g.atkCdT=rand(0.4,1.2);
  g.atkHitDone=false;
  g.screamCd=rand(6,14);g.screamT=0;g.watched=false;
  g.speedNow=0;g.searchQueue=null;g.searchBuilt=false;
  g.searchPauseT=0;g.flankT=0;g.hideCheckT=0;
  g.path=null;g.pathI=0;g.pathTx=null;g.pathTz=null;
  g.repathT=rand(0,1.2);g.pathDone=false;g.escapeT=0;
  return k;
}
/* weapon damage grows linearly with level for both slots,
   past 99 at the same slope; the bow's per-enemy volley
   cap keeps its crowd fan from squaring that growth */

function meleeDamage(base,lv){return base;}
var selectedHero="samurai";
function resetWeapon(keepRun){
  weapon.ofudaPitch=0;
  $('dot').style.top='';
  weapon.kind=selectedHero==="samurai"?"katana":
    (selectedHero||"katana");
  weapon.cd=0;weapon.swingT=0;
  weapon.bombCd=0;weapon.kamaT=0;weapon.kamaBuffered=false;
  if(!keepRun)weapon.autoFire=false;
  weapon.subHeld=false;weapon.rain=false;
  if(typeof resetShikigamiArmy==="function")
    resetShikigamiArmy();
  weapon.recoil=0;weapon.switchT=0;
  if(!keepRun){weapon.kills=0;challenge.kindKills={};
    updateKillTally();}
  weapon.shots=0;
  weapon.hits=0;weapon.slashes=0;weapon.flashT=0;
  weapon.level=weaponLevel();
  weapon.combo=0;weapon.comboT=0;
  weapon.buffered=false;weapon.swingStage=0;weapon.swingDir=1;
  updateWeaponUI();
}
function syncArmyCount(){
  const el=$('shikiCount');
  el.hidden=weapon.kind!=='onmyo';
  if(el.hidden)return;
  const alive=shikiAliveCount();
  const label='式神 '+alive.toLocaleString('en-US')+' / '+SHIKI_MAX.toLocaleString('en-US');
  if(el.textContent!==label)el.textContent=label;
}
function updateWeaponUI(){
  var nameEl=$("weaponName"),atkEl=$("attackLabel"),btn=$("btnAttack");
  if(!nameEl)return;
  const lb=({samurai:["弓","刀"],gun:["榴弾","銃"],ninja:["手裏剣","鎖鎌"],onmyo:["式神","お札"]})[selectedHero]||["弓","刀"];
  const bowOn=weapon.kind==="bow"&&weapon.autoFire;
  nameEl.textContent=selectedHero==="samurai"?(bowOn?(weapon.rain?"流星雨 ↓":"直射 ↑"):"弓 OFF"):lb[0];
  if(weapon.kind==="onmyo"&&shikiAliveCount()>=SHIKI_MAX)nameEl.textContent="再集結";
  syncArmyCount();
  const on=!!weapon.autoFire&&!bowOn;
  const label=lb[1]+" "+(on?"ON":"OFF");
  if(atkEl.textContent!==label){
    atkEl.textContent=label;
    btn.setAttribute("aria-pressed",String(on));
    btn.setAttribute("aria-label",lb[1]+"の自動攻撃");
  }
  var sub=$("btnWeaponSwitch");
  if(sub){
    if(selectedHero==="samurai")sub.setAttribute("aria-pressed",String(!!bowOn));
    else sub.removeAttribute("aria-pressed");
    var hasSub=true;
    sub.style.display=hasSub?"":"none";
    var cdLeft=weapon.kind==="gun"?(weapon.bombCd||0):
      weapon.kind==="onmyo"?shikiCdLeft():weapon.kind==="ninja"?weapon.cd:0;
    sub.classList.toggle("cooling",cdLeft>0);
    if(hasSub&&cdLeft>0&&weapon.kind!=="ninja"&&selectedHero!=="samurai")
      nameEl.textContent+=" "+(Math.ceil(cdLeft*10)/10).toFixed(1);
  }

  /* the order tag rides on the summon button alone:
     swipe up attack, down guard, left normal, right
     wander; tap summons */
  var modeTag=$("shikiMode");
  if(modeTag){
    var isOnmyo=weapon.kind==="onmyo";
    var ord=(typeof _shikiOrder!=="undefined"&&
      typeof SHIKI_ORDER_LABELS!=="undefined"&&
      SHIKI_ORDER_LABELS[_shikiOrder])?_shikiOrder:"normal";
    modeTag.classList.toggle("on",isOnmyo);
    modeTag.classList.toggle("attack",isOnmyo&&ord==="attack");
    modeTag.classList.toggle("wander",isOnmyo&&ord==="wander");
    modeTag.classList.toggle("normal",isOnmyo&&ord==="normal");
    modeTag.textContent=(typeof SHIKI_ORDER_LABELS!=="undefined"?SHIKI_ORDER_LABELS[ord]:"通常");
    if(sub){
      sub.classList.toggle("shikiGuard",isOnmyo&&ord==="guard");
      sub.classList.toggle("shikiAttack",isOnmyo&&ord==="attack");
      sub.classList.toggle("shikiNormal",isOnmyo&&ord==="normal");
      sub.classList.toggle("shikiWander",isOnmyo&&ord==="wander");
      sub.setAttribute("aria-label",isOnmyo?
        "式神を召喚、満員時は再集結（上で照準方向に攻撃、下で守れ、左で通常、右で散策）":
        lb[0]+(selectedHero==="samurai"?"の自動連射（上向きで流星雨、下向きで直射）":""));
    }
  }
  updateHeroUI();
}
/* ---- town navigation: she comes around the building ----
   Challenge ghosts used to steer straight at their target and
   slide along walls, so a chasing ghost behind a building, or
   one called by a gunshot into a dead corner, pressed against
   the same wall forever and never arrived. The town now has
   its own nav grid over the whole 760m (the stage grid only
   covers the small stages) and every ghost that needs one
   gets a real A* route around buildings, fences and alleys,
   through the same openings the player uses. Repaths are
   budgeted and prioritised (chase first, nearest first), a
   stuck ghost repaths, and a target that cannot be reached
   at all routes to the nearest reachable ground instead of
   grinding on a wall. No wall-clipping, no teleporting: the
   route is walked, at her speed, the whole way. */
var NAV_STEP=2,NAV_O=-380,NAV_NX=381,NAV_NZ=381,NAV_PAD=0.38;
var navGrid=null,navForColliders=-1;
function buildNavGrid(){
  var blocked=new Uint8Array(NAV_NX*NAV_NZ);
  for(var gz=0;gz<NAV_NZ;gz++)for(var gx=0;gx<NAV_NX;gx++){
    var x=NAV_O+gx*NAV_STEP,z=NAV_O+gz*NAV_STEP;
    if(W.mapRuntime?!terrainWalkable(x,z,NAV_PAD):x*x+z*z>(WORLD_R+3)*(WORLD_R+3))
      blocked[gz*NAV_NX+gx]=1;
  }
  W.colliders.forEach(function(c){
    if(!c.ghostBlock||c.occlude)return;
    var gx1=Math.max(0,Math.floor((c.x1-NAV_PAD-NAV_O)/NAV_STEP));
    var gx2=Math.min(NAV_NX-1,Math.ceil((c.x2+NAV_PAD-NAV_O)/NAV_STEP));
    var gz1=Math.max(0,Math.floor((c.z1-NAV_PAD-NAV_O)/NAV_STEP));
    var gz2=Math.min(NAV_NZ-1,Math.ceil((c.z2+NAV_PAD-NAV_O)/NAV_STEP));
    for(var gz=gz1;gz<=gz2;gz++)for(var gx=gx1;gx<=gx2;gx++){
      var x=NAV_O+gx*NAV_STEP,z=NAV_O+gz*NAV_STEP;
      if(activeCollider(c,x,z,true)&&colliderDist(x,z,c)<NAV_PAD)
        blocked[gz*NAV_NX+gx]=1;
    }
  });
  navGrid=blocked;navForColliders=W.colliders.length;
  challenge.navCells=blocked.length;
  var free=0;for(var i=0;i<blocked.length;i++)if(!blocked[i])free++;
  challenge.navFree=free;
}
function navIndex(x,z){
  var gx=clamp(Math.round((x-NAV_O)/NAV_STEP),0,NAV_NX-1);
  var gz=clamp(Math.round((z-NAV_O)/NAV_STEP),0,NAV_NZ-1);
  return gz*NAV_NX+gx;
}
function navCellXY(i){
  return {x:NAV_O+(i%NAV_NX)*NAV_STEP,
          z:NAV_O+((i/NAV_NX)|0)*NAV_STEP};
}
function navNearestFree(idx){
  if(!navGrid[ idx])return idx;
  var cx=idx%NAV_NX,cz=(idx/NAV_NX)|0;
  for(var r=1;r<16;r++){
    var best=-1,bestD=1e18;
    for(var dz=-r;dz<=r;dz++)for(var dx=-r;dx<=r;dx++){
      if(Math.max(Math.abs(dx),Math.abs(dz))!==r)continue;
      var nx=cx+dx,nz=cz+dz;
      if(nx<0||nz<0||nx>=NAV_NX||nz>=NAV_NZ)continue;
      var ni=nz*NAV_NX+nx;
      if(navGrid[ni])continue;
      var dd=dx*dx+dz*dz;
      if(dd<bestD){bestD=dd;best=ni;}
    }
    if(best>=0)return best;
  }
  return idx;
}
/* A* over the town grid. Returns smoothed waypoints ending at
   the target (snapped out of walls), or, when the target is
   unreachable, a route to the reachable ground closest to it.
   Null only when she is already as close as the town allows. */
function shikiPathClear(x,z,tx,tz){
  return ghostPathClear(x,z,tx,tz,NAV_PAD);
}
// A coarse grid can snap to the opposite side of a thin fence.
function shikiNavAnchor(x,z){
  const nearest=navIndex(x,z),p=navCellXY(nearest);
  if(!navGrid[nearest]&&shikiCanMove(x,z,p.x,p.z))return nearest;
  const index=nearest,cx=index%NAV_NX,cz=Math.floor(index/NAV_NX);
  let best=-1,dist=Infinity;
  for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
    const ix=cx+dx,iz=cz+dz;
    if(ix<0||ix>=NAV_NX||iz<0||iz>=NAV_NZ)continue;
    const i=iz*NAV_NX+ix;
    if(navGrid[i])continue;
    const px=NAV_O+ix*NAV_STEP,pz=NAV_O+iz*NAV_STEP;
    const d=(px-x)**2+(pz-z)**2;
    if(d<dist&&shikiCanMove(x,z,px,pz)){best=i;dist=d;}
  }
  return best;
}
let spiritGrid=null,spiritEdges;
function spiritEdge(i,j,dir,x,z,nx,nz){
  if(spiritGrid!==navGrid){
    spiritGrid=navGrid;spiritEdges=new Uint8Array(navGrid.length*8);
  }
  const key=i*8+dir;
  if(!spiritEdges[key]){
    const ok=shikiPathClear(x,z,nx,nz)&&!pointBlocked((x+nx)/2,(z+nz)/2,NAV_PAD,true);
    spiritEdges[key]=spiritEdges[j*8+(dir<4?(dir^1):(dir^3))]=ok?1:2;
  }
  return spiritEdges[key]===1;
}
function challengeFindPath(sx,sz,tx,tz,spirit=false){
  challenge.pathCalls=(challenge.pathCalls||0)+1;
  if(!navGrid||navForColliders!==W.colliders.length)buildNavGrid();
  const clear=spirit?shikiPathClear:ghostPathClear;
  if(clear(sx,sz,tx,tz)&&!pointBlocked(tx,tz,0.4,true))
    return [{x:tx,z:tz}];
  var start=spirit?shikiNavAnchor(sx,sz):navNearestFree(navIndex(sx,sz));
  var goal=spirit&&!pointBlocked(tx,tz,NAV_PAD,true)?shikiNavAnchor(tx,tz):navNearestFree(navIndex(tx,tz));
  if(start<0||goal<0)return null;
  var goalPt=navCellXY(goal);
  if(start===goal)return [goalPt];
  var total=NAV_NX*NAV_NZ;
  var F=challengeFindPath;
  if(!F._g||F._g.length!==total){
    F._g=new Float32Array(total);F._came=new Int32Array(total);
    F._stamp=new Int32Array(total);F._closed=new Int32Array(total);
    F._gen=0;F._hf=[];F._hi=[];
  }
  var gen=++F._gen;
  if(gen>2000000000){F._stamp.fill(0);F._closed.fill(0);F._gen=gen=1;}
  var gScore=F._g,came=F._came,stamp=F._stamp,closed=F._closed;
  var heapF=F._hf,heapI=F._hi;heapF.length=0;heapI.length=0;
  var gx=goal%NAV_NX,gz=(goal/NAV_NX)|0;
  function heur(cx,cz){
    var dx=Math.abs(cx-gx),dz=Math.abs(cz-gz);
    return (Math.max(dx,dz)+0.4142*Math.min(dx,dz))*NAV_STEP;
  }
  var startH=heur(start%NAV_NX,(start/NAV_NX)|0);
  var best=start,bestH=startH;
  stamp[start]=gen;gScore[start]=0;came[start]=-1;
  heapF.push(startH*1.3);heapI.push(start);
  var dirs=F._dirs||(F._dirs=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],
    [1,1,1.4142],[1,-1,1.4142],[-1,1,1.4142],[-1,-1,1.4142]]);
  var found=false,guard=0;
  var safe=(W.safeZones&&W.safeZones.length&&
    typeof safeIsActive==="function"&&safeIsActive(W.safeZones[0]))?
    W.safeZones[0]:null;
  while(heapF.length&&guard++<(spirit?1600:42000)){
    var cur=heapI[0],lf=heapF.pop(),li=heapI.pop();
    if(heapF.length){
      heapF[0]=lf;heapI[0]=li;
      var c0=0;
      for(;;){
        var l=c0*2+1,r=l+1,m=c0;
        if(l<heapF.length&&heapF[l]<heapF[m])m=l;
        if(r<heapF.length&&heapF[r]<heapF[m])m=r;
        if(m===c0)break;
        var tf=heapF[m];heapF[m]=heapF[c0];heapF[c0]=tf;
        var ti=heapI[m];heapI[m]=heapI[c0];heapI[c0]=ti;c0=m;
      }
    }
    if(closed[cur]===gen)continue;
    closed[cur]=gen;
    if(cur===goal){found=true;break;}
    var cx=cur%NAV_NX,cz=(cur/NAV_NX)|0,gcur=gScore[cur];
    for(var di=0;di<8;di++){
      var nx=cx+dirs[di][0],nz=cz+dirs[di][1];
      if(nx<0||nz<0||nx>=NAV_NX||nz>=NAV_NZ)continue;
      var ni=nz*NAV_NX+nx;
      if(closed[ni]===gen||navGrid[ni])continue;
      if(spirit){
        if(!spiritEdge(cur,ni,di,NAV_O+cx*NAV_STEP,NAV_O+cz*NAV_STEP,NAV_O+nx*NAV_STEP,NAV_O+nz*NAV_STEP))continue;
      }else if(W.mapRuntime&&!terrainStep(NAV_O+cx*NAV_STEP,NAV_O+cz*NAV_STEP,NAV_O+nx*NAV_STEP,NAV_O+nz*NAV_STEP,NAV_PAD))continue;
      if(di>=4&&(navGrid[cz*NAV_NX+nx]||navGrid[nz*NAV_NX+cx]))
        continue;
      if(safe){
        var wx=NAV_O+nx*NAV_STEP,wz=NAV_O+nz*NAV_STEP;
        if(dist2d(wx,wz,safe.x,safe.z)<safe.r+0.7&&ni!==goal)
          continue;
      }
      var ng=gcur+dirs[di][2]*NAV_STEP;
      if(stamp[ni]!==gen||ng<gScore[ni]){
        stamp[ni]=gen;gScore[ni]=ng;came[ni]=cur;
        var h=heur(nx,nz);
        if(h<bestH){bestH=h;best=ni;}
        heapF.push(ng+h*1.3);heapI.push(ni);
        var cc=heapF.length-1;
        while(cc>0){
          var pp=(cc-1)>>1;
          if(heapF[pp]<=heapF[cc])break;
          var tf2=heapF[pp];heapF[pp]=heapF[cc];heapF[cc]=tf2;
          var ti2=heapI[pp];heapI[pp]=heapI[cc];heapI[cc]=ti2;cc=pp;
        }
      }
    }
  }
  challenge.pathExpanded=(challenge.pathExpanded||0)+guard;
  var end=found?goal:best;
  if(!found){
    challenge.pathFallbacks=(challenge.pathFallbacks||0)+1;
    if(best===start||bestH>startH-3)return null;
  }
  var cells=[],cur2=end;
  while(cur2!==-1){cells.push(cur2);cur2=came[cur2];}
  cells.reverse();
  var pts=cells.map(navCellXY);
  if(found){
    if(!pointBlocked(tx,tz,0.4,true))pts.push({x:tx,z:tz});
    else pts.push(goalPt);
  }
  /* string-pull: farthest clear node, verified segment by
     segment, so the walked line never crosses a wall */
  var smooth=[],anchor={x:sx,z:sz},i2=0;
  while(i2<pts.length){
    var lo=i2,hi=pts.length-1;
    while(lo<hi){
      var mid=(lo+hi+1)>>1;
      if(clear(anchor.x,anchor.z,pts[mid].x,pts[mid].z))
        lo=mid;
      else hi=mid-1;
    }
    if(spirit&&!clear(anchor.x,anchor.z,pts[lo].x,pts[lo].z))break;
    smooth.push(pts[lo]);anchor=pts[lo];i2=lo+1;
  }
  return smooth;
}
function challengeSetPath(g,tx,tz){
  var path=challengeFindPath(g.x,g.z,tx,tz);
  g.path=path;g.pathI=0;g.pathTx=tx;g.pathTz=tz;g.pathDone=false;
  g.repathT=g.state==="chase"?0.9:g.state==="search"?1.6:3.2;
  return !!path;
}
/* enemy damage reads through stagger, knockback, particles
   and sound; no health gauge floats over a ghost */
var hpGauges=[];
function ensureHpGauges(){}
function showHpGauge(g){challenge.gaugeShows=(challenge.gaugeShows||0)+1;}
function updateHpGauges(dt){}
function clearHpGauges(){}
/* ---- kind tint: muted cloth/hair/skin shifts per body ---- */
function collectTintMats(obj){
  var out=[],seen={};
  obj.traverse(function(o){
    if(!o.isMesh||!o.material||Array.isArray(o.material))return;
    var m=o.material,role=m.userData&&m.userData.tintRole;
    if(m.isShaderMaterial&&m.uniforms&&m.uniforms.uColor)
      role="rim";
    if(!role||seen[m.uuid])return;
    seen[m.uuid]=1;
    out.push({mat:m,role:role,
      base:m.color?m.color.getHex():0xffffff,
      baseEmissive:m.emissive?m.emissive.getHex():0,
      baseEmissiveI:m.emissiveIntensity||0});
  });
  return out;
}
/* mogomogo: the body itself writhes in the vertex shader --
   travelling waves crawl up the torso and around it, pushing
   the surface in and out along its normal, so the disgusting
   texture on top rides a surface that never holds still.
   Amplitude is per family (set in applyKindTint); gods get 0.
   One shared clock uniform, one program for every body. */
var MOGO_TIME={value:0};
var MOGO_AMP={normal:1.6,swift:1.8,still:1.0,screamer:2.4,
  brute:1.5,tough:0.8,god:0,areaBoss:1.3};
function addMogo(mat){
  if(!mat||mat.userData.mogoAmp)return mat;
  mat.userData.mogoAmp={value:0};
  mat.userData.mogoPhase={value:Math.random()*6.283};
  var prev=mat.onBeforeCompile;
  mat.userData.mogoPrev=prev||null;
  mat.onBeforeCompile=function(shader){
    if(prev)prev(shader);
    shader.uniforms.uMogoTime=MOGO_TIME;
    shader.uniforms.uMogoAmp=mat.userData.mogoAmp;
    shader.uniforms.uMogoPhase=mat.userData.mogoPhase;
    shader.vertexShader=
      "uniform float uMogoTime;uniform float uMogoAmp;"+
      "uniform float uMogoPhase;\n"+
      shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n"+
      "float mogoAng=atan(position.z,position.x);\n"+
      "float mogoY=position.y;\n"+
      "float mogoW=sin(mogoY*4.2-uMogoTime*3.1+uMogoPhase+"+
      "sin(mogoAng*3.0+uMogoTime*1.7)*1.3)\n"+
      "+0.65*sin(mogoY*7.5-uMogoTime*4.7+mogoAng*5.0+"+
      "uMogoPhase*1.7)\n"+
      "+0.5*sin(mogoAng*8.0+uMogoTime*2.3-mogoY*3.0);\n"+
      "float mogoMask=smoothstep(-0.2,0.7,mogoY)*"+
      "(1.0-smoothstep(1.95,2.4,mogoY)*0.5);\n"+
      "transformed+=normal*mogoW*0.03*uMogoAmp*mogoMask;\n"+
      "transformed.x+=sin(mogoY*3.0-uMogoTime*2.6+uMogoPhase)*"+
      "0.022*uMogoAmp*mogoMask;\n"+
      "transformed.z+=cos(mogoY*2.6-uMogoTime*2.2+"+
      "uMogoPhase*1.3)*0.022*uMogoAmp*mogoMask;\n");
  };
  mat.customProgramCacheKey=function(){
    return prev?"mogoHair":"mogo1";};
  return mat;
}
function applyKindTint(mats,kind,rank,areaIdx){
  if(!mats)return;
  rank=kind.bossKind?0:Math.max(0,rank||0);
  /* the hue is the area, worn from the first frame at 1x;
     the respawn rank deepens it, saturates it and makes
     it glow more, so 1x / 2x / 4x / 8x are told apart
     inside the area colour (size grows with rank too).
     The kind still shows through as light or dark within
     that hue. The boss stays pure red in every area and
     never takes the area colour. */
  var rc=new THREE.Color(kind.rankColor!=null?kind.rankColor:
    kind.id==="god"?(kind.accent||0xffd76a):
    areaColorHex(areaIdx));
  if(rank>0)rc.offsetHSL(0,Math.min(0.18,rank*0.06),
    -Math.min(0.16,rank*0.05));
  /* three readings at once, none drowning the others:
     the area hue rides the dress and the rim, the rank
     deepens and glows it, and the kind keeps its own
     light/dark pattern plus one large accent piece
     (white sash, ember cap, black hair curtain, dark
     spikes, tan belly, pale armour). The old pull
     (0.6-0.9 of the area colour over everything, with
     emissive on every part) turned all seven kinds
     into the same glowing area-coloured shape. */
  var pull=.09;
  /* rank glow deepens the hue; the dress colour itself is
     kept below blowout so it never bleaches to white */
  var glow=.035;
  mats.forEach(function(e){
    if(e.role==="rim"){
      e.mat.uniforms.uColor.value.setHex(
        kind.bossKind?0xff1a08:
        kind.rankColor!=null?kind.rankColor:
        kind.id==="god"?(kind.accent||0xffd76a):
        areaColorHex(areaIdx));
      if(e.mat.uniforms.uStrength)
        e.mat.uniforms.uStrength.value=kind.bossKind?1.0:
          0.22+Math.min(0.17,rank*0.04);
      return;}
    if(e.role==="accent"){
      e.mat.color.setHex(kind.accent!=null?kind.accent:0xffffff);
      if(!kind.bossKind&&kind.id!=="god")
        e.mat.color.lerp(rc,Math.min(0.2,0.06+rank*0.04));
      if(e.mat.emissive){
        e.mat.emissive.setHex(
          kind.accent!=null?kind.accent:0xffffff);
        e.mat.emissiveIntensity=kind.bossKind?0.8:
          0.24+Math.min(0.4,rank*0.11)+
          (kind.id==="god"?(kind.godForm||0)*0.22:0);
      }
      return;}
    /* generated family textures: desaturated cloth/skin/hair
       so the rank colour tint still reads over them; gods
       wear gold cloth, the boss blood-stained cloth */
    if(e.role==="dress"||e.role==="skin"||e.role==="hair"){
      /* per-family per-part generated textures: face is the
         kind portrait asset, cloth/skin/hair each have their
         own image per family (28 enemy textures in all) */
      var texKind=kind.bossKind?"normal":kind.id;
      var texName="enemy_"+texKind+"_"+(e.role==="dress"?"cloth":e.role);
      if(e.mat.userData.texName!==texName){
        e.mat.userData.texName=texName;
        e.mat.map=pbrTex(texName,"diff",2,2);
        if("bumpMap" in e.mat){e.mat.bumpMap=e.mat.map;
          e.mat.bumpScale=e.role==="dress"?0.1:0.07;}
        e.mat.needsUpdate=true;
      }
      addMogo(e.mat);
      if(e.mat.userData.mogoAmp)
        e.mat.userData.mogoAmp.value=
          MOGO_AMP[kind.id]!=null?MOGO_AMP[kind.id]:1.2;
    }
    var f=kind[e.role]||[1,1,1];
    if(e.role==="dress"&&!kind.bossKind){
      /* the dress IS the area colour, at the kind's own
         brightness: white-blue / green / yellow / orange /
         teal / purple over the largest area of the body,
         bright on 白装束, a dark shade of the same hue on
         焚児・混漢・肉壁. Lerping a grey dress partway to
         the hue under this exposure read as plain white
         on a phone; setting the hue directly does not.
         Rank deepens it (rc already darkens/saturates). */
      var dv=(kind.dressVal!=null?kind.dressVal:0.85)*
        (1-Math.min(0.3,rank*0.08));
      /* the grey cloth texture multiplied the hue back
         toward white-grey on a phone: drop the colour map
         (bump keeps the cloth relief) so the dress wears
         the area colour itself over its whole area */
      e.mat.color.setHex(0xf2ece2).lerp(rc,kind.id==="god"?0:.2).multiplyScalar(.62+dv*.5);
    }else{
      e.mat.color.setHex(e.base);
      e.mat.color.r*=f[0];e.mat.color.g*=f[1];e.mat.color.b*=f[2];
      if(!kind.bossKind){
        var rolePull=e.role==="hair"?pull*0.75:pull*0.55;
        e.mat.color.lerp(rc,rolePull);
      }
    }
    if(e.mat.emissive){
      if(kind.bossKind){
        e.mat.emissive.setHex(e.role==="dress"?0x9a1004:
          e.role==="skin"?0x4a0803:0x3d0402);
        e.mat.emissiveIntensity=e.role==="dress"?0.36:0.16;
      }else{
        e.mat.emissive.copy(rc);
        e.mat.emissiveIntensity=e.role==="dress"?glow:
          e.role==="hair"?.002:.015;
      }
    }
  });
}
function resetKindTint(mats){
  if(!mats)return;
  mats.forEach(function(e){
    if(e.role==="rim"){
      e.mat.uniforms.uColor.value.setHex(0x9fc8ee);
      if(e.mat.uniforms.uStrength)
        e.mat.uniforms.uStrength.value=0.22;
      return;}
    e.mat.color.setHex(e.base);
    if(e.mat.emissive){
      e.mat.emissive.setHex(e.baseEmissive||0);
      e.mat.emissiveIntensity=e.baseEmissiveI||0;}
  });
}
/* ---- pooled bodies: detail clones and silhouette LOD ---- */
function challengePartsOf(obj){
  var parts={armL:obj.getObjectByName("armL"),
    armR:obj.getObjectByName("armR"),
    neck:obj.getObjectByName("neck"),
    head:obj.getObjectByName("head"),
    hem:obj.getObjectByName("hem"),
    hairBack:obj.getObjectByName("hairBack"),
    hairFrontL:obj.getObjectByName("hairFrontL"),
    hairFrontR:obj.getObjectByName("hairFrontR"),
    mouth:obj.getObjectByName("mouth"),
    body:obj.getObjectByName("body"),
    rim:obj.getObjectByName("rim"),
    gshadow:obj.getObjectByName("gshadow"),
    kit:{},wormSegs:[],bridgeLegs:[],hairPivots:[]};
  ["kitSpikes","kitCurtain","kitCap","kitArmor","kitWall","kitHump",
   "kitWorm","kitBridge","kitTwist","kitArch","kitSpine","kitDuo",
   "kitSash","kitPauldronL","kitPauldronR","kitHalo","kitHalo2",
   "kitWings","kitHorns","kitCrown","kitVeil","kitBeads",
   "kitBackSpikes","kitTail","kitWreath","kitChains","kitOrb",
   "kitBanner","kitExtraArms","kitCluster","kitEyes",
   "kitWet","kitDuoExtra","kitWallFace","kitWallCrowd",
   "kitFlies","kitLump",
   "kitSpray","kitBlood","kitMelt","kitMeltL","kitMeltR"]
   .forEach(function(n){
    parts.kit[n]=obj.getObjectByName(n);});
  obj.traverse(function(o){
    if(o.userData&&o.userData.wormSeg!=null)
      parts.wormSegs[o.userData.wormSeg]=o;
    if(o.userData&&o.userData.bridgeLeg!=null)
      parts.bridgeLegs[o.userData.bridgeLeg]=o;
    if(o.userData&&o.userData.hairPivot)
      parts.hairPivots.push(o);});
  return parts;
}
/* ---- kind shape kit: the pieces that make each kind a
   different outline. Built once per body (main, detail
   clone, LOD), shown or hidden per kind, tinted by the
   same rank colour as the rest of her. ---- */
var KIND_KIT_GEO=null;
function kindKitGeo(){
  if(KIND_KIT_GEO)return KIND_KIT_GEO;
  KIND_KIT_GEO={
    spike:new THREE.ConeGeometry(0.1,0.72,7),
    curtain:new THREE.CylinderGeometry(0.17,0.36,1.75,10,1,true),
    cap:new THREE.SphereGeometry(0.31,14,10),
    chest:new THREE.BoxGeometry(0.8,0.9,0.54),
    plate:new THREE.BoxGeometry(0.34,0.85,0.1),
    ball:new THREE.SphereGeometry(0.6,16,12),
    seg:new THREE.SphereGeometry(0.44,14,10),
    slab:new THREE.BoxGeometry(0.36,1.55,0.17),
    pauldron:new THREE.SphereGeometry(0.26,14,10),
    limb:new THREE.CylinderGeometry(0.075,0.055,1,8),
    foot:new THREE.BoxGeometry(0.13,0.07,0.3),
    headBall:new THREE.SphereGeometry(0.27,16,12),
    hug:new THREE.TorusGeometry(0.74,0.145,10,22,2.5),
    hug2:new THREE.TorusGeometry(0.8,0.13,10,22,2.5)};
  return KIND_KIT_GEO;
}
function buildKindKit(root,head,armL,armR,mats){
  var G=kindKitGeo(),kit={};
  /* one accent material per body: the kind's large
     identifying piece wears it (see applyKindTint) */
  var accent=mats.dress.clone();
  accent.userData.tintRole="accent";
  if(accent.emissive)accent.emissiveIntensity=0.24;
  function mesh(geo,mat,name,parent,x,y,z){
    var m=new THREE.Mesh(geo,mat);
    m.name=name||"";m.position.set(x||0,y||0,z||0);
    m.userData.kindKit=1;m.visible=false;
    (parent||root).add(m);return m;}
  function group(name,parent){
    var g=new THREE.Group();g.name=name;g.visible=false;
    (parent||root).add(g);return g;}
  /* screamer: hair radiating around the huge head */
  var spikes=group("kitSpikes",head);kit.kitSpikes=spikes;
  for(var i=0;i<5;i++){
    var a=-2.5+i*1.25;
    var sp=mesh(G.spike,accent,"",spikes,
      Math.sin(a)*0.36,Math.cos(a)*0.38,-0.06);
    sp.rotation.z=-a;sp.visible=true;
    sp.scale.set(1.5,1.45+((i*37)%3)*0.34,0.8);}
  [-0.7,0.7].forEach(function(a2){
    var sp2=mesh(G.spike,accent,"",spikes,
      Math.sin(a2)*0.36,0.32,-0.36);
    sp2.rotation.x=-1.15;sp2.rotation.z=-a2*0.7;
    sp2.visible=true;sp2.scale.set(1.2,1.5,0.7);});
  /* still: a curtain of hair over the whole face */
  var curtain=mesh(G.curtain,accent,"kitCurtain",head,
    0.02,-1.14,0.32);
  curtain.scale.set(1.34,1.55,0.56);curtain.rotation.x=0.1;
  kit.kitCurtain=curtain;
  /* swift / tough / brute: short hair, a cap only */
  var cap=mesh(G.cap,accent,"kitCap",head,0,0.26,-0.06);
  cap.scale.set(0.94,0.74,0.98);kit.kitCap=cap;
  /* tough: rigid armour, chest block and skirt plates */
  var armor=group("kitArmor",root);kit.kitArmor=armor;
  var chest=mesh(G.chest,accent,"",armor,0,1.66,0.03);
  chest.scale.set(1.34,1.42,1.12);chest.visible=true;
  [[-0.3,0.24,0.14],[0,0.34,0],[0.3,0.24,-0.14]].forEach(
    function(pl){
      var plate=mesh(G.plate,accent,"",armor,
        pl[0],0.82,pl[1]);
      plate.scale.set(1.3,1.5,1);
      plate.rotation.x=0.16;plate.rotation.y=pl[2];
      plate.visible=true;});
  kit.kitPauldronL=mesh(G.pauldron,accent,
    "kitPauldronL",armL,-0.12,0.06,0);
  kit.kitPauldronL.scale.set(2.0,1.0,1.45);
  kit.kitPauldronR=mesh(G.pauldron,accent,
    "kitPauldronR",armR,0.12,0.06,0);
  kit.kitPauldronR.scale.set(2.0,1.0,1.45);
  /* tough: the nurikabe wall itself. One tall, wide,
     thin plaster slab to the ground, a tiled cap on
     top, side pillars, a stone base, and dark cracks
     crawling over the face of it. The people packed
     inside it are kitWallCrowd below. */
  var wall=group("kitWall",root);kit.kitWall=wall;
  var slabW=mesh(G.chest,accent,"",wall,0,1.36,0);
  slabW.scale.set(3.55,3.35,0.55);slabW.visible=true;
  var capW=mesh(G.plate,mats.dress,"",wall,0,2.94,0);
  capW.scale.set(9.4,0.5,1.7);capW.rotation.x=0.06;
  capW.visible=true;
  var capW2=mesh(G.plate,mats.dress,"",wall,0,2.79,0.05);
  capW2.scale.set(8.8,0.34,1.45);capW2.visible=true;
  [-1,1].forEach(function(side){
    var pillar=mesh(G.slab,mats.dress,"",wall,
      side*1.34,1.36,0);
    pillar.scale.set(0.8,1.95,1.9);pillar.visible=true;});
  var baseW=mesh(G.plate,mats.hair,"",wall,0,0.14,0.04);
  baseW.scale.set(9.0,0.55,1.6);baseW.visible=true;
  /* cracks: thin dark slashes, branching downward */
  [[-1.12,2.15,0.5,1.6],[-0.85,1.35,-0.35,1.2],
   [1.05,2.3,-0.55,1.8],[1.2,1.4,0.3,1.3],
   [0.15,0.7,0.65,0.95],[-0.3,2.55,0.25,0.85],
   [0.72,0.95,-0.5,1.0]].forEach(
    function(cr){
      var crack=mesh(G.plate,mats.hair,"",wall,
        cr[0],cr[1],0.16);
      crack.scale.set(0.1,cr[3],0.08);
      crack.rotation.z=cr[2];crack.visible=true;});
  /* plaster patches: paler slabs where the wall was
     re-daubed, so the surface is not one flat colour */
  [[-0.88,0.8,1.7,1.2],[0.9,1.85,1.5,1.05],
   [-0.15,2.45,1.3,0.7]].forEach(
    function(pa){
      var patch=mesh(G.plate,mats.dress,"",wall,
        pa[0],pa[1],0.155);
      patch.scale.set(pa[2],pa[3],0.06);
      patch.rotation.z=pa[0]*0.12;patch.visible=true;});
  /* brute: hunched back and a big belly */
  var hump=group("kitHump",root);kit.kitHump=hump;
  var back=mesh(G.ball,mats.dress,"",hump,0,1.86,-0.42);
  back.scale.set(0.92,1.15,0.85);back.visible=true;
  var belly=mesh(G.ball,accent,"",hump,0,1.0,0.34);
  belly.scale.set(0.85,1.2,0.8);belly.visible=true;
  /* swift: the arched belly-up back of the bridge crawl,
     narrow, with the spine ridge showing through */
  var arch=mesh(G.ball,accent,"kitArch",root,0,1.26,-0.42);
  arch.scale.set(0.92,0.95,1.85);kit.kitArch=arch;
  var spine=group("kitSpine",root);kit.kitSpine=spine;
  for(var spi=0;spi<6;spi++){
    var spT=spi/5;
    var vert=mesh(G.seg,accent,"",spine,
      0,1.62-Math.sin(spT*Math.PI)*0.34,
      0.28-spT*1.35);
    vert.scale.set(0.34,0.3,0.42);vert.visible=true;}
  /* still: a diagonal slab, the torso visibly twisted */
  var twist=group("kitTwist",root);kit.kitTwist=twist;
  var slab=mesh(G.slab,accent,"",twist,0.1,1.22,0.3);
  slab.rotation.z=0.64;slab.rotation.y=-0.32;slab.visible=true;
  var slab2=mesh(G.slab,accent,"",twist,-0.06,1.98,0.12);
  slab2.scale.set(1.25,0.42,0.8);slab2.rotation.z=-0.52;
  slab2.visible=true;
  /* brute: two uncles hugging each other, merged into one
     enemy: a second torso and head beside the first, and
     thick arms wrapped around each other's backs */
  var duo=group("kitDuo",root);kit.kitDuo=duo;
  var torso2=mesh(G.ball,mats.dress,"",duo,0.6,1.22,-0.02);
  torso2.scale.set(0.72,1.62,0.72);torso2.visible=true;
  var belly2=mesh(G.ball,accent,"",duo,0.6,0.92,0.3);
  belly2.scale.set(0.66,1.05,0.68);belly2.visible=true;
  var head2=mesh(G.headBall,mats.skin,"",duo,0.56,2.36,0.06);
  head2.scale.set(0.72,0.9,0.76);head2.visible=true;
  var hair2=mesh(G.cap,mats.hair,"",duo,0.56,2.56,-0.05);
  hair2.scale.set(0.68,0.55,0.74);hair2.visible=true;
  var hug1=mesh(G.hug,mats.dress,"",duo,0.28,1.66,0);
  hug1.scale.set(0.82,0.82,1.05);
  hug1.rotation.set(Math.PI/2,0,0.55);hug1.visible=true;
  var hug2=mesh(G.hug2,mats.dress,"",duo,0.28,1.3,0);
  hug2.scale.set(0.82,0.82,1.05);
  hug2.rotation.set(Math.PI/2,0,2.75);hug2.visible=true;
  /* screamer: segmented worm body trailing on the ground.
     Counter-leaned so the segments stay on the floor while
     the face rears up at the front. */
  var worm=group("kitWorm",root);worm.rotation.x=-0.88;
  kit.kitWorm=worm;kit.wormSegs=[];
  for(var wi=0;wi<4;wi++){
    var wr=1-wi*0.2;
    var seg=mesh(G.seg,wi%2?accent:mats.dress,"",worm,
      0,0.42*wr,-0.44-wi*0.54);
    seg.scale.set(wr*1.38,wr*1.05,wr*1.42);seg.visible=true;
    seg.userData.wormSeg=wi;seg.userData.baseScale=
      [wr*1.38,wr*1.05,wr*1.42];seg.userData.baseY=0.42*wr;
    kit.wormSegs.push(seg);}
  /* swift: bent legs planted behind the arch, spider-walk.
     Counter-leaned into an upright frame; each leg pivots
     at the hip so the scuttle can alternate them. */
  var bridge=group("kitBridge",root);bridge.rotation.x=-0.95;
  kit.kitBridge=bridge;kit.bridgeLegs=[];
  [-1,1].forEach(function(side,idx){
    var leg=new THREE.Group();
    leg.position.set(side*0.3,0.66,-0.3);
    leg.userData.bridgeLeg=idx;bridge.add(leg);
    kit.bridgeLegs.push(leg);
    function limb(x1,y1,z1,x2,y2,z2,r,mat){
      var dx=x2-x1,dy=y2-y1,dz=z2-z1;
      var len=Math.sqrt(dx*dx+dy*dy+dz*dz);
      var m=mesh(G.limb,mat,"",leg,
        (x1+x2)/2,(y1+y2)/2,(z1+z2)/2);
      m.scale.set(r,len,r);m.visible=true;
      m.quaternion.setFromUnitVectors(
        new THREE.Vector3(0,1,0),
        new THREE.Vector3(dx/len,dy/len,dz/len));
      return m;}
    /* thin human legs, knees bent the wrong way over
       the arch, long splayed toes gripping the ground */
    limb(0,0,0,side*0.34,0.46,-0.54,1.3,accent);
    limb(side*0.34,0.46,-0.54,side*0.42,-0.66,-0.96,0.95,
      mats.skin);
    var foot=mesh(G.foot,mats.skin,"",leg,
      side*0.42,-0.68,-1.04);
    foot.scale.set(1.0,1.1,1.7);
    foot.visible=true;
    for(var toi=-1;toi<=2;toi++)
      limb(side*0.42+toi*0.055,-0.7,-1.14,
        side*0.42+toi*0.13,-0.76,-1.42,0.5,mats.skin);});
  /* normal: a broad white sash band and front panel —
     the plain white figure the others are read against */
  var sashKit=group("kitSash",root);kit.kitSash=sashKit;
  var band=mesh(G.hug,accent,"",sashKit,0,1.28,0);
  band.scale.set(0.62,0.62,0.9);
  band.rotation.set(Math.PI/2,0,0.35);band.visible=true;
  var panel=mesh(G.plate,accent,"",sashKit,0,0.78,0.34);
  panel.scale.set(1.5,1.35,0.7);panel.rotation.x=0.14;
  panel.visible=true;
  /* god: a halo ring floating over the head and two slab
     wings fanned behind the shoulders, both in the accent
     (gold) material so the silhouette reads divine. */
  var halo=mesh(G.hug,accent,"kitHalo",head,0,0.62,-0.04);
  halo.scale.set(0.55,0.55,0.55);halo.rotation.x=Math.PI/2.25;
  kit.kitHalo=halo;
  /* second, wider halo ring: high-rank gods only */
  var halo2=mesh(G.hug2,accent,"kitHalo2",head,0,0.86,-0.04);
  halo2.scale.set(0.8,0.8,0.8);halo2.rotation.x=Math.PI/2.1;
  kit.kitHalo2=halo2;
  var wings=group("kitWings",root);kit.kitWings=wings;
  [-1,1].forEach(function(side){
    var wing=mesh(G.slab,accent,"",wings,side*0.62,2.05,-0.34);
    wing.scale.set(1.5,1.35,0.55);
    wing.rotation.z=side*0.72;wing.rotation.y=-side*0.3;
    wing.visible=true;
    var wing2=mesh(G.slab,accent,"",wings,side*0.5,1.55,-0.38);
    wing2.scale.set(1.15,1.0,0.5);
    wing2.rotation.z=side*1.05;wing2.rotation.y=-side*0.3;
    wing2.visible=true;});

  /* ---- disgust pieces, one trigger per family ----
     screamer: clustered holes over the worm body and
     cheeks (disease/parasite cue). still: two uneven
     eyes sunk under the hair curtain. normal: wet
     strands and sheen streaks. brute: a third small arm
     growing out of the embrace. tough: eye pits and a
     mouth crack in the plaster. All reuse kit geometry;
     no new assets. */
  var cluster=group("kitCluster",root);kit.kitCluster=cluster;
  for(var cli=0;cli<4;cli++){
    var cwr=1-cli*0.2;
    for(var clj=0;clj<7;clj++){
      var cla=(clj/7)*Math.PI*1.5-0.6+cli*0.7;
      var hole=mesh(G.headBall,mats.hair,"",cluster,
        Math.sin(cla)*0.52*cwr,0.42*cwr+Math.cos(cla)*0.3*cwr,
        -0.44-cli*0.54+0.42*cwr);
      var hs=0.1+((cli*7+clj*13)%3)*0.045;
      hole.scale.set(hs,hs*0.8,hs*0.45);hole.visible=true;}}
  [-1,1].forEach(function(side){
    for(var chj=0;chj<5;chj++){
      var chole=mesh(G.headBall,mats.hair,"",cluster,
        side*(0.34+((chj*29)%3)*0.1),2.18-((chj*17)%3)*0.13,
        0.42-((chj*11)%2)*0.1);
      var chs=0.07+((chj*7)%3)*0.03;
      chole.scale.set(chs,chs*0.85,chs*0.4);chole.visible=true;}});
  var eyes=group("kitEyes",head);kit.kitEyes=eyes;
  var eyeL=mesh(G.headBall,mats.hair,"",eyes,-0.13,0.08,0.3);
  eyeL.scale.set(0.16,0.22,0.1);eyeL.visible=true;
  var eyeR=mesh(G.headBall,mats.hair,"",eyes,0.15,0.02,0.3);
  eyeR.scale.set(0.1,0.13,0.08);eyeR.visible=true;
  var wet=group("kitWet",root);kit.kitWet=wet;
  [-1,1].forEach(function(side){
    for(var wj=0;wj<3;wj++){
      var strand=mesh(G.spike,mats.hair,"",wet,
        side*(0.3+wj*0.09),1.98-wj*0.16,0.3-wj*0.05);
      strand.rotation.x=Math.PI;strand.rotation.z=side*0.1;
      strand.scale.set(0.55,1.5-wj*0.25,0.4);strand.visible=true;}});
  [[-0.2,1.05],[0.16,0.9],[0.02,0.62]].forEach(function(st){
    var streak=mesh(G.plate,mats.skin,"",wet,st[0],st[1],0.4);
    streak.scale.set(0.16,1.15,0.05);streak.rotation.z=st[0]*0.4;
    streak.visible=true;});
  var duoExtra=group("kitDuoExtra",root);kit.kitDuoExtra=duoExtra;
  var xArm=mesh(G.limb,mats.skin,"",duoExtra,0.62,1.05,0.42);
  xArm.scale.set(1.5,0.72,1.5);xArm.rotation.z=0.85;
  xArm.rotation.x=-0.4;xArm.visible=true;
  var xHand=mesh(G.headBall,mats.skin,"",duoExtra,0.92,0.78,0.58);
  xHand.scale.set(0.42,0.62,0.42);xHand.visible=true;
  for(var xfi=-1;xfi<=2;xfi++){
    var xfin=mesh(G.limb,mats.skin,"",duoExtra,
      0.92+xfi*0.07,0.58,0.62);
    xfin.scale.set(0.55,0.3,0.55);
    xfin.rotation.z=xfi*0.22;xfin.visible=true;}
  var wallFace=group("kitWallFace",root);kit.kitWallFace=wallFace;
  [-1,1].forEach(function(side){
    var pit=mesh(G.headBall,mats.hair,"",wallFace,
      side*0.3,1.98,0.17);
    pit.scale.set(0.3,0.42,0.12);pit.visible=true;});
  var mouthCrack=mesh(G.plate,mats.hair,"kitWallMouth",wallFace,
    0.02,1.45,0.17);
  mouthCrack.scale.set(0.14,1.5,0.08);mouthCrack.rotation.z=0.08;
  mouthCrack.visible=true;kit.kitWallMouth=mouthCrack;
  /* tough: some ten people packed inside the wall, the
     human version of a hole full of maggots. Each one
     pushes out of a dark hole in the plaster -- head,
     hair, a shoulder or torso, one arm reaching --
     tilted at whatever angle they were stuffed in at,
     some sideways, one upside down. animateWallCrowd
     wriggles each on its own cycle. Kit geometry only,
     no new assets; hidden past LOD distance. */
  var wallCrowd=group("kitWallCrowd",root);
  kit.kitWallCrowd=wallCrowd;
  /* x, y, tilt, size, seed */
  [[-1.02,2.32,0.35,0.92,0.0],[-0.34,2.42,-0.5,1.0,1.7],
   [0.4,2.3,1.25,0.88,3.1],[1.08,2.38,-0.25,0.95,4.6],
   [-1.12,1.52,-1.35,0.9,2.3],[-0.4,1.58,0.15,1.02,5.4],
   [0.42,1.5,-0.7,0.94,0.9],[1.14,1.56,0.55,0.9,6.2],
   [-0.72,0.72,2.85,0.92,3.9],[0.05,0.66,-0.35,1.0,2.8],
   [0.82,0.74,0.9,0.88,5.9]].forEach(
    function(pp,pi){
      var person=new THREE.Group();
      person.position.set(pp[0],pp[1],0);
      person.rotation.z=pp[2];
      person.scale.set(pp[3],pp[3],pp[3]);
      person.userData.wallPerson=
        [pp[0],pp[1],pp[2],pp[3],pp[4]];
      wallCrowd.add(person);
      /* the hole they are stuffed into */
      var hole=mesh(G.headBall,mats.hair,"",person,
        0,-0.05,0.12);
      hole.scale.set(1.35,1.7,0.22);hole.visible=true;
      if(pi%4!==3){
        var torso=mesh(G.ball,pi%2?mats.dress:accent,"",
          person,0,-0.34,0.16);
        torso.scale.set(0.55,0.75,0.36);torso.visible=true;}
      var pHead=mesh(G.headBall,mats.skin,"",person,
        0,0.24,0.26);
      pHead.scale.set(0.8,0.98,0.74);pHead.visible=true;
      pHead.userData.wallHead=1;
      if(pi%5!==4){
        var pHair=mesh(G.cap,mats.hair,"",person,
          0,0.42,0.19);
        pHair.scale.set(0.85,0.66,0.8);pHair.visible=true;}
      var armSide=pi%2?1:-1;
      var pArm=mesh(G.limb,mats.skin,"",person,
        armSide*0.34,-0.02,0.34);
      pArm.scale.set(1.15,0.66,1.15);
      pArm.rotation.z=armSide*0.75;pArm.rotation.x=-0.55;
      pArm.visible=true;pArm.userData.wallArm=armSide;
      var pHand=mesh(G.headBall,mats.skin,"",person,
        armSide*0.58,0.2,0.52);
      pHand.scale.set(0.36,0.48,0.36);pHand.visible=true;
      pHand.userData.wallHand=armSide;});
  /* screamer: a swarm of small flies trailing her --
     three point layers (head / body / worm) jittered
     per frame, 38 points in 3 draw calls, no hit
     judgement, hidden at LOD distance. Positions are
     animated, so detail clones get their own geometry
     (see makeChallengeDetailSlot). */
  var flies=group("kitFlies",root);kit.kitFlies=flies;
  var flyMat=new THREE.PointsMaterial({color:0x191008,
    size:0.045,sizeAttenuation:true,transparent:true,
    opacity:0.92,depthWrite:false});
  [[16,1.85,2.65,0.4,0.85,0],[12,0.75,1.9,0.55,1.05,0],
   [10,0.12,0.85,0.45,1.0,-0.7]].forEach(function(fl,li){
    var pos=new Float32Array(fl[0]*3);
    for(var fi=0;fi<fl[0];fi++){
      var fa=fi*2.39996+li*1.7;
      var fr=fl[3]+((fi*37+li*11)%10)/10*(fl[4]-fl[3]);
      pos[fi*3]=Math.sin(fa)*fr;
      pos[fi*3+1]=fl[1]+((fi*53+li*7)%10)/10*(fl[2]-fl[1]);
      pos[fi*3+2]=Math.cos(fa)*fr+fl[5];}
    var fgeo=new THREE.BufferGeometry();
    fgeo.setAttribute("position",
      new THREE.BufferAttribute(pos,3));
    var pts=new THREE.Points(fgeo,flyMat);
    pts.frustumCulled=false;pts.visible=true;
    pts.userData.kindKit=1;
    pts.userData.flyBase=pos.slice();
    flies.add(pts);});
  /* something moving under the skin: two soft lumps
     that travel around the torso out of phase with
     each other, pushing the cloth out as they pass.
     Normal / still / swift / brute only; the wall is
     plaster and the god is serene. */
  var lump=group("kitLump",root);kit.kitLump=lump;
  [0,1].forEach(function(){
    var lm=mesh(G.ball,mats.dress,"",lump,0,1.25,0.3);
    lm.scale.set(0.42,0.55,0.42);lm.visible=true;});
  /* brute: every few seconds the pair sprays a pale
     fluid around itself -- pure disgust staging, no
     damage, 90 points in one draw call, hidden at
     LOD distance. Seeds are read-only and shared by
     clones; positions and material are per body. */
  var spray=group("kitSpray",root);kit.kitSpray=spray;
  var spraySeeds=[];
  for(var spi2=0;spi2<90;spi2++){
    var sa=spi2*2.39996;
    spraySeeds.push([Math.sin(sa),Math.cos(sa),
      0.55+((spi2*37)%10)/10*0.9,
      0.7+((spi2*53)%10)/10*1.1,
      ((spi2*29)%10)/10*0.25,
      0.95+((spi2*17)%10)/10*0.75]);}
  var sprayPos=new Float32Array(90*3);
  var sprayGeo=new THREE.BufferGeometry();
  sprayGeo.setAttribute("position",
    new THREE.BufferAttribute(sprayPos,3));
  var sprayPts=new THREE.Points(sprayGeo,
    new THREE.PointsMaterial({color:0xe9e5d6,size:0.055,
      sizeAttenuation:true,transparent:true,opacity:0,
      depthWrite:false}));
  sprayPts.frustumCulled=false;sprayPts.visible=true;
  sprayPts.userData.kindKit=1;
  sprayPts.userData.spraySeeds=spraySeeds;
  spray.add(sprayPts);
  /* normal: blood welling from the face and dripping,
     pota-pota -- dark streaks down the cheeks and
     chest, and 24 droplets that trickle, detach and
     fall. Pure staging, no damage, hidden at LOD
     distance. Seeds read-only; positions and material
     are per body (detail clones individualise Points). */
  var blood=group("kitBlood",root);kit.kitBlood=blood;
  var bloodSeeds=[];
  for(var bli=0;bli<24;bli++){
    bloodSeeds.push([(bli%3-1)*0.11+((bli*37)%10)/10*0.05-0.025,
      0.3+((bli*53)%10)/10*0.06,
      2.2+((bli*29)%10)/10*1.6,
      ((bli*41)%10)/10*3.8]);}
  var bloodPos=new Float32Array(24*3);
  var bloodGeo=new THREE.BufferGeometry();
  bloodGeo.setAttribute("position",
    new THREE.BufferAttribute(bloodPos,3));
  var bloodPts=new THREE.Points(bloodGeo,
    new THREE.PointsMaterial({color:0x7a1010,size:0.055,
      sizeAttenuation:true,transparent:true,opacity:0.95,
      depthWrite:false}));
  bloodPts.frustumCulled=false;bloodPts.visible=true;
  bloodPts.userData.kindKit=1;
  bloodPts.userData.bloodSeeds=bloodSeeds;
  blood.add(bloodPts);
  var bloodMat=new THREE.MeshLambertMaterial(
    {color:0x5c0e0e,emissive:0x1a0202});
  [[-0.12,2.02,0.31,0.5],[0.13,1.98,0.31,0.62],
   [0.01,1.55,0.4,1.0],[-0.17,1.35,0.38,0.8]].forEach(
    function(st2){
      var streak2=mesh(G.plate,bloodMat,"",blood,
        st2[0],st2[1],st2[2]);
      streak2.scale.set(0.07,st2[3],0.04);
      streak2.rotation.z=st2[0]*0.3;
      streak2.visible=true;});

  /* still: melted skin hanging off her -- long raw
     flaps and drips from the neck down the chest, and
     off both arms and hands, like flesh that has run
     and set. Three groups so the arm pieces follow
     the arms: kitMelt on the torso, kitMeltL/R on the
     shoulder pivots. Arm-local lengths are written
     against still's arm scale (left armLen 1.8, right
     armLenR 0.42), so the short right arm carries
     longer local flaps and still ends up shorter on
     screen. Pure staging, no damage; the LOD block
     hides all three past 34m. Reused kit geometry,
     one extra material per body, ~26 small meshes
     shown only on still bodies. */
  var meltMat=new THREE.MeshLambertMaterial(
    {color:0x9a7a68,emissive:0x2a0f0a});
  function meltFlap(parent,x,y,z,len,wid,seed){
    var flap=mesh(G.spike,meltMat,"",parent,x,y,z);
    flap.rotation.x=Math.PI;
    flap.scale.set(wid,len,wid*0.62);
    flap.visible=true;
    flap.userData.meltBase=[x,y,z,len,wid,seed];
    var tip=mesh(G.headBall,meltMat,"",parent,
      x,y-len*0.36,z);
    tip.scale.set(wid*0.85,wid*1.5,wid*0.6);
    tip.visible=true;
    tip.userData.meltTip=[x,y,z,len,wid,seed];
    return flap;}
  var melt=group("kitMelt",root);kit.kitMelt=melt;
  /* neck and chest: skin run down from the throat */
  meltFlap(melt,-0.17,1.78,0.3,1.05,0.34,0.7);
  meltFlap(melt,0.05,1.86,0.34,1.3,0.42,2.3);
  meltFlap(melt,0.24,1.72,0.28,0.8,0.3,4.1);
  meltFlap(melt,-0.3,1.62,0.2,0.62,0.26,5.6);
  meltFlap(melt,0.14,1.5,0.36,0.7,0.28,1.4);
  var meltL=group("kitMeltL",armL);kit.kitMeltL=meltL;
  meltFlap(meltL,0.04,-0.52,0.06,0.5,0.3,1.1);
  meltFlap(meltL,-0.05,-0.86,0.05,0.62,0.34,3.2);
  meltFlap(meltL,0.03,-1.18,0.05,0.55,0.3,5.0);
  meltFlap(meltL,-0.02,-1.42,0.04,0.42,0.26,0.3);
  var meltR=group("kitMeltR",armR);kit.kitMeltR=meltR;
  meltFlap(meltR,0.03,-0.7,0.06,1.15,0.42,2.0);
  meltFlap(meltR,-0.04,-1.05,0.05,1.35,0.46,4.4);
  meltFlap(meltR,0.02,-1.38,0.04,1.0,0.38,6.1);

  /* species ornaments: one shared set of silhouette pieces,
     shown per species (SPECIES_VIS) so all 35 species read
     differently without new geometry per species. All in
     the accent material, so the species colour carries. */
  var horns=group("kitHorns",head);kit.kitHorns=horns;
  [-1,1].forEach(function(side){
    var horn=mesh(G.spike,accent,"",horns,side*0.2,0.42,-0.04);
    horn.rotation.z=-side*0.55;horn.rotation.x=-0.18;
    horn.scale.set(1.15,1.5,1.15);horn.visible=true;});
  var crown=group("kitCrown",head);kit.kitCrown=crown;
  var crownRing=mesh(G.hug,accent,"",crown,0,0.44,-0.02);
  crownRing.scale.set(0.34,0.34,0.34);
  crownRing.rotation.x=Math.PI/2;crownRing.visible=true;
  for(var ci3=0;ci3<7;ci3++){
    var ca=ci3/7*Math.PI*2;
    var csp=mesh(G.spike,accent,"",crown,
      Math.cos(ca)*0.24,0.56,Math.sin(ca)*0.24-0.02);
    csp.scale.set(0.55,0.62,0.55);csp.visible=true;}
  var veil=mesh(G.curtain,accent,"kitVeil",head,0,-0.72,-0.16);
  veil.scale.set(1.5,1.25,1.05);veil.rotation.x=0.22;
  kit.kitVeil=veil;
  var beads=group("kitBeads",root);kit.kitBeads=beads;
  var beadRing=mesh(G.hug,accent,"",beads,0,1.86,0.02);
  beadRing.scale.set(0.42,0.42,0.55);
  beadRing.rotation.x=Math.PI/2-0.35;beadRing.visible=true;
  for(var bi=0;bi<9;bi++){
    var ba=(bi/8-0.5)*1.9;
    var bead=mesh(G.headBall,accent,"",beads,
      Math.sin(ba)*0.3,1.72-Math.cos(ba)*0.16,0.3);
    bead.scale.set(0.22,0.22,0.22);bead.visible=true;}
  var backSpikes=group("kitBackSpikes",root);
  kit.kitBackSpikes=backSpikes;
  for(var si2=0;si2<5;si2++){
    var bsp=mesh(G.spike,accent,"",backSpikes,
      (si2%2?0.16:-0.16)*(si2>0?1:0),2.0-si2*0.34,-0.42);
    bsp.rotation.x=-0.85;bsp.scale.set(1.1,1.25-si2*0.12,1.1);
    bsp.visible=true;}
  var tail=group("kitTail",root);kit.kitTail=tail;
  for(var ti=0;ti<5;ti++){
    var tseg=mesh(G.seg,accent,"",tail,
      Math.sin(ti*0.9)*0.14,0.42-ti*0.05,-0.55-ti*0.42);
    var ts=0.62-ti*0.09;
    tseg.scale.set(ts,ts*0.8,ts*1.25);tseg.visible=true;}
  var wreath=group("kitWreath",head);kit.kitWreath=wreath;
  var wreathRing=mesh(G.hug,accent,"",wreath,0,0.4,0.02);
  wreathRing.scale.set(0.38,0.38,0.38);
  wreathRing.rotation.x=Math.PI/2.3;wreathRing.rotation.z=0.24;
  wreathRing.visible=true;
  for(var wi2=0;wi2<8;wi2++){
    var wa=wi2/8*Math.PI*2;
    var bloom=mesh(G.headBall,accent,"",wreath,
      Math.cos(wa)*0.27,0.42+Math.sin(wa)*0.05,
      Math.sin(wa)*0.27+0.02);
    bloom.scale.set(0.3,0.24,0.3);bloom.visible=true;}
  var chains=group("kitChains",root);kit.kitChains=chains;
  [1.62,1.3,0.98].forEach(function(cy3,ci4){
    var chain=mesh(G.hug,accent,"",chains,0,cy3,0);
    chain.scale.set(0.52-ci4*0.05,0.52-ci4*0.05,0.78);
    chain.rotation.x=Math.PI/2+(ci4-1)*0.13;
    chain.rotation.z=(ci4-1)*0.2;chain.visible=true;});
  var orb=mesh(G.headBall,accent,"kitOrb",root,0.72,2.42,0.1);
  orb.scale.set(0.85,0.85,0.85);kit.kitOrb=orb;
  var banner=group("kitBanner",root);kit.kitBanner=banner;
  var pole=mesh(G.limb,accent,"",banner,0,2.2,-0.5);
  pole.scale.set(1.1,2.6,1.1);pole.visible=true;
  var cloth=mesh(G.plate,accent,"",banner,0,2.62,-0.52);
  cloth.scale.set(2.1,1.7,0.5);cloth.rotation.x=0.1;
  cloth.visible=true;
  var extraArms=group("kitExtraArms",root);
  kit.kitExtraArms=extraArms;
  [-1,1].forEach(function(side){
    var ea=mesh(G.slab,accent,"",extraArms,side*0.78,1.55,-0.18);
    ea.scale.set(0.62,1.15,0.62);
    ea.rotation.z=side*0.5;ea.rotation.x=0.24;ea.visible=true;
    var eh=mesh(G.headBall,mats.skin,"",extraArms,
      side*1.12,0.78,-0.02);
    eh.scale.set(0.55,0.8,0.55);eh.visible=true;});
  return kit;
}
/* dress one pooled or main body as a kind: every scale,
   offset and kit piece is set from the kind alone, so a
   body lent to the next ghost never keeps the last shape */
function applyKindShape(parts,kd){
  if(!parts||!kd)return;
  var kit=kd.kit||{};
  function show(name,on){
    var o=parts.kit&&parts.kit[name];
    if(o)o.visible=!!on;}
  show("kitSpikes",kd.form===3);show("kitCurtain",kd.form===4);
  show("kitCap",kd.form===1);show("kitArmor",kit.armor);
  show("kitWall",kit.wall);
  show("kitHump",kit.hump);show("kitWorm",kit.worm);
  show("kitBridge",kit.bridge);show("kitTwist",kit.twist);
  show("kitArch",kit.arch);show("kitSpine",kit.arch);
  show("kitDuo",kit.duo);
  show("kitPauldronL",kit.pauldron);
  show("kitPauldronR",kit.pauldron);
  show("kitSash",kit.sash);
  show("kitCluster",kit.cluster);show("kitEyes",kit.eyes);
  show("kitWet",kit.wet);show("kitDuoExtra",kit.duoExtra);
  show("kitWallFace",kit.wallFace);
  show("kitWallCrowd",kit.wallCrowd);
  show("kitFlies",kit.cluster);
  show("kitLump",kd.id==="normal"||kd.id==="still"||
    kd.id==="swift"||kd.id==="brute");
  show("kitSpray",kd.id==="brute");
  show("kitBlood",kd.id==="normal");
  show("kitMelt",kit.melt);show("kitMeltL",kit.melt);
  show("kitMeltR",kit.melt);
  show("kitHalo",kit.halo);show("kitWings",kit.wings);
  var orn=kd.ornaments||[];
  ["kitHorns","kitCrown","kitVeil","kitBeads","kitBackSpikes",
   "kitTail","kitWreath","kitChains","kitOrb","kitBanner",
   "kitExtraArms"].forEach(function(n){
    show(n,orn.indexOf(n)>=0);});
  /* god rank grade, same body size: halo grows, a second
     halo joins from rank 4, wings gain their second pair
     from rank 3 and spread wider as rank climbs. A god
     boss (no godForm) wears the top grade. */
  if(kit.halo){
    var gf=kd.godForm!=null?kd.godForm:4;
    var haloO=parts.kit&&parts.kit.kitHalo;
    if(haloO){var hs=0.38+gf*0.11;haloO.scale.set(hs,hs,hs);}
    show("kitHalo2",gf>=3);
    var wingsO=parts.kit&&parts.kit.kitWings;
    if(wingsO)wingsO.children.forEach(function(w,wi){
      w.visible=(wi%2===0)||gf>=2;
      var ws=0.72+gf*0.16;
      w.scale.set((wi%2?1.15:1.5)*ws,(wi%2?1.0:1.35)*ws,
        (wi%2?0.5:0.55)*ws);});
  } else show("kitHalo2",false);
  var sw=kd.shoulderW||1;
  if(parts.armL){
    parts.armL.visible=!kd.noArms;
    parts.armL.scale.set(kd.arm,kd.armLen||1,kd.arm);
    parts.armL.position.set(-0.405*sw,
      2.0+(kd.shoulderDropL||0),-0.012);}
  if(parts.armR){
    parts.armR.visible=!kd.noArms;
    var armR=kd.armR||kd.arm;
    parts.armR.scale.set(armR,kd.armLenR||kd.armLen||1,armR);
    parts.armR.position.set(0.385*sw,
      1.875+(kd.shoulderDropR||0),0.035);}
  if(parts.neck)parts.neck.position.set(
    0.05+(kd.neckSide||0),1.94+(kd.neckDrop||0),0.01);
  if(parts.head){
    parts.head.scale.set(kd.headX||kd.head,
      kd.headY||kd.head,kd.head);
    parts.head.position.set(0.045,0.46,0.025);}
  if(parts.hairBack)parts.hairBack.scale.set(
    kd.hairW||1,kd.hairLen||1,kd.hairW||1);
  var fh=kd.frontHair!=null?kd.frontHair:1;
  var fhW=0.68+0.32*fh;
  [parts.hairFrontL,parts.hairFrontR].forEach(function(hf,i){
    if(!hf)return;
    if(parts.lod){hf.scale.set(0.23*fhW,2.7*fh,0.42*fhW);
      hf.position.x=(i===0?-0.19:0.19);}
    else{hf.scale.set(fhW,fh,fhW);
      hf.position.x=(i===0?-0.11:0.11);}});
  if(parts.hairPivots)parts.hairPivots.forEach(function(pv){
    pv.scale.set(kd.hairClumpW||1,kd.hairClump||1,
      kd.hairClumpW||1);});
  if(parts.hem)parts.hem.scale.set(kd.hem||1,1,kd.hem||1);
  var dw=kd.dressW||1;
  if(parts.body){
    if(parts.lod)parts.body.scale.set(1.05*dw,1,0.88*dw);
    else parts.body.scale.set(dw,1,dw);}
  if(parts.rim)parts.rim.scale.set(1.032*dw,1.006,1.032*dw);
  if(parts.mouth){
    var mw=kd.mouthW||1,mm=kd.mouth||1;
    var sx=mw<=1?mw:mw*1.35/(kd.headX||kd.head||1);
    var sy=mm<=1?mm:mm*2.2/(kd.headY||kd.head||1);
    var mb=parts.mouth.userData&&parts.mouth.userData.mouthBase;
    if(mb)parts.mouth.scale.set(mb[0]*sx,mb[1]*sy,mb[2]);
    else parts.mouth.scale.set(sx,sy,1);}
}
function makeChallengeDetailSlot(){
  var obj=ghostGroup.clone(true);
  var drop=[],lights=[];
  obj.traverse(function(o){
    if(o.isLight)lights.push(o);
    if(o.isMesh){
      o.castShadow=false;
      var ud=o.userData||{},small=false;
      if(o.geometry){
        if(!o.geometry.boundingSphere)
          o.geometry.computeBoundingSphere();
        small=!!(o.geometry.boundingSphere&&
          o.geometry.boundingSphere.radius<0.17);
      }
      /* fingers, sockets, tendons, toes, mist and every second
         hair clump cannot be read at the distance these bodies
         are met; dropping them keeps a crowd drawable */
      if(!ud.kindKit&&(ud.ghostFx||small||
         (ud.hairClump!=null&&ud.hairClump%2===1)))drop.push(o);
    }
  });
  var hem=obj.getObjectByName("hem");
  if(hem)hem.children.slice().forEach(function(c){drop.push(c);});
  lights.forEach(function(l){if(l.parent)l.parent.remove(l);});
  /* animated point swarms (flies, spray) rewrite their
     positions and fade their material per body, so a
     detail clone must not share either with the main
     body it was cloned from */
  obj.traverse(function(o){
    if(o.isPoints){
      o.geometry=o.geometry.clone();
      o.material=o.material.clone();}});
  drop.forEach(function(o){if(o.parent)o.parent.remove(o);});
  /* own materials per pooled body, so a kind tint on this body
     never recolours the next ghost lent the same slot */
  var matMap={};
  obj.traverse(function(o){
    if(!o.isMesh||!o.material||Array.isArray(o.material))return;
    var m=o.material;
    if(!matMap[m.uuid]){
      var c=m.clone();
      if(m.onBeforeCompile)c.onBeforeCompile=m.onBeforeCompile;
      if(m.userData.mogoAmp){
        /* fresh mogo uniforms for this body: the copied
           onBeforeCompile closure points at the source
           material, so rebuild it on the clone */
        delete c.userData.mogoAmp;
        delete c.userData.mogoPhase;
        c.onBeforeCompile=m.userData.mogoPrev||undefined;
        addMogo(c);}
      if(m.customProgramCacheKey)
        c.customProgramCacheKey=m.customProgramCacheKey;
      matMap[m.uuid]=c;
    }
    o.material=matMap[m.uuid];
  });
  obj.rotation.order="YXZ";obj.visible=false;
  scene.add(obj);
  return {obj:obj,parts:challengePartsOf(obj),ghost:null,kind:"detail",
    tintMats:collectTintMats(obj),tintKind:null};
}
function makeChallengeLodSlot(){
  if(!challenge._lod){
    var pts=[[0.05,0.16],[0.58,0.2],[0.55,0.42],[0.44,0.8],
      [0.33,1.22],[0.31,1.46],[0.37,1.7],[0.33,1.9],[0.19,2.04],
      [0.07,2.1]].map(function(p){
        return new THREE.Vector2(p[0],p[1]);});
    var armGeo=new THREE.CylinderGeometry(0.078,0.13,1.18,6,1,true);
    armGeo.translate(0,-0.59,0);
    challenge._lod={
      dressGeo:new THREE.LatheGeometry(pts,10),
      hemGeo:new THREE.CylinderGeometry(0.52,0.64,0.42,10,1,true),
      skullGeo:new THREE.SphereGeometry(0.26,9,7),
      hairGeo:new THREE.SphereGeometry(0.34,9,7),
      armGeo:armGeo,
      handGeo:new THREE.SphereGeometry(0.07,6,5),
      shadowGeo:new THREE.PlaneGeometry(2.15,3.0),
      dressMat:(function(){var m=new THREE.MeshLambertMaterial({
          map:pbrTex("silk","diff",1,1),color:0xb5b1a6,
          emissive:0x080e14,side:THREE.DoubleSide});return m;})(),
      hairMat:new THREE.MeshLambertMaterial({map:TEX.hair(),
        color:0x7e8894,emissive:0x0c141e,emissiveIntensity:0.55}),
      skinMat:new THREE.MeshLambertMaterial({map:TEX.skin(),
        color:0x9d9a92,emissive:0x0a0b0d}),
      shadowMat:new THREE.MeshBasicMaterial({map:softDotTexture(),
        color:0x000000,transparent:true,opacity:0.62,
        depthWrite:false})};
  }
  var L=challenge._lod,obj=new THREE.Group();
  var dressMat=L.dressMat.clone();dressMat.userData.tintRole="dress";
  var hairMat=L.hairMat.clone();hairMat.userData.tintRole="hair";
  var skinMat=L.skinMat.clone();skinMat.userData.tintRole="skin";
  var lodMats={dressMat:dressMat,hairMat:hairMat,skinMat:skinMat};
  function add(geo,mat,x,y,z,parent){
    var m=new THREE.Mesh(geo,mat);
    m.position.set(x,y,z);(parent||obj).add(m);return m;
  }
  var dress=add(L.dressGeo,lodMats.dressMat,0,0,0);
  dress.name="body";
  dress.scale.set(1.05,1,0.88);
  var hem=add(L.hemGeo,lodMats.dressMat,0,0.36,0);hem.name="hem";
  var neck=new THREE.Group();neck.name="neck";
  neck.position.set(0.05,1.94,0.01);obj.add(neck);
  var head=new THREE.Group();head.name="head";
  head.position.set(0.045,0.46,0.025);neck.add(head);
  var skull=add(L.skullGeo,lodMats.skinMat,0,0.1,0,head);
  skull.scale.set(0.64,1.28,0.76);
  var lodNeck=add(new THREE.CylinderGeometry(0.055,0.085,0.5,8),
    lodMats.skinMat,0.01,0.22,0,neck);
  [-1,1].forEach(function(hs,hi){
    var hairFront=add(L.hairGeo,lodMats.hairMat,hs*0.19,-0.48,0.06,head);
    hairFront.name=hi===0?"hairFrontL":"hairFrontR";
    hairFront.scale.set(0.23,2.7,0.42);
    hairFront.rotation.z=hs*0.17;
  });
  var lodMouth=add(new THREE.SphereGeometry(0.045,10,8),
    new THREE.MeshBasicMaterial({color:0x04060a}),
    0,-0.2,0.23,head);
  lodMouth.name="mouth";lodMouth.scale.set(0.8,1.5,0.35);
  lodMouth.userData.mouthBase=[0.8,1.5,0.35];
  var hairBack=new THREE.Group();hairBack.name="hairBack";
  hairBack.position.set(0,0.3,-0.3);head.add(hairBack);
  var hairBackMesh=add(L.hairGeo,lodMats.hairMat,0,-0.85,0,hairBack);
  hairBackMesh.scale.set(0.88,2.9,0.54);
  var lodArms=[];
  [-1,1].forEach(function(side,idx){
    var arm=new THREE.Group();
    arm.name=idx===0?"armL":"armR";
    arm.position.set(side*0.4,idx===0?1.96:1.86,0.01);
    obj.add(arm);lodArms.push(arm);
    var sleeve=add(L.armGeo,lodMats.dressMat,side*0.05,-0.08,0,arm);
    sleeve.rotation.z=-side*0.08;
    var hand=add(L.handGeo,lodMats.skinMat,side*0.1,-1.24,0.02,arm);
    hand.scale.set(0.7,1.7,0.5);
  });
  var gshadow=add(L.shadowGeo,L.shadowMat,0.08,0.025,-0.22);
  gshadow.name="gshadow";gshadow.rotation.x=-Math.PI/2;
  gshadow.renderOrder=1;
  buildKindKit(obj,head,lodArms[0],lodArms[1],
    {dress:lodMats.dressMat,hair:lodMats.hairMat,
     skin:lodMats.skinMat});
  obj.rotation.order="YXZ";obj.visible=false;
  scene.add(obj);
  var lodParts=challengePartsOf(obj);lodParts.lod=true;
  return {obj:obj,parts:lodParts,ghost:null,kind:"lod",
    tintMats:collectTintMats(obj),tintKind:null};
}
function ensureChallengePools(){
  var qp=qualityProfile();
  var detailCap=Math.min(CHALLENGE_DETAIL_POOL,qp.detail);
  var lodCap=Math.min(CHALLENGE_LOD_POOL,qp.lod);
  while(challenge.detailPool.length<detailCap)
    challenge.detailPool.push(makeChallengeDetailSlot());
  while(challenge.lodPool.length<lodCap)
    challenge.lodPool.push(makeChallengeLodSlot());
}
function releaseChallengeRender(g){
  if(g.renderSlot){
    g.renderSlot.ghost=null;g.renderSlot.obj.visible=false;
  }
  g.renderSlot=null;g.renderKind=null;g.obj=null;g.parts=null;
}
function setChallengeRender(g,kind,slot){
  releaseChallengeRender(g);
  g.renderKind=kind;g.renderSlot=slot||null;
  g.obj=slot?slot.obj:ghostGroup;
  g.parts=slot?slot.parts:null;
  if(slot){
    slot.ghost=g;slot.obj.visible=true;
    slot.obj.scale.set(g.scaleX,g.scaleY,g.scaleX);
    var kd=kindOf(g);
    var tintKey=kd.name+"+"+powerRank(g)+"+"+(g.areaIdx==null?-1:g.areaIdx);
    if(slot.tintKind!==tintKey){
      applyKindTint(slot.tintMats,kd,powerRank(g),g.areaIdx);
      slot.tintKind=tintKey;}
    applyKindShape(slot.parts,g.isBoss&&g.bossKindId?
      CHALLENGE_KINDS[g.bossKindId]:kd);
    /* a pooled body starts where its ghost is, in a neutral
       pose: never at the origin, never still falling from
       the previous ghost it was lent to */
    slot.obj.position.set(g.x,groundHeightAt(g.x,g.z)+0.05,g.z);
    slot.obj.rotation.set(0.07,g.ry,0.05);
    if(slot.parts){
      if(slot.parts.armL)slot.parts.armL.rotation.set(-0.34,0,-0.19);
      if(slot.parts.armR)slot.parts.armR.rotation.set(-0.28,0,0.23);
      if(slot.parts.neck)slot.parts.neck.rotation.set(0,0,0.36);
      if(slot.parts.head)slot.parts.head.rotation.set(0.11,0,-0.13);
      if(slot.parts.hem)slot.parts.hem.rotation.set(0,0,0);
      if(slot.parts.hairBack)slot.parts.hairBack.rotation.set(0,0,0);
    }
  }
}
function freeChallengeSlot(pool){
  for(var i=0;i<pool.length;i++)
    if(!pool[i].ghost)return pool[i];
  return null;
}
/* nearest alive gets the full model; the next bodies inside
   ~40m get detail clones, the rest inside fog range get the
   silhouette. Assignment is sticky (hysteresis bands) so a
   body does not flicker between tiers as distances breathe. */
var _renderAssignAt=0,_renderAssignDirty=false;
function assignChallengeRender(force){
  var nowMs=(typeof performance!=="undefined"?
    performance.now():0);
  if(!force&&nowMs-_renderAssignAt<90){
    _renderAssignDirty=true;return;}
  _renderAssignAt=nowMs;_renderAssignDirty=false;
  assignChallengeRenderInner();
}
function assignChallengeRenderInner(){
  if(!challenge.active)return;
  ensureChallengePools();
  var cand=[];
  challenge.near35=0;challenge.near60=0;challenge.near90=0;
  challenge.ghosts.forEach(function(g){
    g.distNow=dist2d(g.x,g.z,player.x,player.z);
    if(!g.dead){
      if(g.distNow<35)challenge.near35++;
      if(g.distNow<60)challenge.near60++;
      if(g.distNow<90)challenge.near90++;
    }
    if((!g.dead||g.deadT>0)&&
       (g.distNow<84||g.isBoss))cand.push(g);
  });
  function kindBonus(g){
    return g.isBoss?30:(g.kind&&g.kind!=="normal"?14:0);}
  cand.sort(function(a,b){
    var ea=a.distNow+(a.dead?16:0)-(a.state==="chase"?5:0)-
      kindBonus(a);
    var eb=b.distNow+(b.dead?16:0)-(b.state==="chase"?5:0)-
      kindBonus(b);
    return ea-eb;
  });
  /* the full model is the truly nearest ghost: kind
     priority orders detail/LOD slots only, it must never
     put a far boss's body on a near ghost's position */
  var main=null;
  cand.forEach(function(g){
    if(!g.dead&&(!main||g.distNow<main.distNow))main=g;});
  challenge.nearestD=main?main.distNow:0;
  var qp=qualityProfile();
  challenge.ghosts.forEach(function(g){
    if(g.renderKind==="main"&&g!==main)releaseChallengeRender(g);
    else if(g.renderSlot&&
      ((g.dead&&g.deadT<=0)||
       (g.distNow>qp.lodDist+7+
         (g.kind&&g.kind!=="normal"?20:0)&&!g.isBoss)||
       (g.renderKind==="detail"&&
        g.distNow>(g.isBoss?80:
          g.kind&&g.kind!=="normal"?44:36))))
      releaseChallengeRender(g);
  });
  /* tier caps: if the setting was lowered mid-run, the farthest
     drawn bodies give their slots back first */
  ["detail","lod"].forEach(function(kind){
    var cap=kind==="detail"?qp.detail:qp.lod;
    var held=challenge.ghosts.filter(function(g){
      return g.renderKind===kind;})
      .sort(function(a,b){return a.distNow-b.distNow;});
    for(var hi=cap;hi<held.length;hi++)releaseChallengeRender(held[hi]);
  });
  if(main&&main.renderKind!=="main")
    setChallengeRender(main,"main",null);
  if(main){
    /* the full model wears the nearest ghost's kind: size,
       arm weight and tint, restored when the challenge ends */
    var mk=kindOf(main);
    ghostGroup.scale.set(main.scaleX,main.scaleY,main.scaleX);
    var mainKey=mk.id+"+"+mk.name+"+"+powerRank(main)+"+"+
      (main.areaIdx==null?-1:main.areaIdx);
    if(challenge.mainKind!==mainKey){
      challenge.mainKind=mainKey;
      if(!challenge.mainTintMats)
        challenge.mainTintMats=collectTintMats(ghostGroup);
      applyKindTint(challenge.mainTintMats,mk,powerRank(main),
        main.areaIdx);
      var bossFx=mk.bossKind?0xff3a26:areaColorHex(main.areaIdx);
      if(ghostParts.light)ghostParts.light.color.setHex(bossFx);
      if(ghostParts.aura)ghostParts.aura.material.color.setHex(
        mk.bossKind?0xd83a2a:bossFx);
      if(ghostParts.mistSkirt)
        ghostParts.mistSkirt.material.color.setHex(
          mk.bossKind?0xc8452e:bossFx);
      if(ghostParts.gpool)ghostParts.gpool.material.color.setHex(
        mk.bossKind?0xd84a34:bossFx);
      challenge.mainKindDef=mk;
    }
    applyKindShape(mainKindParts(),mk);
    challenge.mainGhost=main;
  }
  var detailAssigned=challenge.ghosts.filter(function(g){
    return g.renderKind==="detail";}).length;
  cand.forEach(function(g){
    if(g===main||g.renderKind==="detail"||
       g.distNow>(g.isBoss?72:
         g.kind&&g.kind!=="normal"?38:30))return;
    if(detailAssigned>=qp.detail&&g.distNow>=24&&
       !g.isBoss)return;
    var slot=detailAssigned<qp.detail?
      freeChallengeSlot(challenge.detailPool):null;
    if(!slot&&(g.distNow<24||g.isBoss)){
      var far=null;
      challenge.detailPool.forEach(function(sl){
        if(sl.ghost&&(!far||sl.ghost.distNow>far.distNow))
          far=sl.ghost;});
      if(far&&(g.isBoss||far.distNow>g.distNow+14)){
        releaseChallengeRender(far);
        slot=freeChallengeSlot(challenge.detailPool);
      }
    }
    if(slot){setChallengeRender(g,"detail",slot);
      if(detailAssigned<qp.detail)detailAssigned++;}
  });
  var lodAssigned=challenge.ghosts.filter(function(g){
    return g.renderKind==="lod";}).length;
  cand.forEach(function(g){
    if(g===main||g.renderKind||
       g.distNow>qp.lodDist+
         (g.kind&&g.kind!=="normal"?20:0))return;
    if(lodAssigned>=qp.lod&&g.distNow>=55)return;
    var slot=lodAssigned<qp.lod?
      freeChallengeSlot(challenge.lodPool):null;
    if(!slot&&g.distNow<55){
      var far=null;
      challenge.lodPool.forEach(function(sl){
        if(sl.ghost&&(!far||sl.ghost.distNow>far.distNow))
          far=sl.ghost;});
      if(far&&far.distNow>g.distNow+25){
        releaseChallengeRender(far);
        slot=freeChallengeSlot(challenge.lodPool);
      }
    }
    if(slot){setChallengeRender(g,"lod",slot);
      if(lodAssigned<qp.lod)lodAssigned++;}
  });
  challenge.detailCount=challenge.detailPool.filter(function(sl){
    return !!sl.ghost;}).length;
  challenge.lodCount=challenge.lodPool.filter(function(sl){
    return !!sl.ghost;}).length;
  challenge.renderT=qualityProfile().renderEvery||0.28;
}
function mainKindParts(){
  if(typeof ghostParts==="undefined"||!ghostParts.arms)
    return null;
  return {armL:ghostParts.arms[0].shoulder,
    armR:ghostParts.arms[1].shoulder,
    neck:ghostParts.neck,head:ghostParts.head,
    hem:ghostParts.hem,hairBack:ghostParts.hairBack,
    hairFrontL:ghostParts.hairFrontL,
    hairFrontR:ghostParts.hairFrontR,
    mouth:ghostParts.mouth,body:ghostParts.bodyMesh,
    rim:ghostParts.rimMesh,
    kit:ghostParts.kit||{},
    wormSegs:(ghostParts.kit&&ghostParts.kit.wormSegs)||[],
    bridgeLegs:(ghostParts.kit&&ghostParts.kit.bridgeLegs)||[],
    hairPivots:ghostParts.hairStrips.map(function(h){
      return h.pivot;})};
}
/* one patrol choice inside her own territory. She does not
   know where the player is: targets are hide spots, barriers
   and ground near her anchor, and she pauses to listen
   between them. Only a recent clue (sight or sound within
   the last minute) lets a rare choice lean roughly toward
   where the clue was, and never while the player is hidden
   or inside a barrier. */
function pickChallengeWanderTarget(g){
  /* the boss hunts the area, not one corner of it: most
     patrol choices walk her to ground 11-17m from the
     player (never onto her), so the encounter happens
     even if the player never follows the red pillar */
  /* she only comes looking once you are near the
     area's spec: a Lv1 visitor to area 1 meets the
     boss by walking to her, not by being hunted
     across the tunnel */
  var bossGate=Math.max(3,g.monsterLevel||1);
  if(g.isBoss&&challenge.areaMode&&!g.dead&&
     hero.level>=bossGate&&
     game.mode==="playing"&&Math.random()<0.6&&
     (!challenge.worldMode||
      areaAtPos(player.x,player.z)===g.areaIdx)){
    for(var bt=0;bt<20;bt++){
      var ba=rand(0,Math.PI*2),bd=rand(11,17);
      var bx2=clampBoundX(player.x+Math.cos(ba)*bd);
      var bz2=clampBoundZ(player.z+Math.sin(ba)*bd);
      if(pointBlocked(bx2,bz2,1.2,true))continue;
      if(!isReachableGround(bx2,bz2))continue;
      if(challenge.worldMode&&g.areaIdx>=0){
        var bc=clampToDistrict(g.areaIdx,bx2,bz2,3);
        bx2=bc.x;bz2=bc.z;}
      g.tx=bx2;g.tz=bz2;g.homeX=bx2;g.homeZ=bz2;
      g.wanderT=rand(12,20);g.wanderToward=true;
      g.path=null;g.pathDone=false;
      g.repathT=Math.min(g.repathT||0,0.4);
      return true;}}
  /* 10% of every random walk heads to the player's side:
     no clue needed, the field itself drifts toward you,
     and hiding does not break the drift. At 30% the arena's
     300 bodies arrived as one wave; 10% keeps the pressure
     without the flood. */
  var toward=Math.random()<0.1;
  challenge.wanderPicks=(challenge.wanderPicks||0)+1;
  challenge.wanderChoices++;
  if(toward)challenge.wanderTowardChoices++;
  g.wanderT=rand(16,28);
  g.wanderToward=toward;
  g.path=null;g.pathDone=false;g.repathT=Math.min(g.repathT||0,0.4);
  var dPlayer=dist2d(g.x,g.z,player.x,player.z);
  var homeX=g.homeX!=null?g.homeX:g.x,homeZ=g.homeZ!=null?g.homeZ:g.z;
  /* a small territory each: a hundred of her stay spread over
     the place instead of drifting into one crowd */
  var territory=(W&&W.town)?78:(W&&W.linked)?90:
    (g.isBoss?30:23);
  /* patrol anchors: the shadows and circles of her ground */
  var anchors=[];
  if(W){
    (W.hideZones||[]).forEach(function(hz){
      if(dist2d(hz.x,hz.z,homeX,homeZ)<territory)
        anchors.push({x:hz.hx,z:hz.hz});});
    (W.safeZones||[]).forEach(function(sz){
      if(dist2d(sz.x,sz.z,homeX,homeZ)<territory)
        anchors.push({x:sz.x,z:sz.z});});
    (W.ghostSpawns||[]).forEach(function(gs){
      if(dist2d(gs.x,gs.z,homeX,homeZ)<territory)
        anchors.push({x:gs.x,z:gs.z});});
  }
  for(var tries=0;tries<16;tries++){
    var x,z;
    if(toward){
      var ang=Math.atan2(player.x-g.x,player.z-g.z)+rand(-0.7,0.7);
      var step=clamp(dPlayer*rand(0.45,0.85),6,26);
      x=clampBoundX(g.x+Math.sin(ang)*step);
      z=clampBoundZ(g.z+Math.cos(ang)*step);
    }else if(anchors.length&&Math.random()<0.72){
      var a=anchors[(Math.random()*anchors.length)|0];
      var aa=rand(0,Math.PI*2),ad=rand(3.5,10);
      x=clampBoundX(a.x+Math.cos(aa)*ad);
      z=clampBoundZ(a.z+Math.sin(aa)*ad);
    }else{
      var ang2=rand(0,Math.PI*2),step2=rand(10,26);
      x=clampBoundX(g.x+Math.sin(ang2)*step2);
      z=clampBoundZ(g.z+Math.cos(ang2)*step2);
    }
    if(!toward&&dist2d(x,z,homeX,homeZ)>territory)continue;
    if(!isReachableGround(x,z))continue;
    /* a patrol never walks into the player by accident from
       far away; meeting her is the player's approach, or a clue */
    if(dPlayer>18&&dist2d(x,z,player.x,player.z)<11)continue;
    if(pointBlocked(x,z,0.8,true))continue;
    if(challenge.worldMode&&g.areaIdx>=0){
      var wc=clampToDistrict(g.areaIdx,x,z,2.5);
      x=wc.x;z=wc.z;
      if(pointBlocked(x,z,0.8,true))continue;}
    g.tx=x;g.tz=z;if(toward){g.homeX=x;g.homeZ=z;}return toward;
  }
  for(var ft=0;ft<24;ft++){
    var fx2=clampBoundX(homeX+rand(-16,16));
    var fz2=clampBoundZ(homeZ+rand(-16,16));
    if(challenge.worldMode&&g.areaIdx>=0){
      var wc2=clampToDistrict(g.areaIdx,fx2,fz2,2.5);
      fx2=wc2.x;fz2=wc2.z;}
    if(pointBlocked(fx2,fz2,0.8,true))continue;
    if(!isReachableGround(fx2,fz2))continue;
    g.tx=fx2;g.tz=fz2;return toward;
  }
  g.tx=homeX;g.tz=homeZ;
  if(pointBlocked(g.tx,g.tz,0.8,true)||
     !isReachableGround(g.tx,g.tz)){g.tx=g.x;g.tz=g.z;}
  return toward;
}
function challengeDistrict(x,z){
  var districts=(W&&W.districts)||[{name:"駅前",x:0,z:-76}];
  var best=districts[0],bestD=1e18;
  districts.forEach(function(d){
    var dd=dist2d(x,z,d.x,d.z);
    if(dd<bestD){bestD=dd;best=d;}
  });
  return best;
}
/* Reachable ground, flooded from where the player stands.
   Spawning used to sample the whole square and fall back to
   a fixed district point when a cell was walled, which in a
   narrow place like the tunnel piled most of the fifty
   inside cliff walls or outside the playable shape: the
   area looked empty because they were never in it. Every
   spawn, patrol target and barrier return now has to be on
   ground the player can actually walk to. */
function challengeReachableCells(){
  if(!navGrid||navForColliders!==W.colliders.length)
    buildNavGrid();
  var seen=new Uint8Array(NAV_NX*NAV_NZ);
  var start=navNearestFree(navIndex(player.x,player.z));
  var q=[start];seen[start]=1;
  for(var qi=0;qi<q.length;qi++){
    var cur=q[qi],cx=cur%NAV_NX,cz=(cur/NAV_NX)|0;
    var nb=[[1,0],[-1,0],[0,1],[0,-1]];
    for(var di=0;di<4;di++){
      var nx=cx+nb[di][0],nz=cz+nb[di][1];
      if(nx<0||nz<0||nx>=NAV_NX||nz>=NAV_NZ)continue;
      var ni=nz*NAV_NX+nx;
      if(seen[ni]||navGrid[ni])continue;
      if(W.mapRuntime&&!terrainStep(NAV_O+cx*NAV_STEP,NAV_O+cz*NAV_STEP,NAV_O+nx*NAV_STEP,NAV_O+nz*NAV_STEP,NAV_PAD))continue;
      seen[ni]=1;q.push(ni);
    }
  }
  challenge.reachableCells=seen;
  challenge.reachableFor=W.colliders.length;
  return seen;
}
function isReachableGround(x,z){
  var seen=challenge.reachableCells;
  if(!seen||!navGrid||
     challenge.reachableFor!==W.colliders.length)
    return !pointBlocked(x,z,0.38,true);
  var gx=clamp(Math.round((x-NAV_O)/NAV_STEP),0,NAV_NX-1);
  var gz=clamp(Math.round((z-NAV_O)/NAV_STEP),0,NAV_NZ-1);
  for(var dz=-1;dz<=1;dz++)for(var dx=-1;dx<=1;dx++){
    var nx=gx+dx,nz=gz+dz;
    if(nx<0||nz<0||nx>=NAV_NX||nz>=NAV_NZ)continue;
    if(seen[nz*NAV_NX+nx])return true;
  }
  return false;
}
function nearestReachableGround(x,z){
  var seen=challenge.reachableCells;
  if(!seen)return null;
  var gx=clamp(Math.round((x-NAV_O)/NAV_STEP),0,NAV_NX-1);
  var gz=clamp(Math.round((z-NAV_O)/NAV_STEP),0,NAV_NZ-1);
  for(var r=0;r<18;r++){
    var best=null,bestD=1e18;
    for(var dz=-r;dz<=r;dz++)for(var dx=-r;dx<=r;dx++){
      if(Math.max(Math.abs(dx),Math.abs(dz))!==r)continue;
      var nx=gx+dx,nz=gz+dz;
      if(nx<0||nz<0||nx>=NAV_NX||nz>=NAV_NZ)continue;
      if(!seen[nz*NAV_NX+nx])continue;
      var pt=navCellXY(nz*NAV_NX+nx);
      if(pointBlocked(pt.x,pt.z,0.55,true))continue;
      var dd=dist2d(pt.x,pt.z,x,z);
      if(dd<bestD){bestD=dd;best=pt;}
    }
    if(best)return best;
  }
  return null;
}
function challengeSpawnPoint(home,minPlayerDist){
  for(var i=0;i<64;i++){
    var a=rand(0,Math.PI*2),d=rand(4,44);
    var x=clampBoundX(home.x+Math.cos(a)*d);
    var z=clampBoundZ(home.z+Math.sin(a)*d);
    if(dist2d(x,z,player.x,player.z)<minPlayerDist)continue;
    if(pointBlocked(x,z,0.7,true))continue;
    if(!isReachableGround(x,z))continue;
    return {x:x,z:z};
  }
  return nearestReachableGround(home.x,home.z)||
    {x:player.x,z:player.z};
}
/* fifty of her inside the area, spread over the ground
   that is actually walkable: candidates come only from the
   reachable flood, a few are seeded in the near bands so
   the first minutes have encounters, the rest fill the
   place by grid cell and then by maximin distance. No
   point is ever inside a wall, in a sealed pocket, or
   outside the shape of the place. */
function challengeSpawnPoints(cfg,count){
  cfg=cfg||challengeDensity(challenge.density);
  var total=count||cfg.ghosts;
  var B=challengeBound();
  var minPlayer=(W&&W.town)?30:(W&&W.linked)?20:12;
  var seen=challengeReachableCells();
  var stride=NAV_NZ>170?2:1;
  var pool=[];
  for(var gz=0;gz<NAV_NZ;gz+=stride)
  for(var gx=0;gx<NAV_NX;gx+=stride){
    if(!seen[gz*NAV_NX+gx])continue;
    var c=navCellXY(gz*NAV_NX+gx);
    var x=c.x+rand(-0.6,0.6),z=c.z+rand(-0.6,0.6);
    if(Math.abs(x)>B||Math.abs(z)>B)continue;
    var pd=dist2d(x,z,player.x,player.z);
    if(pd<minPlayer)continue;
    if(pointBlocked(x,z,0.7,true))continue;
    pool.push({x:x,z:z,pd:pd,j:rand(0,2),used:false});
  }
  /* thin ground (a corridor, a maze): top the pool up by
     rejection sampling, still reachable-only */
  for(var t=0;t<6000&&pool.length<total*8;t++){
    var rx=rand(-B,B),rz=rand(-B,B);
    var rpd=dist2d(rx,rz,player.x,player.z);
    if(rpd<minPlayer)continue;
    if(pointBlocked(rx,rz,0.7,true))continue;
    if(!isReachableGround(rx,rz))continue;
    pool.push({x:rx,z:rz,pd:rpd,j:rand(0,2),used:false});
  }
  for(var si=pool.length-1;si>0;si--){
    var sj=(Math.random()*(si+1))|0,st=pool[si];
    pool[si]=pool[sj];pool[sj]=st;
  }
  var sep=(W&&W.town)?24:(W&&W.linked)?11:(B<45?5:total>120?4.5:total>60?5.5:8);
  var pts=[];
  function minDistToPts(c){
    var m=1e18;
    for(var i=0;i<pts.length;i++)
      m=Math.min(m,dist2d(c.x,c.z,pts[i].x,pts[i].z));
    return m;
  }
  function take(c){
    c.used=true;pts.push({x:c.x,z:c.z});
  }
  /* seed the near and middle bands: someone to meet soon,
     someone a little farther, never on top of the player */
  var bandScale=clamp(total/100,0.7,1.6);
  var bands=(W&&(W.town||W.linked))?
    [[minPlayer,minPlayer+24,Math.round(10*bandScale)],
     [minPlayer+24,minPlayer+60,Math.round(14*bandScale)]]:
    [[12,24,Math.round(14*bandScale)],
     [24,40,Math.round(18*bandScale)],
     [40,58,Math.round(16*bandScale)]];
  bands.forEach(function(band){
    var got=0;
    for(var i=0;i<pool.length&&got<band[2]&&
        pts.length<total;i++){
      var c=pool[i];
      if(c.used||c.pd<band[0]||c.pd>=band[1])continue;
      if(pts.length&&minDistToPts(c)<sep*0.85)continue;
      take(c);got++;
    }
  });
  /* one per grid cell of walkable ground, so the whole
     place is patrolled, not just the easy half */
  var cols=Math.max(2,Math.round(Math.sqrt(total*
    (W&&W.town?cfg.cols/cfg.rows:1))));
  var rows=Math.max(2,Math.ceil(total/cols));
  var cellW=2*B/cols,cellH=2*B/rows;
  var cells=[];
  for(var row=0;row<rows;row++)
  for(var col=0;col<cols;col++)cells.push([col,row]);
  for(var ci=cells.length-1;ci>0;ci--){
    var cj=(Math.random()*(ci+1))|0,ct=cells[ci];
    cells[ci]=cells[cj];cells[cj]=ct;
  }
  cells.forEach(function(cell){
    if(pts.length>=total)return;
    var x1=-B+cell[0]*cellW,x2=x1+cellW;
    var z1=-B+cell[1]*cellH,z2=z1+cellH;
    var best=null,bestScore=-1e18;
    for(var i=0;i<pool.length;i++){
      var c=pool[i];
      if(c.used||c.x<x1||c.x>=x2||c.z<z1||c.z>=z2)continue;
      var md=pts.length?minDistToPts(c):sep*2;
      if(md<sep*0.6)continue;
      var score=Math.min(md,sep*2.4)+c.j;
      if(score>bestScore){bestScore=score;best=c;}
    }
    if(best)take(best);
  });
  /* fill the remaining count into the largest gaps */
  while(pts.length<total){
    var best2=null,bestScore2=-1e18;
    for(var i2=0;i2<pool.length;i2++){
      var c2=pool[i2];
      if(c2.used)continue;
      var md2=pts.length?minDistToPts(c2):sep*2;
      var score2=Math.min(md2,sep*2.4)+c2.j-
        Math.abs(c2.pd-58)*0.004;
      if(score2>bestScore2){bestScore2=score2;best2=c2;}
    }
    if(!best2)break;
    take(best2);
  }
  /* last resort, still on reachable ground near a point
     already chosen: never a wall, never outside */
  var guard=0;
  while(pts.length<total&&guard++<400){
    var base=pts.length?pts[(Math.random()*pts.length)|0]:
      {x:player.x,z:player.z};
    var sp=challengeSpawnPoint(base,minPlayer);
    if(pts.some(function(q){
      return dist2d(q.x,q.z,sp.x,sp.z)<2.5;}))continue;
    pts.push(sp);
  }
  /* the count is never short: thin ground still gets the
     full fifty plus boss, on reachable ground, even if a
     few must share a neighbourhood */
  guard=0;
  while(pts.length<total&&guard++<2000){
    var base2=pts.length?pts[(Math.random()*pts.length)|0]:
      {x:player.x,z:player.z};
    pts.push(challengeSpawnPoint(base2,
      Math.min(minPlayer,10)));
  }
  challenge.spawnPoolSize=pool.length;
  return pts;
}
async function initChallenge(densityId,opts){
  opts=opts||{};
  if(challenge.active)endChallenge();
  var cfg=challengeDensity(densityId||selectedChallengeDensity);
  selectedChallengeDensity=cfg.id;
  challenge.density=cfg.id;challenge.densityLabel=cfg.label;
  challenge.areaMode=!!opts.areaMode;
  challenge.worldMode=!!opts.worldMode;
  challenge.areaIndex=opts.areaIndex||0;
  challenge.boss=null;challenge.bosses=[];
  /* the red boss is in her area on every entry, cleared
     or not: bossesDown only records the conquest for
     progression, it never empties the place */
  challenge.bossDown=false;
  challenge.bossKilledNow=false;
  challenge.bossNewClear=false;
  challenge.areaClearT=0;challenge.areaTransitioning=false;
  challenge.bossGaugeT=0;
  challenge.hiddenTime=0;challenge.strongKills=0;
  challenge.barrierCount=0;
  /* the town carries the full density; a stage carries what
     its ground can hold, story fewer still */
  var total=opts.ghostCount||cfg.ghosts;
  if(!opts.ghostCount&&W&&(W.town||W.linked)){
    total=cfg.ghosts;
  }else if(!opts.ghostCount&&!challenge.areaMode){
    total=cfg.areaGhosts;
  }
  /* an area holds 50 / 100 / 150 ordinary ghosts by the
     chosen density, plus the one red boss, from the
     first frame */
  if(challenge.areaMode)total=
    (challenge.areaIndex===ARENA_INDEX?ARENA_GHOSTS:cfg.areaGhosts)+1;
  /* the one world: every district carries its own
     50 / 100 / 150 ordinary ghosts plus its red boss;
     the arena alone is fixed at ARENA_GHOSTS plus its
     boss, density setting or not */
  var arenaGhosts=ARENA_GHOSTS+1;
  if(challenge.worldMode)
    total=cfg.areaGhosts*6+arenaGhosts+6;
  challenge.ghostTotal=total;
  /* Fallen enemies keep their slots. The
     density chosen at the title (50 / 100 / 150 an area,
     the arena fixed at 300) is the density all run
     long, and 少ない stays visibly emptier than 多い
     instead of every setting converging on the same cap
     within minutes. The cap is the opening count
     itself, kept as a guard. */
  challenge.ghostCap=total;
  challenge.baseGhostCount=total;
  challenge.scoreMul=challenge.areaMode?1:cfg.scoreMul;
  /* a fresh run starts at Lv1; between areas the hero, her
     life and score carry over. A retry restores the
     snapshot taken when the area began. */
  var snap=opts.restoreSnapshot||null;
  if(snap){
    hero.exact=snap.exact||null;
    hero.level=isFinite(snap.level)?
      Math.max(1,Math.floor(snap.level)):1;
    hero.xp=isFinite(snap.xp)?Math.max(0,snap.xp):0;
    challenge.lifeMax=heroLifeMax();
    challenge.life=Math.min(challenge.lifeMax,snap.life);
    challenge.bonusSec=snap.bonusSec;
    challenge.elapsedBase=snap.elapsedBase;
    weapon.kills=snap.kills;
    /* a retry restores the revives held when the area began */
    challenge.revivesLeft=snap.revivesLeft!=null?
      clamp(snap.revivesLeft,0,HERO_REVIVE_MAX):HERO_REVIVE_MAX;
    challenge.deaths=snap.deaths||0;
    if(snap.kindKills)
      challenge.kindKills=Object.assign({},snap.kindKills);
  }else if(opts.keepRun){
    /* moving between areas keeps the run's revives; only a
       fresh entry from the title/result refills them */
    if(opts.freshRevives){
      challenge.revivesLeft=HERO_REVIVE_MAX;
      challenge.deaths=0;
    }
    challenge.lifeMax=heroLifeMax();
    if(opts.areaMode){
      /* entering an area rests her: full life, fresh clock,
         hero level and kills carry wherever she goes */
      challenge.life=challenge.lifeMax;
      challenge.bonusSec=0;challenge.elapsedBase=0;
    }else{
      challenge.life=clamp(challenge.life,1,challenge.lifeMax);
      challenge.elapsedBase=(challenge.elapsedBase||0)+
        (opts.elapsedCarry||0);
    }
  }else{
    resetHero();
    challenge.life=challenge.lifeMax;
    challenge.bonusSec=0;challenge.elapsedBase=0;
    challenge.revivesLeft=HERO_REVIVE_MAX;
    challenge.deaths=0;
  }
  challenge.invulnT=0;
  challenge.hitsTaken=0;
  challenge.campHeat=0;challenge.campX=player.x;
  challenge.campZ=player.z;challenge.campT=0;
  challenge.campCallT=0;challenge.campCalls=0;
  challenge.hideT=0;challenge.cueCount=0;
  challenge.killClock=0;challenge.killStreak=0;
  challenge.lastKillClock=-99;
  game.currentSafe=null;
  challenge.ghosts=[];challenge.score=challengeScoreNow();
  challenge.weaponTime=0;
  clearHealDrops();challenge.dropsSpawned=0;
  challenge.dropsPicked=0;
  challenge.safeTimer=rand(6,14);challenge.safeLife=0;
  challenge.safeStepped=false;challenge.noiseEvents=0;
  challenge.gathered=0;challenge.wanderChoices=0;
  challenge.wanderTowardChoices=0;
  challenge.pathCalls=0;challenge.pathExpanded=0;
  challenge.pathFallbacks=0;challenge.pathTokens=4;
  challenge.screams=0;challenge.gaugeShows=0;challenge.stuckEvents=0;
  challenge.mainKind=null;challenge.mainTintMats=null;
  challenge.active=true;
  document.body.classList.add("challenge");
  resetWeapon(!!opts.keepRun||!!snap);
  updateKillTally();
  if(challenge.areaMode&&!snap)
    challenge.areaSnapshot={level:hero.level,xp:hero.xp,exact:hero.exact,
      life:Math.min(challenge.life,heroLifeMaxNormal()),
      bonusSec:challenge.bonusSec||0,
      elapsedBase:challenge.elapsedBase||0,
      kills:weapon.kills,
      revivesLeft:challenge.revivesLeft,
      deaths:challenge.deaths||0,
      kindKills:Object.assign({},challenge.kindKills||{})};
  if(snap)challenge.areaSnapshot=snap;
  resetChallengeGear();
  await phase(53,"怪異");
  const profile=qualityProfile();
  while(challenge.detailPool.length<Math.min(CHALLENGE_DETAIL_POOL,profile.detail)){
    challenge.detailPool.push(makeChallengeDetailSlot());await nextPaint()
  }
  while(challenge.lodPool.length<Math.min(CHALLENGE_LOD_POOL,profile.lod)){
    challenge.lodPool.push(makeChallengeLodSlot());if(challenge.lodPool.length%8===0)await nextPaint()
  }
  await phase(58,"経路");updateLifeUI();
  buildNavGrid();
  var pts,kinds;
  if(challenge.worldMode){
    /* spawn inside each district on reachable ground,
       spread by separation; the boss holds a short walk
       from the district heart (area 1: about 34m from the
       start corner, on the red pillar and the map, past
       her own sight so the opening is not an ambush).
       No ordinary ghost opens within 24m of the player:
       the first seconds are for looking, not fleeing. */
    pts=[];kinds=[];
    var seenCells=challengeReachableCells();
    for(var wd=0;wd<=6;wd++){await phase(59+wd,"配置");
      var wr=districtRect(wd);
      var pool=[];
      for(var gz=0;gz<NAV_NZ;gz++)
      for(var gx=0;gx<NAV_NX;gx++){
        if(!seenCells[gz*NAV_NX+gx])continue;
        var cc=navCellXY(gz*NAV_NX+gx);
        if(areaAtPos(cc.x,cc.z)!==wd)continue;
        var cr=Math.sqrt(cc.x*cc.x+cc.z*cc.z);
        if(wd===ARENA_INDEX?cr>ARENA_R-4:
           cr<ARENA_R+4||cr>WORLD_R-4)continue;
        var px=cc.x+rand(-0.6,0.6),pz=cc.z+rand(-0.6,0.6);
        if(dist2d(px,pz,player.x,player.z)<24)continue;
        if(pointBlocked(px,pz,0.7,true))continue;
        pool.push({x:px,z:pz,area:wd});
      }
      for(var sh=pool.length-1;sh>0;sh--){
        var sj=(Math.random()*(sh+1))|0;
        var stmp=pool[sh];pool[sh]=pool[sj];pool[sj]=stmp;}
      var taken=[];
      var want=population(cfg.areaGhosts,wd);
      for(var sepTry=0;sepTry<3&&taken.length<want;sepTry++){
        var sep=sepTry===0?6.2:sepTry===1?4.2:2.6;
        for(var pi2=0;pi2<pool.length&&
            taken.length<want;pi2++){
          var cand=pool[pi2],ok=true;
          for(var ti2=0;ti2<taken.length;ti2++){
            var ddx=cand.x-taken[ti2].x,
              ddz=cand.z-taken[ti2].z;
            if(ddx*ddx+ddz*ddz<sep*sep){ok=false;break;}}
          if(ok)taken.push(cand);
        }
      }
      while(taken.length<want&&pool.length)
        taken.push(pool[(Math.random()*pool.length)|0]);
      var dk=wd===ARENA_INDEX?arenaKindQuota(want):
        challengeKindQuota(want,STAGE_ORDER[wd]);
      taken.forEach(function(pt,idx2){
        pts.push(pt);kinds.push(dk[idx2]||"normal");});
      if(wd===ARENA_INDEX){
        /* anything may come to the arena, a boss too:
           one giant, her kind rotating each cycle */
        pts.push({x:0,z:0,area:ARENA_INDEX});
        kinds.push("areaBoss");
        continue;
      }
      /* the red boss of this district */
      var bossHome=sectorPoint(wd,116);
      var bossPt=null;
      for(var bt2=0;bt2<60&&!bossPt;bt2++){
        var ba2=rand(0,Math.PI*2),bd2=bt2<8?0:rand(2,14);
        var bx3=bossHome.x+Math.cos(ba2)*bd2,
          bz3=bossHome.z+Math.sin(ba2)*bd2;
        var cl=clampToDistrict(wd,bx3,bz3,5);
        if(pointBlocked(cl.x,cl.z,1.2,true))continue;
        if(!isReachableGround(cl.x,cl.z))continue;
        bossPt={x:cl.x,z:cl.z,area:wd};}
      if(!bossPt)bossPt={x:wr.cx,z:wr.cz,area:wd};
      pts.push(bossPt);kinds.push("areaBoss");
    }
    total=pts.length;
  }else{
    pts=challengeSpawnPoints(cfg,total);
    kinds=challenge.areaMode?
      challengeKindQuota(total-1).concat(["areaBoss"]):
      challengeKindQuota(total);
  }
  if(challenge.areaMode&&!challenge.worldMode){
    /* the boss holds ground a short walk in: near enough
       to be found and seen on the map at once, far enough
       that the opening is not an ambush. She used to take
       the farthest point of the place, often past the fog
       and off the map window, so she read as absent. */
    var bossI=0,bossScore=1e18;
    pts.forEach(function(pt,pi){
      var pd=dist2d(pt.x,pt.z,player.x,player.z);
      var score=Math.abs(pd-27)+
        (pd<19?(19-pd)*4:0)+(pd>36?(pd-36)*3:0)+
        (hasLOS(player.x,player.z,pt.x,pt.z)?0:26);
      if(score<bossScore){bossScore=score;bossI=pi;}});
    var bossPt=pts[bossI];pts[bossI]=pts[total-1];
    pts[total-1]=bossPt;
  }
  /* the strong ones never open near the player: swap any that
     landed close with a normal ghost far away */
  for(var si=0;si<total&&!challenge.worldMode;si++){
    if(kinds[si]==="areaBoss")continue;
    if(!CHALLENGE_KINDS[kinds[si]].strong)continue;
    var strongFar=W&&W.town?85:challengeBound()*0.8;
    if(dist2d(pts[si].x,pts[si].z,player.x,player.z)>=strongFar)
      continue;
    for(var sj=total-1;sj>=0;sj--){
      if(kinds[sj]!=="normal")continue;
      if(dist2d(pts[sj].x,pts[sj].z,player.x,player.z)<
         strongFar*1.2)continue;
      var tmp=kinds[si];kinds[si]=kinds[sj];kinds[sj]=tmp;break;
    }
  }
  if(kinds[0]!=="normal"){
    for(var ki2=1;ki2<total;ki2++)
      if(kinds[ki2]==="normal"){
        var kt=kinds[0];kinds[0]=kinds[ki2];kinds[ki2]=kt;break;}
  }
  if(false){
    ["swift","still","screamer","brute","tough"].forEach(
      function(wantKind){
        var nearI=-1,nearScore=1e18,donorI=-1,donorD=-1;
        for(var vi=1;vi<total;vi++){
          if(kinds[vi]==="areaBoss")continue;
          var vd=dist2d(pts[vi].x,pts[vi].z,
            player.x,player.z);
          if(kinds[vi]===wantKind&&vd>=24&&vd<=62)
            {nearI=-2;break;}
          if(kinds[vi]==="normal"&&vd>=28&&vd<=58){
            var vScore=Math.abs(vd-42);
            if(vScore<nearScore){nearScore=vScore;nearI=vi;}
          }
          if(kinds[vi]===wantKind&&vd>donorD){
            donorD=vd;donorI=vi;}
        }
        if(nearI>=0&&donorI>=0){
          kinds[donorI]="normal";kinds[nearI]=wantKind;}
      });
  }
  for(var i=0;i<total;i++){if(i%80===0)await phase(66+Math.floor(9*i/total),"敵の準備");
    var sp=pts[i];
    var home=(W&&(W.town||W.linked))?challengeDistrict(sp.x,sp.z):
      {x:sp.x,z:sp.z,name:sp.area===ARENA_INDEX?
        "乱戦場":sp.area!=null?
        MAPS[STAGE_ORDER[sp.area]].name:
        (MAPS[game.mapKey]||{}).name||""};
    var gt=kinds[i]==="areaBoss"?ghostTypeById("boss"):
      GHOST_TYPES[i%9];
    var gs=0.95+((i*37)%10)*0.011;
    var g={gt:gt,obj:null,parts:null,renderKind:null,renderSlot:null,
      x:sp.x,z:sp.z,ry:rand(0,6.28),homeX:home.x,homeZ:home.z,
      district:home.name,state:"wander",awareness:0,
      tx:sp.x,tz:sp.z,lastX:sp.x,lastZ:sp.z,lastAgo:99,
      clueAgo:99,seesNow:false,phase:rand(0,6),stepT:rand(0,1),
      hp:7,maxHp:7,dead:false,deadT:0,respawnT:0,staggerT:0,
      powerMul:1,respawnCount:0,
      wanderT:rand(10,24),wanderToward:false,speedNow:0,
      patrolPauseT:rand(0,1.2),cueT:rand(2,10),flankT:0,
      flankSide:i%2?1:-1,searchQueue:null,searchBuilt:false,
      searchPauseT:0,hideCheckT:0,
      stuckT:0,stuckX:sp.x,stuckZ:sp.z,sizeVar:gs,
      scaleX:gs,scaleY:gs*(0.98+((i*53)%7)*0.012),
      distNow:dist2d(sp.x,sp.z,player.x,player.z),index:i,
      areaIdx:sp.area!=null?sp.area:-1};
    if(g.areaIdx===ARENA_INDEX&&kinds[i]!=='areaBoss'){
      g.profile=HuntRules.trainingProfile(g.index,challenge.bossCycle);
      applyKindToGhost(g,g.profile.family);
    }else applyKindToGhost(g,kinds[i]);
    if(g.isBoss){g.bossHomeX=g.x;g.bossHomeZ=g.z;
      challenge.bosses.push(g);
      if(g.areaIdx===(challenge.areaIndex||0))
        challenge.boss=g;}
    challenge.ghosts.push(g);
    pickChallengeWanderTarget(g);
  }
  game.ghostCount=challenge.ghosts.length;
  /* the opening: empty ground ahead. If the far street is
     open, one of her crosses it at the edge of sight, past
     hearing and past any fair chase — a rumour to walk
     toward or away from, never an ambush. */
  var staged=challenge.ghosts.find(g=>g.areaIdx===0&&g.kind==="normal")||challenge.ghosts[0];
  if(staged){
    var sfx=-Math.sin(player.yaw),sfz=-Math.cos(player.yaw);
    var srx=-sfz,srz=sfx;
    var sd=challenge.worldMode?9:
      clamp(challengeBound()*0.62,36,52);
    var tries=[[sd,-.35],[sd,-4.5],[sd,4.5],[sd+2,0],[sd+4,-6],
      [sd-2,-5],[sd+4,6]];
    for(var ti=0;ti<tries.length;ti++){
      var sx=player.x+sfx*tries[ti][0]+srx*tries[ti][1];
      var sz=player.z+sfz*tries[ti][0]+srz*tries[ti][1];
      if(pointBlocked(sx,sz,0.8,true))continue;
      if(!isReachableGround(sx,sz))continue;
      if(!hasLOS(player.x,player.z,sx,sz))continue;
      staged.x=sx;staged.z=sz;
      staged.ry=Math.atan2(srx*(tries[ti][1]<=0?1:-1),
        srz*(tries[ti][1]<=0?1:-1));
      staged.tx=sx+srx*(tries[ti][1]<=0?16:-16);
      staged.tz=sz+srz*(tries[ti][1]<=0?16:-16);
      staged.wanderT=20;staged.homeX=sx;staged.homeZ=sz;
      staged.lastX=sx;staged.lastZ=sz;staged.awareness=0;
      staged.state="wander";staged.ry=.25;staged.atGate=true;
      ghost.x=sx;ghost.z=sz;ghost.ry=staged.ry;
      break;
    }
  }
  hunt.world=challenge.ghosts;hunt.seeds=hunt.world.map(g=>({...g}));hunt.loaded=1;selectRoster(0);assignChallengeRender();
  if(challenge.areaMode&&!challenge.worldMode){
    buildAreaBoundaryMarkers();
    showAreaBanner(challenge.areaIndex||0);
    ensureHudVisible();updateKillTally();drawMinimap();
    updateAreaOverview();
    /* name the boss once, just after the area banner,
       so nobody can finish an area unsure she exists */
    var entryArea=challenge.areaIndex||0;
    setTimeout(function(){
      
      if(challenge.active&&challenge.areaMode&&
         (challenge.areaIndex||0)===entryArea&&
         challenge.boss&&!challenge.boss.dead&&
         !challenge.boss.bossSeen&&game.mode==="playing")
        showBossBanner("地図の赤い点の先にいる");
    },1500);
  }
  if(challenge.worldMode){
    showAreaBanner(0);
    ensureHudVisible();updateKillTally();drawMinimap();
    updateAreaOverview();
    setTimeout(function(){
      
      if(challenge.active&&challenge.worldMode&&
         game.mode==="playing")
        showBossBanner("地図の赤い点の先にいる");
    },1500);
  }
}
function clearHealDrops(){
  (challenge.drops||[]).forEach(function(dr){
    if(dr.obj&&dr.obj.parent)dr.obj.parent.remove(dr.obj);});
  challenge.drops=[];
}
// Town supplies remain healing only. Each enemy drop rolls once for its type.
const BOONS=[
 {key:'ferocity',name:'烈火',mark:'焔',stat:'攻撃力',desc:'本人・式神・分身・砲台の攻撃 ×1.03',color:0xef9476},
 {key:'blood',name:'血潮',mark:'滴',stat:'撃破時回復',desc:'最大HPの1%を加算',color:0x74ddd3},
 {key:'armor',name:'金剛',mark:'盾',stat:'被ダメージ',desc:'本人・式神の被ダメージ ×0.97',color:0xf4cc76},
 {key:'haste',name:'疾風',mark:'風',stat:'移動速度',desc:'本人・式神の移動速度 ×1.03',color:0x87bdf5},
 {key:'cooldown',name:'時縮',mark:'刻',stat:'再使用時間',desc:'式神・榴弾 ×0.97',color:0xd6afff}
];
const SUPPLY_STYLE={heal:{glow:0x9fe8b4,ring:0xa8e6bc}};
for(const b of BOONS)SUPPLY_STYLE[b.key]={glow:b.color,ring:b.color};
/* Haste never drops: speed is chosen only from the story
   boss reward. Drops and the arena boss reward draw from
   the other four, keeping the boon total unchanged
   (god 50% = 4 x 12.5%, anyone else 1% = 4 x 0.25%). */
const DROP_BOONS=BOONS.filter(b=>b.key!=='haste');
function boonTotal(key){
 const count=hunt[key],reduced=key==='armor'||key==='cooldown';
 const value=key==='blood'?count:100*(reduced?1-.97**count:1.03**count-1);
 if(reduced&&value>=99.995)return '−99.99%超';
 return (count?(reduced?'−':'＋'):'')+(value>=100000?value.toExponential(2):Number(value.toFixed(2)))+'%';
}
function abilityCooldown(seconds){return seconds*.97**(hunt?.cooldown||0)}
function grantBoon(key){
 hunt[key]++;
 if(key!=='cooldown')return;
 // Shorten the remaining portion once, including inactive jobs' running timers.
 _shikiSummonCd*=.97;
 if(weapon.bombCd>0)weapon.bombCd*=.97;
 for(const [job,saved] of Object.entries(hunt.jobTimers||{})){
   if(job===selectedHero)continue;
   const elapsed=game.elapsed-saved.at;
   for(const k of ['bomb','summon'])if(saved[k]>elapsed)saved[k]-=.03*(saved[k]-elapsed);
 }
 updateWeaponUI();
}
const dropMaterials=new Map();
var _dropAssets=null;
function spawnSupplyDrop(x,z,type){
  type=SUPPLY_STYLE[type]?type:"heal";
  var st=SUPPLY_STYLE[type];
  /* shared geometry/material and a hard cap: a barrier
     camp used to mint a new mesh, material and sprite
     per kill, hundreds deep, none ever disposed */
  if(!challenge.drops)challenge.drops=[];
  while(challenge.drops.length>=48){
    var old=challenge.drops.shift();
    if(old.obj&&old.obj.parent)old.obj.parent.remove(old.obj);
  }
  if(!_dropAssets){
    _dropAssets={
      vGeo:new THREE.BoxGeometry(0.13,0.42,0.13),
      hGeo:new THREE.BoxGeometry(0.42,0.13,0.13),
      mat:new THREE.MeshStandardMaterial({color:0xd8f2dc,
        emissive:0x7fd79a,emissiveIntensity:1.5,
        roughness:0.35}),
      ringGeo:new THREE.TorusGeometry(0.36,0.025,6,24),
      gem:new THREE.OctahedronGeometry(.265)};
  }
  if(!dropMaterials.has(type)){
    dropMaterials.set(type,{
      gemMat:new THREE.MeshStandardMaterial({color:st.glow,emissive:st.glow,emissiveIntensity:.52,roughness:.32}),
      ringMat:new THREE.MeshBasicMaterial({color:st.ring,
        transparent:true,opacity:0.75,depthWrite:false,
        blending:THREE.AdditiveBlending}),
      glowMat:new THREE.SpriteMaterial({
        map:softDotTexture(),color:st.glow,transparent:true,
        opacity:0.5,depthWrite:false,
        blending:THREE.AdditiveBlending})});
  }
  const mats=dropMaterials.get(type);
  var grp=new THREE.Group();
  if(type!=="heal"){
    const gem=new THREE.Mesh(_dropAssets.gem,mats.gemMat);
    gem.scale.set(.82,1.38,.82);gem.position.y=.55;grp.add(gem);
  }else{
    var v=new THREE.Mesh(_dropAssets.vGeo,_dropAssets.mat);
    v.position.y=0.55;grp.add(v);
    var h=new THREE.Mesh(_dropAssets.hGeo,_dropAssets.mat);
    h.position.y=0.55;grp.add(h);
  }
  var ring=new THREE.Mesh(_dropAssets.ringGeo,
    mats.ringMat);
  ring.rotation.x=Math.PI/2;ring.position.y=0.06;grp.add(ring);
  var glow=new THREE.Sprite(mats.glowMat);
  glow.scale.set(1.5,1.5,1);glow.position.y=0.55;grp.add(glow);
  grp.position.set(x,0,z);
  scene.add(grp);
  challenge.drops.push({x:x,z:z,type:type,obj:grp,ring:ring,
    t:rand(0,6),life:type==="heal"?30:60});
  challenge.dropsSpawned++;
}
function spawnEnemyDrop(x,z,god){
  /* a god always drops: half heal, half a boon (12.5%
     each of the four that drop; haste is not among them).
     Anyone else's drop is 99% heal, 1% boon (0.25% each).
     A boon is taken automatically the moment it drops;
     healing lies on the ground for the hero alone and
     vanishes after 30 seconds. */
  const roll=Math.random(),heal=god?0.5:0.99;
  if(roll<heal){spawnSupplyDrop(x,z,'heal');return;}
  const key=DROP_BOONS[Math.min(DROP_BOONS.length-1,
    Math.floor((roll-heal)/((1-heal)/DROP_BOONS.length)))].key;
  takeSupply(key);
  challenge.dropsPicked++;
  sndChime();
  spawnHitBurst(x,0.7,z,14);
}
function supplyWanted(type){
  return type!=='heal'||challenge.life<challenge.lifeMax;
}
function takeSupply(type){
  if(type!=='heal'){
    const boon=BOONS.find(b=>b.key===type);
    grantBoon(type);
    notifyHunt(boon.name+' ＋1　'+boon.stat+' '+boonTotal(type),1.7);
    return;
  }
  challenge.life=Math.min(challenge.lifeMax,challenge.life+Math.round(challenge.lifeMax*.25));
  updateLifeUI();
  updateWeaponUI();
}
function updateHealDrops(dt){
  if(!challenge.drops||!challenge.drops.length)return;
  for(var i=challenge.drops.length-1;i>=0;i--){
    var dr=challenge.drops[i];
    dr.t+=dt;dr.life-=dt;
    dr.obj.visible=dr.life>5||Math.floor(dr.t*6)%2===0;
    dr.obj.position.y=groundHeightAt(dr.x,dr.z)+0.12+Math.sin(dr.t*2.6)*0.09;
    dr.obj.rotation.y=dr.t*1.8;
    var rs=1+Math.sin(dr.t*3.4)*0.16;
    dr.ring.scale.set(rs,rs,1);
    var gone=dr.life<=0;
    if(!gone&&game.mode==="playing"&&
       supplyWanted(dr.type||"heal")&&
       (!player.hiddenMode&&
         dist2d(player.x,player.z,dr.x,dr.z)<1.8)){
      takeSupply(dr.type||"heal");
      challenge.dropsPicked++;
      sndChime();
      spawnHitBurst(dr.x,0.7,dr.z,14);
      gone=true;
    }
    if(gone){
      if(dr.obj.parent)dr.obj.parent.remove(dr.obj);
      challenge.drops.splice(i,1);
    }
  }
}
function endChallenge(){
  clearHealDrops();clearHpGauges();
  clearChallengeGear();
  /* the named ghost gets her own body back, untinted */
  if(challenge.mainTintMats)resetKindTint(challenge.mainTintMats);
  challenge.mainTintMats=null;challenge.mainKind=null;
  challenge.mainGhost=null;challenge.nearestKind=null;
  if(typeof ghostParts!=="undefined"&&ghostParts.arms)
    ghostParts.arms.forEach(function(arm){
      arm.shoulder.scale.x=1;arm.shoulder.scale.z=1;});
  if(typeof applyGhostType==="function"&&
     typeof game!=="undefined"&&game.ghostType)
    applyGhostType(game.ghostType);
  challenge.ghosts.forEach(function(g){releaseChallengeRender(g);});
  challenge.detailPool.concat(challenge.lodPool).forEach(
    function(sl){sl.ghost=null;sl.obj.visible=false;});
  challenge.ghosts=[];challenge.active=false;challenge.invulnT=0;
  challenge.detailCount=0;challenge.lodCount=0;
  document.body.classList.remove("challenge");
  if(typeof weaponGroup!=="undefined")weaponGroup.visible=false;
  if(typeof hideMarker!=="undefined"&&hideMarker)
    hideMarker.visible=false;
}
/* Staying in one pocket and attacking from it is never the
   safe line. Attacks, kills and stillness heat the ground,
   fastest with a wall at your back; moving well away cools
   it. Heat does not summon a crowd and does not make her
   faster: the nearest one or two come around the sides and
   behind instead of into the blade, a screamer calls, and
   the strong throw orbs. No caption explains this; feet,
   bodies and orbs do. */
function playerWallInfo(){
  var yaw=camYawNow();
  var fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  var rx=Math.cos(yaw),rz=-Math.sin(yaw);
  var blocked=0;
  for(var i=0;i<8;i++){
    var a=i/8*Math.PI*2;
    if(pointBlocked(player.x+Math.sin(a)*1.25,
       player.z+Math.cos(a)*1.25,0.32,false))blocked++;
  }
  return {
    behind:pointBlocked(player.x-fx*1.2,player.z-fz*1.2,0.32,false),
    left:pointBlocked(player.x-rx*1.2,player.z-rz*1.2,0.32,false),
    right:pointBlocked(player.x+rx*1.2,player.z+rz*1.2,0.32,false),
    blocked:blocked,fx:fx,fz:fz,rx:rx,rz:rz};
}
function flankPoint(g){
  /* a point beside and behind where she last knew you were;
     with sight, beside and behind where you are now. If that
     ground is inside a wall, the side point along the wall
     is used, so a corner is approached from both mouths. */
  var baseX=g.seesNow?player.x:g.lastX;
  var baseZ=g.seesNow?player.z:g.lastZ;
  var yaw=camYawNow();
  var fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  var rx=Math.cos(yaw),rz=-Math.sin(yaw);
  var side=g.flankSide||1;
  var cands=[
    [baseX-fx*3.4+rx*side*6.4,baseZ-fz*3.4+rz*side*6.4],
    [baseX+rx*side*7.2,baseZ+rz*side*7.2],
    [baseX-fx*5.5+rx*side*4.2,baseZ-fz*5.5+rz*side*4.2],
    [baseX-rx*side*7.2,baseZ-rz*side*7.2],
    [baseX,baseZ]];
  for(var i=0;i<cands.length;i++){
    var x=clampBoundX(cands[i][0]),z=clampBoundZ(cands[i][1]);
    if(!pointBlocked(x,z,0.7,true)&&
       isReachableGround(x,z))return {x:x,z:z};
  }
  return {x:baseX,z:baseZ};
}
function assignFlank(g,side,seconds){
  if(!g||g.dead)return;
  g.noiseOnly=false;
  g.flankSide=side||g.flankSide||1;
  g.flankT=Math.max(g.flankT||0,seconds||rand(6,9));
  var fp=flankPoint(g);
  if(g.state!=="chase"){
    g.state="search";g.searchBuilt=false;g.searchQueue=null;
    g.lastX=fp.x;g.lastZ=fp.z;
    g.lastAgo=Math.min(g.lastAgo,1.5);g.clueAgo=0;
    g.awareness=Math.max(g.awareness,0.62);
  }
  g.repathT=0;
}
function buildChallengeSearch(g){
  /* losing her is a search, not a shrug: the last clue, the
     hiding places near it, and the ground beside it, checked
     in turn and then given up. */
  g.searchBuilt=true;
  var q=[];
  var hides=(W&&W.hideZones?W.hideZones.slice():[]).sort(function(a,b){
    return dist2d(a.x,a.z,g.lastX,g.lastZ)-
      dist2d(b.x,b.z,g.lastX,g.lastZ);});
  var hideN=Math.min(4,Math.round(2.5*(g.gt.hideCheck||1)));
  for(var i=0;i<hides.length&&q.length<hideN;i++){
    if(dist2d(hides[i].x,hides[i].z,g.lastX,g.lastZ)>21)break;
    if(!isReachableGround(hides[i].hx,hides[i].hz))continue;
    q.push({x:hides[i].hx,z:hides[i].hz,pause:rand(1.2,2.2),
      hideCheck:true});
  }
  for(var k=0;k<2;k++){
    var a=rand(0,Math.PI*2),d=rand(5.5,9.5);
    var x=clampBoundX(g.lastX+Math.cos(a)*d);
    var z=clampBoundZ(g.lastZ+Math.sin(a)*d);
    if(!pointBlocked(x,z,0.7,true)&&isReachableGround(x,z))
      q.push({x:x,z:z,pause:rand(0.8,1.6)});
  }
  g.searchQueue=q;
  challenge.searchQueues=(challenge.searchQueues||0)+1;
}
function sndPresenceCue(g,d){
  /* a distant sign of her, placed where she is: a moan, a
     whisper, or two wet steps. Direction and rough distance
     only, quieter through walls; never a marker. */
  if(typeof tone!=="function"||typeof spatialNode!=="function")return;
  var dest=spatialNode(g.x,g.z);
  var los=hasLOS(player.x,player.z,g.x,g.z);
  var vol=clamp(0.16*(1-d/78),0.018,0.13)*(los?1:0.55)*
    (g.isBoss?1.5:1);
  var kd=kindOf(g),pitch=kd.stepPitch||1;
  var roll=Math.random();
  if(g.isBoss||roll<0.42){
    if(!playSfx(g.isBoss?"ghostvoice":"shade",
        Math.min(0.85,vol*5.5),0,rand(0.9,1.05)/pitch,dest)){
      var base=rand(300,410)/pitch;
      tone(base,base*0.58,1.9,"sine",vol*1.6,0,0,dest);
      tone(base*1.5,base*0.9,1.7,"triangle",vol*0.55,0.05,0,dest);
      noiseSweep(1.5,650,1200,vol*0.35,"bandpass",0.1,0,dest,2.4);
    }
  }else if(roll<0.72){
    playSfx("breath",Math.min(0.7,vol*4.5),0,rand(0.95,1.1),dest);
    var f=rand(950,1400);
    for(var i=0;i<3;i++){
      var nf=clamp(f+rand(-450,550),750,2600);
      noiseSweep(rand(0.18,0.34),f,nf,vol*1.5,"bandpass",
        i*rand(0.26,0.42),0,dest,3.1);
      f=nf;
    }
  }else{
    for(var j=0;j<2;j++){
      noiseSweep(0.13,2100*pitch,460*pitch,vol*1.15,"bandpass",
        j*0.62,0,dest,2.1);
      noiseSweep(0.1,620*pitch,240*pitch,vol*1.3,"lowpass",
        j*0.62+0.015,0,dest);
      tone(72*pitch,42*pitch,0.16,"sine",vol*0.8,j*0.62+0.015,0,dest);
    }
  }
  challenge.cueCount=(challenge.cueCount||0)+1;
}
var _cueScanT=0;
function updatePresenceCues(dt){
  if(game.mode!=="playing"||game.grace>0)return;
  _cueScanT-=dt;
  if(_cueScanT>0)return;
  dt=0.25-_cueScanT;_cueScanT=0.25;
  var heard=0;
  var sorted=challenge.ghosts.filter(function(g){return !g.dead;})
    .sort(function(a,b){return (a.distNow||999)-(b.distNow||999);});
  sorted.forEach(function(g){
    var d=g.distNow||dist2d(g.x,g.z,player.x,player.z);
    var range=g.isBoss?88:68;
    if(d>range||g.state==="chase")return;
    g.cueT=(g.cueT==null?rand(3,9):g.cueT)-dt;
    if(g.cueT>0)return;
    g.cueT=rand(6,12)*(g.isBoss?0.75:1);
    if(heard>=2)return;
    heard++;
    sndPresenceCue(g,d);
    /* a light she passes stutters: the place itself points,
       briefly and only if you are looking that way */
    if(W&&W.flickers)W.flickers.forEach(function(f){
      if(f.x!=null&&dist2d(g.x,g.z,f.x,f.z)<16)
        f.presenceT=1.6;});
  });
}
function campPressure(amount){
  if(!challenge.active||game.mode!=="playing")return;
  if(challenge.campX==null){
    challenge.campX=player.x;challenge.campZ=player.z;}
  if(dist2d(player.x,player.z,challenge.campX,challenge.campZ)>10){
    challenge.campX=player.x;challenge.campZ=player.z;
    challenge.campT=0;challenge.campHeat=
      Math.max(0,(challenge.campHeat||0)*0.45);
  }
  var wall=playerWallInfo();
  challenge.wallBehind=wall.behind;
  challenge.wallBlocked=wall.blocked;
  var mul=1+(wall.behind?0.75:0)+(wall.blocked>=3?0.45:0)+
    ((player.speedNow||0)<0.7?0.45:0);
  challenge.campHeat=clamp((challenge.campHeat||0)+amount*mul,0,2.4);
}
function updateCampPressure(dt){
  if(!challenge.active||game.mode!=="playing")return;
  if(challenge.campX==null){
    challenge.campX=player.x;challenge.campZ=player.z;
    challenge.campHeat=0;challenge.campT=0;challenge.campCallT=0;}
  if(dist2d(player.x,player.z,challenge.campX,challenge.campZ)>10){
    challenge.campX=player.x;challenge.campZ=player.z;
    challenge.campT=0;
    challenge.campHeat=Math.max(0,challenge.campHeat-dt*0.3);
  }else{
    challenge.campT+=dt;
    var wall=playerWallInfo();
    challenge.wallBehind=wall.behind;
    challenge.wallBlocked=wall.blocked;
    var high=groundHeightAt(player.x,player.z)>1.15||
      (player.stepLift||0)>0.8;
    if(challenge.campT>6&&(player.speedNow||0)<1.1)
      challenge.campHeat=clamp(challenge.campHeat+
        dt*((wall.behind||wall.blocked>=3)?0.075:0.04)*
        (high?1.5:1),0,2.4);
  }
  if((player.speedNow||0)>2.2)
    challenge.campHeat=Math.max(0,challenge.campHeat-dt*0.12);
  challenge.campCallT-=dt;
  /* a quiet player draws nobody: the camp call only
     answers a camp that has been loud in the last
     few seconds, never mere stillness */
  if(challenge.campHeat>=1&&challenge.campCallT<=0&&
     game.elapsed-(challenge.lastLoudAt||-99)<8&&
     !player.hiddenEffective&&!playerProtected()){
    challenge.campCallT=rand(6,9);
    challenge.campCalls=(challenge.campCalls||0)+1;
    var near=challenge.ghosts.filter(function(g){
        return !g.dead&&
          dist2d(g.x,g.z,player.x,player.z)<58;})
      .sort(function(a,b){
        return dist2d(a.x,a.z,player.x,player.z)-
          dist2d(b.x,b.z,player.x,player.z);});
    var callN=Math.min(near.length,2);
    for(var ci=0;ci<callN;ci++){
      var cg=near[ci];
      assignFlank(cg,ci===0?-1:1,rand(7,10));
      if(cg.kind==="screamer")challengeScream(cg);
      if(cg.shotCd!=null)cg.shotCd=Math.min(cg.shotCd,1.1);
    }
    /* the boss answers only a long, loud camp, and only
       from hunting distance: she is not teleported in */
    if(challenge.boss&&!challenge.boss.dead&&
       challenge.campHeat>=1.8&&near.indexOf(challenge.boss)<0&&
       dist2d(challenge.boss.x,challenge.boss.z,
         player.x,player.z)<75){
      assignFlank(challenge.boss,1,rand(8,11));
      if(challenge.boss.shotCd!=null)
        challenge.boss.shotCd=Math.min(challenge.boss.shotCd,1.0);
    }
  }
}
function challengeNoiseRadius(){
  if(player.hiddenMode)return 0;
  /* the dash is unlimited; this radius is its price. Open
     ground carries it ~17m, a wall cuts it to about half.
     Crouching is nearly silent, so cover and patience work. */
  var base=player.dashing?17:player.moving?(player.crouch?2.2:6.5):0;
  return base*(FLOOR_NOISE[player.floor]||1)*charOf().noise;
}
/* sound attracts only while it sounds: an enemy drawn
   by noise alone, never having seen the player in the
   last few seconds, forgets one second after the last
   sound it heard and goes back to wandering. Sight,
   close presence, being hit and the screamer's call
   are separate and keep their own memory. */
var NOISE_FORGET_SEC=1.0;
function markNoiseHeard(g){
  if(game.elapsed-(g.sawAt==null?-99:g.sawAt)<=5)return;
  g.noiseOnly=true;g.lastHeardAt=game.elapsed;
}
function forgetNoise(g){
  g.noiseOnly=false;g.state="wander";
  g.awareness=Math.min(g.awareness,0.25);
  g.flankT=0;g.clueAgo=99;g.lastAgo=99;
  g.searchBuilt=false;g.searchQueue=null;
  g.path=null;g.pathDone=false;g.repathT=0;
  pickChallengeWanderTarget(g);
}
/* a loud sound: the nearest few in earshot turn toward
   where it was, with an error that grows with distance.
   No live tracking, and never the whole map at once. */
function challengeNoise(x,z,radius,power){
  challenge.noiseEvents++;
  challenge.lastLoudAt=game.elapsed;
  if(!(W&&W.town))radius*=0.78;
  var cands=[];
  challenge.ghosts.forEach(function(g){
    if(g.dead)return;
    var d=dist2d(g.x,g.z,x,z);
    if(d>radius*g.gt.hear)return;
    if(cands.length<3)cands.push({g:g,d:d});
    else{
      var wi=0;
      for(var ci=1;ci<3;ci++)
        if(cands[ci].d>cands[wi].d)wi=ci;
      if(d<cands[wi].d)cands[wi]={g:g,d:d};
    }
  });
  cands.forEach(function(c){
    var g=c.g,d=c.d;
    var err=Math.min(17,d*0.16)*(1.2-power*0.4);
    var a=rand(0,Math.PI*2),e=rand(0,err);
    markNoiseHeard(g);
    if(g.state!=="chase"||d<22||g.noiseOnly){
      g.lastX=clampBoundX(x+Math.cos(a)*e);
      g.lastZ=clampBoundZ(z+Math.sin(a)*e);
      g.lastAgo=Math.min(g.lastAgo,2.5-power*1.2);
      g.clueAgo=0;g.searchBuilt=false;g.searchQueue=null;
    }
    g.awareness=Math.max(g.awareness,
      d<16?0.78:d<36?0.5:0.34);
    if(g.state==="wander")g.state="search";
    g.repathT=0;
  });
  challenge.gathered=cands.length;
  return cands.length;
}
/* the centre rank moved: every living centre ghost,
   the arena boss included, is re-spec'd at the new
   shared rank on the spot, life fraction and temper
   kept, so the whole arena is exactly as strong as
   its label says. The dead need nothing: they return
   at the current rank on the next wave. */
function respecArenaGhosts(){
  challenge.ghosts.forEach(function(bg){
    if(bg.areaIdx!==ARENA_INDEX||bg.dead)return;
    var frac=bg.maxHp>0?clamp(bg.hp/bg.maxHp,0,1):1;
    var keep={state:bg.state,awareness:bg.awareness,
      seesNow:bg.seesNow,bossSeen:bg.bossSeen,
      enraged:bg.enraged,atkCdT:bg.atkCdT,
      hitCd:bg.hitCd,screamCd:bg.screamCd,
      lastX:bg.lastX,lastZ:bg.lastZ,lastAgo:bg.lastAgo,
      clueAgo:bg.clueAgo};
    applyKindToGhost(bg,bg.kind,true);
    bg.state=keep.state;bg.awareness=keep.awareness;
    bg.seesNow=keep.seesNow;bg.bossSeen=keep.bossSeen;
    bg.enraged=keep.enraged;bg.atkCdT=keep.atkCdT;
    bg.hitCd=keep.hitCd;bg.screamCd=keep.screamCd;
    bg.lastX=keep.lastX;bg.lastZ=keep.lastZ;
    bg.lastAgo=keep.lastAgo;bg.clueAgo=keep.clueAgo;
    bg.hp=Math.max(1,Math.round(bg.maxHp*frac));
    releaseChallengeRender(bg);
  });
  assignChallengeRender();
  if(typeof updateAreaOverview==="function")
    updateAreaOverview();
}
function advanceArenaReturn(dt){
  const boss=challenge.boss;
  if(game.mode!=='playing'||hunt.pending.length||challenge.areaIndex!==ARENA_INDEX||
     !boss?.dead||boss.areaIdx!==ARENA_INDEX||!boss.isBoss||!(boss.respawnT>0))return;
  boss.respawnT=Math.max(0,boss.respawnT-dt);
  if(boss.respawnT>1e-8)return;
  // Preflight the wave as a unit. No partial revivals or false banner while waiting.
  const anchors=W.arenaReturns.filter(p=>dist2d(p.x,p.z,player.x,player.z)>=18&&
    areaAtPos(p.x,p.z)===ARENA_INDEX&&isReachableGround(p.x,p.z)&&!pointBlocked(p.x,p.z,.8,true));
  if(!anchors.length){boss.respawnT=1;return}
  /* the wave comes back spread over the three return
     points outside the sector the hero is standing in
     (the nearest point is left out), so the whole wave
     never boils up out of one spot and piles on. The
     boss takes the farthest of the three. */
  const byDist=[...W.arenaReturns].sort((a,b)=>
    dist2d(a.x,a.z,player.x,player.z)-
    dist2d(b.x,b.z,player.x,player.z));
  let zones=byDist.slice(1).filter(p=>anchors.includes(p));
  if(!zones.length)zones=anchors;
  let zone=zones[0];
  for(const p of zones)
    if(dist2d(p.x,p.z,player.x,player.z)>
       dist2d(zone.x,zone.z,player.x,player.z))zone=p;
  challenge.arenaBossReturn={x:zone.x,z:zone.z};
  /* the boss fell, so the returning wave is one rank
     stronger: raise the shared rank first, then the
     boss and the fallen respawn at the new rank and
     the survivors are re-spec'd to match. A held
     (fixed) rank does not rise. */
  let rankedUp=false;
  if(!challenge.rankHold&&(challenge.arenaRank||0)<ARENA_RANK_MAX){
    challenge.arenaRank=(challenge.arenaRank||0)+1;
    challenge.rankBest=Math.max(challenge.rankBest||0,challenge.arenaRank);
    rankedUp=true;
  }
  respawnChallengeGhost(boss,zone);
  let spread=0;
  for(const g of challenge.ghosts){
    if(g===boss||!g.dead||g.godSummon||g.areaIdx!==ARENA_INDEX)continue;
    const zp=zones[spread++%zones.length];
    respawnChallengeGhost(g,{x:zp.x,z:zp.z,r:9});
  }
  if(rankedUp){
    respecArenaGhosts();
    toast("修行　敵 Lv "+fmtNum(HuntRules.arenaLevel(stageNo()-1,challenge.arenaRank)),1.6);
  }
  challenge.bossDown=false;challenge.bossKilledNow=false;
  assignChallengeRender();drawMinimap();
  showBossBanner((W?.mapRuntime?.definition.name||"乱戦場")+"の主が復活");
  saveRun();
}
function respawnChallengeGhost(g,zone){
  g.respawnT=0;
  // The anchor itself has passed both clearance and distance checks.
  let sp=zone;
  for(let tries=0;tries<24;tries++){
    const a=rand(0,Math.PI*2),r=zone.r*rand(.15,.8);
    const x=zone.x+Math.cos(a)*r,z=zone.z+Math.sin(a)*r;
    if(dist2d(x,z,player.x,player.z)<15||areaAtPos(x,z)!==ARENA_INDEX||
       pointBlocked(x,z,.8,true)||!isReachableGround(x,z))continue;
    sp={x,z};break
  }
  var home=(W&&(W.town||W.linked))?challengeDistrict(sp.x,sp.z):
    {x:sp.x,z:sp.z,name:g.district};
  g.homeX=home.x;g.homeZ=home.z;g.district=home.name;
  g.x=sp.x;g.z=sp.z;g.tx=sp.x;g.tz=sp.z;
  g.lastX=sp.x;g.lastZ=sp.z;g.lastAgo=99;g.clueAgo=99;
  g.awareness=0;g.state="wander";g.dead=false;g.deadT=0;
  g.lureUntil=0;
  g.lastGodArt=null;
  g.spawnCount=(g.spawnCount||0)+1;
  if(!g.isBoss&&g.areaIdx!==ARENA_INDEX){
    /* legacy ground with no district keeps the old
       per-body rank; the centre reads the shared one */
    g.respawnCount=Math.min(RESPAWN_RANK_MAX,
      (g.respawnCount||0)+1);
  }
  /* applyKindToGhost reads spec from area, cycle and
     respawn rank, each exactly once */
  if(g.areaIdx===ARENA_INDEX&&!g.isBoss){
    g.profile=HuntRules.trainingProfile(g.index,challenge.bossCycle);
    g.kind=g.profile.family;
  }
  applyKindToGhost(g,g.isBoss||g.areaIdx===ARENA_INDEX?g.kind:
    rollRespawnKind(g.areaIdx),true);
  releaseChallengeRender(g);
  hideTelegraph(g);g.atkPhase=0;
  g.staggerT=0;g.ry=rand(0,6.28);g.speedNow=0;
  g.patrolPauseT=rand(0,0.8);g.cueT=rand(3,10);g.flankT=0;
  g.stuckT=0;g.stuckX=sp.x;g.stuckZ=sp.z;
  if(g.isBoss)spawnHitBurst(sp.x,groundHeightAt(sp.x,sp.z)+1.2,sp.z,36);
  pickChallengeWanderTarget(g);

}
// Fixed warnings precede multi-target strikes.
var ATTACK_WINDUP_SCALE=0.5;
var ATTACK_DEF={
  normal:{type:"fan",range:2.7,angle:100,windup:0.45,
    cd:1.7,dmg:1.0,trig:2.9},
  swift:{type:"charge",range:9,angle:0,windup:0.42,
    cd:4.0,dmg:0.9,trig:9.5,trigMin:2.6,dashSpeed:11,
    dashTime:0.55,hitR:1.15},
  brute:{type:"fan",range:3.4,angle:75,windup:0.8,
    cd:2.7,dmg:1.45,trig:3.6},
  tough:{type:"ring",range:4.6,angle:360,windup:1.0,
    cd:3.1,dmg:1.1,trig:4.4},
  screamer:{type:"fan",range:6.2,angle:62,windup:0.62,
    cd:3.6,dmg:0.7,trig:6.4},
  /* still tears a flap of her own melted skin off her
     hand and throws it: a wet black lump, not a beam
     and not a clean white orb. Range, windup, cooldown
     and damage are the old beam's, unchanged; only the
     delivery is now a thrown lump you can sidestep. */
  still:{type:"throw",range:16,angle:0,windup:0.9,
    cd:3.5,dmg:1.3,trig:16,trigMin:4.5},
  god:{type:"beam",range:18,angle:0,windup:1.0,
    cd:3.2,dmg:1.5,trig:18,trigMin:5,width:2.2}
};
var _telePool=[],_teleGeo={};
function teleGeo(type,angle){
  var key=type+angle;
  if(_teleGeo[key])return _teleGeo[key];
  var geo;
  if(type==="ring")geo=new THREE.CircleGeometry(1,44);
  else if(type==="beam"||type==="charge")
    geo=new THREE.PlaneGeometry(1,1);
  else{
    var half=angle*Math.PI/360;
    geo=new THREE.CircleGeometry(1,26,-half,half*2);
  }
  _teleGeo[key]=geo;return geo;
}
function showTelegraph(g,def){
  var slot=null;
  for(var i=0;i<_telePool.length;i++)
    if(!_telePool[i].g){slot=_telePool[i];break;}
  if(!slot){
    if(_telePool.length>=(g.isBoss?26:24))return null;
    var mesh=new THREE.Mesh(teleGeo("fan",100),
      new THREE.MeshBasicMaterial({color:0xffffff,
        transparent:true,opacity:0.3,depthWrite:false,
        side:THREE.DoubleSide}));
    mesh.rotation.x=-Math.PI/2;mesh.renderOrder=3;
    mesh.visible=false;scene.add(mesh);
    slot={mesh:mesh,g:null};_telePool.push(slot);
  }
  slot.g=g;g.teleSlot=slot;
  /* a boss charge is drawn at ordinary size: the shape
     on the ground is the shape that can hit you */
  var bossMul=g.isBoss&&def.type!=="charge"?1.55:1;
  var range=def.range*bossMul;
  slot.mesh.geometry=teleGeo(def.type,def.angle||0);
  slot.mesh.material.color.set(def.area?0xff5c24:g.isBoss?0xff2a18:
    AREA_COLORS[clamp(g.areaIdx==null?0:g.areaIdx,0,6)]);
  slot.mesh.visible=true;
  slot.range=range;slot.def=def;
  updateTelegraph(g);
  return slot;
}
function updateTelegraph(g){
  var slot=g.teleSlot;if(!slot||slot.g!==g)return;
  var def=slot.def,range=slot.range,m=slot.mesh;
  var gy=groundHeightAt(g.x,g.z)+0.07;
  var pulse=0.24+0.16*Math.abs(Math.sin(
    (typeof game!=="undefined"?game.elapsed:0)*9+g.index));
  m.material.opacity=pulse;
  if(def.type==="ring"){
    m.position.set(g.x,gy,g.z);
    m.rotation.set(-Math.PI/2,0,0);
    m.scale.set(range,range,1);
  }else if(def.type==="beam"||def.type==="charge"){
    var len=def.type==="charge"?range:range;
    var w=(def.type==="charge"?2.3:(def.width||1.3))*
      (g.isBoss&&def.type!=="charge"?1.5:1);
    m.position.set(g.x+Math.sin(g.ry)*len/2,gy,
      g.z+Math.cos(g.ry)*len/2);
    m.rotation.set(-Math.PI/2,0,g.ry+Math.PI);
    m.scale.set(w,len,1);
  }else{
    m.position.set(g.x,gy,g.z);
    m.rotation.set(-Math.PI/2,0,g.ry-Math.PI/2);
    m.scale.set(range,range,1);
  }
}
function hideTelegraph(g){
  if(g.teleSlot&&g.teleSlot.g===g){
    g.teleSlot.mesh.visible=false;g.teleSlot.g=null;}
  g.teleSlot=null;
}
function angleDiff(a,b){
  var d=a-b;
  while(d>Math.PI)d-=Math.PI*2;
  while(d<-Math.PI)d+=Math.PI*2;
  return d;
}
function attackKindOf(g){
  return g.isBoss?(g.bossKindId||"normal"):g.kind;
}
function stageAttack(kind,base){
  if((challenge.areaIndex===6?1+challenge.arenaRank:stageNo())<({screamer:3,brute:4,tough:5,still:6}[kind]||Infinity))return base;
  const up={
    screamer:{range:8.5,trig:8.3,angle:115,cd:2.25,windup:.93,hint:"叫び　横へ"},
    brute:{range:5.2,trig:5.1,angle:165,cd:1.9,windup:1.05,hint:"薙ぎ払い　後ろへ"},
    tough:{range:6.2,trig:5.9,cd:2.2,windup:1.45,hint:"衝撃波　円の外へ"},
    still:{range:21,trig:21,cd:2.45,windup:1.08,hint:"黒い塊　横へ"}
  };
  return {...base,...up[kind],area:true};
}
function insideStrike(g,def,p){
 if(W.mapRuntime&&def.type!=="beam"&&Math.abs(groundHeightAt(g.x,g.z)-groundHeightAt(p.x,p.z))>2.8)return false;
 const dx=p.x-g.x,dz=p.z-g.z,range=def.range*(g.isBoss?1.55:1);
 if(def.type==='beam'){
   const fx=Math.sin(g.ry),fz=Math.cos(g.ry),length=dx*fx+dz*fz;
   return length>=0&&length<=range&&Math.abs(dx*fz-dz*fx)<=def.width*(g.isBoss?1.5:1)/2;
 }
 return dx*dx+dz*dz<=range*range&&(def.type==='ring'||Math.abs(angleDiff(Math.atan2(dx,dz),g.ry))<=def.angle*Math.PI/360);
}
function strikeCrowd(g,def){
 const inside=p=>insideStrike(g,def,p)&&hasLOS(g.x,g.z,p.x,p.z);
 let hit=!player.hiddenEffective&&inside(player);
 if(hit)hurtGhostAttackTarget(g,def,null);
 for(let i=_shikiList.length-1;i>=0;i--){
   const sh=_shikiList[i];
   if(!sh.gone&&sh.hp>0&&inside(sh)){hit=true;hurtGhostAttackTarget(g,def,sh);}
 }
 return hit;
}
function nearestShikigamiTo(g,maxR){
  if(!_shikiList.length)return null;
  var best=null,bd=maxR,bs=maxR,scanned=0;
  var cx=Math.floor(g.x/8),cz=Math.floor(g.z/8);
  var cellR=Math.ceil(maxR/8);
  /* centre cell first, then rings outward, so a
     dense crowd answers from its nearest ranks and
     the scan cap is spent where it matters */
  for(var ring=0;ring<=cellR;ring++){
    for(var ox=-ring;ox<=ring;ox++)
      for(var oz=-ring;oz<=ring;oz++){
        if(Math.max(Math.abs(ox),Math.abs(oz))!==ring)
          continue;
        if(!_shikiNearGrid)return null;
        var gx2=cx+ox+48,gz2=cz+oz+48;
        if(gx2<0||gx2>95||gz2<0||gz2>95)continue;
        var cell=_shikiNearGrid[gz2*96+gx2];
        if(!cell)continue;
        for(var i=0;i<cell.length;i++){
          if(++scanned>600)return best?{sh:best,d:bd}:null;
          var sh=cell[i];
          if(sh.gone||sh.hp<=0)continue;
          var dd=dist2d(sh.x,sh.z,g.x,g.z);
          /* a knight inside 8m is named first: the shield
             draws the blow. Bosses are exempt — no forced
             retargeting on a boss, ever. */
          var score=(sh.form==="knight"&&!g.isBoss&&
            dd<=SHIKI_CFG.knight.tauntR)?dd-6:dd;
          if(score<bs&&dd<maxR){bs=score;bd=dd;best=sh;}
        }
      }
    if(best&&bs<ring*8-6)return {sh:best,d:bd};
  }
  return best?{sh:best,d:bd}:null;
}
function ghostAttackTargetPos(g){
  var sh=g.atkTargetSh;
  if(sh&&!sh.gone&&sh.hp>0)return {x:sh.x,z:sh.z,sh:sh};
  if(sh)return null;
  return {x:player.x,z:player.z,sh:null};
}
function hurtGhostAttackTarget(g,def,sh=g.atkTargetSh){
  var dmgMul=def.dmg*(g.isBoss?1.15:1);
  if(sh){
    if(sh.gone||sh.hp<=0)return;
    var dmg=(g.atkValue||18)*dmgMul;
    if(g.isBoss&&bossEnraged(g))dmg*=1.3;
    damageShikigami(sh,dmg);
  }else if(!player.hiddenEffective){
    challengeDamagePlayer(g,"attack",dmgMul);
  }
}
function updateGhostAttack(g,stepDt,d,sees){
  if(g.atkPoseT>0)g.atkPoseT-=stepDt;
  const casting=isCastingArt(g);
  if((casting||g.flameChargeT>0)&&!g.isBoss)return;
  if(g.atkCdT>0)g.atkCdT-=stepDt;
  var kind=attackKindOf(g);
  var def=g.atkDef||ATTACK_DEF[kind]||ATTACK_DEF.normal;
  var bossMul=g.isBoss?1.55:1;
  if(g.atkPhase===1){
    /* windup: planted, turning only slowly toward
       the one named target, so a sidestep really
       leaves the shape */
    g.atkT-=stepDt;
    var tp=ghostAttackTargetPos(g);
    if(!def.area&&tp&&g.atkT>.24){
      var want=Math.atan2(tp.x-g.x,tp.z-g.z);
      g.ry+=clamp(angleDiff(want,g.ry),
        -1.5*stepDt,1.5*stepDt);
    }
    updateTelegraph(g);
    if(g.staggerT>0||g.dead||!tp||
       (!tp.sh&&player.hiddenEffective)||
       game.mode!=="playing"){
      g.atkPhase=0;g.atkTargetSh=null;hideTelegraph(g);
      g.atkCdT=Math.max(g.atkCdT,0.7);return;
    }
    if(g.atkT>0)return;
    hideTelegraph(g);
    var range=def.range*bossMul;
    var pd=dist2d(g.x,g.z,player.x,player.z);
    var td=dist2d(g.x,g.z,tp.x,tp.z);
    var toT=Math.atan2(tp.x-g.x,tp.z-g.z);
    var hit=false;
    if(def.type==="throw"){
      g.atkPoseT=g.atkPoseMax=0.5;
      if(def.area){
        /* the grown still throws a lump at every body
           standing in her old beam line: one lump per
           body in that line, same damage each */
        var threw=false;
        var lfx=Math.sin(g.ry),lfz=Math.cos(g.ry);
        var inLine=function(px,pz){
          var along=(px-g.x)*lfx+(pz-g.z)*lfz;
          var side=Math.abs((px-g.x)*lfz-(pz-g.z)*lfx);
          return along>0&&along<=range+0.6&&side<=2.0&&
            hasLOS(g.x,g.z,px,pz);};
        if(!player.hiddenEffective&&inLine(player.x,player.z)){
          launchOrb(g,null,def);threw=true;}
        for(var li=_shikiList.length-1;li>=0;li--){
          var lsh=_shikiList[li];
          if(lsh.gone||lsh.hp<=0)continue;
          if(inLine(lsh.x,lsh.z)){
            launchOrb(g,lsh,def);threw=true;}}
        if(!threw)launchOrb(g,tp.sh,def);
      }else launchOrb(g,tp.sh,def);
      g.atkPhase=0;g.atkTargetSh=null;
      /* still keeps her old beam cooldown, boss
         multiplier included; brute's throw is as before */
      g.atkCdT=def.cd*((kind==="still"&&g.isBoss)?
        (bossEnraged(g)?.49:.64):1)*rand(0.9,1.15);
      return;
    }
    if(def.type==="charge"){
      g.atkPoseT=g.atkPoseMax=def.dashTime+0.25;
      g.atkPhase=2;g.atkT=def.dashTime;
      g.atkDirX=Math.sin(g.ry);g.atkDirZ=Math.cos(g.ry);
      g.atkHitDone=false;
      if(typeof sndAtkCharge==="function")
        sndAtkCharge(g,pd);
      return;
    }else if(def.type==="ring"){
      /* the slam ring is drawn whole; only the named
         body inside it (plus a step of grace) pays */
      hit=td<=range+0.6;
      spawnHitBurst(g.x,groundHeightAt(g.x,g.z)+0.5,g.z,26);
      if(kind==="tough"||g.bossKindId==="tough")
        spawnSlamRing(g.x,g.z,range);
      if(typeof sndAtkSlam==="function")sndAtkSlam(g,pd);
      game.shock=Math.max(game.shock,pd<9?0.55:0.2);
    }else if(def.type==="beam"){
      var fx=Math.sin(g.ry),fz=Math.cos(g.ry);
      var along=(tp.x-g.x)*fx+(tp.z-g.z)*fz;
      var side=Math.abs((tp.x-g.x)*fz-
        (tp.z-g.z)*fx);
      hit=along>0&&along<=range+0.6&&
        side<=(def.width||1.3)*(g.isBoss?1.5:1)/2+0.35;
      if(typeof sndAtkBeam==="function")sndAtkBeam(g,pd);
      spawnHitBurst(g.x+fx*range*0.6,
        groundHeightAt(g.x,g.z)+1.4,g.z+fz*range*0.6,20);
    }else{ /* fan */
      hit=td<=range+0.6&&Math.abs(angleDiff(toT,g.ry))<=
        def.angle*Math.PI/360+0.12;
      if(kind==="screamer"&&!def.castingSweep){
        spawnFlyBurst(g,range);
        challengeScream(g);
        if(typeof sndAtkScream==="function")
          sndAtkScream(g,pd);
      }else if(typeof sndAtkSwing==="function")
        sndAtkSwing(g,pd,kind);
    }
    g.atkPhase=0;
    g.atkPoseT=g.atkPoseMax=(kind==="tough"||
      g.bossKindId==="tough")?0.85:0.45;
    g.atkCdT=def.cd*(g.isBoss?(bossEnraged(g)?.49:.64):1)*rand(0.9,1.15);
    if(def.area)hit=strikeCrowd(g,def);
    else if(hit)hurtGhostAttackTarget(g,def);
    if(!hit&&g.isBoss&&!g.atkTargetSh&&pd<=range+3)expose(g,1.45);
    g.atkTargetSh=null;
    return;
  }
  if(g.atkPhase===2){
    /* the charge itself: straight, fixed speed, and
       only the named body can be run down — sidestep
       and she passes, through everyone else */
    g.atkT-=stepDt;
    var tp2=ghostAttackTargetPos(g);
    if(tp2&&!g.atkHitDone&&
       dist2d(g.x,g.z,tp2.x,tp2.z)<=
         (def.hitR||1.15)+0.3&&
       (tp2.sh||!player.hiddenEffective)){
      g.atkHitDone=true;
      hurtGhostAttackTarget(g,def);
    }
    if(g.atkT<=0||g.staggerT>0||!tp2){
      /* a boss charge that misses leaves her exposed */
      if(g.atkT<=0&&g.isBoss&&!g.atkHitDone&&!g.atkTargetSh)
        expose(g,1.45);
      g.atkPhase=0;g.atkTargetSh=null;
      g.atkCdT=def.cd*(g.isBoss?(bossEnraged(g)?.49:.64):1)*rand(0.9,1.15);
    }
    return;
  }
  /* trigger: name the target first, then judge the
     shape by that one body's distance */
  if(g.atkCdT>0||g.staggerT>0||g.dead)return;
  if(game.mode!=="playing")return;
  var baseDef=stageAttack(kind,ATTACK_DEF[kind]||ATTACK_DEF.normal);
  /* the swift boss charges from ordinary range, not
     boss-multiplied range: 9.5m, like any 焚児 */
  var trigMul=g.isBoss&&kind==="swift"?1:bossMul;
  var maxTrig=(kind==="brute"?15:
    baseDef.trig)*trigMul;
  if(g.isBoss)maxTrig=Math.max(maxTrig,8);
  var playerNear=d<=maxTrig&&!player.hiddenEffective&&
    (g.state==="chase"||g.seesNow);
  /* the coarse hash is only consulted when the army
     is actually on her (a claim) or the hero is in
     reach, so a quiet field costs no scans */
  var nearSh=null;
  if(_shikiList.length&&
     (g.isBoss||playerNear||(g._shikiClaim||0)>0))
    nearSh=nearestShikigamiTo(g,maxTrig);
  if(!playerNear&&!nearSh)return;
  if(!g.isBoss&&kind==="still"&&g.watched&&!nearSh)return;
  var nearD=nearSh?nearSh.d:1e9;
  var candD=Math.min(playerNear?d:1e9,nearD);
  def=baseDef;
  /* still strikes close with a short fan instead of throwing */
  if(g.isBoss&&(casting||g.flameChargeT>0)){
    if(candD>7.44)return;
    def={type:"fan",area:true,castingSweep:true,range:4.8,trig:4.8,angle:165,
      windup:.8,cd:1.55,dmg:1.1,hint:"薙ぎ払い　背後へ"};
  }else if(g.isBoss&&candD<4.3){
    def={type:"fan",area:true,range:3.6,trig:3.55,angle:165,windup:.78,cd:1.5,dmg:1.1,hint:"薙ぎ払い　背後へ"};
  }else if(kind==="swift"&&candD<2.6*trigMul){
    def={type:"fan",range:2.6,trig:2.6,angle:110,windup:.46,cd:1.5,dmg:.78};
  }else if(kind==="still"&&candD<4.5*bossMul)
    def={type:"fan",range:2.6,angle:85,windup:0.5,
      cd:2.4,dmg:1.5,trig:2.8};
  /* brute throws at mid range, slams up close */
  else if(kind==="brute"&&candD>baseDef.trig*bossMul&&candD<=15*bossMul)
    def={type:"throw",range:15,angle:0,windup:0.72,
      cd:2.8,dmg:1,trig:15,trigMin:baseDef.trig};
  var trig=def.trig*(def.type==="charge"?trigMul:bossMul);
  var trigMin=(def.trigMin||0)*(def.type==="charge"?trigMul:bossMul);
  /* the nearer body is named, if it stands inside
     this shape's trigger band; a body too close for
     a beam or a charge does not block the farther
     one from being named instead */
  var targetSh=null,targetD=1e9;
  if(nearSh&&nearD<=trig&&nearD>=trigMin){
    targetSh=nearSh.sh;targetD=nearD;}
  if(playerNear&&d<=trig&&d>=trigMin&&(d<targetD||(g.isBoss&&sees))&&
     !(targetSh&&targetSh.form==="knight"&&!g.isBoss&&
       nearD<=SHIKI_CFG.knight.tauntR)){
    targetSh=null;targetD=d;}
  if(targetD>trig)return;
  if(!targetSh&&(def.type==="beam"||
      def.type==="throw"||def.type==="charge")&&!sees)
    return;
  if(!g.isBoss&&kind==="still"&&g.watched&&!targetSh)return;
  g.atkDef=def;
  g.atkTargetSh=def.area?null:targetSh;
  g.atkPhase=1;
  /* the boss charge telegraphs for a full 0.6s, long
     enough to step out of the line */
  g.atkT=g.isBoss&&def.type==="charge"?0.6:
    def.windup*ATTACK_WINDUP_SCALE;
  var txp=targetSh?targetSh.x:player.x;
  var tzp=targetSh?targetSh.z:player.z;
  g.ry=Math.atan2(txp-g.x,tzp-g.z);
  if(def.type!=="throw"&&!showTelegraph(g,def)&&def.area){g.atkPhase=0;g.atkCdT=.35;return}
  if(typeof sndAtkCue==="function")sndAtkCue(g,d,kind);
}
/* her cry is a sound like any other: the nearest two hear
   where she is, blurred, and come to look. Only if she can
   see you does the cry carry your rough place, and only
   nearby. It never empties the whole place into one street. */
function challengeScream(g){
  if(g.dead||g.screamCd>0)return false;
  g.screamCd=rand(24,34);g.screamT=0.95;
  challenge.screams=(challenge.screams||0)+1;
  var d=dist2d(g.x,g.z,player.x,player.z);
  if(d<85&&typeof sndScreamCall==="function")sndScreamCall(g,d);
  var cands=challenge.ghosts.filter(function(o){
      return o!==g&&!o.dead&&
        dist2d(o.x,o.z,g.x,g.z)<=36;})
    .sort(function(a,b){
      return dist2d(a.x,a.z,g.x,g.z)-dist2d(b.x,b.z,g.x,g.z);});
  cands.forEach(function(o){
    if(o.state==="chase")return;
    var od=dist2d(o.x,o.z,g.x,g.z);
    var sees=g.seesNow&&od<30;
    var cx=sees?player.x:g.x,cz=sees?player.z:g.z;
    var err=sees?7:6,a=rand(0,Math.PI*2),e=rand(0,err);
    o.lastX=clampBoundX(cx+Math.cos(a)*e);
    o.lastZ=clampBoundZ(cz+Math.sin(a)*e);
    o.lastAgo=Math.min(o.lastAgo,1.5);o.clueAgo=0;
    o.searchBuilt=false;o.searchQueue=null;
    markNoiseHeard(o);
    o.awareness=Math.max(o.awareness,sees?0.58:0.46);
    if(o.state==="wander")o.state="search";
    o.repathT=0;
  });
  challenge.lastScreamCalled=cands.length;
  return true;
}
const combatHits=Array.from({length:64},()=>({g:null,style:'',id:0,n:0,dead:false,hard:false,x:0,y:0,z:0}));
let combatFeedbackWorld=null, combatVoiceAt=-1,combatVoices=0;
function resetCombatFeedback(){for(const h of combatHits)h.g=null;combatFeedbackWorld=W;combatVoiceAt=-1;combatVoices=0;}
function recordCombatHit(g,style,id,x,y,z){
 if(combatFeedbackWorld!==W)resetCombatFeedback();
 const ally=style==='shiki'||style==='clone'||style==='support';
 if(ally&&Math.hypot(g.x-player.x,g.z-player.z)>23)return;
 const base=((g.index||0)*13+(id||0)*7)&63;
 let slot=null;for(let j=0;j<4;j++){const h=combatHits[(base+j)&63];if(h.g===g&&h.style===style&&h.id===id){slot=h;break;}if(!h.g&&!slot)slot=h;}
 if(!slot)return;
 if(!slot.g){slot.g=g;slot.style=style;slot.id=id;slot.n=0;}
 slot.n++;slot.dead=g.hp<=0;slot.hard=g.armorUntil>game.elapsed;slot.x=x;slot.y=y;slot.z=z;
 g.visualHitAt=game.elapsed;g.visualHitDir=Math.atan2(player.x-g.x,player.z-g.z)-g.ry;
}
function flushCombatFeedback(){
 if(combatFeedbackWorld!==W){resetCombatFeedback();return;}
 if(game.mode!=='playing'){resetCombatFeedback();return;}
 const q=softwareGL?3:(perfStats.autoStage||0),limit=[6,4,2,1][q];
 if(game.elapsed-combatVoiceAt>=.1||game.elapsed<combatVoiceAt){combatVoiceAt=game.elapsed;combatVoices=0;}
 let count=0,allyVoice=false;
 for(let priority=0;priority<3;priority++)for(const h of combatHits){
  if(!h.g)continue;
  const ally=h.style==='shiki'||h.style==='clone'||h.style==='support';
  if((h.dead&&!ally?0:ally?2:1)!==priority)continue;
  const dist=Math.hypot(h.x-player.x,h.z-player.z);
  if(count++<limit&&dist<38){
    if(!ally){
      impact(h.g,h.style,h.hard);h.g._lastHeroHit=game.elapsed;
      if(!reducedMotion&&dist<8){
        if(h.style==='wave'&&weapon.kind==='katana'&&weapon._contactAttack!==h.id){weapon._contactAttack=h.id;weapon.hitT=.032;}
        if(h.style==='kama'&&weapon.kind==='ninja')weapon.contactT=.072;
      }
    }
    if(q<3&&dist<20)spawnHitBurst(h.x,h.y,h.z,q===0?3:1);
    if(combatVoices<[3,2,2,1][q]&&(!ally||!allyVoice)&&game.elapsed-(h.g._feedbackSoundAt??-9)>.09){
      h.g._feedbackSoundAt=game.elapsed;combatVoices++;if(ally)allyVoice=true;
      const pan=relPan(h.x,h.z)*.7,k=projectileKind(h.g);
      const hz=h.hard?175:k==='tough'?110:k==='screamer'?240:k==='still'?680:h.style==='bullet'?510:h.style==='shuriken'?960:h.style==='ofuda'?420:h.style==='wave'?145:h.style==='arrow'?270:h.style==='shell'?90:320;
      tone(hz,hz*.58,h.hard?.055:.045,h.style==='shuriken'?'triangle':'sine',ally?.025:.07,0,pan);
      if(h.dead){tone(hz*.55,hz*.2,.12,'triangle',ally?.03:.08,0,pan);}
    }
  }
  h.g=null;
 }
}
function damageChallengeGhost(g,dmg,byKatana,knockMul,fromX,fromZ,source="melee",style=source,attackId=weapon.shots||0,hitX=g.x,hitY=null,hitZ=g.z){
  if(g.dead||hunt.pending.length||g.areaIdx!==challenge.areaIndex)return false;
  if(W.mapRuntime&&source==="melee"&&Math.abs(groundHeightAt(player.x,player.z)-groundHeightAt(g.x,g.z))>2.5)return false;
  campPressure(0.06);
  /* taken from behind while she does not know you are there:
     the strike marks her for a few seconds, so a stealth
     opening that needs a second blow still pays its bonus
     when she falls. Crouching or in cover pays more. */
  var sdxp=player.x-g.x,sdzp=player.z-g.z;
  var sdp=Math.sqrt(sdxp*sdxp+sdzp*sdzp)||1;
  var facingDot=(Math.sin(g.ry)*sdxp+Math.cos(g.ry)*sdzp)/sdp;
  if(g.state!=="chase"&&!g.seesNow&&(g.awareness||0)<0.72&&
     facingDot<-0.30)
    g.stealthUntil=(challenge.killClock||0)+4;
  var kd0=kindOf(g);
  if(source==="wave"&&HuntRules.duel(g,player,challenge.ghosts))dmg*=3;
  if(!(dmg>0))return false;
  if(dmg===Infinity)dmg=Number.MAX_VALUE;
  if(g.armorUntil>game.elapsed)dmg*=.1; /* 硬化: 10分の1 */
  // Ferocity also buffs shikigami, shadow clones and support turrets, once per hit.
  dmg=HuntRules.damage(dmg,challenge.killStreak||0,hunt.ferocity);
  /* no under-level damage reduction anywhere: the level
     gap is the HP and attack gap itself. The one boss
     modifier left is the exposed window, a flat reward
     for dodging the big attack, the same at any level. */
  if(g.isBoss&&g.areaIdx!==6&&source!=="shiki"){
    if(g.exposed>game.elapsed)dmg*=1.65;
    if(source==="melee"&&!hasLOS(player.x,player.z,g.x,g.z))return false;
  }
  if((source!=="shiki"&&source!=="clone"&&source!=="support")||!hunt.lastHit||game.elapsed-(hunt.heroHitAt??-9)>.6){hunt.lastHit=g;hunt.hitAt=game.elapsed;}
  if(source!=="shiki"&&source!=="clone"&&source!=="support")hunt.heroHitAt=game.elapsed;
  g.hp=Math.max(0,g.hp-dmg);weapon.hits++;
  recordCombatHit(g,style,attackId,hitX,hitY??hitAimY(g),hitZ);
  /* the boss at half life turns: a roar, fire gathering
     sooner and oftener, harder hits. The warning itself
     never goes away — it only shortens. */
  if(g.isBoss&&!g.enraged&&g.hp>0&&g.hp<=g.maxHp*0.5){
    g.enraged=true;
    g.shotCd=Math.min(g.shotCd==null?1.2:g.shotCd,1.2);
    spawnHitBurst(g.x,groundHeightAt(g.x,g.z)+2.2,g.z,60);
    if(source!=="shiki"&&source!=="clone"&&source!=="support"&&dist2d(g.x,g.z,player.x,player.z)<38)
      game.shock=Math.max(game.shock,0.55);
    if(typeof sndScreamCall==="function")
      sndScreamCall(g,dist2d(g.x,g.z,player.x,player.z));
  }
  showHpGauge(g);
  // Feedback is aggregated once after physics; no remote camera impulses.
  if(g.hp<=0){
    hideTelegraph(g);g.atkPhase=0;g.dead=true;g.deadT=0.8;
    // Only the training boss starts a clock. All other dead enemies wait.
    g.respawnT=0;
    g.state="wander";g.speedNow=0;g.flankT=0;
    g.awareness=0;
    /* she does not vanish on the hit: she folds, sinks and
       comes apart over most of a second, then is gone */
    // Death debris is emitted by the aggregate feedback slot.
    if(!g.isBoss&&Math.random()<enemyDropChance(g))
      spawnEnemyDrop(g.x,g.z,kindOf(g).id==="god");
    assignChallengeRender();
    var bonus=0;
    weapon.kills++;
    challenge.kindKills=challenge.kindKills||{};
    const defeated=recordKill(g);
    const paid=g.xpValue;
    challenge.lastTargetXp=paid;if(g.isBoss)challenge.lastBossXp=paid;showKillBanner(kd0,defeated);
    if(kd0.strong)challenge.strongKills=
      (challenge.strongKills||0)+1;
    challenge.bonusSec=(challenge.bonusSec||0)+bonus;
    challenge.score=challengeScoreNow();
    game.score=challenge.score;
    var kClock=challenge.killClock||0;
    challenge.killStreak=
      (kClock-(challenge.lastKillClock==null?-99:
        challenge.lastKillClock)<=6)?
        (challenge.killStreak||0)+1:1;
    challenge.lastKillClock=kClock;
    challenge.lastXpGain=paid;
    challenge.lastStealthMul=challenge.lastStreakMul=1;
    if(g.isBoss&&challenge.areaMode){
      challenge.bossDown=true;challenge.bossKilledNow=true;
      spawnEnemyDrop(g.x,g.z);
      spawnEnemyDrop(g.x+1.6,g.z);
      spawnHitBurst(g.x,groundHeightAt(g.x,g.z)+1.6,g.z,70);
      game.shock=Math.max(game.shock,0.7);
      game.fovPulse=Math.max(game.fovPulse||0,0.9);
      sndBell();
      if(g.areaIdx===ARENA_INDEX){
        g.respawnT=ARENA_RETURN_DELAY;
        /* no choice in the arena: one of the four dropping
           boons (never haste) lands at random on the spot,
           and a held rank pays nothing, so farming a fixed
           rank cannot stack boons. The wave returns three
           seconds after the kill. */
        if(!challenge.rankHold)
          takeSupply(DROP_BOONS[Math.floor(
            Math.random()*DROP_BOONS.length)].key);
      }else{
        g.respawnT=1e9;g.bossAwaitCycle=true;
        bossesDown[hunt.chapter]=true;hunt.pending.push(hunt.chapter);
        for(const bg of challenge.ghosts)if(!bg.isBoss){
          bg.dead=true;bg.respawnT=1e9;hideTelegraph(bg);releaseChallengeRender(bg)
        }
        toast(hunt.chapter===9?'十面制圧':'ボス撃破　残り'+(9-hunt.chapter)+'体',1.8);
      }
      assignChallengeRender();drawMinimap();
    }
    campPressure(g.isBoss?0.5:0.36);
    gainXp(paid);
    if(g.isBoss)saveRun();
    if(hunt.blood){challenge.life=Math.min(challenge.lifeMax,challenge.life+Math.ceil(.01*hunt.blood*challenge.lifeMax));updateLifeUI()}
    /* the shared centre rank rises when the arena
       boss falls, landing on the returning wave in
       advanceArenaReturn -- not on a kill count */
    return true;
  }
  g.noiseOnly=false;g.sawAt=game.elapsed;
  g.awareness=1;g.clueAgo=0;
  g.lastX=player.x;g.lastZ=player.z;g.lastAgo=0;g.repathT=0;
  if(g.state!=="chase"){g.state="chase";stats.detections++;}
  /* a survivor of a stationary attacker does not walk back
     into the same arc: she comes around the side */
  if(!g.isBoss&&!g.atkPhase&&!(g.flankT>0)&&((challenge.campHeat||0)>0.45||(player.speedNow||0)<0.7))
    assignFlank(g,Math.random()<0.5?-1:1,rand(5,8));
  if((kd0.strong||kd0.id==="areaBoss")&&g.shotCd!=null)
    g.shotCd=Math.min(g.shotCd,1.3);
  if(kd0.id==="screamer")challengeScream(g);
  return false;
}
/* death is not the end — three times. The hero comes
   back at the place's entry, life full, level and
   experience kept, with three invulnerable seconds to
   move; the hunt resets around her and the clock (the
   score, in seconds) keeps running. Dying also buys
   the centre back: the shared centre rank drops by
   one (the whole arena halves, never below rank 0),
   and the kill count toward the next rank resets.
   Outer areas and their bosses keep their spec.
   But revives
   are three per run: the fourth death is game over and
   the result is the seconds, nothing else. */
function lastDamageSummary(){const d=challenge.lastDamageDetail;return d?d.name+' Lv '+fmtNum(d.lv)+'　'+d.skill+' ／ 被弾前HP '+fmtNum(d.hp)+'　威力 '+fmtNum(d.damage)+(d.pierce?'（金剛無効）':''):'';}
function heroRespawn(){
 resetSpecialInput();
 if(game.mode!=='playing'||hunt.pending.length)return false;
 const drill=challenge.areaIndex===6;
 if(!challenge.revivesLeft)return finishFall();
 runSavePhase="fallen";challenge.life=0;updateLifeUI();pauseGame();$('pauseScreen').classList.remove('on');
 const box=$('fall');box.hidden=false;
 $('fallScene').textContent='第'+(hunt.chapter+1)+'面　'+routeName()+'　／　Lv '+fmtNum(hero.level);
 $('fallTitle').textContent=drill?'修行中に力尽きた':'力尽きた';
 $('fallHelp').textContent=lastDamageSummary()+'　復活は残り'+challenge.revivesLeft+'回。本編・修行のどちらを選んでも1回消費します。';
 $('again').textContent=drill?'本編に戻る':'復活する';
 $('train').textContent=drill?'修行を続ける':'修行する';
 box.onclick=e=>{
   let b=e.target.closest('button');if(!b||box.hidden)return;
   box.hidden=true;
   if(b.id==='giveUp'){document.body.classList.remove('paused');finishFall();return}
   const next=b.id==='train'?6:roadArea();
   challenge.revivesLeft--;
   resetAfterFall();
   if(next!==challenge.areaIndex)travel(next);else{runSavePhase="entry";resumeGame();saveRun();}
   challenge.invulnT=3;updateLifeUI();
   notifyHunt('復活　3秒間無敵　／　残り'+challenge.revivesLeft+'回',2.8)
 };
 return false
}
function finishFall(){
 const detail=lastDamageSummary();challenge.life=0;challenge.score=game.score=challengeScoreNow();updateLifeUI();endGame(false);if($('deathDetail'))$('deathDetail').textContent=detail;return false
}
function resetAfterFall(){
 resetStageCues();
 challenge.lastDamageDetail=null;resetCombatFeedback();
 if(challenge.areaIndex===0&&hunt.chapter===0){
   const b=challenge.boss,p=entryPoint(0);
   if(b&&!b.dead&&Math.hypot(b.x-p.x,b.z-p.z)<16){
     b.x=0;b.z=p.z+19;b.distNow=19;b.lungeT=0;b.atkPhase=0;b.atkTargetSh=null;hideTelegraph(b);
   }
 }

 challenge.deaths=(challenge.deaths||0)+1;
  challenge.killStreak=0;challenge.lastKillClock=-99;
  
  /* the centre halves as one: shared rank minus one,
     living ghosts re-spec'd, the dead returning at
     the lowered rank when their wait ends */
  if(challenge.areaIndex===6&&(challenge.arenaRank||0)>0){
    challenge.arenaRank--;
    respecArenaGhosts();
  }
  challenge.lifeMax=heroLifeMax();
  challenge.life=challenge.lifeMax;
  challenge.invulnT=3;
  atEntry(challenge.areaIndex);
  /* reviving in the arena is a fresh start at the west
     edge: clear the same 100m around it, so the wave
     that killed her is not standing on the spawn */
  if(challenge.areaIndex===ARENA_INDEX&&W.mapRuntime)
    placeIndependentRoster();
  player.crouch=false;player.hiddenMode=false;
  player.hiddenEffective=false;player.hideZoneRef=null;
  player.lookBack=false;player.hurtBoostT=0;
  $("slit").style.display="none";
  $("flash").style.opacity=0;
  $("vignette").style.opacity=0;
  game.hurtT=0;game.shock=Math.max(game.shock,0.5);
  game.camYawSm=null;
  challenge.ghosts.forEach(function(g){
    if(g.dead)return;
    g.awareness=0;g.seesNow=false;
    g.lastAgo=99;g.clueAgo=99;g.flankT=0;
    g.flameChargeT=0;
    if(g.state==="chase"||g.state==="search")
      g.state="wander";
  });
  clearChallengeGear();
  weapon.cd=0;weapon.buffered=false;weapon.combo=0;
  /* smaller, paler bodies for the halved multipliers:
     every pooled body is re-lent so size and colour
     match the strength that is actually there now */
  challenge.ghosts.forEach(function(g){
    releaseChallengeRender(g);});
  challenge.mainKind=null;
  assignChallengeRender();
  updateLifeUI();updateHeroUI();updateKillTally();
  ensureHudVisible();drawMinimap();
  $("deathBanner").classList.remove("show");
  sndBell();
  return true;
}
/* one hit, not the end: life falls, you are knocked clear,
   she staggers, and for a short breath nothing can touch
   you again. At zero the hero respawns while revives
   remain; the fourth death ends the run. */
function challengeDamagePlayer(g,reason,dmgMul,skill){
  if(!challenge.active||game.mode!=="playing"||hunt.pending.length)return false;
  if(game.grace>0||challenge.invulnT>0||playerProtected())
    return false;
  if((g.hitCd||0)>0)return false;
  if(player.hiddenMode&&player.hiddenEffective&&
     reason!=="breath")return false;
  if(game.elapsed<hunt.damageReadyAt)return false;
  var wasHidden=player.hiddenMode;
  var hitX=player.x,hitZ=player.z;
  var atk=kindOf(g);
  if(g.isBoss)g.bossSeen=true;
  var dmgTaken=reason==="breath"?
    Math.max(12,Math.round((g.atkValue||18)*0.8)):
    Math.round((g.atkValue||18)*(dmgMul||1));
  /* an enraged boss hits harder hand to hand; her flame
     carries its own increase and is not counted twice */
  if(g.isBoss&&bossEnraged(g)&&reason!=="orb")
    dmgTaken=Math.round(dmgTaken*1.3);
  /* No per-hit cap as a share of maximum life: what lands
     is the enemy's own attack (atkValue, scaled above by
     the source multiplier / breath 0.8 / enraged-boss 1.3)
     times the defence corrections -- Kongou armour
     x0.97 per stack, then the katana duel x0.4 -- with
     only the shared 0.35s recovery gate (damageReadyAt,
     set below) spacing hits from every source. Exception:
     meteor and gravehand ignore both Kongou and the duel
     reduction, so their full attack lands. */
  dmgTaken=Math.max(1,Math.round(dmgTaken*(reason==="meteor"||reason==="gravehand"?1:Math.pow(.97,hunt.armor))));
  if(weapon.kind==="katana"&&reason!=="meteor"&&reason!=="gravehand"&&HuntRules.duel(g,player,challenge.ghosts))
    dmgTaken=Math.max(1,Math.round(dmgTaken*.4));
  hunt.damageReadyAt=game.elapsed+.35;
  if(DEBUG_MODE)dmgTaken=0;
  if(dmgTaken>0)challenge.lastDamageDetail={name:atk.name,lv:g.monsterLevel||1,skill:skill|| (reason==='attack'?'通常攻撃':reason==='orb'?'投射攻撃':reason==='meteor'?'隕石':reason==='gravehand'?'引きずり込み':reason==='breath'?'接触':reason),damage:dmgTaken,hp:challenge.life,pierce:reason==='meteor'||reason==='gravehand'};
  challenge.life=Math.max(0,challenge.life-dmgTaken);
  challenge.hitsTaken++;
  challenge.lastHitKind=atk.id;challenge.lastHitDmg=dmgTaken;
  g.hitCd=CHALLENGE_HIT_INTERVAL;
  updateLifeUI();
  game.shock=1;game.fovPulse=Math.max(game.fovPulse||0,
    atk.id==="brute"?1.35:0.9);
  /* a brief red edge, gone in about 0.4s: life dots, knockback
     and the impact sound already say the hit landed */
  game.hurtT=0.4;
  $("flash").style.opacity=0;
  if(reason==="breath")sndBreath(true);
  sndImpact(atk.id==="areaBoss"?1.7:atk.id==="brute"?1.45:
    atk.id==="tough"?1.1:0.92);
  if(atk.id==="brute"||atk.id==="areaBoss")game.hurtT=0.55;
  ghost.x=g.x;ghost.z=g.z;ghost.ry=g.ry;
  if(challenge.life<=0){
    heroRespawn();
    return true;
  }
  if(wasHidden){
    player.hiddenMode=false;player.hiddenEffective=false;
    player.crouch=false;
    $("slit").style.display="none";
  }
  player.hurtBoostT=0;
  g.noiseOnly=false;g.sawAt=game.elapsed;
  g.awareness=1;g.lastX=hitX;g.lastZ=hitZ;
  g.lastAgo=0;g.clueAgo=0;g.state="chase";
  return true;
}
/* ---- organic undulation staging: fly swarm, travelling
   lumps, brute fluid spray. All sine-smooth, all pure
   staging: no damage, no hit judgement, and the LOD
   block hides every one of them past 34m. ---- */
function animateFlies(flies,t){
  if(!flies||!flies.visible)return;
  flies.children.forEach(function(pts,li){
    var attr=pts.geometry.getAttribute("position");
    var base=pts.userData.flyBase;
    if(!attr||!base)return;
    var arr=attr.array;
    for(var i=0;i<arr.length;i+=3){
      var sd=i*1.37+li*4.1;
      arr[i]=base[i]+Math.sin(t*3.1+sd)*0.14+
        Math.sin(t*7.3+sd*2.7)*0.045;
      arr[i+1]=base[i+1]+Math.sin(t*4.3+sd*1.9)*0.11+
        Math.sin(t*9.1+sd)*0.03;
      arr[i+2]=base[i+2]+Math.cos(t*2.7+sd*1.3)*0.14+
        Math.cos(t*6.1+sd*2.3)*0.045;}
    attr.needsUpdate=true;});
  var fp=1+Math.sin(t*2.9)*0.05;
  flies.scale.set(fp,1,fp);
}
function animateLump(lump,t,amp){
  if(!lump||!lump.visible)return;
  lump.children.forEach(function(lm,li){
    var a=t*(li?0.62:0.9)+(li?2.6:0);
    var pulse=(1.05+Math.sin(t*2.6+li*3.1)*0.45)*amp;
    lm.position.set(Math.sin(a)*0.4,
      1.28+Math.sin(t*1.25+li*2.2)*0.46,
      Math.cos(a)*0.36);
    lm.scale.set(0.55*pulse,0.72*pulse,0.55*pulse);});
}
function animateSpray(spray,t){
  if(!spray)return;
  var pts=spray.children[0];
  if(!pts)return;
  var cycle=4.6,burst=1.15,phase=t%cycle;
  if(phase>burst){pts.visible=false;return;}
  pts.visible=true;
  var attr=pts.geometry.getAttribute("position");
  var seeds=pts.userData.spraySeeds,arr=attr.array;
  for(var i=0;i<seeds.length;i++){
    var sd=seeds[i],lt=phase-sd[4];
    if(lt<=0){arr[i*3]=0;arr[i*3+1]=-10;arr[i*3+2]=0;
      continue;}
    var r=sd[2]*2.1*lt;
    arr[i*3]=sd[0]*r+0.28;
    arr[i*3+1]=Math.max(0.03,
      sd[5]+sd[3]*lt-2.7*lt*lt);
    arr[i*3+2]=sd[1]*r;}
  attr.needsUpdate=true;
  pts.material.opacity=0.85*(1-phase/burst);
}
function animateBlood(blood,t){
  if(!blood||!blood.visible)return;
  var pts=null;
  blood.children.forEach(function(c){if(c.isPoints)pts=c;});
  if(!pts)return;
  var attr=pts.geometry.getAttribute("position");
  var seeds=pts.userData.bloodSeeds,arr=attr.array;
  if(!attr||!seeds)return;
  for(var i=0;i<seeds.length;i++){
    var sd=seeds[i],u=((t+sd[3])%sd[2])/sd[2];
    var y;
    if(u<0.55)y=2.3-0.38*(u/0.55); /* trickle down the cheek */
    else{var f=(u-0.55)/0.45;y=1.92-1.86*f*f;} /* detach, fall */
    arr[i*3]=sd[0];
    arr[i*3+1]=y<0.04?-10:y;
    arr[i*3+2]=sd[1];}
  attr.needsUpdate=true;
}
/* still's melted skin: each flap slowly stretches
   under its own weight and sways a little, the blob
   at its tip riding the stretch. Viscous, never
   jerky; absolute values from stored bases, so no
   accumulation across frames. */
function animateMelt(melt,t){
  if(!melt||!melt.visible)return;
  melt.children.forEach(function(m){
    var b=m.userData.meltBase,seed;
    if(b){
      seed=b[5];
      var st=1+Math.sin(t*0.55+seed)*0.34+
        Math.sin(t*0.23+seed*2.7)*0.16;
      m.scale.set(b[4],b[3]*st,b[4]*0.62);
      m.position.set(b[0]+Math.sin(t*0.8+seed)*0.012,
        b[1]-b[3]*(st-1)*0.36,b[2]);
      m.rotation.z=Math.sin(t*0.7+seed*1.9)*0.07;
      return;}
    var tp=m.userData.meltTip;
    if(tp){
      seed=tp[5];
      var st2=1+Math.sin(t*0.55+seed)*0.34+
        Math.sin(t*0.23+seed*2.7)*0.16;
      m.position.set(tp[0]+Math.sin(t*0.8+seed)*0.02,
        tp[1]-tp[3]*0.36*st2,tp[2]);
      var sq=1+Math.sin(t*0.55+seed-0.6)*0.12;
      m.scale.set(tp[4]*0.85/sq,tp[4]*1.5*sq,tp[4]*0.6);}});
}
function animateMeltAll(kit,t){
  if(!kit)return;
  animateMelt(kit.kitMelt,t);
  animateMelt(kit.kitMeltL,t);
  animateMelt(kit.kitMeltR,t);
}
/* the people packed in the wall: each wriggles in its
   hole on its own slow cycle -- shifting, twisting,
   pushing a little further out of the plaster and
   sinking back, head lolling, arm groping -- never in
   time with the others, all sine-smooth. Absolute
   values from stored bases, so no accumulation. */
function animateWallCrowd(crowd,t){
  if(!crowd||!crowd.visible)return;
  crowd.children.forEach(function(person){
    var b=person.userData.wallPerson;
    if(!b)return;
    var sd=b[4];
    var push=Math.sin(t*0.62+sd*2.1)*0.5+
      Math.sin(t*1.13+sd*3.7)*0.3;
    person.position.set(
      b[0]+Math.sin(t*0.83+sd*1.9)*0.07,
      b[1]+Math.sin(t*0.71+sd*2.6)*0.08,
      push*0.13);
    person.rotation.z=b[2]+
      Math.sin(t*0.58+sd*2.3)*0.26+
      Math.sin(t*1.31+sd)*0.05;
    person.rotation.x=Math.sin(t*0.47+sd*3.1)*0.09;
    var br=b[3]*(1+Math.sin(t*1.05+sd*4.2)*0.09);
    person.scale.set(br,br,br);
    person.children.forEach(function(part){
      if(part.userData.wallHead){
        part.rotation.z=Math.sin(t*0.9+sd*2.8)*0.34;
        part.rotation.x=Math.sin(t*0.66+sd*1.4)*0.22;
        part.position.z=0.26+
          Math.max(0,Math.sin(t*0.62+sd*2.1))*0.07;}
      else if(part.userData.wallArm){
        var as=part.userData.wallArm;
        part.rotation.z=as*(0.75+
          Math.sin(t*1.02+sd*3.3)*0.3);
        part.rotation.x=-0.55+
          Math.sin(t*0.79+sd*1.8)*0.34;}
      else if(part.userData.wallHand){
        var hs=part.userData.wallHand;
        part.position.set(
          hs*(0.58+Math.sin(t*1.02+sd*3.3)*0.07),
          0.2+Math.sin(t*1.24+sd*2.5)*0.09,
          0.52+Math.sin(t*0.79+sd*1.8)*0.08);
        part.rotation.z=Math.sin(t*1.6+sd)*0.4;}});});
}
function updateChallenge(dt){
  if(challenge.worldMode&&!W.mapRuntime&&game.mode==="playing"){
    var curArea=areaAtPos(player.x,player.z);
    if(curArea!==challenge.areaIndex){
      let edge=clampToDistrict(challenge.areaIndex,player.x,player.z,.65);
      player.x=edge.x;player.z=edge.z;curArea=challenge.areaIndex;
      notifyHunt(curArea===6?'中央の帰還地点を踏むと本編へ戻る':'主を倒すと次の土地へ進める',1.3)
    }
  }
  advanceArenaReturn(dt);
  /* the way back from the arena is on foot: stand in
     the marked ring at the very centre (0,0) for a
     second and the road takes her back to the current
     chapter -- the next stage after a clear, the same
     stage after a fall. The one-second stand keeps a
     boss fight across the centre from ending the
     training by accident. */
  if(challenge.areaIndex===ARENA_INDEX&&W.mapRuntime&&
     game.mode==="playing"&&!hunt.pending.length&&!booting){
    if(Math.hypot(player.x,player.z)<=2.6){
      hunt.returnT=(hunt.returnT||0)+dt;
      if(hunt.returnT>=1){hunt.returnT=0;travel(roadArea());return 99;}
      notifyHunt('帰還中…　輪の外に出ると止まる',.3);
    }else hunt.returnT=0;
  }else hunt.returnT=0;
  challenge.killClock=(challenge.killClock||0)+dt;
  updateArt();if(game.mode!=="playing")return 99;
  if(challenge.killStreak&&
     challenge.killClock-(challenge.lastKillClock||0)>6)
    challenge.killStreak=0;
  updateCampPressure(dt);
  if(game.mode==="playing"&&!player.hiddenMode)
    challenge.weaponTime=(challenge.weaponTime||0)+dt;
  if(challenge.invulnT>0){
    challenge.invulnT=Math.max(0,challenge.invulnT-dt);
    if(challenge.invulnT===0)updateLifeUI();
  }
  challenge.renderT-=dt;
  if(challenge.renderT<=0||_renderAssignDirty)
    assignChallengeRender();

  updateBGM();

  if(_killBannerPending){
    var pend=_killBannerPending;_killBannerPending=null;
    showKillBanner(pend.kd,pend.count);}
  var noiseR=challengeNoiseRadius();
  var speedMul=challengeSpeedMul();
  var nearest=null,nearestD=1e9;
  var frameNo=game.frameNo||0;
  var prot=playerProtected();
  updateHpGauges(dt);
  updateChallengeGear(dt);
  /* budgeted repaths, chase and nearest first, so a flank or
     a search finds the way around buildings without a hitch */
  challenge.pathTokens=Math.min(3,
    (challenge.pathTokens||0)+dt*10);
  challenge.pathScanT=(challenge.pathScanT||0)-dt;
  if(challenge.pathTokens>=1&&challenge.pathScanT<=0){
    challenge.pathScanT=0.22;
    var want=[];
    challenge.ghosts.forEach(function(g){
      if(g.dead||g.staggerT>0||g.lureUntil>game.elapsed)return;
      var tx2=g.state==="wander"?g.tx:g.lastX;
      var tz2=g.state==="wander"?g.tz:g.lastZ;
      if(g.flankT>0&&g.state!=="wander"){
        var fp2=flankPoint(g);tx2=fp2.x;tz2=fp2.z;}
      if(challenge.worldMode&&g.areaIdx>=0){
        var tc2=clampToDistrict(g.areaIdx,tx2,tz2,1.5);
        tx2=tc2.x;tz2=tc2.z;}
      var td=dist2d(g.x,g.z,tx2,tz2);
      if(td<4)return;
      var pd=dist2d(g.x,g.z,player.x,player.z);
      if(g.state==="wander"&&pd>95)return;
      var moved=g.pathTx==null?99:
        dist2d(g.pathTx,g.pathTz,tx2,tz2);
      var need=!g.path||g.pathDone||moved>9||
        ((g.repathT||0)<=0&&moved>4);
      if(!need)return;
      var pri=g.state==="chase"?0:g.state==="search"?1:
        g.wanderToward?2:3;
      want.push({g:g,tx:tx2,tz:tz2,pri:pri,pd:pd});
    });
    want.sort(function(a,b){
      return a.pri-b.pri||a.pd-b.pd;});
    for(var wi=0;wi<want.length&&challenge.pathTokens>=1;wi++){
      challenge.pathTokens-=1;
      challengeSetPath(want[wi].g,want[wi].tx,want[wi].tz);
    }
    challenge.pathQueue=want.length;
  }
  /* no limit on how many may hunt or press in at once:
     every ghost who finds you comes, and a surrounding
     crowd all strikes. Attack values are untouched;
     separation alone keeps bodies from stacking. */
  var chaseCount=0;
  challenge.ghosts.forEach(function(g){
    g.hasAttackSlot=true;
    if(!g.dead&&!g.isBoss&&g.state==="chase")chaseCount++;});
  challenge.chaseCount=chaseCount;
  challenge.attackSlots=chaseCount;
  /* separation hash (5m cells): the old all-pairs scan was
     ~606 checks per updated ghost, the single largest CPU
     cost in a normal-density world */
  if(!challenge._sepCells){
    challenge._sepCells=new Map();
    challenge._sepPool=[];}
  var sepCells=challenge._sepCells;
  sepCells.forEach(function(cell){
    cell.length=0;challenge._sepPool.push(cell);});
  sepCells.clear();
  for(var sci=0;sci<challenge.ghosts.length;sci++){
    var scg=challenge.ghosts[sci];
    if(scg.dead)continue;
    var skey=(Math.floor(scg.x/5)+64)*256+
      (Math.floor(scg.z/5)+64);
    var scell=sepCells.get(skey);
    if(!scell){
      scell=challenge._sepPool.pop()||[];
      sepCells.set(skey,scell);}
    scell.push(scg);
  }
  challenge.ghosts.forEach(function(g){
    if(g.dead){
      if(g.deadT>0){
        g.deadT-=dt;
        if(g.obj&&g.renderKind!=="main"){
          var dp=clamp(1-g.deadT/0.8,0,1);
          g.obj.visible=true;
          g.obj.position.set(g.x,groundHeightAt(g.x,g.z)-dp*dp*1.15,g.z);
          g.obj.rotation.y=g.ry;
          g.obj.rotation.x=-0.15-dp*0.75;
          g.obj.rotation.z=0.1+dp*0.42;
          if(g.parts){
            if(g.parts.armL)g.parts.armL.rotation.x=0.4+dp*0.9;
            if(g.parts.armR)g.parts.armR.rotation.x=0.25+dp*0.7;
            if(g.parts.neck)g.parts.neck.rotation.z=0.4+dp*0.55;
            if(g.parts.hem){
              var dFlare=1+dp*0.35;
              g.parts.hem.scale.set(dFlare,1,dFlare);}
          }
        }
        if(g.deadT<=0)releaseChallengeRender(g);
      }
      return;
    }
    var d=dist2d(g.x,g.z,player.x,player.z);
    g.distNow=d;
    if(d<nearestD){nearestD=d;nearest=g;}
    if(g.atGate&&challenge.areaIndex===0){
      if(game.elapsed<2.85&&g.hp===g.maxHp&&d>3.2){
        const u=clamp((game.elapsed-1)/1.18,0,1);
        g.ry=.25+(Math.PI-.25)*u*u*(3-2*u);
        if(u>.3&&!g.doorSound){sndDoor(d,relPan(g.x,g.z));g.doorSound=true}
        g.speedNow=0;return
      }
      g.atGate=false;g.wanderT=.7;g.tx=g.x;g.tz=g.z;
    }
    /* far and unhurried: a stepped update with scaled dt.
       Perception ranges are far shorter than these bands, so
       nothing she could notice is skipped; a chase always
       runs at full rate. */
    var interval=1;
    if(g.state==="wander"&&g.staggerT<=0)
      interval=d>150?24:d>100?14:d>70?8:d>45?4:d>34?2:1;
    else if(g.state==="search"&&d>80&&g.staggerT<=0)
      interval=3;
    if(interval>1)interval*=qualityProfile().ghostStep;
    /* a ghost the army has claimed is in a fight
       however far from the hero it stands: her
       windups and strikes run near full rate, not on
       the far-wander clock, or the far battle would
       move in syrup while the bodies strike on time */
    if((g._shikiClaim||0)>0||g.atkPhase)
      interval=Math.min(interval,4);
    if(g.obj&&d<60)interval=1;
    if(interval>1&&((frameNo+g.index)%interval)!==0)return;
    var stepDt=dt*interval;
    /* perception: sight (field, range, line) or sound, nothing else */
    var sees=false,sightR=0;
    if(d<44&&!player.hiddenEffective&&game.grace<=0&&!prot){
      var fx=Math.sin(g.ry),fz=Math.cos(g.ry);
      var dx=(player.x-g.x)/(d||1),dz=(player.z-g.z)/(d||1);
      /* a street's width of sight, no more: crouching in
         cover, standing still and darkness buy real metres,
         and a wall between you ends it entirely */
      var concealed=player.crouch&&player.nearHide;
      /* sight is the kind's own: 肉壁 12m, 白装束 18m,
         焚児 22m, 忌蟲 35m, 嫻死 38m, the boss 28m */
      sightR=(kindOf(g).sight||18)*
        (player.crouch?0.62:1)*(concealed?0.55:1)*
        (player.dashing?1.1:1)*
        ((player.speedNow||0)<0.4?0.8:1);
      if(d<sightR&&fx*dx+fz*dz>Math.cos(g.gt.fov*0.78)&&
         losCached(g,g.x,g.z,player.x,player.z))sees=true;
    }
    var hears=false;
    if(noiseR>0&&game.grace<=0&&!prot){
      var hearR=noiseR*g.gt.hear;
      if(d<hearR){
        if(!losCached(g,g.x,g.z,player.x,player.z))hearR*=0.5;
        hears=d<hearR;
      }
    }
    g.seesNow=sees;
    /* close is close, whichever way she faces: footsteps,
       breath and presence give you away inside a few
       metres, so walking up behind her is an encounter,
       not a free pass. Crouching in cover shrinks it to
       almost nothing, and a true hide still works. */
    var proxR=(player.hiddenEffective||prot||
      game.grace>0)?0:
      (player.crouch&&player.nearHide)?3.2:
      player.crouch?4.6:7.5;
    var sensedClose=d<proxR&&
      (d<2.3||losCached(g,g.x,g.z,player.x,player.z));
    /* the barrier never ends a hunt: it is where she
       respawns, and she hunts straight through it */
    if(sees||hears||sensedClose){
      if(sees||sensedClose){g.noiseOnly=false;g.sawAt=game.elapsed;}
      else markNoiseHeard(g);
      g.clueAgo=0;g.lastAgo=0;
      if(sees||sensedClose){g.lastX=player.x;g.lastZ=player.z;}
      else{/* heard only: direction and a rough place */
        var herr=1.2+d*0.09,ha=rand(0,Math.PI*2);
        g.lastX=clampBoundX(player.x+Math.cos(ha)*herr);
        g.lastZ=clampBoundZ(player.z+Math.sin(ha)*herr);}
      var seeRate=lerp(1.25,0.32,clamp(d/Math.max(1,sightR),0,1));
      if(player.crouch&&player.nearHide)seeRate*=0.5;
      g.awareness=Math.min(1,g.awareness+stepDt*
        (sensedClose?(d<4?2.6:1.35):sees?seeRate:0.55));
      if(sensedClose&&d<(g.isBoss?5.5:3.8))
        g.awareness=Math.max(g.awareness,0.88);
      if(g.awareness>0.34&&g.state==="wander"){
        /* a glimpse or a sound: she comes to look, not yet
           certain. Breaking sight now still saves you. */
        g.state="search";g.searchBuilt=false;g.searchQueue=null;
        g.repathT=0;
      }
      if(g.awareness>0.72&&g.state!=="chase"){
        g.state="chase";stats.detections++;g.repathT=0;
        if(!g.isBoss)chaseCount++;
        g.searchBuilt=false;g.searchQueue=null;
        if(d<30)sndChaseStart();
        if(g.kind==="screamer")challengeScream(g);
        if(g.kind==="swift"&&d<30){
          g.swiftScreamCd=rand(6,11);
          sndSwiftScream(g,d);}
      }
    }else{
      g.clueAgo+=stepDt;g.lastAgo+=stepDt;
      g.awareness=Math.max(0,g.awareness-stepDt*0.09);
      if(g.noiseOnly&&
         game.elapsed-(g.lastHeardAt||0)>NOISE_FORGET_SEC){
        /* the sound stopped and she never saw you:
           the attraction ends here, about a second on */
        forgetNoise(g);
      }else if(g.state==="chase"&&g.lastAgo>5){
        g.state="search";stats.escapes++;
        g.searchBuilt=false;g.searchQueue=null;g.repathT=0;
      }else if(g.state==="search"&&g.lastAgo>34){
        g.state="wander";g.awareness=Math.min(g.awareness,0.25);
        g.flankT=0;pickChallengeWanderTarget(g);
      }
    }
    /* the screamer's cry: for its 5s every enemy knows
       exactly where the player is and comes straight;
       when it lapses, anyone not actually seeing or
       hearing the player forgets and wanders again */
    if(g.lureUntil>game.elapsed){
      g.noiseOnly=false;
      g.awareness=1;g.state="chase";
      g.lastX=player.x;g.lastZ=player.z;
      g.lastAgo=0;g.clueAgo=0;g.flankT=0;
    }else if(g.lureUntil){
      g.lureUntil=0;
      if(!sees&&!hears&&!sensedClose){
        g.state="wander";
        g.awareness=Math.min(g.awareness,0.25);
        g.searchBuilt=false;g.searchQueue=null;
        g.path=null;g.pathDone=false;g.repathT=0;
        pickChallengeWanderTarget(g);
      }
    }
    if(g.isBoss&&game.grace<=0&&!prot){
      g.bossCd-=stepDt;g.lungeCd-=stepDt;
      if(g.lungeT>0)g.lungeT-=stepDt;
      /* the boss holds her ground like the rest: no teleport,
         no free knowledge of where you are. She is found by
         her voice and the lights she passes, and a long loud
         camp is what brings her around the side. */
      if(g.state==="chase"&&sees&&d>4.2&&d<10.5&&
         g.lungeCd<=0&&g.staggerT<=0){
        g.lungeT=0.7;
        g.lungeCd=rand(4.5,6.5)*(bossEnraged(g)?0.65:1);
        challengeScream(g);
        if(d<26)game.shock=Math.max(game.shock,0.35);
      }
    }
    if(g.hitCd>0)g.hitCd-=stepDt;
    if(g.screamCd>0)g.screamCd-=stepDt;
    if(g.screamT>0)g.screamT-=stepDt;
    if(g.repathT>0)g.repathT-=stepDt;
    if(g.escapeT>0)g.escapeT-=stepDt;
    if(g.kind==="screamer"&&g.state==="chase"&&sees&&
       g.screamCd<=0)challengeScream(g);
    if(g.kind==="swift"){
      if(g.swiftScreamCd==null)g.swiftScreamCd=rand(1,4);
      if(g.swiftScreamCd>0)g.swiftScreamCd-=stepDt;
      else if(g.state==="chase"&&sees&&d<34){
        g.swiftScreamCd=rand(6,11);
        sndSwiftScream(g,d);}}
    if(g.kind==="tough"||(g.isBoss&&g.bossKindId==="tough")){
      if(g.wallGroanCd==null)g.wallGroanCd=rand(2,7);
      if(g.wallGroanCd>0)g.wallGroanCd-=stepDt;
      else if((g.state==="chase"||g.state==="search")&&d<30){
        g.wallGroanCd=rand(9,15);
        sndWallGroan(g,d);}}
    /* the strong throw spirit orbs; the red boss breathes
       flame in every area, but never without warning: she
       stops, raises both arms and the fire gathers over her
       hands for about a second, loud and lit, before it
       flies. Break sight, hide, step aside, or cut/shoot
       the flame out of the air — all four work. */
    /* still's gaze freeze is judged before attacks, so
       turning to face her seals a new strike this update
       rather than one update later; the full condition is
       spelled out at the movement code below. */
    g.watched=false;
    if(!g.isBoss&&g.kind==="still"&&d>2.4&&d<=50&&
       !player.hiddenMode&&!prot&&game.grace<=0){
      var pfx=-Math.sin(camYawNow()),pfz=-Math.cos(camYawNow());
      var lookDot=(pfx*(g.x-player.x)+pfz*(g.z-player.z))/(d||1);
      if(lookDot>Math.cos(Math.PI/6)&&
         losCached(g,g.x,g.z,player.x,player.z))
        g.watched=true;
    }
    if(g.shotCd==null)g.shotCd=rand(2.5,5);
    g.shotCd-=stepDt;
    /* the strong throw in every area alike: kind, not
       area, decides who shoots */
    var canShoot=g.isBoss&&!isCastingArt(g);
    updateGhostAttack(g,stepDt,d,sees);
    if(g.isBoss&&g.flameChargeT>0){
      if(g.staggerT>0||player.hiddenEffective||prot||
         game.mode!=="playing"){
        g.flameChargeT=0;g.shotCd=Math.max(g.shotCd,1.6);
      }else{
        g.flameChargeT-=stepDt;
        if(!(g.atkPhase===1&&g.atkDef?.area&&g.atkDef.type==="fan"))g.ry=angLerp(g.ry,
          Math.atan2(player.x-g.x,player.z-g.z),stepDt*2.2);
        if(g.flameChargeT<=0){
          g.flameChargeT=0;
          launchOrb(g);
          /* enraged, the flame comes near twice as often */
          g.shotCd=4.2*rand(0.9,1.2)/
            (1+(challenge.campHeat||0)*0.35)*
            (bossEnraged(g)?0.55:1);
        }
      }
    }else if(canShoot&&!g.atkPhase&&g.shotCd<=0&&g.staggerT<=0&&
       (g.state==="chase"||
        (g.state==="search"&&(challenge.campHeat||0)>=0.85))&&
       d>(g.isBoss?5.5:9)&&
       d<(g.isBoss?42:34)+(challenge.campHeat||0)*5&&(sees||(g.isBoss&&hasLOS(g.x,g.z,player.x,player.z)))&&
       game.mode==="playing"&&
       !player.hiddenMode){
      if(g.isBoss){
        /* the warning stays, enraged it only shortens:
           The same reaction scale applies to the flame.
           Break sight, hide, step aside, cut it down. */
        g.flameChargeMax=(bossEnraged(g)?0.68:0.92)*ATTACK_WINDUP_SCALE;
        g.flameChargeT=g.flameChargeMax;
        g.shotCd=2.2;
        sndFlameCharge(g,d,g.flameChargeMax);
        if(d<30)game.shock=Math.max(game.shock,0.3);
      }else if(challengeGear.orbs.filter(function(o){
          return !o.flame;}).length>=2){
        /* at most two spirit orbs in the air at once */
        g.shotCd=Math.max(g.shotCd,0.8);
      }else{
        launchOrb(g);
        g.shotCd=8.2*rand(0.9,1.25)/
          (1+(challenge.campHeat||0)*0.35);
      }
    }
    /* movement: chase the last clue, search it and the
       shadows near it, else patrol her territory and pause
       to listen. Speeds are calm; only the swift is fast. */
    var kd=kindOf(g);
    /* the still one: held in the centre of your view she
       is a statue; look away and she is already closer.
       The cone is about 60 degrees across (+-30 degrees
       from the camera's forward line) and reaches 50m,
       past her 38m sight and the 44m perception gate:
       freezing is about being watched, not about whether
       she has noticed you. A wall between you ends it,
       and point blank (2.4m or closer) she still strikes,
       so staring cannot pin her at arm's length. The
       screamer's cry overrides the freeze for its 5s. */
    var speed=0,tx=g.tx,tz=g.tz;
    if(g.flankT>0)g.flankT-=stepDt;
    if(g.staggerT>0){
      g.staggerT-=stepDt;speed=0;
      g.ry+=Math.sin(game.elapsed*26+g.index)*stepDt*2.4*
        (kd.id==="tough"?0.35:1);
    }else if(g.state==="chase"){
      tx=g.lastX;tz=g.lastZ;
      /* chase speed is the kind's own, in m/s, at every
         level and in every area: 肉壁 1.8, 混漢 2.2,
         忌蟲 2.6, 白装束 3.2, ボス 3.4, 嫻死 3.8,
         焚児 4.8 — her walk is 3.05, her dash 4.44 */
      speed=(kd.chaseSpeed||3.2)*
        (g.isBoss&&g.lungeT>0?1.28:1);
    }else if(g.state==="search"){
      tx=g.lastX;tz=g.lastZ;
      var clueD=dist2d(g.x,g.z,tx,tz);
      speed=(kd.chaseSpeed||3.2)*(clueD>24?0.76:0.5);
      if(g.searchPauseT>0){
        g.searchPauseT-=stepDt;speed=0;
        g.ry+=Math.sin(game.elapsed*0.9+g.index*1.7)*stepDt*0.55;
      }else if(clueD<2.7||(g.pathDone&&clueD<6)){
        if(!g.searchBuilt)buildChallengeSearch(g);
        if(g.searchQueue&&g.searchQueue.length){
          var nxt=g.searchQueue.shift();
          g.lastX=nxt.x;g.lastZ=nxt.z;tx=nxt.x;tz=nxt.z;
          g.searchPauseT=nxt.pause||0;
          g.path=null;g.pathDone=false;g.repathT=0;
          speed=(kd.chaseSpeed||3.2)*0.5;
        }else if(g.lastAgo>4){
          /* searched, and given up: back to her ground */
          g.state="wander";g.awareness=Math.min(g.awareness,0.25);
          g.flankT=0;pickChallengeWanderTarget(g);
          tx=g.tx;tz=g.tz;g.path=null;g.pathDone=false;
          speed=(kd.chaseSpeed||3.2)*0.4;
        }
      }
    }else{
      speed=(kd.chaseSpeed||3.2)*0.4;
      if(g.patrolPauseT>0){
        g.patrolPauseT-=stepDt;speed=0;
        g.ry+=Math.sin(game.elapsed*0.7+g.index*2.3)*stepDt*0.4;
        if(g.patrolPauseT<=0){
          pickChallengeWanderTarget(g);tx=g.tx;tz=g.tz;}
      }else{
        g.wanderT-=stepDt;
        if(dist2d(g.x,g.z,tx,tz)<3.4||g.wanderT<=0){
          g.patrolPauseT=rand(1.1,3);speed=0;
        }
      }
    }
    /* flank: come around the side and behind, not into the
       arc of the blade. Close in, or with the camp broken,
       she simply comes at you. */
    if(g.flankT>0&&g.state!=="wander"&&d>4.2&&g.staggerT<=0){
      var fp=flankPoint(g);tx=fp.x;tz=fp.z;
    }
    if((g.variant==="hunter"||g.isBoss)&&g.state==="chase"&&sees&&d>3&&d<21&&!g.atkPhase&&!(g.lureUntil>game.elapsed)){
      let aim=HuntRules.predict(player.x,player.z,player.velX,player.velZ,Math.min(1.25,d*.145));
      if(!pointBlocked(aim.x,aim.z,.4,true)){tx=aim.x;tz=aim.z}
      if(g.variant)speed*=1.22;
    }
    /* she never leaves her own ground: a chase that
       reaches the border becomes a search along it, and
       every target — chase, search, flank, patrol — is
       clamped inside her area before she moves */
    if(challenge.worldMode&&g.areaIdx>=0){
      if(g.state==="chase"&&!sees&&
         areaAtPos(player.x,player.z)!==g.areaIdx){
        g.state="search";g.searchBuilt=false;
        g.searchQueue=null;g.flankT=0;
      }
      var tc=clampToDistrict(g.areaIdx,tx,tz,1.5);
      tx=tc.x;tz=tc.z;
    }
    /* one base speed in every area; the kind's factor
       (boss 1.1x, swift 1.45x, brute 0.7x) is already in */
    speed*=speedMul*(g.speedBase||1)*(g.hasteUntil>game.elapsed?1.28:1)*
      (g._shikiSlowUntil>game.elapsed?(g._shikiSlowMul||1):1);
    if(g.flameChargeT>0)speed*=0.22;
    if(g.atkPhase===1)speed*=0.1;
    if(g.atkPhase===2){
      speed=(ATTACK_DEF.swift.dashSpeed)*
        (g.isBoss?0.85:1)*
        (g._shikiSlowUntil>game.elapsed?(g._shikiSlowMul||1):1);
      tx=g.x+(g.atkDirX||0)*8;tz=g.z+(g.atkDirZ||0)*8;
      g.speedNow=speed;
    }
    if(speed>0){
      var sdx=tx-g.x,sdz=tz-g.z,sd=Math.sqrt(sdx*sdx+sdz*sdz);
      if(sd>0.1)speed*=slopeMul(g.x,g.z,sdx/sd,sdz/sd);
    }
    /* acceleration, not teleporting to full pace: she gathers
       speed, and a stagger or a pause really stops her */
    var accel=(g.state==="chase"?1.7:g.state==="search"?1.05:0.6)*
      (kd.id==="swift"?1.3:kd.id==="brute"?0.65:g.isBoss?0.8:1);
    g.speedNow=(g.speedNow||0)+clamp(speed-(g.speedNow||0),
      -3.4*stepDt,accel*stepDt);
    speed=g.speedNow;
    if((g.watched&&!(g.lureUntil>game.elapsed))||isCastingArt(g)||(g.atkPhase===1&&g.atkDef?.area)){speed=0;g.speedNow=0;}
    /* separation: two of her never stack into one body */
    var sepX=0,sepZ=0,sepN=0;
    var gcx=Math.floor(g.x/5),gcz=Math.floor(g.z/5);
    for(var scx=-1;scx<=1;scx++)
    for(var scz=-1;scz<=1;scz++){
      var scell2=sepCells.get((gcx+scx+64)*256+(gcz+scz+64));
      if(!scell2)continue;
      for(var oi=0;oi<scell2.length;oi++){
        var o=scell2[oi];
        if(o===g||o.dead)continue;
        var odx=g.x-o.x,odz=g.z-o.z;
        var minSep=(g.isBoss||o.isBoss)?4.8:2.4;
        if(odx>minSep||odx<-minSep||odz>minSep||odz<-minSep)
          continue;
        var od=Math.sqrt(odx*odx+odz*odz);
        if(od>0.01&&od<minSep){
          sepX+=odx/od*(minSep-od);sepZ+=odz/od*(minSep-od);
          if(++sepN>=14){scx=2;break;}}
      }
    }
    if(sepX||sepZ){tx+=sepX*2.2;tz+=sepZ*2.2;}
    /* follow the route around the buildings; only cut straight
       to the target when the way is actually clear (seen, or a
       verified clear segment), never through a wall */
    var steerX=tx,steerZ=tz;
    var directOk=g.lureUntil>game.elapsed||
      (g.state==="chase"&&sees&&
        !(g.flankT>0&&d>4.2))||
      (dist2d(g.x,g.z,tx,tz)<26&&
       ((frameNo+g.index)%4===0?
        (g.directOk=ghostPathClear(g.x,g.z,tx,tz)):g.directOk));
    if(!directOk&&g.path&&g.path.length&&g.pathTx!=null&&
       (dist2d(g.pathTx,g.pathTz,tx,tz)<24||
        (g.pathI<g.path.length&&
         dist2d(g.path[g.pathI].x,g.path[g.pathI].z,tx,tz)<
         dist2d(g.x,g.z,tx,tz)+12))){
      while(g.pathI<g.path.length){
        var wp=g.path[g.pathI];
        if(challenge.worldMode&&g.areaIdx>=0&&
           areaAtPos(wp.x,wp.z)!==g.areaIdx){
          g.pathI++;continue;}
        var wd=dist2d(g.x,g.z,wp.x,wp.z);
        if(wd<1.7){g.pathI++;continue;}
        if(g.pathI+1<g.path.length&&wd<7&&
           ghostPathClear(g.x,g.z,g.path[g.pathI+1].x,
             g.path[g.pathI+1].z)){g.pathI++;continue;}
        break;
      }
      if(g.pathI>=g.path.length)g.pathDone=true;
      else{steerX=g.path[g.pathI].x;steerZ=g.path[g.pathI].z;}
    }
    if(challenge.worldMode&&g.areaIdx>=0){
      var sc3=clampToDistrict(g.areaIdx,steerX,steerZ,1.2);
      steerX=sc3.x;steerZ=sc3.z;}
    var mdx=steerX-g.x,mdz=steerZ-g.z;
    var md=Math.sqrt(mdx*mdx+mdz*mdz)||1;
    if(speed>0&&md>0.55){
      var want=Math.atan2(mdx,mdz);
      var turn=want-g.ry;
      while(turn>Math.PI)turn-=Math.PI*2;
      while(turn<-Math.PI)turn+=Math.PI*2;
      var turnRate=1.25*(kd.id==="swift"?1.35:kd.id==="brute"?0.68:
        kd.id==="tough"?0.85:1);
      g.ry+=clamp(turn,-stepDt*turnRate,stepDt*turnRate);
      var moved=false;
      var offs=[0,0.75,-0.75,1.5,-1.5];
      for(var oi=0;oi<offs.length&&!moved;oi++){
        var ma=g.ry+offs[oi];
        var nx=g.x+Math.sin(ma)*speed*stepDt;
        var nz=g.z+Math.cos(ma)*speed*stepDt;
        if(terrainStep(g.x,g.z,nx,nz,.38)&&!pointBlocked(nx,nz,0.38,true)){
          g.x=nx;g.z=nz;moved=true;
          if(offs[oi])
            g.ry+=clamp(offs[oi],-stepDt*1.5,stepDt*1.5);
        }
      }
      if(!moved){
        var ax=g.x+Math.sin(g.ry)*speed*stepDt;
        var az=g.z+Math.cos(g.ry)*speed*stepDt;
        if(terrainStep(g.x,g.z,ax,g.z,.38)&&!pointBlocked(ax,g.z,0.38,true)){g.x=ax;moved=true;}
        else if(terrainStep(g.x,g.z,g.x,az,.38)&&!pointBlocked(g.x,az,0.38,true)){g.z=az;moved=true;}
        else g.ry+=stepDt*1.1;
      }
      g.phase+=stepDt*(1.1+speed*1.55);
    }
    /* never outside the area, never inside a wall: knockback,
       separation and a bad route can all shove her somewhere
       she cannot be, and from there she never comes back */
    g.x=clampBoundX(g.x);g.z=clampBoundZ(g.z);
    clampGhostToZone(g,1.2);
    if(pointBlocked(g.x,g.z,0.38,true)||
       !isReachableGround(g.x,g.z)){
      var rec=nearestReachableGround(g.x,g.z);
      if(rec&&(Math.abs(rec.x-g.x)>0.01||
               Math.abs(rec.z-g.z)>0.01)){
        g.x=rec.x;g.z=rec.z;
        clampGhostToZone(g,1.2);
        g.path=null;g.pathDone=false;g.repathT=0;
        if(g.state==="wander")pickChallengeWanderTarget(g);
      }
    }
    /* pinned on a wall: repath at once, and if the route still
       cannot move her, step out to nearby open ground and come
       around from there. Never press the same wall forever,
       in any state — chase included. */
    g.stuckT+=stepDt;
    if(g.stuckT>2.2){
      var stuckMoved=dist2d(g.x,g.z,g.stuckX,g.stuckZ);
      if(speed>0&&stuckMoved<0.35&&!g.watched){
        challenge.stuckEvents=(challenge.stuckEvents||0)+1;
        g.path=null;g.pathDone=false;g.repathT=0;
        var esc=null,escScore=1e18;
        for(var ei=0;ei<20;ei++){
          var ea=ei/20*Math.PI*2+rand(-0.12,0.12);
          var ed=rand(5,10);
          var ex2=clampBoundX(g.x+Math.sin(ea)*ed);
          var ez2=clampBoundZ(g.z+Math.cos(ea)*ed);
          if(pointBlocked(ex2,ez2,0.7,true))continue;
          if(!ghostPathClear(g.x,g.z,ex2,ez2))continue;
          var score=dist2d(ex2,ez2,tx,tz)+rand(0,6);
          if(score<escScore){escScore=score;esc={x:ex2,z:ez2};}
        }
        if(esc){
          g.path=[esc];g.pathI=0;g.pathTx=tx;g.pathTz=tz;
          g.escapeT=4;g.repathT=1.1;
        }else if(g.state==="wander"){
          pickChallengeWanderTarget(g);
        }else if(g.state==="search"&&g.lastAgo>10){
          g.state="wander";pickChallengeWanderTarget(g);
        }
      }
      g.stuckT=0;g.stuckX=g.x;g.stuckZ=g.z;
    }
    /* no barrier push-out here: the ring is where she
       respawns, so she walks out of it (and back into
       it, after you) like any other ground */
    /* drawing: only pooled bodies near the player exist */
    var dNow=dist2d(g.x,g.z,player.x,player.z);
    g.distNow=dNow;
    /* the boss counts as met only when she has actually
       been on screen (or close enough to hear): until
       then she cannot be killed unseen (see
       damageChallengeGhost), so a high-level katana
       sector or arrow fan can never erase her before
       the first encounter */
    if(g.isBoss&&!g.bossSeen&&dNow<62){
      var seenNow=dNow<16;
      if(!seenNow&&hasLOS(player.x,player.z,g.x,g.z)){
        var cyaw=camYawNow();
        var cfx=-Math.sin(cyaw),cfz=-Math.cos(cyaw);
        var cdx=(g.x-player.x)/(dNow||1),
            cdz=(g.z-player.z)/(dNow||1);
        seenNow=(cfx*cdx+cfz*cdz)>0.05;
      }
      if(seenNow){
        g.bossSeen=true;
        if(game.mode==="playing"&&
           true){
          showBossBanner("");
          if(typeof sndScreamCall==="function")
            sndScreamCall(g,dNow);
        }
      }
    }
    if(g.obj&&g.renderKind!=="main"){
      var stagger=g.staggerT>0?clamp(g.staggerT/0.8,0,1):0;
      g.obj.visible=dNow>0.55;
      var visK=1-Math.exp(-16*dt);
      if(Math.abs(g.obj.position.x-g.x)>3||
         Math.abs(g.obj.position.z-g.z)>3)
        g.obj.position.set(g.x,g.obj.position.y,g.z);
      g.obj.position.x+=(g.x-g.obj.position.x)*visK;
      g.obj.position.z+=(g.z-g.obj.position.z)*visK;
      g.obj.position.y=0.05+
        groundHeightAt(g.obj.position.x,g.obj.position.z)+
        Math.sin(g.phase*2)*0.025*(kd.bob||1)-
        stagger*0.035;
      var yawT=g.ry+stagger*Math.sin(game.elapsed*24+g.index)*0.08;
      var yawD=yawT-g.obj.rotation.y;
      while(yawD>Math.PI)yawD-=Math.PI*2;
      while(yawD<-Math.PI)yawD+=Math.PI*2;
      g.obj.rotation.y+=yawD*visK;
      var screamPose=g.screamT>0?clamp(g.screamT/0.95,0,1):0;
      /* still: every joint locked at a wrong angle --
         baki-baki in pose, smooth in transition. Three
         tanh cycles hold each joint near one broken
         extreme, then ease it through to the other;
         the targets below feed the same exponential
         interpolation as every other pose, so nothing
         ever snaps frame to frame. Joint time stops
         while she is watched, so she freezes mid-break
         exactly as she freezes mid-step. Attack poses
         damp the arm terms so the strike still reads. */
      var jStill=kd.id==="still"||g.bossKindId==="still";
      if(jStill)g.jointT=(g.jointT||0)+(g.watched?0:dt);
      var jt=(g.jointT||0)+g.index*2.39;
      var j1=jStill?Math.tanh(3.4*Math.sin(jt*0.53)):0;
      var j2=jStill?Math.tanh(3.4*Math.sin(jt*0.37+2.1)):0;
      var j3=jStill?Math.tanh(3.4*Math.sin(jt*0.71+4.2)):0;
      var jAtk=(g.atkPhase===1||g.atkPhase===2||
        g.flameChargeT>0)?0.25:1;
      /* attack pose envelope: 0 at the strike, 1 at
         mid-swing, back to 0 as she recovers. Every
         family's strike reads off this one curve. */
      var atkEnv=g.atkPoseT>0?
        Math.sin(Math.PI*(1-g.atkPoseT/
          (g.atkPoseMax||0.45))):0;
      var atkKind=g.bossKindId||kd.id;
      var leanT2=(g.state==="chase"?0.19:g.staggerT>0?-0.58:0.07)+
        kd.lean-screamPose*0.34+j1*0.09+
        (g.isBoss&&g.lungeT>0?0.38:0)+
        (kd.wriggle?Math.sin(g.phase*2.3+1)*0.1:0);
      if(g.atkPhase===1&&atkKind==="tough")leanT2-=0.14;
      if(atkKind==="tough")leanT2+=atkEnv*0.62;
      if(atkKind==="normal")leanT2+=atkEnv*0.3-
        (g.atkPhase===1?0.08:0);
      if(atkKind==="swift"&&g.atkPhase===2)leanT2+=0.3;
      if(atkKind==="screamer")leanT2+=atkEnv*0.22;
      var rollT2=0.05+Math.sin(g.phase)*0.055*(kd.sway||1)*
        (g.watched?0.08:1)+j3*0.14+
        (kd.wriggle?Math.sin(g.phase*2.3)*0.27:0)+
        (g.staggerT>0?Math.sin(game.elapsed*30+g.index)*0.13:0);
      var poseK=1-Math.exp(-8*dt);
      g.obj.rotation.x+=(leanT2-g.obj.rotation.x)*poseK;
      g.obj.rotation.z+=(rollT2-g.obj.rotation.z)*poseK;
      if(g.parts){
        var reach=kd.armBase!=null?
          (g.state==="chase"?kd.armChase:kd.armBase):
          (g.state==="chase"?-1.08:-0.34)-kd.reach;
        reach-=screamPose*1.15+(g.isBoss&&g.lungeT>0?0.45:0);
        if(g.flameChargeT>0)reach=-2.55;
        if(g.atkPhase===1)reach=-2.7;
        if(g.atkPhase===2)reach=-1.5;
        /* normal: plain overhead swing, raised in the
           windup, chopped down through the strike.
           brute is deliberately untouched: wind up and
           swing as before. */
        if(atkKind==="normal"&&g.atkPoseT>0)
          reach=-2.45+atkEnv*2.75;
        var swingAmp=(g.watched?0.03:1)*(kd.swing||1)*
          (kd.kit&&kd.kit.bridge?0.4:
           kd.kit&&kd.kit.wall?0.35:1);
        var armK=1-Math.exp(-11*dt);
        if(g.parts.armL){
          /* still's left arm folds across her body */
          g.parts.armL.rotation.x+=(reach+
            Math.sin(g.phase)*0.36*swingAmp+stagger*1.05+
            (-0.3+0.55*j1)*jAtk*(jStill?1:0)-
            g.parts.armL.rotation.x)*armK;
          g.parts.armL.rotation.z+=(-(kd.spreadL!=null?
            kd.spreadL:(kd.armSpread||0.19))+
            Math.sin(g.phase*0.7)*0.06*swingAmp-stagger*0.18+
            (0.55+0.3*j2)*jAtk*(jStill?1:0)-
            g.parts.armL.rotation.z)*armK;}
        if(g.parts.armR){
          /* still's short right arm cocks out and back */
          g.parts.armR.rotation.x+=(reach*0.82-
            Math.sin(g.phase)*0.28*swingAmp+stagger*0.8+
            (0.5-0.75*j2)*jAtk*(jStill?1:0)-
            g.parts.armR.rotation.x)*armK;
          g.parts.armR.rotation.z+=((kd.spreadR!=null?
            kd.spreadR:(kd.armSpread||0.19))+0.04+
            Math.cos(g.phase*0.6)*0.06*swingAmp+stagger*0.14+
            (0.4+0.35*j1)*jAtk*(jStill?1:0)-
            g.parts.armR.rotation.z)*armK;}
        if(g.parts.neck){
          g.parts.neck.rotation.z+=(kd.neck+
            Math.sin(g.phase*0.43)*0.14*swingAmp+stagger*0.22+
            (jStill?Math.tanh(7*Math.sin(jt*0.9))*0.5+
              0.2*j1:0)-
            g.parts.neck.rotation.z)*armK;
          /* the neck hangs: a heavy forward droop that
             deepens and eases on the joint cycle */
          g.parts.neck.rotation.x+=((kd.neckPitch||0)-
            screamPose*0.62+
            (jStill?0.52+0.22*j2:0)-
            g.parts.neck.rotation.x)*armK;}
        if(g.parts.head){
          var cToP=Math.atan2(player.x-g.x,player.z-g.z)-g.ry;
          while(cToP>Math.PI)cToP-=Math.PI*2;
          while(cToP<-Math.PI)cToP+=Math.PI*2;
          if(kd.kit&&kd.kit.bridge){
            /* the bridge face never lets go of you: the
               head cranks around past where a neck should
               stop, whatever way the body is scuttling,
               and pitches to keep your eyes. Smooth
               exponential pursuit, no snapping. */
            var swHeadT=clamp(cToP,-2.75,2.75);
            var swYawD=swHeadT-g.parts.head.rotation.y;
            while(swYawD>Math.PI)swYawD-=Math.PI*2;
            while(swYawD<-Math.PI)swYawD+=Math.PI*2;
            g.parts.head.rotation.y+=swYawD*
              (1-Math.exp(-7*dt));
            var swPitchT=(g.state==="chase"?0.27:0.11)+
              (kd.headPitch||0)-
              Math.atan2((player.camH||1.62)-0.55,
                Math.max(1.2,dNow))*0.55+
              Math.sin(g.phase*1.6)*0.045-stagger*0.3;
            g.parts.head.rotation.x+=(swPitchT-
              g.parts.head.rotation.x)*(1-Math.exp(-6*dt));
            var swRollT=-g.obj.rotation.z*0.72+
              Math.sin(game.elapsed*0.9+g.index*2.39)*0.09-
              stagger*0.18;
            g.parts.head.rotation.z+=(swRollT-
              g.parts.head.rotation.z)*(1-Math.exp(-5*dt));
          }else{
            var cHeadT=kd.id==="still"?clamp(cToP,-1.45,1.45):
              (g.state==="chase"||g.seesNow||dNow<9||
              g.watched)?
              clamp(cToP,-1,1):
              Math.sin(g.phase*0.31)*0.38;
            /* still keeps her eyes on you through the
               broken neck: gaze target unchanged, only a
               slow twist rides on top of it */
            if(jStill)cHeadT+=0.18*j1;
            g.parts.head.rotation.y+=(cHeadT-g.parts.head.rotation.y)*
              (1-Math.exp(-(g.watched?9:4.5)*dt));
            g.parts.head.rotation.x=(g.state==="chase"?0.27:0.11)+
              (kd.headPitch||0)-screamPose*0.55+
              (jStill?0.34+0.18*j3+
                Math.tanh(5*Math.sin(jt*0.63+1.2))*0.12:0);
            g.parts.head.rotation.z=-0.13+Math.sin(g.phase*0.31)*0.06-
              stagger*0.18+
              (jStill?Math.tanh(7*Math.sin(jt*0.9+0.4))*0.5+
                0.15*j2:0);
          }}
        if(g.parts.hem){
          /* still's hips sit twisted against her waist */
          g.parts.hem.rotation.x+=(Math.sin(g.phase-1.2)*0.08+
            (g.state==="chase"?0.06:0)-stagger*0.1+
            0.16*j3-
            g.parts.hem.rotation.x)*armK;
          g.parts.hem.rotation.z+=(Math.cos(g.phase*0.83)*0.07+
            stagger*0.12+0.3*j2-g.parts.hem.rotation.z)*armK;
          var hflare=(kd.hem||1)*(1+Math.abs(Math.sin(g.phase))*0.05+stagger*0.08);
          g.parts.hem.scale.set(hflare,1,hflare);}
        if(g.parts.hairBack){
          g.parts.hairBack.rotation.x+=(Math.sin(g.phase-1.7)*0.07+
            (g.state==="chase"?0.08:0)-stagger*0.12-
            g.parts.hairBack.rotation.x)*armK;
          g.parts.hairBack.rotation.z+=(Math.sin(g.phase*0.57)*0.08+
            stagger*0.14+0.22*j1-g.parts.hairBack.rotation.z)*armK;}
        if(g.parts.kit){
          var orbO=g.parts.kit.kitOrb;
          if(orbO&&orbO.visible)
            orbO.position.y=2.42+
              Math.sin(game.elapsed*2.1+g.index*1.7)*0.09;
          var tailO=g.parts.kit.kitTail;
          if(tailO&&tailO.visible)
            tailO.rotation.y=Math.sin(g.phase*1.3)*0.22;
          var bannerO=g.parts.kit.kitBanner;
          if(bannerO&&bannerO.visible)
            bannerO.rotation.y=Math.sin(g.phase*0.9)*0.1;
        }
        if(kd.wriggle&&g.parts.wormSegs)
          g.parts.wormSegs.forEach(function(seg,si){
            if(!seg||!seg.userData.baseScale)return;
            var pulse=1+Math.sin(g.phase*3.1-si*1.05)*0.2;
            var bs=seg.userData.baseScale;
            seg.scale.set(bs[0]*pulse,bs[1]*(2-pulse)*0.92,
              bs[2]/pulse);
            seg.position.y=seg.userData.baseY+
              Math.max(0,Math.sin(g.phase*3.1-si*1.05))*0.09;});
        if(kd.kit&&kd.kit.bridge&&g.parts.bridgeLegs)
          g.parts.bridgeLegs.forEach(function(leg,li){
            if(!leg)return;
            /* diagonal spider gait: each leg plants and
               drags in turn, splaying outward on the
               plant, all sine-smooth */
            var lgPh=g.phase*1.6+(li?Math.PI:0);
            leg.rotation.x=Math.sin(lgPh)*0.3;
            leg.rotation.z=(li?1:-1)*
              (0.1+Math.max(0,Math.sin(lgPh+0.7))*0.16);
            leg.position.y=0.66+
              Math.max(0,Math.cos(lgPh))*0.07;});
        /* grotesque motion, per family: the interpolation
           stays smooth, the wrongness is in the motion
           itself -- snaps, asymmetry, breathing, scuttle */
        var gt=game.elapsed+g.index*2.39;
        if(jStill){
          /* uncanny valley, broken-jointed: the neck
             droop, head tilt, folded arms and twisted
             hips are all in the pose targets above, so
             the interpolation stays smooth and watched
             freezes the whole broken pose. Here only
             the torso slab counter-twists and the uneven
             eyes jitter under the hair. */
          if(g.parts.kit&&g.parts.kit.kitTwist){
            g.parts.kit.kitTwist.rotation.y=0.25*j2;
            g.parts.kit.kitTwist.rotation.z=0.12*j3;}
          if(g.parts.kit&&g.parts.kit.kitEyes)
            g.parts.kit.kitEyes.position.y=
              Math.sin(gt*7.3)*0.008;
          /* tearing the lump off her own hand: in the
             windup the long left arm crosses to the
             short right hand and pulls; at the throw
             the right arm flings forward and the left
             lets go */
          if(g.atkPhase===1&&g.atkDef&&
             g.atkDef.type==="throw"){
            if(g.parts.armL){
              g.parts.armL.rotation.x-=0.85;
              g.parts.armL.rotation.z+=0.95;}
            if(g.parts.armR){
              g.parts.armR.rotation.x-=0.55;
              g.parts.armR.rotation.z-=0.5;}}
          if(g.atkPoseT>0&&g.atkDef&&
             g.atkDef.type==="throw"){
            if(g.parts.armR)
              g.parts.armR.rotation.x+=atkEnv*2.1;
            if(g.parts.armL){
              g.parts.armL.rotation.x-=atkEnv*0.5;
              g.parts.armL.rotation.z+=atkEnv*0.4;}}
        }else if(kd.id==="normal"){
          /* wet and uneven: shoulders pump out of phase,
             the neck dips like something waterlogged, wet
             strands lag behind the sway */
          if(g.parts.armL)g.parts.armL.rotation.x+=
            Math.sin(gt*2.2)*0.11;
          if(g.parts.armR)g.parts.armR.rotation.x+=
            Math.sin(gt*2.2+2.6)*0.16;
          if(g.parts.neck){
            g.parts.neck.rotation.x+=
              Math.max(0,Math.sin(gt*1.1))*0.15;
            g.parts.neck.rotation.z+=Math.sin(gt*0.9+0.8)*0.06;}
          if(g.parts.kit&&g.parts.kit.kitWet){
            var wetO=g.parts.kit.kitWet;
            wetO.rotation.z=Math.sin(gt*1.7-0.9)*0.05;
            wetO.rotation.x=Math.sin(gt*1.3-0.6)*0.04;
            wetO.position.y=Math.sin(gt*2.2+1.4)*0.015;}
        }else if(kd.kit&&kd.kit.bridge){
          /* the charge: arch flattened, head thrust
             first, legs and arms scrabbling faster --
             the bridge itself comes at you */
          if(g.atkPhase===2){
            g.obj.rotation.x+=0.16;
            g.obj.position.y+=
              Math.abs(Math.sin(g.phase*3.2))*0.05;
            if(g.parts.head)g.parts.head.position.y+=0.06;
            if(g.parts.armL)g.parts.armL.rotation.x+=
              Math.sin(g.phase*3.2+Math.PI)*0.3;
            if(g.parts.armR)g.parts.armR.rotation.x+=
              Math.sin(g.phase*3.2)*0.3;}
          /* bridge scuttle: hips roll against the
             shoulders, arms plant opposite the legs,
             the arch breathes. Every term is a smooth
             sine of phase -- wrong, never jerky. */
          g.obj.rotation.z+=Math.sin(g.phase*1.6)*0.075;
          g.obj.rotation.x+=Math.sin(g.phase*1.6+1.1)*0.045;
          if(g.parts.armL){
            g.parts.armL.rotation.x+=
              Math.sin(g.phase*1.6+Math.PI)*0.42;
            g.parts.armL.rotation.z-=
              0.16+Math.max(0,Math.sin(g.phase*1.6+2.2))*0.2;}
          if(g.parts.armR){
            g.parts.armR.rotation.x+=
              Math.sin(g.phase*1.6)*0.42;
            g.parts.armR.rotation.z+=
              0.16+Math.max(0,Math.sin(g.phase*1.6+0.7))*0.2;}
          if(g.parts.kit&&g.parts.kit.kitArch){
            var archPulse=1+Math.sin(gt*2.3)*0.05+
              Math.sin(g.phase*1.6)*0.03;
            g.parts.kit.kitArch.scale.set(0.92,
              0.95*archPulse,1.85);}
          if(g.parts.head){
            var hb2=Math.sin(g.phase*1.6);
            g.parts.head.position.y=0.46+hb2*hb2*0.05;}
          if(g.parts.kit&&g.parts.kit.kitSpine)
            g.parts.kit.kitSpine.children.forEach(
              function(vert,vi2){
                var vp=1+Math.sin(gt*3.4-vi2*0.8)*0.16;
                vert.scale.set(0.34*vp,0.3*vp,0.42);});
        }else if(kd.id==="brute"){
          /* titan gait: the pair stays locked in its
             embrace and lurches forward on a slow, heavy
             stride -- whole body rolling side to side,
             long arms swinging far out of proportion,
             the second man lagging half a beat behind.
             All sine-smooth; the wrongness is the
             proportions and the weight, never jerk. */
          var tg=g.phase*0.82;
          var atkDamp=(g.atkPhase===1||g.atkPhase===2)?0.25:1;
          g.obj.rotation.z+=Math.sin(tg)*0.11*atkDamp;
          g.obj.rotation.x+=Math.sin(tg*2+0.6)*0.035*atkDamp;
          g.obj.position.y+=Math.abs(Math.sin(tg))*0.05*atkDamp;
          if(g.parts.armL){
            g.parts.armL.rotation.x+=
              Math.sin(tg+Math.PI)*0.62*atkDamp;
            g.parts.armL.rotation.z-=
              0.12+Math.max(0,Math.sin(tg+0.8))*0.18;}
          if(g.parts.armR){
            g.parts.armR.rotation.x+=
              Math.sin(tg)*0.62*atkDamp;
            g.parts.armR.rotation.z+=
              0.12+Math.max(0,Math.sin(tg+Math.PI+0.8))*0.18;}
          if(g.parts.kit&&g.parts.kit.kitDuo){
            var duoO=g.parts.kit.kitDuo;
            duoO.rotation.z=Math.sin(tg-0.55)*0.09*atkDamp;
            duoO.rotation.x=Math.sin(tg*2-0.4)*0.03*atkDamp;
            duoO.position.y=Math.abs(Math.sin(tg-0.55))*
              0.045*atkDamp;}
          if(g.parts.neck)g.parts.neck.rotation.z+=
            Math.sin(tg-0.3)*0.1;
          /* the third arm gropes on its own slow cycle,
             out of time with both men */
          if(g.parts.kit&&g.parts.kit.kitDuoExtra){
            var xd=g.parts.kit.kitDuoExtra;
            xd.rotation.z=Math.sin(gt*0.9+2.1)*0.16;
            xd.rotation.x=Math.sin(gt*0.7+0.6)*0.12;
            xd.position.y=Math.sin(gt*1.1+1.3)*0.03;}
          var br=1+Math.sin(gt*1.3)*0.03;
          if(g.parts.body)g.parts.body.scale.y=br;
        }else if(kd.kit&&kd.kit.wall){
          /* the wall does not walk: it grinds forward,
             rocking almost imperceptibly, arms pressing
             out of the plaster in slow alternation */
          g.obj.rotation.z+=Math.sin(gt*0.8)*0.02;
          g.obj.rotation.x+=Math.sin(gt*0.53+1)*0.012;
          if(g.parts.armL)g.parts.armL.rotation.x+=
            Math.sin(gt*0.8)*0.16;
          if(g.parts.armR)g.parts.armR.rotation.x+=
            Math.sin(gt*0.8+Math.PI)*0.16;
          if(g.parts.neck)g.parts.neck.rotation.x+=
            Math.sin(gt*0.8)*0.04;
          /* the mouth crack in the plaster slowly opens
             and closes, like the wall is breathing
             through it */
          if(g.parts.kit&&g.parts.kit.kitWallFace){
            var wf=g.parts.kit.kitWallFace;
            var mc=wf.children[2];
            if(mc)mc.scale.x=0.14+
              Math.max(0,Math.sin(gt*0.45))*0.13;
            wf.position.y=Math.sin(gt*0.8+0.4)*0.008;}
          if(g.parts.kit)
            animateWallCrowd(g.parts.kit.kitWallCrowd,gt);
          /* the topple: the whole wall falls toward
             you through the strike, the packed people
             reaching as it comes, then it rights
             itself. Lean is in leanT2 above. */
          if(g.atkPoseT>0){
            g.obj.rotation.z+=atkEnv*0.05;
            if(g.parts.armL)g.parts.armL.rotation.x-=
              atkEnv*0.7;
            if(g.parts.armR)g.parts.armR.rotation.x-=
              atkEnv*0.7;}
        }else if(kd.id==="screamer"){
          /* close or attacking, she thrashes: the whole
             worm body flails side to side and the head
             whips, throwing her flies forward */
          var thrash=(g.atkPhase===1||g.atkPoseT>0)?1:
            (g.state==="chase"&&dNow<7.5)?0.55:0;
          if(thrash){
            g.obj.rotation.z+=Math.sin(gt*23)*0.1*thrash;
            g.obj.rotation.x+=Math.sin(gt*19+1)*0.07*thrash;
            g.obj.position.y+=
              Math.abs(Math.sin(gt*21))*0.06*thrash;
            if(g.parts.head){
              g.parts.head.rotation.z+=
                Math.sin(gt*27)*0.2*thrash;
              g.parts.head.rotation.x+=
                Math.sin(gt*24+0.7)*0.14*thrash;}}
          /* jaw working even when silent; the clustered
             holes pulse with the worm segments, as if
             something under the skin is breathing */
          if(g.parts.mouth){
            var jawP=1+Math.max(0,Math.sin(gt*2.7))*0.35;
            g.parts.mouth.scale.y=(g.parts.mouth.userData.baseY??(g.parts.mouth.userData.baseY=g.parts.mouth.scale.y))*jawP;}
          if(g.parts.head)g.parts.head.rotation.z+=
            Math.sin(gt*3.1)*0.08;
          if(g.parts.kit&&g.parts.kit.kitCluster){
            var cp=1+Math.sin(g.phase*3.1)*0.13+Math.sin(gt*5.3)*0.05;
            g.parts.kit.kitCluster.scale.set(cp,cp,1);}
        }else if(kd.id==="god"){
          /* serene: slow float, no sway, halo light pulse
             is in the accent emissive already */
          g.obj.position.y+=0.06+Math.sin(gt*0.9)*0.05;
          g.obj.rotation.z*=0.3;
        }
        /* organic undulation for every family but the
           god: body parts wave out of phase with each
           other, like something soft moving under the
           surface. Amplitude follows the family: the
           worm writhes most, the wall barely breathes,
           the statue-still one least of the movers. */
        if(kd.id!=="god"){
          var uAmp=kd.id==="screamer"?1.2:
            kd.id==="tough"?0.25:kd.id==="still"?0.45:
            kd.id==="brute"?0.8:1;
          var uw1=Math.sin(gt*2.3),uw2=Math.sin(gt*3.9+1.7),
            uw3=Math.sin(gt*1.6+0.5);
          if(g.parts.body){
            var udw=kd.dressW||1;
            var ubx=(g.parts.lod?1.05:1)*udw,
              ubz=(g.parts.lod?0.88:1)*udw;
            g.parts.body.scale.set(
              ubx*(1+(uw1*0.085+uw2*0.05)*uAmp),
              1+uw3*0.05*uAmp,
              ubz*(1-(uw1*0.07-uw2*0.04)*uAmp));
            if(g.parts.rim)g.parts.rim.scale.set(
              1.032*udw*(1+(uw1*0.085+uw2*0.05)*uAmp),
              1.006*(1+uw3*0.05*uAmp),
              1.032*udw*(1-(uw1*0.07-uw2*0.04)*uAmp));}
          g.obj.rotation.z+=Math.sin(gt*1.9+0.8)*0.045*uAmp;
          g.obj.rotation.x+=Math.sin(gt*2.6)*0.03*uAmp;
          if(g.parts.armL)g.parts.armL.rotation.x+=
            Math.sin(gt*2.3+2.2)*0.13*uAmp;
          if(g.parts.armR)g.parts.armR.rotation.x+=
            Math.sin(gt*2.3+4.4)*0.13*uAmp;
          if(g.parts.neck)g.parts.neck.rotation.z+=
            Math.sin(gt*1.9+1.4)*0.09*uAmp;
          if(g.parts.hem)g.parts.hem.rotation.z+=
            Math.sin(gt*2.1-1.1)*0.1*uAmp;
          if(g.parts.kit){
            animateFlies(g.parts.kit.kitFlies,gt);
            animateLump(g.parts.kit.kitLump,gt,uAmp);
            if(kd.id==="brute")
              animateSpray(g.parts.kit.kitSpray,gt);
            if(kd.id==="normal")
              animateBlood(g.parts.kit.kitBlood,gt);
            if(jStill)
              animateMeltAll(g.parts.kit,gt);}}
        if(g.renderKind==="lod"){
          var farLod=dNow>34;
          if(g.parts.kit)
            ["kitHorns","kitCrown","kitVeil","kitBeads",
             "kitBackSpikes","kitTail","kitWreath","kitChains",
             "kitOrb","kitBanner","kitExtraArms"].forEach(
              function(n){
                var o=g.parts.kit[n];
                if(o)o.visible=dNow<=30&&
                  (kd.ornaments||[]).indexOf(n)>=0;});
          if(g.parts.kit)
            ["kitCluster","kitEyes","kitWet","kitDuoExtra",
             "kitWallFace","kitWallCrowd"].forEach(function(n){
               var o=g.parts.kit[n];
               if(o)o.visible=!farLod&&
                 !!(kd.kit&&kd.kit[{kitCluster:"cluster",
                   kitEyes:"eyes",kitWet:"wet",
                   kitDuoExtra:"duoExtra",
                   kitWallFace:"wallFace",
                   kitWallCrowd:"wallCrowd"}[n]]);});
          if(g.parts.kit){
            var fo=g.parts.kit.kitFlies;
            if(fo)fo.visible=!farLod&&
              !!(kd.kit&&kd.kit.cluster);
            var so=g.parts.kit.kitSpray;
            if(so)so.visible=!farLod&&kd.id==="brute";
            var bo=g.parts.kit.kitBlood;
            if(bo)bo.visible=!farLod&&kd.id==="normal";
            var lo=g.parts.kit.kitLump;
            if(lo)lo.visible=!farLod&&
              (kd.id==="normal"||kd.id==="still"||
               kd.id==="swift"||kd.id==="brute");
            ["kitMelt","kitMeltL","kitMeltR"].forEach(
              function(n){
                var mo=g.parts.kit[n];
                if(mo)mo.visible=!farLod&&jStill;});}
          if(g.parts.mouth)g.parts.mouth.visible=!farLod;
          if(g.parts.hairFrontL)
            g.parts.hairFrontL.visible=!farLod;
          if(g.parts.hairFrontR)
            g.parts.hairFrontR.visible=!farLod;
          if(g.parts.gshadow)g.parts.gshadow.visible=!farLod;
        }
        if(g.parts.gshadow){
          var gss=1+Math.abs(Math.sin(g.phase))*0.08+stagger*0.12;
          g.parts.gshadow.scale.set(gss,gss*1.12,1);
          g.parts.gshadow.position.z=-0.22-
            (g.state==="chase"?0.16:0.04)-stagger*0.1;}
      }
    }
    if(dNow<nearestD){nearestD=dNow;nearest=g;}
    if(!prot&&game.grace<=0&&game.mode==="playing"){
      if(player.hiddenMode&&player.hiddenEffective){
        /* breath at arm's length: she stops, listens, and
           only then knows. Leaving in that breath saves you;
           staying does not. A long hide is smelled from a
           little farther, and a searching kind from farther
           still. */
        var discoverR=1.25+
          clamp(((challenge.hideT||0)-10)/30,0,0.9)+
          Math.max(0,(g.gt.hideCheck||1)-1)*0.3;
        if(dNow<=discoverR){
          g.hideCheckT=(g.hideCheckT||0)+stepDt;
          g.speedNow=0;
          g.ry=angLerp(g.ry,
            Math.atan2(player.x-g.x,player.z-g.z),stepDt*1.6);
          if(g.hideCheckT>0.9){
            player.hiddenEffective=false;
            g.noiseOnly=false;g.sawAt=game.elapsed;
            g.awareness=1;g.seesNow=true;g.state="chase";
            g.lastX=player.x;g.lastZ=player.z;
            g.lastAgo=0;g.clueAgo=0;g.hideCheckT=0;
            sndBreath(true);
            if(dNow<=1.05)challengeDamagePlayer(g,"breath");
          }
        }else g.hideCheckT=Math.max(0,(g.hideCheckT||0)-stepDt*2);
      }
      /* contact alone no longer hurts: every kind hurts
         through her telegraphed attack (updateGhostAttack) */
    }
  });
  updateHealDrops(dt);
  if(player.hiddenMode&&player.hiddenEffective){
    challenge.hiddenTime=(challenge.hiddenTime||0)+dt;
    challenge.hiddenFreeze=(challenge.hiddenFreeze||0)+dt;
    challenge.hideT=(challenge.hideT||0)+dt;
    /* hiding quietly draws nobody: no timed leak sends
       nearby enemies to search the shadows, however long
       the hide lasts. Only being found at arm's length
       (the breath check above) breaks a hide. */
  }else{
    challenge.hideT=0;
  }
  updatePresenceCues(dt);
  /* score: the seconds you lasted, plus the kill bonus */
  if(game.mode==="playing"){
    challenge.score=challengeScoreNow();
    weapon.level=weaponLevel();
  }
  if(challenge.areaMode&&challenge.boss&&
     !challenge.boss.dead&&game.mode==="playing"){
    challenge.bossGaugeT-=dt;
    var bossD=dist2d(challenge.boss.x,challenge.boss.z,
      player.x,player.z);
    if(challenge.bossGaugeT<=0&&bossD<46&&
       (challenge.boss.state==="chase"||
        challenge.boss.hp<challenge.boss.maxHp)){
      challenge.bossGaugeT=0.95;
      showHpGauge(challenge.boss);
    }
  }
  game.score=challenge.score;
  /* the nearest of her drives HUD, heartbeat and footsteps */
  if(nearest){
    ghost.x=nearest.x;ghost.z=nearest.z;ghost.ry=nearest.ry;
    ghost.state=nearest.state==="search"?"search":
      nearest.state==="chase"?"chase":"wander";
    ghost.display=nearest.state==="chase"?"追跡中":
      nearest.awareness>0.25?"警戒":"徘徊";
    ghost.awareness=nearest.awareness;ghost.seesNow=nearest.seesNow;
    ghost.clueAgo=nearest.clueAgo;
    challenge.nearestKind=nearest.kind;
    if(nearestD<42&&!nearest.watched&&
       (nearest.speedNow||0)>0.25){
      nearest.stepT-=dt*(nearest.state==="chase"?1.35:0.9);
      if(nearest.stepT<=0){
        nearest.stepT=rand(0.55,0.8)*kindOf(nearest).stepRate;
        playEnemyStep(nearest,nearestD);
      }
    }
    /* a second set of feet, quieter, when another is close:
       the crowd is heard before it is seen */
    var second=null,secondD=1e9;
    challenge.ghosts.forEach(function(g){
      if(g.dead||g===nearest)return;
      var gd=g.distNow||999;
      if(gd<secondD){secondD=gd;second=g;}
    });
    if(second&&secondD<24&&!second.watched&&
       (second.speedNow||0)>0.25){
      second.stepT=(second.stepT||0.3)-dt;
      if(second.stepT<=0){
        second.stepT=rand(0.62,0.9)*kindOf(second).stepRate;
        playEnemyStep(second,secondD+7);
      }
    }
  }
  /* the barrier is the ghosts' respawn point, so one is
     always on the ground: stages keep their permanent
     circles, and the town's single ring relocates every
     half minute or so instead of ever vanishing */
  if(W&&W.town){
    challenge.safeLife-=dt;
    if(!W.safeZones.length||challenge.safeLife<=0){
      var hadZone=W.safeZones.length>0,placed=false;
      for(var tries2=0;tries2<48&&!placed;tries2++){
        var a=rand(0,Math.PI*2),dist=rand(35,95);
        var sx2=clampBoundX(player.x+Math.cos(a)*dist);
        var sz2=clampBoundZ(player.z+Math.sin(a)*dist);
        if(pointBlocked(sx2,sz2,3,false))continue;
        W.safeZones=[{x:sx2,z:sz2,r:CFG.safeRadius,gauge:100,
          cooldown:0,lastEnter:-99,uses:0}];
        buildSafeVisuals();
        challenge.safeLife=rand(24,42);
        challenge.safeStepped=false;
        toast(hadZone?"結界が移った":"どこかに結界が現れた",1.6);
        placed=true;
      }
      if(!placed)challenge.safeLife=3;
    }
  }
  if(false&&game.mode==="playing")
    checkStoryObjective();
  return nearest?nearestD:(challenge.nearestD||999);
}
function recoverWeaponState(err){
  /* a failed attack must never end the run: clear the pending
     swing/buffer and keep playing (respawning first if
     life is already 0) */
  try{console.error(err);}catch(e){}
  weapon.cd=0;weapon.buffered=false;weapon.swingT=0;
  weapon.kamaT=0;weapon.kamaBuffered=false;
  weapon.switchT=0;weapon.flashT=0;
  var b=$("errBox");
  if(b){b.style.display="block";
    b.textContent="エラー: "+(err&&err.message?err.message:err);}
  if(game.flow==="challenge"&&game.mode==="playing"&&
     challenge.life<=0){heroRespawn();return;}
  try{updateWeaponUI();}catch(e){}
}
function toggleNormal(){
  if(game.flow!=="challenge"||game.mode!=="playing")return;
  if(selectedHero==="samurai"&&weapon.kind==="bow"){
    weapon.kind="katana";weapon.autoFire=true;weapon.rain=false;
  }else weapon.autoFire=!weapon.autoFire;
  weapon.buffered=weapon.kamaBuffered=false;
  updateWeaponUI();
  if(weapon.autoFire)runAuto();
}
function runAuto(){
  if(!weapon.autoFire||game.mode!=="playing")return;
  if(weapon.kind==="ninja"){
    if(!(weapon.kamaT>0))try{swingKama()}catch(err){recoverWeaponState(err)}
  }else if(weapon.cd<=0)weaponAttack();
}
function beginSpecial(){
  if(game.flow!=="challenge"||game.mode!=="playing"||weapon.subHeld)return;
  weapon.subHeld=true;
  try{
    if(selectedHero==="samurai"){
      weapon.autoFire=weapon.kind!=="bow"||!weapon.autoFire;
      weapon.kind="bow";weapon.buffered=false;weapon.comboT=weapon.combo=0;
      weapon.rain=!settings.levelLook&&player.pitch>.18;
      updateWeaponUI();runAuto();
    }else if(weapon.kind==="gun")throwBomb();
    else if(weapon.kind==="ninja")weaponAttack();
    else if(weapon.kind==="onmyo")summonShikigami();
  }catch(err){recoverWeaponState(err)}
}
function endSpecial(){weapon.subHeld=false;}
/* attacking from a hiding place is not a free shot: you
   step out to where you went in, the hiding ends, and
   everyone close enough to see or hear the movement knows
   exactly where you are. Camping a locker and firing from
   inside it can never be safe. */
function breakHidingForAttack(){
  if(!player.hiddenMode)return false;
  player.hiddenMode=false;player.hiddenEffective=false;
  player.hideZoneRef=null;
  player.x=player.exitX;player.z=player.exitZ;
  player.crouch=false;
  $("slit").style.display="none";
  sndRustle();
  if(typeof challenge!=="undefined"&&challenge.active){
    var noticed=0;
    challenge.ghosts.forEach(function(g){
      if(g.dead)return;
      var d=dist2d(g.x,g.z,player.x,player.z);
      if(d<34&&(d<15||hasLOS(g.x,g.z,player.x,player.z))){
        noticed++;
        g.noiseOnly=false;g.sawAt=game.elapsed;
        g.awareness=1;g.state="chase";g.seesNow=true;
        g.lastX=player.x;g.lastZ=player.z;
        g.lastAgo=0;g.clueAgo=0;g.repathT=0;
      }else if(d<58){
        markNoiseHeard(g);
        g.awareness=Math.max(g.awareness,0.6);
        if(g.state==="wander")g.state="search";
        g.lastX=clampBoundX(player.x+rand(-4,4));
        g.lastZ=clampBoundZ(player.z+rand(-4,4));
        g.lastAgo=Math.min(g.lastAgo,1);g.clueAgo=0;
      }
    });
    challenge.hideAttackNoticed=noticed;
    challenge.hideAttacks=(challenge.hideAttacks||0)+1;
  }
  return true;
}
function weaponAttack(){
  try{weaponAttackInner();}catch(err){recoverWeaponState(err);}
}
function weaponAttackInner(){
  if(game.flow!=="challenge"||game.mode!=="playing")return;
  if(player.castT>0&&weapon.kind!=="onmyo")return;
  if(weapon.cd>0){
    /* mashing the button chains the combo: a press near the
       end of a swing is buffered and fires the next stage */
    if(weapon.kind==="katana"&&weapon.cd<0.2)weapon.buffered=true;
    return;
  }
  if(player.hiddenMode)breakHidingForAttack();
  campPressure(weapon.kind==="gun"?0.3:
    weapon.kind==="bow"?0.2:0.15);
  if(weapon.kind==="bow"){shootArrows();}
  else if(weapon.kind==="gun")shootGun();
  else if(weapon.kind==="ninja")throwShuriken();
  else if(weapon.kind==="onmyo")throwOfuda();
  else swingKatana();
}
function comboMaxStages(lv=hero.level){
  return Math.min(8,3+Math.floor((lv-1)/14));}
var KATANA_WAVE_SPREAD=0.42;
function bladeReach(lv,stage){
  return Math.min(200,katanaRange(lv)+(stage-1)*.4+(stage>=comboMaxStages(lv)?.8:0));
}
function bladeAngle(lv,stage){
  const hg=(lv-1)/98;
  return Math.min(82,30+50*hg/(hg+.4)+(stage-1)*2+(stage>=comboMaxStages(lv)?3:0))*Math.PI/180;
}
function meleeRangeDmg(dx,dz,fx,fz,lv,stage=1){
  const d=Math.hypot(dx,dz),sectorR=bladeReach(lv,stage);
  if(d>sectorR)return 0;
  var waves=samuraiWaveCount(lv);
  if(d<=0.6)return katanaAtk(lv);
  const halfRad=bladeAngle(lv,stage);
  /* her angle off the facing, signed */
  var cross=fx*dz-fz*dx;
  var ang=Math.atan2(cross,dx*fx+dz*fz);
  if(waves===1)
    return Math.abs(ang)<=halfRad?katanaAtk(lv):0;
  /* wave i is offset -spread/2 + spread*i/(waves-1);
     it covers her when |ang-offset| <= halfRad.
     Solve the i range directly. */
  var spread=KATANA_WAVE_SPREAD;
  var lo=(ang-halfRad+spread/2)/spread*(waves-1);
  var hi=(ang+halfRad+spread/2)/spread*(waves-1);
  var iLo=Math.max(0,Math.ceil(lo-1e-9));
  var iHi=Math.min(waves-1,Math.floor(hi+1e-9));
  var hits=Math.max(0,iHi-iLo+1);
  return katanaAtk(lv)*hits/waves;
}
function sndThrow(){
  if(!playSfx("swish",0.42,0,1.35))
    noiseSweep(0.28,900,2400,0.07,"bandpass",0,null,null,2.4);
  playSfx("paper",0.16,0,1.6,null,0.02);
}
var aimMarkers=[],shockMesh=null,shockSideL=null,
  shockSideR=null,shockT=0,shockMaxR=6,shockWaves=1;
var slashArc=null,slashArcT=0;
function ensureAimMarkers(){
  if(!slashArc){
    slashArc=new THREE.Mesh(
      new THREE.RingGeometry(0.55,1,40,1,-0.5,Math.PI+1.0),
      new THREE.MeshBasicMaterial({color:0xeaf4fc,transparent:true,
        opacity:0,side:THREE.DoubleSide,depthWrite:false,
        blending:THREE.AdditiveBlending}));
    slashArc.visible=false;slashArc.renderOrder=6;scene.add(slashArc);
  }
  if(shockMesh)return;
  function shockRing(){
    var m=new THREE.Mesh(
      new THREE.RingGeometry(0.82,1,48,1,-0.55,Math.PI+1.1),
      new THREE.MeshBasicMaterial({color:0xe8f2fa,
        transparent:true,opacity:0,side:THREE.DoubleSide,
        depthWrite:false,blending:THREE.AdditiveBlending}));
    m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);
    return m;}
  shockMesh=shockRing();
  /* the bundled side waves: however many waves the
     swing carries, three rings draw them */
  shockSideL=shockRing();shockSideR=shockRing();
}
var hideMarker=null;
function ensureHideMarker(){}
function updateHideMarker(active){}
function updateAimFeedback(dt){
  ensureAimMarkers();
  var active=game.flow==="challenge"&&game.mode==="playing"&&
    !player.hiddenMode;
  var inRange=[];
  if(active&&weapon.kind==="katana"){
    var yaw=camYawNow();
    var fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    var nextStage=Math.min(comboMaxStages(),
      (weapon.comboT>0?weapon.combo:0)+1);
    challenge.ghosts.forEach(function(g){
      if(g.dead)return;
      var gd=dist2d(g.x,g.z,player.x,player.z);
      if(gd>bladeReach(hero.level,nextStage))return;
      if(meleeRangeDmg(g.x-player.x,g.z-player.z,fx,fz,
           hero.level,nextStage)&&
         hasLOS(player.x,player.z,g.x,g.z))
        inRange.push(g);
    });
  }
  weapon.aimOn=!!(active&&inRange.length);
  weapon.meleeInRange=inRange.length;
  if(shockT>0){
    shockT-=dt;
    var k=1-Math.max(0,shockT)/0.55;
    var r=0.6+k*shockMaxR;
    /* more waves read as a denser, brighter bundle,
       saturating long before a thousand */
    var dens=Math.min(1,0.55+
      Math.log10(Math.max(1,shockWaves))*0.16);
    shockMesh.scale.set(r,r,1);
    shockMesh.material.opacity=0.62*dens*(1-k);
    [shockSideL,shockSideR].forEach(function(m,mi){
      if(!m)return;
      if(shockWaves<2)m.visible=false;
      if(!m.visible)return;
      var rr=r*(mi?0.94:1.06);
      m.scale.set(rr,rr,1);
      m.material.opacity=0.4*dens*(1-k);
    });
    if(shockT<=0){
      shockMesh.visible=false;
      if(shockSideL)shockSideL.visible=false;
      if(shockSideR)shockSideR.visible=false;
    }
  }
  if(slashArc&&slashArcT>0){
    slashArcT-=dt;
    var sk=1-Math.max(0,slashArcT)/(weapon.swingDur||.34);
    slashArc.material.opacity=0.92*Math.sin(Math.min(1,sk)*Math.PI);
    slashArc.rotation.z+=dt*7*(weapon.swingDir||1);
    if(slashArcT<=0)slashArc.visible=false;
  }
}
function katanaSwingTime(lv){
  return HuntRules.technique("samurai",lv||1).interval;}
// A pooled pair of narrow arcs per swing. Every bundled wave shares one swept front.
var bladeWaves=[],bladeEchoes=[];
function cutBurst(g,w,base){
  // Group simultaneous cuts, keeping every hit even when the render frame is slow.
  const count=w.cuts,parts=Math.min(count,3),damage=Math.round(base*w.mul);
  const packets=Math.floor(damage/parts),extra=damage%parts;
  for(let j=0;j<parts;j++){
    const amount=packets+(j<extra?1:0);
    if(!j)damageChallengeGhost(g,amount,true,1,w.x,w.z,'wave','wave',w.attackId);
    else if(!g.dead)bladeEchoes.push({g,amount,x:w.x,z:w.z,delay:j*.035,attackId:w.attackId});
  }
}
function advanceEchoes(dt){
  for(let i=bladeEchoes.length-1;i>=0;i--){
    const e=bladeEchoes[i];
    if((e.delay-=dt)>0)continue;
    bladeEchoes[i]=bladeEchoes[bladeEchoes.length-1];bladeEchoes.pop();
    if(!e.g.dead&&e.g.areaIdx===challenge.areaIndex&&hasLOS(e.x,e.z,e.g.x,e.g.z))
      damageChallengeGhost(e.g,e.amount,true,1,e.x,e.z,'wave','wave',e.attackId);
  }
}
function launchBlade(lv,stage,mul,yaw){
  let w=bladeWaves.find(a=>!a.live);
  if(!w){
    const root=new THREE.Group();
    for(const [inner,color] of [[.94,0x54c8ff],[.986,0xe9ffff],[.97,0x96baff]]){
      const m=new THREE.Mesh(new THREE.RingGeometry(inner,1,80,1,0,Math.PI*2),
        new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
      root.add(m);
    }
    scene.add(root);w={root,hit:new Set()};bladeWaves.push(w);
  }
  w.hit.clear();
  const reach=bladeReach(lv,stage),half=bladeAngle(lv,stage)+(samuraiWaveCount(lv)>1?KATANA_WAVE_SPREAD/2:0);
  Object.assign(w,{live:true,attackId:weapon.slashes,cuts:HuntRules.technique("samurai",lv).count,x:player.x,z:player.z,fx:-Math.sin(yaw),fz:-Math.cos(yaw),lv,stage,mul,reach,r:0,speed:Math.max(60,reach/.36)});
  const segments=Math.ceil(80*half/Math.PI);
  w.root.rotation.set(-Math.PI/2,0,yaw+Math.PI/2-segments*Math.PI/80);
  w.root.position.set(w.x,groundHeightAt(w.x,w.z)+1,w.z);
  w.root.visible=true;
  for(const m of w.root.children)m.geometry.setDrawRange(0,segments*6);
  advanceBlade(w,0);
}
function advanceBlade(w,dt){
  const prev=w.r;
  w.r=Math.min(w.reach,Math.max(3,prev+w.speed*dt));
  w.root.scale.setScalar(w.r);
  const fade=1-(w.r/w.reach)**3;
  w.root.children[0].material.opacity=.17*fade;
  w.root.children[1].material.opacity=.84*fade;
  const trail=w.root.children[2];
  trail.scale.setScalar(.82);trail.position.z=.22;trail.material.opacity=.56*fade;
  let hits=0;
  for(const g of challenge.ghosts){
    if(g.dead||w.hit.has(g))continue;
    const dx=g.x-w.x,dz=g.z-w.z,d2=dx*dx+dz*dz;
    if(d2>w.r*w.r||d2<Math.max(0,prev-1)**2)continue;
    const base=meleeRangeDmg(dx,dz,w.fx,w.fz,w.lv,w.stage);
    if(!base||!hasLOS(w.x,w.z,g.x,g.z))continue;
    w.hit.add(g);hits++;
    cutBurst(g,w,base);
  }
  if(hits){
    weapon.lastSwingHits+=hits;
  }
  if(w.r>=w.reach){w.live=w.root.visible=false;w.hit.clear()}
}
function swingKatana(){
  /* one melee slot, a combo chain that only grows while you
     move: each stage wider and heavier, the last the widest.
     Swinging from the same spot, facing the same way, does
     not advance the combo, so standing with a wall behind
     you and mashing stays the weakest line, but it swings
     just as fast: surrounded, she keeps swinging. */
  var lv=hero.level;
  var maxStage=comboMaxStages();
  weapon.comboMax=maxStage;
  var movedSince=weapon.lastSwingX==null?99:
    dist2d(player.x,player.z,weapon.lastSwingX,weapon.lastSwingZ);
  var turnedSince=weapon.lastSwingYaw==null?99:
    Math.abs(((camYawNow()-weapon.lastSwingYaw+Math.PI*3)%
      (Math.PI*2))-Math.PI);
  var stationary=weapon.comboT>0&&movedSince<Math.min(.72,katanaSwingTime(lv)*2.4);
  weapon.stationarySwing=stationary;
  var stage=stationary?Math.max(1,weapon.combo||1):
    (weapon.comboT>0?weapon.combo:0)+1;
  if(stage>maxStage)stage=1;
  var final=!stationary&&stage>=maxStage;
  weapon.combo=final?0:stage;
  weapon.comboT=final?0:(stationary?0.65:0.95);
  weapon.swingStage=stage;
  weapon.swingDir=stage%2?1:-1;
  weapon.swingFinal=final;
  weapon.lastSwingX=player.x;weapon.lastSwingZ=player.z;
  weapon.lastSwingYaw=camYawNow();
  var swingTime=katanaSwingTime(lv);
  weapon.cd=swingTime;weapon.swingT=swingTime;
  weapon.swingDur=swingTime;
  weapon.slashes++;
  sndSlash(stage,0);
  var yaw=camYawNow();

  challengeNoise(player.x,player.z,
    final?26:17,final?0.5:0.32);
  var fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  {
    ensureAimMarkers();
    const arcR=Math.min(4.6,katanaRange()*.48);
    slashArc.scale.set(arcR,arcR,1);
    slashArc.position.set(player.x+fx*arcR*0.32,
      groundHeightAt(player.x,player.z)+1.35,player.z+fz*arcR*0.32);
    slashArc.rotation.set(-Math.PI/2+0.5,0,yaw+Math.PI/2);
    slashArc.visible=true;slashArcT=weapon.swingDur;
  }
  var stageMul=[0,1,1,1.3,1.45,1.65,1.9,2.05,2.2][Math.min(stage,8)];
  if(final)stageMul=Math.max(stageMul,1.8);
  weapon.lastSwingHits=0;
  launchBlade(lv,stage,stageMul,yaw);
  for(var oi2=challengeGear.orbs.length-1;oi2>=0;oi2--){
    var ob2=challengeGear.orbs[oi2];
    if(Math.hypot(ob2.x-player.x,ob2.z-player.z)<=Math.min(25,katanaRange())&&meleeRangeDmg(ob2.x-player.x,ob2.z-player.z,fx,fz,lv,
         stage)&&
       Math.abs(ob2.y-(groundHeightAt(player.x,player.z)+1.25))<2.2)
      killOrb(oi2,true);
  }
  updateWeaponUI();
}
function updateWeaponTimers(dt){
  if(game.flow!=="challenge")return;
  if(weapon.bombCd>0){weapon.bombCd-=dt;
    if(weapon.bombCd<=0){weapon.bombCd=0;updateWeaponUI();}
    else if((game.frameNo%20)===0)updateWeaponUI();}
  if(weapon.kamaT>0)weapon.kamaT=Math.max(0,weapon.kamaT-dt);
  if(weapon.subHeld&&weapon.kind==="ninja"&&weapon.cd<=0)weaponAttack();
  if(weapon.comboT>0){
    weapon.comboT-=dt;
    if(weapon.comboT<=0)weapon.combo=0;
  }
  if(weapon.cd>0){
    weapon.cd-=dt;
    if(weapon.cd<=1e-8){
      weapon.cd=0;
      if(weapon.buffered&&weapon.kind==="katana"&&
         game.mode==="playing"){
        weapon.buffered=false;
        if(player.hiddenMode)breakHidingForAttack();
        try{swingKatana();}catch(err){recoverWeaponState(err);}
        return;
      }
      weapon.buffered=false;
    }
    updateWeaponUI();
  }
  runAuto();
}
/* ---- challenge gear: thrown bows ----
   
   
   
    */
var challengeGear={
  projectiles:[],orbs:[],
  supplyTimer:40,
  stats:{}
};
/* arrows: one at Lv1, a widening fan as the hero levels,
   99 at Lv99 and one more per level past that. Repeated
   hits on the same body decay and the volley's damage
   on her is capped (bowVolleyCap), so the fan clears a
   crowd without deleting the boss at point blank.
   Drawn as instanced meshes (shafts, tips, trails). */
var _arrowShaftInst=null,_arrowTipInst=null,_arrowTrailInst=null;
/* sized for the linear talisman fan: nine throws of
   five hundred in the air at once at Lv1000 (and the
   bundled ceiling past that) still all draw */
var ARROW_INST_CAP=6144;
function ensureArrowInstances(){
  if(_arrowShaftInst)return;
  var shaftGeo=new THREE.CylinderGeometry(0.017,0.02,1.05,6);
  shaftGeo.rotateX(Math.PI/2);
  var tipGeo=new THREE.ConeGeometry(0.032,0.16,7);
  tipGeo.rotateX(Math.PI/2);tipGeo.translate(0,0,0.55);
  _arrowShaftInst=new THREE.InstancedMesh(shaftGeo,
    new THREE.MeshStandardMaterial({color:0xc8a878,roughness:0.7,
      emissive:0x6a4c22,emissiveIntensity:0.95}),
    ARROW_INST_CAP);
  _arrowTipInst=new THREE.InstancedMesh(tipGeo,
    new THREE.MeshStandardMaterial({color:0xc8d2da,roughness:0.3,
      metalness:0.75,emissive:0x2a343c,emissiveIntensity:0.6}),
    ARROW_INST_CAP);
  var trailGeo=new THREE.CylinderGeometry(0.02,0.004,4.4,5,1,true);
  trailGeo.rotateX(Math.PI/2);trailGeo.translate(0,0,-1.9);
  _arrowTrailInst=new THREE.InstancedMesh(trailGeo,
    new THREE.MeshBasicMaterial({color:0xdcecf6,transparent:true,
      opacity:0.62,depthWrite:false,
      blending:THREE.AdditiveBlending}),
    ARROW_INST_CAP);
  [_arrowShaftInst,_arrowTipInst,_arrowTrailInst].forEach(function(inst){
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled=false;inst.count=0;scene.add(inst);
  });
}
var _arrowM4=null,_arrowQ=null,_arrowV=null,_arrowZ=null,_arrowS=null,_arrowP=null;
// One instanced batch for paper, one line batch for the actual path.
let paperBatch,paperLines;
const PAPER_SEGMENTS=7;
function ensurePaperBatch(){
  if(paperBatch)return;
  paperBatch=new THREE.InstancedMesh(new THREE.BoxGeometry(.115,.025,.29),
    new THREE.MeshBasicMaterial({color:0xe7ceb0}),ARROW_INST_CAP);
  paperBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const geo=new THREE.BufferGeometry(),len=ARROW_INST_CAP*PAPER_SEGMENTS*6;
  const pos=new THREE.BufferAttribute(new Float32Array(len),3);
  geo.setAttribute('position',pos.setUsage(THREE.DynamicDrawUsage));
  const colors=new Float32Array(len);
  for(let i=0;i<len;i+=6){
    const a=1-(i/6%PAPER_SEGMENTS)/PAPER_SEGMENTS,b=a-1/PAPER_SEGMENTS;
    colors.set([a,a*.78,a*.5,b,b*.78,b*.5],i);
  }
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  paperLines=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({
    vertexColors:true,transparent:true,opacity:.48,depthWrite:false,blending:THREE.AdditiveBlending}));
  paperBatch.frustumCulled=paperLines.frustumCulled=false;
  scene.add(paperBatch,paperLines);
}
function hidePaper(){
  if(paperBatch){paperBatch.count=0;paperLines.geometry.setDrawRange(0,0)}
}
function drawPaper(p,index,thin){
  const dx=p.x-player.x,dy=p.y-(player.camH+groundHeightAt(player.x,player.z)),dz=p.z-player.z;
  const clearance=Math.min(p.flight,Math.sqrt(dx*dx+dy*dy+dz*dz))-3.5;
  if(clearance<=0){p.pathLength=0;return false}
  ensurePaperBatch();
  const size=Math.min(1,clearance/1.5)*thin;
  _arrowV.set(p.vx,p.vy,p.vz).normalize();
  _arrowQ.setFromUnitVectors(_arrowZ,_arrowV);
  _arrowS.set(size,size,size);
  _arrowM4.compose(_arrowP.set(p.x,p.y,p.z),_arrowQ,_arrowS);
  paperBatch.setMatrixAt(index,_arrowM4);
  const path=p.path??=new Float32Array(PAPER_SEGMENTS*3);
  let used=p.pathLength||0;
  const positions=paperLines.geometry.attributes.position;
  let x=p.x,y=p.y,z=p.z;
  for(let j=0;j<PAPER_SEGMENTS;j++){
    const k=2*(index*PAPER_SEGMENTS+j);
    positions.setXYZ(k,x,y,z);
    if(j<used){
      const a=path[j*3],b=path[j*3+1],c=path[j*3+2];
      const rx=a-player.x,ry=b-camera.position.y,rz=c-player.z;
      if(rx*rx+ry*ry+rz*rz<12.25)used=j;
      else{x=a;y=b;z=c}
    }
    positions.setXYZ(k+1,x,y,z);
  }
  if(!used||Math.hypot(path[0]-p.x,path[1]-p.y,path[2]-p.z)>.48){
    path.copyWithin(3,0);path[0]=p.x;path[1]=p.y;path[2]=p.z;
    used=Math.min(PAPER_SEGMENTS,used+1);
  }
  p.pathLength=used;
  return true;
}
function syncArrowInstances(){
  ensureArrowInstances();
  if(!_arrowM4){
    _arrowM4=new THREE.Matrix4();_arrowQ=new THREE.Quaternion();
    _arrowV=new THREE.Vector3();_arrowZ=new THREE.Vector3(0,0,1);
    _arrowS=new THREE.Vector3(1,1,1);
  }
  var list=challengeGear.projectiles;
  var n=Math.min(list.length,ARROW_INST_CAP);
  /* a talisman swarm thins as it thickens: five
     hundred additive trails at full width is a white
     wall, at a third width it is a swarm of paper */
  var ofudaThin=Math.max(0.32,
    Math.sqrt(24/Math.max(24,n)));
  let arrows=0,papers=0;
  if(!_arrowP)_arrowP=new THREE.Vector3();
  for(var i=0;i<n;i++){
    var p=list[i];
    if(p.kind==='ofuda'){
      if(drawPaper(p,papers,ofudaThin))papers++;
      continue;
    }
    _arrowV.set(p.vx,p.vy,p.vz).normalize();
    _arrowQ.setFromUnitVectors(_arrowZ,_arrowV);
    var thick=Math.min(8,Math.sqrt(p.bundle||1));
    if(p.kind==="shell")thick=6;
    else if(p.kind==="bullet")thick=Math.min(3,0.45*Math.sqrt(p.bundle||1));
    else if(p.kind==="shuriken")
      thick=1.6*Math.min(3,Math.sqrt(p.bundle||1));
    _arrowS.set(thick,thick,p.kind==="bullet"?0.4:
      p.kind==="shuriken"?0.35:1);
    _arrowM4.compose(_arrowP.set(p.x,p.y,p.z),_arrowQ,_arrowS);
    _arrowShaftInst.setMatrixAt(arrows,_arrowM4);
    _arrowTipInst.setMatrixAt(arrows,_arrowM4);
    _arrowS.set(thick,thick,0.75+Math.min(1.5,n/70));
    _arrowM4.compose(_arrowP.set(p.x,p.y,p.z),_arrowQ,_arrowS);
    _arrowTrailInst.setMatrixAt(arrows++,_arrowM4);
    _arrowS.set(1,1,1);
  }
  if(paperBatch){
    paperBatch.count=papers;
    paperBatch.instanceMatrix.needsUpdate=true;
    paperLines.geometry.setDrawRange(0,papers*PAPER_SEGMENTS*2);
    const pos=paperLines.geometry.attributes.position;
    if(papers){
      if(pos.clearUpdateRanges){pos.clearUpdateRanges();pos.addUpdateRange(0,papers*PAPER_SEGMENTS*6)}
      pos.needsUpdate=true;
    }
    paperLines.material.opacity=.48*ofudaThin;
  }
  _arrowShaftInst.count=_arrowTipInst.count=_arrowTrailInst.count=arrows;
  _arrowShaftInst.instanceMatrix.needsUpdate=true;
  _arrowTipInst.instanceMatrix.needsUpdate=true;
  _arrowTrailInst.instanceMatrix.needsUpdate=true;
}
/* ---- gunman: hold to fire, no stiffness, loud ----
   Opposite of the bow: he keeps moving and keeps
   shooting; the cost is noise that calls everything. */
function sndGunshot(){
  if(!playSfx("gun",0.85,0,rand(0.96,1.04))){
    noiseSweep(0.14,5200,700,0.34,"bandpass",0,null,null,1.4);
    noiseSweep(0.22,900,140,0.3,"lowpass",0.01);
  }
  tone(150,48,0.16,"sine",0.22,0);
}
function shootGun(){
  weapon.cd=0.06;weapon.shots++;
  weapon.swingT=0.1;weapon.swingDur=0.1;
  weapon.recoilVel=(weapon.recoilVel||0)+2.6;
  weapon.gunVolley=(weapon.gunVolley||0)+1;
  /* one pellet at Lv1, ten at Lv100, a hundred at
     Lv1000, spread across a few degrees: a shotgun
     that widens with level. Straight line, no drop,
     no piercing: a wall stops a pellet and the ghost
     behind the wall is safe. One body can take at
     most gunVolleyCap (15xLv) from
     one shot, however many pellets land on her;
     the rest of
     the spread rakes the crowd at full value. Past
     34 pellets they fly bundled into sheaves, drawn
     thicker with the damage summed, so Lv1000's
     hundred pellets cost 34 bodies in the air. */
  var n=gunPelletCount();
  var bundle=Math.max(1,Math.ceil(n/34));
  var entities=Math.ceil(n/bundle);
  weapon.lastGunPellets=n;
  weapon.lastGunEntities=entities;
  var vs={id:weapon.gunVolley,dmg:new Map()};
  var cap=gunVolleyCap();
  var dmg=Math.max(1,Math.round(heroParam("gun")));
  var baseYaw=camYawNow(),basePitch=player.pitch;
  var spread=entities<=1?0:
    Math.min(8,1.2*Math.sqrt(n-1))*Math.PI/180;
  var speed=95;
  var baseY=groundHeightAt(player.x,player.z)+player.camH-0.06;
  if(settings.levelLook)basePitch=levelAim(baseYaw,baseY);
  for(var i=0;i<entities;i++){
    var u=entities===1?0:-1+2*i/(entities-1);
    var yaw=baseYaw+u*spread/2+(entities===1?0:rand(-0.012,0.012));
    var pitch=basePitch+
      (entities>1?((i%3)-1)*spread*0.16:0)+
      rand(-0.01,0.01);
    var fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    challengeGear.projectiles.push({kind:"bullet",
      volley:weapon.gunVolley,volleyCap:cap,
      volleyState:vs,pierce:1,hitSet:{},
      bundle:Math.min(bundle,n-i*bundle),life:4,
      dmg:dmg,
      x:player.x+fx*0.5,y:baseY,z:player.z+fz*0.5,
      vx:fx*Math.cos(pitch)*speed,
      vy:Math.sin(settings.levelLook?basePitch:pitch)*speed,
      vz:fz*Math.cos(pitch)*speed,t:0});
  }
  challengeNoise(player.x,player.z,44,0.8);
  sndGunshot();
  updateWeaponUI();
}
var BOMB_CD=2,BOMB_R=8;
var _bombFxPool=[],_bombFxI=0;
function spawnBombFx(x,z){
  var slot=_bombFxPool[_bombFxI%16];
  if(!slot){
    var mesh=new THREE.Mesh(
      new THREE.RingGeometry(0.78,1,40),
      new THREE.MeshBasicMaterial({color:0xffb060,
        transparent:true,opacity:0,side:THREE.DoubleSide,
        depthWrite:false,blending:THREE.AdditiveBlending}));
    mesh.rotation.x=-Math.PI/2;mesh.renderOrder=6;
    mesh.visible=false;scene.add(mesh);
    slot={mesh:mesh,t:0};_bombFxPool.push(slot);
  }
  _bombFxI++;
  slot.t=0.5;
  slot.mesh.position.set(x,groundHeightAt(x,z)+0.16,z);
  slot.mesh.visible=true;
  if(!slot.glow){
    slot.glow=new THREE.Sprite(new THREE.SpriteMaterial({map:softDotTexture(),color:0xff852a,
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    scene.add(slot.glow);
  }
  slot.glow.position.set(x,groundHeightAt(x,z)+1.1,z);
  slot.glow.scale.setScalar(4);slot.glow.visible=true;slot.glow.material.opacity=.94;
}
function updateBombFx(dt){
  for(var i=0;i<_bombFxPool.length;i++){
    var slot=_bombFxPool[i];
    if(slot.t<=0)continue;
    slot.t-=dt;
    var k=1-Math.max(0,slot.t)/0.5;
    var r=0.6+k*BOMB_R;
    slot.mesh.scale.set(r,r,1);
    slot.mesh.material.opacity=0.75*(1-k);
    slot.glow.scale.setScalar(4+9*k);slot.glow.material.opacity=.94*(1-k)**3;
    if(slot.t<=0)slot.mesh.visible=slot.glow.visible=false;
  }
}
function throwBomb(){
  if(weapon.bombCd>0)return;
  if(player.hiddenMode)breakHidingForAttack();
  weapon.bombCd=abilityCooldown(BOMB_CD);
  const yaw=camYawNow(),pitch=settings.levelLook ? .035 : player.pitch+.035;
  const tech=HuntRules.technique("gun",hero.level);
  challengeGear.projectiles.push({kind:"shell",t:0,x:player.x,z:player.z,
    y:groundHeightAt(player.x,player.z)+player.camH-.14,
    vx:-Math.sin(yaw)*Math.cos(pitch)*54,vz:-Math.cos(yaw)*Math.cos(pitch)*54,
    vy:Math.sin(pitch)*54,dmg:108*hero.level});
  tone(175,48,.18,"triangle",.23);noiseSweep(.18,1400,150,.14,"lowpass",0,null,null,1);
  updateWeaponUI();
}
function detonateShell(p){
  spawnBombFx(p.x,p.z);spawnHitBurst(p.x,p.y,p.z,48);
  playSfx("explosion",.88,0,.92);playSfx("lowboom",.76,0,.95,null,.03);
  challengeNoise(p.x,p.z,48,1);
  for(const g of challenge.ghosts){
    if(g.dead)continue;
    const d=Math.hypot(g.x-p.x,g.z-p.z,Math.max(0,p.y-groundHeightAt(g.x,g.z)-2));
    if(d<=BOMB_R&&hasLOS(p.x,p.z,g.x,g.z))
      damageChallengeGhost(g,Math.round(p.dmg*(1-.45*d/BOMB_R)),false,1.7,p.x,p.z,"shell");
  }
}
const projectileCells=new Map(), projectileCellPool=[], projectileUsed=[], projectileHits=[];
let projectileWorld=null, projectileQuery=0;
function projectileKind(g){return g.isBoss?g.bossKindId:g.kind;}
function prepareProjectileGrid(){
  if(projectileWorld!==W){projectileWorld=W;projectileCells.clear();projectileUsed.length=0;projectileCellPool.length=0;}
  for(const key of projectileUsed){const cell=projectileCells.get(key);cell.length=0;projectileCellPool.push(cell);projectileCells.delete(key);}
  projectileUsed.length=0;
  for(const g of challenge.ghosts){
    if(g.dead)continue;
    const k=projectileKind(g),sx=g.scaleX||1,sy=g.scaleY||1;
    g._hitShape=window.ToukokuCombat?.shapes[k];g._hitFloor=groundHeightAt(g.x,g.z,g.layer);
    g._hitCos=Math.cos(g.ry||0);g._hitSin=Math.sin(g.ry||0);g._hitIX=1/sx;g._hitIY=1/sy;
    g._hitInvert=k==='still'&&g.profile?.rank===2;
    const r=g._hitShape?1.65*sx+.12:Math.max(g.hitR||1.05,1.65*sx);
    g._hitRBound=r;g._hitTop=g._hitFloor+3.15*sy;
    for(let x=Math.floor((g.x-r)/4);x<=Math.floor((g.x+r)/4);x++)for(let z=Math.floor((g.z-r)/4);z<=Math.floor((g.z+r)/4);z++){
      const key=(x+512)*2048+z+512;let a=projectileCells.get(key);
      if(!a){a=projectileCellPool.pop()||[];projectileCells.set(key,a);projectileUsed.push(key);}
      a.push(g);
    }
  }
}
function hitAimY(g){const k=projectileKind(g),v=window.ToukokuCombat?.aim[k]??1.3;
 return groundHeightAt(g.x,g.z,g.layer)+(k==='still'&&g.profile?.rank===2?2.33-v:v)*(g.scaleY||1);}
function levelAim(yaw,y){
 if(!settings.levelLook)return player.pitch;
 const fx=-Math.sin(yaw),fz=-Math.cos(yaw);let closest=Infinity,pitch=0;
 for(const g of challenge.ghosts){
  if(g.dead||Math.abs(groundHeightAt(g.x,g.z,g.layer)-groundHeightAt(player.x,player.z))>1)continue;
  const k=projectileKind(g);if(k!=='screamer'&&k!=='swift'&&k!=='still')continue;
  const dx=g.x-player.x,dz=g.z-player.z,d=dx*fx+dz*fz;
  if(d<=.45||d>=closest||Math.abs(dx*fz-dz*fx)>(g.scaleX||1)*.45||!hasLOS(player.x,player.z,g.x,g.z))continue;
  const target=hitAimY(g);if(y<=target+(g.scaleY||1)*.35)continue;
  closest=d;pitch=Math.atan2(target-y,Math.max(.4,d-.45));
 }
 return pitch;
}
function projectileWallT(x,y,z,dx,dy,dz){
  if(!W.mapRuntime)return projectileBlocked(x+dx,y+dy,z+dz,.12)?1:Infinity;
  let t=Infinity;
  if(outsideMap(x+dx,z+dz,.12)||y+dy<=groundHeightAt(x+dx,z+dz)+.05)t=1;
  const core=window.ToukokuCombat;
  if(!core)return projectileBlocked(x+dx,y+dy,z+dz,.12)?1:t;
  const list=colCandidatesSegment(x,z,x+dx,z+dz);
  for(const c of list){
    if(c.x1>Math.max(x,x+dx)+.12||c.x2<Math.min(x,x+dx)-.12||c.z1>Math.max(z,z+dz)+.12||c.z2<Math.min(z,z+dz)-.12)continue;
    const bottom=Number.isFinite(c.bottomY)?c.bottomY:-10000,top=Number.isFinite(c.topY)?c.topY:10000;
    const cx=c.cx,cz=c.cz,cy=(bottom+top)/2,hy=(top-bottom)/2+.12;
    const qx=x-cx,qz=z-cz,co=c._shotCo??(c._shotCo=Math.cos(c.rot||0)),sn=c._shotSn??(c._shotSn=Math.sin(c.rot||0));
    const v=c.circleR?core.cylinder(qx,y,qz,dx,dy,dz,0,cy,0,c.circleR+.12,hy):
      core.box(qx*co-qz*sn,y,qx*sn+qz*co,dx*co-dz*sn,dy,dx*sn+dz*co,0,cy,0,c.hw+.12,hy,c.hd+.12);
    if(v<t)t=v;
  }
  return t;
}
function collectProjectileHits(x,y,z,dx,dy,dz,wall,hitSet){
 projectileHits.length=0;const stamp=++projectileQuery,core=window.ToukokuCombat;
 for(let cx=Math.floor(Math.min(x,x+dx)/4);cx<=Math.floor(Math.max(x,x+dx)/4);cx++)
 for(let cz=Math.floor(Math.min(z,z+dz)/4);cz<=Math.floor(Math.max(z,z+dz)/4);cz++){
   const a=projectileCells.get((cx+512)*2048+cz+512);if(!a)continue;
   for(const g of a){if(g.dead||g._projectileStamp===stamp||hitSet?.[g.index])continue;g._projectileStamp=stamp;
     if(g.x-g._hitRBound>Math.max(x,x+dx)||g.x+g._hitRBound<Math.min(x,x+dx)||g.z-g._hitRBound>Math.max(z,z+dz)||g.z+g._hitRBound<Math.min(z,z+dz)||g._hitTop<Math.min(y,y+dy)||g._hitFloor-.4>Math.max(y,y+dy))continue;
     const t=g._hitShape&&core?core.intersect(g,x,y,z,dx,dy,dz):
       core?core.cylinder(x,y,z,dx,dy,dz,g.x,(g._hitTop+g._hitFloor-.4)/2,g.z,g.hitR||1.05,(g._hitTop-g._hitFloor+.4)/2):
       (Math.hypot(g.x-x-dx,g.z-z-dz)<(g.hitR||1.05)&&y+dy<=g._hitFloor+3.1*(g.scaleY||1)?1:Infinity);
     if(t<wall&&t<=1){g._projectileT=t;projectileHits.push(g);}
   }
 }
 if(projectileHits.length>1)projectileHits.sort((a,b)=>a._projectileT-b._projectileT);
 return projectileHits;
}
function advanceShell(p,dt){
  const steps=Math.max(1,Math.ceil(dt*54/.25)),h=dt/steps;
  for(let i=0;i<steps;i++){
    const dx=p.vx*h,dz=p.vz*h;p.vy-=10*h;const dy=p.vy*h;
    const wall=projectileWallT(p.x,p.y,p.z,dx,dy,dz);
    const hits=collectProjectileHits(p.x,p.y,p.z,dx,dy,dz,wall);
    const t=Math.min(1,wall,hits.length?hits[0]._projectileT:Infinity);
    p.x+=dx*t;p.y+=dy*t;p.z+=dz*t;
    if(wall<=1||hits.length||p.y<=groundHeightAt(p.x,p.z)+.1)return true;
  }
  return false;
}
/* ---- ninja: shuriken and kusarigama ----
   Shuriken: very fast, weak, piercing, thrown while
   running with no stiffness, the fan growing on a
   line with level. Kusarigama (second button): a
   chain sweep whose radius and angle grow on the
   same line. */
function throwShuriken(){
  weapon.cd=0.12;weapon.shots++;
  weapon.swingT=0.14;weapon.swingDur=0.14;
  weapon.swingDir=(weapon.shots%2)?1:-1;
  weapon.shurikenVolley=(weapon.shurikenVolley||0)+1;
  /* one blade at Lv1, five at Lv10, fifty at Lv100,
     five hundred at Lv1000, fanned across at most
     90 degrees, each 5xLv and piercing three bodies.
     One body can take at most shurikenVolleyCap
     (18xLv) from one throw; a blade
     that reaches a
     body already at the cap passes through her and
     keeps its pierce for the crowd behind. Past 170
     blades they fly bundled into sheaves, drawn
     thicker with the damage summed under the same
     cap, so the calculation always carries the full
     count while the frame pays for 170 bodies. */
  var n=shurikenCount();
  var bundle=Math.max(1,Math.ceil(n/170));
  var entities=Math.ceil(n/bundle);
  weapon.lastShurikenCount=n;
  weapon.lastShurikenEntities=entities;
  var vs={id:weapon.shurikenVolley,dmg:new Map()};
  var cap=shurikenVolleyCap();
  var dmg=Math.max(1,Math.round(heroParam("shuriken")));
  var baseYaw=camYawNow(),basePitch=player.pitch;
  var spread=entities<=1?0:
    Math.min(Math.PI/2,(Math.PI/2)*(1-1/n));
  var speed=52;
  var baseY=groundHeightAt(player.x,player.z)+player.camH-0.08;
  if(settings.levelLook)basePitch=levelAim(baseYaw,baseY);
  for(var i=0;i<entities;i++){
    var u=entities===1?0:-1+2*i/(entities-1);
    var yaw=baseYaw+u*spread/2+(entities===1?0:rand(-0.02,0.02));
    var pitch=basePitch+rand(-0.012,0.012);
    var fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    challengeGear.projectiles.push({kind:"shuriken",
      volley:weapon.shurikenVolley,volleyCap:cap,
      volleyState:vs,pierce:3,hitSet:{},
      bundle:Math.min(bundle,n-i*bundle),life:7,
      dmg:dmg,
      x:player.x+fx*0.45,y:baseY,z:player.z+fz*0.45,
      vx:fx*Math.cos(pitch)*speed,
      vy:Math.sin(settings.levelLook?basePitch:pitch)*speed,
      vz:fz*Math.cos(pitch)*speed,t:0});
  }
  if(!playSfx("swish",0.4,0,1.7))
    noiseSweep(0.16,3400,1400,0.1,"bandpass",0,null,null,3);
  playSfx("metalring",0.14,0,1.5,null,0.02);
  challengeNoise(player.x,player.z,13,0.25);
  updateWeaponUI();
}
/* no cooldown either: the chain sweep's own motion is
   the interval, 0.62s at Lv1 quickening to 0.48s at
   Lv99. Damage is kamaAtk, 22 x level
   to every enemy in the sweep (one landing a body,
   so the shared single-body cap is the damage);
   what also grows on the line is the reach: radius
   7m at Lv1 to 27m at
   Lv1000 (capped 30m), sweep 210 degrees widening
   to the full circle at Lv1000. The chain is drawn
   at the true radius, links along the swept arc
   with the weight at its end, so the reach is read
   off the world and not guessed. A press near the
   end of the sweep is buffered, holding chains. */
var KAMA_R=7;
function kamaSwingTime(lv){
  return Math.max(.16,.32-(Math.max(1,lv||1)-1)*.00165);}
var _kamaFx=null;
function ensureKamaFx(){
  if(_kamaFx)return _kamaFx;
  var inst=new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.09,8,6),
    new THREE.MeshStandardMaterial({color:0xc8d2da,
      roughness:0.3,metalness:0.75,
      emissive:0x36485c,emissiveIntensity:0.7}),
    96);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.frustumCulled=false;inst.count=0;
  inst.visible=false;scene.add(inst);
  _kamaFx={inst:inst,t:0,dur:0.5,yaw:0,r:7,angle:210,
    dir:1,m4:new THREE.Matrix4(),
    q:new THREE.Quaternion(),v:new THREE.Vector3(),
    sc:new THREE.Vector3()};
  return _kamaFx;
}
function updateKamaFx(dt){
  if(!_kamaFx||_kamaFx.t<=0)return;
  var fx=_kamaFx;
  fx.t-=dt;
  if(fx.t<=0){fx.inst.visible=false;fx.inst.count=0;return;}
  var k=1-fx.t/fx.dur;
  /* the weight sweeps the arc over the motion; the
     chain trails behind it along the radius, links
     spaced by arc length and capped at 96 drawn */
  var sweep=fx.angle*Math.PI/180;
  var headA=fx.yaw+fx.dir*(sweep/2-sweep*k);
  var links=Math.max(10,Math.min(96,
    Math.round(fx.r*sweep/0.55)));
  var gy=groundHeightAt(player.x,player.z)+1.15;
  for(var i=0;i<links;i++){
    var u=links===1?0:i/(links-1);
    var a=headA+fx.dir*sweep*u*0.92;
    var rr2=fx.r*(0.25+0.75*u);
    var big=i===links-1?2.6:1;
    fx.m4.compose(
      fx.v.set(player.x-Math.sin(a)*rr2,
        gy+Math.sin(u*Math.PI)*0.35,
        player.z-Math.cos(a)*rr2),
      fx.q,fx.sc.set(big,big,big));
    fx.inst.setMatrixAt(i,fx.m4);
  }
  fx.inst.count=links;
  fx.inst.instanceMatrix.needsUpdate=true;
  fx.inst.visible=true;
}
function swingKama(){
  if((weapon.kamaT||0)>0){
    if(weapon.kamaT<0.2)weapon.kamaBuffered=true;
    return;
  }
  if(player.hiddenMode)breakHidingForAttack();
  weapon.kamaT=kamaSwingTime(hero.level);
  weapon.swingT=weapon.kamaT;weapon.swingDur=weapon.kamaT;
  weapon.kamaSwings=(weapon.kamaSwings||0)+1;
  weapon.swingDir=(weapon.kamaSwings%2)?1:-1;
  var radius=kamaRadius(),angleDeg=kamaAngleDeg();
  weapon.lastKamaRadius=radius;
  weapon.lastKamaAngle=angleDeg;
  var yaw=camYawNow(),fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  ensureAimMarkers();
  shockMaxR=radius;shockT=0.45;shockWaves=1;
  shockMesh.position.set(player.x,
    groundHeightAt(player.x,player.z)+0.14,player.z);
  shockMesh.rotation.z=yaw+Math.PI/2;
  shockMesh.visible=true;
  var kfx=ensureKamaFx();
  kfx.t=weapon.kamaT;kfx.dur=weapon.kamaT;
  kfx.yaw=yaw;kfx.r=radius;kfx.angle=angleDeg;
  kfx.dir=weapon.swingDir;
  if(!playSfx("swish",0.55,0,0.85))
    noiseSweep(0.34,2600,500,0.22,"bandpass",0,null,null,2.4);
  playSfx("chain",0.34,0,1.05,null,0.03);
  challengeNoise(player.x,player.z,18,0.35);
  /* candidates come from a spatial hash over the
     sweep's bounding square, so a 27m full-circle
     sweep at Lv1000 tests the neighbourhood, not
     every ghost in the world; the exact sector and
     sight tests then run only on those */
  var cell=6,hash=new Map();
  challenge.ghosts.forEach(function(g){
    if(g.dead)return;
    var dx=g.x-player.x,dz=g.z-player.z;
    if(dx>radius+2||dx<-radius-2||
       dz>radius+2||dz<-radius-2)return;
    var key=(Math.floor(g.x/cell)+512)*2048+
      (Math.floor(g.z/cell)+512);
    var bucket=hash.get(key);
    if(!bucket){bucket=[];hash.set(key,bucket);}
    bucket.push(g);
  });
  var halfCos=Math.cos(angleDeg*Math.PI/360);
  var hitCount=0;
  hash.forEach(function(bucket){
    bucket.forEach(function(g){
      if(g.dead)return;
      var dx=g.x-player.x,dz=g.z-player.z;
      var d=Math.sqrt(dx*dx+dz*dz);
      if(d>radius+(g.isBoss?2:0))return;
      if(angleDeg<360&&d>0.8&&
         (dx*fx+dz*fz)/(d||1)<halfCos)return;
      if(!hasLOS(player.x,player.z,g.x,g.z))return;
      hitCount++;
      damageChallengeGhost(g,
        Math.max(1,Math.round(kamaAtk())),
        true,1.8,undefined,"kama");
    });
  });
  weapon.lastKamaHits=hitCount;
  // Actual contact sound is emitted by the end-of-frame hit aggregator.
  updateWeaponUI();
}
/* ---- onmyoji: homing talismans ----
   Ofuda fly slowly but turn toward their ghost and hit
   hard; no stiffness, but they are slow enough that she
   must keep her distance. The throw widens on a line
   with level (onmyoCount: 1 at Lv1, 5 at Lv10, 25 at
   Lv50, 50 at Lv100, 500 at Lv1000), fanned out and
   dealt to different ghosts, aimed cone first, so the fan
   rakes a crowd instead of stacking on one body.
   One throw can take at most ofudaVolleyCap (594xLv
   = 99 talismans' worth of damage) off any one enemy;
   that coefficient-x-level damage cap is unchanged.
   Interval stays 0.55s, each talisman 6xLv.
   The dealing follows the assignment cap: a ghost is
   dealt at most 9999 talismans from one throw
   (OFUDA_ASSIGN_CAP, the same 9999 ceiling as every
   other count), dealt first to the ghost nearest the
   aim, so a boss under the crosshair takes the whole
   fan (a throw itself never exceeds 9999) and any
   surplus past the cap would go to the next ghost.
   The surplus is not poured into a body that cannot
   take it: it flies
   on unassigned and picks up the next unsaturated
   ghost it comes within homing reach of (a farther
   crowd, a fresh respawn), and a talisman that
   blunders into a capped ghost passes through her
   instead of dying for nothing. Against one lone
   ghost, her share homes and the rest of the fan
   sweeps past her looking for work.
   Past 600 talismans in one throw they are bundled
   into sheaves, the way the bow bundles arrows past
   170: one simulated talisman stands for a small sheaf
   (drawn thicker, damage summed under the same cap),
   so Lv10000's 5000 talismans cost no more to fly,
   test or draw than Lv1200's 600. Up to Lv1000 every
   talisman is its own body in the air. */
function ofudaVolleyCap(lv){
  lv=Math.max(1,Math.floor(lv==null?hero.level:lv)||1);
  return DEBUG_MODE?DEBUG_STAT:594*lv;}
var OFUDA_ENTITY_MAX=600;
var OFUDA_ASSIGN_CAP=9999;
// A 22-degree half-angle in 3D, weighted toward aim over range.
function paperScore(x,y,z,fx,fy,fz,g){
  const dx=g.x-x,dz=g.z-z,dy=hitAimY(g)-y;
  const d=Math.sqrt(dx*dx+dy*dy+dz*dz)||.001;
  const dot=(dx*fx+dy*fy+dz*fz)/d;
  if(dot<.92718385||!hasLOS(x,z,g.x,g.z))return Infinity;
  return 150*(1-dot)+Math.log1p(d);
}
function steerPaper(p,dt){
  let target=p.targetRef;
  if(target&&(target.dead||p.hitSet[target.index]))p.targetRef=target=null;
  const speed=Math.hypot(p.vx,p.vy,p.vz)||13;
  let yaw=Math.atan2(p.vx,p.vz),pitch=Math.asin(clamp(p.vy/speed,-1,1));
  const free=Math.min(dt,Math.max(0,p.t-.10));
  if(!free)return;
  let next=speed;
  if(target){
    const dx=target.x-p.x,dz=target.z-p.z;
    const dy=hitAimY(target)-p.y;
    const delta=Math.atan2(dx,dz)-yaw,limit=6*free;
    yaw+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-limit,limit);
    pitch+=clamp(Math.atan2(dy,Math.hypot(dx,dz))-pitch,-limit,limit);
    next=36;
  }else{
    // Bank through empty space, easing back towards chest height.
    const height=groundHeightAt(p.x,p.z)+1.3;
    const bank=clamp((p.t-.10)/.22,0,1);
    yaw+=p.turn*4.5*free*bank;
    pitch+=(clamp((height-p.y)*.32,-.45,.45)-pitch)*(1-Math.exp(-8*free));
    next+=(13-next)*(1-Math.exp(-6*free));
  }
  p.vx=Math.sin(yaw)*Math.cos(pitch)*next;
  p.vy=Math.sin(pitch)*next;p.vz=Math.cos(yaw)*Math.cos(pitch)*next;
}
function throwOfuda(){
  weapon.cd=0.55;weapon.shots++;
  weapon.swingT=0.24;weapon.swingDur=0.24;
  weapon.swingDir=(weapon.shots%2)?1:-1;
  weapon.ofudaVolley=(weapon.ofudaVolley||0)+1;
  var n=onmyoCount();
  var yaw=camYawNow(),fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  const pitch=settings.levelLook?(weapon.ofudaPitch||0):player.pitch;
  const flat=Math.cos(pitch),up=Math.sin(pitch);
  const baseY=groundHeightAt(player.x,player.z)+player.camH;
  // Keep the original sheaf count even if the player points into empty space.
  let living=0;
  const cand=[];
  for(const g of challenge.ghosts){
    if(g.dead)continue;
    living++;
    const score=paperScore(player.x,baseY,player.z,fx*flat,up,fz*flat,g);
    if(score<Infinity)cand.push({g,score});
  }
  cand.sort((a,b)=>a.score-b.score);
  /* sheaves only past the entity ceiling, so a throw
     of up to 600 is dealt talisman by talisman and the
     9999 assignment cap is exact; a sheaf that would
     cross the cap is split, the surplus flying on to
     the next ghost */
  var bundle=Math.max(1,Math.ceil(n/OFUDA_ENTITY_MAX));
  var sheaves=Math.ceil(n/bundle);
  var assignCap=OFUDA_ASSIGN_CAP;
  var vs={id:weapon.ofudaVolley,assignCap:assignCap,
    assign:new Map(),dmg:new Map()};
  weapon.lastOfudaCount=n;
  var dmg=Math.max(1,Math.round(heroParam("ofuda")));
  var cap=ofudaVolleyCap();
  /* centre of the fan is dealt first: the aim ghost
     takes up to 9999, then the next ghost in aim order */
  var dealOrder=[];
  for(var di=0;di<sheaves;di++)dealOrder.push(di);
  dealOrder.sort(function(a,b){
    return Math.abs(a-(sheaves-1)/2)-
      Math.abs(b-(sheaves-1)/2);});
  var chunks=[],candIdx=0;
  for(var dj=0;dj<dealOrder.length;dj++){
    var sheafI=dealOrder[dj];
    var left=Math.min(bundle,n-sheafI*bundle);
    while(left>0){
      while(candIdx<cand.length&&
        (vs.assign.get(cand[candIdx].g)||0)>=assignCap)
        candIdx++;
      if(candIdx>=cand.length){
        chunks.push({sheaf:sheafI,count:left,target:null});
        left=0;break;
      }
      var tg=cand[candIdx].g;
      var room=assignCap-(vs.assign.get(tg)||0);
      var take=Math.min(left,room);
      chunks.push({sheaf:sheafI,count:take,target:tg});
      vs.assign.set(tg,(vs.assign.get(tg)||0)+take);
      left-=take;
    }
  }
  var entities=chunks.length;
  weapon.lastOfudaEntities=entities;
  // A narrow spread remains inside the aimed cone, including large volleys.
  const fan=Math.min(.16,.025*(sheaves-1));
  const step=sheaves>1?fan/(sheaves-1):0;
  const jitter=Math.min(1,(sheaves-1)/12);
  for(var i=0;i<entities;i++){
    var sheaf=chunks[i].count;
    var target=chunks[i].target;
    var off=(chunks[i].sheaf-(sheaves-1)/2)*step;
    var ca=Math.cos(off),sa=Math.sin(off);
    var dx=fx*ca+fz*sa,dz=-fx*sa+fz*ca;

    var speed=13*(0.9+((i*53)%17)/17*0.25*jitter+
      (1-jitter)*0.1);
    challengeGear.projectiles.push({kind:"ofuda",
      volley:weapon.ofudaVolley,volleyCap:cap,
      volleyState:vs,
      pierce:1,hitSet:{},bundle:sheaf,life:12,dmg:dmg,
      targetRef:target,
      /* surplus talismans stagger their first search
         over frames instead of scanning all at once */
      retargetT:target?0:0.1+(i%19)*0.035,
      x:player.x+fx*flat*.45,y:baseY+up*.45,z:player.z+fz*flat*.45,
      vx:dx*flat*speed,vy:up*speed,vz:dz*flat*speed,t:0,
      turn:off<0?-1:1,flight:0});
  }
  playSfx("paper",0.5,0,1.1);
  if(!playSfx("magic",0.3,0,1.15,null,0.02))
    noiseSweep(0.3,2200,900,0.12,"bandpass",0,null,null,2.6);
  challengeNoise(player.x,player.z,16,0.3);
  updateWeaponUI();
}
/* ---- the shikigami ----
   One free at the start, then a batch every 10s of
   cooldown after a 1s defenceless chant:
   shikigamiCount bodies at once (1 at Lv1, 2 at
   Lv100, 11 at Lv1000, 999 at Lv99800+), each
   strong in proportion (attack 20xLv, life
   100xLv times the form's hpMul). A body has no
   lifespan: it stays until it falls, or a newer
   summoning pushes the total past the hard ceiling
   of 999 alive and the oldest return first.
   The frame cost is bounded however large the army
   grows: a batch materialises over frames on a
   time budget (never one frozen lump, never a body
   dropped because the next chant landed first);
   only the nearest ranks wear a real cloned body,
   drawn from a small per-form pool, and everyone
   past the silhouette ranks is one point in a
   single additive Points cloud (a spirit light
   where the body stands) instead of a scene-graph
   subtree of their own; target picks are staggered
   on a per-frame budget, separation reads a spatial
   hash, strike sounds are capped, and the far ranks
   update on a stepped clock that stretches with
   the army, so ten thousand bodies cost a bounded
   slice of every frame.
   A first-person guard also has to stay out of the
   eyes: a body inside 4m of the camera, or inside
   8m dead ahead, is fully transparent, glow, shadow
   and slash arc included (shikiViewFadeTarget), the
   idle rings keep to her back and sides, and a
   combat slot that would park a body right in front
   of her face is shifted sideways. The bodies are
   all still there and still fighting; only the
   seeing of them gives way, so the ghost and the
   ground stay readable through the crowd.
   They take one of four orders, switched by swiping
   on the summon button itself (up: 攻撃, down: 守れ,
   left: 通常, right: 散策; a tap still summons).
   A run starts on 通常.
   守れ: they hold formation around her and strike
   only what enters their own attack range, from
   where they stand. 通常: the role army as designed
   (knight front, fox healing, dragon rear), hunting
   inside a leash around her. 散策: each body walks
   its own route across the whole map, striking only
   what enters its range without leaving the route.
   攻撃: no leash at all, every form hunts every
   living ghost, the fox included, holding its own
   recommended fighting distance.
   Every summon rolls its form at random from eight:
   the pitch black knight who whirls his katana, the
   white dog god who leaps and bites, the dragon who
   coils around its prey, the white fox with the
   great tail, the crow beating low over the street,
   the tiger crouched striped and heavy, the great
   snake rearing its hood, the red oni swinging his
   club. The base attack/life formulas above are
   shared; each form then takes its role numbers
   from SHIKI_CFG (life multiplier, speed, strike
   interval, per-hit share of the base attack, and
   range), so the eight fight as one army of front,
   flank, mid and rear ranks instead of eight copies
   of the same melee body. */
var SHIKI_CD=10,SHIKI_CAST=1;
/* the four orders. Radii are measured from the hero
   to the ghost; returnR is how far a body itself may
   stray before it gives up and comes back. 守れ and
   散策 pick targets only inside their own attack
   range (see updateShikigami), so their seekR only
   bounds the shared candidate list. 攻撃 and 散策
   have infinite leash/return on purpose. */
var SHIKI_ORDERS={
  guard:{seekR:12,leashR:16,returnR:24},
  normal:{seekR:34,leashR:44,returnR:56},
  wander:{seekR:0,leashR:Infinity,returnR:Infinity},
  attack:{seekR:Infinity,leashR:Infinity,
    returnR:Infinity}};
var SHIKI_ORDER_LABELS={guard:"守れ",normal:"通常",
  wander:"散策",attack:"攻撃"};
var _shikiOrder="normal";
function shikiOrder(){return SHIKI_ORDERS[_shikiOrder]||
  SHIKI_ORDERS.normal;}
/* never more than 999 alive at once, and
   no lifespan: the ceiling and death are the only
   ways a body leaves */
var SHIKI_MAX=HuntRules.ALLY_CAP;
var _shikiSeq=0;
var SHIKI_FORMS=["knight","dog","dragon","fox",
  "crow","tiger","snake","oni"];
var SHIKI_NAMES={knight:"黒騎士",dog:"犬神",
  dragon:"龍神",fox:"白狐",crow:"烏",tiger:"虎",
  snake:"大蛇",oni:"鬼"};
var SHIKI_GLOW={knight:0x35c8ff,dog:0xffb03a,
  dragon:0x2fe8c8,fox:0xffd9a0,crow:0x8a5cff,
  tiger:0xff7a26,snake:0x51d88a,oni:0xff3b30};
/* ---- role table: the one place to tune a form ----
   hpMul multiplies the shared life formula (the eight
   average 1.0, so the army's total life is unchanged);
   dmgMul is one hit's share of the shared base attack
   and never exceeds 1 — a long interval is paid for
   with range, pierce, area, slow or healing, not with
   a bigger number. Speeds are ordinary combat pace,
   around the onmyoji's walk 2.8 / dash 4.0; the dog
   and tiger only exceed it in their short pounce.
   stand is the preferred distance from the target. */
var SHIKI_CFG={
  knight:{role:"front",hpMul:1.6,speed:3.4,interval:0.8,
    dmgMul:1,range:3,stand:2.0,windup:0.5,hitDelay:0.18,
    tauntR:8},
  dog:{role:"flank",hpMul:0.85,speed:4.6,interval:0.6,
    dmgMul:0.75,range:3,stand:1.6,windup:0.42,hitDelay:0.15,
    dashR:8,dashSpeed:9.2,dashTime:0.34},
  dragon:{role:"rear",hpMul:1,speed:3.8,interval:2.4,
    dmgMul:1,range:35,stand:22,minStand:12,windup:0.85,
    hitDelay:0.62,pierce:5,pierceMul:0.5},
  fox:{role:"rear",hpMul:0.65,speed:4.2,interval:1.2,
    dmgMul:1,range:15,stand:10,minStand:6,windup:0.55,
    hitDelay:0.34,healInterval:3,healCount:5,healFrac:0.05},
  crow:{role:"rear",hpMul:0.55,speed:4.8,interval:1.4,
    dmgMul:1,range:25,stand:18,minStand:10,windup:0.6,
    hitDelay:0.3},
  tiger:{role:"flank",hpMul:0.85,speed:4.6,interval:0.7,
    dmgMul:0.9,range:4,stand:1.8,windup:0.46,hitDelay:0.17,
    backMul:1.5,dashR:7,dashSpeed:8.4,dashTime:0.3},
  snake:{role:"mid",hpMul:1.2,speed:3.6,interval:1.6,
    dmgMul:1,range:12,stand:9,minStand:6,windup:0.62,
    hitDelay:0.3,slowTime:2,slowMul:0.6,bossSlowMul:0.9},
  oni:{role:"front",hpMul:1.4,speed:3.2,interval:2.0,
    dmgMul:1,range:8,stand:3.2,windup:0.78,hitDelay:0.42,
    areaR:8,areaCount:8,areaMul:0.5}
};
function shikiCfg(form){
  return SHIKI_CFG[form]||SHIKI_CFG.knight;}
var SHIKI_STAND={},SHIKI_SPEED={};
SHIKI_FORMS.forEach(function(f){
  SHIKI_STAND[f]=SHIKI_CFG[f].stand;
  SHIKI_SPEED[f]=SHIKI_CFG[f].speed;
});
var SHIKI_LUNGE={knight:0.3,dog:0.95,dragon:0.85,
  fox:0.9,crow:1.0,tiger:0.85,snake:0.85,oni:0.45};
var SHIKI_CENTRE_Y={knight:1.15,dog:0.85,dragon:0,
  fox:0.8,crow:0.1,tiger:0.75,snake:0.45,oni:1.15};
var SHIKI_GLOW_S={knight:2.3,dog:2.3,dragon:3,
  fox:2.3,crow:2.6,tiger:2.5,snake:2.7,oni:2.6};
var SHIKI_GLOW_Y={knight:1.1,dog:1.1,dragon:0,
  fox:0.85,crow:0.1,tiger:0.8,snake:0.6,oni:1.2};
function shikiIsSerpent(form){
  return form==="dragon"||form==="snake";}
var _shikiList=[],_shikiCastT=0,_shikiSummonCd=0;
/* summoning batches waiting to materialise, queued so
   a chant that lands while the last batch is still
   arriving adds its bodies instead of overwriting
   them. Each frame builds a slice of the queue on a
   time budget: a hundred bodies in one frame is
   the freeze, a ripple of them over a second is a
   summoning. _shikiPending is the unborn total. */
var _shikiPending=0,_shikiPendingQueue=[];
var _shikiInit=false,_shikiMats=null,_shikiDeathToastAt=0;
var _shikiShadowMats=null,_shikiSfxT=0,_shikiSfxN=0;
var _shikiSepHash=new Map();
/* the coarse near grid enemy attacks pick from: a
   flat array of cells over the whole world, rebuilt
   by clearing only the cells that were used, so ten
   thousand bodies cost pushes, not map hashing */
var _shikiNearGrid=null,_shikiNearUsed=[];
function shikiNearCell(x,z){
  var gx=Math.floor(x/8)+48,gz=Math.floor(z/8)+48;
  if(gx<0)gx=0;else if(gx>95)gx=95;
  if(gz<0)gz=0;else if(gz>95)gz=95;
  return gz*96+gx;
}
function rebuildShikiNearGrid(){
  if(!_shikiNearGrid){
    _shikiNearGrid=[];
    for(var i=0;i<96*96;i++)_shikiNearGrid.push([]);
  }
  for(var u=0;u<_shikiNearUsed.length;u++)
    _shikiNearGrid[_shikiNearUsed[u]].length=0;
  _shikiNearUsed.length=0;
  for(var j=0;j<_shikiList.length;j++){
    var sh=_shikiList[j];
    var ci=shikiNearCell(sh.x,sh.z);
    var cell=_shikiNearGrid[ci];
    if(!cell.length)_shikiNearUsed.push(ci);
    cell.push(sh);
  }
}
var _shikiCellPool=[];
function shikiHashClear(map){
  map.forEach(function(cell){
    cell.length=0;_shikiCellPool.push(cell);});
  map.clear();
}
function shikiHashPush(map,key,item){
  var cell=map.get(key);
  if(!cell){
    cell=_shikiCellPool.pop()||[];
    map.set(key,cell);}
  cell.push(item);
}
/* ---- bodies are pooled, the army is not ----
   Ten thousand cloned scene-graph subtrees would
   bury the frame in matrix updates alone, however
   invisible. So a shikigami record is light (plain
   numbers), and only the nearest ranks wear a real
   body, borrowed from a small per-form pool and
   handed back when a nearer body needs it or its
   owner falls. Everyone past the silhouette ranks
   is one point in a single additive Points cloud:
   a spirit light where the body stands, coloured
   by form, faded by the same view rule. The drawn
   mesh count and the scene graph therefore stay
   bounded at any army size. */
var SHIKI_BODY_CAP=240;
var _shikiBodyPool={},_shikiBodyCount=0;
var _shikiLights=null,_shikiUiDirty=false;
var _shikiStrikeQueue=new Map();
function buildShikiBody(form){
  var parts=cloneShikiParts(form);
  var grp=new THREE.Group();
  grp.add(parts.root);
  var glow=new THREE.Sprite(new THREE.SpriteMaterial({
    map:softDotTexture(),color:SHIKI_GLOW[form],
    transparent:true,opacity:0,depthWrite:false,
    blending:THREE.AdditiveBlending}));
  glow.material.userData.shikiOwned=true;
  glow.visible=false;
  var glowS=SHIKI_GLOW_S[form]||2.3;
  glow.scale.set(glowS,glowS,1);
  glow.position.y=SHIKI_GLOW_Y[form]==null?1.1:
    SHIKI_GLOW_Y[form];
  grp.add(glow);
  if(!_shikiShadowMats){
    _shikiShadowMats={
      dragon:new THREE.MeshBasicMaterial({
        map:softDotTexture(),color:0x000000,
        transparent:true,opacity:0.3,depthWrite:false}),
      ground:new THREE.MeshBasicMaterial({
        map:softDotTexture(),color:0x000000,
        transparent:true,opacity:0.42,depthWrite:false})};}
  var flying=form==="dragon"||form==="crow";
  var shadow=new THREE.Mesh(shikiSharedGeo(
    new THREE.CircleGeometry(flying?0.55:
      (form==="tiger"||form==="oni"?0.72:0.62),20)),
    flying?_shikiShadowMats.dragon:
      _shikiShadowMats.ground);
  shadow.rotation.x=-Math.PI/2;
  shadow.visible=false;grp.add(shadow);
  var meshes=[];
  parts.root.traverse(function(o){
    if(!o.isMesh||o===parts.arc||o===parts.arc2)return;
    var geo=o.geometry;
    if(geo&&!geo.boundingSphere)geo.computeBoundingSphere();
    var r=geo&&geo.boundingSphere?
      geo.boundingSphere.radius:0.3;
    r*=Math.max(Math.abs(o.scale.x),Math.abs(o.scale.y),
      Math.abs(o.scale.z));
    meshes.push({m:o,r:r,cast:o.castShadow,mat:o.material});
  });
  _shikiBodyCount++;
  return {form:form,parts:parts,grp:grp,glow:glow,
    shadow:shadow,meshes:meshes,owner:null};
}
function destroyShikiBody(body){
  body.grp.traverse(function(o){
    if(o.geometry&&!(o.geometry.userData&&
       o.geometry.userData.shikiShared))
      o.geometry.dispose();
    var m=o.material;
    if(m&&m.userData&&m.userData.shikiOwned)m.dispose();
  });
  if(body.grp.parent)body.grp.parent.remove(body.grp);
  _shikiBodyCount--;
}
function acquireShikiBody(form){
  var pool=_shikiBodyPool[form];
  if(pool&&pool.length)return pool.pop();
  if(_shikiBodyCount<SHIKI_BODY_CAP)
    return buildShikiBody(form);
  /* the cap is full of other forms standing idle:
     retire one and build the form that is needed */
  for(var f in _shikiBodyPool){
    var other=_shikiBodyPool[f];
    if(other&&other.length){
      destroyShikiBody(other.pop());
      return buildShikiBody(form);
    }
  }
  return null;
}
function assignShikiBody(sh){
  if(sh.body)return true;
  var body=acquireShikiBody(sh.form);
  if(!body)return false;
  body.owner=sh;sh.body=body;
  sh.grp=body.grp;sh.parts=body.parts;
  sh.glow=body.glow;sh.shadow=body.shadow;
  sh.meshes=body.meshes;
  sh.trail.length=0;sh._lodApplied=false;
  sh.fadeApplied=1;
  body.grp.position.set(sh.x,0,sh.z);
  body.grp.visible=false;
  if(!body.grp.parent)scene.add(body.grp);
  return true;
}
function releaseShikiBody(sh){
  var body=sh.body;
  if(!body)return;
  if(sh.fadeMats){
    for(var i=0;i<sh.meshes.length;i++){
      var e=sh.meshes[i];
      e.m.material=e.mat;e.m.renderOrder=0;
    }
    sh.fadeMats.forEach(function(m){m.dispose();});
    sh.fadeMats=null;
  }
  if(body.parts.arc)body.parts.arc.visible=false;
  if(body.parts.arc2)body.parts.arc2.visible=false;
  body.grp.visible=false;
  if(body.grp.parent)body.grp.parent.remove(body.grp);
  body.owner=null;
  sh.body=null;sh.grp=null;sh.parts=null;
  sh.glow=null;sh.shadow=null;sh.meshes=[];
  sh.detail=3;sh._lodApplied=false;
  (_shikiBodyPool[body.form]=
    _shikiBodyPool[body.form]||[]).push(body);
}
function ensureShikiLights(){
  if(_shikiLights)return _shikiLights;
  var geo=new THREE.BufferGeometry();
  var pos=new Float32Array(SHIKI_MAX*3);
  var col=new Float32Array(SHIKI_MAX*3);
  geo.setAttribute("position",
    new THREE.BufferAttribute(pos,3));
  geo.setAttribute("color",
    new THREE.BufferAttribute(col,3));
  geo.setDrawRange(0,0);
  var mat=new THREE.PointsMaterial({
    size:1.7,sizeAttenuation:true,map:softDotTexture(),
    transparent:true,depthWrite:false,vertexColors:true,
    blending:THREE.AdditiveBlending,opacity:0.85});
  var points=new THREE.Points(geo,mat);
  points.frustumCulled=false;
  points.renderOrder=3;
  points.visible=false;
  scene.add(points);
  _shikiLights={points:points,geo:geo,pos:pos,col:col,
    colors:{}};
  for(var f in SHIKI_GLOW)
    _shikiLights.colors[f]=new THREE.Color(SHIKI_GLOW[f]);
  return _shikiLights;
}
/* one pass writes every light body into the cloud.
   Near the eye the view fade is judged here, exactly
   as for a real body, so a crowd of lights at arm's
   length is gone, not a white wall; far away the
   fade is one and no arithmetic is spent on it. */
function updateShikiLights(viewFx,viewFy,viewFz,viewY){
  /* the ten drawn bodies are the whole picture: the
     rest of the army is not drawn even as lights */
  if(_shikiLights){_shikiLights.geo.setDrawRange(0,0);
    _shikiLights.points.visible=false;}
  return;
  var L=ensureShikiLights();
  var n=0,pos=L.pos,col=L.col;
  /* a thousand additive lights at full size are a
     white wall; the army dims and shrinks its points
     as it grows, so the ghosts stay readable
     through the ranks */
  var total=_shikiList.length;
  L.points.material.size=total>4000?0.75:
    total>1000?1.05:1.7;
  var dim=total>4000?0.16:total>1000?0.3:0.55;
  for(var i=0;i<_shikiList.length;i++){
    var sh=_shikiList[i];
    if(sh.body)continue;
    var dx=sh.x-player.x,dz=sh.z-player.z;
    var d2=dx*dx+dz*dz;
    var fade=1;
    if(d2<196){
      var cy=(SHIKI_CENTRE_Y[sh.form]==null?1.15:
        SHIKI_CENTRE_Y[sh.form])+
        (sh.form==="dragon"?1.65:sh.form==="crow"?1.18:
         sh.form==="snake"?0.42:0);
      var vy=cy-viewY;
      var d=Math.sqrt(d2+vy*vy)||0.001;
      var cosA=(dx*viewFx+vy*viewFy+dz*viewFz)/d;
      fade=shikiViewFadeTarget(d,cosA);
      if(fade<=0)continue;
    }
    var baseY=sh.form==="dragon"?1.65:
      sh.form==="crow"?1.18:sh.form==="snake"?0.42:0;
    var cy2=baseY+(SHIKI_CENTRE_Y[sh.form]==null?1.15:
      SHIKI_CENTRE_Y[sh.form]);
    pos[n*3]=sh.x;
    pos[n*3+1]=groundHeightAt(sh.x,sh.z)+cy2;
    pos[n*3+2]=sh.z;
    var c=L.colors[sh.form];
    var b=dim*fade*(1+sh.hurtFlash*0.8);
    col[n*3]=c.r*b;col[n*3+1]=c.g*b;col[n*3+2]=c.b*b;
    n++;
  }
  L.geo.setDrawRange(0,n);
  L.geo.attributes.position.needsUpdate=true;
  L.geo.attributes.color.needsUpdate=true;
  L.points.visible=n>0&&!player.hiddenMode;
}
function shikiCdLeft(){return Math.max(0,_shikiSummonCd||0);}
function shikiAliveCount(){return _shikiList?_shikiList.length:0;}
function setShikiTarget(sh,g){
  if(sh.target===g)return;
  if(sh.target)
    sh.target._shikiClaim=
      Math.max(0,(sh.target._shikiClaim||1)-1);
  sh.target=g;
  sh.seekOpening=false;sh.sightAt=0;
  if(_shikiOrder==="attack"||_shikiOrder==="normal"){sh.navPath=null;sh.navT=0;}
  if(g)g._shikiClaim=(g._shikiClaim||0)+1;
}
function resetShikigamiArmy(){
  if(!_shikiList)_shikiList=[];
  _shikiList.forEach(function(sh){
    sh.gone=true;
    setShikiTarget(sh,null);
    releaseShikiBody(sh);
  });
  if(_shikiLights)_shikiLights.points.visible=false;
  clearShikiFx();
  _shikiList=[];_shikiCastT=0;_shikiSummonCd=0;
  _shikiPending=0;_shikiPendingQueue=[];
  _shikiInit=false;_recallOnCast=false;guardField=null;shikiFocus=null;shikiRoutes.clear();
  /* every run starts on 通常 */
  _shikiOrder="normal";
}
/* the order, set by swiping on the summon button
   (up: attack, down: guard, left: normal, right:
   wander) and applied to every body at once,
   including bodies summoned afterwards. Guard and
   normal drop any chase already past their leash;
   wander hands out fresh destinations. Paused,
   this refuses outright. */
var shikiFocus=null;
function aimShikiOrder(){
  const yaw=camYawNow(),pitch=settings.levelLook?(weapon.ofudaPitch||0):player.pitch;
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw),eye=groundHeightAt(player.x,player.z)+player.camH;
  let center=null,best=Infinity,direct=false;
  for(const g of challenge.ghosts){
    if(g.dead)continue;
    const x=g.x-player.x,z=g.z-player.z,along=x*fx+z*fz;
    if(along<=0)continue;
    const side=Math.abs(x*fz-z*fx),dy=hitAimY(g)-eye;
    const miss=Math.hypot(Math.max(0,side-(g.hitR||.5)*.5),
      Math.max(0,Math.abs(dy-along*Math.tan(pitch))-(g.scaleY||1)*.75));
    if(miss>along*.4)continue;
    const score=miss/along+along*.0006;
    if(score>=best||!hasLOS(player.x,player.z,g.x,g.z))continue;
    best=score;center=g;direct=miss<=along*.055;
  }
  if(!center)return null;
  let group=[center];
  if(!direct){
    for(const g of challenge.ghosts){
      if(g!==center&&!g.dead&&dist2d(g.x,g.z,center.x,center.z)<=12&&
         Math.abs(groundHeightAt(g.x,g.z)-groundHeightAt(center.x,center.z))<=3.2)group.push(g);
    }
  }
  return group;
}
function setShikiOrder(mode){
  if(game.mode!=="playing"||weapon.kind!=="onmyo")
    return false;
  if(!SHIKI_ORDERS[mode])return false;
  if(_shikiOrder===mode&&mode!=="attack")return false;
  shikiFocus=mode==="attack"?aimShikiOrder():null;
  if(mode==="attack")notifyHunt(!shikiFocus?"攻撃　全域を索敵":
    shikiFocus.length===1?"集中攻撃　"+kindOf(shikiFocus[0]).name:
    "集団攻撃　"+shikiFocus.length+"体",1.7);
  _shikiOrder=mode;
  var order=shikiOrder();
  _shikiList.forEach(function(sh,idx){
    /* staggered, so all spirits do not re-pick
       in the same frame; the budget spreads them */
    sh.pickT=Math.min(sh.pickT,(idx%48)*0.01);
    resetShikiRoute(sh);
    if(mode==="attack"){
      setShikiTarget(sh,null);
      sh.healTarget=null;
      if(shikiFocus){
        const g=shikiFocus[idx%shikiFocus.length];
        if(!W.mapRuntime||Math.abs(groundHeightAt(sh.x,sh.z)-groundHeightAt(g.x,g.z))<=3.2){
          sh.claimRank=g._shikiClaim||0;
          setShikiTarget(sh,g);
        }
      }
    }
    if(sh.target&&
       dist2d(sh.target.x,sh.target.z,player.x,player.z)>
         order.leashR)
      setShikiTarget(sh,null);
  });
  if(!playSfx("switch",0.4,0,
     _shikiOrder==="attack"?1.25:
     _shikiOrder==="wander"?1.05:
     _shikiOrder==="normal"?0.95:0.85))
    sndClick();
  updateWeaponUI();
  return true;
}
/* a leaving body is not destroyed: it goes back to
   the pool for the next rank that needs a shape */
function disposeShiki(sh){releaseShikiBody(sh);}
/* one way out for every quiet leaving (life run out,
   ceiling trimming): the claim on its ghost is handed
   back and the borrowed body returns to the pool.
   No kill, no experience, no toast: returning is
   not dying. */
function removeShikigamiAt(idx){
  var sh=_shikiList[idx];
  if(!sh)return null;
  sh.gone=true;
  setShikiTarget(sh,null);
  _shikiList.splice(idx,1);
  releaseShikiBody(sh);
  return sh;
}
function trimShikigamiToCap(){
  /* the list is in summoning order, so the front is
     the oldest bodies still standing; a thousand
     over the ceiling leave in one splice, not a
     thousand shifts of a ten-thousand list */
  var excess=_shikiList.length-SHIKI_MAX;
  if(excess<=0)return 0;
  var olds=_shikiList.splice(0,excess);
  olds.forEach(function(old,i){
    old.gone=true;
    setShikiTarget(old,null);
    releaseShikiBody(old);
    if(i%16===0)spawnHitBurst(old.x,1.3,old.z,6);
  });
  return excess;
}
/* Each spirit in the strike takes the calculated damage once.
   Damage never scales with the target spirit’s HP. */
function damageShikigami(sh,dmg,reason){
  if(!sh||sh.hp<=0)return false;
  // Keep the existing armour-piercing exception shared with the player.
  const armorMul=reason==='meteor'||reason==='gravehand'?1:Math.pow(.97,hunt?.armor||0);
  sh.hp-=Math.max(1,Math.round(dmg*armorMul));
  sh.hurtFlash=1;
  spawnHitBurst(sh.x,1.2,sh.z,8);
  if(sh.hp>0)return false;
  var idx=_shikiList.indexOf(sh);
  if(idx>=0)removeShikigamiAt(idx);
  spawnHitBurst(sh.x,1.2,sh.z,24);
  var time=game.elapsed||0;
  if(time-_shikiDeathToastAt>2){
    _shikiDeathToastAt=time;
    if(!playSfx("shade",0.5,0,0.85))
      tone(880,220,0.8,"sawtooth",0.14);
    toast("式神が倒れた（残り"+
      _shikiList.length+"体）",1.6);
  }
  _shikiUiDirty=true;
  return true;
}
/* how solid a body may look from the camera: near
   the eye it is not faint, it is gone. Inside 4m
   the opacity is exactly 0 (body, glow, shadow and
   slash arc alike), easing back to solid at 8m.
   Standing in the centre of the view (within about
   10 degrees of the sight line, fading in from 24)
   stretches the gone zone to 8m and the return to
   14m, so the ghost and the ground in front of her
   stay readable however thick the crowd gets; off
   to the side the plain 4-8m rule applies. The body
   is all still there and still fighting at opacity
   0; only the seeing of it gives way. Pure numbers,
   kept apart from the material work below so the
   distances can be checked without a scene:
   side   1/3/4/6/8/14m -> 0/0/0/0.5/1/1
   centre 1/3/4/6/8/14m -> 0/0/0/0/0/1 */
function shikiSmooth01(t){
  t=clamp(t,0,1);return t*t*(3-2*t);}
function shikiViewFadeTarget(dist,cosAng){
  var prox=shikiSmooth01((dist-4)/4);
  var centre=shikiSmooth01((cosAng-0.9135)/0.0713);
  var centreCap=shikiSmooth01((dist-8)/6);
  var cap=1-centre*(1-centreCap);
  return Math.min(prox,cap);
}
/* apply one opacity to one body. The body wears
   shared materials, so a faded body swaps each of
   them for a private transparent clone (only the
   bodies near the eye ever pay for clones, and they
   are handed back the moment the body is solid
   again). Depth writing is off while faded: the
   ghost behind is opaque and already drawn, so it
   shows through the blend, and faded bodies do not
   punch holes in each other. */
function applyShikiFade(sh,opacity){
  if(opacity<0.001)opacity=0;
  var prev=sh.fadeApplied==null?1:sh.fadeApplied;
  if(Math.abs(opacity-prev)<0.008&&
     (opacity>=0.999)==!sh.fadeMats&&
     (opacity===0)===(prev===0))return;
  sh.fadeApplied=opacity;
  if(opacity>=0.999){
    if(sh.fadeMats){
      for(var i=0;i<sh.meshes.length;i++){
        var e0=sh.meshes[i];
        e0.m.material=e0.mat;
        e0.m.renderOrder=0;
        e0.m.visible=e0.r>=(sh._lodHideR==null?-1:
          sh._lodHideR);
        e0.m.castShadow=sh.detail===0?e0.cast:false;
      }
      sh.fadeMats.forEach(function(m){m.dispose();});
      sh.fadeMats=null;
    }
    return;
  }
  if(!sh.fadeMats){
    sh.fadeMats=new Map();
    for(var j=0;j<sh.meshes.length;j++){
      var e1=sh.meshes[j];
      var clone=sh.fadeMats.get(e1.mat);
      if(!clone){
        clone=e1.mat.clone();
        clone.transparent=true;
        clone.depthWrite=false;
        clone.userData.shikiOwned=true;
        clone.userData.shikiBaseOpacity=
          e1.mat.opacity==null?1:e1.mat.opacity;
        sh.fadeMats.set(e1.mat,clone);
      }
      e1.m.material=clone;
      e1.m.renderOrder=3;
      e1.m.castShadow=false;
    }
  }
  sh.fadeMats.forEach(function(m){
    m.opacity=opacity*m.userData.shikiBaseOpacity;});
  /* fully gone means not drawn at all, not drawn at
     opacity 0: a ring of near bodies must not cost
     the frame it is hiding from. The LOD rank still
     decides which pieces come back (applyShikiLOD
     reads fadeApplied the same way). */
  var hideR=sh._lodHideR==null?-1:sh._lodHideR;
  for(var k=0;k<sh.meshes.length;k++){
    var e2=sh.meshes[k];
    e2.m.visible=opacity>0&&e2.r>=hideR;
  }
}
function shikiMats(){
  if(_shikiMats)return _shikiMats;
  function std(c,r,m,e,ei,map){
    return new THREE.MeshStandardMaterial({color:c,
      roughness:r==null?0.8:r,metalness:m||0,
      emissive:e||0x000000,
      emissiveIntensity:ei==null?1:ei,map:map||null});
  }
  var armorTex=null,furTex=null,scaleTex=null;
  try{
    armorTex=canvasTex(256,256,function(g,w,h){
      g.fillStyle="#141922";g.fillRect(0,0,w,h);
      speckle(g,w,h,900,["#0a0d13","#1d2634","#232f42"],
        1,4);
      g.strokeStyle="rgba(120,150,190,.28)";
      for(var i=0;i<46;i++){
        g.lineWidth=1;g.beginPath();
        var x=Math.random()*w,y=Math.random()*h;
        g.moveTo(x,y);
        g.lineTo(x+rand(-36,36),y+rand(8,52));g.stroke();
      }
    },2,2);
    furTex=canvasTex(256,256,function(g,w,h){
      g.fillStyle="#e9e2d2";g.fillRect(0,0,w,h);
      for(var i=0;i<2600;i++){
        g.strokeStyle=Math.random()<0.5?
          "rgba(190,175,150,.5)":"rgba(255,252,244,.55)";
        g.lineWidth=1;
        var x=Math.random()*w,y=Math.random()*h;
        g.beginPath();g.moveTo(x,y);
        g.lineTo(x+rand(-3,3),y+rand(7,16));g.stroke();
      }
    },2,2);
    scaleTex=canvasTex(256,256,function(g,w,h){
      g.fillStyle="#14524a";g.fillRect(0,0,w,h);
      var r=17;
      for(var row=0;row<h/r+1;row++)
        for(var col=-1;col<w/r+1;col++){
          var cx=col*r*1.4+(row%2?r*0.7:0),cy=row*r*0.82;
          var gr=g.createRadialGradient(cx,cy-r*0.3,2,
            cx,cy,r*1.15);
          gr.addColorStop(0,"#2b8a76");
          gr.addColorStop(0.72,"#175c50");
          gr.addColorStop(1,"#0a352e");
          g.fillStyle=gr;
          g.beginPath();g.arc(cx,cy,r,0,Math.PI);g.fill();
          g.strokeStyle="rgba(6,32,28,.65)";
          g.lineWidth=2;g.stroke();
        }
    },3,2);
  }catch(e){}
  _shikiMats={
    armor:std(0x646e7e,0.42,0.85,0x0a1220,0.45,armorTex),
    armorDark:std(0x0b0d12,0.5,0.8,0x0a1220,0.5),
    trim:std(0x11161f,0.32,0.9,0x10283c,0.55),
    cape:std(0x07080c,0.95,0,0x05070d,0.6),
    plume:std(0x4a0f16,0.9,0,0x2a060b,0.7),
    blade:std(0xb9c9d9,0.16,0.95,0x2c4a66,0.9),
    eyeCyan:new THREE.MeshBasicMaterial({color:0x7fe7ff}),
    core:new THREE.MeshBasicMaterial({color:0x35c8ff}),
    fur:std(0xffffff,0.92,0,0x2a241a,0.32,furTex),
    furShade:std(0xcabfa8,0.95,0,0x241e14,0.3),
    dogDark:std(0x2a2320,0.6,0.1,0x0d0a08,0.4),
    collar:std(0xa8232a,0.7,0,0x38070b,0.7),
    gold:std(0xc9a24a,0.3,0.9,0x4a3208,0.7),
    eyeAmber:new THREE.MeshBasicMaterial({color:0xffb03a}),
    tongue:std(0x9a4a52,0.65,0,0x2e0f13,0.5),
    teeth:std(0xf2ecdc,0.45,0,0x33301f,0.4),
    dragon:std(0xffffff,0.5,0.25,0x06231e,0.65,scaleTex),
    belly:std(0xd8c9a3,0.8,0,0x2e2817,0.4),
    fin:std(0x8c2f39,0.75,0,0x330d12,0.7),
    horn:std(0xe6dcc2,0.5,0.1,0x2e2a1c,0.45),
    eyeGold:new THREE.MeshBasicMaterial({color:0xffd24a}),
    paper:std(0xf6f0dc,0.85,0,0x4a3f22,0.7),
    ink:std(0x1c1c22,0.8,0,0x050506,0.5),
    fox:std(0xf7f2e6,0.92,0,0x2e2a20,0.35,furTex),
    foxShade:std(0xd8cfbc,0.95,0,0x241e14,0.3),
    foxMark:std(0xb03a2e,0.8,0,0x380d08,0.6),
    eyeRed:new THREE.MeshBasicMaterial({color:0xff4a3a}),
    crow:std(0x1b1626,0.65,0.15,0x120a24,0.55),
    crowWing:std(0x2c2145,0.7,0.1,0x180e30,0.5),
    beak:std(0x35303c,0.45,0.2,0x0d0a14,0.5),
    eyeViolet:new THREE.MeshBasicMaterial({color:0xb78cff}),
    tiger:std(0xe08a34,0.9,0,0x331a06,0.4,furTex),
    tigerCream:std(0xf2e3c8,0.92,0,0x2a2012,0.32),
    stripe:std(0x241a12,0.85,0,0x0d0805,0.4),
    snake:std(0xb9f2c2,0.5,0.2,0x0a2e14,0.6,scaleTex),
    snakeBelly:std(0xe4e0b8,0.8,0,0x2e2a14,0.4),
    snakeDark:std(0x1e4d2a,0.6,0.1,0x081f0e,0.5),
    oni:std(0xa83226,0.75,0,0x380d08,0.5),
    oniDark:std(0x6e1f18,0.8,0,0x240806,0.5),
    oniHair:std(0x1c1410,0.95,0,0x080505,0.4),
    club:std(0x4a3421,0.9,0,0x1a1006,0.4)
  };
  _shikiMats.cape.side=THREE.DoubleSide;
  _shikiMats.fin.side=THREE.DoubleSide;
  _shikiMats.paper.side=THREE.DoubleSide;
  return _shikiMats;
}
/* one geometry per shape, however many bodies wear it:
   the builders ask for the same cylinders and cones by
   the dozen, so identical simple shapes are cached and
   the duplicate the builder just made is freed. The
   cape sheet is exempt (each knight bends and waves
   his own vertices), as are tube/extrude shapes whose
   parameters are curves, not numbers. */
var _shikiGeoCache={};
function shikiSharedGeo(geo){
  var t=geo.type;
  if(t!=="BoxGeometry"&&t!=="ConeGeometry"&&
     t!=="CylinderGeometry"&&t!=="SphereGeometry"&&
     t!=="TorusGeometry"&&t!=="OctahedronGeometry"&&
     t!=="CircleGeometry"&&t!=="LatheGeometry")
    return geo;
  var key=t+"|"+JSON.stringify(geo.parameters);
  var hit=_shikiGeoCache[key];
  if(hit){geo.dispose();return hit;}
  geo.userData.shikiShared=true;
  _shikiGeoCache[key]=geo;
  return geo;
}
function shPart(parent,geo,mat,x,y,z){
  var m=new THREE.Mesh(shikiSharedGeo(geo),mat);
  m.position.set(x||0,y||0,z||0);
  m.castShadow=true;
  parent.add(m);return m;
}
function shLathe(pts,seg){
  return new THREE.LatheGeometry(pts.map(function(q){
    return new THREE.Vector2(q[0],q[1]);}),seg||20);
}
function shOfuda(parent,x,y,z,s){
  var M=shikiMats(),g=new THREE.Group();
  g.position.set(x,y,z);g.scale.setScalar(s||1);
  var tag=shPart(g,new THREE.BoxGeometry(0.13,0.34,0.012),
    M.paper,0,-0.17,0);
  tag.castShadow=false;
  shPart(g,new THREE.BoxGeometry(0.035,0.2,0.016),
    M.ink,0,-0.16,0).castShadow=false;
  shPart(g,new THREE.BoxGeometry(0.09,0.03,0.016),
    M.collar,0,-0.05,0).castShadow=false;
  parent.add(g);return g;
}
/* ---- the black knight: 2.15m of pitch black armour,
   horned helm, tattered cape, a katana longer than
   his arm, cyan eyes and a cyan core in the chest ---- */
function buildShikiKnight(){
  var M=shikiMats(),root=new THREE.Group();
  var hips=new THREE.Group();hips.position.y=1.04;root.add(hips);
  var legs=[];
  [-1,1].forEach(function(sd){
    var leg=new THREE.Group();
    leg.position.set(sd*0.17,0,0);hips.add(leg);legs.push(leg);
    var thigh=shPart(leg,
      new THREE.CylinderGeometry(0.115,0.085,0.5,12),
      M.armor,0,-0.25,0);
    thigh.scale.z=1.15;
    var knee=shPart(leg,new THREE.SphereGeometry(0.095,12,10),
      M.trim,0,-0.52,0.02);
    knee.scale.set(1,1.1,1);
    var spike=shPart(leg,new THREE.ConeGeometry(0.04,0.16,8),
      M.trim,0,-0.52,0.14);
    spike.rotation.x=Math.PI/2;
    var shin=shPart(leg,
      new THREE.CylinderGeometry(0.085,0.058,0.46,12),
      M.armor,0,-0.76,-0.01);
    shin.scale.z=1.2;
    var foot=shPart(leg,new THREE.ConeGeometry(0.085,0.34,10),
      M.armorDark,0,-1.0,0.1);
    foot.rotation.x=Math.PI/2;foot.scale.set(0.85,1,0.55);
    var heel=shPart(leg,new THREE.SphereGeometry(0.08,10,8),
      M.armorDark,0,-1.0,-0.05);
    heel.scale.set(0.9,0.55,1);
  });
  /* faulds: three lames and hanging tassets */
  for(var fi=0;fi<3;fi++){
    var lame=shPart(hips,
      new THREE.CylinderGeometry(0.31+fi*0.035,
        0.34+fi*0.04,0.11,18,1,true),
      fi%2?M.trim:M.armor,0,0.1-fi*0.09,0);
    lame.scale.z=0.8;
  }
  [-1,1].forEach(function(sd){
    var tas=shPart(hips,new THREE.ConeGeometry(0.15,0.42,10),
      M.armor,sd*0.27,-0.16,0.05);
    tas.rotation.x=Math.PI;tas.scale.set(1,1,0.45);
    tas.rotation.z=sd*0.16;
  });
  var torso=new THREE.Group();torso.position.y=0.08;hips.add(torso);
  var chest=shPart(torso,shLathe([[0.02,0],[0.29,0.02],
    [0.34,0.2],[0.3,0.44],[0.35,0.6],[0.27,0.74],
    [0.13,0.82],[0.02,0.84]],24),M.armor,0,0,0);
  chest.scale.z=0.78;
  var ridge=shPart(torso,new THREE.BoxGeometry(0.045,0.62,0.05),
    M.trim,0,0.42,0.26);
  ridge.rotation.x=0.08;
  var core=shPart(torso,new THREE.OctahedronGeometry(0.085),
    M.core,0,0.5,0.28);
  core.scale.set(1,1.35,0.6);core.castShadow=false;
  var collarRing=shPart(torso,
    new THREE.TorusGeometry(0.19,0.045,8,20),M.trim,0,0.8,0);
  collarRing.rotation.x=Math.PI/2;collarRing.scale.z=1;
  var belt=shPart(torso,
    new THREE.TorusGeometry(0.315,0.035,8,22),M.armorDark,0,0.06,0);
  belt.rotation.x=Math.PI/2;belt.scale.set(1,0.8,1);
  shOfuda(torso,0.16,0.34,0.27,0.9);
  /* cape: a bent, tattered sheet that waves as he runs */
  var capePivot=new THREE.Group();
  capePivot.position.set(0,0.78,-0.24);torso.add(capePivot);
  var capeGeo=new THREE.PlaneGeometry(0.88,1.42,8,10);
  var cpos=capeGeo.attributes.position,capeBase=[];
  for(var ci=0;ci<cpos.count;ci++){
    var cx=cpos.getX(ci),cy=cpos.getY(ci);
    var drop=(0.71-cy)/1.42;
    if(drop>0.92)cy+=((ci%3)*0.09);
    cpos.setXYZ(ci,cx*(1+drop*0.25),cy,
      -drop*drop*0.3-Math.abs(cx)*0.18);
    capeBase.push([cpos.getX(ci),cy,cpos.getZ(ci)]);
  }
  capeGeo.computeVertexNormals();
  var cape=shPart(capePivot,capeGeo,M.cape,0,-0.71,0);
  cape.castShadow=false;
  var arms=[];
  [-1,1].forEach(function(sd,ai){
    var arm=new THREE.Group();
    arm.position.set(sd*0.4,0.68,0);torso.add(arm);arms.push(arm);
    var pauldron=shPart(arm,
      new THREE.SphereGeometry(0.25,18,12,0,Math.PI*2,0,
        Math.PI*0.62),M.armor,sd*0.05,0.05,0);
    pauldron.scale.set(1.18,0.88,1.18);
    var lame2=shPart(arm,
      new THREE.SphereGeometry(0.21,16,10,0,Math.PI*2,0,
        Math.PI*0.55),M.trim,sd*0.07,-0.09,0);
    lame2.scale.set(1.15,0.8,1.15);
    for(var spi=0;spi<3;spi++){
      var scone=shPart(arm,
        new THREE.ConeGeometry(0.045,0.3-spi*0.05,8),
        M.trim,sd*(0.1+spi*0.09),0.3-spi*0.05,-0.06+spi*0.06);
      scone.rotation.z=-sd*(0.35+spi*0.22);
    }
    var upper=shPart(arm,
      new THREE.CylinderGeometry(0.095,0.075,0.38,12),
      M.armorDark,sd*0.04,-0.24,0);
    upper.rotation.z=sd*0.1;
    var elbow=shPart(arm,new THREE.SphereGeometry(0.08,12,10),
      M.trim,sd*0.07,-0.45,0);
    var espike=shPart(arm,new THREE.ConeGeometry(0.035,0.15,8),
      M.trim,sd*0.07,-0.45,-0.1);
    espike.rotation.x=-Math.PI/2;
    var fore=shPart(arm,shLathe([[0.02,0],[0.1,0.04],
      [0.115,0.2],[0.085,0.36],[0.03,0.4]],14),
      M.armor,sd*0.08,-0.82,0.01);
    var gauntlet=shPart(arm,new THREE.SphereGeometry(0.09,12,10),
      M.armorDark,sd*0.08,-0.86,0.03);
    gauntlet.scale.set(0.9,1.25,1.05);
  });
  /* the katana: extruded curved blade, long enough to
     read as a whirlwind when he swings it */
  var sword=new THREE.Group();
  sword.position.set(0.08,-0.86,0.05);
  sword.rotation.x=-0.35;arms[1].add(sword);
  var grip=shPart(sword,
    new THREE.CylinderGeometry(0.032,0.036,0.4,10),
    M.armorDark,0,0.05,0);
  for(var gi=0;gi<3;gi++){
    var wrap=shPart(sword,
      new THREE.TorusGeometry(0.037,0.009,6,14),M.plume,
      0,-0.08+gi*0.09,0);
    wrap.rotation.x=Math.PI/2;
  }
  shPart(sword,new THREE.OctahedronGeometry(0.055),M.gold,0,-0.18,0);
  var guard=shPart(sword,
    new THREE.CylinderGeometry(0.115,0.115,0.028,18),
    M.gold,0,0.27,0);
  var bladeShape=new THREE.Shape();
  bladeShape.moveTo(-0.048,0);
  bladeShape.quadraticCurveTo(-0.055,0.8,-0.01,1.42);
  bladeShape.quadraticCurveTo(0.03,1.56,0.075,1.58);
  bladeShape.quadraticCurveTo(0.055,0.8,0.048,0);
  bladeShape.closePath();
  var bladeGeo=new THREE.ExtrudeGeometry(bladeShape,
    {depth:0.016,bevelEnabled:true,bevelThickness:0.006,
     bevelSize:0.008,bevelSegments:1,steps:1});
  var blade=shPart(sword,bladeGeo,M.blade,0,0.29,-0.008);
  var edge=shPart(sword,new THREE.BoxGeometry(0.012,1.42,0.02),
    M.eyeCyan,0.052,0.98,0);
  edge.rotation.z=-0.03;edge.castShadow=false;
  /* slash arc: a cyan crescent that flashes on the swing */
  var arc=new THREE.Mesh(
    new THREE.TorusGeometry(1.65,0.055,8,36,2.2),
    new THREE.MeshBasicMaterial({color:0x7fe7ff,
      transparent:true,opacity:0,depthWrite:false,
      blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
  arc.position.y=1.35;arc.rotation.x=Math.PI/2;
  arc.visible=false;root.add(arc);
  var arc2=new THREE.Mesh(
    new THREE.TorusGeometry(1.95,0.03,8,36,1.7),
    arc.material.clone());
  arc2.position.y=1.2;arc2.rotation.x=Math.PI/2;
  arc2.visible=false;root.add(arc2);
  arc.material.userData.shikiOwned=true;
  arc2.material.userData.shikiOwned=true;
  /* horned helm, eye slit, crimson plume */
  var head=new THREE.Group();head.position.y=0.92;torso.add(head);
  var helm=shPart(head,shLathe([[0.02,-0.16],[0.17,-0.14],
    [0.2,0.02],[0.185,0.18],[0.13,0.3],[0.02,0.36]],20),
    M.armor,0,0,0);
  helm.scale.z=1.08;
  var visor=shPart(head,new THREE.BoxGeometry(0.26,0.2,0.06),
    M.armorDark,0,-0.02,0.17);
  visor.rotation.x=0.12;
  var slit=shPart(head,new THREE.BoxGeometry(0.19,0.028,0.02),
    M.eyeCyan,0,0.05,0.205);
  slit.castShadow=false;
  for(var vti=0;vti<4;vti++)
    shPart(head,new THREE.BoxGeometry(0.02,0.09,0.02),
      M.trim,-0.06+vti*0.04,-0.1,0.2).castShadow=false;
  [-1,1].forEach(function(sd){
    var hornCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(sd*0.15,0.16,-0.02),
      new THREE.Vector3(sd*0.34,0.3,-0.06),
      new THREE.Vector3(sd*0.44,0.55,-0.14),
      new THREE.Vector3(sd*0.4,0.8,-0.26)]);
    shPart(head,new THREE.TubeGeometry(hornCurve,12,0.045,8),
      M.trim,0,0,0);
    var hornTip=shPart(head,new THREE.ConeGeometry(0.04,0.22,8),
      M.trim,sd*0.4,0.88,-0.3);
    hornTip.rotation.x=-0.5;hornTip.rotation.z=sd*0.15;
  });
  for(var pli=0;pli<6;pli++){
    var plume=shPart(head,new THREE.ConeGeometry(0.075,0.42,8),
      M.plume,0,0.36,-0.02-pli*0.075);
    plume.scale.set(0.32,1,1);
    plume.rotation.x=-0.5-pli*0.13;
  }
  return {root:root,hips:hips,torso:torso,head:head,
    legL:legs[0],legR:legs[1],armL:arms[0],armR:arms[1],
    capePivot:capePivot,cape:cape,capeBase:capeBase,
    sword:sword,arc:arc,arc2:arc2,core:core};
}
/* ---- the dog god: a white spirit dog, red collar and
   gold bell, curled tail, ofuda on the forehead ---- */
function buildShikiDog(){
  var M=shikiMats(),root=new THREE.Group();
  var body=new THREE.Group();body.position.y=0.8;root.add(body);
  var chest=shPart(body,new THREE.SphereGeometry(0.36,20,16),
    M.fur,0,0,0.2);
  chest.scale.set(0.88,1,1.35);
  var hipsD=shPart(body,new THREE.SphereGeometry(0.33,20,16),
    M.fur,0,0.03,-0.42);
  hipsD.scale.set(0.9,0.98,1.25);
  var belly=shPart(body,
    new THREE.CylinderGeometry(0.29,0.31,0.62,16),M.fur,0,-0.03,-0.1);
  belly.rotation.x=Math.PI/2;belly.scale.set(0.88,1,1);
  var ruff=shPart(body,shLathe([[0.1,-0.3],[0.34,-0.18],
    [0.42,0.02],[0.36,0.2],[0.18,0.34]],18),M.fur,0,0.1,0.52);
  ruff.rotation.x=1.15;ruff.scale.set(1,1,0.9);
  for(var spi=0;spi<7;spi++){
    var spine=shPart(body,new THREE.ConeGeometry(0.07,0.24,8),
      M.furShade,0,0.34,-0.62+spi*0.19);
    spine.scale.set(0.45,1,1);spine.rotation.x=-0.45;
  }
  var collar=shPart(body,new THREE.TorusGeometry(0.3,0.05,10,22),
    M.collar,0,0.16,0.55);
  collar.rotation.x=1.25;
  var bell=shPart(body,new THREE.SphereGeometry(0.085,14,12),
    M.gold,0,-0.14,0.72);
  shPart(body,new THREE.BoxGeometry(0.1,0.018,0.02),
    M.dogDark,0,-0.17,0.79).castShadow=false;
  [-1,1].forEach(function(sd){
    for(var shi=0;shi<3;shi++){
      var shide=shPart(body,new THREE.BoxGeometry(0.07,0.13,0.015),
        M.paper,sd*0.3,-0.08-shi*0.1,0.5);
      shide.rotation.z=sd*(shi%2?0.5:-0.5);
      shide.castShadow=false;
    }
  });
  var head=new THREE.Group();
  head.position.set(0,0.26,0.78);body.add(head);
  var skull=shPart(head,new THREE.SphereGeometry(0.26,20,16),
    M.fur,0,0,0);
  skull.scale.set(0.92,0.98,1.05);
  [-1,1].forEach(function(sd){
    var cheek=shPart(head,new THREE.SphereGeometry(0.16,14,12),
      M.fur,sd*0.17,-0.1,0.08);
    cheek.scale.set(0.7,1,1.1);
    var brow=shPart(head,new THREE.SphereGeometry(0.075,10,8),
      M.furShade,sd*0.12,0.13,0.2);
    brow.scale.set(1.3,0.55,0.7);
    var eye=shPart(head,new THREE.SphereGeometry(0.037,10,8),
      M.eyeAmber,sd*0.125,0.05,0.225);
    eye.castShadow=false;
  });
  var muzzle=shPart(head,
    new THREE.CylinderGeometry(0.105,0.17,0.38,14),M.fur,0,-0.05,0.32);
  muzzle.rotation.x=Math.PI/2;muzzle.scale.set(1,1,0.82);
  var nose=shPart(head,new THREE.SphereGeometry(0.062,12,10),
    M.dogDark,0,0.0,0.52);
  nose.scale.set(1.15,0.8,0.8);
  [-1,1].forEach(function(sd){
    var fang=shPart(head,new THREE.ConeGeometry(0.028,0.15,8),
      M.teeth,sd*0.085,-0.17,0.44);
    fang.rotation.x=Math.PI;
    var tooth=shPart(head,new THREE.ConeGeometry(0.02,0.08,6),
      M.teeth,sd*0.04,-0.16,0.48);
    tooth.rotation.x=Math.PI;
  });
  var jaw=new THREE.Group();jaw.position.set(0,-0.14,0.08);
  head.add(jaw);
  var jawMesh=shPart(jaw,
    new THREE.CylinderGeometry(0.085,0.13,0.36,12),M.furShade,0,-0.03,0.2);
  jawMesh.rotation.x=Math.PI/2;jawMesh.scale.set(1,1,0.7);
  var tongue=shPart(jaw,new THREE.SphereGeometry(0.07,12,8),
    M.tongue,0,0.01,0.3);
  tongue.scale.set(0.75,0.32,1.5);
  [-1,1].forEach(function(sd){
    var jt=shPart(jaw,new THREE.ConeGeometry(0.022,0.1,6),
      M.teeth,sd*0.07,0.03,0.38);
  });
  var ears=[];
  [-1,1].forEach(function(sd){
    var ear=new THREE.Group();
    ear.position.set(sd*0.16,0.22,-0.04);head.add(ear);
    ears.push(ear);
    var earMesh=shPart(ear,new THREE.ConeGeometry(0.115,0.38,10),
      M.fur,0,0.17,0);
    earMesh.scale.set(1,1,0.5);earMesh.rotation.z=-sd*0.18;
    var inner=shPart(ear,new THREE.ConeGeometry(0.07,0.26,8),
      M.tongue,0,0.13,0.035);
    inner.scale.set(1,1,0.4);inner.rotation.z=-sd*0.18;
  });
  var ofuda=shOfuda(head,0,0.3,0.24,0.95);
  ofuda.rotation.x=0.25;
  var legs=[];
  [[-0.2,0.42],[0.2,0.42],[-0.22,-0.48],[0.22,-0.48]]
  .forEach(function(lp,li){
    var leg=new THREE.Group();
    leg.position.set(lp[0],-0.12,lp[1]);body.add(leg);
    legs.push(leg);
    var hind=li>=2;
    if(hind){
      var thigh=shPart(leg,new THREE.SphereGeometry(0.2,14,12),
        M.fur,0,-0.18,-0.05);
      thigh.scale.set(0.75,1.35,1.15);
    }
    var upper=shPart(leg,
      new THREE.CylinderGeometry(hind?0.09:0.1,0.065,0.4,12),
      M.fur,0,-0.2,hind?-0.06:0);
    if(hind)upper.rotation.x=0.35;
    var lower=shPart(leg,
      new THREE.CylinderGeometry(0.06,0.045,0.36,10),
      M.fur,0,-0.52,hind?0.04:0.01);
    if(hind)lower.rotation.x=-0.3;
    var paw=shPart(leg,new THREE.SphereGeometry(0.085,12,10),
      M.fur,0,-0.7,0.06);
    paw.scale.set(0.95,0.55,1.5);
    for(var toi=0;toi<3;toi++){
      var claw=shPart(leg,new THREE.ConeGeometry(0.018,0.08,6),
        M.dogDark,(toi-1)*0.045,-0.72,0.19);
      claw.rotation.x=Math.PI/2.3;
    }
  });
  /* curled spitz tail over the back */
  var tail=new THREE.Group();
  tail.position.set(0,0.22,-0.74);body.add(tail);
  var tailPts=[[0,0,0],[0,0.16,-0.14],[0,0.36,-0.18],
    [0,0.52,-0.06],[0,0.58,0.12],[0,0.5,0.3]];
  tailPts.forEach(function(tp,ti){
    var seg=shPart(tail,
      new THREE.SphereGeometry(0.15-ti*0.012,12,10),
      ti>3?M.furShade:M.fur,tp[0],tp[1],tp[2]);
    seg.scale.set(0.85,1,1.15);
  });
  return {root:root,body:body,head:head,jaw:jaw,
    earL:ears[0],earR:ears[1],legs:legs,tail:tail,ofuda:ofuda};
}
/* ---- the dragon: a long teal serpent whose body
   follows the path its head swam, coiling round prey ---- */
function buildShikiDragon(){
  var M=shikiMats(),root=new THREE.Group();
  var head=new THREE.Group();root.add(head);
  var skull=shPart(head,new THREE.SphereGeometry(0.31,20,16),
    M.dragon,0,0,0);
  skull.scale.set(0.95,0.9,1.35);
  var snout=shPart(head,
    new THREE.CylinderGeometry(0.15,0.23,0.5,14),M.dragon,0,-0.04,0.44);
  snout.rotation.x=Math.PI/2;snout.scale.set(1.1,1,0.78);
  var noseBump=shPart(head,new THREE.SphereGeometry(0.13,12,10),
    M.dragon,0,0.08,0.58);
  noseBump.scale.set(1.2,0.7,1);
  [-1,1].forEach(function(sd){
    shPart(head,new THREE.SphereGeometry(0.035,8,6),
      M.dogDark,sd*0.08,0.1,0.7).castShadow=false;
    var brow=shPart(head,new THREE.SphereGeometry(0.11,12,10),
      M.dragon,sd*0.19,0.17,0.24);
    brow.scale.set(1.25,0.6,1);
    var eye=shPart(head,new THREE.SphereGeometry(0.052,12,10),
      M.eyeGold,sd*0.2,0.1,0.3);
    eye.castShadow=false;
    var pupil=shPart(head,new THREE.SphereGeometry(0.02,8,6),
      M.dogDark,sd*0.23,0.1,0.34);
    pupil.scale.set(0.5,1.4,0.5);pupil.castShadow=false;
    var fang=shPart(head,new THREE.ConeGeometry(0.035,0.2,8),
      M.teeth,sd*0.13,-0.2,0.6);
    fang.rotation.x=Math.PI;
    var fang2=shPart(head,new THREE.ConeGeometry(0.026,0.13,8),
      M.teeth,sd*0.16,-0.19,0.38);
    fang2.rotation.x=Math.PI;
    /* antler horns sweeping back */
    var hornCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(sd*0.15,0.26,-0.12),
      new THREE.Vector3(sd*0.3,0.44,-0.42),
      new THREE.Vector3(sd*0.36,0.52,-0.78),
      new THREE.Vector3(sd*0.33,0.5,-1.08)]);
    shPart(head,new THREE.TubeGeometry(hornCurve,14,0.042,8),
      M.horn,0,0,0);
    var tine=shPart(head,new THREE.ConeGeometry(0.03,0.26,8),
      M.horn,sd*0.33,0.6,-0.55);
    tine.rotation.x=-0.4;tine.rotation.z=-sd*0.3;
    var tine2=shPart(head,new THREE.ConeGeometry(0.024,0.2,8),
      M.horn,sd*0.3,0.55,-0.3);
    tine2.rotation.z=-sd*0.7;
    /* cheek fins and whiskers */
    var fin=shPart(head,new THREE.ConeGeometry(0.17,0.44,10),
      M.fin,sd*0.34,0.02,-0.18);
    fin.scale.set(0.3,1,1);fin.rotation.z=sd*1.15;
    fin.rotation.y=-sd*0.4;
    var whiskCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(sd*0.16,-0.02,0.62),
      new THREE.Vector3(sd*0.48,0.06,0.5),
      new THREE.Vector3(sd*0.72,0.16,0.05),
      new THREE.Vector3(sd*0.8,0.3,-0.5)]);
    var whisk=shPart(head,
      new THREE.TubeGeometry(whiskCurve,16,0.014,6),M.horn,0,0,0);
    whisk.castShadow=false;
  });
  var jaw=new THREE.Group();jaw.position.set(0,-0.16,-0.06);
  head.add(jaw);
  var jawMesh=shPart(jaw,
    new THREE.CylinderGeometry(0.11,0.18,0.55,12),M.belly,0,-0.04,0.3);
  jawMesh.rotation.x=Math.PI/2;jawMesh.scale.set(1.05,1,0.65);
  [-1,1].forEach(function(sd){
    shPart(jaw,new THREE.ConeGeometry(0.026,0.13,8),
      M.teeth,sd*0.1,0.04,0.52);
  });
  var beard=shPart(jaw,new THREE.ConeGeometry(0.07,0.34,8),
    M.horn,0,-0.2,0.42);
  beard.scale.set(0.6,1,1);beard.rotation.x=Math.PI;
  for(var mni=0;mni<6;mni++){
    var mane=shPart(head,new THREE.ConeGeometry(0.13,0.46,8),
      M.fin,0,0.3-mni*0.045,-0.18-mni*0.13);
    mane.scale.set(0.32,1,1);mane.rotation.x=-0.65-mni*0.08;
  }
  var ofuda=shOfuda(head,0,0.34,0.34,0.95);
  ofuda.rotation.x=0.3;
  /* body segments, placed each frame along the trail */
  var segs=[],SEG_N=11;
  for(var si=0;si<SEG_N;si++){
    var segG=new THREE.Group();root.add(segG);
    var r=0.3*(1-si/(SEG_N+2.5))+0.045;
    var segMesh=shPart(segG,new THREE.SphereGeometry(r,18,14),
      M.dragon,0,0,0);
    segMesh.scale.set(0.98,0.92,1.45);
    var bellyPlate=shPart(segG,
      new THREE.SphereGeometry(r*0.92,14,10),M.belly,0,-r*0.42,0);
    bellyPlate.scale.set(0.82,0.55,1.3);
    var dorsal=shPart(segG,
      new THREE.ConeGeometry(r*0.62,r*1.5,8),M.fin,0,r*1.05,-r*0.2);
    dorsal.scale.set(0.3,1,1);dorsal.rotation.x=-0.4;
    segs.push({grp:segG,r:r});
  }
  /* clawed legs on the second and eighth segment */
  var legs=[];
  [1,7].forEach(function(segIdx){
    [-1,1].forEach(function(sd){
      var leg=new THREE.Group();
      leg.position.set(sd*segs[segIdx].r*0.85,
        -segs[segIdx].r*0.5,0);
      segs[segIdx].grp.add(leg);legs.push(leg);
      var upper=shPart(leg,
        new THREE.CylinderGeometry(0.07,0.05,0.34,10),
        M.dragon,sd*0.1,-0.14,0);
      upper.rotation.z=sd*0.55;
      var foot=shPart(leg,new THREE.SphereGeometry(0.075,10,8),
        M.dragon,sd*0.2,-0.32,0.03);
      foot.scale.set(1,0.6,1.4);
      for(var toi=0;toi<2;toi++){
        var claw=shPart(leg,new THREE.ConeGeometry(0.02,0.11,6),
          M.horn,sd*0.2+(toi-0.5)*0.07,-0.34,0.16);
        claw.rotation.x=Math.PI/2.2;
      }
    });
  });
  /* tail fan on the last segment */
  var tailFan=new THREE.Group();
  tailFan.position.set(0,0,-0.24);
  segs[SEG_N-1].grp.add(tailFan);
  [-0.6,0,0.6].forEach(function(fa){
    var fan=shPart(tailFan,new THREE.ConeGeometry(0.13,0.52,8),
      M.fin,Math.sin(fa)*0.14,0.05,-0.2);
    fan.scale.set(0.3,1,1);
    fan.rotation.x=-Math.PI/2.2;fan.rotation.z=fa;
  });
  return {root:root,head:head,jaw:jaw,segs:segs,
    legs:legs,tailFan:tailFan,ofuda:ofuda};
}
/* one beast leg, shared by the fox and the tiger:
   a leg group at the hip so the gallop is a rotation,
   upper and lower lengths, a paw and two claws */
function shBeastLeg(body,x,z,mat,pawMat,r,len){
  var leg=new THREE.Group();
  leg.position.set(x,-0.1,z);body.add(leg);
  shPart(leg,new THREE.CylinderGeometry(r,r*0.72,
    len*0.58,12),mat,0,-len*0.28,0);
  shPart(leg,new THREE.CylinderGeometry(r*0.7,r*0.52,
    len*0.52,10),mat,0,-len*0.72,0.01);
  var paw=shPart(leg,new THREE.SphereGeometry(r*1.05,12,10),
    pawMat,0,-len+0.02,0.06);
  paw.scale.set(0.95,0.55,1.5);
  [-1,1].forEach(function(sd){
    var claw=shPart(leg,new THREE.ConeGeometry(0.02,0.09,6),
      pawMat,sd*r*0.45,-len+0.01,r*1.7);
    claw.rotation.x=Math.PI/2.3;
  });
  return leg;
}
/* ---- the white fox: slim, tall ears, a pointed muzzle
   and a tail bigger than the body, red markings ---- */
function buildShikiFox(){
  var M=shikiMats(),root=new THREE.Group();
  var body=new THREE.Group();body.position.y=0.78;root.add(body);
  var chest=shPart(body,new THREE.SphereGeometry(0.3,20,16),
    M.fox,0,0,0.18);
  chest.scale.set(0.82,0.95,1.32);
  var hipsF=shPart(body,new THREE.SphereGeometry(0.27,20,16),
    M.fox,0,0.02,-0.38);
  hipsF.scale.set(0.85,0.95,1.25);
  var belly=shPart(body,
    new THREE.CylinderGeometry(0.24,0.26,0.55,16),
    M.foxShade,0,-0.06,-0.08);
  belly.rotation.x=Math.PI/2;belly.scale.set(0.82,1,1);
  var ruff=shPart(body,shLathe([[0.08,-0.26],[0.3,-0.14],
    [0.37,0.04],[0.3,0.2],[0.14,0.32]],18),M.fox,0,0.1,0.48);
  ruff.rotation.x=1.15;ruff.scale.set(1,1,0.9);
  var collar=shPart(body,new THREE.TorusGeometry(0.24,0.035,10,22),
    M.foxMark,0,0.14,0.52);
  collar.rotation.x=1.25;
  shPart(body,new THREE.SphereGeometry(0.065,12,10),
    M.gold,0,-0.1,0.66);
  var head=new THREE.Group();
  head.position.set(0,0.26,0.7);body.add(head);
  var skull=shPart(head,new THREE.SphereGeometry(0.21,20,16),
    M.fox,0,0,0);
  skull.scale.set(0.9,0.95,1.05);
  [-1,1].forEach(function(sd){
    var cheek=shPart(head,new THREE.ConeGeometry(0.13,0.34,10),
      M.fox,sd*0.18,-0.1,0.02);
    cheek.scale.set(0.55,1,1);cheek.rotation.z=sd*0.5;
    cheek.rotation.x=Math.PI;
    var mark=shPart(head,new THREE.BoxGeometry(0.1,0.028,0.02),
      M.foxMark,sd*0.1,0.12,0.19);
    mark.rotation.z=-sd*0.45;mark.castShadow=false;
    var eye=shPart(head,new THREE.SphereGeometry(0.034,10,8),
      M.eyeRed,sd*0.1,0.04,0.19);
    eye.castShadow=false;
  });
  var muzzle=shPart(head,new THREE.ConeGeometry(0.13,0.44,14),
    M.fox,0,-0.04,0.3);
  muzzle.rotation.x=Math.PI/2;muzzle.scale.set(0.85,1,0.75);
  var nose=shPart(head,new THREE.SphereGeometry(0.045,10,8),
    M.dogDark,0,-0.01,0.52);
  nose.scale.set(1.1,0.8,0.8);
  [-1,1].forEach(function(sd){
    var fang=shPart(head,new THREE.ConeGeometry(0.022,0.12,8),
      M.teeth,sd*0.06,-0.14,0.4);
    fang.rotation.x=Math.PI;
  });
  var jaw=new THREE.Group();jaw.position.set(0,-0.12,0.06);
  head.add(jaw);
  var jawMesh=shPart(jaw,new THREE.ConeGeometry(0.09,0.36,12),
    M.foxShade,0,-0.02,0.2);
  jawMesh.rotation.x=Math.PI/2;jawMesh.scale.set(0.85,1,0.6);
  var ears=[];
  [-1,1].forEach(function(sd){
    var ear=new THREE.Group();
    ear.position.set(sd*0.13,0.18,-0.03);head.add(ear);
    ears.push(ear);
    var earMesh=shPart(ear,new THREE.ConeGeometry(0.11,0.48,10),
      M.fox,0,0.22,0);
    earMesh.scale.set(1,1,0.48);earMesh.rotation.z=-sd*0.2;
    var tip=shPart(ear,new THREE.ConeGeometry(0.055,0.2,8),
      M.foxMark,sd*0.045,0.42,0);
    tip.scale.set(1,1,0.48);tip.rotation.z=-sd*0.2;
    var inner=shPart(ear,new THREE.ConeGeometry(0.065,0.32,8),
      M.tongue,0,0.16,0.035);
    inner.scale.set(1,1,0.4);inner.rotation.z=-sd*0.2;
  });
  var ofuda=shOfuda(head,0,0.26,0.2,0.9);
  ofuda.rotation.x=0.25;
  var legs=[
    shBeastLeg(body,-0.16,0.36,M.fox,M.foxShade,0.075,0.68),
    shBeastLeg(body,0.16,0.36,M.fox,M.foxShade,0.075,0.68),
    shBeastLeg(body,-0.17,-0.44,M.fox,M.foxShade,0.085,0.68),
    shBeastLeg(body,0.17,-0.44,M.fox,M.foxShade,0.085,0.68)];
  /* the great tail, rearing up behind her */
  var tail=new THREE.Group();
  tail.position.set(0,0.1,-0.62);body.add(tail);
  var tailPts=[[0,0,0,0.16],[0,0.2,-0.24,0.23],
    [0,0.46,-0.36,0.27],[0,0.72,-0.34,0.25],
    [0,0.92,-0.18,0.18]];
  tailPts.forEach(function(tp,ti){
    var seg=shPart(tail,
      new THREE.SphereGeometry(tp[3],14,12),
      ti===tailPts.length-1?M.foxMark:M.fox,
      tp[0],tp[1],tp[2]);
    seg.scale.set(0.9,1.1,1.25);
  });
  return {root:root,body:body,head:head,jaw:jaw,
    earL:ears[0],earR:ears[1],legs:legs,tail:tail,
    ofuda:ofuda};
}
/* ---- the crow: black-violet, a hooked beak and wings
   wider than the body is long, hovering low ---- */
function buildShikiCrow(){
  var M=shikiMats(),root=new THREE.Group();
  var body=new THREE.Group();root.add(body);
  var trunk=shPart(body,new THREE.SphereGeometry(0.31,20,16),
    M.crow,0,0,0);
  trunk.scale.set(0.85,0.92,1.45);
  var chest=shPart(body,new THREE.SphereGeometry(0.27,18,14),
    M.crowWing,0,-0.04,0.24);
  chest.scale.set(0.9,1,1.1);
  var collar=shPart(body,new THREE.TorusGeometry(0.21,0.03,10,22),
    M.collar,0,0.1,0.44);
  collar.rotation.x=1.2;
  shPart(body,new THREE.SphereGeometry(0.055,12,10),
    M.gold,0,-0.14,0.56);
  var head=new THREE.Group();
  head.position.set(0,0.2,0.5);body.add(head);
  var skull=shPart(head,new THREE.SphereGeometry(0.2,20,16),
    M.crow,0,0,0);
  skull.scale.set(0.92,0.95,1.05);
  [-1,1].forEach(function(sd){
    var brow=shPart(head,new THREE.SphereGeometry(0.08,10,8),
      M.crowWing,sd*0.11,0.1,0.14);
    brow.scale.set(1.2,0.5,0.8);
    var eye=shPart(head,new THREE.SphereGeometry(0.04,10,8),
      M.eyeViolet,sd*0.115,0.04,0.16);
    eye.castShadow=false;
  });
  var beak=shPart(head,new THREE.ConeGeometry(0.095,0.46,12),
    M.beak,0,-0.01,0.34);
  beak.rotation.x=Math.PI/2;beak.scale.set(0.82,1,0.72);
  var hook=shPart(head,new THREE.ConeGeometry(0.05,0.18,8),
    M.beak,0,-0.07,0.55);
  hook.rotation.x=2.3;
  var jaw=new THREE.Group();jaw.position.set(0,-0.1,0.06);
  head.add(jaw);
  var lower=shPart(jaw,new THREE.ConeGeometry(0.07,0.34,10),
    M.beak,0,-0.01,0.18);
  lower.rotation.x=Math.PI/2;lower.scale.set(0.8,1,0.55);
  for(var cri=0;cri<3;cri++){
    var crest=shPart(head,new THREE.ConeGeometry(0.05,0.34,8),
      M.crowWing,(cri-1)*0.07,0.2,-0.1-cri*0.03);
    crest.scale.set(0.5,1,1);
    crest.rotation.x=-0.85-cri*0.18;
    crest.rotation.z=(cri-1)*0.3;
  }
  var ofuda=shOfuda(head,0.12,0.2,0.06,0.85);
  ofuda.rotation.z=0.35;
  var wings=[];
  [-1,1].forEach(function(sd){
    var wing=new THREE.Group();
    wing.position.set(sd*0.22,0.14,0.06);body.add(wing);
    wings.push(wing);
    var inner=shPart(wing,new THREE.SphereGeometry(0.28,16,12),
      M.crowWing,sd*0.3,0,0.04);
    inner.scale.set(1.45,0.2,1.05);
    var outer=shPart(wing,new THREE.SphereGeometry(0.34,16,12),
      M.crow,sd*0.68,-0.02,-0.04);
    outer.scale.set(2.0,0.16,0.92);
    for(var fi=0;fi<4;fi++){
      var feather=shPart(wing,
        new THREE.ConeGeometry(0.09,0.62-fi*0.06,8),
        fi%2?M.crowWing:M.crow,
        sd*(0.92+fi*0.17),-0.03,-0.1-fi*0.11);
      feather.scale.set(1,1,0.35);
      feather.rotation.z=-sd*1.3;
      feather.rotation.y=sd*(0.25+fi*0.16);
    }
  });
  /* tail fan, spread flat behind */
  var tail=new THREE.Group();
  tail.position.set(0,0.02,-0.4);body.add(tail);
  for(var ti=-2;ti<=2;ti++){
    var fan=shPart(tail,new THREE.BoxGeometry(0.14,0.03,0.58),
      ti%2?M.crowWing:M.crow,ti*0.11,0,-0.28);
    fan.rotation.y=ti*0.27;
  }
  var legs=[];
  [-1,1].forEach(function(sd){
    var leg=new THREE.Group();
    leg.position.set(sd*0.13,-0.26,0.06);body.add(leg);
    legs.push(leg);
    shPart(leg,new THREE.CylinderGeometry(0.035,0.03,0.34,8),
      M.beak,0,-0.17,0);
    for(var ci=-1;ci<=1;ci++){
      var claw=shPart(leg,new THREE.ConeGeometry(0.018,0.13,6),
        M.beak,ci*0.05,-0.38,0.05);
      claw.rotation.x=2.2;claw.rotation.z=ci*0.4;
    }
  });
  return {root:root,body:body,head:head,jaw:jaw,
    wingL:wings[0],wingR:wings[1],legs:legs,tail:tail,
    ofuda:ofuda};
}
/* ---- the tiger: heavy, orange, striped, crouched low
   with a long tail lashing behind ---- */
function buildShikiTiger(){
  var M=shikiMats(),root=new THREE.Group();
  var body=new THREE.Group();body.position.y=0.72;root.add(body);
  var chest=shPart(body,new THREE.SphereGeometry(0.38,20,16),
    M.tiger,0,0,0.14);
  chest.scale.set(0.95,1,1.28);
  var hipsT=shPart(body,new THREE.SphereGeometry(0.36,20,16),
    M.tiger,0,0.02,-0.46);
  hipsT.scale.set(0.95,1,1.22);
  var belly=shPart(body,
    new THREE.CylinderGeometry(0.32,0.34,0.62,16),
    M.tigerCream,0,-0.1,-0.12);
  belly.rotation.x=Math.PI/2;belly.scale.set(0.9,1,1);
  var hump=shPart(body,new THREE.SphereGeometry(0.3,16,12),
    M.tiger,0,0.22,0.34);
  hump.scale.set(0.9,0.85,1.1);
  /* stripes across the back and down the flanks */
  for(var si=0;si<6;si++){
    var stripe=shPart(body,
      new THREE.BoxGeometry(0.66-si*0.02,0.045,0.1),
      M.stripe,0,0.35-Math.abs(si-2)*0.015,0.42-si*0.21);
    stripe.rotation.z=(si%2?0.1:-0.1);
    stripe.castShadow=false;
  }
  [-1,1].forEach(function(sd){
    for(var fi=0;fi<3;fi++){
      var flank=shPart(body,
        new THREE.BoxGeometry(0.04,0.3,0.09),M.stripe,
        sd*0.37,0.02,0.25-fi*0.34);
      flank.rotation.z=sd*0.45;flank.castShadow=false;
    }
  });
  var head=new THREE.Group();
  head.position.set(0,0.12,0.76);body.add(head);
  var skull=shPart(head,new THREE.SphereGeometry(0.29,20,16),
    M.tiger,0,0,0);
  skull.scale.set(1,0.92,1);
  [-1,1].forEach(function(sd){
    var ruff=shPart(head,new THREE.ConeGeometry(0.17,0.42,10),
      M.tigerCream,sd*0.27,-0.12,-0.02);
    ruff.scale.set(0.5,1,1);ruff.rotation.z=sd*0.45;
    ruff.rotation.x=Math.PI;
    var brow=shPart(head,new THREE.BoxGeometry(0.13,0.035,0.02),
      M.stripe,sd*0.12,0.15,0.26);
    brow.rotation.z=sd*0.35;brow.castShadow=false;
    var eye=shPart(head,new THREE.SphereGeometry(0.042,10,8),
      M.eyeGold,sd*0.13,0.05,0.26);
    eye.castShadow=false;
  });
  for(var hi=-1;hi<=1;hi++){
    var hStripe=shPart(head,
      new THREE.BoxGeometry(0.045,0.16,0.02),M.stripe,
      hi*0.09,0.22,0.22);
    hStripe.rotation.x=0.5;hStripe.castShadow=false;
  }
  var muzzle=shPart(head,new THREE.SphereGeometry(0.19,16,12),
    M.tigerCream,0,-0.1,0.24);
  muzzle.scale.set(1.05,0.72,1);
  var nose=shPart(head,new THREE.SphereGeometry(0.06,10,8),
    M.tongue,0,-0.03,0.42);
  nose.scale.set(1.2,0.75,0.7);
  [-1,1].forEach(function(sd){
    var fang=shPart(head,new THREE.ConeGeometry(0.035,0.2,8),
      M.teeth,sd*0.11,-0.22,0.36);
    fang.rotation.x=Math.PI;
  });
  var jaw=new THREE.Group();jaw.position.set(0,-0.18,0.04);
  head.add(jaw);
  var jawMesh=shPart(jaw,new THREE.SphereGeometry(0.16,14,10),
    M.tigerCream,0,-0.04,0.18);
  jawMesh.scale.set(0.95,0.6,1.25);
  [-1,1].forEach(function(sd){
    shPart(jaw,new THREE.ConeGeometry(0.026,0.12,6),
      M.teeth,sd*0.09,0.03,0.32);
  });
  var ears=[];
  [-1,1].forEach(function(sd){
    var ear=new THREE.Group();
    ear.position.set(sd*0.2,0.24,-0.04);head.add(ear);
    ears.push(ear);
    var earMesh=shPart(ear,new THREE.SphereGeometry(0.11,12,10),
      M.tiger,0,0.05,0);
    earMesh.scale.set(1,1,0.45);
    var inner=shPart(ear,new THREE.SphereGeometry(0.065,10,8),
      M.tigerCream,0,0.05,0.04);
    inner.scale.set(1,1,0.4);
  });
  var ofuda=shOfuda(head,0,0.32,0.18,0.9);
  ofuda.rotation.x=0.3;
  var legs=[
    shBeastLeg(body,-0.22,0.4,M.tiger,M.tigerCream,0.125,0.62),
    shBeastLeg(body,0.22,0.4,M.tiger,M.tigerCream,0.125,0.62),
    shBeastLeg(body,-0.24,-0.52,M.tiger,M.tigerCream,0.135,0.62),
    shBeastLeg(body,0.24,-0.52,M.tiger,M.tigerCream,0.135,0.62)];
  /* the long tail, striped, tip dark */
  var tail=new THREE.Group();
  tail.position.set(0,0.14,-0.8);body.add(tail);
  var tailPts=[[0,0,0],[0,-0.12,-0.26],[0,-0.2,-0.52],
    [0,-0.16,-0.78],[0,0.02,-0.98],[0,0.24,-1.08]];
  tailPts.forEach(function(tp,ti){
    var seg=shPart(tail,
      new THREE.SphereGeometry(0.085-ti*0.007,12,10),
      ti===tailPts.length-1?M.stripe:
        (ti%2?M.stripe:M.tiger),tp[0],tp[1],tp[2]);
    seg.scale.set(0.9,0.9,1.5);
  });
  return {root:root,body:body,head:head,jaw:jaw,
    earL:ears[0],earR:ears[1],legs:legs,tail:tail,
    ofuda:ofuda};
}
/* ---- the great snake: a hooded head reared up over a
   long green body that follows its own path, like the
   dragon but with no legs, horns or fins ---- */
function buildShikiSnake(){
  var M=shikiMats(),root=new THREE.Group();
  var head=new THREE.Group();
  head.position.y=0.78;root.add(head);
  var hood=shPart(head,new THREE.SphereGeometry(0.44,20,16),
    M.snake,0,0.02,-0.24);
  hood.scale.set(1.18,1.3,0.34);
  var hoodIn=shPart(head,new THREE.SphereGeometry(0.36,18,14),
    M.snakeBelly,0,0.0,-0.14);
  hoodIn.scale.set(1.05,1.18,0.3);
  [-1,1].forEach(function(sd){
    var spot=shPart(head,new THREE.SphereGeometry(0.07,10,8),
      M.snakeDark,sd*0.26,0.24,-0.08);
    spot.scale.set(1,1.35,0.3);spot.castShadow=false;
  });
  var neck=shPart(head,
    new THREE.CylinderGeometry(0.17,0.24,0.9,14),
    M.snake,0,-0.44,-0.18);
  neck.rotation.x=0.32;neck.scale.set(0.92,1,1);
  var skull=shPart(head,new THREE.SphereGeometry(0.27,20,16),
    M.snake,0,0.04,0.02);
  skull.scale.set(0.95,0.85,1.3);
  var snout=shPart(head,
    new THREE.CylinderGeometry(0.12,0.19,0.42,14),
    M.snake,0,-0.02,0.38);
  snout.rotation.x=Math.PI/2;snout.scale.set(1.1,1,0.75);
  [-1,1].forEach(function(sd){
    var brow=shPart(head,new THREE.SphereGeometry(0.09,12,10),
      M.snakeDark,sd*0.16,0.18,0.2);
    brow.scale.set(1.25,0.55,1);
    var eye=shPart(head,new THREE.SphereGeometry(0.05,12,10),
      M.eyeGold,sd*0.17,0.1,0.26);
    eye.castShadow=false;
    var pupil=shPart(head,new THREE.SphereGeometry(0.018,8,6),
      M.dogDark,sd*0.2,0.1,0.3);
    pupil.scale.set(0.5,1.5,0.5);pupil.castShadow=false;
    var fang=shPart(head,new THREE.ConeGeometry(0.03,0.2,8),
      M.teeth,sd*0.1,-0.18,0.52);
    fang.rotation.x=Math.PI;
  });
  var jaw=new THREE.Group();jaw.position.set(0,-0.14,-0.02);
  head.add(jaw);
  var jawMesh=shPart(jaw,
    new THREE.CylinderGeometry(0.09,0.15,0.46,12),
    M.snakeBelly,0,-0.03,0.26);
  jawMesh.rotation.x=Math.PI/2;jawMesh.scale.set(1.05,1,0.62);
  var tongue=new THREE.Group();
  tongue.position.set(0,-0.08,0.5);head.add(tongue);
  [-1,1].forEach(function(sd){
    var fork=shPart(tongue,new THREE.ConeGeometry(0.016,0.32,6),
      M.tongue,sd*0.035,0,0.14);
    fork.rotation.x=Math.PI/2+0.18;
    fork.rotation.y=sd*0.2;fork.castShadow=false;
  });
  var ofuda=shOfuda(head,0,0.34,0.22,0.9);
  ofuda.rotation.x=0.3;
  /* body segments, placed each frame along the trail */
  var segs=[],SEG_N=13;
  for(var si=0;si<SEG_N;si++){
    var segG=new THREE.Group();root.add(segG);
    var r=0.27*(1-si/19)+0.05;
    var segMesh=shPart(segG,new THREE.SphereGeometry(r,18,14),
      M.snake,0,0,0);
    segMesh.scale.set(0.95,0.9,1.5);
    var bellyPlate=shPart(segG,
      new THREE.SphereGeometry(r*0.9,14,10),
      M.snakeBelly,0,-r*0.42,0);
    bellyPlate.scale.set(0.8,0.55,1.35);
    var ridge=shPart(segG,
      new THREE.ConeGeometry(r*0.5,r*1.1,8),
      M.snakeDark,0,r*0.95,-r*0.15);
    ridge.scale.set(0.3,1,1);ridge.rotation.x=-0.4;
    segs.push({grp:segG,r:r});
  }
  var tailTip=new THREE.Group();
  tailTip.position.set(0,0,-0.22);
  segs[SEG_N-1].grp.add(tailTip);
  var tip=shPart(tailTip,new THREE.ConeGeometry(0.09,0.55,10),
    M.snakeDark,0,0.02,-0.24);
  tip.rotation.x=-Math.PI/2.2;
  return {root:root,head:head,jaw:jaw,segs:segs,legs:[],
    tailFan:tailTip,tongue:tongue,hood:hood,ofuda:ofuda};
}
/* ---- the oni: red, horned, thick-armed, a studded club
   and a tiger-skin loincloth ---- */
function buildShikiOni(){
  var M=shikiMats(),root=new THREE.Group();
  var hips=new THREE.Group();hips.position.y=0.98;root.add(hips);
  var legs=[];
  [-1,1].forEach(function(sd){
    var leg=new THREE.Group();
    leg.position.set(sd*0.22,0,0);hips.add(leg);legs.push(leg);
    shPart(leg,new THREE.CylinderGeometry(0.17,0.13,0.48,14),
      M.oni,0,-0.24,0);
    shPart(leg,new THREE.CylinderGeometry(0.13,0.1,0.44,12),
      M.oni,0,-0.68,0.01);
    var foot=shPart(leg,new THREE.SphereGeometry(0.13,12,10),
      M.oniDark,0,-0.93,0.08);
    foot.scale.set(1,0.5,1.6);
    [-1,0,1].forEach(function(ti){
      var toe=shPart(leg,new THREE.ConeGeometry(0.028,0.12,6),
        M.horn,ti*0.08,-0.95,0.28);
      toe.rotation.x=Math.PI/2.3;
    });
  });
  var loin=shPart(hips,
    new THREE.CylinderGeometry(0.4,0.5,0.44,18,1,true),
    M.tiger,0,-0.04,0);
  loin.scale.z=0.84;
  var flap=shPart(hips,new THREE.BoxGeometry(0.36,0.46,0.05),
    M.tiger,0,-0.26,0.36);
  flap.rotation.x=0.14;
  var belt=shPart(hips,new THREE.TorusGeometry(0.4,0.06,10,24),
    M.oniDark,0,0.17,0);
  belt.rotation.x=Math.PI/2;belt.scale.set(1,0.84,1);
  var torso=new THREE.Group();torso.position.y=0.06;hips.add(torso);
  var belly=shPart(torso,new THREE.SphereGeometry(0.43,20,16),
    M.oni,0,0.32,0);
  belly.scale.set(1,1.02,0.86);
  var chest=shPart(torso,new THREE.SphereGeometry(0.4,20,16),
    M.oni,0,0.64,0);
  chest.scale.set(1.1,0.92,0.84);
  [-1,1].forEach(function(sd){
    var pec=shPart(torso,new THREE.SphereGeometry(0.17,14,12),
      M.oniDark,sd*0.19,0.7,0.28);
    pec.scale.set(1.15,0.8,0.6);
  });
  shOfuda(torso,0.22,0.52,0.4,0.95);
  var arms=[];
  [-1,1].forEach(function(sd){
    var arm=new THREE.Group();
    arm.position.set(sd*0.48,0.74,0);torso.add(arm);
    arms.push(arm);
    var shoulder=shPart(arm,new THREE.SphereGeometry(0.21,16,12),
      M.oni,sd*0.04,0.02,0);
    shoulder.scale.set(1,1.1,1);
    var upper=shPart(arm,
      new THREE.CylinderGeometry(0.17,0.14,0.44,14),
      M.oni,sd*0.07,-0.26,0);
    upper.rotation.z=sd*0.14;
    var fore=shPart(arm,
      new THREE.CylinderGeometry(0.15,0.12,0.42,14),
      M.oni,sd*0.11,-0.64,0.02);
    fore.rotation.z=sd*0.08;
    var fist=shPart(arm,new THREE.SphereGeometry(0.16,14,12),
      M.oniDark,sd*0.13,-0.9,0.05);
    fist.scale.set(0.95,1.15,1.05);
    [-1,0,1].forEach(function(ci){
      var claw=shPart(arm,new THREE.ConeGeometry(0.028,0.14,6),
        M.horn,sd*0.13+ci*0.07,-1.04,0.12);
      claw.rotation.x=2.4;
    });
  });
  /* the club: tapered, studded, longer than the arm */
  var club=new THREE.Group();
  club.position.set(0.13,-0.9,0.05);
  club.rotation.x=-0.3;club.rotation.z=-0.12;
  arms[1].add(club);
  shPart(club,new THREE.CylinderGeometry(0.17,0.085,1.25,14),
    M.club,0,0.44,0);
  shPart(club,new THREE.SphereGeometry(0.16,14,12),
    M.club,0,1.06,0).scale.set(1,0.75,1);
  for(var sti=0;sti<9;sti++){
    var sa=sti*2.4,sy=0.55+(sti%3)*0.24;
    var stud=shPart(club,new THREE.ConeGeometry(0.045,0.13,8),
      M.trim,Math.cos(sa)*0.16,sy,Math.sin(sa)*0.16);
    stud.rotation.z=-Math.cos(sa)*1.35;
    stud.rotation.x=Math.sin(sa)*1.35;
  }
  var arc=new THREE.Mesh(
    new THREE.TorusGeometry(1.8,0.06,8,36,2.2),
    new THREE.MeshBasicMaterial({color:0xff5a3a,
      transparent:true,opacity:0,depthWrite:false,
      blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
  arc.position.y=1.4;arc.rotation.x=Math.PI/2;
  arc.visible=false;root.add(arc);
  var arc2=new THREE.Mesh(
    new THREE.TorusGeometry(2.1,0.032,8,36,1.7),
    arc.material.clone());
  arc2.position.y=1.25;arc2.rotation.x=Math.PI/2;
  arc2.visible=false;root.add(arc2);
  arc.material.userData.shikiOwned=true;
  arc2.material.userData.shikiOwned=true;
  var head=new THREE.Group();head.position.y=1.0;torso.add(head);
  var skull=shPart(head,new THREE.SphereGeometry(0.28,20,16),
    M.oni,0,0,0);
  skull.scale.set(0.98,1,0.95);
  var brow=shPart(head,new THREE.BoxGeometry(0.38,0.1,0.09),
    M.oniHair,0,0.14,0.23);
  brow.rotation.x=0.25;
  [-1,1].forEach(function(sd){
    var eye=shPart(head,new THREE.SphereGeometry(0.046,10,8),
      M.eyeGold,sd*0.12,0.04,0.26);
    eye.castShadow=false;
    var horn=shPart(head,new THREE.ConeGeometry(0.09,0.52,10),
      M.horn,sd*0.18,0.36,-0.02);
    horn.rotation.z=-sd*0.34;
    var ear=shPart(head,new THREE.ConeGeometry(0.07,0.3,8),
      M.oni,sd*0.32,0.02,0);
    ear.scale.set(1,1,0.5);ear.rotation.z=-sd*1.25;
    var fangUp=shPart(head,new THREE.ConeGeometry(0.03,0.14,8),
      M.teeth,sd*0.16,-0.2,0.24);
    fangUp.rotation.x=Math.PI;
  });
  var nose=shPart(head,new THREE.SphereGeometry(0.095,12,10),
    M.oniDark,0,-0.06,0.27);
  nose.scale.set(1.18,0.85,0.8);
  var jaw=new THREE.Group();jaw.position.set(0,-0.18,0.02);
  head.add(jaw);
  var jawMesh=shPart(jaw,new THREE.SphereGeometry(0.2,16,12),
    M.oni,0,-0.05,0.1);
  jawMesh.scale.set(1.05,0.62,1.05);
  [-1,1].forEach(function(sd){
    shPart(jaw,new THREE.ConeGeometry(0.04,0.24,8),
      M.teeth,sd*0.15,0.06,0.24);
  });
  for(var hri=0;hri<7;hri++){
    var ha=(hri/6-0.5)*2.2;
    var spike=shPart(head,new THREE.ConeGeometry(0.07,0.4,8),
      M.oniHair,Math.sin(ha)*0.24,0.3,-0.1-Math.cos(ha)*0.08);
    spike.scale.set(0.6,1,1);
    spike.rotation.x=-0.55;
    spike.rotation.z=-Math.sin(ha)*0.55;
  }
  return {root:root,hips:hips,torso:torso,head:head,jaw:jaw,
    legL:legs[0],legR:legs[1],armL:arms[0],armR:arms[1],
    club:club,arc:arc,arc2:arc2};
}
/* one built body per form, cloned for every summon:
   building a knight from scratch is sixty meshes and
   a dozen fresh geometries, and at a hundred a
   batch that is the freeze, however it is sliced.
   A clone shares every geometry and material with
   the template (all marked shared, so a death never
   frees what the living still wear); only the pieces
   that move on their own are made private again:
   the knight's cape sheet, whose vertices wave, and
   the slash arcs, whose opacity flashes. The parts
   table is remapped onto the cloned tree node by
   node, so animation code cannot tell the difference. */
var _shikiTemplates={};
function cloneShikiParts(form){
  var tpl=_shikiTemplates[form];
  if(!tpl){
    tpl=({knight:buildShikiKnight,dog:buildShikiDog,
      dragon:buildShikiDragon,fox:buildShikiFox,
      crow:buildShikiCrow,tiger:buildShikiTiger,
      snake:buildShikiSnake,oni:buildShikiOni}[form]||
      buildShikiKnight)();
    tpl.root.traverse(function(o){
      if(o.geometry)o.geometry.userData.shikiShared=true;
    });
    _shikiTemplates[form]=tpl;
  }
  var tplNodes=[];
  tpl.root.traverse(function(o){tplNodes.push(o);});
  var root=tpl.root.clone(true);
  var cloneNodes=[];
  root.traverse(function(o){cloneNodes.push(o);});
  var map=new Map();
  tplNodes.forEach(function(o,i){map.set(o,cloneNodes[i]);});
  function remap(v){
    if(v&&v.isObject3D)return map.get(v);
    if(Array.isArray(v))return v.map(remap);
    if(v&&typeof v==="object"&&
       v.constructor===Object){
      var o={};
      for(var k in v)o[k]=remap(v[k]);
      return o;
    }
    return v;
  }
  var parts=remap(tpl);
  parts.root=root;
  if(parts.cape){
    parts.cape.geometry=parts.cape.geometry.clone();
    parts.cape.geometry.userData.shikiShared=false;
  }
  [parts.arc,parts.arc2].forEach(function(arc){
    if(!arc)return;
    arc.material=arc.material.clone();
    arc.material.userData.shikiOwned=true;
    arc.visible=false;
  });
  return parts;
}
function spawnShikigami(announce,opts){
  opts=opts||{};
  var form=SHIKI_FORMS.indexOf(opts.form)>=0?opts.form:
    SHIKI_FORMS[(Math.random()*SHIKI_FORMS.length)|0];
  /* a body with no given place arrives at her back,
     not in her face: the rear arc is centred on the
     camera yaw in this angle convention */
  var a=opts.angle!=null?opts.angle:
    camYawNow()+rand(-0.8,0.8);
  /* the record is numbers only. A real body is
     borrowed from the pool only while the army is
     small enough that this rank would wear one;
     past that it arrives as a spirit light and the
     LOD refresh lends it a body if it stands among
     the nearest ranks. */
  var sh={form:form,body:null,parts:null,grp:null,
    glow:null,shadow:null,
    x:opts.x!=null?opts.x:
      player.x+Math.sin(a)*(opts.radius||1.4),
    z:opts.z!=null?opts.z:
      player.z+Math.cos(a)*(opts.radius||1.4),
    vx:0,vz:0,faceYaw:a,cd:0.3,atkT:0,pending:null,
    swingSide:1,hp:shikiLife(null,form),
    maxHp:shikiLife(null,form),atkDur:0.5,healCd:rand(0.4,2.2),
    dashCd:0,dashT:0,guardPose:0,healTarget:null,fxT:0,
    hurtFlash:0,target:null,
    pickT:rand(0,0.3),runPhase:rand(0,6),orbitDir:
    Math.random()<0.5?-1:1,orbitA:rand(0,Math.PI*2),
    trail:[],speedNow:0,id:(_shikiSeq++),detail:3,
    glowBase:SHIKI_GLOW_S[form]||2.3,
    lodT:rand(0,0.4),claimRank:0,
    standNow:SHIKI_STAND[form]||1.9,meshes:[],
    /* a body arrives unseen and fades in under the
       view fade: one summoned at arm's length must
       never flash across her face for a frame */
    viewFade:0,fadeMats:null,fadeApplied:1,
    _dPlayer:0,_lodApplied:false};
  placeShikiNearHero(sh,camYawNow());
  _shikiList.push(sh);
  var lodBud=shikiLodBudgets();
  if(_shikiList.length<=lodBud.sil&&assignShikiBody(sh)){
    applyShikiLOD(sh,_shikiList.length<=lodBud.full?0:
      _shikiList.length<=lodBud.full+lodBud.mid?1:2);
    applyShikiFade(sh,0);
  }
  /* the hard ceiling: past ten thousand alive the
     oldest bodies return as new ones arrive. There
     is no lifespan, so this and death are the only
     ways a body leaves, however long she summons. */
  trimShikigamiToCap();
  spawnHitBurst(sh.x,1.3,sh.z,
    opts.burst!=null?opts.burst:(opts.quiet?14:30));
  /* a batch speaks once, through its first body; a
     thousand howls and roars stacked is noise, not
     a summoning */
  if(opts.quiet){
    if(!opts.deferUI)updateWeaponUI();
    return sh;}
  if(form==="knight"){
    if(!playSfx("unsheathe",0.5,0,0.85))
      playSfx("metalring",0.4,0,0.9);
  }else if(form==="dog"||form==="fox"){
    if(!playSfx("howl",0.42,0,form==="fox"?1.45:1.15))
      tone(520,880,0.5,"sine",0.1);
  }else if(form==="crow"){
    if(!playSfx("scream2",0.3,0,1.5))
      tone(980,620,0.35,"sawtooth",0.08);
  }else if(form==="oni"){
    if(!playSfx("ogre",0.5,0,0.9))
      playSfx("monster",0.45,0,0.75);
  }else if(form==="tiger"){
    if(!playSfx("monster",0.45,0,0.8))
      playSfx("breath",0.5,0,0.65);
  }else{
    if(!playSfx("monster",0.45,0,1.05))
      playSfx("breath",0.5,0,0.8);
  }
  if(announce)toast(opts.batchTotal>1?
    "式神×"+opts.batchTotal:
    "式神・"+SHIKI_NAMES[form],1.6);
  if(!opts.deferUI)updateWeaponUI();
  return sh;
}
var _recallOnCast=false;
function recallShiki(){
  const returning=_shikiList;
  for(const sh of returning){
    sh.gone=true;setShikiTarget(sh,null);releaseShikiBody(sh);
    sh.pending=null;sh.healTarget=null;sh.atkT=0;sh.dashT=0;
    sh.vx=sh.vz=0;sh.trail.length=0;sh.viewFade=0;sh.detail=3;
  }
  _shikiList=[];_shikiInit=true;_shikiLodT=0;
  _shikiStrikeQueue.clear();clearShikiFx();rebuildShikiNearGrid();
  _shikiWounded=[];_shikiWoundedT=0;
  if(_shikiLights)_shikiLights.points.visible=false;
  _shikiPending=returning.length;
  _shikiPendingQueue=returning.length?[{returning,total:returning.length,left:returning.length,base:camYawNow()}]:[];
  toast("式神帰還　"+returning.length+"体",1.3);updateWeaponUI();
}
function returnShiki(batch,i){
  const sh=batch.returning[i];
  if(!batch.slots||batch.world!==W||dist2d(batch.x,batch.z,player.x,player.z)>.8||
     Math.cos(batch.base-camYawNow())<.92){
    batch.slots=[];batch.x=player.x;batch.z=player.z;batch.world=W;batch.base=camYawNow();
  }
  const index=i%48;
  let slot=batch.slots[index];
  if(!slot){
    const a=batch.base+(((index*.61803398875+.5)%1)-.5)*2.8;
    const r=4.5+(index%17)*.22;
    slot={x:player.x+Math.sin(a)*r,z:player.z+Math.cos(a)*r,id:sh.id};
    placeShikiNearHero(slot,batch.base);
    batch.slots[index]=slot;
  }
  sh.x=slot.x;sh.z=slot.z;
  resetShikiRoute(sh);sh.gone=false;sh.pickT=0;sh.layer=player.layer;
  sh.faceYaw=batch.base+Math.PI;sh._dPlayer=dist2d(sh.x,sh.z,player.x,player.z);
  _shikiList.push(sh);
  if(i<8&&i%2===0)spawnHitBurst(sh.x,groundHeightAt(sh.x,sh.z)+1.2,sh.z,4);
}
function summonShikigami(){
  /* the chant and the cooldown are the only gates on
     summoning, however many already follow her; the
     ten-thousand ceiling bounds how many stand at
     once, not the batch, and there is no lifespan */
  if(_shikiCastT>0||_shikiSummonCd>0||_shikiPendingQueue[0]?.returning)return;
  _recallOnCast=_shikiList.length>=SHIKI_MAX;
  if(player.hiddenMode)breakHidingForAttack();
  /* one second of chanting, defenceless: feet planted
     at a crawl, no attacks. The base 10s cooldown runs
     from the start of the chant. */
  _shikiCastT=SHIKI_CAST;
  player.castT=SHIKI_CAST;
  _shikiSummonCd=abilityCooldown(SHIKI_CD);
  if(!playSfx("spell",0.55,0,1)){
    tone(392,587,0.9,"sine",0.12);
    tone(784,1175,0.8,"triangle",0.06,0.1);
  }
  updateWeaponUI();
}
function shikiAtkPhase(sh){
  return sh.atkT>0?1-sh.atkT/(sh.atkDur||0.5):0;
}
function shikiLunge(sh){
  if(sh.atkT<=0)return 0;
  var p=shikiAtkPhase(sh);
  var amt=SHIKI_LUNGE[sh.form]==null?0.3:SHIKI_LUNGE[sh.form];
  if(p<0.36)return -0.16*amt*(p/0.36);
  if(p<0.55){
    var k=(p-0.36)/0.19;
    return amt*(-0.16+1.16*(1-Math.pow(1-k,3)));
  }
  var r=(p-0.55)/0.45;
  return amt*(1-r*r*(3-2*r));
}
function animateShiki(sh,dt,time){
  var P=sh.parts,p=shikiAtkPhase(sh);
  var sn=clamp(sh.speedNow/5,0,1);
  sh.runPhase+=dt*(3+sh.speedNow*1.7);
  var rp=sh.runPhase;
  if(sh.form==="knight"){
    var swing=Math.sin(rp)*0.8*sn;
    P.legL.rotation.x=swing;P.legR.rotation.x=-swing;
    P.hips.position.y=1.04+Math.abs(Math.sin(rp))*0.07*sn+
      Math.sin(time*2.1)*0.012;
    P.torso.rotation.x=0.1*sn+(sh.atkT>0?0.14:0);
    if(sh.guardPose>0.3){
      /* shield up, braced toward the enemy */
      P.armL.rotation.x=-1.18*sh.guardPose-
        swing*0.2*(1-sh.guardPose);
      P.armL.rotation.z=-0.08;
      P.torso.rotation.x+=0.1*sh.guardPose;
    }else{
      P.armL.rotation.x=-swing*0.7-0.15;
      P.armL.rotation.z=-0.3;
    }
    var sd=sh.swingSide;
    if(sh.atkT>0){
      if(p<0.36){
        var wk=p/0.36;
        P.armR.rotation.x=-0.55-wk*1.35;
        P.armR.rotation.y=-sd*wk*1.25;
        P.torso.rotation.y=-sd*wk*0.55;
      }else if(p<0.58){
        var sk=(p-0.36)/0.22;
        var ease=1-Math.pow(1-sk,3);
        P.armR.rotation.x=-1.9+ease*0.75;
        P.armR.rotation.y=sd*(-1.25+ease*2.6);
        P.torso.rotation.y=sd*(-0.55+ease*1.1);
      }else{
        var rk=(p-0.58)/0.42;
        var re=rk*rk*(3-2*rk);
        P.armR.rotation.x=-1.15+re*0.6;
        P.armR.rotation.y=sd*1.35*(1-re);
        P.torso.rotation.y=sd*0.55*(1-re);
      }
      var arcA=p<0.36?0:
        Math.sin(Math.min(1,(p-0.36)/0.4)*Math.PI);
      var arcFade=sh.viewFade==null?1:sh.viewFade;
      P.arc.visible=P.arc2.visible=
        arcA>0.02&&arcFade>0;
      P.arc.material.opacity=arcA*0.85*arcFade;
      P.arc2.material.opacity=arcA*0.5*arcFade;
      P.arc.rotation.z=sd*(2.4-p*4.6);
      P.arc2.rotation.z=sd*(2.1-p*4.2);
      var arcS=0.8+arcA*0.35;
      P.arc.scale.set(arcS,arcS,1);
    }else{
      P.armR.rotation.x=-0.55+swing*0.55;
      P.armR.rotation.y*=0.8;
      P.torso.rotation.y*=0.8;
      P.arc.visible=P.arc2.visible=false;
    }
    P.armR.rotation.z=0.3;
    P.head.rotation.y=clamp(P.torso.rotation.y*-0.5,-0.4,0.4);
    P.capePivot.rotation.x=0.14+sn*0.5+
      Math.sin(time*3.2)*0.05;
    var cpos=P.cape.geometry.attributes.position;
    for(var ci=0;sh.detail<1&&ci<cpos.count;ci++){
      var base=P.capeBase[ci];
      var drop=(0.71-base[1])/1.42;
      cpos.setZ(ci,base[2]+
        Math.sin(time*4.2+base[0]*4+drop*5)*0.07*drop*
        (0.5+sn));
    }
    if(sh.detail<1)cpos.needsUpdate=true;
    var coreS=1+Math.sin(time*4)*0.16+sh.hurtFlash*0.5;
    P.core.scale.set(coreS,coreS*1.35,coreS*0.6);
  }else if(sh.form==="dog"){
    var gallop=Math.sin(rp);
    P.body.position.y=0.8+Math.abs(Math.sin(rp))*0.09*sn+
      Math.sin(time*2.6)*0.015;
    P.body.rotation.x=gallop*0.13*sn;
    P.legs[0].rotation.x=gallop*0.85*sn;
    P.legs[1].rotation.x=Math.sin(rp+0.35)*0.85*sn;
    P.legs[2].rotation.x=Math.sin(rp+Math.PI)*0.8*sn;
    P.legs[3].rotation.x=Math.sin(rp+Math.PI+0.35)*0.8*sn;
    if(sh.dashT>0){
      P.body.rotation.x-=0.16;
      P.head.rotation.x=-0.12;
      P.jaw.rotation.x=0.65;
      P.earL.rotation.x-=0.7;P.earR.rotation.x-=0.7;
    }
    P.tail.rotation.y=Math.sin(time*(sh.target?4:7))*0.4;
    P.tail.rotation.x=-0.1-sn*0.35;
    P.earL.rotation.x=Math.sin(rp-1)*0.22*sn-0.05;
    P.earR.rotation.x=Math.sin(rp-1.3)*0.22*sn-0.05;
    P.ofuda.rotation.z=Math.sin(time*3.4)*0.16;
    if(sh.atkT>0){
      if(p<0.36){
        var wk2=p/0.36;
        P.body.position.y-=wk2*0.13;
        P.body.rotation.x+=wk2*0.22;
        P.head.rotation.x=wk2*0.3;
        P.jaw.rotation.x=wk2*0.75;
        P.earL.rotation.x-=wk2*0.5;
        P.earR.rotation.x-=wk2*0.5;
      }else if(p<0.58){
        var sk2=(p-0.36)/0.22;
        P.body.rotation.x-=0.3*Math.sin(sk2*Math.PI);
        P.head.rotation.x=-0.15;
        P.head.rotation.z=Math.sin(p*46)*0.16;
        P.jaw.rotation.x=Math.max(0,0.75-sk2*2.4);
      }else{
        P.head.rotation.z*=0.7;
        P.head.rotation.x*=0.8;
        P.jaw.rotation.x=0.12*Math.sin(p*20);
      }
    }else{
      P.head.rotation.x=Math.sin(time*1.8)*0.06-sn*0.1;
      P.head.rotation.z=Math.sin(time*0.9)*0.05;
      P.jaw.rotation.x=0.08+Math.sin(time*5.2)*0.05;
    }
  }else if(sh.form==="fox"||sh.form==="tiger"){
    var tiger=sh.form==="tiger";
    var gallop2=Math.sin(rp);
    var bodyY=tiger?0.72:0.78;
    P.body.position.y=bodyY+
      Math.abs(Math.sin(rp))*(tiger?0.06:0.1)*sn+
      Math.sin(time*2.6)*0.015;
    P.body.rotation.x=gallop2*(tiger?0.09:0.14)*sn;
    P.legs[0].rotation.x=gallop2*0.85*sn;
    P.legs[1].rotation.x=Math.sin(rp+0.35)*0.85*sn;
    P.legs[2].rotation.x=Math.sin(rp+Math.PI)*0.8*sn;
    P.legs[3].rotation.x=Math.sin(rp+Math.PI+0.35)*0.8*sn;
    /* the fox's great tail streams and sways; the
       tiger's long tail lashes low */
    P.tail.rotation.y=Math.sin(time*(sh.target?5:3.2))*
      (tiger?0.55:0.3);
    P.tail.rotation.x=(tiger?-0.05:-0.12)-sn*0.3;
    P.earL.rotation.x=Math.sin(rp-1)*0.2*sn-0.05;
    P.earR.rotation.x=Math.sin(rp-1.3)*0.2*sn-0.05;
    P.ofuda.rotation.z=Math.sin(time*3.4)*0.16;
    if(!tiger&&sh.pending&&sh.pending.kind==="heal"){
      /* head raised, tail fanned: the heal cast */
      P.head.rotation.x=-0.38;
      P.jaw.rotation.x=0.25;
      P.tail.rotation.x-=0.45;
      P.tail.rotation.y=Math.sin(time*9)*0.22;
    }else if(sh.atkT>0){
      if(p<0.36){
        var wk3=p/0.36;
        P.body.position.y-=wk3*(tiger?0.16:0.1);
        P.body.rotation.x+=wk3*0.2;
        P.head.rotation.x=wk3*0.28;
        P.jaw.rotation.x=wk3*0.8;
        P.earL.rotation.x-=wk3*0.45;
        P.earR.rotation.x-=wk3*0.45;
        P.tail.rotation.x-=wk3*0.25;
      }else if(p<0.58){
        var sk3=(p-0.36)/0.22;
        if(tiger){
          /* forelegs rake down through the claw marks */
          P.legs[0].rotation.x=-1.5+sk3*1.9;
          P.legs[1].rotation.x=-1.2+sk3*1.6;
        }
        P.body.rotation.x-=0.3*Math.sin(sk3*Math.PI);
        P.head.rotation.x=-0.16;
        P.head.rotation.z=Math.sin(p*44)*0.15;
        P.jaw.rotation.x=Math.max(0,0.8-sk3*2.6);
      }else{
        P.head.rotation.z*=0.7;
        P.head.rotation.x*=0.8;
        P.jaw.rotation.x=0.12*Math.sin(p*20);
      }
    }else{
      P.head.rotation.x=Math.sin(time*1.8)*0.06-sn*0.1+
        (tiger?0.08:0);
      P.head.rotation.z=Math.sin(time*0.9)*0.05;
      P.jaw.rotation.x=0.07+Math.sin(time*5)*0.04;
    }
  }else if(sh.form==="crow"){
    /* wings beat to hover, harder on the attack dive;
       the body pitches into the strike, beak open */
    var beat=Math.sin(time*(sh.atkT>0?17:11)+sh.id)*
      (0.35+0.45*Math.max(sn,0.45));
    P.wingL.rotation.z=-beat-0.08;
    P.wingR.rotation.z=beat+0.08;
    var sweep=sh.atkT>0&&p>=0.36&&p<0.75?0.85:0.12*sn;
    P.wingL.rotation.y=-sweep;
    P.wingR.rotation.y=sweep;
    P.body.position.y=Math.sin(time*11+sh.id)*0.045;
    P.body.rotation.x=0.12*sn+
      Math.sin(time*11+sh.id-0.7)*0.06;
    P.tail.rotation.x=-0.12-sn*0.18+
      Math.sin(time*5.5)*0.06;
    P.legs[0].rotation.x=Math.sin(time*3.4)*0.25-sn*0.5;
    P.legs[1].rotation.x=Math.sin(time*3.4+0.8)*0.25-sn*0.5;
    P.ofuda.rotation.z=Math.sin(time*4.2)*0.2;
    if(sh.atkT>0){
      if(p<0.36){
        var wk4=p/0.36;
        P.body.rotation.x-=wk4*0.3;
        P.head.rotation.x=-wk4*0.25;
        P.jaw.rotation.x=wk4*0.7;
      }else if(p<0.58){
        var sk4=(p-0.36)/0.22;
        P.body.rotation.x+=0.55*Math.sin(sk4*Math.PI);
        P.head.rotation.x=0.3;
        P.head.rotation.z=Math.sin(p*40)*0.12;
        P.jaw.rotation.x=Math.max(0,0.7-sk4*2.2);
      }else{
        P.head.rotation.z*=0.7;
        P.head.rotation.x*=0.8;
        P.jaw.rotation.x=0.1*Math.sin(p*20);
      }
    }else{
      P.head.rotation.x=Math.sin(time*2.1)*0.08-sn*0.08;
      P.head.rotation.y=Math.sin(time*0.7+sh.id)*0.35*
        (1-sn);
      P.jaw.rotation.x=0.05+Math.sin(time*6)*0.04;
    }
  }else if(sh.form==="snake"){
    P.head.rotation.y=sh.faceYaw;
    var rearS=0;
    if(sh.atkT>0){
      if(p<0.36){
        rearS=p/0.36;
        P.jaw.rotation.x=rearS*0.85;
      }else if(p<0.58){
        rearS=1-(p-0.36)/0.22;
        P.jaw.rotation.x=Math.max(0,0.85-(p-0.36)*4);
      }else{
        P.jaw.rotation.x=0.1*Math.sin(p*24);
      }
    }else{
      P.jaw.rotation.x=0.06+Math.sin(time*3.1)*0.05;
    }
    /* rearing back to strike, hood flaring, tongue
       flicking between strikes */
    P.head.rotation.x=-rearS*0.5+
      Math.sin(time*2.4)*0.06;
    P.head.rotation.z=Math.sin(time*1.9)*0.07;
    P.head.position.y=0.78+rearS*0.22+
      Math.sin(time*2.4)*0.03;
    var flare=1+rearS*0.18+Math.sin(time*3)*0.03;
    P.hood.scale.set(1.18*flare,1.3*flare,0.34);
    var flick=Math.max(0,Math.sin(time*2.2+sh.id*2));
    P.tongue.visible=sh.atkT<=0&&flick>0.55;
    P.tongue.scale.set(1,1,0.4+flick*0.9);
    P.ofuda.rotation.z=Math.sin(time*3.8)*0.18;
  }else if(sh.form==="oni"){
    var swingO=Math.sin(rp)*0.65*sn;
    P.legL.rotation.x=swingO;P.legR.rotation.x=-swingO;
    P.hips.position.y=0.98+
      Math.abs(Math.sin(rp))*0.06*sn+
      Math.sin(time*2)*0.012;
    P.torso.rotation.x=0.08*sn+(sh.atkT>0?0.16:0);
    P.armL.rotation.x=-swingO*0.7-0.2;
    P.armL.rotation.z=-0.42;
    var sdO=sh.swingSide;
    if(sh.atkT>0){
      if(p<0.36){
        var wk5=p/0.36;
        /* club hauled overhead with both shoulders */
        P.armR.rotation.x=-0.4-wk5*2.15;
        P.armR.rotation.y=-sdO*wk5*0.35;
        P.armL.rotation.x=-0.2-wk5*1.5;
        P.torso.rotation.y=-sdO*wk5*0.22;
        P.torso.rotation.x-=wk5*0.14;
        P.jaw.rotation.x=wk5*0.5;
      }else if(p<0.58){
        var sk5=(p-0.36)/0.22;
        var easeO=1-Math.pow(1-sk5,3);
        /* slammed down into the ground in front */
        P.armR.rotation.x=-2.55+easeO*2.35;
        P.armR.rotation.y=sdO*(-0.35+easeO*0.7);
        P.armL.rotation.x=-1.7+easeO*1.3;
        P.torso.rotation.y=sdO*(-0.22+easeO*0.44);
        P.torso.rotation.x+=easeO*0.3;
        P.hips.position.y-=easeO*0.12;
        P.jaw.rotation.x=0.5-sk5*0.4;
      }else{
        var rk5=(p-0.58)/0.42;
        var reO=rk5*rk5*(3-2*rk5);
        P.armR.rotation.x=-0.6+reO*0.35;
        P.armR.rotation.y=sdO*1.1*(1-reO);
        P.torso.rotation.y=sdO*0.5*(1-reO);
        P.jaw.rotation.x*=0.8;
      }
      var arcAO=p<0.36?0:
        Math.sin(Math.min(1,(p-0.36)/0.4)*Math.PI);
      var arcFadeO=sh.viewFade==null?1:sh.viewFade;
      P.arc.visible=P.arc2.visible=
        arcAO>0.02&&arcFadeO>0;
      P.arc.material.opacity=arcAO*0.85*arcFadeO;
      P.arc2.material.opacity=arcAO*0.5*arcFadeO;
      P.arc.rotation.z=sdO*(2.4-p*4.6);
      P.arc2.rotation.z=sdO*(2.1-p*4.2);
      var arcSO=0.85+arcAO*0.35;
      P.arc.scale.set(arcSO,arcSO,1);
    }else{
      P.armR.rotation.x=-0.4+swingO*0.55;
      P.armR.rotation.y*=0.8;
      P.torso.rotation.y*=0.8;
      P.jaw.rotation.x=0.08+Math.sin(time*2.6)*0.05;
      P.arc.visible=P.arc2.visible=false;
    }
    P.armR.rotation.z=0.42;
    P.head.rotation.y=clamp(P.torso.rotation.y*-0.5,-0.4,0.4);
    P.head.rotation.x=Math.sin(time*1.6)*0.05;
  }else{
    P.head.rotation.y=sh.faceYaw;
    var rear=0;
    if(sh.atkT>0){
      if(p<0.72){
        /* mouth opens and holds while the light gathers */
        rear=Math.min(1,p/0.4);
        P.jaw.rotation.x=rear*1.05;
      }else{
        rear=1-(p-0.72)/0.28;
        P.jaw.rotation.x=Math.max(0.15,1.05-(p-0.72)*3.2);
      }
    }else{
      P.jaw.rotation.x=0.07+Math.sin(time*3.1)*0.05;
    }
    P.head.rotation.x=-rear*0.42+
      Math.sin(time*2.3)*0.05;
    P.head.rotation.z=Math.sin(time*1.7)*0.06;
    P.ofuda.rotation.z=Math.sin(time*3.8)*0.18;
    P.legs.forEach(function(leg,li){
      leg.rotation.x=Math.sin(time*5+li*1.7)*0.45;
    });
    P.tailFan.rotation.y=Math.sin(time*4.4)*0.35;
  }
  sh.glow.material.opacity=(0.34+Math.sin(time*3.4)*0.07+
    sh.hurtFlash*0.5)*
    (sh.viewFade==null?1:sh.viewFade);
}
function placeDragonBody(sh,headY,time){
  var P=sh.parts,trail=sh.trail;
  if(!trail.length)return;
  var spacing=0.44;
  for(var si=0;si<P.segs.length;si++){
    var want=(si+1)*spacing,acc=0,px=trail[trail.length-1].x,
      py=trail[trail.length-1].y,pz=trail[trail.length-1].z,
      qx=px,qz=pz;
    for(var ti=1;ti<trail.length;ti++){
      var a=trail[ti-1],b=trail[ti];
      var dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
      var dl=Math.sqrt(dx*dx+dy*dy+dz*dz)||0.001;
      if(acc+dl>=want){
        var k=(want-acc)/dl;
        px=a.x+dx*k;py=a.y+dy*k;pz=a.z+dz*k;
        qx=a.x;qz=a.z;
        break;
      }
      acc+=dl;px=b.x;py=b.y;pz=b.z;qx=a.x;qz=a.z;
    }
    var seg=P.segs[si];
    var sway=Math.sin(time*4.6-si*0.72)*0.075*
      (0.35+si/P.segs.length);
    var dirx=qx-px,dirz=qz-pz;
    var dl2=Math.sqrt(dirx*dirx+dirz*dirz)||1;
    var perpx=-dirz/dl2,perpz=dirx/dl2;
    seg.grp.position.set(
      px-sh.x+perpx*sway,
      py-headY+Math.sin(time*3.8-si*0.6)*0.045,
      pz-sh.z+perpz*sway);
    seg.grp.rotation.y=Math.atan2(dirx,dirz);
    seg.grp.rotation.z=Math.sin(time*4.6-si*0.72+1.2)*0.14;
  }
}
/* idle formation: concentric arcs behind her, centre
   slot first, so one shikigami stands at her back and a
   hundred fill rings out to about 8m instead of wrapping
   a single circle through her face. The arc never opens
   past about 112 degrees from her back, however wide
   the ring: the outermost slots stand at her sides,
   a little forward of them, never in front of her
   eyes. Ring capacities 6/12/18/24/30/36 (cumulative
   6/18/36/60/90/126). */
var _shikiFormSlots=[];
let guardField=null;
function guardSlots(yaw,time){
  const old=guardField;
  if(old&&old.world===W&&time>=old.at&&time-old.at<.25&&
     Math.abs(player.x-old.x)+Math.abs(player.z-old.z)<1.2&&Math.cos(yaw-old.yaw)>.94)return old;
  const x=player.x,z=player.z,dirs=[],front=[];
  const rearBlocked=!shikiCanMove(x,z,x+Math.sin(yaw)*3.5,z+Math.cos(yaw)*3.5);
  for(let i=0;i<16;i++){
    const a=yaw+Math.PI+i*Math.PI/8,dx=Math.sin(a),dz=Math.cos(a);
    let radius=0;
    for(const r of [8,5.5,3.2,1.5]){
      if(shikiCanMove(x,z,x+dx*r,z+dz*r)){radius=r;break;}
    }
    if(!radius)continue;
    const slot={dx,dz,radius};
    dirs.push(slot);
    if(i<=4||i>=12)front.push(slot);
  }
  return guardField={world:W,x,z,yaw,at:time,dirs:rearBlocked&&front.length?front:dirs};
}
function shikiGuardSlot(field,idx,count){
  const n=field.dirs.length;
  if(!n)return null;
  const ring=Math.floor(idx/n),size=Math.min(n,count-ring*n);
  const k=Math.floor((idx%n)*n/size);
  return field.dirs[(k+ring*3)%n];
}
// Check both the landing point and the approach. An empty spot behind a wall is not a valid spawn.
function placeShikiNearHero(sh,yaw){
  const x=player.x,z=player.z;
  if(!pointBlocked(sh.x,sh.z,NAV_PAD,true)&&shikiPathClear(x,z,sh.x,sh.z)&&
     shikiCanMove(x,z,sh.x,sh.z))return;
  const sign=sh.id%2?1:-1;
  for(const angle of [0,1.15,-1.15,1.85,-1.85,Math.PI]){
    const a=yaw+angle*sign,dx=Math.sin(a),dz=Math.cos(a);
    for(const r of [2.4,1.1,.5]){
      const px=x+dx*r,pz=z+dz*r;
      if(!pointBlocked(px,pz,NAV_PAD,true)&&shikiCanMove(x,z,px,pz)){sh.x=px;sh.z=pz;return;}
    }
  }
  sh.x=x;sh.z=z;
}
const shikiRoutes=new Map();
function shikiRoute(sh,x,z,time,spend){
  if(!navGrid||navForColliders!==W.colliders.length)buildNavGrid();
  const key=navIndex(sh.x,sh.z)*navGrid.length+navIndex(x,z);
  const hit=shikiRoutes.get(key);
  if(hit&&hit.grid===navGrid&&time>=hit.at&&time-hit.at<1.5&&
     dist2d(x,z,hit.x,hit.z)<1&&shikiPathClear(sh.x,sh.z,hit.path[0].x,hit.path[0].z))
    return hit.path;
  if(!spend)return undefined;
  updateShikigami._pathTokens--;
  const path=challengeFindPath(sh.x,sh.z,x,z,true);
  if(path?.length){
    if(shikiRoutes.size>=96)shikiRoutes.delete(shikiRoutes.keys().next().value);
    shikiRoutes.set(key,{grid:navGrid,at:time,path,x,z});
  }
  return path;
}
function resetShikiRoute(sh){
  sh.navPath=null;sh.navT=0;sh.navUrgent=false;sh.navBanG=null;
  sh.navStuckT=0;sh.navStuckX=sh.x;sh.navStuckZ=sh.z;
  sh.wanderX=sh.wanderZ=null;sh.wanderT=0;sh.seekOpening=false;sh.sightAt=0;
}
function shikiFormationSlot(idx){
  /* cached: at ten thousand the ring walk is fifty
     steps a body a frame for a slot that never
     changes */
  var cached=_shikiFormSlots[idx];
  if(cached)return cached;
  var ring=0,base=0,cap=6;
  while(idx>=base+cap){base+=cap;ring++;cap=6+ring*6;}
  var pos=idx-base;
  var signed=pos===0?0:
    Math.ceil(pos/2)*(pos%2?1:-1);
  var halfArc=Math.min(1.95,0.9+ring*0.35);
  var frac=signed/Math.max(1,(cap-1)/2);
  cached={off:frac*halfArc,r:2.0+ring*1.35};
  _shikiFormSlots[idx]=cached;
  return cached;
}
/* detail 0 full, 1 small parts hidden and no shadow
   casting, 2 only the big silhouette pieces and the
   glow, 3 the glow alone (a spirit light where the
   body stands). Distance alone is not enough once
   hundreds of them fight around her, all of them
   near, so the detail is also budgeted by rank: only
   the nearest dozen or so (by quality tier) draw full
   bodies, the next few dozen draw mid, the next ranks
   are silhouettes, and past the silhouette budget the
   far ranks are lights that take their bodies back
   as nearer ones fall. The drawn mesh count therefore
   stays bounded however large the army grows. */
var _shikiLodT=0;
function shikiLodBudgets(){
  /* at most ten shikigami are drawn, nearest first;
     the rest keep their coordinates, HP and attacks
     but have no body and no light. sil is the total
     drawn cap, full/mid only split detail inside it. */
  var q=qualityProfile().detail>=6?"high":qualityProfile().detail===5?"mid":"low";
  if(q==="high")return {full:6,mid:4,sil:10};
  if(q==="low")return {full:4,mid:3,sil:10};
  return {full:5,mid:3,sil:10};
}
function shikiDetailFor(dist,count){
  if(count<=12)return dist>38?1:0;
  if(count<=30)return dist<=20?0:(dist<=38?1:2);
  return dist<=14?0:(dist<=30?1:2);
}
function refreshShikiLOD(){
  var count=_shikiList.length;
  if(!count)return;
  var bud=shikiLodBudgets();
  var order=_shikiList.slice();
  if(count>600){
    /* only the nearest silhouette ranks need order;
       quickselect them out of ten thousand instead
       of sorting the whole army every refresh */
    var k=Math.min(count,bud.sil),lo=0,hi=count-1;
    while(lo<hi){
      var pivot=order[(lo+hi)>>1]._dPlayer||0;
      var i=lo,j=hi;
      while(i<=j){
        while((order[i]._dPlayer||0)<pivot)i++;
        while((order[j]._dPlayer||0)>pivot)j--;
        if(i<=j){var tmp=order[i];order[i]=order[j];
          order[j]=tmp;i++;j--;}
      }
      if(k<=j)hi=j;
      else if(k>=i)lo=i;
      else break;
    }
    order.length=k;
    order.sort(function(a,b){
      return (a._dPlayer||0)-(b._dPlayer||0);});
    /* everyone past the selected ranks is a light */
    var inRank=new Set(order);
    for(var q=0;q<count;q++){
      var qs=_shikiList[q];
      if(!inRank.has(qs)){
        if(qs.body)releaseShikiBody(qs);
        qs.detail=3;qs._lodApplied=true;
      }
    }
  }else{
    order.sort(function(a,b){
      return (a._dPlayer||0)-(b._dPlayer||0);});
  }
  for(var i=0;i<order.length;i++){
    var sh=order[i],d=sh._dPlayer||0;
    var detail;
    if(count<=12)detail=i>=bud.sil?3:(d>38?1:0);
    else if(i<bud.full&&d<=24)detail=0;
    else if(i<bud.full+bud.mid&&d<=42)detail=1;
    else if(i<bud.sil)detail=2;
    else detail=3;
    if(detail>=3){
      /* past the silhouette ranks the borrowed body
         goes back to the pool and the light cloud
         carries this one */
      if(sh.body)releaseShikiBody(sh);
      sh.detail=3;sh._lodApplied=true;
      continue;
    }
    if(!sh.body){
      if(!assignShikiBody(sh)){
        sh.detail=3;sh._lodApplied=true;continue;}
      applyShikiFade(sh,sh.viewFade);
    }
    applyShikiLOD(sh,detail);
  }
}
function applyShikiLOD(sh,detail){
  if(!sh.body){sh.detail=3;sh._lodApplied=true;return;}
  if(sh.detail===detail&&sh._lodApplied)return;
  if(sh.detail>=3&&detail<3)sh.trail.length=0;
  sh.detail=detail;sh._lodApplied=true;
  var hideR=detail===0?-1:(detail===1?0.15:
    detail===2?0.4:1e9);
  sh._lodHideR=hideR;
  for(var i=0;i<sh.meshes.length;i++){
    var e=sh.meshes[i];
    e.m.visible=e.r>=hideR&&sh.fadeApplied!==0;
    /* a faded body casts no solid shadow */
    e.m.castShadow=(detail===0&&!sh.fadeMats)?e.cast:false;
  }
  /* the blob shadow goes with the silhouette ranks;
     a far spirit light casts nothing on the ground */
  if(sh.shadow)sh.shadow.visible=detail<2;
  if(sh.glow){
    var gs=(sh.glowBase||2.3)*(detail>=3?1.3:1);
    sh.glow.scale.set(gs,gs,1);
  }
  if(detail>=3&&sh.parts){
    if(sh.parts.arc)sh.parts.arc.visible=false;
    if(sh.parts.arc2)sh.parts.arc2.visible=false;
  }
}
function canShikiHit(sh,g,range){
  if(!g||g.dead)return false;
  /* never strike through a floor: a body on another
     level is not a target, however close in plan */
  if(W.mapRuntime&&Math.abs(groundHeightAt(sh.x,sh.z)-
     groundHeightAt(g.x,g.z))>3.2)return false;
  return dist2d(g.x,g.z,sh.x,sh.z)<=(range||3)+0.6&&
    hasLOS(sh.x,sh.z,g.x,g.z);
}
/* ---- role effects: one bounded pool for every form ----
   Beams, feathers, heal lights, claw marks, binding
   rings, shockwaves and dash afterimages are pooled
   meshes with shared geometry, spawned only near the
   player and capped per kind, so ten thousand bodies
   cannot turn the screen white. Combat judgement never
   depends on a visual slot being free. */
var _shikiFx=[],_shikiFxGeo=null,_shikiFxBudget=32;
var _shikiFxV1=null,_shikiFxV2=null;
var SHIKI_FX_CAPS={beam:20,orb:36,feather:28,ring:14,
  crack:10,claw:36,bind:24,after:40,charge:16,shield:16};
function shikiFxGeo(kind){
  if(!_shikiFxGeo){
    _shikiFxGeo={
      beam:new THREE.CylinderGeometry(1,1,1,10,1,true),
      ring:new THREE.RingGeometry(0.82,1,44),
      crack:new THREE.CircleGeometry(1,26),
      claw:new THREE.PlaneGeometry(0.09,1.15),
      feather:new THREE.ConeGeometry(0.09,0.62,6),
      bind:new THREE.TorusGeometry(0.62,0.045,8,26),
      shield:new THREE.CircleGeometry(1.05,22,
        -Math.PI*0.42,Math.PI*0.84)
    };
  }
  return _shikiFxGeo[kind]||_shikiFxGeo.beam;
}
function spawnShikiFx(kind,o){
  if(_shikiFxBudget<=0)return null;
  o=o||{};
  var ax=o.x1!=null?o.x1:(o.x||0),az=o.z1!=null?o.z1:(o.z||0);
  if(dist2d(ax,az,player.x,player.z)>52&&
     dist2d(o.x2||ax,o.z2||az,player.x,player.z)>52)
    return null;
  var cap=SHIKI_FX_CAPS[kind]||16,active=0,slot=null;
  for(var i=0;i<_shikiFx.length;i++){
    var s=_shikiFx[i];
    if(s.t<s.dur&&s.kind===kind)active++;
    if(!slot&&s.t>=s.dur&&s.kind===kind)slot=s;
  }
  if(active>=cap)return null;
  if(!slot){
    var mesh;
    if(kind==="orb"||kind==="after"||kind==="charge"){
      mesh=new THREE.Sprite(new THREE.SpriteMaterial({
        map:softDotTexture(),color:0xffffff,transparent:true,
        opacity:0,depthWrite:false,
        blending:THREE.AdditiveBlending}));
    }else{
      mesh=new THREE.Mesh(shikiFxGeo(kind),
        new THREE.MeshBasicMaterial({color:0xffffff,
          transparent:true,opacity:0,depthWrite:false,
          side:THREE.DoubleSide,
          blending:kind==="feather"||kind==="crack"?
            THREE.NormalBlending:THREE.AdditiveBlending}));
    }
    mesh.visible=false;mesh.renderOrder=7;
    scene.add(mesh);
    slot={kind:kind,mesh:mesh,t:1e9,dur:1};
    _shikiFx.push(slot);
  }
  _shikiFxBudget--;
  slot.t=0;slot.dur=o.dur||0.35;
  slot.x1=ax;slot.y1=o.y1!=null?o.y1:1.2;slot.z1=az;
  slot.x2=o.x2!=null?o.x2:ax;
  slot.y2=o.y2!=null?o.y2:slot.y1;
  slot.z2=o.z2!=null?o.z2:az;
  slot.target=o.target||null;slot.sh=o.sh||null;
  slot.radius=o.radius||1;slot.arc=o.arc||0;
  slot.spin=o.spin||0;slot.baseOpacity=o.opacity||0.85;
  slot.mesh.material.color.setHex(o.color||0xffffff);
  slot.mesh.visible=true;
  placeShikiFx(slot,0);
  return slot;
}
function orientShikiBeam(mesh,x1,y1,z1,x2,y2,z2,r){
  var dx=x2-x1,dy=y2-y1,dz=z2-z1;
  var len=Math.sqrt(dx*dx+dy*dy+dz*dz)||0.1;
  mesh.position.set((x1+x2)/2,(y1+y2)/2,(z1+z2)/2);
  mesh.scale.set(r,len,r);
  if(!_shikiFxV1){
    _shikiFxV1=new THREE.Vector3(0,1,0);
    _shikiFxV2=new THREE.Vector3();
  }
  mesh.quaternion.setFromUnitVectors(
    _shikiFxV1,_shikiFxV2.set(dx/len,dy/len,dz/len));
}
function placeShikiFx(s,k){
  var m=s.mesh;
  var fade=Math.sin(Math.min(1,k)*Math.PI);
  if(s.kind==="beam"){
    orientShikiBeam(m,s.x1,s.y1,s.z1,s.x2,s.y2,s.z2,
      s.radius*(0.55+0.45*fade));
    m.material.opacity=s.baseOpacity*fade;
  }else if(s.kind==="orb"||s.kind==="feather"){
    var tx=s.target?s.target.x:s.x2;
    var tz=s.target?s.target.z:s.z2;
    var ty=s.target?(s.y2||1.2):s.y2;
    var e=k*k*(3-2*k);
    m.position.set(s.x1+(tx-s.x1)*e,
      s.y1+(ty-s.y1)*e+Math.sin(k*Math.PI)*s.arc,
      s.z1+(tz-s.z1)*e);
    if(s.kind==="feather"){
      m.rotation.set(Math.PI/2.4,Math.atan2(tx-s.x1,tz-s.z1),
        s.spin+k*9);
      m.scale.set(1,1,0.35);
    }else{
      var os=s.radius*(0.75+0.45*fade);
      m.scale.set(os,os,1);
    }
    m.material.opacity=s.baseOpacity*
      (k<0.12?k/0.12:k>0.88?(1-k)/0.12:1);
  }else if(s.kind==="ring"||s.kind==="crack"){
    var rr=s.radius*(s.kind==="ring"?
      (0.15+0.85*(1-Math.pow(1-k,3))):1);
    m.position.set(s.x1,groundHeightAt(s.x1,s.z1)+0.06,s.z1);
    m.rotation.set(-Math.PI/2,0,s.spin);
    m.scale.set(rr,rr,1);
    m.material.opacity=s.baseOpacity*(1-k);
  }else if(s.kind==="claw"){
    m.position.set(s.x1,s.y1,s.z1);
    m.rotation.set(0,s.spin,-0.65);
    m.scale.set(1,0.7+0.5*fade,1);
    m.material.opacity=s.baseOpacity*fade;
  }else if(s.kind==="bind"){
    var bx=s.target?s.target.x:s.x1;
    var bz=s.target?s.target.z:s.z1;
    m.position.set(bx,0.55+Math.sin(k*Math.PI*2)*0.35,bz);
    m.rotation.set(Math.PI/2.25,k*7+s.spin,0);
    var bs=s.radius*(1.25-0.35*k);
    m.scale.set(bs,bs,bs);
    m.material.opacity=s.baseOpacity*fade;
  }else if(s.kind==="after"){
    m.position.set(s.x1,s.y1,s.z1);
    var as2=s.radius*(1+k*0.8);
    m.scale.set(as2*1.7,as2*0.75,1);
    m.material.opacity=s.baseOpacity*(1-k);
  }else if(s.kind==="charge"){
    var cx=s.sh?s.sh.x:s.x1,cz=s.sh?s.sh.z:s.z1;
    var cy=s.sh?(s.sh._fxY||1.6):s.y1;
    m.position.set(cx,cy,cz);
    var cs=s.radius*(0.35+0.85*k);
    m.scale.set(cs,cs,1);
    m.material.opacity=s.baseOpacity*(0.35+0.65*k);
  }else if(s.kind==="shield"){
    var sx=s.sh?s.sh.x:s.x1,sz=s.sh?s.sh.z:s.z1;
    var yaw=s.sh?s.sh.faceYaw:s.spin;
    m.position.set(sx+Math.sin(yaw)*0.85,1.15,sz+Math.cos(yaw)*0.85);
    m.rotation.set(0,yaw,Math.PI/2);
    m.scale.set(1,1,1);
    m.material.opacity=s.baseOpacity*fade;
  }
}
function updateShikiFx(dt){
  _shikiFxBudget=[20,12,8,4][softwareGL?3:(perfStats.autoStage||0)];
  for(var i=0;i<_shikiFx.length;i++){
    var s=_shikiFx[i];
    if(s.t>=s.dur){s.mesh.visible=false;continue;}
    s.t+=dt;
    if(s.t>=s.dur){s.mesh.visible=false;continue;}
    placeShikiFx(s,s.t/s.dur);
  }
}
function clearShikiFx(){
  _shikiFx.forEach(function(s){
    s.t=1e9;s.mesh.visible=false;});
}
function queueShikiDamage(g,amount,sh){
  if(!g||g.dead||amount<=0)return;
  var sq=_shikiStrikeQueue.get(g);
  if(!sq){sq={g:g,dmg:0,x:sh?sh.x:g.x,z:sh?sh.z:g.z};
    _shikiStrikeQueue.set(g,sq);}
  sq.dmg+=Math.max(1,Math.round(amount));
}
/* ghosts near a point, read from the shared 20m hash;
   the scan is capped so a dense map stays bounded */
function shikiGhostsNear(x,z,r,hash,cap){
  var out=[];
  if(!hash)return out;
  var cx=Math.floor(x/20),cz=Math.floor(z/20);
  var cellR=Math.max(0,Math.ceil(r/20));
  var scanned=0;
  for(var ox=-cellR;ox<=cellR;ox++)
  for(var oz=-cellR;oz<=cellR;oz++){
    var cell=hash.get((cx+ox+64)*256+(cz+oz+64));
    if(!cell)continue;
    for(var i=0;i<cell.length;i++){
      if(++scanned>(cap||256))return out;
      var g=cell[i];
      if(!g.dead&&dist2d(g.x,g.z,x,z)<=r)out.push(g);
    }
  }
  return out;
}
/* shared per-army knowledge, refreshed on a stride:
   ghost density/cluster centres for the oni, dog and
   dragon, and the most wounded allies for the fox.
   One pass each, never one pass per body. */
var _shikiDensityT=0,_shikiWounded=[],_shikiWoundedT=0;
function refreshShikiSharedKnowledge(time,candG,hash){
  if(time>=_shikiDensityT){
    _shikiDensityT=time+0.4;
    for(var i=0;i<candG.length;i++){
      var g=candG[i];
      var near=shikiGhostsNear(g.x,g.z,10,hash,96);
      g._shikiDensity=near.length;
      if(near.length){
        var sx=0,sz=0;
        for(var j=0;j<near.length;j++){
          sx+=near[j].x;sz+=near[j].z;}
        g._clusterX=sx/near.length;
        g._clusterZ=sz/near.length;
      }else{g._clusterX=g.x;g._clusterZ=g.z;}
    }
  }
  if(time>=_shikiWoundedT){
    _shikiWoundedT=time+0.4;
    var buckets=[[],[],[],[],[],[],[],[],[],[]];
    for(var a=0;a<_shikiList.length;a++){
      var sh=_shikiList[a];
      if(sh.gone||sh.hp<=0||sh.hp>=sh.maxHp)continue;
      var frac=sh.hp/Math.max(1,sh.maxHp);
      var b=Math.min(9,Math.floor(frac*10));
      if(buckets[b].length<40)buckets[b].push(sh);
    }
    _shikiWounded=[];
    for(var b2=0;b2<10&&_shikiWounded.length<96;b2++)
      for(var c=0;c<buckets[b2].length&&
          _shikiWounded.length<96;c++)
        _shikiWounded.push(buckets[b2][c]);
    _shikiWounded.sort(function(x,y){
      return x.hp/x.maxHp-y.hp/y.maxHp;});
  }
}
/* role flavour on top of the shared distance/claim
   score: lower is preferred */
function shikiRoleScore(sh,g,score){
  var density=g._shikiDensity||1;
  var hpFrac=g.maxHp>0?g.hp/g.maxHp:1;
  if(sh.form==="dog")score+=density*5;
  else if(sh.form==="oni")score-=Math.min(10,density)*6;
  else if(sh.form==="dragon")score-=Math.min(8,density)*4;
  else if(sh.form==="tiger")score-=(1-hpFrac)*26;
  else if(sh.form==="crow"){
    var kd=kindOf(g),def=ATTACK_DEF[g.kind];
    if(g.isBoss)score-=16;
    else if(def&&(def.type==="beam"||def.type==="throw"))
      score-=30;
    else if(g.kind==="screamer"||g.kind==="tough"||
      g.kind==="brute")score-=20;
    else if(kd.strong)score-=10;
  }else if(sh.form==="snake"){
    var spd=Math.max(g.speedNow||0,
      kindOf(g).chaseSpeed||0);
    score-=spd*6+(g.kind==="swift"?14:0);
  }else if(sh.form==="knight"){
    var pd=dist2d(g.x,g.z,player.x,player.z);
    if(pd<14)score-=(14-pd)*1.6;
    if(g.atkTargetSh&&
       shikiCfg(g.atkTargetSh.form).role==="rear")
      score-=22;
  }
  return score;
}
let shikiSafeWorld=null,shikiSafeCount=-1,shikiSafeCells=new Map();
function shikiSafeCell(x,z){
 if(!W.mapRuntime||W.mapRuntime.layers?.length>1)return false;
 if(shikiSafeWorld!==W||shikiSafeCount!==W.colliders.length){shikiSafeWorld=W;shikiSafeCount=W.colliders.length;shikiSafeCells.clear();}
 const X=Math.floor(x/2),Z=Math.floor(z/2),key=(X+512)*2048+Z+512;
 if(shikiSafeCells.has(key))return shikiSafeCells.get(key);
 const f=W.mapRuntime.surface,a=X*2-.8,b=Z*2-.8,c=a+3.6,d=b+3.6;
 let ok=true,base=f.heightAt(a,b);
 for(const ob of colCandidates(a,b,c,d))if(ob.ghostBlock&&!ob.occlude&&ob.x1<=c&&ob.x2>=a&&ob.z1<=d&&ob.z2>=b){ok=false;break;}
 if(ok){const ix=Math.max(0,Math.floor((a+f.half)/f.step)),iz=Math.max(0,Math.floor((b+f.half)/f.step)),ex=Math.min(f.n,Math.ceil((c+f.half)/f.step)),ez=Math.min(f.n,Math.ceil((d+f.half)/f.step));for(let zz=iz;zz<=ez&&ok;zz++)for(let xx=ix;xx<=ex;xx++)if(Math.abs(f.heights[zz*(f.n+1)+xx]-base)>.001){ok=false;break;}}
 if(ok)for(let zz=b;zz<=d+.01&&ok;zz+=.6)for(let xx=a;xx<=c+.01;xx+=.6){
   if(!f.contains(xx,zz,.8)||Math.abs(f.heightAt(xx,zz)-base)>.001){ok=false;break;}
 }
 shikiSafeCells.set(key,ok);return ok;
}
function shikiCanMove(x,z,nx,nz){
 if(nx===x&&nz===z)return true;
 if(Math.floor(x/2)===Math.floor(nx/2)&&Math.floor(z/2)===Math.floor(nz/2)&&shikiSafeCell(x,z))return true;
 const distance=Math.hypot(nx-x,nz-z);
 if(distance<2.8&&Math.abs(Math.floor(x/2)-Math.floor(nx/2))<=1&&Math.abs(Math.floor(z/2)-Math.floor(nz/2))<=1&&shikiSafeCell(x,z)&&shikiSafeCell(nx,nz)&&shikiSafeCell(x,nz)&&shikiSafeCell(nx,z))return true;
 const steps=Math.max(1,Math.ceil(distance/.32));
 let px=x,pz=z;
 for(let i=1;i<=steps;i++){
  const qx=x+(nx-x)*i/steps,qz=z+(nz-z)*i/steps;
  if(pointBlocked(qx,qz,.38,true)||!terrainStep(px,pz,qx,qz,.38))return false;
  px=qx;pz=qz;
 }
 return true;
}
function updateShikigami(dt){
  var on=weapon.kind==="onmyo"&&challenge.active&&
    game.mode==="playing";
  if(!on){
    _shikiList.forEach(function(sh){
      if(sh.grp)sh.grp.visible=false;});
    if(_shikiLights)_shikiLights.points.visible=false;
    clearShikiFx();
    return;
  }
  updateShikiFx(dt);
  if(player.castT>0)player.castT-=dt;
  if(_shikiSummonCd>0){
    _shikiSummonCd-=dt;
    if(_shikiSummonCd<=0){_shikiSummonCd=0;updateWeaponUI();}
    else if((game.frameNo%12)===0)updateWeaponUI();
  }
  let justRecalled=false;
  if(_shikiCastT>0){
    _shikiCastT-=dt;
    if(_shikiCastT<=0){
      /* the batch: shikigamiCount bodies on the line,
         queued to materialise around her over the
         frames below. The queue only advances in play,
         so a pause holds the rest unborn, and a chant
         that lands while a batch is still arriving
         queues behind it instead of replacing it. */
      if(_recallOnCast){
        _recallOnCast=false;recallShiki();justRecalled=true;
      }else{
      var batchTotal=shikigamiCount();
      /* the batch arrives around her back and sides,
         centred on the camera yaw, not across her face */
      _shikiPendingQueue.push({left:batchTotal,
        total:batchTotal,
        base:camYawNow()+rand(-0.3,0.3)});
      _shikiPending+=batchTotal;
      }
      if(!playSfx("magic",0.42,0,1.3))
        tone(1046,1568,0.5,"triangle",0.12);
    }
  }
  if(!justRecalled&&_shikiPending>0&&_shikiPendingQueue.length){
    /* a slice a frame, sized to land a batch in about
       three quarters of a second, but cut short by a
       time budget on a slow device: at least one body
       always arrives, and no frame pays for more than
       a few milliseconds of building. Small batches
       still ripple in one a frame. */
    var slice=Math.max(1,Math.min(60,
      Math.ceil(_shikiPending/30)));
    if(_shikiPendingQueue[0].returning)slice=Math.min(48,Math.max(1,Math.ceil(dt*1200)));
    var sliceStart=(typeof performance!=="undefined"&&
      performance.now)?performance.now():0;
    var spawned=0;
    while(spawned<slice&&_shikiPendingQueue.length){
      var batch=_shikiPendingQueue[0];
      var batchI=batch.total-batch.left;
      batch.left--;_shikiPending--;spawned++;
      if(batch.left<=0)_shikiPendingQueue.shift();
      if(batch.returning){
        returnShiki(batch,batchI);
        if(sliceStart&&performance.now()-sliceStart>3)break;
        continue;
      }
      /* a small batch arcs behind and beside her; a
         large one spirals out over a disc centred a
         little behind her, so a thousand bodies do
         not arrive stacked on one ring or across her
         face (the ones that land in front are fully
         transparent under the view fade) */
      var ang,rad,spawnX=null,spawnZ=null;
      if(batch.total<=12){
        ang=batch.base+(batch.total<=1?0:
          (batchI/(batch.total-1)-0.5)*3.8);
        rad=1.5+Math.min(1.3,batch.total*0.13);
      }else{
        ang=batch.base+batchI*2.39996;
        rad=Math.min(8.5,1.4+Math.sqrt(batchI)*0.38);
        var rearYaw=camYawNow();
        spawnX=player.x+Math.sin(rearYaw)*2.4+
          Math.sin(ang)*rad;
        spawnZ=player.z+Math.cos(rearYaw)*2.4+
          Math.cos(ang)*rad;
      }
      spawnShikigami(batchI===0,{
        angle:ang,radius:rad,x:spawnX,z:spawnZ,
        quiet:batchI>0,
        batchTotal:batch.total,deferUI:true,
        burst:batch.total>60?
          (batchI===0?6:0):null});
      if(sliceStart&&spawned<slice&&
         performance.now()-sliceStart>4)break;
    }
    if(spawned)updateWeaponUI();
  }
  if(!_shikiInit){
    _shikiInit=true;
    if(!_shikiList.length)spawnShikigami(true);
  }
  var time=game.elapsed||0;
  var yaw=camYawNow();
  var count=_shikiList.length;
  var order=shikiOrder();
  var spiritSpeedMul=heroSpeedMul();
  /* one pass over the ghosts per frame, shared by the
     whole army: who is inside the order's seek radius
     (guard: 12m of her; attack: every living ghost on
     the map). On attack the same pass builds a 20m
     spatial hash of the ghosts and a short list of
     the least-claimed ones, so a pick reads its own
     neighbourhood plus the ghosts nobody has taken
     yet instead of rescanning the whole map for
     every body. The old code rescanned every ghost,
     and every shikigami, for every shikigami. */
  var attacking=_shikiOrder==="attack";
  if(attacking&&shikiFocus){
    let n=0;
    for(const g of shikiFocus)if(!g.dead)shikiFocus[n++]=g;
    shikiFocus.length=n;
    if(!n)shikiFocus=null;
  }
  var guarding=_shikiOrder==="guard";
  const guard=guarding?guardSlots(yaw,time):null;
  var wandering=_shikiOrder==="wander";
  var candG=[],candD=[];
  var ghostHash=new Map();
  for(var gi=0;gi<challenge.ghosts.length;gi++){
    var gg=challenge.ghosts[gi];
    if(gg.dead)continue;
    var gd=dist2d(gg.x,gg.z,player.x,player.z);
    if(gd<=order.seekR){candG.push(gg);candD.push(gd);}
    var gkey=(Math.floor(gg.x/20)+64)*256+
      (Math.floor(gg.z/20)+64);
    var gcell=ghostHash.get(gkey);
    if(!gcell){gcell=[];ghostHash.set(gkey,gcell);}
    gcell.push(gg);
  }
  /* the dispersion pool: the 48 least-claimed ghosts,
     refreshed each frame. A pick that only looked at
     its neighbourhood would stack the whole army on
     the nearest streets; this list is how a body at
     her feet learns about an unclaimed ghost across
     the map. Claims move during the frame, so the
     list is a hint and the score reads live claims. */
  refreshShikiSharedKnowledge(time,candG,ghostHash);
  var lowClaim=null;
  if(attacking&&!shikiFocus&&candG.length>64)
    lowClaim=candG.slice().sort(function(a,b){
      return (a._shikiClaim||0)-(b._shikiClaim||0);
    }).slice(0,48);
  /* separation hash (1.2m cells) and the coarse hash
     (8m cells) enemy attacks pick their one target
     from; claim counts live on the ghosts themselves
     (setShikiTarget), so picking never rescans the
     army. At ten thousand the rebuild itself is the
     cost, so it runs on a stride and separation
     reads positions a few frames old, which nobody
     can see in a crowd that size. */
  var shikiHash=_shikiSepHash;
  var hashStride=count>4000?4:(count>1500?2:1);
  var hashFresh=(game.frameNo%hashStride)===0||count<400;
  if(hashFresh){
    shikiHashClear(shikiHash);
    for(var hi=0;hi<count;hi++){
      var hs=_shikiList[hi];
      hs._dPlayer=dist2d(hs.x,hs.z,player.x,player.z);
      /* only bodies that wear a shape separate from
         each other; ten thousand lights overlapping
         is a brighter light, not a physics problem */
      if(hs.detail<3||count<=400)
        shikiHashPush(shikiHash,
          (Math.floor(hs.x/1.2)+512)*2048+
            (Math.floor(hs.z/1.2)+512),hs);
    }
    rebuildShikiNearGrid();
  }
  _shikiLodT-=dt;
  if(_shikiLodT<=0&&hashFresh){
    _shikiLodT=count>2000?1.0:0.35;refreshShikiLOD();}
  /* target picks are budgeted a frame, the rest wait a
     frame or two, staggered, instead of landing as one
     frozen lump when a crowd crosses the seek radius.
     The budget scales with the army (a pick is one scan
     of the shared candidate list), so the rear ranks
     of a hundred are not starved by the front. */
  var pickBudget=Math.max(8,Math.ceil(count/48));
  /* A* routes for the army share the ghosts' nav grid, on
     their own token budget: near, shaped bodies first (the
     spend test below), far lights only from surplus, so a
     huge army never pays a pathfinding lump in one frame.
     Bodies that cannot spend yet still slide along walls
     and retry; nobody presses a wall forever. */
  updateShikigami._pathTokens=Math.min(8,
    (updateShikigami._pathTokens||0)+
    dt*(count<=60?30:count<=600?18:10));
  /* strike sounds are capped per tenth of a second: a
     thousand jaws landing together is one roar, not
     a thousand voices */
  if(time-_shikiSfxT>0.12){_shikiSfxT=time;_shikiSfxN=0;}
  /* the eye the view fade measures from: her head,
     looking where the camera is turning to */
  var viewPitch=player.pitch||0;
  var viewFx=-Math.sin(yaw)*Math.cos(viewPitch);
  var viewFy=Math.sin(viewPitch);
  var viewFz=-Math.cos(yaw)*Math.cos(viewPitch);
  var viewY=(player.camH||1.62)+(player.groundH||0);
  var shikiUiDirty=false;
  for(var idx=count-1;idx>=0;idx--){
    var sh=_shikiList[idx];
    if(!sh)continue;
    var dPlayer=sh._dPlayer||0;
    /* the far ranks move on a stepped clock that
       stretches with the army, dt multiplied to
       match: at light distance nobody can tell, and
       cooldowns, strikes and damage all keep their
       real rate because sdt carries the skipped
       time. The nearest ranks always run full rate. */
    var sdt=dt;
    if(count>40&&sh.detail>=2){
      var stride=sh.detail>=3?
        (count>4000?8:(count>1500?4:(count>400?2:2))):
        (count>4000?4:2);
      if(((game.frameNo+sh.id)%stride))continue;
      sdt=dt*stride;
    }
    /* no lifespan: a body stays until it falls or the
       ceiling returns it. Its life tracks her level
       as she grows. */
    sh.maxHp=shikiLife(null,sh.form);
    sh.hp=Math.min(sh.hp,sh.maxHp);
    if(sh.grp)sh.grp.visible=!player.hiddenMode;
    sh.cd-=sdt;
    if(sh.healCd>0)sh.healCd-=sdt;
    if(sh.dashCd>0)sh.dashCd-=sdt;
    if(sh.dashT>0)sh.dashT-=sdt;
    if(sh.fxT>0)sh.fxT-=sdt;
    if(sh.atkT>0)sh.atkT-=sdt;
    sh.hurtFlash=Math.max(0,sh.hurtFlash-sdt*3);
    /* the leash, by order: on guard a chase ends once
       the ghost is past 16m from her, or the body
       itself has strayed past 24m. On attack both
       radii are infinite, so only death ends a chase. */
    if(sh.target&&sh.target.dead)sh.pickT=0;
    if(sh.target&&(sh.target.dead||
       dist2d(sh.target.x,sh.target.z,player.x,player.z)>
         order.leashR||dPlayer>order.returnR||
       ((guarding||wandering)&&
        dist2d(sh.target.x,sh.target.z,sh.x,sh.z)>
          shikiCfg(sh.form).range+6)))
      setShikiTarget(sh,null);
    /* pick a target. Guard reads the short candidate
       list inside 12m of her, near her and near this
       body both counting. Attack reads a bounded
       pool — the nearest ghosts from the spatial
       hash, ring by ring around this body, plus the
       least-claimed ghosts anywhere — and scores by
       distance to this body plus 14m for every body
       already claimed on that ghost, uncapped. The
       uncapped claim term is the dispersion: while
       an unclaimed ghost exists anywhere, no ghost
       collects much past (its distance advantage)/14
       claims, so ten thousand bodies spread over the
       whole map instead of stacking on the nearest
       street; a lone boss still collects everyone
       eventually, because then there is no pool but
       her. */
    sh.pickT-=sdt;
    if(sh.pickT<=0){
      if(pickBudget<=0){
        sh.pickT=.04+((sh.id*37+game.frameNo)%11)*.008;
      }else{
        pickBudget--;
        var best=null,bs=Infinity,bestClaim=0,bestDist=0;
        if(guarding||wandering){
          /* strike only what is already inside this
             body's own attack range; never chase */
          var effRange=shikiCfg(sh.form).range;
          var nearPool=shikiGhostsNear(sh.x,sh.z,
            effRange,ghostHash,160);
          for(var ni=0;ni<nearPool.length;ni++){
            var ng=nearPool[ni];
            if(ng.dead)continue;
            if(W.mapRuntime&&Math.abs(
               groundHeightAt(sh.x,sh.z)-
               groundHeightAt(ng.x,ng.z))>3.2)continue;
            var nClaim=ng._shikiClaim||0;
            if(sh.target===ng)nClaim--;
            var nd=dist2d(sh.x,sh.z,ng.x,ng.z);
            var nScore=nd+7*Math.min(Math.max(0,nClaim),3)+
              (hasLOS(sh.x,sh.z,ng.x,ng.z)?0:50);
            if(nScore<bs){bs=nScore;best=ng;
              bestClaim=nClaim;bestDist=nd;}
          }
        }else if(attacking){
          var pool;
          if(shikiFocus){
            pool=shikiFocus;
          }else if(candG.length<=96){
            pool=candG;
          }else{
            pool=[];
            var stamp=(updateShikigami._pickStamp=
              (updateShikigami._pickStamp||0)+1);
            var pcx=Math.floor(sh.x/20),
              pcz=Math.floor(sh.z/20);
            for(var ring=0;ring<=40&&pool.length<64;
                ring++){
              for(var ox=-ring;ox<=ring;ox++)
                for(var oz=-ring;oz<=ring;oz++){
                  if(Math.max(Math.abs(ox),
                    Math.abs(oz))!==ring)continue;
                  var cell2=ghostHash.get(
                    (pcx+ox+64)*256+(pcz+oz+64));
                  if(!cell2)continue;
                  for(var ci2=0;ci2<cell2.length;ci2++){
                    var cg=cell2[ci2];
                    if(cg._pickStamp===stamp)continue;
                    cg._pickStamp=stamp;pool.push(cg);
                  }
                }
            }
            if(lowClaim)for(var li2=0;li2<lowClaim.length;
                li2++){
              var lg=lowClaim[li2];
              if(lg._pickStamp!==stamp&&!lg.dead){
                lg._pickStamp=stamp;pool.push(lg);}
            }
            if(sh.target&&!sh.target.dead&&
               sh.target._pickStamp!==stamp)
              pool.push(sh.target);
          }
          for(var pi=0;pi<pool.length;pi++){
            var pg2=pool[pi];
            if(pg2.dead)continue;
            if(pg2===sh.navBanG&&time<(sh.navBanUntil||0))
              continue;
            if(W.mapRuntime&&Math.abs(
               groundHeightAt(sh.x,sh.z)-
               groundHeightAt(pg2.x,pg2.z))>3.2)continue;
            var claimed=pg2._shikiClaim||0;
            if(sh.target===pg2)claimed--;
            var pd2=dist2d(sh.x,sh.z,pg2.x,pg2.z);
            var score=shikiRoleScore(sh,pg2,
              pd2+14*Math.max(0,claimed));
            if(score<bs){bs=score;best=pg2;
              bestClaim=claimed;bestDist=pd2;}
          }
        }else{
          for(var pi3=0;pi3<candG.length;pi3++){
            var pg3=candG[pi3];
            if(pg3===sh.navBanG&&time<(sh.navBanUntil||0))
              continue;
            if(W.mapRuntime&&Math.abs(
               groundHeightAt(sh.x,sh.z)-
               groundHeightAt(pg3.x,pg3.z))>3.2)continue;
            var claimed3=pg3._shikiClaim||0;
            if(sh.target===pg3)claimed3--;
            var pd3=dist2d(sh.x,sh.z,pg3.x,pg3.z);
            var score3=shikiRoleScore(sh,pg3,
              candD[pi3]*0.5+pd3*0.5+
              7*Math.min(Math.max(0,claimed3),3));
            if(score3<bs){bs=score3;best=pg3;
              bestClaim=claimed3;bestDist=pd3;}
          }
        }
        setShikiTarget(sh,best);
        sh.claimRank=Math.max(0,bestClaim);
        /* a body still travelling to a far ghost does
           not need to re-pick every second; the pick
           budget is spent where the fighting is */
        sh.pickT=best?
          (bestDist>25?2.2+((sh.id*37)%10)*0.18:
            0.3+Math.min(0.5,count*0.004)+
            ((sh.id*37)%10)*0.02):
          0.5+((sh.id*37)%10)*0.05;
      }
    }
    var cfg=shikiCfg(sh.form);
    var tx,tz,stand=cfg.stand;
    /* latecomers to a crowded melee ring wider instead
       of standing inside each other; ranged ranks take
       a lateral offset instead of a wider ring */
    if(_shikiOrder==="normal"&&
       (cfg.role==="front"||cfg.role==="flank"))
      stand+=Math.min(2.25,
        Math.floor((sh.claimRank||0)/8)*0.75);
    sh.standNow=stand;
    /* the fox follows the wounded: reselection is
       staggered and reads the shared wounded list */
    if(sh.form==="fox"&&attacking)sh.healTarget=null;
    if(sh.form==="fox"&&!attacking){
      var ht=sh.healTarget;
      if(ht&&(ht.gone||ht.hp<=0||ht.hp>=ht.maxHp))
        sh.healTarget=ht=null;
      if(!ht&&((game.frameNo+sh.id)%8)===0){
        var hBest=null,hScore=Infinity;
        for(var wi=0;wi<_shikiWounded.length;wi++){
          var wsh=_shikiWounded[wi];
          if(wsh===sh||wsh.gone||wsh.hp<=0)continue;
          if(_shikiOrder==="guard"&&
             dist2d(wsh.x,wsh.z,player.x,player.z)>22)
            continue;
          if(_shikiOrder==="normal"&&
             dist2d(wsh.x,wsh.z,player.x,player.z)>40)
            continue;
          if(wandering&&
             dist2d(wsh.x,wsh.z,sh.x,sh.z)>cfg.range)
            continue;
          var wScore=dist2d(sh.x,sh.z,wsh.x,wsh.z)+
            (wsh.hp/wsh.maxHp)*18;
          if(wScore<hScore){hScore=wScore;hBest=wsh;}
        }
        sh.healTarget=hBest;
      }
    }
    if(sh.form==="fox"&&sh.healTarget&&!guarding&&!wandering&&!attacking){
      /* behind the wounded ally, on the player's side */
      var ha=sh.healTarget;
      var hdx=player.x-ha.x,hdz=player.z-ha.z;
      var hd=Math.sqrt(hdx*hdx+hdz*hdz)||1;
      tx=ha.x+hdx/hd*2.8+(-hdz/hd)*((sh.id%5)-2)*0.8;
      tz=ha.z+hdz/hd*2.8+(hdx/hd)*((sh.id%5)-2)*0.8;
    }else if(sh.target&&!guarding&&!wandering){
      sh.orbitA+=sdt*(shikiIsSerpent(sh.form)?0.85:
        sh.form==="crow"?0.5:0.14)*sh.orbitDir;
      var slotA=sh.orbitA+idx*2.399;
      var tdx=sh.x-sh.target.x,tdz=sh.z-sh.target.z;
      var tDist=Math.sqrt(tdx*tdx+tdz*tdz)||0.001;
      if(sh.form==="knight"){
        /* between the enemy and the player, shoulder to
           shoulder with the other knights on this enemy */
        var kdx=player.x-sh.target.x,kdz=player.z-sh.target.z;
        var kd2=Math.sqrt(kdx*kdx+kdz*kdz)||1;
        var sideOff=((sh.claimRank||0)%5-2)*0.95;
        tx=sh.target.x+kdx/kd2*stand+(-kdz/kd2)*sideOff;
        tz=sh.target.z+kdz/kd2*stand+(kdx/kd2)*sideOff;
      }else if(sh.form==="oni"){
        /* into the densest ground around the target */
        var ccx=sh.target._clusterX!=null?
          sh.target._clusterX:sh.target.x;
        var ccz=sh.target._clusterZ!=null?
          sh.target._clusterZ:sh.target.z;
        var cOff=Math.min(3,1.2+(sh.claimRank||0)*0.35);
        tx=ccx+Math.sin(slotA)*cOff;
        tz=ccz+Math.cos(slotA)*cOff;
      }else if(sh.form==="tiger"){
        /* around the side and behind: the back is where
           the 1.5x bite lives */
        var tfx=Math.sin(sh.target.ry||0);
        var tfz=Math.cos(sh.target.ry||0);
        var backA=Math.atan2(-tfx,-tfz)+
          ((sh.claimRank||0)%7-3)*0.24;
        tx=sh.target.x+Math.sin(backA)*stand;
        tz=sh.target.z+Math.cos(backA)*stand;
      }else if(cfg.role==="rear"||cfg.role==="mid"){
        /* hold the firing distance: back away when the
           enemy closes, approach only past the range.
           On guard the ring shrinks inside her leash. */
        var effStand=stand;
        if(tDist>=(cfg.minStand||6)&&tDist<=cfg.range-2&&
           (((game.frameNo+sh.id)%6)!==0||
            hasLOS(sh.x,sh.z,sh.target.x,sh.target.z))){
          var strafe=sh.form==="crow"?0.55:0.22;
          tx=sh.x+(-tdz/tDist)*strafe*sh.orbitDir;
          tz=sh.z+(tdx/tDist)*strafe*sh.orbitDir;
        }else{
          var lat=((sh.claimRank||0)%5-2)*1.3;
          tx=sh.target.x+tdx/tDist*effStand+(-tdz/tDist)*lat;
          tz=sh.target.z+tdz/tDist*effStand+(tdx/tDist)*lat;
        }
      }else{
        tx=sh.target.x+Math.sin(slotA)*stand;
        tz=sh.target.z+Math.cos(slotA)*stand;
      }
    }else if(wandering){
      /* its own route across the whole map: a fresh
         destination per body, away from her, never
         rerouted by a ghost (strikes happen in range,
         on the way past) */
      sh.wanderT=(sh.wanderT||0)-sdt;
      if(sh.wanderX==null||sh.wanderT<=0||
         dist2d(sh.x,sh.z,sh.wanderX,sh.wanderZ)<2.5){
        var bound=Math.max(20,mapHalf()-6);
        var wx=sh.x,wz=sh.z;
        for(var wt=0;wt<14;wt++){
          var wa=Math.random()*Math.PI*2+sh.id*2.399;
          var wr=bound*Math.sqrt(Math.random());
          wx=Math.cos(wa)*wr;wz=Math.sin(wa)*wr;
          if(!W.mapRuntime){
            wx=clamp(wx,-bound,bound);
            wz=clamp(wz,-bound,bound);
          }
          if(dist2d(wx,wz,player.x,player.z)<18)continue;
          if(dist2d(wx,wz,sh.x,sh.z)<25&&wt<10)continue;
          if(pointBlocked(wx,wz,0.6,true))continue;
          if(W.mapRuntime&&Math.abs(
             groundHeightAt(wx,wz)-
             groundHeightAt(sh.x,sh.z))>4.5&&wt<10)continue;
          break;
        }
        sh.wanderX=wx;sh.wanderZ=wz;
        sh.wanderT=40+((sh.id*37)%20);
      }
      tx=sh.wanderX;tz=sh.wanderZ;
    }else if(_shikiOrder==="attack"){
      /* nothing left alive to hunt: come back and
         patrol a wide ring around her, rear ranks
         wider, until a ghost returns somewhere */
      var patA=time*0.12*sh.orbitDir+idx*2.399+sh.id;
      var patR=10+(idx%5)*2.5+
        Math.min(40,Math.floor(idx/250)*2.5)+
        (cfg.role==="rear"?5:cfg.role==="mid"?2.5:
         cfg.role==="flank"?1.5:0);
      tx=player.x+Math.sin(patA)*patR;
      tz=player.z+Math.cos(patA)*patR;
    }else if(guarding){
      const dir=shikiGuardSlot(guard,idx,count);
      const r=dir?Math.min(dir.radius,4.5+(Math.floor(idx/16)%5)*.7+(cfg.role==="rear"?.7:0)):0;
      tx=guard.x+(dir?.dx||0)*r;tz=guard.z+(dir?.dz||0)*r;
    }else{
      /* normal idle formation, layered by role: front
         ranks nearest her back, rear ranks widest */
      var slot=shikiFormationSlot(idx);
      var formA=yaw+slot.off+
        Math.sin(time*0.3+sh.id*1.7)*0.05;
      var formR=Math.max(1.6,slot.r+
        (cfg.role==="rear"?3.2:cfg.role==="mid"?1.6:
         cfg.role==="flank"?0.8:-0.4));
      tx=player.x+Math.sin(formA)*formR;
      tz=player.z+Math.cos(formA)*formR;
    }
    if(sh.target&&!guarding&&!wandering&&!sh.healTarget){
      const enemy=sh.target,d=dist2d(sh.x,sh.z,enemy.x,enemy.z);
      if(time>=(sh.sightAt||0)){
        sh.sightAt=time+.2+(sh.id%7)*.025;
        const blocked=d<=cfg.range+4&&!hasLOS(sh.x,sh.z,enemy.x,enemy.z);
        sh.coverBlocked=blocked;
        const badSlot=dist2d(tx,tz,enemy.x,enemy.z)>cfg.range||
          pointBlocked(tx,tz,NAV_PAD,true);
        const approach=blocked||badSlot;
        if(approach!==sh.seekOpening){sh.navPath=null;sh.navT=0;}
        sh.seekOpening=approach;
      }
      if(sh.seekOpening){
        const hold=d<=cfg.range*.9&&!sh.coverBlocked;
        tx=hold?sh.x:enemy.x;tz=hold?sh.z:enemy.z;
      }
    }
    /* no standing in her face: a slot that lands in
       the first couple of metres in front of her,
       near the centre of the view, is shifted out to
       her side instead. Passing through the front on
       the way somewhere is the view fade's business;
       parking there is this one's. */
    var slotFx=-Math.sin(yaw),slotFz=-Math.cos(yaw);
    var slotRx=Math.cos(yaw),slotRz=-Math.sin(yaw);
    var slotRelX=tx-player.x,slotRelZ=tz-player.z;
    var slotF=slotRelX*slotFx+slotRelZ*slotFz;
    var slotS=slotRelX*slotRx+slotRelZ*slotRz;
    if(!guarding&&!sh.seekOpening&&slotF>0.25&&slotF<2.8&&Math.abs(slotS)<1.7){
      slotS=(slotS<0?-1:slotS>0?1:sh.orbitDir)*1.7;
      slotF=Math.min(slotF,0.7);
      tx=player.x+slotFx*slotF+slotRx*slotS;
      tz=player.z+slotFz*slotF+slotRz*slotS;
    }
    /* left far behind (a respawn, an area jump), the
       spirit slips back to her side; ordinary distance
       is closed by running, faster the further it is.
       A body hunting on attack is never yanked back:
       being across the map is the order working. */
    if(dPlayer>(count>1000?140:85)&&
       !wandering&&!(attacking&&sh.target)){
      sh.x=player.x+rand(-1.5,1.5);
      sh.z=player.z+rand(-1.5,1.5);
      placeShikiNearHero(sh,yaw);sh.trail.length=0;resetShikiRoute(sh);
      spawnHitBurst(sh.x,1.3,sh.z,18);
      dPlayer=dist2d(sh.x,sh.z,player.x,player.z);
    }
    /* the pounce: dog and tiger cross the last metres
       in one short dash, ground kicked up behind them,
       instead of being faster than her all the time */
    if(cfg.dashR&&sh.target&&!guarding&&!wandering&&
       sh.dashT<=0&&sh.dashCd<=0&&sh.cd<=0.3){
      var dashD=dist2d(sh.x,sh.z,sh.target.x,sh.target.z);
      if(dashD>cfg.range*0.9&&dashD<=cfg.dashR&&
         hasLOS(sh.x,sh.z,sh.target.x,sh.target.z)){
        sh.dashT=cfg.dashTime;
        sh.dashCd=cfg.interval+0.45;
        sh.faceYaw=Math.atan2(sh.target.x-sh.x,
          sh.target.z-sh.z);
        if(dPlayer<40)spawnHitBurst(sh.x,0.25,sh.z,7);
      }
    }
    if(sh.dashT>0&&sh.target){
      tx=sh.target.x;tz=sh.target.z;
      if(sh.fxT<=0&&sh.detail<2){
        sh.fxT=0.055;
        spawnShikiFx("after",{x:sh.x,y1:0.75,z:sh.z,
          dur:0.32,radius:0.85,opacity:0.4,
          color:SHIKI_GLOW[sh.form]});
      }
    }
    /* the knight's shield comes up while an enemy is
       inside the taunt ring */
    sh.guardPose=(sh.form==="knight"&&sh.target&&
      dist2d(sh.x,sh.z,sh.target.x,sh.target.z)<=
        cfg.tauntR)?1:Math.max(0,(sh.guardPose||0)-sdt*2);
    if(sh.guardPose>0.6&&sh.detail<3){
      sh.shieldT=(sh.shieldT||0)-sdt;
      if(sh.shieldT<=0){
        sh.shieldT=0.55;
        spawnShikiFx("shield",{sh:sh,x:sh.x,z:sh.z,
          dur:0.5,opacity:0.34,color:0x7fd4ff});
      }
    }
    /* route around walls, like the ghosts do: when the
       straight line to the goal is blocked, follow an A*
       route over the shared nav grid (challengeFindPath,
       which already falls back to the nearest reachable
       ground when the goal itself cannot be reached).
       Applies to every order — a chase, a wander
       destination, the guard formation, a heal slot — so
       no body stands grinding on a wall or a trench lip
       while its goal sits on the other side. Direct
       steering is kept whenever the way is actually
       clear, and the pounce dash stays a straight line. */
    var goalDist=dist2d(sh.x,sh.z,tx,tz);
    var steerX=tx,steerZ=tz,navFinal=true;
    sh.navT=(sh.navT||0)-sdt;
    /* pinned check: wanting to move and not moving means
       the wall won this round; force a fresh route, and
       if even A* cannot get closer, drop the goal (a new
       wander destination, or another ghost for a while)
       instead of pressing forever */
    sh.navStuckT=(sh.navStuckT||0)+sdt;
    if(sh.navStuckT>1.1){
      var navMoved=sh.navStuckX==null?0:
        dist2d(sh.x,sh.z,sh.navStuckX,sh.navStuckZ);
      if(goalDist>.35&&navMoved<0.35&&
         sh.dashT<=0&&(sh.rootUntil||0)<=time){
        sh.navPath=null;sh.navT=0;sh.navUrgent=true;
      }
      sh.navStuckT=0;sh.navStuckX=sh.x;sh.navStuckZ=sh.z;
    }
    if(sh.dashT>0||goalDist<.2||(goalDist<1.4&&!sh.navPath&&!sh.navUrgent)){
      sh.navPath=null;sh.navUrgent=false;
    }else{
      var navStale=!sh.navPath||sh.navI>=sh.navPath.length||
        dist2d(sh.navTx||0,sh.navTz||0,tx,tz)>
          (wandering?6:sh.target?10:12);
      /* a stale route is dropped only once the repath
         throttle allows a fresh decision; until then the
         old route still leads roughly the right way */
      if(navStale&&sh.navPath&&sh.navT<=0)sh.navPath=null;
      if(sh.navPath){
        while(sh.navI<sh.navPath.length){
          var nwp=sh.navPath[sh.navI];
          var nwd=dist2d(sh.x,sh.z,nwp.x,nwp.z);
          if(nwd<.2&&sh.navI+1===sh.navPath.length){sh.navI++;continue;}
          if(nwd<.32&&sh.navI+1<sh.navPath.length){
            const next=sh.navPath[sh.navI+1];
            if(shikiPathClear(sh.x,sh.z,next.x,next.z)){sh.navI++;continue;}
            if(nwd<.05){sh.navPath=null;sh.navT=0;sh.navUrgent=true;}
            break;
          }
          if(sh.navI+1<sh.navPath.length&&nwd<7&&
             ((game.frameNo+sh.id)%4)===0&&
             shikiPathClear(sh.x,sh.z,
               sh.navPath[sh.navI+1].x,
               sh.navPath[sh.navI+1].z)){sh.navI++;continue;}
          break;
        }
        if(!sh.navPath){steerX=sh.x;steerZ=sh.z;}else if(sh.navI>=sh.navPath.length){
          /* route walked out. If its last point fell well
             short of the goal it was routed to, that was
             the nearest reachable ground, not the goal:
             give the goal up rather than press on. If it
             did reach the routed goal, the goal simply
             moved since — re-decide below as usual. */
          var navEnd=sh.navPath[sh.navPath.length-1];
          var navShort=dist2d(navEnd.x,navEnd.z,
            sh.navTx||0,sh.navTz||0)>4;
          sh.navPath=null;
          if(navShort&&goalDist>6){
            if(wandering){sh.wanderX=null;sh.wanderT=0;}
            else if(sh.target){
              sh.navBanG=sh.target;
              sh.navBanUntil=time+6;
              setShikiTarget(sh,null);sh.pickT=0;
            }
            sh.navT=Math.max(sh.navT,0.8);
          }else sh.navT=0;
        }else{
          steerX=sh.navPath[sh.navI].x;
          steerZ=sh.navPath[sh.navI].z;
          navFinal=sh.navI>=sh.navPath.length-1;
          /* the goal came into the open while routing:
             cut straight to it */
          if(goalDist<26&&((game.frameNo+sh.id)%6)===0&&
             shikiPathClear(sh.x,sh.z,tx,tz)&&
             !pointBlocked(tx,tz,0.4,true)){
            sh.navPath=null;steerX=tx;steerZ=tz;
            navFinal=true;
          }
        }
      }
      if(!sh.navPath&&sh.navT<=0){
        /* decide direct vs route, throttled per body.
           A clear straight line needs no route; a blocked
           one spends an A* token (near bodies first, far
           lights only from surplus — they skip the wall
           test in a huge army anyway and cannot pin). */
        var navDirect=goalDist<70&&
          shikiPathClear(sh.x,sh.z,tx,tz)&&
          !pointBlocked(tx,tz,0.4,true);
        if(navDirect){
          /* re-check rarely for the far ranks: the
             straight line rarely closes, and the pinned
             check above catches it when it does */
          sh.navT=(sh.detail>=3||count>600?2.5:
            count>120?1.2:0.35)+((sh.id*37)%10)*0.05;
          sh.navUrgent=false;
        }else{
          var navPri=sh.navUrgent||sh.detail<2||
            dPlayer<70||count<=120;
          var navRoute=shikiRoute(sh,tx,tz,time,updateShikigami._pathTokens>=1&&
             (navPri||updateShikigami._pathTokens>=3));
          if(navRoute!==undefined){
            sh.navUrgent=false;
            if(navRoute&&navRoute.length){
              sh.navPath=navRoute;sh.navI=0;
              sh.navTx=tx;sh.navTz=tz;
              sh.navT=wandering?2.5:sh.target?0.9:1.2;
              steerX=navRoute[0].x;steerZ=navRoute[0].z;
              navFinal=navRoute.length<2;
            }else{
              /* already as close as the ground allows */
              sh.navT=1.2;
              if(wandering){sh.wanderX=null;sh.wanderT=0;}
              else if(sh.target){
                sh.navBanG=sh.target;
                sh.navBanUntil=time+6;
                setShikiTarget(sh,null);sh.pickT=0;
              }
            }
          }else{
            /* no token yet: slide along the wall this
               frame and ask again almost at once */
            sh.navT=0.12+((sh.id*37)%10)*0.02;
          }
        }
      }
    }
    var dx=steerX-sh.x,dz=steerZ-sh.z;
    var dist=Math.sqrt(dx*dx+dz*dz);
    var maxSpeed=cfg.speed;
    if(sh.dashT>0)maxSpeed=cfg.dashSpeed||maxSpeed;
    maxSpeed*=spiritSpeedMul;
    if(!sh.target&&dPlayer>12&&!wandering)
      maxSpeed*=1+Math.min(1.6,(dPlayer-12)/28);
    else if(sh.target&&goalDist>18&&!guarding&&!wandering)
      /* the long hunt is flown, not walked: up to
         three times the body's speed across the map,
         easing back to the plain rate inside 18m so
         the arrival is a strike, not a flyby */
      maxSpeed*=1.35+Math.min(1.65,(goalDist-18)/90);
    /* ease into the goal, not into every waypoint */
    var wantV=dist>0.05?
      Math.min(maxSpeed,(navFinal?dist:goalDist)*2.6):0;
    var wvx=dist>0.05?dx/dist*wantV:0;
    var wvz=dist>0.05?dz/dist*wantV:0;
    /* and out of her own body and her face: close in
       front, a body is eased sideways out of the
       centre of the view instead of lingering there */
    if(dPlayer<2.1){
      var bodyRelX=sh.x-player.x,bodyRelZ=sh.z-player.z;
      var bodyF=bodyRelX*slotFx+bodyRelZ*slotFz;
      var bodyS=bodyRelX*slotRx+bodyRelZ*slotRz;
      if(bodyF>0.15&&Math.abs(bodyS)<1.25){
        var sidePush=(bodyS<0?-1:bodyS>0?1:sh.orbitDir)*
          (1.25-Math.abs(bodyS))*2.4;
        wvx+=slotRx*sidePush;wvz+=slotRz*sidePush;
      }
      if(dPlayer>0.01&&dPlayer<1.3&&goalDist<2){
        wvx+=bodyRelX/dPlayer*(1.3-dPlayer)*3.4;
        wvz+=bodyRelZ/dPlayer*(1.3-dPlayer)*3.4;
      }
    }
    /* keep out of each other's bodies, neighbours only;
       in a large army the mid and far ranks separate on
       alternate frames, which nobody can see */
    var cellX=Math.floor(sh.x/1.2),cellZ=Math.floor(sh.z/1.2);
    var sepChecked=(count>400&&sh.detail>=3)?99:
      (count>40&&sh.detail>=1&&
      ((game.frameNo+sh.id)%2))?99:0;
    for(var sx2=-1;sx2<=1&&sepChecked<10;sx2++)
      for(var sz2=-1;sz2<=1&&sepChecked<10;sz2++){
        var cell=shikiHash.get(
          (cellX+sx2+512)*2048+(cellZ+sz2+512));
        if(!cell)continue;
        for(var oi=0;oi<cell.length&&sepChecked<10;oi++){
          var o=cell[oi];
          if(o===sh)continue;
          sepChecked++;
          var sx=sh.x-o.x,sz=sh.z-o.z;
          var sd2=Math.sqrt(sx*sx+sz*sz);
          if(sd2>0.01&&sd2<1.15){
            wvx+=sx/sd2*(1.15-sd2)*2.4;
            wvz+=sz/sd2*(1.15-sd2)*2.4;
          }
        }
      }
    if((sh.rootUntil||0)>time){wvx=wvz=0;sh.vx=sh.vz=0;}
    var ease=1-Math.exp(-4.5*sdt);
    sh.vx+=(wvx-sh.vx)*ease;
    sh.vz+=(wvz-sh.vz)*ease;
    var prevX=sh.x,prevZ=sh.z;
    if(!navFinal&&dist<Math.max(.5,Math.hypot(sh.vx,sh.vz)*sdt)&&
       (sh.rootUntil||0)<=time&&dist<=maxSpeed*sdt){
      sh.x=steerX;sh.z=steerZ;sh.vx=sh.vz=0;
    }else{sh.x+=sh.vx*sdt;sh.z+=sh.vz*sdt;}
    if(W.mapRuntime){sh.x=clamp(sh.x,-mapHalf()+1,mapHalf()-1);sh.z=clamp(sh.z,-mapHalf()+1,mapHalf()-1);}
    /* Every rank slides along walls, including invisible ranks. */
    {
      if(!shikiCanMove(prevX,prevZ,sh.x,sh.z)){
        if(sh.z!==prevZ&&shikiCanMove(prevX,prevZ,prevX,sh.z)){
          sh.x=prevX;sh.vx=0;
        }else if(sh.x!==prevX&&shikiCanMove(prevX,prevZ,sh.x,prevZ)){
          sh.z=prevZ;sh.vz=0;
        }else{
          sh.x=prevX;sh.z=prevZ;sh.vx=0;sh.vz=0;
          if(!sh.navPath&&!sh.navUrgent&&goalDist>.35){
            sh.navUrgent=true;sh.navT=0;sh.dashT=0;
          }
        }
      }
    }
    sh.speedNow=Math.sqrt(sh.vx*sh.vx+sh.vz*sh.vz);
    /* facing: the prey when close, the run otherwise */
    var wantYaw=sh.faceYaw;
    if(sh.target&&dist2d(sh.target.x,sh.target.z,sh.x,sh.z)<6)
      wantYaw=Math.atan2(sh.target.x-sh.x,sh.target.z-sh.z);
    else if(sh.speedNow>0.4)
      wantYaw=Math.atan2(sh.vx,sh.vz);
    var dyaw=wantYaw-sh.faceYaw;
    while(dyaw>Math.PI)dyaw-=Math.PI*2;
    while(dyaw<-Math.PI)dyaw+=Math.PI*2;
    sh.faceYaw+=dyaw*(1-Math.exp(-7*sdt));
    /* strike by role: wind up, then the hit lands with
       the blade, teeth, beam, feather or shockwave at
       the form's own hit delay. Intervals and per-hit
       shares come from SHIKI_CFG; the base attack
       formula itself is untouched. */
    if(sh.form==="fox"&&!attacking&&sh.healCd<=0&&
       sh.atkT<=0&&!sh.pending){
      var healTargets=[];
      for(var hwi=0;hwi<_shikiWounded.length&&
          healTargets.length<cfg.healCount;hwi++){
        var hw=_shikiWounded[hwi];
        if(hw===sh||hw.gone||hw.hp<=0||hw.hp>=hw.maxHp)
          continue;
        if((hw._foxHealUntil||0)>time)continue;
        if(dist2d(sh.x,sh.z,hw.x,hw.z)<=cfg.range)
          healTargets.push(hw);
      }
      if(healTargets.length){
        sh.healCd=cfg.healInterval;
        sh.atkDur=0.6;sh.atkT=0.6;
        sh.faceYaw=Math.atan2(healTargets[0].x-sh.x,
          healTargets[0].z-sh.z);
        sh.pending={kind:"heal",t:0.3,targets:healTargets};
        spawnShikiFx("charge",{sh:sh,x:sh.x,z:sh.z,
          dur:0.3,radius:0.8,opacity:0.75,color:0x9fe8a8});
      }else sh.healCd=0.35;
    }
    if(sh.target&&sh.cd<=0&&sh.atkT<=0&&!sh.pending){
      var atkD=dist2d(sh.x,sh.z,sh.target.x,sh.target.z);
      var mainG=sh.target,canFire=false;
      if(sh.form==="oni"){
        if(atkD<=cfg.areaR)canFire=true;
        else{
          var nearOni=shikiGhostsNear(sh.x,sh.z,
            cfg.areaR,ghostHash,160);
          if(nearOni.length){
            nearOni.sort(function(a,b){
              return (b._shikiDensity||1)-
                (a._shikiDensity||1);});
            mainG=nearOni[0];canFire=true;
          }
        }
        if(canFire&&!hasLOS(sh.x,sh.z,mainG.x,mainG.z))
          canFire=false;
      }else if(atkD<=cfg.range){
        canFire=hasLOS(sh.x,sh.z,sh.target.x,sh.target.z);
        if(canFire&&sh.form==="fox"&&!attacking){
          /* foxfire only when no wounded ally in support
             range is waiting for the heal (on attack the
             fox fights like everyone else) */
          for(var fwi=0;fwi<_shikiWounded.length;fwi++){
            var fw=_shikiWounded[fwi];
            if(fw!==sh&&!fw.gone&&fw.hp>0&&
               fw.hp<fw.maxHp&&
               dist2d(sh.x,sh.z,fw.x,fw.z)<=cfg.range){
              canFire=false;break;
            }
          }
        }
      }
      if(!canFire&&(cfg.role==="rear"||cfg.role==="mid"||
          sh.form==="oni")&&atkD<=cfg.range+4)
        sh.cd=Math.max(sh.cd,0.22);
      if(canFire){
        sh.cd=cfg.interval;
        sh.atkDur=cfg.windup;sh.atkT=cfg.windup;
        sh.swingSide*=-1;
        var adx=mainG.x-sh.x,adz=mainG.z-sh.z;
        var ad=Math.sqrt(adx*adx+adz*adz)||1;
        sh.faceYaw=Math.atan2(adx,adz);
        sh.pending={kind:"attack",g:mainG,t:cfg.hitDelay,
          dirX:adx/ad,dirZ:adz/ad};
        if(sh.form==="dragon"){
          spawnShikiFx("charge",{sh:sh,x:sh.x,z:sh.z,
            dur:cfg.hitDelay,radius:1.15,opacity:0.95,
            color:0x2fe8c8});
        }else if(sh.form==="crow"){
          spawnShikiFx("feather",{x1:sh.x,y1:2.0,z1:sh.z,
            x2:mainG.x,y2:1.25,z2:mainG.z,target:mainG,
            dur:cfg.hitDelay,arc:0.35,opacity:0.95,
            color:0x241a38,spin:sh.id});
        }else if(sh.form==="fox"){
          spawnShikiFx("orb",{x1:sh.x,y1:1.0,z1:sh.z,
            x2:mainG.x,y2:1.25,z2:mainG.z,target:mainG,
            dur:cfg.hitDelay,arc:0.5,radius:0.55,
            opacity:0.9,color:0xffb03a});
        }
      }
    }
    if(sh.pending){
      sh.pending.t-=sdt;
      if(sh.pending.t<=0){
        var pend=sh.pending;sh.pending=null;
        var sfxOk=_shikiSfxN<5;
        var vol=clamp(1.05-dPlayer/20,0.12,0.6);
        var pan=relPan(sh.x,sh.z)*0.7;
        if(pend.kind==="heal"){
          var healed=0;
          for(var hi2=0;hi2<pend.targets.length;hi2++){
            var ht2=pend.targets[hi2];
            if(!ht2||ht2.gone||ht2.hp<=0||
               ht2.hp>=ht2.maxHp)continue;
            if((ht2._foxHealUntil||0)>time)continue;
            ht2._foxHealUntil=time+cfg.healInterval;
            ht2.hp=Math.min(ht2.maxHp,
              ht2.hp+ht2.maxHp*cfg.healFrac);
            healed++;
            spawnShikiFx("orb",{x1:sh.x,y1:1.0,z1:sh.z,
              x2:ht2.x,y2:1.1,z2:ht2.z,target:ht2,
              dur:0.45,arc:0.7,radius:0.5,opacity:0.9,
              color:0x9fe8a8});
          }
          if(healed&&sfxOk){
            _shikiSfxN++;
            if(!playSfx("magic",vol*0.7,pan,1.5))
              tone(880,1320,0.3,"sine",0.07,0,pan);
          }
        }else{
          var pg=pend.g;
          var baseAtk=shikiAtk();
          if(pg&&!pg.dead&&
             canShikiHit(sh,pg,sh.form==="oni"?
               cfg.areaR:cfg.range)){
            if(sfxOk){
              _shikiSfxN++;
              if(sh.form==="knight"){
                if(!playSfx("slash",vol,pan,rand(0.95,1.1)))
                  playSfx("swish",vol,pan,0.8);
              }else if(sh.form==="oni"){
                if(!playSfx("slam",vol,pan,rand(0.85,1)))
                  playSfx("hit",vol,pan,0.7);
              }else if(sh.form==="dragon"){
                tone(180,1400,0.32,"sawtooth",0.09,0,pan);
                playSfx("breath",vol,pan,1.3);
              }else if(sh.form==="crow"){
                playSfx("swish",vol,pan,rand(1.25,1.45));
                playSfx("hit",vol*0.6,pan,1.15,null,0.02);
              }else if(sh.form==="snake"){
                playSfx("breath",vol,pan,0.8);
                playSfx("hit",vol*0.6,pan,0.75,null,0.02);
              }else{
                if(!playSfx("hit",vol,pan,rand(0.8,0.95)))
                  tone(220,90,0.16,"sawtooth",0.1,0,pan);
                playSfx("slime",vol*0.6,pan,0.85,null,0.02);
              }
            }
            if(sh.form==="dragon"){
              /* the beam: every ghost on the line, walls
                 stop it, five bodies at most */
              var beamEnd=cfg.range;
              for(var bs2=5;bs2<=cfg.range;bs2+=5){
                if(!hasLOS(sh.x,sh.z,
                    sh.x+pend.dirX*bs2,sh.z+pend.dirZ*bs2)){
                  beamEnd=Math.max(2,bs2-5);break;
                }
              }
              var rayCands=shikiGhostsNear(
                sh.x+pend.dirX*cfg.range/2,
                sh.z+pend.dirZ*cfg.range/2,
                cfg.range/2+2,ghostHash,320);
              var rayHits=[];
              for(var ri=0;ri<rayCands.length;ri++){
                var rg=rayCands[ri];
                var rdx=rg.x-sh.x,rdz=rg.z-sh.z;
                var proj=rdx*pend.dirX+rdz*pend.dirZ;
                var perp=Math.abs(rdx*pend.dirZ-
                  rdz*pend.dirX);
                if(proj<0||proj>beamEnd||perp>1.7)continue;
                if(!hasLOS(sh.x,sh.z,rg.x,rg.z))continue;
                rayHits.push({g:rg,proj:proj});
              }
              rayHits.sort(function(a,b){
                return a.proj-b.proj;});
              rayHits=rayHits.slice(0,cfg.pierce);
              var farHit=rayHits.length?
                rayHits[rayHits.length-1].proj:beamEnd;
              spawnShikiFx("beam",{x1:sh.x,y1:2.45,z1:sh.z,
                x2:sh.x+pend.dirX*Math.max(farHit,2),
                y2:1.25,
                z2:sh.z+pend.dirZ*Math.max(farHit,2),
                dur:0.26,radius:0.34,opacity:0.95,
                color:0x2fe8c8});
              spawnShikiFx("beam",{x1:sh.x,y1:2.45,z1:sh.z,
                x2:sh.x+pend.dirX*Math.max(farHit,2),
                y2:1.25,
                z2:sh.z+pend.dirZ*Math.max(farHit,2),
                dur:0.18,radius:0.13,opacity:1,
                color:0xeafff8});
              for(var rhi=0;rhi<rayHits.length;rhi++){
                queueShikiDamage(rayHits[rhi].g,
                  baseAtk*cfg.dmgMul*
                  (rhi===0?1:cfg.pierceMul),sh);

              }
              if(!rayHits.length)
                queueShikiDamage(pg,baseAtk*cfg.dmgMul,sh);
            }else if(sh.form==="oni"){
              var areaCands=shikiGhostsNear(sh.x,sh.z,
                cfg.areaR,ghostHash,256);
              var areaHits=[];
              for(var ai=0;ai<areaCands.length;ai++){
                var ag=areaCands[ai];
                if(hasLOS(sh.x,sh.z,ag.x,ag.z))
                  areaHits.push(ag);
              }
              areaHits.sort(function(a,b){
                if(a===pg)return -1;
                if(b===pg)return 1;
                return dist2d(sh.x,sh.z,a.x,a.z)-
                  dist2d(sh.x,sh.z,b.x,b.z);});
              areaHits=areaHits.slice(0,cfg.areaCount);
              spawnShikiFx("ring",{x:sh.x,z:sh.z,dur:0.5,
                radius:cfg.areaR,opacity:0.75,
                color:0xff7a3c});
              spawnShikiFx("crack",{x:sh.x,z:sh.z,dur:1.1,
                radius:cfg.areaR*0.72,opacity:0.4,
                color:0x1c1210,spin:sh.id*1.7});

              for(var ahi=0;ahi<areaHits.length;ahi++){
                queueShikiDamage(areaHits[ahi],
                  baseAtk*cfg.dmgMul*
                  (ahi===0?1:cfg.areaMul),sh);

              }
            }else if(sh.form==="snake"){
              queueShikiDamage(pg,baseAtk*cfg.dmgMul,sh);
              pg._shikiSlowUntil=time+cfg.slowTime;
              pg._shikiSlowMul=pg.isBoss?
                cfg.bossSlowMul:cfg.slowMul;
              spawnShikiFx("beam",{x1:sh.x,y1:1.15,z1:sh.z,
                x2:pg.x,y2:1.0,z2:pg.z,dur:0.34,
                radius:0.2,opacity:0.8,color:0x51d88a});
              spawnShikiFx("bind",{x:pg.x,z:pg.z,
                target:pg,dur:0.85,radius:1,opacity:0.9,
                color:0x51d88a,spin:sh.id});

            }else if(sh.form==="tiger"){
              var bfx=Math.sin(pg.ry||0),bfz=Math.cos(pg.ry||0);
              var bdx=sh.x-pg.x,bdz=sh.z-pg.z;
              var bd2=Math.sqrt(bdx*bdx+bdz*bdz)||1;
              var back=(bdx*bfx+bdz*bfz)/bd2<-0.35;
              queueShikiDamage(pg,baseAtk*cfg.dmgMul*
                (back?cfg.backMul:1),sh);
              for(var cli=-1;cli<=1;cli++)
                spawnShikiFx("claw",{
                  x:pg.x+bfz*cli*0.34,y1:1.25,
                  z:pg.z-bfx*cli*0.34,dur:0.34,
                  opacity:0.95,color:0xffc9a0,
                  spin:Math.atan2(bdx,bdz)});

            }else{
              queueShikiDamage(pg,baseAtk*cfg.dmgMul,sh);

            }
          }
        }
      }
    }
    /* height and lunge by form: the dragon swims
       high, the snake slithers low with its head
       reared up inside the body, the crow hovers, and
       the quadrupeds leap into the bite */
    if(sh.detail>=3||!sh.body)continue;
    var baseY=0,lunge=shikiLunge(sh);
    sh._fxY=sh.form==="dragon"?2.45:
      sh.form==="crow"?2.0:1.1;
    var fx2=Math.sin(sh.faceYaw),fz2=Math.cos(sh.faceYaw);
    if(sh.form==="dragon"){
      baseY=2.1+Math.sin(time*2.2+idx*1.7)*0.16;
    }else if(sh.form==="snake"){
      baseY=0.42+Math.sin(time*2.6+idx*1.7)*0.05;
    }else if(sh.form==="crow"){
      baseY=1.9+Math.sin(time*3.1+idx*1.7)*0.13;
      if(sh.atkT>0){
        var pc=shikiAtkPhase(sh);
        if(pc>0.36&&pc<0.75)
          baseY-=Math.sin((pc-0.36)/0.39*Math.PI)*0.45;
      }
    }else if(sh.atkT>0&&(sh.form==="dog"||
       sh.form==="fox"||sh.form==="tiger")){
      var pp=shikiAtkPhase(sh);
      if(pp>0.36&&pp<0.75)
        baseY=Math.sin((pp-0.36)/0.39*Math.PI)*
          (sh.form==="dog"?0.55:sh.form==="fox"?0.45:0.35);
    }
    if(sh.grp){
      sh.grp.position.set(sh.x+fx2*lunge,baseY,
        sh.z+fz2*lunge);
      sh.grp.rotation.y=shikiIsSerpent(sh.form)?0:sh.faceYaw;
      sh.shadow.position.set(-fx2*lunge,-baseY+0.03,
        -fz2*lunge);
    }
    /* animation is stepped for the far and the many:
       full detail every frame, mid every second frame
       once the army is large, silhouette every third,
       and a far spirit light does not animate at all.
       Movement and combat above always run. */
    var animStride=sh.detail>=2?3:
      (sh.detail===1&&count>24?2:1);
    var animNow=sh.body&&sh.detail<3&&(animStride===1||
      ((game.frameNo+sh.id)%animStride)===0);
    if(shikiIsSerpent(sh.form)&&animNow){
      var headPos={x:sh.x+fx2*lunge,y:baseY,z:sh.z+fz2*lunge};
      if(!sh.trail.length||
         dist2d(headPos.x,headPos.z,
           sh.trail[0].x,sh.trail[0].z)>0.07)
        sh.trail.unshift(headPos);
      else sh.trail[0]=headPos;
      var total=0;
      for(var ti2=1;ti2<sh.trail.length;ti2++){
        total+=dist2d(sh.trail[ti2].x,sh.trail[ti2].z,
          sh.trail[ti2-1].x,sh.trail[ti2-1].z);
        if(total>6.2){sh.trail.length=ti2+1;break;}
      }
      /* the body is placed against the head's real
         position, lunge included */
      var saveX=sh.x,saveZ=sh.z;
      sh.x=headPos.x;sh.z=headPos.z;
      placeDragonBody(sh,baseY,time);
      sh.x=saveX;sh.z=saveZ;
    }
    if(animNow)animateShiki(sh,dt*animStride,time);
    /* the view fade, measured from her head to the
       body's centre: gone inside 4m, gone inside 8m
       dead ahead (shikiViewFadeTarget). Thinning is
       fast, coming back solid is slower, so turning
       away never pops a body in. The glow, the ground
       shadow and the slash arc go with the body: a
       spirit light at arm's length must not white
       out the screen it stands in. */
    var centreY=baseY+
      (SHIKI_CENTRE_Y[sh.form]==null?1.15:
       SHIKI_CENTRE_Y[sh.form]);
    var cvx=sh.x+fx2*lunge-player.x;
    var cvy=centreY-viewY;
    var cvz=sh.z+fz2*lunge-player.z;
    var cDist=Math.sqrt(cvx*cvx+cvy*cvy+cvz*cvz)||0.001;
    /* a serpent is five metres of body behind its
       head: measure to the nearest stretch of it, or
       the tail crosses the camera at full strength
       while the head is politely far away */
    if(shikiIsSerpent(sh.form)&&cDist<15&&
       sh.trail.length){
      var nearSq=cDist*cDist;
      for(var tri=0;tri<sh.trail.length;tri+=3){
        var tp=sh.trail[tri];
        var tvx=tp.x-player.x,tvy=tp.y-viewY,
          tvz=tp.z-player.z;
        var tSq=tvx*tvx+tvy*tvy+tvz*tvz;
        if(tSq<nearSq){
          nearSq=tSq;cvx=tvx;cvy=tvy;cvz=tvz;}
      }
      cDist=Math.sqrt(nearSq)||0.001;
    }
    var cosAng=(cvx*viewFx+cvy*viewFy+cvz*viewFz)/cDist;
    var fadeTarget=shikiViewFadeTarget(cDist,cosAng);
    var fadeRate=fadeTarget<sh.viewFade?16:5;
    sh.viewFade+=(fadeTarget-sh.viewFade)*
      (1-Math.exp(-fadeRate*sdt));
    if(Math.abs(fadeTarget-sh.viewFade)<0.004)
      sh.viewFade=fadeTarget;
    var bodyOpacity=sh.viewFade;
    if(sh.body)applyShikiFade(sh,bodyOpacity);
    if(sh.glow){
      sh.glow.visible=bodyOpacity>0;
      sh.glow.material.opacity=(0.34+
        Math.sin(time*3.4)*0.07+sh.hurtFlash*0.5)*
        bodyOpacity;
      var glowS=(sh.glowBase||2.3)*
        (sh.detail>=3?1.3:1)*(0.45+0.55*bodyOpacity);
      sh.glow.scale.set(glowS,glowS,1);
    }
    if(sh.shadow)
      sh.shadow.visible=sh.detail<2&&bodyOpacity>0.4;
  }
  /* the summed strikes land now, once per ghost */
  if(_shikiStrikeQueue.size){
    _shikiStrikeQueue.forEach(function(sq){
      if(sq.g&&!sq.g.dead){
        /* a boss cannot die unseen, so a stray fan
           never erases her before the first encounter;
           but an army sent across the map on attack
           is a deliberate encounter, and its strikes
           count as meeting her */
        if(sq.g.isBoss&&attacking)sq.g.bossSeen=true;
        damageChallengeGhost(sq.g,sq.dmg,false,0.8,
          sq.x,sq.z,"shiki");
      }
    });
    _shikiStrikeQueue.clear();
  }
  /* the light cloud: every body past the silhouette
     ranks in one draw. At ten thousand the upload
     itself is the cost, so it refreshes on alternate
     frames; the stepped bodies have not moved far
     in one frame either way. */
  if(count<=3000||(game.frameNo%2)===0)
    updateShikiLights(viewFx,viewFy,viewFz,viewY);
  if(shikiUiDirty||_shikiUiDirty){
    _shikiUiDirty=false;updateWeaponUI();}
}
function clearRain(){
  for(const r of challengeGear.rains||[])r.mesh.visible=false;
  challengeGear.rains=[];
  for(const slot of _bombFxPool||[]){slot.t=0;slot.mesh.visible=slot.glow.visible=false}
}
const rainPool=[];
function launchRain(yaw,power){
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  let distance=22,best=.34;
  for(const g of challenge.ghosts){
    if(g.dead)continue;
    const dx=g.x-player.x,dz=g.z-player.z,d=Math.hypot(dx,dz);
    if(d<2||d>100)continue;
    const score=1-(dx*fx+dz*fz)/d+d*.001;
    if(score<best&&hasLOS(player.x,player.z,g.x,g.z)){distance=d;best=score;yaw=Math.atan2(-dx,-dz)}
  }
  let x=player.x-distance*Math.sin(yaw),z=player.z-distance*Math.cos(yaw);
  if(best===.34){
    while(distance>1&&(!hasLOS(player.x,player.z,x,z)||outsideMap(x,z))){
      distance--;x=player.x+distance*fx;z=player.z+distance*fz;
    }
  }
  let r=rainPool.find(r=>!r.mesh.visible);
  if(!r){
    const geo=new THREE.BufferGeometry();
    const pos=new THREE.BufferAttribute(new Float32Array(64*6),3);
    const col=new THREE.BufferAttribute(new Float32Array(64*6),3);
    geo.setAttribute("position",pos);geo.setAttribute("color",col);
    for(let i=0;i<64;i++){
      col.setXYZ(i*2,1,.91,.62);col.setXYZ(i*2+1,.48,.07,.015);
    }
    const mesh=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    mesh.frustumCulled=false;scene.add(mesh);r={mesh,pos};rainPool.push(r);
  }
  Object.assign(r,{x,z,y:groundHeightAt(x,z),ox:player.x,oz:player.z,oy:groundHeightAt(player.x,player.z)+1.4,
    height:Math.min(14,3+distance*.26),power,t:0,hit:false});
  r.mesh.visible=true;r.mesh.geometry.setDrawRange(0,0);
  (challengeGear.rains??=[]).push(r);
}
function advanceRain(dt){
  const list=challengeGear.rains;
  for(let j=list.length-1;j>=0;j--){
    const r=list[j],t=r.t+=dt;
    if(t>=.8){r.mesh.visible=false;list.splice(j,1);continue}
    const ascent=t<.22,u=Math.min(1,t/.22),top=r.y+r.height;
    const count=ascent?5:64;
    for(let i=0;i<count;i++){
      const a=i*2.39996,radius=Math.sqrt((i+.5)/64)*9;
      const dx=Math.cos(a)*radius,dz=Math.sin(a)*radius;
      const k=clamp((t-.22-(i%7)*.013)/.46,0,1);
      for(let b=0;b<2;b++){
        const v=Math.max(0,k-b*.16),w=Math.max(0,u-b*.36);
        const f=1-(1-v)**3;
        r.pos.setXYZ(i*2+b,
          ascent?r.ox+(r.x-r.ox)*w+dx*.025:r.x+dx*f,
          ascent?r.oy+(top-r.oy)*w:top+Math.sin(v*Math.PI)*2-r.height*v*v,
          ascent?r.oz+(r.z-r.oz)*w+dz*.025:r.z+dz*f);
      }
    }
    r.mesh.geometry.setDrawRange(0,count*2);r.pos.needsUpdate=true;
    r.mesh.material.opacity=Math.min(1,(.8-t)*9);
    if(!r.hit&&t>=.66){
      r.hit=true;spawnHitBurst(r.x,r.y+.4,r.z,16);
      for(const g of challenge.ghosts){
        if(!g.dead&&(g.x-r.x)**2+(g.z-r.z)**2<=81&&hasLOS(r.x,r.z,g.x,g.z))
          damageChallengeGhost(g,r.power,false,1,r.x,r.z,"rain");
      }
    }
  }
}
function shootArrows(){
  const yaw=camYawNow(),pitch=levelAim(yaw,groundHeightAt(player.x,player.z)+player.camH-.08);
  const power=64*hero.level;
  weapon.cd=weapon.rain ? .52 : bowCd();
  weapon.throwT=.14;weapon.shots++;weapon.swingT=weapon.swingDur=.12;
  weapon.volley=(weapon.volley||0)+1;
  challengeNoise(player.x,player.z,32,.55);sndThrow();
  if(weapon.rain)launchRain(yaw,Math.round(power*2.2));
  else{
    const speed=arrowSpeed(),fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    challengeGear.projectiles.push({kind:"arrow",straight:true,power,volley:weapon.volley,
      pierce:1,hitSet:{},bundle:Math.min(arrowCount(),9),life:4,
      x:player.x+fx*.45,y:groundHeightAt(player.x,player.z)+player.camH-.08,z:player.z+fz*.45,
      vx:fx*Math.cos(pitch)*speed,vy:Math.sin(pitch)*speed,vz:fz*Math.cos(pitch)*speed,t:0});
  }
  updateWeaponUI();
}
/* thrown lumps: no clean white spirit orbs any more.
   What the strong ones throw is a wet black lump --
   for still, a flap of her own melted skin torn off
   her hand -- tumbling and dripping as it flies. The
   red boss alone still throws flame, bigger, faster
   and trailing fire. A katana swing through one, or
   an arrow meeting one, cancels it; a wall stops it;
   otherwise move. Speed, damage and hit tests are
   exactly what the orb's were. */
function sndOrbLaunch(pan){
  if(!playSfx("alien",0.3,pan,1.2)){
    tone(1180,420,0.5,"sine",0.05,0,pan);
    noiseSweep(0.4,2400,700,0.035,"bandpass",0,pan,null,3);
  }
}
function sndFlameCharge(g,d,dur){
  /* the warning: a rising roar placed where she stands,
     exactly as long as the fire takes to gather */
  dur=dur||0.92;
  var dest=typeof spatialNode==="function"?
    spatialNode(g.x,g.z):null;
  var vol=clamp(0.22*(1-d/70),0.03,0.2);
  playSfx("monster",Math.min(0.8,vol*3.2),0,0.8,dest);
  noiseSweep(dur,240,1500,vol,"bandpass",0,0,dest,1.6);
  tone(66,132,dur,"sawtooth",vol*0.5,0,0,dest);
}
function sndFlameLaunch(pan){
  playSfx("explosion",0.42,pan,0.7);
  noiseSweep(0.55,1800,320,0.11,"bandpass",0,pan,null,1.4);
  tone(180,60,0.5,"sawtooth",0.06,0,pan);
}
function sndOrbCancel(){
  if(!playSfx("metalring",0.42,0,1.35)){
    tone(1560,2340,0.22,"triangle",0.07);
    noiseSweep(0.16,3600,1200,0.08,"bandpass",0,null,null,2.4);
  }
}
/* tough's slam: the wall topples toward you and the
   ground answers with a ring. Pooled, purely visual;
   the damage was already judged by the ring attack. */
var _slamRings=[];
function spawnSlamRing(x,z,range){
  var slot=null;
  for(var i=0;i<_slamRings.length;i++)
    if(!_slamRings[i].t){slot=_slamRings[i];break;}
  if(!slot){
    if(_slamRings.length>=6)return;
    var m=new THREE.Mesh(
      new THREE.RingGeometry(0.86,1,48),
      new THREE.MeshBasicMaterial({color:0xcbb99a,
        transparent:true,opacity:0,side:THREE.DoubleSide,
        depthWrite:false}));
    m.rotation.x=-Math.PI/2;m.renderOrder=4;
    m.visible=false;scene.add(m);
    slot={mesh:m,t:0,max:0.55,range:4.6};
    _slamRings.push(slot);}
  slot.t=slot.max;slot.range=range;
  slot.mesh.position.set(x,groundHeightAt(x,z)+0.09,z);
  slot.mesh.visible=true;
}
function updateSlamRings(dt){
  for(var i=0;i<_slamRings.length;i++){
    var r=_slamRings[i];
    if(!r.t)continue;
    r.t-=dt;
    var k=1-Math.max(0,r.t)/r.max;
    var rad=0.5+k*r.range;
    r.mesh.scale.set(rad,rad,1);
    r.mesh.material.opacity=0.55*(1-k)*(1-k);
    if(r.t<=0){r.t=0;r.mesh.visible=false;}}
}
/* screamer's front attack: she thrashes and the flies
   she carries burst forward in a cone. Pooled points,
   purely visual; the fan judgement already happened. */
var _flyBursts=[];
function spawnFlyBurst(g,range){
  var slot=null;
  for(var i=0;i<_flyBursts.length;i++)
    if(!_flyBursts[i].t){slot=_flyBursts[i];break;}
  if(!slot){
    if(_flyBursts.length>=6)return;
    var n=90;
    var pos=new Float32Array(n*3);
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",
      new THREE.BufferAttribute(pos,3));
    var pts=new THREE.Points(geo,
      new THREE.PointsMaterial({color:0x14100c,size:0.09,
        transparent:true,opacity:0.9,depthWrite:false}));
    pts.visible=false;pts.frustumCulled=false;
    scene.add(pts);
    slot={pts:pts,pos:pos,vel:new Float32Array(n*3),
      n:n,t:0,max:0.7};
    _flyBursts.push(slot);}
  var fx=Math.sin(g.ry),fz=Math.cos(g.ry);
  var gy=groundHeightAt(g.x,g.z);
  for(var j=0;j<slot.n;j++){
    var spread=(Math.random()-0.5)*1.05;
    var ca=Math.cos(spread),sa=Math.sin(spread);
    var dx=fx*ca+fz*sa,dz=fz*ca-fx*sa;
    var sp=range*(1.15+Math.random()*0.9);
    slot.pos[j*3]=g.x+fx*0.6+(Math.random()-0.5)*0.8;
    slot.pos[j*3+1]=gy+0.7+Math.random()*1.5;
    slot.pos[j*3+2]=g.z+fz*0.6+(Math.random()-0.5)*0.8;
    slot.vel[j*3]=dx*sp;
    slot.vel[j*3+1]=0.6+Math.random()*1.6;
    slot.vel[j*3+2]=dz*sp;}
  slot.pts.geometry.attributes.position.needsUpdate=true;
  slot.t=slot.max;
  slot.pts.material.opacity=0.9;
  slot.pts.visible=true;
}
function updateFlyBursts(dt){
  for(var i=0;i<_flyBursts.length;i++){
    var b=_flyBursts[i];
    if(!b.t)continue;
    b.t-=dt;
    for(var j=0;j<b.n;j++){
      /* jitter like live flies, not ballistic dust */
      b.vel[j*3]+=(Math.random()-0.5)*14*dt;
      b.vel[j*3+1]+=(Math.random()-0.42)*10*dt;
      b.vel[j*3+2]+=(Math.random()-0.5)*14*dt;
      var drag=Math.exp(-2.2*dt);
      b.vel[j*3]*=drag;b.vel[j*3+1]*=drag;
      b.vel[j*3+2]*=drag;
      b.pos[j*3]+=b.vel[j*3]*dt;
      b.pos[j*3+1]+=b.vel[j*3+1]*dt;
      b.pos[j*3+2]+=b.vel[j*3+2]*dt;}
    b.pts.geometry.attributes.position.needsUpdate=true;
    b.pts.material.opacity=0.9*
      Math.max(0,b.t)/b.max;
    if(b.t<=0){b.t=0;b.pts.visible=false;}}
}
var _orbGeo=null,_lumpMats=null;
function launchOrb(g,targetSh,def){
  if(challengeGear.orbs.length>=24)return;
  if(!_orbGeo)_orbGeo=new THREE.SphereGeometry(0.3,14,12);
  var flame=!!g.isBoss;
  var enraged=flame&&bossEnraged(g);
  var col=flame?0xff5a1e:0x9fd8ff;
  var mesh=new THREE.Group();
  var core;
  if(flame){
    core=new THREE.Mesh(_orbGeo,
      new THREE.MeshBasicMaterial({color:0xffd27a}));
  }else{
    /* the lump itself: one squashed black mass with
       smaller wet lumps stuck to it, raw skin tones
       showing where it tore. No glow, no additive
       white -- it reads by silhouette and drip. */
    if(!_lumpMats)_lumpMats=[
      new THREE.MeshLambertMaterial(
        {color:0x17110d,emissive:0x0a0503}),
      new THREE.MeshLambertMaterial(
        {color:0x3a2a20,emissive:0x140a06}),
      new THREE.MeshLambertMaterial(
        {color:0x6e4f3c,emissive:0x1c0d07})];
    core=new THREE.Group();
    var mainLump=new THREE.Mesh(_orbGeo,_lumpMats[0]);
    mainLump.scale.set(1.25,0.82,1.05);
    core.add(mainLump);
    var lumpBits=[[0.24,0.14,0.1,0.62,1],
      [-0.26,-0.08,0.14,0.52,2],[0.05,-0.24,-0.16,0.58,1],
      [-0.1,0.22,-0.12,0.44,2],[0.3,-0.16,-0.05,0.4,0]];
    for(var bi=0;bi<lumpBits.length;bi++){
      var bb=lumpBits[bi];
      var bit=new THREE.Mesh(_orbGeo,_lumpMats[bb[4]]);
      bit.position.set(bb[0],bb[1],bb[2]);
      bit.scale.set(bb[3]*1.3,bb[3]*0.75,bb[3]);
      bit.rotation.set(bi*1.3,bi*2.1,bi*0.7);
      core.add(bit);}
    /* a torn flap trailing off the lump, still's own
       skin, stretched thin by the throw */
    var flap=new THREE.Mesh(_orbGeo,_lumpMats[2]);
    flap.position.set(-0.34,0.18,-0.05);
    flap.scale.set(1.15,0.22,0.55);
    flap.rotation.z=0.7;
    core.add(flap);
  }
  var pulseBase=flame?(enraged?2.25:1.9):1;
  if(flame)core.scale.set(pulseBase,pulseBase,pulseBase);
  mesh.add(core);
  var glow=new THREE.Sprite(new THREE.SpriteMaterial({
    map:softDotTexture(),color:flame?col:0x241812,
    transparent:true,
    opacity:flame?0.9:0.5,depthWrite:false,
    blending:flame?THREE.AdditiveBlending:
      THREE.NormalBlending}));
  var glowS=flame?(enraged?6.2:5.2):1.5;
  glow.scale.set(glowS,glowS,1);mesh.add(glow);
  var trail=[];
  if(!flame){
    /* drips shed behind the lump, dark and wet */
    for(var di=0;di<4;di++){
      var dsp=new THREE.Sprite(new THREE.SpriteMaterial({
        map:softDotTexture(),color:0x1c130d,
        transparent:true,opacity:0.55-di*0.1,
        depthWrite:false}));
      var ds=0.85-di*0.16;
      dsp.scale.set(ds,ds*1.25,1);
      scene.add(dsp);trail.push(dsp);}
  }
  if(flame){
    /* a tail of fire that lags behind the head, so the
       shot reads as flame in flight, not a glowing ball */
    for(var ti=0;ti<5;ti++){
      var tsp=new THREE.Sprite(new THREE.SpriteMaterial({
        map:softDotTexture(),
        color:ti<2?0xff7a26:0xc23a12,transparent:true,
        opacity:0.55-ti*0.09,depthWrite:false,
        blending:THREE.AdditiveBlending}));
      var ts=3.6-ti*0.55;
      tsp.scale.set(ts,ts*0.82,1);
      scene.add(tsp);trail.push(tsp);
    }
  }
  var fx2=Math.sin(g.ry),fz2=Math.cos(g.ry);
  var sx=g.x+fx2*(flame?1.1:0),
    sy=groundHeightAt(g.x,g.z)+(flame?2.5:1.55)*(g.scaleY||1),
    sz=g.z+fz2*(flame?1.1:0);
  /* aimed where the one named target is when it
     leaves her hands, with a little lead: keep moving
     and it passes through the place they were. It
     can only ever hurt that body — no splash, and
     nobody standing in its path takes it instead. */
  var aimX=targetSh?targetSh.x:player.x;
  var aimZ=targetSh?targetSh.z:player.z;
  var aimVx=targetSh?(targetSh.vx||0):player.velX;
  var aimVz=targetSh?(targetSh.vz||0):player.velZ;
  var tx=aimX+aimVx*(flame?0.22:0.35),
    ty=groundHeightAt(aimX,aimZ)+1.25,
    tz=aimZ+aimVz*(flame?0.22:0.35);
  var dx=tx-sx,dy=ty-sy,dz=tz-sz;
  var d=Math.sqrt(dx*dx+dy*dy+dz*dz)||1;
  var speed=((flame?10.5:7.4)+
    (challenge.campHeat||0)*0.5)*(enraged?1.15:1);
  mesh.position.set(sx,sy,sz);scene.add(mesh);
  trail.forEach(function(tsp){tsp.position.set(sx,sy,sz);});
  challengeGear.orbs.push({x:sx,y:sy,z:sz,
    vx:dx/d*speed,vy:dy/d*speed,vz:dz/d*speed,
    mesh:mesh,core:core,glow:glow,trail:trail,
    flame:flame,t:0,life:7,pulseBase:pulseBase,
    dmg:Math.max(8,Math.round((g.atkValue||18)*
      (flame?(enraged?1.35:1):
       (def&&attackKindOf(g)==="still")?def.dmg:0.85))),
    from:g,targetSh:targetSh||null});
  challenge.orbsLaunched=(challenge.orbsLaunched||0)+1;
  if(flame)challenge.flamesLaunched=
    (challenge.flamesLaunched||0)+1;
  if(flame)sndFlameLaunch(spatialMix(g.x,g.z).pan);
  else sndOrbLaunch(spatialMix(g.x,g.z).pan);
  spawnHitBurst(sx,sy,sz,flame?18:10);
}
function killOrb(i,cancelled){
  var o=challengeGear.orbs[i];
  if(!o)return;
  spawnHitBurst(o.x,o.y,o.z,cancelled?34:14);
  if(cancelled){
    ensureAimMarkers();
    shockMaxR=2.6;shockT=0.34;shockWaves=1;
    shockMesh.position.set(o.x,Math.max(0.12,o.y-0.9),o.z);
    shockMesh.rotation.z=camYawNow()+Math.PI/2;
    shockMesh.visible=true;
    game.fovPulse=Math.max(game.fovPulse||0,0.45);
  }
  if(cancelled){sndOrbCancel();
    challenge.orbsCancelled=(challenge.orbsCancelled||0)+1;}
  if(o.mesh.parent)o.mesh.parent.remove(o.mesh);
  (o.trail||[]).forEach(function(tsp){
    if(tsp.parent)tsp.parent.remove(tsp);});
  challengeGear.orbs.splice(i,1);
}
function updateOrbs(dt){
  updateSlamRings(dt);
  updateFlyBursts(dt);
  var orbs=challengeGear.orbs;
  for(var i=orbs.length-1;i>=0;i--){
    var o=orbs[i];
    if(!o)continue; /* hero respawn cleared them mid-loop */
    o.t+=dt;
    o.x+=o.vx*dt;o.y+=o.vy*dt;o.z+=o.vz*dt;
    o.mesh.position.set(o.x,o.y,o.z);
    var pulse=(o.pulseBase||(o.flame?1.9:1))*
      (1+Math.sin(o.t*16)*0.18);
    if(o.flame)o.core.scale.set(pulse,pulse,pulse);
    else{
      /* the lump tumbles and squashes as it flies */
      o.core.rotation.x+=dt*7.3;
      o.core.rotation.z+=dt*5.1;
      var sq=1+Math.sin(o.t*13)*0.14;
      o.core.scale.set(sq,2-sq>0?1/Math.sqrt(sq):1,1);
    }
    if(o.trail&&o.trail.length){
      var px=o.x,py2=o.y,pz=o.z;
      o.trail.forEach(function(tsp,ti){
        var k=1-Math.exp(-(14-ti*2)*dt);
        tsp.position.x+=(px-tsp.position.x)*k;
        tsp.position.y+=(py2+dt*1.2-tsp.position.y)*k;
        tsp.position.z+=(pz-tsp.position.z)*k;
        px=tsp.position.x;py2=tsp.position.y;
        pz=tsp.position.z;
      });
    }
    /* only the named body can be hit: the hero for
       flame, the one shikigami for a thrown orb */
    var oSh=o.targetSh;
    var oTx=oSh?oSh.x:player.x,oTz=oSh?oSh.z:player.z;
    var pd=dist2d(o.x,o.z,oTx,oTz);
    var py=groundHeightAt(oTx,oTz)+1.25;
    if(game.mode==="playing"&&pd<(o.flame?1.15:0.9)&&
       Math.abs(o.y-py)<(o.flame?1.8:1.5)&&
       (oSh?(!oSh.gone&&oSh.hp>0):!player.hiddenMode)){
      var src=o.from;
      killOrb(i,false);
      if(oSh){
        damageShikigami(oSh,o.dmg);
      }else if(src&&!src.dead){
        var keep=src.atkValue;
        src.atkValue=o.dmg;
        challengeDamagePlayer(src,"orb");
        src.atkValue=keep;
      }
      continue;
    }
    if(o.t>o.life||o.y<groundHeightAt(o.x,o.z)+0.15||
       (o.t>0.15&&pointBlocked(o.x,o.z,0.15,false)&&
        o.y<groundHeightAt(o.x,o.z)+3.4)){
      killOrb(i,false);
    }
  }
}
/* the boss wears fire: a mantle of flame sprites around
   her hem and shoulders, and during the warning the fire
   gathers into one growing ball over her raised hands,
   lit by its own light. One reusable group, hidden with
   the boss. */
var bossFlameFx=null;
function ensureBossFlameFx(){
  if(bossFlameFx)return bossFlameFx;
  var grp=new THREE.Group();
  var mantle=[];
  for(var i=0;i<6;i++){
    var sp=new THREE.Sprite(new THREE.SpriteMaterial({
      map:softDotTexture(),
      color:i%3===0?0xff7a26:0xc23a12,transparent:true,
      opacity:0.4,depthWrite:false,
      blending:THREE.AdditiveBlending}));
    grp.add(sp);mantle.push(sp);
  }
  var charge=new THREE.Sprite(new THREE.SpriteMaterial({
    map:softDotTexture(),color:0xff8a30,transparent:true,
    opacity:0,depthWrite:false,
    blending:THREE.AdditiveBlending}));
  grp.add(charge);
  var chargeCore=new THREE.Sprite(new THREE.SpriteMaterial({
    map:softDotTexture(),color:0xffe2a0,transparent:true,
    opacity:0,depthWrite:false,
    blending:THREE.AdditiveBlending}));
  grp.add(chargeCore);
  var light=new THREE.PointLight(0xff5a1e,0,26,1.8);
  grp.add(light);
  /* the red pillar: where she is, readable across the
     whole area over the roofs and through the fog, so
     "the boss is not here" can never be said again.
     It fades as you close in, where she herself is
     unmistakable */
  var pillarMat=new THREE.MeshBasicMaterial({color:0xff2410,
    transparent:true,opacity:0.15,depthWrite:false,
    depthTest:false,fog:false,side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending});
  var pillar=new THREE.Mesh(
    new THREE.CylinderGeometry(1.15,1.7,64,14,1,true),
    pillarMat);
  pillar.renderOrder=40;grp.add(pillar);
  var pillarCore=new THREE.Mesh(
    new THREE.CylinderGeometry(0.42,0.7,64,10,1,true),
    pillarMat.clone());
  pillarCore.material.opacity=0.3;
  pillarCore.renderOrder=41;grp.add(pillarCore);
  var pillarRing=new THREE.Mesh(
    new THREE.TorusGeometry(2.6,0.09,8,40),
    pillarMat.clone());
  pillarRing.material.opacity=0.55;
  pillarRing.rotation.x=Math.PI/2;
  pillarRing.renderOrder=40;grp.add(pillarRing);
  grp.visible=false;scene.add(grp);
  bossFlameFx={grp:grp,mantle:mantle,charge:charge,
    chargeCore:chargeCore,light:light,pillar:pillar,
    pillarCore:pillarCore,pillarRing:pillarRing};
  return bossFlameFx;
}
function updateBossFlameFx(dt){
  var fx=ensureBossFlameFx();
  var boss=challenge.active?challenge.boss:null;
  if(!boss||boss.dead||
     dist2d(boss.x,boss.z,player.x,player.z)>135){
    fx.grp.visible=false;return;
  }
  fx.grp.visible=true;
  var t=game.elapsed||0;
  var gy=groundHeightAt(boss.x,boss.z);
  if(fx.pillar){
    var bd=dist2d(boss.x,boss.z,player.x,player.z);
    var pk=clamp((bd-9)/26,0.12,1)*
      (0.85+Math.sin(t*2.6)*0.15);
    fx.pillar.position.set(boss.x,gy+32,boss.z);
    fx.pillar.material.opacity=0.15*pk;
    fx.pillarCore.position.set(boss.x,gy+32,boss.z);
    fx.pillarCore.material.opacity=0.3*pk;
    fx.pillarRing.position.set(boss.x,gy+0.22,boss.z);
    fx.pillarRing.material.opacity=0.55*pk;
    var prs=1+Math.sin(t*2.6)*0.09;
    fx.pillarRing.scale.set(prs,prs,1);
  }
  var charging=boss.flameChargeT>0;
  var chargeK=charging?clamp(1-boss.flameChargeT/
    (boss.flameChargeMax||0.92),0,1):0;
  var enr=bossEnraged(boss);
  var farBoss=dist2d(boss.x,boss.z,player.x,player.z)>90&&
    boss.flameChargeT<=0;
  fx.mantle.forEach(function(sp,i){
    sp.visible=!farBoss;
    if(farBoss)return;
    var a=t*(0.7+i*0.13)+i/6*Math.PI*2;
    var r=(1.9+Math.sin(t*2.3+i*1.7)*0.45)*(boss.scaleX||2)/2;
    var h=0.5+((i*37)%5)/5*4.4+
      Math.sin(t*3.1+i*2.1)*0.4;
    sp.position.set(boss.x+Math.cos(a)*r,gy+h,
      boss.z+Math.sin(a)*r);
    var s=(3.6+Math.sin(t*4.3+i*2.7)*0.9)*
      (1+chargeK*0.5)*(enr?1.25:1);
    sp.scale.set(s,s*1.7,1);
    sp.material.opacity=0.56+(enr?0.22:0)+chargeK*0.3+
      Math.sin(t*5+i)*0.08;
  });
  var fx2=Math.sin(boss.ry),fz2=Math.cos(boss.ry);
  var cx=boss.x+fx2*1.1,cz=boss.z+fz2*1.1;
  var cy=gy+2.5*(boss.scaleY||2.15);
  fx.charge.position.set(cx,cy,cz);
  fx.chargeCore.position.set(cx,cy,cz);
  var cs=0.6+chargeK*4.6;
  fx.charge.scale.set(cs,cs,1);
  fx.chargeCore.scale.set(cs*0.45,cs*0.45,1);
  fx.charge.material.opacity=chargeK*0.9;
  fx.chargeCore.material.opacity=chargeK;
  fx.light.position.set(cx,cy,cz);
  fx.light.visible=!farBoss;
  fx.light.intensity=farBoss?0:(charging?4+chargeK*40:(enr?12:7));
}
/* ---- gear update, reset, cleanup ---- */
var _nearGhostsScratch=[];
function arrowArc(t){return t>=1?0:t*(1-t)*1.4}
function updateChallengeGear(dt){
  if(!challenge.active){
    if(bossFlameFx)bossFlameFx.grp.visible=false;
    return;
  }
  if(!(dt>0))return;
  dt=Math.min(dt,0.1);
  updateOrbs(dt);
  updateShikigami(dt);
  updateBossFlameFx(dt);
  if(challengeGear.rains?.length)advanceRain(dt);
  /* thrown weapons. Ghosts are hashed into 4m cells
     once, so a projectile tests only its own
     neighbourhood instead of every ghost in the area:
     thousands of talismans against a crowd stays cheap
     at any level. Numeric keys and a reused scratch
     list, because at that count string keys and a
     fresh array per substep are the cost. */
  if(challengeGear.projectiles.length)prepareProjectileGrid();
  /* full ghost scans for talisman retargeting are
     budgeted a frame however large the swarm: the
     rest fly on and search a frame later */
  var ofudaScanBudget=6;
  for(var pi=challengeGear.projectiles.length-1;pi>=0;pi--){
    var p=challengeGear.projectiles[pi];
    p.t+=dt;
    if(p.kind==="shell"){
      if(advanceShell(p,dt)){challengeGear.projectiles.splice(pi,1);detonateShell(p)}
      continue;
    }
    // A shallow arc returns to the aim line, even over a long shot.
    if(p.kind==="arrow"&&!p.straight){
      const slope=(arrowArc(p.t)-arrowArc(p.t-dt))/dt;
      p.vy+=slope-(p.arcV||0);p.arcV=slope;
    }
    if(p.kind==="ofuda"){
      if(!p.targetRef||p.targetRef.dead||p.hitSet[p.targetRef.index]){
        p.targetRef=null;
        p.retargetT-=dt;
        if(p.retargetT<=0&&ofudaScanBudget>0){
          ofudaScanBudget--;p.retargetT=.16;
          const inv=1/(Math.hypot(p.vx,p.vy,p.vz)||1),vs=p.volleyState;
          let score=Infinity;
          for(const enemy of challenge.ghosts){
            if(enemy.dead||p.hitSet[enemy.index]||(vs.assign.get(enemy)||0)>=vs.assignCap)continue;
            const value=paperScore(p.x,p.y,p.z,p.vx*inv,p.vy*inv,p.vz*inv,enemy);
            if(value<score){score=value;p.targetRef=enemy}
          }
          if(p.targetRef){
            var room2=vs.assignCap-(vs.assign.get(p.targetRef)||0);
            if(p.bundle>room2){
              var surplus=Object.assign({},p);
              surplus.bundle=p.bundle-room2;
              surplus.targetRef=null;surplus.retargetT=0.05;
              surplus.hitSet=Object.assign({},p.hitSet);
              challengeGear.projectiles.push(surplus);
              p.bundle=room2;
            }
            vs.assign.set(p.targetRef,(vs.assign.get(p.targetRef)||0)+p.bundle);
          }
        }
      }
      steerPaper(p,dt);
      p.flight+=dt*Math.hypot(p.vx,p.vy,p.vz);
    }
    /* arrow speed grows linearly with level, so the
       substeps grow with it: at most 0.9m a substep,
       inside a body's 2.1m hit width, so even a
       Lv10000 arrow cannot tunnel through her; the
       48-substep ceiling bounds the frame cost */
    var steps=clamp(Math.ceil(
      Math.sqrt(p.vx*p.vx+p.vz*p.vz)*dt/0.9),1,48),
      dead=false;
    for(var st=0;st<steps&&!dead;st++){
      const px=p.x,py=p.y,pz=p.z,dx=p.vx*dt/steps,dy=p.vy*dt/steps,dz=p.vz*dt/steps;
      let wall=projectileWallT(px,py,pz,dx,dy,dz),orbIndex=-1;
      const core=window.ToukokuCombat;
      for(let oi=challengeGear.orbs.length-1;oi>=0;oi--){
        const ob=challengeGear.orbs[oi],radius=ob.flame?1.5:.95,high=ob.flame?1.7:1.1;
        const t=core?core.cylinder(px,py,pz,dx,dy,dz,ob.x,ob.y,ob.z,radius,high):Infinity;
        if(t<wall){wall=t;orbIndex=oi;}
      }
      const end=Math.min(1,wall);
      p.x=px+dx*end;p.y=py+dy*end;p.z=pz+dz*end;
      const nearGhosts=collectProjectileHits(px,py,pz,dx,dy,dz,wall,p.hitSet);
      for(var gi=0;gi<nearGhosts.length;gi++){
        var g=nearGhosts[gi];if(g.dead)continue;
        p.x=px+dx*g._projectileT;p.y=py+dy*g._projectileT;p.z=pz+dz*g._projectileT;
        p.hitSet[g.index]=1;
        if(p.kind==="bullet"||p.kind==="shuriken"||
       p.kind==="ofuda"){
          var hitDmg=(p.dmg||1)*(p.bundle||1);
          if(p.volleyState||p.kind==="ofuda"){
            /* one volley, one body: at most the
               volley's cap, however many of the
               fan converge on her. A bundled sheaf
               sums its projectiles under the same
               cap. The accounting lives
               on the volley, so volleys overlapping in
               the air cap separately. */
            var vs3=p.volleyState;
            if(vs3){
              var dealt=vs3.dmg.get(g)||0;
              hitDmg=Math.min(hitDmg,
                Math.max(0,(p.volleyCap||hitDmg)-dealt));
              vs3.dmg.set(g,dealt+hitDmg);
            }else{
              if(g.ofudaVolley!==p.volley){
                g.ofudaVolley=p.volley;g.ofudaVolleyDmg=0;}
              hitDmg=Math.min(hitDmg,
                Math.max(0,(p.volleyCap||hitDmg)-
                  (g.ofudaVolleyDmg||0)));
              g.ofudaVolleyDmg=
                (g.ofudaVolleyDmg||0)+hitDmg;
            }
            if(hitDmg<=0){
              /* she has taken all this volley can give
                 her: a talisman or a shuriken passes
                 through and keeps its pierce for the
                 crowd behind; a bullet simply stops */
              if(p.kind==="bullet"){dead=true;break;}
              if(p.targetRef===g)p.targetRef=null;
              p.retargetT=Math.min(p.retargetT||0,0.05);
              continue;
            }
          }
          if(hitDmg>0){
            damageChallengeGhost(g,hitDmg,false,0.7,
              p.x-p.vx*0.05,p.z-p.vz*0.05,
              p.kind==="ofuda"?"ofuda":"projectile",p.kind,p.volley,p.x,p.y,p.z);
          }
          p.pierce--;
          if(p.pierce<=0){dead=true;break;}
          continue;
        }
        if(g.arrowVolley!==p.volley){
          g.arrowVolley=p.volley;g.arrowHits=0;
          g.arrowVolleyDmg=0;}
        /* same body, same volley: each further arrow
           counts for less (1, 0.71, 0.58, ...) and the
           volley's total on her is capped, so even all
           99 arrows landing point-blank cannot melt a
           boss. No piercing: the arrow stops here even
           when the cap has already been reached. A drawn
           shot scales both the arrows and the cap. */
        var volleyCap=p.power||bowVolleyCap()*(p.dmgMul||1);
        if(g.arrowVolleyDmg<volleyCap){
          /* a bundled sheaf sums its arrows at full
             value: against the crowd the volley is
             worth 8 x level however it is bundled, so
             9999 arrows are about 80000 of crowd
             damage in 170 sheaves. Against one body
             the decay counts sheaves, not arrows (the
             first sheaf full, then 0.71, 0.58, ...),
             and the per-enemy cap still binds, so the
             single-body line stays linear too instead
             of decaying away as the count grows. */
          var sheaf=p.bundle||1;
          var hitMul=bowHitMul(g.arrowHits);
          var rawDmg=p.power||bowAtk()*sheaf*hitMul;
          var arrowDmg=Math.min(
            volleyCap-g.arrowVolleyDmg,
            Math.max(1,Math.round(rawDmg*(p.dmgMul||1))));
          g.arrowHits+=1;
          g.arrowVolleyDmg+=arrowDmg;
          damageChallengeGhost(g,arrowDmg,false,1.1*hitMul,
            p.x-p.vx*0.05,p.z-p.vz*0.05,"projectile","arrow",p.volley,p.x,p.y,p.z);
        }
        p.pierce--;
        if(p.pierce<=0){dead=true;break;}
      }
      if(!dead){p.x=px+dx*end;p.y=py+dy*end;p.z=pz+dz*end;if(wall<=1){if(orbIndex>=0)killOrb(orbIndex,true);dead=true;}}
    }
    if(dead||outsideMap(p.x,p.z,-3)||p.y<=groundHeightAt(p.x,p.z)+0.1||
       p.t>(p.life||2.8))
      challengeGear.projectiles.splice(pi,1);
  }
  /* the town drops supplies on its own, somewhere reachable,
     so healing comes back even without kills */
  challengeGear.supplyTimer-=dt;
  if(challengeGear.supplyTimer<=0){
    challengeGear.supplyTimer=rand(55,82);
    var type="heal";
    for(var st=0;st<24;st++){
      var a=rand(0,Math.PI*2),d=rand(24,52);
      var sb=challengeBound();
      var sx=clamp(player.x+Math.cos(a)*d,-sb,sb);
      var sz=clamp(player.z+Math.sin(a)*d,-sb,sb);
      if(pointBlocked(sx,sz,0.8,false))continue;
      spawnSupplyDrop(sx,sz,type);
      break;
    }
  }
}
function resetChallengeGear(){
  clearChallengeGear();
  challengeGear.supplyTimer=rand(48,70);
  challengeGear.stats={};

  updateWeaponUI();
}
function clearOrbs(){
  (challengeGear.orbs||[]).forEach(function(o){
    if(o.mesh&&o.mesh.parent)o.mesh.parent.remove(o.mesh);
    (o.trail||[]).forEach(function(tsp){
      if(tsp.parent)tsp.parent.remove(tsp);});});
  if(challengeGear.orbs)challengeGear.orbs.length=0;
}
function clearChallengeGear(){
  resetCombatFeedback();weapon.hitT=0;weapon.contactT=0;weapon._contactAttack=null;
  clearRain();if(bladeEchoes)bladeEchoes.length=0;
  clearRetinue();
  for(const w of bladeWaves||[]){w.live=w.root.visible=false;w.hit.clear()}
  eraseArt();
  if(hunt){hunt.rootUntil=0;hunt.nextArt=game.elapsed+4}
  for(const g of challenge.ghosts||[])if(g.teleSlot){hideTelegraph(g);g.atkPhase=0}
  clearOrbs();
  challengeGear.projectiles=[];hidePaper();
  if(_arrowShaftInst){_arrowShaftInst.count=0;_arrowTipInst.count=0;
    if(_arrowTrailInst)_arrowTrailInst.count=0;}
}
/* ---- weapon viewmodels and effects ---- */
var weaponGroup=new THREE.Group();
var katanaGroup=new THREE.Group();
var bowGroup=new THREE.Group();
var gunGroup=new THREE.Group();
var kamaGroup=new THREE.Group();
var onmyoGroup=new THREE.Group();
var muzzleFlash=null,muzzleCore=null,muzzleSmoke=null,muzzleLight=new THREE.PointLight(0xffd9a0,0,19,1.85);
var tracerMesh=null,tracerT=0,slashTrail=null;
var tracerPool=[],tracerI=0;
var hitBursts=[];
(function buildWeapons(){
  function vm(geo,material,x,y,z,rx,ry,rz,parent){
    var m=new THREE.Mesh(geo,material);
    m.position.set(x,y,z);
    if(rx)m.rotation.x=rx;if(ry)m.rotation.y=ry;if(rz)m.rotation.z=rz;
    (parent||weaponGroup).add(m);return m;
  }
  var metalMat=pbrMat("rusty_metal_02",0x7c8894,0.42,0.52,1.5,1.5);
  metalMat.envMapIntensity=1.5;
  metalMat.emissive=new THREE.Color(0x141c26);
  metalMat.emissiveIntensity=0.55;
  var sleeveMat=pbrMat("denim_fabric",0x565e62,0.98,0,2,2);
  sleeveMat.emissive=new THREE.Color(0x100c06);
  sleeveMat.emissiveIntensity=0.25;
  /* skin in the viewmodel's own light: warm mid-tone, never the
     flashlight cone at half a metre (that was the white blowout) */
  var handMat=physMat({map:TEX.handSkin(),
    color:0xb3a08e,roughness:0.78,clearcoat:0.1,
    clearcoatRoughness:0.65,emissive:0x1a120c,emissiveIntensity:0.3});
  var nailMat=new THREE.MeshStandardMaterial({color:0xd8c4b2,
    roughness:0.35,emissive:0x2a2018,emissiveIntensity:0.35});
  /* the katana: wrapped handle, guard, a blade with an edge.
     The scanned antique katana (Poly Haven CC0) takes over
     once its geometry arrives; the procedural one is the
     stand-in for the first frames. */
  var katanaProcStart=katanaGroup.children.length;
  var bladeMat=new THREE.MeshStandardMaterial({map:TEX.blade(),
    color:0xa8bac8,roughness:0.34,metalness:0.55,envMapIntensity:1.5,
    emissive:0x1c2a3a,emissiveIntensity:0.22});
  var edgeMat=new THREE.MeshStandardMaterial({color:0xe4eef6,
    roughness:0.16,metalness:0.6,envMapIntensity:1.8,
    emissive:0x36485c,emissiveIntensity:0.2});
  var wrapMat=new THREE.MeshStandardMaterial({map:TEX.wrap(),
    bumpMap:TEX.wrap(),bumpScale:0.02,color:0x9aa4ae,roughness:0.92,
    emissive:0x080c12,emissiveIntensity:0.4});
  vm(new THREE.CylinderGeometry(0.017,0.019,0.27,10),wrapMat,
    0,-0.16,0,0,0,0,katanaGroup);
  for(var wi=0;wi<5;wi++)
    vm(new THREE.TorusGeometry(0.019,0.004,6,14),metalMat,
      0,-0.26+wi*0.05,0,Math.PI/2,0,0,katanaGroup);
  vm(new THREE.CylinderGeometry(0.052,0.052,0.012,18),metalMat,
    0,-0.015,0,0,0,0,katanaGroup);
  var bladeShape=new THREE.Shape();
  bladeShape.moveTo(-0.02,0);bladeShape.lineTo(0.02,0);
  bladeShape.quadraticCurveTo(0.026,0.4,0.012,0.68);
  bladeShape.quadraticCurveTo(0.004,0.76,-0.014,0.74);
  bladeShape.quadraticCurveTo(-0.02,0.4,-0.02,0);
  var bladeGeo=new THREE.ExtrudeGeometry(bladeShape,
    {depth:0.007,bevelEnabled:true,bevelThickness:0.002,
     bevelSize:0.003,bevelSegments:1,curveSegments:10});
  bladeGeo.translate(0,0,-0.0035);
  const points=bladeGeo.attributes.position,coord=bladeGeo.attributes.uv;
  for(let n=0;n<points.count;n++)coord.setXY(n,(points.getX(n)+.022)/.05,points.getY(n)/.76);
  bladeMat.metalness=.18;bladeMat.emissive.setHex(0x486678);bladeMat.emissiveIntensity=.34;
  edgeMat.emissive.setHex(0xafdfeb);edgeMat.emissiveIntensity=.66;

  var katanaBlade=vm(bladeGeo,bladeMat,
    0.004,0.01,0,0,0,0.012,katanaGroup);
  katanaBlade.name="katanaBlade";
  /* bright edge line and a darker fuller: the blade catches
     light along one side even when it is not swinging */
  var katanaEdge=vm(new THREE.BoxGeometry(0.008,0.72,0.01),edgeMat,
    0.027,0.38,0,0,0,0.012,katanaGroup);
  katanaEdge.name="katanaEdge";
  vm(new THREE.BoxGeometry(0.01,0.64,0.01),metalMat,
    -0.004,0.37,0,0,0,0.012,katanaGroup);
  for(var wd=0;wd<6;wd++){
    var dia=vm(new THREE.BoxGeometry(0.02,0.02,0.042),metalMat,
      0,-0.27+wd*0.045,0,0,0,Math.PI/4,katanaGroup);
    dia.scale.set(1,1,0.6);
  }
  vm(new THREE.CylinderGeometry(0.021,0.021,0.025,10),metalMat,
    0,-0.305,0,0,0,0,katanaGroup); /* pommel cap */
  var tip=vm(new THREE.ConeGeometry(0.022,0.14,4),bladeMat,
    0.012,0.81,0,0,Math.PI/4,0,katanaGroup);
  tip.scale.z=0.18;tip.name="katanaTip";
  weaponGroup.userData.katanaParts=[katanaBlade,katanaEdge,tip];
  var katanaProc=katanaGroup.children.slice(katanaProcStart);
  var khand=vm(new THREE.SphereGeometry(0.058,12,10),handMat,
    0,-0.13,0.01,0,0,0,katanaGroup);
  khand.scale.set(0.86,1.08,0.86);
  var khand2=vm(new THREE.SphereGeometry(0.054,12,10),handMat,
    0.004,-0.245,0.012,0,0,0.08,katanaGroup);
  khand2.scale.set(0.84,1.04,0.84);
  for(var kf=0;kf<4;kf++){
    vm(new THREE.CylinderGeometry(0.0125,0.01,0.078,7),handMat,
      0.023,-0.085-kf*0.03,0.02,0.3,0,1.35,katanaGroup);
    vm(new THREE.SphereGeometry(0.014,8,6),handMat,
      0.045,-0.078-kf*0.03,0.02,0,0,0,katanaGroup);
    vm(new THREE.CylinderGeometry(0.0125,0.01,0.078,7),handMat,
      0.027,-0.2-kf*0.03,0.022,0.3,0,1.35,katanaGroup);
    vm(new THREE.SphereGeometry(0.0135,8,6),handMat,
      0.049,-0.193-kf*0.03,0.022,0,0,0,katanaGroup);
  }
  vm(new THREE.CylinderGeometry(0.013,0.011,0.08,7),handMat,
    -0.032,-0.105,0.025,0.35,0,-0.65,katanaGroup);
  vm(new THREE.CylinderGeometry(0.013,0.011,0.08,7),handMat,
    -0.03,-0.22,0.027,0.35,0,-0.65,katanaGroup);
  var kcuff=vm(new THREE.CylinderGeometry(0.04,0.048,0.1,12),sleeveMat,
    -0.045,-0.32,0.06,0.4,0,0.55,katanaGroup);
  kcuff.scale.z=0.8;
  var kcuff2=vm(new THREE.CylinderGeometry(0.037,0.045,0.09,12),sleeveMat,
    0.05,-0.2,0.05,0.5,0,-0.5,katanaGroup);
  kcuff2.scale.z=0.8;
  /* the bow: curved limbs, a drawn string, one nocked arrow.
     Held left of centre so the arrow line reads on the dot. */
  var shaftTex=TEX.shaft();
  var shaftMat=physMat({map:shaftTex,
    bumpMap:shaftTex,bumpScale:0.015,color:0x8a6a48,roughness:0.66,
    clearcoat:0.28,clearcoatRoughness:0.5,
    emissive:0x100a05,emissiveIntensity:0.4});
  var cordMat=new THREE.MeshStandardMaterial({color:0xd8d2c4,
    roughness:0.85,emissive:0x22201a,emissiveIntensity:0.5});
  var limb=vm(new THREE.TorusGeometry(0.44,0.02,8,28,2.25),
    shaftMat,-0.3,0.16,0,0,0,-1.125,bowGroup);
  limb.scale.z=0.7;
  vm(new THREE.CylinderGeometry(0.028,0.028,0.16,10),cordMat,
    0.13,0.16,0,0,0,0,bowGroup); /* grip wrap */
  /* string: limb tips to the drawn nock point */
  var strTop=vm(new THREE.CylinderGeometry(0.0035,0.0035,0.46,5),
    cordMat,-0.14,0.36,0,0,0,0.42,bowGroup);
  var strBot=vm(new THREE.CylinderGeometry(0.0035,0.0035,0.46,5),
    cordMat,-0.14,-0.04,0,0,0,-0.42,bowGroup);
  /* nocked arrow, point away from the eye */
  vm(new THREE.CylinderGeometry(0.008,0.008,0.78,7),shaftMat,
    -0.05,0.16,-0.12,Math.PI/2,0,0,bowGroup);
  vm(new THREE.ConeGeometry(0.02,0.09,8),bladeMat,
    -0.05,0.16,-0.55,-Math.PI/2,0,0,bowGroup);
  vm(new THREE.BoxGeometry(0.005,0.07,0.12),cordMat,
    -0.05,0.16,0.22,0,0,0,bowGroup);
  vm(new THREE.BoxGeometry(0.07,0.005,0.12),cordMat,
    -0.05,0.16,0.22,0,0,0,bowGroup);
  var bhand=vm(new THREE.SphereGeometry(0.056,12,10),handMat,
    0.13,0.16,0.02,0,0,0,bowGroup);
  bhand.scale.set(0.86,1.08,0.86);
  var bhand2=vm(new THREE.SphereGeometry(0.052,12,10),handMat,
    -0.05,0.16,0.3,0,0,0,bowGroup);
  bhand2.scale.set(0.84,1.04,0.84);
  for(var bf=0;bf<4;bf++)
    vm(new THREE.CylinderGeometry(0.012,0.01,0.075,7),handMat,
      0.16,0.2-bf*0.028,0.03,0.3,0,1.35,bowGroup);
  var bcuff=vm(new THREE.CylinderGeometry(0.04,0.048,0.1,12),
    sleeveMat,0.17,-0.02,0.06,0.4,0,0.55,bowGroup);
  bcuff.scale.z=0.8;
  bowGroup.scale.set(0.97,0.97,0.97);
  bowGroup.position.set(0.1,-0.22,-0.52);
  bowGroup.rotation.set(0,0.12,0);
  weaponGroup.add(bowGroup);
  katanaGroup.scale.set(0.97,0.97,0.97);
  katanaGroup.position.set(0.24,-0.25,-0.54);
  katanaGroup.rotation.z=-0.6;
  katanaGroup.rotation.x=0.2;
  katanaGroup.rotation.y=-0.08;
  weaponGroup.add(katanaGroup);
  /* the gunman's revolver, held out front */
  var gunMetal=new THREE.MeshStandardMaterial({color:0x3a4048,
    roughness:0.38,metalness:0.72,envMapIntensity:1.4,
    emissive:0x0c1016,emissiveIntensity:0.4});
  var gripMat=new THREE.MeshStandardMaterial({color:0x5a4030,
    roughness:0.85,emissive:0x120a06,emissiveIntensity:0.3});
  vm(new THREE.CylinderGeometry(0.016,0.016,0.3,10),gunMetal,
    0,0.02,-0.16,Math.PI/2,0,0,gunGroup);
  vm(new THREE.BoxGeometry(0.035,0.05,0.14),gunMetal,
    0,0,0.02,0,0,0,gunGroup);
  vm(new THREE.CylinderGeometry(0.032,0.032,0.05,12),gunMetal,
    0,-0.01,-0.03,0,0,Math.PI/2,gunGroup);
  vm(new THREE.BoxGeometry(0.032,0.13,0.045),gripMat,
    0,-0.09,0.07,0.35,0,0,gunGroup);
  vm(new THREE.BoxGeometry(0.008,0.03,0.01),gunMetal,
    0,0.05,-0.29,0,0,0,gunGroup);
  for(var gf=0;gf<4;gf++)
    vm(new THREE.CylinderGeometry(0.011,0.01,0.07,7),handMat,
      0.028,-0.05-gf*0.026,0.06,0.3,0,1.2,gunGroup);
  gunGroup.position.set(0.14,-0.18,-0.5);
  gunGroup.visible=false;
  weaponGroup.add(gunGroup);
  /* the ninja's kusarigama: sickle in hand, chain and
     weight hanging ready to swing */
  vm(new THREE.CylinderGeometry(0.013,0.015,0.34,9),gripMat,
    0,-0.05,0,0,0,0.15,kamaGroup);
  var sickleShape=new THREE.Shape();
  sickleShape.moveTo(0,0);
  sickleShape.quadraticCurveTo(0.16,0.1,0.24,0.3);
  sickleShape.quadraticCurveTo(0.13,0.14,0.02,0.06);
  sickleShape.lineTo(0,0);
  var sickleGeo=new THREE.ExtrudeGeometry(sickleShape,
    {depth:0.006,bevelEnabled:false,curveSegments:10});
  vm(sickleGeo,edgeMat,0.02,0.1,0,0,0,-0.2,kamaGroup);
  for(var ci=0;ci<9;ci++)
    vm(new THREE.TorusGeometry(0.016,0.004,6,12),gunMetal,
      -0.06-ci*0.028,-0.2-ci*0.045+Math.sin(ci*0.9)*0.012,
      0.02,ci*0.7,0,0,kamaGroup);
  vm(new THREE.SphereGeometry(0.032,10,8),gunMetal,
    -0.32,-0.62,0.02,0,0,0,kamaGroup);
  for(var kf=0;kf<4;kf++)
    vm(new THREE.CylinderGeometry(0.011,0.01,0.07,7),handMat,
      0.03,-0.02-kf*0.028,0.02,0.3,0,1.25,kamaGroup);
  kamaGroup.position.set(0.2,-0.2,-0.52);
  kamaGroup.visible=false;
  weaponGroup.add(kamaGroup);
  /* the onmyoji's talismans, fanned in hand */
  var paperMat=new THREE.MeshStandardMaterial({color:0xf2ead2,
    roughness:0.9,emissive:0x2a2416,emissiveIntensity:0.45,
    side:THREE.DoubleSide});
  var inkMat=new THREE.MeshBasicMaterial({color:0x27324a,
    side:THREE.DoubleSide});
  for(var oi=0;oi<3;oi++){
    var fan=vm(new THREE.PlaneGeometry(0.07,0.24),paperMat,
      (oi-1)*0.045,0.06,-0.02,0,0,(oi-1)*0.32,onmyoGroup);
    vm(new THREE.PlaneGeometry(0.02,0.16),inkMat,
      (oi-1)*0.045,0.07,-0.021,0,0,(oi-1)*0.32,onmyoGroup);
  }
  for(var of2=0;of2<4;of2++)
    vm(new THREE.CylinderGeometry(0.011,0.01,0.07,7),handMat,
      0.03,-0.08-of2*0.026,0.02,0.3,0,1.25,onmyoGroup);
  onmyoGroup.position.set(0.18,-0.2,-0.5);
  onmyoGroup.rotation.x=-0.25;
  onmyoGroup.visible=false;
  weaponGroup.add(onmyoGroup);
  /* slash arc, shown only mid-swing */
  slashTrail=new THREE.Mesh(
    new THREE.RingGeometry(0.36,0.74,28,1,0,1.85),
    new THREE.MeshBasicMaterial({color:0xd8e6f2,transparent:true,
      opacity:0,side:THREE.DoubleSide,depthWrite:false,
      blending:THREE.AdditiveBlending}));
  slashTrail.position.set(0.03,0,-0.56);
  weaponGroup.add(slashTrail);
  var slashInner=new THREE.Mesh(
    new THREE.RingGeometry(0.52,0.72,28,1,0,1.85),
    new THREE.MeshBasicMaterial({color:0xf2f8ff,transparent:true,
      opacity:0,side:THREE.DoubleSide,depthWrite:false,
      blending:THREE.AdditiveBlending}));
  slashInner.position.copy(slashTrail.position);
  weaponGroup.add(slashInner);
  weaponGroup.userData.slashInner=slashInner;
  weaponGroup.userData.vmLights=null;
  weaponGroup.visible=false;
  camera.add(weaponGroup);
  weaponGroup.traverse(function(o){o.layers.set(1);});
  camera.layers.enable(1);
  var vmLight=new THREE.PointLight(0xb9c9da,1.15,3.2,1.6);
  vmLight.position.set(-0.42,0.46,0.26);
  vmLight.layers.set(1);
  camera.add(vmLight);
  var vmFill=new THREE.PointLight(0xa8b8c8,0.4,2.6,1.8);
  vmFill.position.set(0.75,-0.7,0.15);
  vmFill.layers.set(1);
  camera.add(vmFill);
  var vmRim=new THREE.PointLight(0x9fc0dc,0.55,3.4,1.7);
  vmRim.position.set(0.55,0.72,-0.9);
  vmRim.layers.set(1);
  camera.add(vmRim);
  weaponGroup.userData.vmLights=[vmLight,vmFill,vmRim];
  /* muzzleLight stays out of the scene: guns are gone, and a
     zero-intensity point light still costs every fragment */
  tracerMesh=new THREE.Mesh(
    new THREE.CylinderGeometry(0.015,0.015,1,6),
    new THREE.MeshBasicMaterial({color:0xffe2b0,transparent:true,
      opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
  tracerMesh.visible=false;
  scene.add(tracerMesh);
  tracerPool=[tracerMesh];
  for(var ti2=0;ti2<3;ti2++){
    var tm=new THREE.Mesh(tracerMesh.geometry,
      tracerMesh.material.clone());
    tm.visible=false;scene.add(tm);tracerPool.push(tm);
  }
  for(var bi=0;bi<36;bi++){
    var sp=new THREE.Sprite(new THREE.SpriteMaterial({
      map:softDotTexture(),color:0xcfe0ee,transparent:true,
      opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
    sp.visible=false;scene.add(sp);
    hitBursts.push({sp:sp,life:0,vx:0,vy:0,vz:0});
  }
})();
function showTracer(x1,y1,z1,x2,y2,z2){
  var dx=x2-x1,dy=y2-y1,dz=z2-z1;
  var len=Math.sqrt(dx*dx+dy*dy+dz*dz)||0.1;
  var tm=tracerPool[tracerI++%tracerPool.length]||tracerMesh;
  tm.position.set((x1+x2)/2,(y1+y2)/2,(z1+z2)/2);
  tm.scale.set(1,len,1);
  tm.quaternion.setFromUnitVectors(
    new THREE.Vector3(0,1,0),
    new THREE.Vector3(dx/len,dy/len,dz/len));
  tm.material.opacity=0.95;
  tm.visible=true;tracerT=0.11;
}
let cosmeticSeed=0x65da19f7;
function cosmeticRand(a,b){cosmeticSeed=(Math.imul(cosmeticSeed,1664525)+1013904223)>>>0;return a+(b-a)*cosmeticSeed/4294967296;}
function spawnHitBurst(x,y,z,n){
  n=Math.min(n||0,14);
  var placed=0;
  for(var i=0;i<hitBursts.length&&placed<n;i++){
    var b=hitBursts[i];
    if(b.life>0)continue;
    placed++;
    b.life=cosmeticRand(0.5,1.05);b.max=b.life;
    b.sp.position.set(x+cosmeticRand(-0.24,0.24),y+cosmeticRand(-0.4,0.5),
      z+cosmeticRand(-0.24,0.24));
    b.vx=cosmeticRand(-1.35,1.35);b.vy=cosmeticRand(0.25,1.9);b.vz=cosmeticRand(-1.35,1.35);
    b.spin=cosmeticRand(-2.4,2.4);
    var s=cosmeticRand(0.14,0.48);
    b.sp.scale.set(s,s*(placed%4===0?0.55:1),1);
    b.sp.material.rotation=cosmeticRand(0,Math.PI*2);
    b.sp.material.color.setHex(placed%3===0?0x465464:
      placed%5===0?0x202833:0xdce9f4);
    b.sp.material.blending=placed%5===0?
      THREE.NormalBlending:THREE.AdditiveBlending;
    b.sp.visible=true;
  }
}

/* ---- first person only ---- */
var thirdPerson=false;
var heroGroup=null,heroParts=null,heroCam={x:null,y:0,z:null,yaw:null};
function toggleViewMode(){thirdPerson=false;}
function buildHero(){
  if(heroGroup)return heroGroup;
  var g=new THREE.Group();
  var coat=pbrMat("denim_fabric",0x9a8a76,0.92,0,2,2);
  coat.emissive=new THREE.Color(0x14100c);
  coat.emissiveIntensity=0.35;
  var coatDark=new THREE.MeshStandardMaterial({color:0x45413a,
    roughness:0.95,emissive:0x0e0c0a,emissiveIntensity:0.3});
  var skin=new THREE.MeshStandardMaterial({map:TEX.handSkin(),
    color:0xc4ab94,roughness:0.75,emissive:0x1a120c,
    emissiveIntensity:0.3});
  var hairM=new THREE.MeshStandardMaterial({map:TEX.hair(),
    color:0x5c4836,roughness:0.82,emissive:0x181008,
    emissiveIntensity:0.4,envMapIntensity:0.7});
  var legM=new THREE.MeshStandardMaterial({color:0x343a44,
    roughness:0.95});
  function part(geo,mat,x,y,z,parent){
    var m=new THREE.Mesh(geo,mat);
    m.position.set(x,y,z);m.castShadow=true;
    (parent||g).add(m);return m;
  }
  /* legs with hip pivots, coat body and skirt, arms with
     shoulder pivots, head with long hair and glasses */
  var legL=new THREE.Group();legL.position.set(-0.13,0.92,0);g.add(legL);
  var legR=new THREE.Group();legR.position.set(0.13,0.92,0);g.add(legR);
  [legL,legR].forEach(function(leg){
    /* thigh, knee, shin, boot: a leg, not a pole */
    part(new THREE.CylinderGeometry(0.095,0.07,0.46,12),legM,0,-0.23,0,leg);
    var knee=part(new THREE.SphereGeometry(0.068,12,9),legM,0,-0.47,-0.01,leg);
    knee.scale.set(0.9,1.1,0.95);
    part(new THREE.CylinderGeometry(0.062,0.045,0.42,12),legM,0,-0.68,0.01,leg);
    var boot=part(new THREE.SphereGeometry(0.11,14,10),
      pbrMat("brown_leather",0x5c4634,0.7,0,1,1),0,-0.9,-0.06,leg);
    boot.scale.set(0.62,0.42,1.45);
    part(new THREE.CylinderGeometry(0.058,0.066,0.16,12),
      pbrMat("brown_leather",0x6a5240,0.72,0,1,1),0,-0.82,0.01,leg);
  });
  /* coat as one lathe profile: shoulders, waist, flare, hem */
  var coatPts=[[0.02,0.52],[0.4,0.56],[0.43,0.72],[0.34,1.02],
    [0.27,1.18],[0.29,1.38],[0.24,1.54],[0.13,1.64],[0.02,1.66]]
    .map(function(q){return new THREE.Vector2(q[0],q[1]);});
  var coatGeo=new THREE.LatheGeometry(coatPts,26);
  var cpos=coatGeo.attributes.position;
  for(var cvi=0;cvi<cpos.count;cvi++){
    var cvx=cpos.getX(cvi),cvy=cpos.getY(cvi),cvz=cpos.getZ(cvi);
    var cang=Math.atan2(cvz,cvx);
    var cfold=1+Math.sin(cang*8+cvy*3)*0.03*(1.3-cvy*0.5);
    cpos.setXYZ(cvi,cvx*cfold,cvy,cvz*0.76*cfold);
  }
  coatGeo.computeVertexNormals();
  var torso=part(coatGeo,coat,0,0,0);
  var skirt=part(new THREE.CylinderGeometry(0.36,0.45,0.3,22,1,true),
    coatDark,0,0.68,0);
  skirt.scale.z=0.78;
  part(new THREE.TorusGeometry(0.27,0.035,8,20),
    new THREE.MeshStandardMaterial({color:0x2a2622,roughness:0.8}),
    0,1.08,0).rotation.x=Math.PI/2;
  var armL=new THREE.Group();armL.position.set(-0.27,1.5,0);g.add(armL);
  var armR=new THREE.Group();armR.position.set(0.27,1.5,0);g.add(armR);
  var foreL=new THREE.Group(),foreR=new THREE.Group();
  [armL,armR].forEach(function(arm,ai){
    var sh=part(new THREE.SphereGeometry(0.105,14,10),coat,
      ai===0?0.03:-0.03,-0.02,0,arm);
    sh.scale.set(1.15,0.8,0.9);
    var sleeve=part(new THREE.CylinderGeometry(0.082,0.058,0.36,12),
      coat,0,-0.18,0,arm);
    sleeve.rotation.z=ai===0?0.1:-0.1;
    var fore=ai===0?foreL:foreR;
    fore.position.set(ai===0?-0.03:0.03,-0.36,0);
    arm.add(fore);
    part(new THREE.CylinderGeometry(0.055,0.042,0.3,12),
      coat,0,-0.13,0,fore);
    var hand=part(new THREE.SphereGeometry(0.062,12,9),skin,
      ai===0?-0.015:0.015,-0.31,0,fore);
    hand.scale.set(0.78,1.25,0.55);
  });
  var headG=new THREE.Group();headG.position.set(0,1.66,0);g.add(headG);
  var head=part(new THREE.SphereGeometry(0.155,18,14),skin,0,0.1,0,headG);
  head.scale.set(0.88,1.12,0.94);
  var hairTop=part(new THREE.SphereGeometry(0.175,18,14),hairM,0,0.16,0.035,headG);
  hairTop.scale.set(0.95,1.05,1);
  var hairBack=new THREE.Group();hairBack.position.set(0,0.18,0.13);
  headG.add(hairBack);
  for(var hb=0;hb<9;hb++){
    var hbx=-0.16+hb*0.04,hbl=0.72+((hb*37)%5)*0.07;
    var hstrand=part(new THREE.CylinderGeometry(0.034,0.008,hbl,7),
      hairM,hbx,-hbl/2,0.02+Math.abs(hb-4)*0.008,hairBack);
    hstrand.rotation.x=0.08+((hb*29)%3)*0.04;
    hstrand.rotation.z=(hb-4)*0.035;
    hstrand.scale.z=0.55;
  }
  [-0.16,0.16].forEach(function(x){
    for(var hs2=0;hs2<3;hs2++){
      var side2=part(new THREE.CylinderGeometry(0.03,0.007,0.54,7),
        hairM,x+(hs2-1)*0.035,-0.14,0.03+hs2*0.02,headG);
      side2.scale.z=0.55;side2.rotation.z=(x>0?-1:1)*0.06;
    }
  });
  /* face: brow, eyes behind the glasses, nose, mouth */
  [-0.062,0.062].forEach(function(x){
    var eye=part(new THREE.SphereGeometry(0.016,10,8),
      new THREE.MeshStandardMaterial({color:0x1c1611,roughness:0.35}),
      x,0.12,-0.138,headG);
    eye.scale.set(1.25,0.72,0.5);
    var brow=part(new THREE.BoxGeometry(0.055,0.009,0.01),hairM,
      x,0.165,-0.14,headG);
    brow.rotation.z=x>0?-0.12:0.12;
  });
  var noseH=part(new THREE.ConeGeometry(0.016,0.055,8),skin,
    0,0.045,-0.155,headG);
  noseH.rotation.x=1.9;
  var mouthH=part(new THREE.SphereGeometry(0.02,10,7),
    new THREE.MeshStandardMaterial({color:0x8a5c52,roughness:0.6}),
    0,-0.015,-0.135,headG);
  mouthH.scale.set(1.3,0.4,0.45);
  /* glasses */
  var glassM=new THREE.MeshStandardMaterial({color:0x1c2028,
    roughness:0.35,metalness:0.4});
  [-0.065,0.065].forEach(function(x){
    var ring=part(new THREE.TorusGeometry(0.045,0.008,6,18),glassM,
      x,0.12,-0.145,headG);
  });
  part(new THREE.BoxGeometry(0.05,0.012,0.012),glassM,0,0.13,-0.145,headG);
  /* bag strap and notebook */
  var strap=part(new THREE.BoxGeometry(0.07,0.78,0.03),
    pbrMat("brown_leather",0x6a5240,0.75,0,1,2),
    0.02,1.28,-0.2);
  strap.rotation.z=0.65;
  part(new THREE.BoxGeometry(0.24,0.3,0.07),
    new THREE.MeshStandardMaterial({color:0xd8dbd2,roughness:0.85}),
    -0.34,0.92,-0.08).rotation.z=0.15;
  /* hand weapons, shown instead of the viewmodel */
  var metal=new THREE.MeshStandardMaterial({color:0x4a545e,
    roughness:0.4,metalness:0.6});
  var katana=new THREE.Group();katana.position.set(0.02,-0.32,0);katana.rotation.x=-0.35;foreR.add(katana);
  var heroHandle=part(new THREE.CylinderGeometry(0.028,0.028,0.3,10),
    new THREE.MeshStandardMaterial({color:0x2c3038,roughness:0.8}),
    0,0.1,0,katana);
  var blade=part(new THREE.BoxGeometry(0.055,0.95,0.012),
    new THREE.MeshStandardMaterial({color:0xc8d6e2,roughness:0.22,
      metalness:0.7,emissive:0x2a3a4a,emissiveIntensity:0.4}),
    0,0.72,0,katana);
  var bow=new THREE.Group();bow.position.set(0.02,-0.32,0);
  bow.rotation.x=-0.5;foreR.add(bow);
  var bowLimb=part(new THREE.TorusGeometry(0.52,0.028,8,24,2.25),
    new THREE.MeshStandardMaterial({color:0x6a5638,roughness:0.8}),
    -0.34,0.45,0,bow);
  bowLimb.rotation.z=-1.125;
  var bowStr=part(new THREE.CylinderGeometry(0.006,0.006,0.92,5),
    new THREE.MeshStandardMaterial({color:0xd8d2c4,roughness:0.85}),
    -0.13,0.45,0,bow);
  part(new THREE.CylinderGeometry(0.012,0.012,0.8,6),
    new THREE.MeshStandardMaterial({color:0xc8a878,roughness:0.7,
      emissive:0x3a2c18,emissiveIntensity:0.7}),
    0.02,0.45,0,bow).rotation.x=Math.PI/2;
  var scarf=part(new THREE.TorusGeometry(0.17,0.055,9,20),
    new THREE.MeshStandardMaterial({map:TEX.fabric(),
      color:0x7a3f3a,roughness:0.95}),0,1.58,0);
  scarf.rotation.x=Math.PI/2-0.18;
  var scarfTail=part(new THREE.BoxGeometry(0.16,0.52,0.035),
    scarf.material,0.14,1.3,0.2);
  scarfTail.rotation.x=0.22;scarfTail.rotation.z=-0.12;
  [-1,1].forEach(function(side){
    var lapel=part(new THREE.BoxGeometry(0.13,0.42,0.035),
      coatDark,side*0.1,1.42,-0.2);
    lapel.rotation.z=side*0.38;lapel.rotation.x=-0.1;
    var tail=part(new THREE.BoxGeometry(0.24,0.55,0.03),
      coatDark,side*0.15,0.72,0.3);
    tail.rotation.x=0.24;tail.rotation.z=side*0.08;
    for(var fi=0;fi<3;fi++)
      part(new THREE.CylinderGeometry(0.016,0.013,0.11,6),
        skin,(side<0?-0.015:0.015)+(fi-1)*0.032,-0.4,-0.02,
        side<0?foreL:foreR);
  });
  /* fringe strands over the forehead */
  for(var hi2=0;hi2<7;hi2++){
    var strand=part(new THREE.CylinderGeometry(0.026,0.006,0.3,7),
      hairM,-0.12+hi2*0.04,0.14,-0.125,headG);
    strand.scale.z=0.5;
    strand.rotation.x=-0.14;
    strand.rotation.z=((hi2*53)%5-2)*0.05;
  }
  var shadow=part(new THREE.CircleGeometry(0.48,24),
    new THREE.MeshBasicMaterial({color:0x000000,transparent:true,
      opacity:0.5,depthWrite:false}),0,0.03,0);
  shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;
  g.visible=false;
  scene.add(g);
  heroGroup=g;
  heroParts={legL:legL,legR:legR,armL:armL,armR:armR,
    foreL:foreL,foreR:foreR,head:headG,
    hairBack:hairBack,skirt:skirt,katana:katana,bow:bow,scarfTail:scarfTail};
  return g;
}
function updateHero(dt,time){
  var show=thirdPerson&&!player.hiddenMode&&
    (game.mode==="playing"||game.mode==="countdown"||
     game.mode==="caught"||game.mode==="paused");
  if(!show){if(heroGroup)heroGroup.visible=false;return;}
  var g=buildHero();
  g.visible=true;
  var gy=groundHeightAt(player.x,player.z);
  var speed=player.speedNow||0;
  var bob=player.moving?Math.abs(Math.sin(player.bobPhase))*0.05:0;
  g.position.set(player.x,gy+bob,player.z);
  g.rotation.y=camYawNow();
  g.rotation.z=player.moving?Math.sin(player.bobPhase)*0.035:0.012;
  g.rotation.x=player.dashing?0.14:player.moving?0.05:0.015;
  var crouchK=player.crouch?0.78:1;
  g.scale.set(1,crouchK,1);
  var swing=player.moving?
    Math.sin(player.bobPhase)*(player.dashing?0.85:0.55):0;
  heroParts.legL.rotation.x=swing;
  heroParts.legR.rotation.x=-swing;
  /* right arm aims the weapon forward; melee swings it */
  var aimX=1.35+player.pitch*0.7+
    (player.moving?Math.sin(player.bobPhase-0.6)*0.16:0);
  if(game.flow==="challenge"&&weapon.kind==="katana"&&weapon.swingT>0){
    var p=1-weapon.swingT/(weapon.swingDur||0.3);
    aimX=0.4+Math.sin(p*Math.PI)*1.7;
    heroParts.armR.rotation.z=(weapon.swingDir||1)*
      (-0.9+Math.sin(p*Math.PI)*1.8);
  }else heroParts.armR.rotation.z=-0.12;
  heroParts.armR.rotation.x+=(aimX-heroParts.armR.rotation.x)*
    (1-Math.exp(-14*dt));
  heroParts.armL.rotation.x=game.flow==="challenge"&&
    weapon.kind!=="katana"?1.15+player.pitch*0.6:swing*0.7;
  heroParts.armL.rotation.z=0.18;
  heroParts.head.rotation.x=player.pitch*0.55;
  heroParts.head.rotation.z=0.05+Math.sin(time*0.9)*0.025;
  heroParts.hairBack.rotation.x=
    Math.sin(time*2.2)*0.045+(player.dashing?0.3:0)+
    (player.moving?Math.sin(player.bobPhase-1.1)*0.05:0);
  heroParts.hairBack.rotation.z=
    Math.sin(time*1.7)*0.03+
    (player.moving?Math.cos(player.bobPhase*0.5)*0.04:0);
  /* elbows answer the shoulders late, never in lockstep */
  if(heroParts.foreL){
    var foreLag=player.moving?
      Math.sin(player.bobPhase-0.9)*(player.dashing?0.5:0.32):0.08;
    heroParts.foreL.rotation.x=foreLag+
      (game.flow==="challenge"&&weapon.kind!=="katana"?-0.5:0);
    heroParts.foreR.rotation.x=
      (game.flow==="challenge"&&weapon.swingT>0?
        Math.sin((1-weapon.swingT/(weapon.swingDur||0.3))*Math.PI)*-0.7:
        -0.18+Math.sin(time*1.9)*0.03);
  }
  heroParts.skirt.rotation.x=player.dashing?0.12:0.03;
  if(heroParts.scarfTail)
    heroParts.scarfTail.rotation.x=0.22+
      Math.sin(time*3.1)*0.09+(player.dashing?0.5:0);
  var wk=game.flow==="challenge"?weapon.kind:"katana";
  heroParts.katana.visible=wk==="katana";
  heroParts.bow.visible=wk==="bow";
}
function updateThirdCamera(dt){
  var yaw=player.yaw+(player.lookBack?Math.PI:0);
  if(heroCam.yaw==null)heroCam.yaw=yaw;
  var dy=yaw-heroCam.yaw;
  while(dy>Math.PI)dy-=Math.PI*2;
  while(dy<-Math.PI)dy+=Math.PI*2;
  heroCam.yaw+=clamp(dy*(1-Math.exp(-13*dt)),-4.6*dt,4.6*dt);
  var cy=heroCam.yaw;
  var fx=-Math.sin(cy),fz=-Math.cos(cy);
  var rx=Math.cos(cy),rz=-Math.sin(cy);
  var pitch=clamp(player.pitch,-0.55,0.75);
  var dist=4.7;
  var up=1.85+pitch*1.6;
  /* pull in before walls so the camera never enters geometry */
  var useDist=0.7;
  for(var d=0.7;d<=dist;d+=0.35){
    var cx=player.x-fx*d+rx*0.55;
    var cz=player.z-fz*d+rz*0.55;
    if(pointBlocked(cx,cz,0.34,false))break;
    useDist=d;
  }
  var wantX=player.x-fx*useDist+rx*0.55;
  var wantZ=player.z-fz*useDist+rz*0.55;
  var wantY=groundHeightAt(player.x,player.z)+up+
    (useDist<dist?0.35:0);
  if(heroCam.x==null){heroCam.x=wantX;heroCam.y=wantY;heroCam.z=wantZ;}
  var k=1-Math.exp(-14*dt);
  heroCam.x+=(wantX-heroCam.x)*k;
  heroCam.y+=(wantY-heroCam.y)*k;
  heroCam.z+=(wantZ-heroCam.z)*k;
  camera.position.set(heroCam.x,Math.max(0.55,heroCam.y),heroCam.z);
  /* centre of frame stays on the player's aim line, so the
     crosshair and hit tests (player yaw/pitch) do not drift */
  var afx=-Math.sin(yaw)*Math.cos(player.pitch);
  var afy=Math.sin(player.pitch);
  var afz=-Math.cos(yaw)*Math.cos(player.pitch);
  camera.lookAt(player.x+afx*12,
    player.camH+afy*12,player.z+afz*12);
  camera.fov=lerp(camera.fov,62,1-Math.exp(-7*dt));
  camera.updateProjectionMatrix();
}
// Camera-independent targeting. Large ranks share render slots, never damage slots.
var retinue={job:'',slots:[],clock:0,next:0,turn:0};
function clearRetinue(){
  if(!retinue)return;
  if(tracerPool)for(const beam of tracerPool)beam.visible=false;
  for(const unit of retinue.slots){
    unit.body.visible=unit.arc.visible=false;
    unit.target=null;unit.life=0;
  }
  retinue.next=retinue.clock=retinue.turn=0;
}
function createEcho(ninja){
  const body=new THREE.Group();
  const solid=new THREE.MeshStandardMaterial({color:ninja?0x152037:0x342821,metalness:.65,roughness:.4});
  const lit=new THREE.MeshBasicMaterial({color:ninja?0x80e2ff:0xffbc66});
  const cloth=new THREE.MeshStandardMaterial({color:ninja?0x722337:0xad773e,roughness:.58});
  function part(geo,mat,x,y,z,tilt=0){
    const mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.rotation.z=tilt;body.add(mesh);return mesh;
  }
  if(ninja){
    part(new THREE.CylinderGeometry(.19,.29,.68,7),solid,0,.96,0,-.16);
    part(new THREE.SphereGeometry(.18,10,8),solid,.06,1.44,.06);
    part(new THREE.BoxGeometry(.215,.032,.046),lit,.06,1.46,.216,-.08);
    part(new THREE.CylinderGeometry(.22,.16,.14,10),cloth,.04,1.28,0);
    part(new THREE.BoxGeometry(.082,.035,.94),cloth,.14,1.27,-.5).rotation.x=.32;
    for(const sign of [-1,1]){
      part(new THREE.CylinderGeometry(.104,.061,.72,6),solid,sign*.17,.37,sign*.09,sign*.31);
      part(new THREE.CylinderGeometry(.085,.056,.55,6),solid,sign*.28,1.02,.11,sign*.67);
    }
    part(new THREE.TorusGeometry(.2,.022,5,14,2.6),lit,.46,.85,.18,-.66);
  }else{
    part(new THREE.OctahedronGeometry(.26),solid,0,0,0).scale.set(.8,1.05,1.7);
    part(new THREE.TorusGeometry(.21,.022,5,16),cloth,0,0,0);
    for(const sign of [-1,1]){
      part(new THREE.BoxGeometry(.055,.13,.55),cloth,.15*sign,0,.06,sign*.25);
      part(new THREE.BoxGeometry(.04,.05,.26),lit,.15*sign,0,.28);
    }
    part(new THREE.SphereGeometry(.075,8,6),lit,0,0,.39);
  }
  const arc=new THREE.Mesh(new THREE.RingGeometry(.91,1,32,1,-.45,Math.PI+.9),
    new THREE.MeshBasicMaterial({color:0x88eaff,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
  body.visible=arc.visible=false;scene.add(body,arc);
  return {body,arc,life:0,target:null};
}
function strikeRetinue(ninja,tech){
  const candidates=[];
  for(const g of challenge.ghosts){
    if(g.dead)continue;
    const d=Math.hypot(g.x-player.x,g.z-player.z);
    if(d<=tech.reach&&hasLOS(player.x,player.z,g.x,g.z))candidates.push({g,d});
  }
  candidates.sort((a,b)=>a.d-b.d);
  const groups=Math.min(tech.count,candidates.length);
  if(!groups)return;
  const packets=Math.floor(tech.count/groups),extra=tech.count%groups;
  const visible=Math.min(groups,6);
  const hits=new Map();
  for(let i=0;i<groups;i++){
    const {g,d}=candidates[i];
    const count=packets+(i<extra?1:0),amount=tech.hit*count;
    hits.set(g,(hits.get(g)||0)+amount);
    // Close shadows sweep nearby bodies. Distant shadows throw a blade.
    const melee=ninja&&d<=kamaRadius()+5;
    if(melee){
      for(const near of candidates){
        const e=near.g;
        if(e!==g&&Math.abs(near.d-d)<3.6&&Math.hypot(e.x-g.x,e.z-g.z)<3.6&&hasLOS(g.x,g.z,e.x,e.z))
          hits.set(e,(hits.get(e)||0)+amount*.55);
      }
    }
    if(i<visible)retinue.slots[i].target=g;
  }
  // Spare render slots show multiple units converging on a single enemy.
  for(let i=visible;i<Math.min(tech.count,6);i++)retinue.slots[i].target=candidates[i%groups].g;
  for(let i=0;i<Math.min(tech.count,6);i++){
    const u=retinue.slots[i],g=u.target;
    const a=i*2.4+retinue.clock*(ninja?.95:.46);
    const close=ninja&&Math.hypot(g.x-player.x,g.z-player.z)<=kamaRadius()+5;
    const ox=close?g.x:player.x,oz=close?g.z:player.z;
    const radius=close?1.55:ninja?2.6:1.5;
    let x=ox+radius*Math.cos(a),z=oz+radius*Math.sin(a);
    if(pointBlocked(x,z,.2,true)||!hasLOS(x,z,g.x,g.z)){x=player.x;z=player.z}
    const y=groundHeightAt(x,z)+(ninja?0:2.03+.15*Math.sin(a));
    u.angle=a;u.body.position.set(x,y,z);u.body.rotation.y=Math.atan2(g.x-x,g.z-z);
    u.body.visible=Math.hypot(x-player.x,z-player.z)>(ninja?1.7:.6);
    u.life=tech.interval+.04;u.arc.visible=close;
    if(close){
      u.arc.position.set(g.x,groundHeightAt(g.x,g.z)+1,g.z);
      u.arc.rotation.set(-1.27,0,a);u.arc.scale.setScalar(1.7);
      u.arc.material.opacity=.62;
    }else showTracer(x,y+(ninja?1:0),z,g.x,groundHeightAt(g.x,g.z)+1,g.z);
  }
  retinue.turn++;
  for(const [g,dmg] of hits){
    if(hunt.pending.length)break;
    // Per-enemy cap equals the full companion army's base damage.
    // Ferocity is applied once in damageChallengeGhost, after this cap.
    const capped=Math.min(dmg,tech.hit*HuntRules.ALLY_CAP);
    if(!g.dead)damageChallengeGhost(g,Math.max(1,Math.round(capped)),false,0,player.x,player.z,ninja?'clone':'support');
  }
}
function updateRetinue(dt){
  if(tracerT>0){
    tracerT=Math.max(0,tracerT-dt);
    for(const beam of tracerPool)if(beam.visible){
      beam.material.opacity=tracerT*5;beam.visible=tracerT>0;
    }
  }
  const active=weapon.autoFire&&(weapon.kind==='ninja'||weapon.kind==='gun')&&challenge.active&&!hunt.pending.length;
  if(!active){if(retinue.clock)clearRetinue();return}
  if(retinue.job!==weapon.kind){
    clearRetinue();
    for(const u of retinue.slots){
      scene.remove(u.body,u.arc);
      for(const root of [u.body,u.arc])root.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
    }
    retinue.slots=[];retinue.job=weapon.kind;
  }
  const ninja=weapon.kind==='ninja';
  retinue.clock+=dt;
  for(const u of retinue.slots){
    if(u.life<=0)continue;
    u.life-=dt;
    if(u.life<=0){u.body.visible=u.arc.visible=false;continue}
    if(u.arc.visible){u.arc.rotation.z+=dt*12;u.arc.material.opacity=Math.min(.62,4*u.life)}
    if(!ninja){
      const a=u.angle+dt*.46;
      u.angle=a;
      u.body.position.set(player.x+1.5*Math.cos(a),groundHeightAt(player.x,player.z)+2.03+.15*Math.sin(a),player.z+1.5*Math.sin(a));
      if(u.target)u.body.rotation.y=Math.atan2(u.target.x-u.body.position.x,u.target.z-u.body.position.z);
    }
  }
  retinue.next-=dt;
  if(retinue.next>0)return;
  const tech=HuntRules.technique(retinue.job,hero.level);
  retinue.next=Math.max(0,retinue.next+tech.interval);
  while(retinue.slots.length<Math.min(6,tech.count))retinue.slots.push(createEcho(ninja));
  strikeRetinue(ninja,tech);
}
function updateWeaponVisual(dt,time){
  /* title poster: the katana held low at the right. */
  var titlePose=game.mode==="title";
  var show=titlePose||(!thirdPerson&&game.flow==="challenge"&&
    (game.mode==="playing"||game.mode==="countdown"||
     game.mode==="caught"));
  weaponGroup.visible=show;
  if(game.mode==="playing"){
    advanceEchoes(dt);
    updateRetinue(dt);
    for(const w of bladeWaves)if(w.live)advanceBlade(w,dt);
    updateWeaponTimers(dt);
  }
  flushCombatFeedback();
  updateKamaFx(dt);updateBombFx(dt);
  hitBursts.forEach(function(b){
    if(b.life<=0)return;
    b.life-=dt;
    if(b.life<=0){b.sp.visible=false;b.sp.material.opacity=0;return;}
    b.sp.position.x+=b.vx*dt;
    b.sp.position.y+=b.vy*dt;
    b.sp.position.z+=b.vz*dt;
    b.vy-=dt*1.15;
    b.vx*=1-dt*1.4;b.vz*=1-dt*1.4;
    b.sp.material.rotation+=(b.spin||0)*dt;
    b.sp.material.opacity=0.8*(b.life/(b.max||1));
  });
  if(weaponGroup.userData.vmLights){
    var vmF=.78;
    weaponGroup.userData.vmLights[0].intensity=1.15*vmF;
    weaponGroup.userData.vmLights[1].intensity=0.4*vmF;
    if(weaponGroup.userData.vmLights[2])
      weaponGroup.userData.vmLights[2].intensity=0.55*vmF;}
  weapon._aimT=(weapon._aimT||0)-dt;
  if(game.flow==="challenge"&&weapon._aimT<=0){
    weapon._aimT=1/12;updateAimFeedback(1/12);}
  else if(shockMesh&&shockT<=0)shockMesh.visible=false;
  if(!show)return;
  if(weapon.recoilVel==null)weapon.recoilVel=0;
  weapon.recoilVel+=(-weapon.recoil*95-weapon.recoilVel*11.5)*dt;
  weapon.recoil=clamp(weapon.recoil+weapon.recoilVel*dt,-0.16,1.05);
  if(Math.abs(weapon.recoil)<0.002&&Math.abs(weapon.recoilVel)<0.02){weapon.recoil=0;weapon.recoilVel=0;}
  if(weapon.switchT>0)weapon.switchT-=dt;
  /* hitstop: the blade hangs in her for a breath before the
     swing finishes — the stop is the weight of the hit */
  if(weapon.contactT>0)weapon.contactT=Math.max(0,weapon.contactT-dt);
  if(weapon.hitT>0)weapon.hitT-=dt;
  else if(weapon.swingT>0)weapon.swingT-=dt;
  if(weapon.bobAmpSm==null)weapon.bobAmpSm=0;
  weapon.bobAmpSm=lerp(weapon.bobAmpSm,
    player.moving&&!reducedMotion?(player.dashing?0.008:0.004):0,
    1-Math.exp(-5*dt));
  var bobAmp=settings.levelLook?0:weapon.bobAmpSm*.55;
  var bobY=Math.sin(player.bobPhase)*bobAmp;
  var bobX=Math.cos(player.bobPhase*0.5)*bobAmp*0.72;
  if(weapon.crouchSm==null)weapon.crouchSm=0;
  weapon.crouchSm=lerp(weapon.crouchSm,player.crouching?0.018:0,1-Math.exp(-8*dt));
  var crouchDip=weapon.crouchSm;
  var dip=weapon.switchT>0?
    Math.sin((0.32-weapon.switchT)/0.32*Math.PI)*0.16:0;
  /* countdown: the weapon rises into the frame as the count
     falls, so the first playable frame already has hands, a
     street, and her somewhere in it */
  if(game.mode==="countdown")
    dip+=Math.pow(clamp((game.countTimer||0)/3.2,0,1),1.5)*0.26;
  if(weapon.swayX==null){weapon.swayX=0;weapon.swayY=0;
    weapon.prevYaw=player.yaw;weapon.prevPitch=player.pitch;}
  var yawVel=dt>0?clamp((player.yaw-weapon.prevYaw)/dt,-6,6):0;
  var pitchVel=dt>0?clamp((player.pitch-weapon.prevPitch)/dt,-6,6):0;
  weapon.prevYaw=player.yaw;weapon.prevPitch=player.pitch;
  var swayK=reducedMotion||settings.levelLook?0:.14;
  weapon.swayX=lerp(weapon.swayX,clamp(yawVel*0.016,-0.05,0.05)*swayK,
    1-Math.exp(-9*dt));
  weapon.swayY=lerp(weapon.swayY,clamp(-pitchVel*0.012,-0.04,0.04)*swayK,
    1-Math.exp(-9*dt));
  var meleeLv=Math.min(5,1+Math.floor((hero.level-1)/24));
  if(weaponGroup.userData.katanaParts){
    var bladeScale=meleeLv>=2?1.15:1;
    var kp=weaponGroup.userData.katanaParts;
    kp[0].scale.y=bladeScale;kp[1].scale.y=bladeScale;
    kp[0].position.y=0.01;kp[1].position.y=0.38*bladeScale;
    kp[2].position.y=0.81*bladeScale;
  }
  bowGroup.scale.setScalar(0.94);
  if(weaponGroup.userData.katanaLv2)
    weaponGroup.userData.katanaLv2.visible=meleeLv>=2;
  var meleeGroup=titlePose?katanaGroup:
    weapon.kind==="bow"?bowGroup:
    weapon.kind==="gun"?gunGroup:
    weapon.kind==="ninja"?kamaGroup:
    weapon.kind==="onmyo"?onmyoGroup:katanaGroup;
  katanaGroup.visible=meleeGroup===katanaGroup;
  bowGroup.visible=meleeGroup===bowGroup;
  gunGroup.visible=meleeGroup===gunGroup;
  kamaGroup.visible=meleeGroup===kamaGroup;
  onmyoGroup.visible=meleeGroup===onmyoGroup&&titlePose;
  {
    var p=weapon.swingT>0?
      1-weapon.swingT/(weapon.swingDur||0.3):0;
    /* windup, fast sweep, recovery: one sine read as a wave */
    var sweep=0;
    if(weapon.swingT>0){
      if(p<0.18)sweep=-Math.sin(p/0.18*Math.PI*0.5)*0.12;
      else if(p<0.62){
        var sp=(p-0.18)/0.44;
        sweep=-0.12+(1-Math.pow(1-sp,3))*1.12;}
      else{
        var rp=(p-0.62)/0.38;
        sweep=1-(rp*rp*(3-2*rp));}
    }
    var sDir=weapon.swingDir||1;
    if(weaponGroup.forged)weaponGroup.forged.visible=false;
    if(meleeGroup===katanaGroup&&!titlePose&&hunt)grip(sweep,dip);
    if(meleeGroup===gunGroup){
      meleeGroup.position.set(0.14+bobX*0.5+weapon.swayX,
        -0.18+bobY*0.5+weapon.swayY-dip-crouchDip+
        weapon.recoil*0.05,
        -0.5+weapon.recoil*0.09);
      meleeGroup.rotation.set(weapon.recoil*0.35,0.04,0);
    }else if(meleeGroup===bowGroup){
      /* the point sits on the centre dot: shaft forward, tip
         at screen centre, so the thrust line is readable */
      var thrust=weapon.swingT>0?
        Math.sin(Math.min(1,p/0.62)*Math.PI):0;
      if(true){
        /* drawing pulls the bow toward the eye and centre;
           at full draw the arms tremble */
        var drawK=weapon.autoFire?.45*(1-thrust):0;
        var tremble=0;
        meleeGroup.position.set(
          0.1-drawK*0.045+bobX*0.6*(1-drawK*0.7)+weapon.swayX,
          -0.2+drawK*0.03+bobY*0.6*(1-drawK*0.7)+
            weapon.swayY-dip-crouchDip+thrust*0.02+tremble,
          -0.58+drawK*0.13+thrust*0.06);
        meleeGroup.rotation.set(-thrust*0.12,0.12-drawK*0.05,
          -0.04-drawK*0.05);
      }else{
        meleeGroup.position.set(0.02+bobX+weapon.swayX-
            sweep*0.08*sDir,
          -0.24+bobY+weapon.swayY-dip-crouchDip+sweep*0.04,
          -0.5-sweep*0.12);
        meleeGroup.rotation.set(-1.34,
          sDir*(-0.72+sweep*1.44),-0.1*sDir);
      }
    }else{
      meleeGroup.position.set(0.175+bobX*0.75+weapon.swayX-
          sweep*0.37*sDir,
        -0.23+bobY*0.75+weapon.swayY-dip-crouchDip+sweep*0.19,
        -0.54-sweep*0.09);
      meleeGroup.rotation.z=sDir>0?
        -0.34-sweep*(weapon.swingFinal?3.2:1.62):
        0.34+sweep*(weapon.swingFinal?3.2:1.62)-.68;
      meleeGroup.rotation.x=0.2-sweep*0.58;
      meleeGroup.rotation.y=-0.08-sweep*0.22*sDir;
      if(meleeGroup===kamaGroup&&weapon.contactT>0)meleeGroup.position.z+=.022*weapon.contactT/.072;
    }
    var trailScale=meleeLv>=5?1.7:meleeLv>=4?1.45:
      meleeLv>=3?1.25:meleeLv>=2?1.18:1;
    slashTrail.scale.set(trailScale,trailScale,1);
    if(weaponGroup.userData.slashInner)
      weaponGroup.userData.slashInner.scale.set(
        trailScale,trailScale,1);
    var trailA=meleeGroup!==onmyoGroup&&weapon.swingT>0&&p>0.1&&p<0.86?
      Math.sin((p-0.1)/0.76*Math.PI):0;
    slashTrail.material.opacity=trailA*0.38;
    slashTrail.rotation.z=(weapon.swingDir||1)>0?
      0.72-sweep*1.92:-0.72+sweep*1.92;
    if(weaponGroup.userData.slashInner){
      weaponGroup.userData.slashInner.material.opacity=trailA*0.4;
      weaponGroup.userData.slashInner.rotation.z=
        (weapon.swingDir||1)>0?0.8-sweep*1.92:-0.8+sweep*1.92;
    }
  }
}
/* ---- weapon sounds ---- */
/* the katana cutting through: air whoosh, a wet tear
   as the edge passes, and a thin metallic ring after.
   Heavier with combo stage and with bodies cut. */
var _slashSndAt=0;
function sndSlash(stage,hits){
  var now=(typeof performance!=="undefined"?performance.now():0);
  if(now-_slashSndAt<60)return;_slashSndAt=now;
  var st=stage||1,h=Math.min(hits||0,12);
  var heavy=1+st*0.08+h*0.05;
  if(!playSfx("slash",Math.min(0.85,0.55*heavy),0,
      rand(0.94,1.05)+st*0.02)){
    noiseSweep(0.2,4600,620,0.2*heavy,"bandpass",0,null,null,2.6);
    noiseSweep(0.26,1500,260,0.13*heavy,"lowpass",0.03);
  }
  if(h>0){
    playSfx("hit",Math.min(0.8,0.4+h*0.05),0,
      rand(0.85,0.98),null,0.03);
    playSfx("slime",Math.min(0.5,0.22+h*0.03),0,
      rand(0.8,0.95),null,0.04);
    tone(150,52,0.22,"sine",Math.min(0.26,0.09+h*0.018),0.04);
  }
}
/* arrows thudding home, ブスブス: a deep body thump, a
   wet puncture burst and the shaft's short twang.
   Stacked hits in one volley deepen one sound instead
   of spawning hundreds. */
var _bowHitAt=0,_bowHitStack=0;
function sndBowHit(pan){
  var now=(typeof performance!=="undefined"?performance.now():0);
  _bowHitStack=Math.min(10,_bowHitStack+1);
  if(now-_bowHitAt<75)return;
  _bowHitAt=now;
  var n=_bowHitStack;_bowHitStack=0;
  var v=Math.min(0.42,0.2+n*0.035);
  if(!playSfx("hit",Math.min(0.85,v*1.9),pan,rand(0.9,1.05))){
    tone(118,42,0.24,"sine",v,0,pan);
    noiseSweep(0.16,1100,220,v*0.8,"lowpass",0,pan);
  }
  playSfx("slime",Math.min(0.55,v*1.15),pan,rand(0.85,1),null,0.015);
  tone(118,42,0.24,"sine",v*0.7,0,pan);
  if(n>=4)tone(88,36,0.32,"sine",v*0.8,0.07,pan);
}
/* attack telegraph cues, one voice per kind */
var _atkCueAt=0;
function sndAtkCue(g,dist,kind){
  var now=(typeof performance!=="undefined"?performance.now():0);
  if(now-_atkCueAt<120)return;_atkCueAt=now;
  var pan=relPan(g.x,g.z)*0.8;
  var v=clamp(1.1-dist/30,0.15,1)*(g.isBoss?1.3:1);
  if(kind==="swift"){
    if(!playSfx("hurt",0.34*v,pan,1.5))
      tone(900,1500,0.3,"sawtooth",0.1*v,0,pan);
  }else if(kind==="brute"||kind==="tough"){
    if(!playSfx("ogre",0.5*v,pan,kind==="tough"?0.8:0.92))
      tone(120,60,0.55,"sine",0.24*v,0,pan);
  }else if(kind==="still"){
    if(!playSfx("alien",0.4*v,pan,0.9)){
      tone(1560,1560,0.7,"sine",0.09*v,0,pan);
      tone(2340,2340,0.7,"sine",0.05*v,0,pan);
    }
  }else if(kind==="screamer"){
    if(!playSfx("scream2",0.36*v,pan,1.12))
      tone(700,1150,0.45,"sawtooth",0.12*v,0,pan);
  }else if(!playSfx("shade",0.36*v,pan,rand(0.95,1.1)))
    noiseSweep(0.3,1800,900,0.1*v,"bandpass",0,pan);
}
function sndAtkSwing(g,dist,kind){
  var pan=relPan(g.x,g.z)*0.8;
  var v=clamp(1.1-dist/26,0.1,1);
  if(!playSfx("swish",0.55*v,pan,kind==="brute"?0.72:0.95))
    noiseSweep(0.24,kind==="brute"?1600:3000,380,
      0.2*v,"bandpass",0,pan,null,2.2);
  if(kind==="brute")tone(84,36,0.4,"sine",0.3*v,0.03,pan);
}
function sndAtkSlam(g,dist){
  var pan=relPan(g.x,g.z)*0.8;
  var v=clamp(1.15-dist/30,0.12,1);
  playSfx("slam",0.75*v,pan,0.85);
  playSfx("lowboom",0.4*v,pan,1.15,null,0.02);
  tone(72,30,0.55,"sine",0.42*v,0,pan);
}
function sndAtkCharge(g,dist){
  var pan=relPan(g.x,g.z)*0.8;
  var v=clamp(1.1-dist/28,0.12,1);
  if(!playSfx("monster",0.5*v,pan,1.25))
    noiseSweep(0.4,700,2600,0.18*v,"bandpass",0,pan,null,2);
  noiseSweep(0.4,700,2600,0.1*v,"bandpass",0,pan,null,2);
}
function sndAtkBeam(g,dist){
  var pan=relPan(g.x,g.z)*0.8;
  var v=clamp(1.1-dist/34,0.12,1);
  if(!playSfx("beam",0.5*v,pan,0.92)){
    tone(1960,320,0.42,"sawtooth",0.16*v,0,pan);
    noiseSweep(0.4,3400,500,0.14*v,"bandpass",0,pan,null,3);
  }
}
function sndAtkScream(g,dist){
  var pan=relPan(g.x,g.z)*0.8;
  var v=clamp(1.15-dist/30,0.12,1);
  if(!playSfx("scream2",0.62*v,pan,rand(0.98,1.08))){
    tone(1480,430,0.7,"sawtooth",0.2*v,0,pan);
    noiseSweep(0.65,3000,700,0.15*v,"bandpass",0,pan,null,2);
  }
}
function sndWeaponSwitch(kind){
  if(kind==="katana"){
    if(!playSfx("unsheathe",0.5,0,1))
      noiseSweep(0.3,1800,3400,0.09,"bandpass",0,null,null,3);
  }else if(!playSfx("switch",0.4,0,1)){
    noiseHit(0.05,1400,0.12,"bandpass");
    noiseHit(0.05,1900,0.1,"bandpass",0.14);
  }
}
var _hurtSndAt=0,_downSndAt=0;
function sndGhostHurt(g){
  var now=(typeof performance!=="undefined"?performance.now():0);
  if(now-_hurtSndAt<90)return;_hurtSndAt=now;
  var pan=relPan(g.x,g.z)*0.7;
  var k=(typeof kindOf==="function")?kindOf(g):null;
  var frac=g.maxHp?clamp(g.hp/g.maxHp,0,1):0.5;
  /* the voice drops as her health does; the tough and the
     brute answer lower and heavier, the swift higher */
  var rate=(0.82+frac*0.35)*
    (k&&k.id==="brute"?0.68:k&&k.id==="tough"?0.8:
     k&&k.id==="swift"?1.45:k&&k.id==="screamer"?1.25:1);
  var voice=(k&&(k.id==="brute"||k.id==="tough"))?"ogre":
    (k&&k.id==="screamer")?"scream2":"hurt";
  if(!playSfx(voice,k&&k.strong?0.55:0.44,pan,rate)){
    var base=880*rate;
    tone(base,base*0.38,0.42,"sawtooth",0.12,0,pan);
    noiseSweep(0.4,1600,700,0.1,"bandpass",0,pan,null,2);
  }
  if(k&&k.id==="brute")tone(74,34,0.34,"sine",0.2,0,pan);
}
function sndScreamCall(g,dist){
  var pan=relPan(g.x,g.z)*0.8;
  var v=clamp(1.15-dist/85,0.12,1);
  if(!playSfx("ghostvoice",0.72*v,pan,rand(0.96,1.05))){
    tone(1320,390,0.95,"sawtooth",0.2*v,0,pan);
    noiseSweep(0.9,2800,760,0.16*v,"bandpass",0.02,pan,null,2);
  }
  playSfx("scream2",0.4*v,pan,0.94,null,0.06);
}
/* swift: the bridge thing comes at you screaming --
   gyaa. The wail recording pitched up when its global
   gate is free, a synth shriek otherwise; no new
   asset, so title preload is untouched. One scream
   at a time across the whole pack, volume falls
   with distance, per-ghost cooldown in the AI. */
var _swiftScreamAt=0;
function sndSwiftScream(g,dist){
  if(!AC)return;
  var now=(typeof performance!=="undefined"?performance.now():0);
  if(now-_swiftScreamAt<2400)return;
  _swiftScreamAt=now;
  var pan=relPan(g.x,g.z)*0.8;
  var v=clamp(1.12-dist/36,0.08,1);
  if(_sfxBufs.wail&&
     AC.currentTime-(sampleClock.wail??-10)>=3.1){
    playSfx("ghostvoice",0.62*v,pan,rand(1.32,1.48));
    noiseSweep(0.5,3400,1100,0.07*v,"bandpass",0.03,pan,null,2);
  }else{
    tone(950,1750,0.14,"sawtooth",0.13*v,0,pan);
    tone(1750,640,0.55,"sawtooth",0.15*v,0.12,pan);
    tone(2380,900,0.5,"triangle",0.06*v,0.12,pan);
    noiseSweep(0.6,3200,900,0.1*v,"bandpass",0.05,pan,null,2);
  }
}
/* tough: the people packed in the wall groan together
   -- several low voices at slightly different pitches
   starting a beat apart, muffled as if through plaster.
   The wail recording pitched right down when its gate
   is free, detuned synth voices otherwise; no new
   asset. One groan at a time across all walls, volume
   falls with distance, per-ghost cooldown in the AI. */
var _wallGroanAt=0;
function sndWallGroan(g,dist){
  if(!AC)return;
  var now=(typeof performance!=="undefined"?performance.now():0);
  if(now-_wallGroanAt<6000)return;
  _wallGroanAt=now;
  var pan=relPan(g.x,g.z)*0.8;
  var v=clamp(1.05-dist/32,0.06,1);
  if(_sfxBufs.wail&&
     AC.currentTime-(sampleClock.wail??-10)>=3.1)
    playSfx("ghostvoice",0.34*v,pan,rand(0.52,0.62));
  [98,117,147,175].forEach(function(fr,i){
    var f=fr*rand(0.94,1.06);
    tone(f,f*0.72,1.5,"sawtooth",0.05*v,i*0.19,pan);
    tone(f*2.02,f*1.45,1.3,"triangle",0.028*v,i*0.19+0.03,pan);});
  noiseSweep(1.6,520,210,0.07*v,"lowpass",0.05,pan,null,1.2);
}
/* the kill sound changes with what died: pitch by kind,
   deeper with respawn level, brighter with the streak,
   and the boss gets a bell and a fall that fills the ear */
function sndGhostDown(g){
  var now=(typeof performance!=="undefined"?performance.now():0);
  if(now-_downSndAt<130&&!(g&&g.isBoss))return;
  _downSndAt=now;
  var kind=g?attackKindOf(g):"normal";
  var base={normal:1175,swift:1560,brute:620,tough:480,
    screamer:1390,still:880}[kind]||1175;
  var rank=g?Math.min(10,g.respawnCount||0):0;
  base*=Math.pow(0.94,rank);
  var streak=(typeof challenge!=="undefined"?
    Math.min(12,challenge.killStreak||0):0);
  base*=1+streak*0.03;
  var pan=g?relPan(g.x,g.z)*0.7:0;
  if(g&&g.isBoss){
    playSfx("ghostvoice",0.8,pan,0.72);
    playSfx("gong",0.7,pan,0.9,null,0.05);
    tone(64,28,1.2,"sine",0.42,0,pan);
    noiseSweep(1.5,2400,180,0.18,"bandpass",0,pan,null,1.6);
    if(typeof sndBell==="function")sndBell();
    return;
  }
  var downRate=clamp(base/1175,0.55,1.5);
  if(!playSfx(kind==="screamer"?"scream2":"shade",
      0.52,pan,downRate)){
    tone(base,base*0.2,0.8,"sawtooth",0.15,0,pan);
    noiseSweep(0.85,2600,500,0.15,"bandpass",0,pan,null,1.8);
  }
  playSfx("slime",0.3,pan,0.8,null,0.05);
  noiseSweep(1.1,600,160,0.1,"lowpass",0.08,pan);
  if(kind==="brute"||kind==="tough")
    tone(70,30,0.5,"sine",0.3,0.02,pan);
  if(streak>=5)tone(base*2,base*2.4,0.3,"triangle",0.07,0.1,pan);
}

/* ---- the rest of her: extra ghosts in free and story play ----
   One was too few and the stage felt empty, so the hunt is now a
   small pack. The named ghost keeps the full AI; the others patrol
   the barriers you still need (never your live position), and find
   you only by sight or sound, exactly like her. A barrier ends
   every hunt at once. Counts rise with level, stage size and
   episode, so the large stage is not the emptier one. */

/* ---------- safe areas (結界) visuals ---------- */
var safeVisuals=[];
/* one shared barrier light, moved to the nearest zone: three or
   four always-on point lights taxed every fragment on the phone,
   and distant zones read through emissive ring and seal anyway */
var safeLight=new THREE.PointLight(0x6fc4f0,0,11,1.8);
safeLight.position.set(0,1.8,0);safeLight.visible=false;scene.add(safeLight);
function buildSafeVisuals(){
  /* remove the previous set (challenge barriers come and go;
     leaving old circles behind was a slow leak of draws) */
  safeVisuals.forEach(function(v){
    if(v.group&&v.group.parent)v.group.parent.remove(v.group);
    (v.posts||[]).forEach(function(post){
      if(post.parent)post.parent.remove(post);});
  });
  safeVisuals=[];
  W.safeZones.forEach(function(sz){
    var g=new THREE.Group();g.position.set(sz.x,0,sz.z);W.group.add(g);
    var ringMat=new THREE.MeshLambertMaterial({color:0xd8f2ff,emissive:0x6fc4f0,
      emissiveIntensity:1.5,transparent:true,opacity:0.9});
    var ring=new THREE.Mesh(new THREE.TorusGeometry(sz.r,0.045,6,32),ringMat);
    ring.rotation.x=Math.PI/2;ring.position.y=0.09;g.add(ring);
    var sealMat=new THREE.MeshBasicMaterial({map:TEX.seal(),transparent:true,opacity:0.34,
      depthWrite:false,side:THREE.DoubleSide});
    var seal=new THREE.Mesh(new THREE.CircleGeometry(sz.r,24),sealMat);
    seal.rotation.x=-Math.PI/2;seal.position.y=0.05;seal.renderOrder=2;g.add(seal);
    var stoneMat=buildSafeVisuals._stoneMat||
      (buildSafeVisuals._stoneMat=mat(0x5c6660,0.95));
    var orbMat=new THREE.MeshLambertMaterial({color:0xe4f6ff,emissive:0x6fc4f0,
      emissiveIntensity:1.7});
    var posts=[];
    for(var i=0;i<4;i++){
      var a=i*Math.PI/2+Math.PI/4,px=Math.cos(a)*sz.r,pz=Math.sin(a)*sz.r;
      var post=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.2,1.5,8),stoneMat);
      /* stage child at world position: mergeStaticStage folds all
         forty posts into a few cell meshes instead of forty draws */
      post.position.set(sz.x+px,0.75,sz.z+pz);post.castShadow=true;
      W.group.add(post);posts.push(post);
      var orb=new THREE.Mesh(new THREE.SphereGeometry(0.2,8,6),orbMat);
      orb.position.set(px,1.68,pz);g.add(orb);
    }
    // rising particles
    var pn=8,ppos=new Float32Array(pn*3),pseed=[];
    for(var k=0;k<pn;k++){
      var pa=rand(0,Math.PI*2),pr=rand(0.4,sz.r-0.3);
      ppos[k*3]=Math.cos(pa)*pr;ppos[k*3+1]=rand(0,3);ppos[k*3+2]=Math.sin(pa)*pr;
      pseed.push(rand(0.25,0.7));
    }
    var pg=new THREE.BufferGeometry();
    pg.setAttribute("position",new THREE.BufferAttribute(ppos,3));
    var pMat=new THREE.PointsMaterial({map:softDotTexture(),color:0xbfe8ff,size:0.16,
      transparent:true,opacity:0.55,depthWrite:false,blending:THREE.AdditiveBlending});
    var points=new THREE.Points(pg,pMat);points.renderOrder=4;g.add(points);
    safeVisuals.push({group:g,posts:posts,ringMat:ringMat,sealMat:sealMat,seal:seal,
      orbMat:orbMat,points:points,pMat:pMat,pseed:pseed,state:"active"});
  });
}
function setSafeVisual(i,state,pulse,dt,time){
  var v=safeVisuals[i];if(!v)return;
  perfCounters.safeVisualCalls++;
  v.state=state;
  v.seal.rotation.z=time*0.05*(i%2?1:-1);
  var pos=v.points.geometry.attributes.position;
  for(var k=0;k<v.pseed.length;k++){
    var y=pos.getY(k)+v.pseed[k]*dt;
    if(y>3.1)y=0.05;
    pos.setY(k,y);
  }
  pos.needsUpdate=true;
  if(state==="active"){
    /* challenge: a red ring, because she comes out of
       it. The old blue shelter colour is gone with the
       shelter. */
    var spawnRing=game.flow==="challenge";
    v.ringMat.emissive.setHex(spawnRing?0xd42a12:0x6fc4f0);
    v.ringMat.color.setHex(spawnRing?0xffd9c9:0xd8f2ff);
    v.ringMat.emissiveIntensity=1.05+pulse*0.35;
    v.sealMat.opacity=0.3+pulse*0.1;
    v.orbMat.emissive.setHex(spawnRing?0xd42a12:0x6fc4f0);
    v.orbMat.emissiveIntensity=1.5+pulse*0.5;
    v.pMat.opacity=0.65;
  }else if(state==="stepped"){
    /* stepped on: the blue turns to a steady pale gold */
    v.ringMat.emissive.setHex(0xe8d9ae);v.ringMat.color.setHex(0xf4ecd4);
    v.ringMat.emissiveIntensity=1.25+pulse*0.25;
    v.sealMat.opacity=0.4+pulse*0.08;
    v.orbMat.emissive.setHex(0xe8d9ae);v.orbMat.emissiveIntensity=1.5+pulse*0.3;
    v.pMat.opacity=0.6;
  }else if(state==="warn"){
    v.ringMat.emissive.setHex(0xeaf6ff);v.ringMat.color.setHex(0xffffff);
    v.ringMat.emissiveIntensity=0.9+pulse*1.4;
    v.sealMat.opacity=0.2+pulse*0.28;
    v.orbMat.emissive.setHex(0xeaf6ff);v.orbMat.emissiveIntensity=1.05+pulse*1.3;
    v.pMat.opacity=0.5;
  }else{
    v.ringMat.emissive.setHex(0x333338);v.ringMat.color.setHex(0x5a5a60);
    v.ringMat.emissiveIntensity=0.4;
    v.sealMat.opacity=0.05;
    v.orbMat.emissive.setHex(0x222226);v.orbMat.emissiveIntensity=0.3;
    v.pMat.opacity=0.04;
  }
}

/* ================= ghost model =================
   Deliberately wrong proportions: a head taller than the player, arms
   that reach past the knees, uneven shoulders, a neck that tilts in
   snaps. The face is mostly hair; one cheek and a dark socket show. */
var ghostGroup=new THREE.Group();
var ghostParts={};
(function buildGhost(){
  var dressTex=pbrTex("shroud","diff",1,1);
  /* opaque cloth, not glass: the old transparent dress plus a strong
     additive rim read as a blue mannequin in every close shot */
  var bodyMat=physMat({map:dressTex,bumpMap:dressTex,
    bumpScale:0.03,
    color:0x7f8178,roughness:0.96,vertexColors:true,envMapIntensity:0.35,
    sheen:0.28,sheenRoughness:0.75,sheenColor:new THREE.Color(0x8a8d84),
    emissive:0x14161a,emissiveIntensity:0.02});
  var skinTex=TEX.skin();
  var skinMat=new THREE.MeshStandardMaterial({map:skinTex,bumpMap:skinTex,bumpScale:0.018,
    color:0x9d998e,roughness:0.85,emissive:0x0c0d10,emissiveIntensity:0.03});
  var wetSkinMat=physMat({map:skinTex,bumpMap:skinTex,
    bumpScale:0.016,color:0x8f8b80,
    roughness:0.5,metalness:0.0,clearcoat:0.2,clearcoatRoughness:0.5,
    emissive:0x070f18,emissiveIntensity:0.02});
  /* the face stays in the hair's shadow: darker and rougher than
     the hands, so the flashlight finds sockets, not a pale oval */
  var faceMat=new THREE.MeshStandardMaterial({map:skinTex,bumpMap:skinTex,
    bumpScale:0.02,color:0x6e6a60,roughness:0.94,
    emissive:0x101114,emissiveIntensity:0.035});
  /* hair clumps bend in the vertex shader: the tip of each clump
     curves after the root, by its own lag factor (aLag). Rigid
     pivot rotation alone is what made the hair read as rods. */
  var hairBend={value:new THREE.Vector2(0,0)};
  ghostParts.hairBend=hairBend;
  function hairMaterial(color,rough,alphaTest){
    var tex=texVariant(TEX.hair(),1.6,1);
    var m=physMat({map:tex,bumpMap:tex,bumpScale:0.006,
      color:color,roughness:rough,metalness:0.01,vertexColors:true,
      sheen:0.45,sheenRoughness:0.66,sheenColor:new THREE.Color(0x7e97b4),
      emissive:0x121c2a,emissiveIntensity:0.13,
      alphaTest:alphaTest||0,side:THREE.DoubleSide});
    m.onBeforeCompile=function(shader){
      shader.uniforms.uHairBend=hairBend;
      shader.vertexShader="attribute float aLag;uniform vec2 uHairBend;\n"+
        shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n"+
        "float hairT=pow(clamp(1.0-uv.y,0.0,1.0),1.7);\n"+
        "transformed.x+=uHairBend.x*hairT*aLag;\n"+
        "transformed.z+=uHairBend.y*hairT*aLag;");
    };
    m.customProgramCacheKey=function(){return "hairBend";};
    return m;
  }
  var hairSolidMat=new THREE.MeshStandardMaterial({color:0x0a0d13,roughness:0.97,metalness:0.01});
  var hairClumpMat=hairMaterial(0x565c62,0.86,0);
  var hairClumpMat2=hairMaterial(0x3e444a,0.9,0);
  var hairStripMat=hairMaterial(0x4c535a,0.88,0.12);
  var darkMat=new THREE.MeshBasicMaterial({color:0x04060a});
  /* roles for the challenge kind tint; clones inherit them */
  bodyMat.userData.tintRole="dress";
  skinMat.userData.tintRole="skin";
  wetSkinMat.userData.tintRole="skin";
  faceMat.userData.tintRole="skin";
  hairSolidMat.userData.tintRole="hair";
  hairClumpMat.userData.tintRole="hair";
  hairClumpMat2.userData.tintRole="hair";
  hairStripMat.userData.tintRole="hair";

  /* dress: lathe, then deformed so it is not a doll's cone */
  var pts=[];
  [[0.05,0.1],[0.57,0.14],[0.51,0.4],[0.425,0.74],[0.34,1.02],
   [0.235,1.27],[0.255,1.47],[0.335,1.69],[0.3,1.9],[0.175,2.04],[0.07,2.1]]
    .forEach(function(p){pts.push(new THREE.Vector2(p[0],p[1]));});
  var bodyGeo=new THREE.LatheGeometry(pts,44);
  var pos=bodyGeo.attributes.position;
  for(var vi=0;vi<pos.count;vi++){
    var vx=pos.getX(vi),vy=pos.getY(vi),vz=pos.getZ(vi);
    var ang=Math.atan2(vz,vx);
    if(vy<0.55)vy+=Math.sin(ang*7+1.3)*0.11*(0.55-vy)+Math.sin(ang*3-0.6)*0.07*(0.55-vy);
    /* vertical cloth folds with real depth, deeper toward the hem;
       one side hangs heavier than the other */
    var fold=1+Math.sin(ang*9+vy*1.7)*0.068*(1.25-vy*0.42)+
      Math.sin(ang*5-vy*2.3)*0.046+
      (vx>0?Math.sin(ang*13+vy*3.1)*0.014:0);
    vx=vx*1.09*fold+Math.sin(vy*1.35)*0.052+
      (vy<1.2?(1.2-vy)*0.018:0); /* slight S-curve spine */
    vz=vz*fold*(vz>0?0.9:1.02);            /* bust/hip volume */
    pos.setXYZ(vi,vx,vy,vz);
  }
  // Place the textile seam behind the spine, not down the front.
  for(let j=0;j<pos.count;j++)bodyGeo.attributes.uv.setXY(j,bodyGeo.attributes.uv.getX(j)+.5,clamp((pos.getY(j)-.1)/2,0,1));
  var bodyCol=new Float32Array(pos.count*3);
  for(var ci2=0;ci2<pos.count;ci2++){
    var cy2=pos.getY(ci2),cang=Math.atan2(pos.getZ(ci2),pos.getX(ci2));
    var foldShade=0.82+0.18*Math.sin(cang*9+cy2*1.7);
    var hemShade=0.24+0.76*clamp((cy2-0.1)/0.98,0,1);
    var underShade=0.86+0.14*clamp(cy2/2.1,0,1);
    var cs2=foldShade*hemShade*underShade;
    bodyCol[ci2*3]=cs2*0.96;bodyCol[ci2*3+1]=cs2*0.99;bodyCol[ci2*3+2]=cs2*1.04;
  }
  bodyGeo.setAttribute("color",new THREE.BufferAttribute(bodyCol,3));
  bodyGeo.computeVertexNormals();
  var body=new THREE.Mesh(bodyGeo,bodyMat);body.name="body";
  body.castShadow=true;body.receiveShadow=true;ghostGroup.add(body);
  ghostParts.body=body;
  var rimMat=new THREE.ShaderMaterial({
    uniforms:{uColor:{value:new THREE.Color(0xaacbe4)},uStrength:{value:0.22}},
    vertexShader:"varying vec3 vN;varying vec3 vV;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);vN=normalMatrix*normal;vV=-mv.xyz;gl_Position=projectionMatrix*mv;}",
    fragmentShader:"uniform vec3 uColor;uniform float uStrength;varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.15);gl_FragColor=vec4(uColor,f*uStrength);}",
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  var rim=new THREE.Mesh(bodyGeo,rimMat);
  rim.name="rim";
  rim.scale.set(1.032,1.006,1.032);rim.renderOrder=4;rim.userData.ghostFx=1;ghostGroup.add(rim);
  ghostParts.rimMat=rimMat;ghostParts.rimMesh=rim;
  /* waist sash + collar, both slightly crooked */
  var sash=new THREE.Mesh(new THREE.TorusGeometry(0.318,0.021,8,24),
    new THREE.MeshStandardMaterial({color:0x0d1015,roughness:1}));
  sash.rotation.x=Math.PI/2+0.16;sash.rotation.y=0.2;sash.position.set(0.02,1.29,0);
  sash.scale.set(1.04,0.84,1);ghostGroup.add(sash);
  var hemMat=bodyMat.clone();hemMat.side=THREE.DoubleSide;
  hemMat.vertexColors=false;hemMat.color=new THREE.Color(0x66665f);
  var hemGeo=new THREE.CylinderGeometry(0.52,0.63,0.4,44,3,true);
  var hp=hemGeo.attributes.position;
  for(var hi=0;hi<hp.count;hi++){
    var hx=hp.getX(hi),hy=hp.getY(hi),hz=hp.getZ(hi);
    var hang=Math.atan2(hz,hx),ht=0.5-hy/0.4;
    if(ht>0.5)hy-=Math.abs(Math.sin(hang*6.5+0.8))*0.17*(ht-0.5)/0.5+Math.abs(Math.sin(hang*11+2.1))*0.05*(ht-0.5)/0.5;
    hp.setXYZ(hi,hx*(1+Math.sin(hang*5)*0.03),hy,hz*(hz>0?0.86:0.95));
  }
  hemGeo.computeVertexNormals();
  var hem=new THREE.Mesh(hemGeo,hemMat);hem.name="hem";
  hem.position.y=0.36;hem.castShadow=true;ghostGroup.add(hem);
  ghostParts.hem=hem;
  var mist=new THREE.Mesh(
    new THREE.CylinderGeometry(0.55,0.95,0.85,26,1,true),
    new THREE.MeshBasicMaterial({map:softDotTexture(),
      color:0x8fb2cc,transparent:true,opacity:0.16,
      depthWrite:false,side:THREE.DoubleSide,
      blending:THREE.AdditiveBlending}));
  mist.position.y=0.42;mist.renderOrder=5;
  mist.userData.ghostFx=1;ghostGroup.add(mist);
  ghostParts.mistSkirt=mist;
  /* torn cloth strips hanging from the hem break the cone
     silhouette; they ride the hem spring as children */
  for(var hs=0;hs<12;hs++){
    var ha=hs/12*Math.PI*2+rand(-0.14,0.14),hl=rand(0.22,0.5);
    var stripGeo=new THREE.CylinderGeometry(0.045,0.006,hl,5,4,true);
    var sp2=stripGeo.attributes.position;
    for(var sv=0;sv<sp2.count;sv++){
      var st=0.5-sp2.getY(sv)/hl;
      sp2.setX(sv,sp2.getX(sv)*(1-st*0.4)+Math.sin(st*3.4+hs)*0.03*st);
      sp2.setZ(sv,sp2.getZ(sv)*0.45+st*st*0.05);
    }
    stripGeo.translate(0,-hl/2,0);stripGeo.computeVertexNormals();
    var strip=new THREE.Mesh(stripGeo,hemMat);
    strip.position.set(Math.cos(ha)*0.55,-0.12,Math.sin(ha)*0.5);
    strip.rotation.y=-ha;strip.rotation.x=rand(-0.1,0.16);
    strip.castShadow=true;hem.add(strip);
  }
  var collar=new THREE.Mesh(new THREE.ConeGeometry(0.15,0.16,14,1,true),hemMat);
  collar.position.set(0.045,1.9,0.01);collar.rotation.z=0.1;ghostGroup.add(collar);
  /* sternum and collarbone skin inside a torn V, shoulder yoke,
     and separate skirt panels: cloth over a body, not a cone */
  var sternum=new THREE.Mesh(new THREE.ConeGeometry(0.105,0.34,10),skinMat);
  sternum.position.set(0.03,1.82,0.235);sternum.rotation.x=Math.PI;
  sternum.scale.set(0.85,1,0.32);ghostGroup.add(sternum);
  [-1,1].forEach(function(sd){
    var lapel2=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.36,0.03),hemMat);
    lapel2.position.set(0.03+sd*0.1,1.8,0.25);
    lapel2.rotation.z=sd*0.42;lapel2.rotation.x=-0.12;
    ghostGroup.add(lapel2);});
  var yoke=new THREE.Mesh(new THREE.TorusGeometry(0.27,0.045,8,22),hemMat);
  yoke.position.set(0.02,1.94,0.01);yoke.rotation.x=Math.PI/2-0.14;
  yoke.scale.set(1.18,0.82,1);ghostGroup.add(yoke);
  for(var pn=0;pn<9;pn++){
    if(pn<=4)continue;
    var pa=pn/9*Math.PI*2+0.22;
    var panel=new THREE.Mesh(
      new THREE.CylinderGeometry(0.11,0.21,1.08,6,3,true),
      pn%2?hemMat:new THREE.MeshStandardMaterial({
        map:pbrTex("silk","diff",1,1),color:0x4c4d47,roughness:0.97,
        side:THREE.DoubleSide}));
    panel.position.set(Math.cos(pa)*0.36,0.72,Math.sin(pa)*0.33);
    panel.rotation.y=-pa+Math.PI/2;
    panel.rotation.x=Math.sin(pa)*0.14;
    panel.rotation.z=-Math.cos(pa)*0.14;
    panel.scale.z=0.38;panel.castShadow=true;
    ghostGroup.add(panel);}
  /* trapezius slopes and clavicles: the neck grows out of the
     shoulders instead of the head sitting on the dress */
  [-1,1].forEach(function(sd){
    var trap=new THREE.Mesh(new THREE.SphereGeometry(0.16,12,9),skinMat);
    trap.position.set(sd*0.17,1.97,0);trap.scale.set(1.25,0.42,0.66);
    trap.rotation.z=sd*-0.42;ghostGroup.add(trap);
    var clav=new THREE.Mesh(new THREE.CylinderGeometry(0.014,0.018,0.3,6),skinMat);
    clav.position.set(sd*0.15,1.93,0.13);clav.rotation.z=sd*1.32;
    clav.rotation.y=sd*-0.25;ghostGroup.add(clav);});
  [[-0.3,1.94],[0.31,1.85]].forEach(function(sp){
    var sh=new THREE.Mesh(new THREE.SphereGeometry(0.13,14,11),hemMat);
    sh.position.set(sp[0],sp[1],0.01);sh.scale.set(1.1,0.4,0.66);
    sh.rotation.z=sp[0]<0?0.34:-0.3;
    sh.castShadow=true;ghostGroup.add(sh);});
  /* neck + head on a pivot, so the tilt can snap */
  var neckGroup=new THREE.Group();neckGroup.name="neck";neckGroup.position.set(0.05,1.94,0.01);
  ghostGroup.add(neckGroup);ghostParts.neck=neckGroup;
  var neck=new THREE.Mesh(new THREE.CylinderGeometry(0.058,0.092,0.52,12),skinMat);
  neck.position.set(0.01,0.22,0);neck.rotation.z=-0.09;neck.scale.z=0.8;neckGroup.add(neck);
  var throat=new THREE.Mesh(new THREE.SphereGeometry(0.07,10,8),skinMat);
  throat.position.set(0.015,0.3,0.045);throat.scale.set(0.72,1.5,0.6);
  neckGroup.add(throat);
  [-1,1].forEach(function(ns){
    var tendon=new THREE.Mesh(new THREE.CylinderGeometry(0.01,0.016,0.46,6),skinMat);
    tendon.position.set(ns*0.048,0.2,0.05);
    tendon.rotation.z=ns*0.18;tendon.rotation.x=-0.12;
    neckGroup.add(tendon);});
  var headGroup=new THREE.Group();headGroup.name="head";
  headGroup.position.set(0.045,0.46,0.025);
  neckGroup.add(headGroup);ghostParts.head=headGroup;
  var skull=new THREE.Mesh(new THREE.SphereGeometry(0.26,22,18),faceMat);
  skull.position.set(-0.008,0.08,0);skull.scale.set(0.66,1.16,0.78);
  skull.rotation.z=0.045;skull.castShadow=true;
  headGroup.add(skull);
  var jaw=new THREE.Mesh(new THREE.SphereGeometry(0.17,16,12),faceMat);
  jaw.position.set(0.016,-0.19,0.026);jaw.scale.set(0.54,0.8,0.56);
  jaw.rotation.z=-0.07;headGroup.add(jaw);
  /* cheekbones, brow ridge and chin give the face planes that
     catch light separately; a smooth oval is a mask, not a face */
  [-1,1].forEach(function(sd){
    var cheek=new THREE.Mesh(new THREE.SphereGeometry(0.075,12,9),faceMat);
    cheek.position.set(sd*0.105,-0.06,0.125);cheek.scale.set(0.85,0.62,0.55);
    cheek.rotation.z=sd*-0.3;headGroup.add(cheek);
    var temple=new THREE.Mesh(new THREE.SphereGeometry(0.09,11,8),faceMat);
    temple.position.set(sd*0.115,0.17,0.07);temple.scale.set(0.6,0.95,0.7);
    headGroup.add(temple);});
  var brow=new THREE.Mesh(new THREE.SphereGeometry(0.13,14,9),faceMat);
  brow.position.set(0,0.145,0.145);brow.scale.set(1.05,0.34,0.42);
  brow.rotation.z=0.05;headGroup.add(brow);
  var chin=new THREE.Mesh(new THREE.SphereGeometry(0.055,10,8),faceMat);
  chin.position.set(0.02,-0.31,0.09);chin.scale.set(0.8,0.7,0.7);
  headGroup.add(chin);
  /* face kept in darkness by the hair curtain and unlit skin,
     not by a translucent black ellipsoid over the skull: that
     shell was the alien-oval face in every close shot. Only
     deep sockets and a slit mouth show through the hair. */
  ghostParts.eyes=[];
  [-0.082,0.078].forEach(function(off,ei){
    var socket=new THREE.Mesh(new THREE.SphereGeometry(0.05,12,10),darkMat);
    socket.position.set(off,ei?0.07:0.084,0.172);
    socket.scale.set(0.82,ei?1.25:1.1,0.34);
    var lid=new THREE.Mesh(new THREE.SphereGeometry(0.042,11,8),faceMat);
    lid.position.set(off,ei?0.112:0.126,0.168);
    lid.scale.set(0.95,0.34,0.4);lid.rotation.z=ei?-0.16:0.1;
    headGroup.add(lid);
    socket.rotation.z=ei?-0.12:0.08;headGroup.add(socket);
    var glint=new THREE.Mesh(new THREE.SphereGeometry(0.0026,7,6),
      new THREE.MeshBasicMaterial({color:0x8fa2b8,transparent:true,opacity:0.22}));
    glint.userData.ghostDetail=1;socket.userData.ghostDetail=1;
    glint.position.set(off+(ei?0.006:0.01),ei?0.09:0.104,0.208);
    headGroup.add(glint);
    glint.userData.baseX=glint.position.x;glint.userData.baseY=glint.position.y;
    ghostParts.eyes.push(glint);
    var streak=new THREE.Mesh(new THREE.PlaneGeometry(0.016,0.2),
      new THREE.MeshBasicMaterial({color:0x0d0a12,transparent:true,opacity:0.5,
        depthWrite:false}));
    streak.position.set(off+(off>0?0.008:-0.012),-0.07,0.182);
    streak.rotation.z=off>0?-0.08:0.12;streak.rotation.x=0.14;
    streak.userData.ghostDetail=1;
    headGroup.add(streak);
  });
  var nose=new THREE.Mesh(new THREE.ConeGeometry(0.018,0.09,8),faceMat);
  nose.position.set(-0.004,-0.05,0.2);nose.rotation.x=1.98;nose.rotation.z=0.1;headGroup.add(nose);
  var mouthGroup=new THREE.Group();mouthGroup.name="mouth";
  mouthGroup.position.set(0.018,-0.2,0.172);mouthGroup.rotation.z=-0.13;
  headGroup.add(mouthGroup);ghostParts.mouth=mouthGroup;
  var mouthHole=new THREE.Mesh(new THREE.SphereGeometry(0.042,12,10),darkMat);
  mouthHole.scale.set(0.52,1.55,0.28);mouthGroup.add(mouthHole);
  [-1,1].forEach(function(sd){
    var lip=new THREE.Mesh(new THREE.SphereGeometry(0.032,9,7),faceMat);
    lip.position.set(sd*0.026,0.01,0.004);lip.scale.set(0.55,1.15,0.4);
    lip.rotation.z=sd*0.24;mouthGroup.add(lip);});

  /* hair as a mass of tapered, bent clumps with real volume, plus
     a few alpha wisps between them. Flat alpha strips read as
     boards at close range; clumps keep an irregular silhouette
     and each one lags at its own rate. The face stays covered
     except for one socket and a sliver of cheek. */
  var hairCapGeo=new THREE.SphereGeometry(0.29,18,14);
  var hcp=hairCapGeo.attributes.position;
  for(var hv=0;hv<hcp.count;hv++){
    var hx2=hcp.getX(hv),hy2=hcp.getY(hv),hz2=hcp.getZ(hv);
    var hang2=Math.atan2(hz2,hx2);
    var hmod=1+Math.sin(hang2*7+hy2*4)*0.045+Math.sin(hang2*13)*0.025;
    hcp.setXYZ(hv,hx2*hmod,hy2-(hy2<0?Math.abs(Math.sin(hang2*5))*0.05:0),hz2*hmod);
  }
  hairCapGeo.computeVertexNormals();
  /* cap wears the strand texture too, with the bend attribute
     the hair shader expects; a smooth solid cap was the wig line */
  var capLag=new Float32Array(hcp.count);
  var capCol=new Float32Array(hcp.count*3);
  for(var cv=0;cv<hcp.count;cv++){
    capLag[cv]=0.35;
    var cy=hcp.getY(cv),shade=0.55+0.45*clamp((cy+0.29)/0.58,0,1);
    capCol[cv*3]=shade*0.92;capCol[cv*3+1]=shade*0.97;capCol[cv*3+2]=shade;
  }
  hairCapGeo.setAttribute("aLag",new THREE.BufferAttribute(capLag,1));
  hairCapGeo.setAttribute("color",new THREE.BufferAttribute(capCol,3));
  var hairCap=new THREE.Mesh(hairCapGeo,hairClumpMat);
  hairCap.position.set(-0.02,0.26,-0.16);hairCap.scale.set(0.7,0.94,0.72);
  headGroup.add(hairCap);
  var hairBack=new THREE.Group();hairBack.name="hairBack";
  hairBack.position.set(0,0.3,-0.3);
  headGroup.add(hairBack);
  ghostParts.hairStrips=[];
  function hairClump(parent,x,y,z,len,r,ry,rx,bendX,bendZ,wisp){
    if(parent===headGroup&&z>.13&&Math.abs(x)<.12){x=x<0?x*.6-.105:x*.6+.132;bendX=x*.42;}
    len=len*rand(0.86,1.12);r=r*rand(0.72,1.28);
    var geo=new THREE.CylinderGeometry(r,r*rand(0.2,0.38),len,6,8,true);
    var gp=geo.attributes.position;
    var twist=rand(-1.5,1.5),seedA=rand(0,20);
    for(var i=0;i<gp.count;i++){
      var gy=gp.getY(i),t=0.5-gy/len;         /* 0 at root, 1 at tip */
      var ang=Math.atan2(gp.getZ(i),gp.getX(i));
      /* irregular, flattened, slowly twisting cross-section:
         a smooth round taper is a rod, this is a wet clump */
      var bulge=1+Math.sin(t*5.1+seedA)*0.22*(1-t)+
        Math.sin(ang*3+seedA)*0.16+Math.sin(ang*7-seedA)*0.05;
      var lx=gp.getX(i)*bulge*(1-t*0.22),lz=gp.getZ(i)*bulge*0.68*(1-t*0.2);
      var tw=twist*t,ct=Math.cos(tw),st2=Math.sin(tw);
      gp.setX(i,lx*ct-lz*st2+bendX*t*t+
        Math.sin(t*3.4+seedA)*0.045*t+Math.sin(t*7.3+x*30)*0.014*t);
      gp.setZ(i,lx*st2+lz*ct+bendZ*t*t+
        Math.cos(t*2.9+seedA)*0.04*t);
      if(t>0.9)gp.setY(i,gy-Math.abs(Math.sin(ang*2.5+seedA))*0.09*(t-0.9)/0.1);
    }
    geo.translate(0,-len/2,0);geo.computeVertexNormals();
    var lagArr=new Float32Array(gp.count);
    var lagVal=rand(0.55,1.4);
    for(var li=0;li<gp.count;li++)lagArr[li]=lagVal;
    geo.setAttribute("aLag",new THREE.BufferAttribute(lagArr,1));
    /* root-to-tip shading baked per vertex, tinted per clump:
       uniform colour is what made each clump a separate rod */
    var colArr=new Float32Array(gp.count*3);
    var tint=rand(0.78,1.3),warm=rand(0.9,1.0);
    for(var ci=0;ci<gp.count;ci++){
      var ct2=clamp(-gp.getY(ci)/len,0,1);
      var cs=tint*(1.12-0.78*ct2*ct2);
      colArr[ci*3]=cs*warm;colArr[ci*3+1]=cs*0.98;colArr[ci*3+2]=cs*1.05;
    }
    geo.setAttribute("color",new THREE.BufferAttribute(colArr,3));
    var pivot=new THREE.Group();pivot.position.set(x,y,z);
    pivot.userData.hairPivot=1;
    pivot.rotation.y=ry||0;pivot.rotation.x=rx||0;
    var mesh=new THREE.Mesh(geo,wisp?hairStripMat:
      (ghostParts.hairStrips.length%3===1?hairClumpMat2:hairClumpMat));
    if(wisp){mesh.scale.x=1.15;mesh.userData.ghostDetail=1;}
    mesh.userData.hairClump=ghostParts.hairStrips.length;
    mesh.castShadow=!wisp;
    pivot.add(mesh);parent.add(pivot);
    var entry={pivot:pivot,seed:rand(0,20),lag:lagVal,x:x,
      front:parent===headGroup&&z>0.1,basePosX:x,
      velX:0,velZ:0,offX:0,offZ:0,
      baseX:pivot.rotation.x,baseY:pivot.rotation.y,baseZ:rand(-0.06,0.06)};
    ghostParts.hairStrips.push(entry);
    pivot.rotation.z=entry.baseZ;
    return entry;
  }
  /* back mass: long clumps to below the waist, uneven lengths */
  [[-0.24,-0.02,1.95],[-0.16,-0.1,2.2],[-0.06,-0.14,2.34],[0.04,-0.13,2.16],
   [0.14,-0.09,2.0],[0.23,-0.03,1.82],[-0.3,0.03,1.74],[0.3,0.04,1.66],
   [-0.11,-0.16,1.6],[0.1,-0.15,1.5]].forEach(function(c){
    hairClump(hairBack,c[0],0.05,c[1],c[2],0.029,
      Math.atan2(c[0],-0.2),0.1,c[0]*0.55,-0.24,false);});
  [[-0.2,-0.06,1.85],[-0.11,-0.12,2.05],[0.0,-0.15,2.2],
   [0.09,-0.12,1.95],[0.19,-0.06,1.75],[-0.27,0.0,1.6],
   [0.27,0.01,1.5]].forEach(function(c){
    hairClump(hairBack,c[0],0.05,c[1],c[2],0.021,
      Math.atan2(c[0],-0.2),0.1,c[0]*0.55,-0.24,false);});
  /* front curtain: fine clumps parted off-centre, so one side of
     the face and the neck stay visible instead of a black wall */
  [[-0.24,0.34,0.15,1.42,-0.58],[-0.205,0.39,0.22,1.62,-0.42],
   [-0.17,0.42,0.26,1.5,-0.28],[-0.135,0.44,0.29,1.74,-0.16],
   [-0.1,0.45,0.305,1.58,-0.08],[-0.065,0.45,0.315,1.8,-0.02],
   [-0.03,0.45,0.32,1.3,0.03],[0.005,0.45,0.315,0.92,0.08],
   [0.13,0.43,0.29,1.5,0.26],[0.17,0.41,0.25,1.4,0.4],
   [0.21,0.38,0.21,1.3,0.52],[0.245,0.34,0.15,1.2,0.64],
   [-0.15,0.4,0.28,0.95,-0.22],[0.1,0.42,0.3,0.8,0.18],
   [-0.085,0.44,0.31,1.15,-0.1],[0.155,0.42,0.27,1.05,0.33]
  ].forEach(function(c){
    hairClump(headGroup,c[0],c[1],c[2],c[3],0.018,c[4],-0.13,
      c[0]*0.4,0.2,false);});
  /* second front layer, thinner, offset in depth so no flat wall */
  [[-0.21,0.37,0.21,1.34],[-0.13,0.42,0.3,1.66],[-0.05,0.44,0.33,1.46],
   [0.03,0.44,0.33,1.7],[0.13,0.42,0.3,1.4],[0.21,0.37,0.21,1.2],
   [-0.02,0.43,0.34,1.02]].forEach(function(c){
    hairClump(headGroup,c[0],c[1],c[2],c[3],0.014,c[0]*1.6,-0.16,
      c[0]*0.55,0.24,false);});
  /* sides */
  [[-0.29,0.3,0.06,1.78,-1.05],[0.29,0.3,0.06,1.68,1.05],
   [-0.28,0.34,-0.08,1.94,-1.55],[0.28,0.34,-0.08,1.86,1.55],
   [-0.3,0.26,0.14,1.44,-0.8],[0.3,0.26,0.14,1.36,0.8]].forEach(function(c){
    hairClump(headGroup,c[0],c[1],c[2],c[3],0.025,c[4],-0.04,
      c[0]*0.5,0.05,false);});
  /* cheek strands: hair falls over both cheeks, leaving one
     socket and the mouth in shadow between them */
  [[-0.095,0.44,0.31,1.25],[0.085,0.44,0.31,1.05],
   [-0.125,0.42,0.29,1.45],[0.12,0.42,0.29,1.3]].forEach(function(c){
    hairClump(headGroup,c[0],c[1],c[2],c[3],0.013,c[0]*1.7,-0.14,
      c[0]*0.45,0.22,false);});
  /* alpha wisps between clumps for strand separation */
  [[-0.16,0.41,0.31,1.56],[-0.06,0.44,0.35,1.84],[0.07,0.43,0.33,1.26],
   [0.18,0.4,0.28,1.48],[-0.26,0.35,0.15,1.62],[0.26,0.35,0.15,1.52],
   [0.0,0.44,0.36,1.38],[-0.1,0.43,0.34,1.1]
  ].forEach(function(c){
    hairClump(headGroup,c[0],c[1],c[2],c[3],0.01,c[0]*1.8,-0.15,
      c[0]*0.45,0.22,true);});
  /* fine strands all round the scalp, each falling along the
     head and shoulders; the centre front stays parted so one
     socket, cheek, mouth and the neck emerge */
  for(var fs=0;fs<44;fs++){
    var fa=fs/44*Math.PI*2+0.07;
    var fx3=Math.sin(fa)*0.265,fz3=Math.cos(fa)*0.235-0.035;
    var frontC=fz3>0.14&&Math.abs(fx3)<0.1;
    var flen=frontC?0.95+((fs*29)%5)*0.1:
      (fz3>0.05?1.4:1.78)+((fs*37)%7)*0.1;
    hairClump(headGroup,fx3,0.44-Math.abs(Math.sin(fa))*0.07,fz3,
      flen,0.009,fa,-0.08,fx3*0.28,fz3>0?0.1:-0.14,fs%3===0);
  }
  /* Hair mass under the clumps. Individual clumps alone separate
     into dotted rods with background showing through the gaps,
     worst at capture distance; a deformed lathe curtain behind
     them (front and back) makes the gaps read as deeper hair.
     The clumps on its surface still give strand separation and
     lag; the mass itself only carries silhouette and darkness. */
  function hairMass(phiStart,phiLength,profile,seed){
    var pts2=profile.map(function(q){return new THREE.Vector2(q[0],q[1]);});
    var geo=new THREE.LatheGeometry(pts2,30,phiStart,phiLength);
    var pp=geo.attributes.position;
    var lag=new Float32Array(pp.count),col=new Float32Array(pp.count*3);
    for(var vi=0;vi<pp.count;vi++){
      var vx=pp.getX(vi),vy=pp.getY(vi),vz=pp.getZ(vi);
      var ang=Math.atan2(vx,vz);
      var fold=1+Math.sin(ang*11+seed+vy*2.2)*0.035+
        Math.sin(ang*5-seed)*0.025;
      vx*=fold;vz*=fold*0.86;
      /* uneven lower edge: points of hair, not a hem line */
      if(vy<-0.9)vy-=Math.abs(Math.sin(ang*6.5+seed))*0.22*
        Math.min(1,(-vy-0.9)/0.5)+
        Math.abs(Math.sin(ang*13+seed*2))*0.07;
      pp.setXYZ(vi,vx,vy,vz);
      lag[vi]=0.8;
      var shade=0.3+0.55*clamp((vy+1.5)/2,0,1)+
        0.22*Math.sin(ang*23+seed*3)+0.1*Math.sin(ang*47-seed);
      col[vi*3]=shade*0.9;col[vi*3+1]=shade*0.96;col[vi*3+2]=shade*1.04;
    }
    geo.setAttribute("aLag",new THREE.BufferAttribute(lag,1));
    geo.setAttribute("color",new THREE.BufferAttribute(col,3));
    geo.computeVertexNormals();
    var mesh=new THREE.Mesh(geo,hairClumpMat2);
    mesh.castShadow=false;
    headGroup.add(mesh);
    return mesh;
  }
  /* front mass in two halves with a centre gap: the clumps cover
     the gap in normal play, and at capture they part through it
     so sockets and mouth emerge instead of a black curtain */
  var frontProfile=[[0.048,0.45],[0.18,0.37],[0.235,0.2],[0.225,-0.25],
    [0.25,-0.75],[0.28,-1.18],[0.3,-1.42],[0.25,-1.58]];
  ghostParts.hairFrontL=hairMass(-1.3,0.8,frontProfile,1.7);
  ghostParts.hairFrontR=hairMass(0.52,0.8,frontProfile,2.9);
  ghostParts.hairFrontL.name="hairFrontL";
  ghostParts.hairFrontR.name="hairFrontR";
  ghostParts.hairFrontL.rotation.y=-0.46;
  ghostParts.hairFrontR.rotation.y=0.46;
  ghostParts.hairFrontL.position.x=-0.11;
  ghostParts.hairFrontR.position.x=0.11;
  hairMass(Math.PI-1.25,2.5,
    [[0.14,0.56],[0.27,0.46],[0.31,0.2],[0.32,-0.3],[0.36,-0.9],
     [0.41,-1.4],[0.45,-1.72]],4.1);
  neckGroup.rotation.z=0.26;

  /* arms: uneven shoulders, too long, long fingers */
  var sleeveMat=bodyMat.clone();sleeveMat.side=THREE.DoubleSide;
  sleeveMat.vertexColors=false;sleeveMat.color=new THREE.Color(0x5c5d57);
  sleeveMat.map=dressTex;sleeveMat.bumpMap=sleeveMat.map;
  sleeveMat.bumpScale=0.03;sleeveMat.needsUpdate=true;
  var creaseMat=new THREE.MeshStandardMaterial({color:0x232a33,roughness:1});
  /* cloth fold deformation for open sleeve cylinders: radial
     folds that deepen toward the hem and a torn, uneven edge.
     Smooth cones were the doll sleeves in every close shot. */
  function clothFold(geo,h,seed){
    var pp=geo.attributes.position;
    for(var vi=0;vi<pp.count;vi++){
      var vx=pp.getX(vi),vy=pp.getY(vi),vz=pp.getZ(vi);
      var ang=Math.atan2(vz,vx),t=0.5-vy/h;
      var fold=1+Math.sin(ang*7+seed+vy*6)*0.17*t+
        Math.sin(ang*3-seed)*0.09+Math.sin(ang*11+seed)*0.035*t;
      vx*=fold;vz*=fold*0.78;
      if(t>0.8)vy-=Math.abs(Math.sin(ang*5+seed*2))*0.11*(t-0.8)/0.2;
      pp.setXYZ(vi,vx+Math.sin(t*2.6+seed)*0.02*t,vy,vz);
    }
    geo.computeVertexNormals();return geo;
  }
  ghostParts.arms=[];
  [-1,1].forEach(function(side,idx){
    var shoulder=new THREE.Group();
    shoulder.name=idx===0?"armL":"armR";
    shoulder.position.set(side*(idx===0?0.405:0.385),
      idx===0?2.0:1.875,idx===0?-0.012:0.035);
    ghostGroup.add(shoulder);
    var deltoid=new THREE.Mesh(new THREE.SphereGeometry(0.11,13,10),sleeveMat);
    deltoid.position.set(side*-0.035,-0.06,0);deltoid.scale.set(0.82,1.02,0.74);
    shoulder.add(deltoid);
    /* sleeve as a lathe: full at the shoulder, collapsing to the
       elbow, with cloth folds cut into the radius */
    var upPts=[[0.01,0.34],[0.09,0.3],[0.115,0.16],[0.1,0.0],
      [0.084,-0.16],[0.068,-0.28],[0.06,-0.34]]
      .map(function(q){return new THREE.Vector2(q[0],q[1]);});
    var upGeo=new THREE.LatheGeometry(upPts,14);
    var upp=upGeo.attributes.position;
    for(var ui=0;ui<upp.count;ui++){
      var ua=Math.atan2(upp.getZ(ui),upp.getX(ui));
      var uf=1+Math.sin(ua*6+upp.getY(ui)*7)*0.07;
      upp.setX(ui,upp.getX(ui)*uf);upp.setZ(ui,upp.getZ(ui)*uf*0.86);}
    upGeo.computeVertexNormals();
    var upper=new THREE.Mesh(upGeo,sleeveMat);
    upper.position.set(side*0.045,-0.3,0.01);upper.rotation.z=side*0.13;
    upper.castShadow=true;shoulder.add(upper);
    /* one continuous flare from shoulder to wrist: the old drape
       and cuff were two cones of different radii overlapping, and
       the step between them was the visible doll-sleeve fold */
    var drape=new THREE.Mesh(clothFold(
      new THREE.CylinderGeometry(0.121,0.176,0.765,24,10,true),0.765,side*1.7),
      sleeveMat);
    drape.position.set(side*0.07,idx===0?-0.39:-0.44,0.015);
    drape.rotation.z=side*(idx===0?0.18:0.11);
    drape.scale.set(idx===0?1.24:1.1,idx===0?0.94:1.08,0.94);
    shoulder.add(drape);
    var cuff=new THREE.Mesh(clothFold(
      new THREE.CylinderGeometry(0.11,0.155,0.36,12,3,true),0.36,side*3.1),
      sleeveMat);
    cuff.position.set(side*0.088,idx===0?-0.66:-0.74,0.02);
    cuff.rotation.z=side*(idx===0?0.16:0.08);
    cuff.scale.set(idx===0?1.3:1.12,idx===0?0.92:1.1,0.96);
    cuff.geometry.dispose();
    var elbow=new THREE.Group();
    elbow.position.set(side*0.095,idx===0?-0.6:-0.69,idx===0?0.018:0.034);
    shoulder.add(elbow);
    var elbowBall=new THREE.Mesh(new THREE.SphereGeometry(0.044,11,9),wetSkinMat);
    elbowBall.scale.set(0.8,1.25,0.8);elbow.add(elbowBall);
    var elbowSleeve=new THREE.Mesh(clothFold(
      new THREE.CylinderGeometry(0.095,0.075,0.74,11,3,true),0.74,side*5.3),
      sleeveMat);
    /* dark crease where cloth meets the elbow joint */
    var elbowCrease=new THREE.Mesh(
      new THREE.TorusGeometry(0.052,0.014,7,14),creaseMat);
    elbowCrease.rotation.x=Math.PI/2-0.35;
    elbowCrease.position.set(side*0.004,-0.02,0.006);
    elbowCrease.scale.set(1,0.82,1);elbow.add(elbowCrease);
    elbowSleeve.position.set(side*0.006,-0.28,0.004);
    elbowSleeve.rotation.z=side*0.05;elbow.add(elbowSleeve);
    /* forearm: thin, with a swell below the elbow and a wrist
       that narrows too far; flattened, never a tube */
    var foPts=[[0.01,0.4],[0.056,0.36],[0.068,0.2],[0.058,0.0],
      [0.046,-0.2],[0.036,-0.34],[0.029,-0.42]]
      .map(function(q){return new THREE.Vector2(q[0],q[1]);});
    var foGeo=new THREE.LatheGeometry(foPts,12);
    var fop=foGeo.attributes.position;
    for(var fi2=0;fi2<fop.count;fi2++){
      var fa=Math.atan2(fop.getZ(fi2),fop.getX(fi2));
      var ff=1+Math.sin(fa*5+fop.getY(fi2)*9+side)*0.06;
      fop.setX(fi2,fop.getX(fi2)*ff*0.92);
      fop.setZ(fi2,fop.getZ(fi2)*ff*0.78);}
    foGeo.computeVertexNormals();
    var fore=new THREE.Mesh(foGeo,wetSkinMat);
    fore.position.set(side*0.012,-0.36,0.01);fore.rotation.z=side*0.035;
    fore.castShadow=true;elbow.add(fore);
    /* wrist tendons */
    [-0.016,0.014].forEach(function(to){
      var tendon=new THREE.Mesh(
        new THREE.CylinderGeometry(0.006,0.004,0.2,5),wetSkinMat);
      tendon.position.set(side*0.02+to,-0.6,0.032);
      tendon.rotation.z=side*0.05;tendon.userData.ghostDetail=1;
      elbow.add(tendon);});
    var hand=new THREE.Group();
    hand.position.set(side*0.025,idx===0?-0.72:-0.8,idx===0?0.014:0.028);
    hand.rotation.z=side*(idx===0?0.08:-0.05);elbow.add(hand);
    var wristBall=new THREE.Mesh(new THREE.SphereGeometry(0.034,10,8),wetSkinMat);
    wristBall.scale.set(0.78,1.45,0.62);hand.add(wristBall);
    var palm=new THREE.Mesh(new THREE.SphereGeometry(0.078,12,10),wetSkinMat);
    palm.position.set(0,-0.11,0);palm.scale.set(0.7,1.72,0.46);hand.add(palm);
    var fingers=[];
    for(var fi=0;fi<5;fi++){
      var spread=(fi-2)*0.032+(fi===0?-side*0.02:0);
      var flen=(fi===2?0.15:(fi===0?0.09:0.125))*
        (0.88+((fi*37+idx*17)%5)*0.055)*(idx===0?1.04:0.95);
      var fbase=new THREE.Group();
      fbase.position.set(spread,-0.2,0.005);
      fbase.rotation.z=(fi-2)*0.1+(fi===0?side*0.5:0);
      fbase.rotation.x=0.22+((fi*29)%4)*0.09; /* fingers never straight */
      hand.add(fbase);
      var seg1=new THREE.Mesh(new THREE.CylinderGeometry(0.015,0.011,flen,6),wetSkinMat);
      seg1.position.y=-flen/2;seg1.userData.ghostDetail=1;fbase.add(seg1);
      var joint=new THREE.Group();joint.position.y=-flen;fbase.add(joint);
      var seg2=new THREE.Mesh(new THREE.CylinderGeometry(0.0095,0.005,flen*0.82,6),wetSkinMat);
      seg2.position.y=-flen*0.39;seg2.userData.ghostDetail=1;joint.add(seg2);
      var nail=new THREE.Mesh(new THREE.ConeGeometry(0.005,0.028,6),
        new THREE.MeshStandardMaterial({color:0x39424e,roughness:0.4}));
      nail.position.set(0,-flen*0.82,0.008);nail.rotation.x=Math.PI;
      nail.userData.ghostDetail=1;joint.add(nail);
      fingers.push({base:fbase,joint:joint,seed:rand(0,9),baseZ:fbase.rotation.z});
    }
    ghostParts.arms.push({shoulder:shoulder,elbow:elbow,hand:hand,
      drape:drape,cuff:cuff,elbowSleeve:elbowSleeve,
      drapeBaseZ:drape.rotation.z,cuffBaseZ:cuff.rotation.z,
      fingers:fingers,side:side,baseY:shoulder.position.y,baseX:shoulder.position.x});
  });

  /* bare wet feet under the hem */
  ghostParts.legs=[];
  [-1,1].forEach(function(side,idx){
    var hip=new THREE.Group();
    hip.position.set(side*(idx===0?0.155:0.14),idx===0?0.69:0.66,
      idx===0?-0.012:0.018);
    ghostGroup.add(hip);
    var thigh=new THREE.Mesh(new THREE.CylinderGeometry(0.062,0.046,0.34,9),wetSkinMat);
    thigh.position.set(0,-0.16,0);thigh.castShadow=true;hip.add(thigh);
    var knee=new THREE.Group();
    knee.position.set(side*0.008,idx===0?-0.32:-0.35,0.005);hip.add(knee);
    var kneeBall=new THREE.Mesh(new THREE.SphereGeometry(0.042,10,8),wetSkinMat);
    kneeBall.scale.set(0.85,1.3,0.85);knee.add(kneeBall);
    var shin=new THREE.Mesh(new THREE.CylinderGeometry(0.044,0.031,0.34,9),wetSkinMat);
    shin.position.set(0,-0.16,0);shin.castShadow=true;knee.add(shin);
    var foot=new THREE.Group();
    foot.position.set(side*0.01,idx===0?-0.35:-0.325,0.01);knee.add(foot);
    var sole=new THREE.Mesh(new THREE.SphereGeometry(0.11,12,9),wetSkinMat);
    sole.position.set(0,-0.05,0.08);sole.scale.set(0.46,0.24,1.6);foot.add(sole);
    for(var ti=0;ti<4;ti++){
      var toe=new THREE.Mesh(new THREE.SphereGeometry(0.019-ti*0.0025,7,6),wetSkinMat);
      toe.position.set((ti-1.5)*0.033,-0.06,0.225-Math.abs(ti-1.5)*0.012);
      toe.scale.set(0.8,0.6,1.5);toe.userData.ghostDetail=1;foot.add(toe);
    }
    foot.rotation.y=side*(idx===0?-0.22:-0.1); /* toes turned in */
    ghostParts.legs.push({hip:hip,knee:knee,foot:foot,side:side,lift:0});
  });

  /* cold light + mist + grounding shadow: the outline floats in dark */
  var glight=new THREE.PointLight(0x9fc8ee,0,7.5,2);
  glight.position.set(0,2.5,-0.55);ghostGroup.add(glight);
  ghostParts.light=glight;
  ghostParts.mist=[];
  for(var mi=0;mi<2;mi++){
    var mistMat=new THREE.MeshBasicMaterial({map:softDotTexture(),color:0x9db8dd,
      transparent:true,opacity:0.04,depthWrite:false});
    var mist=new THREE.Mesh(new THREE.PlaneGeometry(2.3-mi*0.45,2.3-mi*0.45),mistMat);
    mist.rotation.x=-Math.PI/2;mist.position.y=0.07+mi*0.16;mist.renderOrder=3;
    mist.userData.ghostFx=1;
    ghostGroup.add(mist);ghostParts.mist.push(mist);
  }
  var aura=new THREE.Sprite(new THREE.SpriteMaterial({map:softDotTexture(),
    color:0x8fb4dc,transparent:true,opacity:0.028,depthWrite:false}));
  aura.scale.set(1.7,2.5,1);aura.position.y=1.35;aura.userData.ghostFx=1;
  ghostGroup.add(aura);
  ghostParts.aura=aura;
  var gshadow=new THREE.Mesh(new THREE.PlaneGeometry(2.15,3.0),
    new THREE.MeshBasicMaterial({map:softDotTexture(),color:0x000000,
      transparent:true,opacity:0.66,depthWrite:false}));
  gshadow.name="gshadow";
  gshadow.rotation.x=-Math.PI/2;gshadow.position.set(0.08,0.025,-0.22);
  gshadow.renderOrder=1;
  ghostGroup.add(gshadow);
  ghostParts.gshadow=gshadow;
  var gpool=new THREE.Mesh(new THREE.PlaneGeometry(3.1,3.1),
    new THREE.MeshBasicMaterial({map:softDotTexture(),color:0x9fc4e4,
      transparent:true,opacity:0.05,depthWrite:false,
      blending:THREE.AdditiveBlending}));
  gpool.rotation.x=-Math.PI/2;gpool.position.y=0.04;gpool.renderOrder=2;
  gpool.userData.ghostFx=1;ghostGroup.add(gpool);
  ghostParts.gpool=gpool;
  ghostParts.bodyMat=bodyMat;ghostParts.skinMat=skinMat;ghostParts.hairBack=hairBack;
  ghostParts.hairBackBase={x:hairBack.position.x,y:hairBack.position.y,z:hairBack.position.z};
  ghostParts.bodyMesh=body;ghostParts.sash=sash;
  ghostGroup.position.set(0,-60,0);
  ghostGroup.rotation.order="YXZ";
  scene.add(ghostGroup);

  /* wet footprints left behind, fading */
  ghostParts.prints=[];
  for(var pi2=0;pi2<16;pi2++){
    var pm=new THREE.Mesh(new THREE.PlaneGeometry(0.17,0.34),
      new THREE.MeshBasicMaterial({map:softDotTexture(),color:0x060a10,
        transparent:true,opacity:0,depthWrite:false}));
    pm.rotation.x=-Math.PI/2;pm.position.y=0.052;pm.renderOrder=2;pm.visible=false;
    scene.add(pm);
    ghostParts.prints.push({mesh:pm,life:0});
  }
  ghostParts.printI=0;
  /* kind shape kit on the main body; detail clones inherit
     it, LOD bodies build their own */
  ghostParts.kit=buildKindKit(ghostGroup,headGroup,
    ghostParts.arms[0].shoulder,ghostParts.arms[1].shoulder,
    {dress:hemMat,hair:hairSolidMat,skin:skinMat});
  ghostParts.anim={prevX:0,prevZ:0,speed:0,phase:0,seenSteps:0,stepDip:0,
    headTimer:2.5,headTilt:0.34,headSnapRate:2.2,freezeCd:6,freezeT:0,
    frozenBob:0,frozenRoll:0,footSide:1,mouthOpen:0.6,
    hairSwing:0,hairVel:0,hairSide:0,hairSideVel:0,prevSpeed:0,
    hemSwing:0,hemVel:0,hemSide:0,hemSideVel:0,
    armLag:0,armLagVel:0,prevYaw:0,yawRate:0,body:GHOST_BODY.chaser};
})();

/* Presentation only: reads ghost/player state, never writes AI state.
   Irregular gait, freeze-and-stare moments, head snaps, reaching arms. */
function updateGhostVisual(dt,time,dist){
  ghostGroup.visible=true;
  var A=ghostParts.anim,B=A.body||GHOST_BODY.chaser;
  var jerky=B.style==="jerky";
  var chasing=ghost.state==="chase";
  var caughtMode=(typeof game!=="undefined"&&game.mode==="caught");
  var vx=dt>0?(ghost.x-A.prevX)/dt:0, vz=dt>0?(ghost.z-A.prevZ)/dt:0;
  A.prevX=ghost.x;A.prevZ=ghost.z;
  var rawSpeed=Math.min(9,Math.sqrt(vx*vx+vz*vz));
  
  A.speed=lerp(A.speed,rawSpeed,1-Math.exp(-5*dt));
  var speedF=clamp(A.speed/5.5,0,1);
  var yawDelta=ghost.ry-A.prevYaw;
  while(yawDelta>Math.PI)yawDelta-=Math.PI*2;
  while(yawDelta<-Math.PI)yawDelta+=Math.PI*2;
  A.prevYaw=ghost.ry;
  A.yawRate=lerp(A.yawRate||0,dt>0?clamp(yawDelta/dt,-4,4):0,Math.min(1,dt*7));
  var accelNow=dt>0?clamp((A.speed-A.prevSpeed)/dt,-8,8):0;
  A.prevSpeed=A.speed;
  /* secondary-motion springs: hair, hem and arms answer acceleration
     and turning late, each with its own delay. Complete synchrony is
     what made the body read as a doll. */
  A.hairVel+=(-A.hairSwing*24-accelNow*0.14*B.hairLag-A.hairVel*4.2)*dt;
  A.hairSwing=clamp(A.hairSwing+A.hairVel*dt,-0.42,0.42);
  A.hairSideVel+=(-A.hairSide*20-A.yawRate*0.34*B.hairLag-A.hairSideVel*3.8)*dt;
  A.hairSide=clamp(A.hairSide+A.hairSideVel*dt,-0.34,0.34);
  A.hemVel+=(-A.hemSwing*14-accelNow*0.045*B.hemSway-A.hemVel*3.2)*dt;
  A.hemSwing=clamp(A.hemSwing+A.hemVel*dt,-0.3,0.3);
  A.hemSideVel+=(-A.hemSide*12-A.yawRate*0.16*B.hemSway-A.hemSideVel*3.0)*dt;
  A.hemSide=clamp(A.hemSide+A.hemSideVel*dt,-0.24,0.24);
  A.armLagVel+=(-A.armLag*18-accelNow*0.05-A.yawRate*0.12-A.armLagVel*4.0)*dt;
  A.armLag=clamp(A.armLag+A.armLagVel*dt,-0.3,0.3);
  A.phase+=dt*(1.1+A.speed*1.55)*(chasing?1.22:1)*(A.gait||1);
  if(ghost.stepEvent>A.seenSteps){
    A.seenSteps=ghost.stepEvent;
    A.stepDip=1;A.footSide*=-1;
    var leg=ghostParts.legs[A.footSide>0?1:0];
    if(leg)leg.lift=1;
    /* leave a wet footprint where the foot landed */
    var pr=ghostParts.prints[ghostParts.printI++%ghostParts.prints.length];
    var fx2=Math.sin(ghost.ry),fz2=Math.cos(ghost.ry);
    pr.mesh.position.set(
      ghost.x+fx2*0.32+fz2*0.15*A.footSide,
      groundHeightAt(ghost.x,ghost.z)+0.052,
      ghost.z+fz2*0.32-fx2*0.15*A.footSide);
    pr.mesh.rotation.z=-ghost.ry;
    pr.mesh.visible=true;
    pr.life=1;
  }
  A.stepDip=Math.max(0,A.stepDip-dt*3.2);
  ghostParts.prints.forEach(function(pr){
    if(pr.life>0){pr.life=Math.max(0,pr.life-dt/7);
      pr.mesh.material.opacity=pr.life*0.42;
      if(pr.life<=0)pr.mesh.visible=false;}
  });

  /* freeze-and-stare: body stops swaying, head turns to you */
  A.freezeCd-=dt;
  
  /* being looked at is what stops her: catch her in the middle
     of the frame and the walk dies mid-step, head already turning */
  var lookDot=0;
  if(dist>0.5&&typeof player!=="undefined"){
    var pfx=-Math.sin(camYawNow()),pfz=-Math.cos(camYawNow());
    lookDot=(pfx*(ghost.x-player.x)+pfz*(ghost.z-player.z))/dist;
  }
  var watched=lookDot>0.84&&dist>4.5&&dist<20;
  if(A.freezeT>0)A.freezeT-=dt;
  else if(!caughtMode&&!reducedMotion&&
          (A.freezeCd<=0||(watched&&A.freezeCd<2.5))&&A.speed>1.1&&
          (ghost.state==="wander"||ghost.state==="alert")&&dist>4.5&&dist<17){
    A.freezeT=rand(0.55,0.95);
    A.freezeCd=(watched?rand(3.5,7):rand(7,15))/Math.max(0.3,B.freezeMul);
    A.frozenBob=ghostGroup.position.y;A.frozenRoll=ghostGroup.rotation.z;
    A.headTilt=[-0.46,-0.2,0.24,0.5][(Math.random()*4)|0];
    A.headSnapRate=16;
  }
  var frozen=A.freezeT>0;

  /* position / lean / roll */
  /* smooth ghosts glide at a constant height; jerky ghosts drop
     with each footfall, so the body and the sound land together */
  var bob=reducedMotion?0.05:(jerky?
    0.04+Math.sin(A.phase*2)*0.02*speedF-A.stepDip*0.055+Math.sin(time*0.9)*0.008:
    0.075+Math.sin(time*1.7)*0.012+Math.sin(A.phase)*0.006*speedF);
  if(frozen)bob=A.frozenBob;
  /* chase lunge: the body surges on each footfall when she is
     close, so the last metres arrive in pulses, not a glide.
     Presentation only — her real position never moves. */
  var lunge=(chasing&&!reducedMotion&&dist<10)?
    Math.max(0,Math.sin(A.phase*2))*0.14*clamp(1-dist/10,0,1):0;
  var scare=(typeof game!=="undefined"&&game.shock>0.45&&dist<15&&
    !caughtMode)?clamp(game.shock,0,1):0;
  ghostGroup.position.set(ghost.x+Math.sin(ghost.ry)*lunge,
    groundHeightAt(ghost.x,ghost.z)+bob-lunge*0.22,
    ghost.z+Math.cos(ghost.ry)*lunge);
  ghostGroup.rotation.y=ghost.ry-A.yawRate*0.035+(reducedMotion?0:Math.sin(time*0.66)*0.032);
  var mainStagger=(typeof challenge!=="undefined"&&challenge.active&&
    challenge.mainGhost&&challenge.mainGhost.staggerT>0)?
    clamp(challenge.mainGhost.staggerT/0.8,0,1):0;
  var leanT=(chasing?0.21:(ghost.state==="alert"||ghost.state==="search")?0.08:0.04)+B.lean*0.45+lunge*0.55+scare*0.1-mainStagger*0.42;
  if(ghostTypeOf().id==="approacher")leanT+=clamp(1-dist/16,0,1)*0.12;
  leanT+=speedF*0.05-mainStagger*0.25;
  var mainKind=(typeof challenge!=="undefined"&&challenge.active&&
    challenge.mainGhost)?challenge.mainGhost:null;
  var mainScream=mainKind&&mainKind.screamT>0?
    clamp(mainKind.screamT/0.95,0,1):0;
  var mkd=mainKind?kindOf(mainKind):null;
  /* still on the full model: same broken-joint cycles
     as the pooled bodies, here with elbows, wrists,
     knees and ankles to break as well. Joint time
     stops while she is watched or frozen, so the
     whole wrong pose holds still under your gaze;
     every term feeds a lerp target, never a raw
     per-frame addition, so transitions stay smooth. */
  var isStillMain=!!(mkd&&(mkd.id==="still"||
    (mainKind&&mainKind.bossKindId==="still")));
  if(isStillMain)A.jointT=(A.jointT||0)+
    ((frozen||(mainKind&&mainKind.watched))?0:dt);
  var mjt=(A.jointT||0)+
    (mainKind?mainKind.index*2.39:0);
  var mj1=isStillMain?Math.tanh(3.4*Math.sin(mjt*0.53)):0;
  var mj2=isStillMain?Math.tanh(3.4*Math.sin(mjt*0.37+2.1)):0;
  var mj3=isStillMain?Math.tanh(3.4*Math.sin(mjt*0.71+4.2)):0;
  var mjAtk=(mainKind&&(mainKind.atkPhase===1||
    mainKind.atkPhase===2||mainKind.flameChargeT>0))?0.25:1;
  if(mainKind)leanT+=mkd.lean-mainScream*0.36+mj1*0.09+
    (mkd.wriggle?Math.sin(A.phase*2.3+1)*0.1:0);
  /* attack pose on the nearest body, same envelope
     as the pooled bodies */
  var mainAtkEnv=mainKind&&mainKind.atkPoseT>0?
    Math.sin(Math.PI*(1-mainKind.atkPoseT/
      (mainKind.atkPoseMax||0.45))):0;
  var mainAtkKind=mainKind?
    (mainKind.bossKindId||mkd.id):null;
  if(mainKind&&mainKind.atkPhase===1&&
     mainAtkKind==="tough")leanT-=0.14;
  if(mainAtkKind==="tough")leanT+=mainAtkEnv*0.62;
  if(mainAtkKind==="normal")leanT+=mainAtkEnv*0.3-
    (mainKind&&mainKind.atkPhase===1?0.08:0);
  if(mainAtkKind==="swift"&&mainKind&&
     mainKind.atkPhase===2)leanT+=0.3;
  if(mainAtkKind==="screamer")leanT+=mainAtkEnv*0.22+
    ((mainKind&&(mainKind.atkPhase===1||
      mainKind.atkPoseT>0))?
      Math.sin(time*19+1)*0.07:0);
  ghostGroup.rotation.x=lerp(ghostGroup.rotation.x,leanT,1-Math.exp(-(chasing?5:2.6)*dt));
  var rollT=reducedMotion?0.02:0.035+Math.sin(A.phase)*0.05*speedF*(mkd?(mkd.sway||1):1)+Math.sin(time*1.31)*0.02+clamp(A.yawRate,-2,2)*0.035+
    (mkd&&mkd.wriggle?Math.sin(A.phase*2.3)*0.17:0)+
    (mkd&&mkd.kit&&mkd.kit.bridge?Math.sin(A.phase*1.6)*0.075:0)+
    (mkd&&mkd.kit&&mkd.kit.wall?Math.sin(time*0.8)*0.02:0)+
    (mkd&&mkd.id==="brute"?Math.sin(A.phase*0.82)*0.1*speedF:0)+
    (mainAtkKind==="screamer"&&mainKind&&
      (mainKind.atkPhase===1||mainKind.atkPoseT>0)?
      Math.sin(time*23)*0.1:0)+
    mj3*0.14+
    mainStagger*Math.sin(time*27)*0.11;
  if(frozen)rollT=A.frozenRoll;
  ghostGroup.rotation.z=lerp(ghostGroup.rotation.z,rollT,1-Math.exp(-4*dt));

  /* head: tilt snaps at irregular intervals, gaze finds the player */
  A.headTimer-=dt;
  if(A.headTimer<=0){
    A.headTimer=rand(2.2,6.5);
    A.headTilt=[-0.44,-0.24,-0.08,0.18,0.36,0.52][(Math.random()*6)|0];
    A.headSnapRate=jerky?(Math.random()<0.6?16:3):(Math.random()<0.18?13:1.7);
  }
  var menuModeEarly=typeof game!=="undefined"&&
    (game.mode==="title"||game.mode==="menu");
  var neckTilt=(A.headTilt+(A.tiltBase||0)+
    (mkd?(mkd.neck-0.36):0)+(chasing?-0.1:0)-scare*0.22)*
    (menuModeEarly?0.36:1);
  /* swift: the face stays level and locked on you;
     the random head-tilt snaps would break the stare */
  if(mkd&&mkd.kit&&mkd.kit.bridge)neckTilt*=0.3;
  /* still: the neck hangs broken to one side, easing
     between two wrong tilts on the joint cycle */
  if(isStillMain)neckTilt+=
    Math.tanh(7*Math.sin(mjt*0.9))*0.5+0.2*mj1;
  ghostParts.neck.rotation.z=lerp(ghostParts.neck.rotation.z,neckTilt,
    Math.min(1,dt*(isStillMain?3.2:A.headSnapRate)));
  ghostParts.neck.rotation.x=lerp(ghostParts.neck.rotation.x||0,
    (mkd?(mkd.neckPitch||0):0)+
    (isStillMain?0.52+0.22*mj2:0),Math.min(1,dt*4));
  var menuMode=typeof game!=="undefined"&&
    (game.mode==="title"||game.mode==="menu");
  var gazeX=menuMode?camera.position.x:player.x;
  var gazeZ=menuMode?camera.position.z:player.z;
  var toPlayer=Math.atan2(gazeX-ghost.x,gazeZ-ghost.z);
  var relYaw=toPlayer-ghost.ry;
  while(relYaw>Math.PI)relYaw-=Math.PI*2;
  while(relYaw<-Math.PI)relYaw+=Math.PI*2;
  var waiting=menuMode||(!chasing&&!caughtMode&&dist<8.5&&
    typeof playerProtected==="function"&&playerProtected());
  var isSwiftMain=!!(mkd&&mkd.kit&&mkd.kit.bridge);
  var staring=chasing||ghost.seesNow||frozen||waiting||dist<8.5||ghost.pauseTimer>0;
  /* swift: eyes on you always, head cranked around
     past the neck's limit, whichever way the bridged
     body is moving; pursuit is exponential, so the
     turn is smooth even when it is impossible */
  var headYawT=isSwiftMain?clamp(relYaw,-2.75,2.75):
    isStillMain?clamp(relYaw,-1.45,1.45)+0.18*mj1:
    staring?clamp(relYaw,-1.05,1.05):Math.sin(time*0.43)*0.42;
  if(dist<6&&!reducedMotion&&!isSwiftMain)
    headYawT+=Math.sin(time*7.3)*0.012+Math.sin(time*13.1)*0.006;
  if(isSwiftMain){
    var swYawD2=headYawT-ghostParts.head.rotation.y;
    while(swYawD2>Math.PI)swYawD2-=Math.PI*2;
    while(swYawD2<-Math.PI)swYawD2+=Math.PI*2;
    ghostParts.head.rotation.y+=swYawD2*(1-Math.exp(-7*dt));
  }else ghostParts.head.rotation.y=lerp(ghostParts.head.rotation.y,headYawT,
    1-Math.exp(-(frozen?9:3.4)*dt));
  var headPitchT=(chasing?0.3:menuMode?0.04:waiting?0.18:0.09)+
    B.headDown*(menuMode?0.25:0.7)+(mkd?(mkd.headPitch||0):0);
  if(isSwiftMain)headPitchT-=
    Math.atan2((player.camH||1.62)-0.55,Math.max(1.2,dist))*0.55;
  else if(dist<5&&!isStillMain)headPitchT=clamp(Math.atan2(2.35-player.camH,Math.max(0.6,dist))*0.5,0.06,0.46);
  /* still's head hangs heavy off the broken neck,
     even point blank; the gaze yaw above is what
     keeps her eyes on you through it */
  if(isStillMain)headPitchT+=0.34+0.18*mj3+
    Math.tanh(5*Math.sin(mjt*0.63+1.2))*0.12;
  if(ghost.headSnap>0)headPitchT+=Math.sin(ghost.headSnap*20)*0.06;
  ghostParts.head.rotation.x=lerp(ghostParts.head.rotation.x,
    headPitchT-mainStagger*0.5,1-Math.exp(-(mainStagger>0?11:4)*dt));
  ghostParts.head.rotation.z=lerp(ghostParts.head.rotation.z,
    -neckTilt*0.36+(dist<6?0.05:0)+
    (isStillMain?Math.tanh(7*Math.sin(mjt*0.9+0.4))*0.5+
      0.15*mj2:0),
    Math.min(1,dt*(isStillMain?3.2:A.headSnapRate)));
  if(mainAtkKind==="screamer"&&mainKind&&
     (mainKind.atkPhase===1||mainKind.atkPoseT>0||
      (mainKind.state==="chase"&&dist<7.5))){
    var mThrash=(mainKind.atkPhase===1||
      mainKind.atkPoseT>0)?1:0.55;
    ghostParts.head.rotation.z+=
      Math.sin(time*27)*0.2*mThrash;
    ghostParts.head.rotation.x+=
      Math.sin(time*24+0.7)*0.14*mThrash;}
  var mouthT=(chasing?1.7:(waiting?0.95:(dist<6?1.25:0.62+Math.sin(time*1.7)*0.14))+scare*0.55)*
    (mkd?(mkd.mouth||1):1);
  if(mainScream)mouthT=2.3;
  A.mouthOpen=lerp(A.mouthOpen,mouthT,Math.min(1,dt*3));
  ghostParts.mouth.scale.set((0.74+Math.sin(time*1.3)*0.035)*
    (mkd?(mkd.mouthW||1):1),A.mouthOpen,1);
  ghostParts.eyes.forEach(function(e,i){
    e.material.opacity=clamp((chasing?0.46:(dist<10?0.3:dist<22?0.3:0.24))*
      B.eyeGlow*(i===0?1:0.72),0,0.62);
    /* the glint moves inside the dark socket toward the player;
       a fixed white dot is what reads as a doll eye */
    var gazeX=staring?clamp((relYaw-ghostParts.head.rotation.y)*0.035,-0.018,0.018):0;
    var gazeY=staring?clamp((player.camH-2.25)*0.012,-0.012,0.012):0;
    e.position.x=(e.userData.baseX||e.position.x)+gazeX+(i===0?0.002:-0.001);
    e.position.y=(e.userData.baseY||e.position.y)+gazeY;});

  /* arms: uneven pendulum with delayed elbows and wrists; in chase
     they reach for you, trembling; outside a barrier they stay
     half-raised toward the player instead of swinging. */
  ghostParts.arms.forEach(function(arm,i){
    var phase=A.phase+(i===0?0:Math.PI*0.92);
    var swing=frozen||(waiting&&!menuMode)?0:
      Math.sin(phase-0.35)*(menuMode?0.34:
        (jerky?0.2+0.34*speedF:0.07+0.13*speedF)*
        (mkd?(mkd.swing||1):1))*
        (i===0?1:0.78)+A.armLag*(i===0?1:0.72);
    /* swift: arms are front legs of the bridge, planting
       diagonally opposite the kit legs, sine-smooth */
    if(isSwiftMain&&!frozen)
      swing=Math.sin(A.phase*1.6+(i===0?Math.PI:0))*0.42*
        (0.35+0.65*speedF);
    /* brute: titan arms -- long, slow, swinging far past
       what the stride earns, opposite each other */
    if(mkd&&mkd.id==="brute"&&!frozen)
      swing=Math.sin(A.phase*0.82+(i===0?Math.PI:0))*0.62*
        (0.3+0.7*speedF);
    var nearReach=clamp((9-dist)/6,0,1);
    var reach=mainStagger>0?(i===0?-0.25:0.35)+
        Math.sin(time*21+i*3)*0.22*mainStagger:
      chasing?(i===0?-1.24:-0.94)+B.armReach*0.55-lunge*0.5:
      menuMode?(i===0?-0.3:-0.02)+Math.sin(time*0.8+i*2.1)*0.035:
      waiting?(i===0?-1.02:-0.76)+B.armReach*0.35+Math.sin(time*0.8+i*2.1)*0.04:
      (i===0?-0.26:-0.02)+B.armReach*0.6-
      nearReach*(i===0?0.62:0.44);
    if(mkd&&mkd.armBase!=null&&mainStagger<=0)
      reach=(chasing?mkd.armChase:mkd.armBase)+
        (i===0?0:0.12);
    reach-=scare*(i===0?0.42:0.3);
    /* still: left arm folds across her, the short
       right arm cocks back -- shoulders broken first,
       elbows and wrists below */
    if(isStillMain)reach+=(i===0?
      (-0.3+0.55*mj1):(0.5-0.75*mj2))*mjAtk;
    if(mainKind&&mainKind.flameChargeT>0)
      reach=i===0?-2.62:-2.44;
    if(mainKind&&mainKind.atkPhase===1&&
       mainAtkKind!=="brute"&&mainAtkKind!=="god")
      reach=i===0?-2.7:-2.55;
    if(mainAtkKind==="normal"&&mainKind&&
       mainKind.atkPoseT>0)
      reach=-2.45+mainAtkEnv*2.75+(i===0?0:0.18);
    if(mainAtkKind==="tough"&&mainKind&&
       mainKind.atkPoseT>0)
      reach-=mainAtkEnv*0.7;
    if(isStillMain&&mainKind&&mainKind.atkDef&&
       mainKind.atkDef.type==="throw"){
      if(mainKind.atkPhase===1)
        reach+=i===0?-0.85:-0.55;
      else if(mainKind.atkPoseT>0)
        reach+=i===0?-mainAtkEnv*0.5:mainAtkEnv*2.1;}
    if(isSwiftMain&&mainKind&&mainKind.atkPhase===2)
      swing+=Math.sin(A.phase*3.2+
        (i===0?Math.PI:0))*0.3;
    var tremor=(chasing&&!reducedMotion)?
      Math.sin(time*(i===0?23:17)+i*7)*(i===0?0.026:0.017):0;
    arm.shoulder.rotation.x=lerp(arm.shoulder.rotation.x,
      reach+swing+tremor,Math.min(1,dt*(chasing?6:3.6)));
    var spreadT=(mkd&&(mkd.spreadL!=null||mkd.spreadR!=null||
      mkd.armBase!=null))?
      arm.side*(i===0?(mkd.spreadL!=null?mkd.spreadL:
        (mkd.armSpread||0.19)):
        (mkd.spreadR!=null?mkd.spreadR:(mkd.armSpread||0.19))):
      arm.side*((chasing?0.1:0.02)+(B.armSpread||0.12)*0.25+
        (mkd?((mkd.armSpread||0.19)-0.19):0));
    if(isStillMain)spreadT+=(i===0?
      (0.55+0.3*mj2):(0.4+0.35*mj1))*mjAtk;
    if(isStillMain&&mainKind&&mainKind.atkDef&&
       mainKind.atkDef.type==="throw"){
      if(mainKind.atkPhase===1)
        spreadT+=i===0?0.95:-0.5;
      else if(mainKind.atkPoseT>0&&i===0)
        spreadT+=mainAtkEnv*0.4;}
    arm.shoulder.rotation.z=lerp(arm.shoulder.rotation.z,
      spreadT+
      Math.sin(time*1.13+i*2.4)*0.03+A.hairSide*0.12,Math.min(1,dt*3));
    /* still's elbows: the left hyperextends backward,
       the right folds shut; wrists break the other way */
    arm.elbow.rotation.x=lerp(arm.elbow.rotation.x,
      (chasing?(i===0?-0.42:-0.26):menuMode?(i===0?-0.34:-0.08):
        waiting?-0.24:(i===0?-0.46:-0.16))+
      Math.sin(phase-1.05)*0.17*speedF+A.armLag*0.55+
      (isStillMain?(i===0?(0.75+0.35*mj2):
        (-0.85+0.3*mj1))*mjAtk:0),
      Math.min(1,dt*(jerky?5.2:3.2)));
    arm.elbow.rotation.z=arm.side*(0.14+Math.sin(phase-1.3)*0.06*speedF)+A.hairSide*0.1+
      (isStillMain?arm.side*(i===0?0.5*mj3:-0.45*mj2)*mjAtk:0);
    arm.hand.rotation.x=lerp(arm.hand.rotation.x,
      Math.sin(time*1.9+i*3.1)*0.16+(chasing?-0.5:waiting?-0.28:(i===0?0.34:0.12))+A.armLag*0.8+
      (isStillMain?(i===0?-0.7*mj3:0.8*mj1)*mjAtk:0),
      Math.min(1,dt*4.2));
    arm.hand.rotation.z=arm.side*(0.08+Math.sin(time*1.37+i*2.2)*0.09)+A.hairSide*0.18+
      (isStillMain?arm.side*0.55*(i===0?mj2:-mj3)*mjAtk:0);
    /* sleeve cloth answers the arm late: drape and cuff swing
       against the shoulder motion instead of riding it rigidly */
    if(arm.drape){
      var drapeWide=1+clamp((dist-5)/11,0,1)*0.22;
      arm.drape.scale.set((i===0?1.05:0.95)*drapeWide,
        i===0?0.94:1.08,0.94*drapeWide);
      arm.drape.rotation.x=clamp(A.armLag*(i===0?0.95:0.72)+
        Math.sin(phase-(i===0?1.9:2.35))*0.11*speedF,-0.34,0.34);
      arm.drape.rotation.z=arm.drapeBaseZ+A.hairSide*(i===0?0.26:0.17)+
        Math.sin(time*1.21+i*2.7)*0.04;
    }
    if(arm.cuff){
      var cuffWide=1+clamp((dist-5)/11,0,1)*0.3;
      arm.cuff.scale.set((i===0?1.08:0.96)*cuffWide,
        i===0?0.92:1.1,0.96*cuffWide);
      arm.cuff.rotation.x=clamp(A.armLag*(i===0?1.3:0.95)+
        Math.sin(phase-(i===0?2.4:3.0))*0.15*speedF,-0.42,0.42);
      arm.cuff.rotation.z=arm.cuffBaseZ+A.hairSide*(i===0?0.36:0.24)+
        Math.sin(time*1.43+i*3.3)*0.05;
    }
    if(arm.elbowSleeve)
      arm.elbowSleeve.rotation.x=clamp(A.armLag*(i===0?0.72:0.48),-0.24,0.24);
    arm.fingers.forEach(function(f,fi){
      var curl=chasing?(i===0?0.62:0.48)+
          Math.sin(time*(i===0?7:5.4)+f.seed+fi*0.7)*0.32
        :waiting?0.48+Math.sin(time*0.9+f.seed+fi*0.9)*0.24
        :0.34+Math.sin(time*1.6+f.seed+fi*0.8)*0.22;
      /* swift: fingers splay wide and scrabble in a
         slow wave, gripping at the ground it bridges on */
      if(isSwiftMain)curl=0.55+
        Math.sin(time*3.1+f.seed+fi*1.15)*0.38;
      /* still: alternate fingers clawed and limp */
      if(isStillMain)curl+=(fi%2?0.5:-0.32)+
        Math.sin(mjt*1.3+fi*1.7)*0.14;
      f.joint.rotation.x=lerp(f.joint.rotation.x,curl,Math.min(1,dt*6));
      f.base.rotation.x=lerp(f.base.rotation.x,curl*0.42,Math.min(1,dt*5));
      f.base.rotation.z=f.baseZ*(isSwiftMain?2.1:
        ((chasing||waiting)?1.9:1));
    });
  });

  /* legs: jerky ghosts stride and land with the wet footstep sound;
     smooth ghosts barely step at all and glide, feet trailing */
  ghostParts.legs.forEach(function(leg,i){
    leg.lift=Math.max(0,leg.lift-dt*(jerky?2.6:1.6));
    var rawPhase=A.phase+(i===0?0:Math.PI*0.94);
    /* uneven phase warp, not frame quantization: the step hurries,
       catches, then lands. Quantized angles read as a mechanism. */
    var legPhase=jerky?rawPhase+Math.sin(rawPhase*2)*0.16+Math.sin(rawPhase*3.7)*0.035:
      rawPhase+Math.sin(rawPhase)*0.05;
    var swing=Math.sin(legPhase)*(jerky?0.46:0.16)*speedF;
    var hipT=swing-leg.lift*(jerky?0.34:0.12)+(jerky?0:(0.08+0.14*(B.drag||0.6))*speedF);
    /* swift: the body's own legs fold up under the arch,
       knees bent hard, stepping against the arms */
    if(isSwiftMain)hipT=0.85+
      Math.sin(A.phase*1.6+(i===0?0:Math.PI))*0.34*speedF;
    /* brute: heavy titan stride, knees barely bending */
    if(mkd&&mkd.id==="brute")
      hipT=Math.sin(A.phase*0.82+(i===0?0:Math.PI))*
        0.5*speedF;
    /* still: hips locked at uneven angles under the
       twisted waist, one leg trailing wrong */
    if(isStillMain)hipT+=(i===0?0.22+0.18*mj2:
      -0.3+0.15*mj1);
    leg.hip.rotation.x=lerp(leg.hip.rotation.x,hipT,Math.min(1,dt*(jerky?10:5)));
    leg.hip.rotation.z=leg.side*(0.035+Math.sin(legPhase)*0.025*speedF)+
      (isStillMain?(i===0?-0.2-0.12*mj3:0.26+0.1*mj2):0);
    var kneeT=clamp(0.12+leg.lift*(jerky?0.78:0.42)+
      Math.max(0,-Math.cos(legPhase))*(jerky?0.34:0.16)*speedF+
      (jerky?0:0.18*(B.drag||0.6)*speedF),0.05,1.05);
    if(isSwiftMain)kneeT=1.0+
      Math.sin(A.phase*1.6+(i===0?0:Math.PI)+0.8)*0.22;
    if(mkd&&mkd.id==="brute")kneeT=0.16+
      Math.max(0,-Math.cos(A.phase*0.82+(i===0?0:Math.PI)))*
      0.2*speedF;
    /* still: one knee bends backward, the other
       stays folded; ankles roll outward */
    if(isStillMain)kneeT+=(i===0?-0.55+0.2*mj1:
      0.55+0.25*mj3);
    if(leg.knee)leg.knee.rotation.x=lerp(leg.knee.rotation.x,kneeT,
      Math.min(1,dt*(jerky?9:4.5)));
    leg.foot.rotation.x=lerp(leg.foot.rotation.x,
      -swing*0.42-kneeT*0.38-leg.lift*0.34+0.1+(jerky?0:0.24*(B.drag||0.6)*speedF)+
      (isStillMain?(i===0?0.45*mj2:-0.5*mj1):0),
      Math.min(1,dt*7));
    leg.foot.rotation.z=leg.side*0.05+Math.sin(legPhase-0.8)*0.04*speedF+
      (isStillMain?leg.side*(i===0?0.4:0.55):0);
  });

  /* hair and hem springs were integrated above from acceleration
     and turning; here they only shape the cloth and hair mass. */
  if(ghostParts.bodyMesh){
    /* still's waist is twisted against her hips */
    ghostParts.bodyMesh.rotation.x=clamp(A.hemSwing,-0.09,0.09)+
      0.1*mj1;
    ghostParts.bodyMesh.rotation.z=clamp(A.hemSwing*0.45+A.hemSide*0.7,-0.09,0.09)+
      (reducedMotion?0:Math.sin(A.phase)*0.014*speedF*B.hemSway)+
      0.16*mj3;
    ghostParts.bodyMesh.rotation.y=clamp(-A.yawRate*0.025+A.hemSide*0.2,-0.08,0.08)+
      0.3*mj2;
  }
  if(ghostParts.sash)ghostParts.sash.rotation.x=Math.PI/2+0.09+clamp(A.hemSwing*0.8,-0.08,0.08);
  if(ghostParts.hem){
    ghostParts.hem.rotation.x=clamp(A.hemSwing*1.7,-0.16,0.16)+speedF*0.05+
      0.16*mj3;
    ghostParts.hem.rotation.z=clamp(A.hemSwing*0.8+A.hemSide*1.25,-0.16,0.16)+
      (reducedMotion?0:Math.sin(A.phase)*0.03*speedF*B.hemSway)+
      0.3*mj2;
    ghostParts.hem.rotation.y=clamp(A.hemSide*0.55,-0.14,0.14)-
      0.28*mj2;
    var flare=(B.hemFlare||1)*(mkd?(mkd.hem||1):1)*(1+speedF*0.07+Math.abs(A.hemSwing)*0.35+Math.abs(A.hemSide)*0.18);
    ghostParts.hem.scale.set(flare,1,flare);
  }
  if(ghostParts.hairBack&&ghostParts.hairBackBase){
    var hb=ghostParts.hairBack,hbb=ghostParts.hairBackBase;
    hb.rotation.x=clamp(A.hairSwing*0.55,-0.2,0.2)+speedF*0.07;
    hb.rotation.z=clamp(A.hairSwing*0.22+A.hairSide*0.72,-0.2,0.2);
    hb.rotation.y=clamp(A.hairSide*0.35,-0.12,0.12);
    hb.position.x=hbb.x+clamp(A.hairSide,-0.3,0.3)*0.1;
    hb.position.z=hbb.z-clamp(A.hairSwing,-0.3,0.3)*0.14;
    hb.position.y=hbb.y+Math.abs(A.hairSwing)*0.03;
    var hwide=(1+clamp((dist-5)/11,0,1)*0.16)*(mkd?(mkd.hairW||1):1);
    hb.scale.set(hwide,mkd?(mkd.hairLen||1):1,hwide);
  }
  if(ghostParts.hairBend){
    /* shader bend: tips curve behind the root motion, so the
       curtain flows instead of rotating as one rigid wig */
    ghostParts.hairBend.value.set(
      clamp(A.hairSide*0.55+A.yawRate*0.05,-0.24,0.24),
      clamp(-A.hairSwing*0.6-speedF*0.1,-0.3,0.18));
  }
  var hairPart=menuMode?1:
    (dist<9&&lookDot>0.45)?
    clamp((9-dist)/6.5,0,1)*clamp((lookDot-0.45)/0.45,0,1):0;
  if(ghostParts.hairFrontL){
    ghostParts.hairFrontL.rotation.y=-0.46-hairPart*0.24;
    ghostParts.hairFrontR.rotation.y=0.46+hairPart*0.24;
    ghostParts.hairFrontL.position.x=-0.11-hairPart*0.09;
    ghostParts.hairFrontR.position.x=0.11+hairPart*0.09;
  }
  ghostParts.hairStrips.forEach(function(h,hi){
    /* each clump is its own damped spring driven by the shared
       hair swing: roots move together, tips arrive late and
       overshoot by different amounts. Synchrony reads as a wig. */
    var lag=h.lag||1;
    var tx=clamp(A.hairSwing*lag,-0.38,0.38)+speedF*0.1;
    var tz=clamp(A.hairSwing*0.25+A.hairSide*lag,-0.22,0.22);
    var stiff=26/Math.max(0.5,lag),damp=4.1;
    h.velX+=((tx-h.offX)*stiff-h.velX*damp)*dt;
    h.velZ+=((tz-h.offZ)*stiff-h.velZ*damp)*dt;
    h.offX=clamp(h.offX+h.velX*dt,-0.45,0.45);
    h.offZ=clamp(h.offZ+h.velZ*dt,-0.3,0.3);
    var partF=h.front?hairPart:0;
    var partSide=(h.x||0)>0.004?1:-1;
    h.pivot.position.x=(h.basePosX||h.x||0)+partSide*partF*0.1;
    h.pivot.rotation.x=h.baseX+h.offX-partF*0.16+
      (reducedMotion?0:Math.sin(time*1.74+h.seed)*0.03+(chasing?Math.sin(time*6.3+h.seed)*0.028:0));
    h.pivot.rotation.z=h.baseZ+h.offZ+partSide*partF*0.17+
      (reducedMotion?0:Math.sin(time*1.21+h.seed*1.7)*0.03);
    h.pivot.rotation.y=(h.baseY||0)+clamp(A.hairSide*0.42*lag,-0.14,0.14)+
      (reducedMotion?0:Math.sin(time*0.93+h.seed*2.1)*0.02);
  });

  if(mkd&&ghostParts.kit){
    if(mkd.wriggle&&ghostParts.kit.wormSegs)
      ghostParts.kit.wormSegs.forEach(function(seg,si){
        var pulse=1+Math.sin(A.phase*3.1-si*1.05)*0.2;
        var bs=seg.userData.baseScale;
        seg.scale.set(bs[0]*pulse,bs[1]*(2-pulse)*0.92,
          bs[2]/pulse);
        seg.position.y=seg.userData.baseY+
          Math.max(0,Math.sin(A.phase*3.1-si*1.05))*0.09;});
    if(mkd.kit&&mkd.kit.bridge&&ghostParts.kit.bridgeLegs)
      ghostParts.kit.bridgeLegs.forEach(function(leg,li){
        var lgPh2=A.phase*1.6+(li?Math.PI:0);
        leg.rotation.x=Math.sin(lgPh2)*0.3;
        leg.rotation.z=(li?1:-1)*
          (0.1+Math.max(0,Math.sin(lgPh2+0.7))*0.16);
        leg.position.y=0.66+
          Math.max(0,Math.cos(lgPh2))*0.07;});
    if(isSwiftMain&&ghostParts.kit&&ghostParts.kit.kitArch){
      var archPulse2=1+Math.sin(time*2.3)*0.05+
        Math.sin(A.phase*1.6)*0.03;
      ghostParts.kit.kitArch.scale.set(0.92,
        0.95*archPulse2,1.85);
      if(ghostParts.kit.kitSpine)
        ghostParts.kit.kitSpine.children.forEach(
          function(vert,vi3){
            var vp2=1+Math.sin(time*3.4-vi3*0.8)*0.16;
            vert.scale.set(0.34*vp2,0.3*vp2,0.42);});}
    /* disgust pieces on the nearest body, same cycles as
       the pooled bodies */
    var mk2=ghostParts.kit;
    if(mkd.id==="screamer"&&mk2.kitCluster){
      var cp2=1+Math.sin(A.phase*3.1)*0.045;
      mk2.kitCluster.scale.set(cp2,cp2,1);}
    if(mkd.id==="normal"&&mk2.kitWet){
      mk2.kitWet.rotation.z=Math.sin(time*1.7-0.9)*0.05;
      mk2.kitWet.rotation.x=Math.sin(time*1.3-0.6)*0.04;
      mk2.kitWet.position.y=Math.sin(time*2.2+1.4)*0.015;}
    if(isStillMain&&mk2.kitEyes)
      mk2.kitEyes.position.y=Math.sin(time*7.3)*0.008;
    if(isStillMain&&mk2.kitTwist){
      mk2.kitTwist.rotation.y=0.25*mj2;
      mk2.kitTwist.rotation.z=0.12*mj3;}
    if(mkd.id==="brute"&&mk2.kitDuoExtra){
      mk2.kitDuoExtra.rotation.z=Math.sin(time*0.9+2.1)*0.16;
      mk2.kitDuoExtra.rotation.x=Math.sin(time*0.7+0.6)*0.12;
      mk2.kitDuoExtra.position.y=
        Math.sin(time*1.1+1.3)*0.03;}
    if(mkd.kit&&mkd.kit.wall&&mk2.kitWallFace){
      var mc2=mk2.kitWallFace.children[2];
      if(mc2)mc2.scale.x=0.14+
        Math.max(0,Math.sin(time*0.45))*0.13;
      mk2.kitWallFace.position.y=
        Math.sin(time*0.8+0.4)*0.008;}
    if(mkd.kit&&mkd.kit.wall)
      animateWallCrowd(mk2.kitWallCrowd,time);
    /* the nearest body undulates like the pooled ones,
       and carries the same staging: flies on the worm,
       lumps under the cloth, the pair's pale spray */
    if(mkd.id!=="god"){
      var mAmp=mkd.id==="screamer"?1.2:
        mkd.id==="tough"?0.25:mkd.id==="still"?0.45:
        mkd.id==="brute"?0.8:1;
      var mw1=Math.sin(time*2.3),mw2=Math.sin(time*3.9+1.7),
        mw3=Math.sin(time*1.6+0.5);
      if(ghostParts.bodyMesh){
        var mdw=mkd.dressW||1;
        ghostParts.bodyMesh.scale.set(
          mdw*(1+(mw1*0.03+mw2*0.018)*mAmp),
          1+mw3*0.022*mAmp,
          mdw*(1-(mw1*0.026-mw2*0.014)*mAmp));
        if(ghostParts.rimMesh)ghostParts.rimMesh.scale.set(
          1.032*mdw*(1+(mw1*0.03+mw2*0.018)*mAmp),
          1.006*(1+mw3*0.022*mAmp),
          1.032*mdw*(1-(mw1*0.026-mw2*0.014)*mAmp));}
      animateFlies(mk2.kitFlies,time);
      animateLump(mk2.kitLump,time,mAmp);
      if(mkd.id==="brute")animateSpray(mk2.kitSpray,time);
      if(mkd.id==="normal")animateBlood(mk2.kitBlood,time);
      if(isStillMain)animateMeltAll(mk2,time);}
  }

  /* glow, mist, aura by proximity */
  var prox=clamp(1-dist/13,0,1);
  /* far away she is a silhouette against fog: at 13m the rim,
     the hair mass and the ground shadow have to say "her"
     before the dress does. Edge light only, never a glow. */
  var farF=clamp((dist-5)/11,0,1);
  var mainRank=mainKind?powerRank(mainKind):0;
  var rankGlow=mainKind?(mainKind.isBoss?0.42:
    Math.min(0.12,0.035+mainRank*0.015)):0;
  ghostParts.bodyMat.emissiveIntensity=mainKind?rankGlow:
    chasing?0.07:
    0.018+prox*0.014+farF*0.08+(menuMode?0.015:0);
  ghostParts.rimMat.uniforms.uStrength.value=mainKind?
    (mainKind.isBoss?.62:.15+Math.min(.14,mainRank*.05)+
      farF*0.12):
    0.05+prox*0.06+farF*0.16+(frozen?0.05:0)+(menuMode?0.12:0);
  ghostParts.light.intensity=prox*0.75+(chasing?0.4:0)+
    (mainKind?0.35+mainRank*0.22:0)+
    (menuMode?0.12:0)+
    ((typeof game!=="undefined"&&game.blackout>0)?0.85:0);
  ghostParts.aura.material.opacity=0.008+prox*0.014+farF*0.028+
    (mainKind?0.03+mainRank*0.035:0);
  ghostParts.aura.scale.set(1.7+farF*1.9,2.5+farF*2.3,1);
  ghostParts.mist.forEach(function(m,i){
    m.rotation.z=time*(i%2? -0.14:0.1)*(1+i*0.4);
    m.material.opacity=0.026+prox*0.04;
  });
  if(ghostParts.gshadow){
    var gs=1+speedF*0.18+prox*0.08+farF*0.22;
    ghostParts.gshadow.scale.set(gs*(1-prox*0.08),gs*(1.08+speedF*0.12+farF*0.14),1);
    ghostParts.gshadow.position.x=0.08+A.hairSide*0.12;
    ghostParts.gshadow.position.z=-0.22-speedF*0.18;
    ghostParts.gshadow.material.opacity=0.52+prox*0.16+farF*0.2;
  }
  if(ghostParts.gpool)
    ghostParts.gpool.material.opacity=0.02+prox*0.05+farF*0.03+
      (chasing?0.022:0)+(mainKind?0.04+mainRank*0.04:0);

  /* capture: the face comes to fill the screen */
  if(caughtMode){
    var p=clamp(1-game.caughtTimer/1.05,0,1);
    var ease=1-Math.pow(1-p,2.2);
    var fx=-Math.sin(player.yaw),fz=-Math.cos(player.yaw);
    var d=lerp(1.58,1.14,ease);
    /* she stoops over you: face at camera height, not above it,
       close enough that hair and both arms frame the screen */
    ghostGroup.position.set(player.x+fx*d,
      groundHeightAt(player.x,player.z)+lerp(0.02,-0.56,ease),
      player.z+fz*d);
    ghostGroup.rotation.y=Math.atan2(player.x-ghostGroup.position.x,
                                     player.z-ghostGroup.position.z);
    ghostGroup.rotation.x=lerp(0.12,0.22,ease);
    ghostGroup.rotation.z=lerp(ghostGroup.rotation.z,0.11,ease*0.6);
    ghostParts.neck.rotation.z=lerp(ghostParts.neck.rotation.z,
      -0.38+Math.sin(time*2.3)*0.05,Math.min(1,dt*7));
    ghostParts.neck.rotation.x=lerp(ghostParts.neck.rotation.x||0,
      0.16+Math.sin(time*1.7)*0.04,Math.min(1,dt*6));
    ghostParts.head.rotation.y=lerp(ghostParts.head.rotation.y,
      Math.sin(time*5.1)*0.04+Math.sin(time*11.7)*0.012,Math.min(1,dt*8));
    ghostParts.head.rotation.x=lerp(ghostParts.head.rotation.x,
      0.24+Math.sin(time*3.1)*0.035,1-Math.exp(-6*dt));
    ghostParts.head.rotation.z=lerp(ghostParts.head.rotation.z,
      0.14+Math.sin(time*2.7)*0.045,Math.min(1,dt*6));
    ghostParts.mouth.scale.set(1.12+Math.sin(time*6.3)*0.08,
      2.65+Math.sin(time*4.9)*0.2,1);
    ghostParts.mouth.rotation.z=-0.13+Math.sin(time*3.7)*0.06;
    ghostParts.eyes.forEach(function(e,i){
      e.material.opacity=i===0?0.42:0.3;});
    ghostParts.arms.forEach(function(arm,i){
      arm.shoulder.rotation.x=lerp(arm.shoulder.rotation.x,
        i===0?-1.34:-1.02,Math.min(1,dt*8));
      arm.shoulder.rotation.z=arm.side*(i===0?0.46:0.3);
      arm.elbow.rotation.x=lerp(arm.elbow.rotation.x,
        i===0?-0.1:-0.28,Math.min(1,dt*7));
      arm.hand.rotation.x=lerp(arm.hand.rotation.x,
        i===0?-0.88:-0.66,Math.min(1,dt*7));
      if(arm.cuff)arm.cuff.rotation.x=clamp(
        Math.sin(time*3.1+i*2.4)*0.12,-0.16,0.16);
      arm.fingers.forEach(function(f,fi){
        f.joint.rotation.x=lerp(f.joint.rotation.x,
          (i===0?0.92:0.74)+Math.sin(time*9+f.seed+fi)*0.2,
          Math.min(1,dt*8));
        f.base.rotation.x=lerp(f.base.rotation.x,0.4,Math.min(1,dt*8));
      });
    });
    ghostParts.hairStrips.forEach(function(h,hi){
      /* the curtain parts around the face as she arrives:
         sockets and mouth emerge from the hair, not a bare face */
      var part=(h.x||0)>0.004?1:-1;
      h.pivot.rotation.x=h.baseX-0.06-ease*0.24+h.offX*0.4+
        Math.sin(time*5+h.seed)*0.025;
      h.pivot.rotation.z=h.baseZ+h.offZ*0.7+
        part*ease*(part>0?0.34:0.46)+(hi%2?0.04:-0.025);
    });
    if(ghostParts.hairBend)
      ghostParts.hairBend.value.set(Math.sin(time*4.3)*0.03,-0.16-ease*0.1);
    if(ghostParts.hem)ghostParts.hem.scale.set((B.hemFlare||1)*(1.08+ease*0.12),1,(B.hemFlare||1)*(1.08+ease*0.12));
    ghostParts.light.intensity=0.1;
    ghostParts.rimMat.uniforms.uStrength.value=0.26;
  }
}

function protectedZone(){
  /* the barrier is where ghosts respawn, never a shelter */
  return null;
}
function playerProtected(){return !!protectedZone();}
/* Stepping into a barrier ends the hunt outright: chase, search
   and waiting at the exit are all cancelled, the clue she held is
   gone, and she walks away from the circle. She cannot re-acquire
   you inside it (sight and hearing both stop at the ring), and
   the gauge still runs down so the circle cannot be camped. */
var dustPoints=null;
(function(){
  var n=70,pos=new Float32Array(n*3);
  for(var i=0;i<n;i++){
    var z=-(0.6+Math.random()*8.4),r=Math.tan(0.5)*(-z)*Math.sqrt(Math.random())*0.8;
    var a=Math.random()*Math.PI*2;
    pos[i*3]=Math.cos(a)*r;pos[i*3+1]=Math.sin(a)*r*0.8;pos[i*3+2]=z;
  }
  var g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.BufferAttribute(pos,3));
  dustPoints=new THREE.Points(g,new THREE.PointsMaterial({
    map:softDotTexture(),color:0xe8e2d2,size:0.02,transparent:true,opacity:0.18,
    depthWrite:false,blending:THREE.AdditiveBlending}));
  dustPoints.visible=false;
  camera.add(dustPoints);
})();
/* breath fogging in the cold when the ghost is near */
var breathSprites=[];
(function(){
  for(var i=0;i<6;i++){
    var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:softDotTexture(),
      color:0xdfe8f2,transparent:true,opacity:0,depthWrite:false}));
    sp.position.set(0,-0.2,-0.6);sp.scale.set(0.14,0.1,1);sp.visible=false;
    camera.add(sp);
    breathSprites.push({sp:sp,life:0,max:1.7});
  }
})();
var breathTimer=2.5,breathI=0;
function updateBreathMist(dt,dist){
  var active=(typeof game!=="undefined"&&game.mode==="playing"&&!reducedMotion&&
    (dist<11||player.dashing));
  breathTimer-=dt;
  if(active&&breathTimer<=0){
    breathTimer=rand(2.1,3.8);
    var b=breathSprites[breathI++%breathSprites.length];
    b.life=b.max;b.sp.visible=true;
    b.sp.position.set(rand(-0.09,0.09),-0.19,-0.55);
    b.sp.scale.set(0.13,0.09,1);
    b.strength=clamp(1.15-dist/12,0.35,1);
  }
  breathSprites.forEach(function(b){
    if(b.life<=0)return;
    b.life-=dt;
    var t=1-b.life/b.max;
    b.sp.position.z-=dt*0.34;b.sp.position.y-=dt*0.05;
    var sc=0.13+t*0.55;
    b.sp.scale.set(sc,sc*0.68,1);
    b.sp.material.opacity=Math.sin(Math.min(1,t)*Math.PI)*0.15*(b.strength||0.6);
    if(b.life<=0)b.sp.visible=false;
  });
}
/* ================= audio (synthesized, spatial where possible) =================
   Near-silence is the base: a low drone, rare single dissonant notes.
   The ghost's wet bare feet are the centre of the soundscape. */
var AC=null,masterGain=null,muffleFilter=null,noiseBuf=null,ambGains={};
var ambBase={wind:0.026,rain:0,hum:0.004,drone:0.011};
var settings={volume:.7,muted:false,quality:"high",sens:.85,shake:0,largeText:false};
try{settings.sens=clamp(+localStorage.toukokuSense||.85,.4,1.6)}catch{}
settings.levelLook=true;
try{settings.levelLook=localStorage.toukokuHorizon!=='off'}catch{}
$('horizon').checked=settings.levelLook;
$('horizon').onchange=()=>{
 settings.levelLook=$('horizon').checked;weapon.ofudaPitch=0;$('dot').style.top='';
 if(settings.levelLook)player.pitch=0;
 try{localStorage.toukokuHorizon=settings.levelLook?'on':'off'}catch{}
};
$("sense").value=settings.sens*100;
$("sense").oninput=function(){settings.sens=this.value/100;try{localStorage.toukokuSense=settings.sens}catch{}};

/* ---- BGM: CC0 loops from OpenGameArt (see
   data:text/plain;base64,QkdNIGxpY2Vuc2VzIOKAlCBhbGwgdHJhY2tzIENDMCAocHVibGljIGRvbWFpbiBkZWRpY2F0aW9uKSwKY29tbWVyY2lhbCB1c2UgcGVybWl0dGVkLCBhdHRyaWJ1dGlvbiBub3QgcmVxdWlyZWQuClNvdXJjZTogT3BlbkdhbWVBcnQub3JnLiBSZWJ1aWx0IDIwMjYtMTItMjcgZnJvbSB0aGUgb3JpZ2luYWwgZG93bmxvYWRzIGJlbG93OgpsZWFkaW5nL3RyYWlsaW5nIHNpbGVuY2UgdHJpbW1lZCAoY2hhc2UgaGFkIDYuOHMgb2YgdHJhaWxpbmcKc2lsZW5jZSwgYXJlYTIgMS44cyksIGxvb3AgcG9pbnQgY3Jvc3NmYWRlZCAyLTIuNXMgc28gdGhlCmxvb3AgaGFzIG5vIGdhcCBvciBjbGljaywgYXJlYTEgZXh0ZW5kZWQgMzFzIC0+IDU2cyBieSBhCnNlbGYtY3Jvc3NmYWRlLCBsb3VkbmVzcyBub3JtYWxpemVkIHRvIC0yMC40IExVRlMgKGFsbCBuaW5lCndpdGhpbiAwLjEgTFUpLCBlbmNvZGVkIE1QMyAxNjAga2JwcyBzdGVyZW8uCgphc3NldHMvYmdtL2FyZWExLm1wMyAgIkFiYW5kb25lZCBwYXNzYWdlcyAoaG9ycm9yIGFtYmllbmNlIGxvb3ApIgogIGJ5IGNvbmd1c2Jvbmd1cwogIGh0dHBzOi8vb3BlbmdhbWVhcnQub3JnL2NvbnRlbnQvYWJhbmRvbmVkLXBhc3NhZ2VzLWhvcnJvci1hbWJpZW5jZS1sb29wCmFzc2V0cy9iZ20vYXJlYTIubXAzICAiRGFyayBTaHJpbmUgTG9vcCIKICBieSBxdWJvZHVwIC8geWQKICBodHRwczovL29wZW5nYW1lYXJ0Lm9yZy9jb250ZW50L2Rhcmstc2hyaW5lLWxvb3AKYXNzZXRzL2JnbS9hcmVhMy5tcDMgICJMb3N0IGluIGEgYmFkIHBsYWNlIChob3Jyb3IgYW1iaWVuY2UgbG9vcCkiCiAgYnkgY29uZ3VzYm9uZ3VzCiAgaHR0cHM6Ly9vcGVuZ2FtZWFydC5vcmcvY29udGVudC9sb3N0LWluLWEtYmFkLXBsYWNlLWhvcnJvci1hbWJpZW5jZS1sb29wCmFzc2V0cy9iZ20vYXJlYTQubXAzICAiQW5jaWVudCBjYXZlcm5zIChob3Jyb3IgYW1iaWVudCBsb29wKSIKICBieSBjb25ndXNib25ndXMKICBodHRwczovL29wZW5nYW1lYXJ0Lm9yZy9jb250ZW50L2FuY2llbnQtY2F2ZXJucy1ob3Jyb3ItYW1iaWVudC1sb29wCmFzc2V0cy9iZ20vYXJlYTUubXAzICAiQ2F0aGVkcmFsIGluIHRoZSBmb3Jlc3QgKGFtYmllbnQgbG9vcCkiCiAgYnkgY29uZ3VzYm9uZ3VzCiAgaHR0cHM6Ly9vcGVuZ2FtZWFydC5vcmcvY29udGVudC9jYXRoZWRyYWwtaW4tdGhlLWZvcmVzdC1hbWJpZW50LWxvb3AKYXNzZXRzL2JnbS9hcmVhNi5tcDMgICJBIGx1cmtpbmcgZXZpbCAoaG9ycm9yIGFtYmllbmNlKSIKICBieSBjb25ndXNib25ndXMKICBodHRwczovL29wZW5nYW1lYXJ0Lm9yZy9jb250ZW50L2EtbHVya2luZy1ldmlsLWhvcnJvci1hbWJpZW5jZQphc3NldHMvYmdtL2FyZW5hLm1wMyAgIlRoZSBMdXJrZXIiCiAgYnkgY29uZ3VzYm9uZ3VzCiAgaHR0cHM6Ly9vcGVuZ2FtZWFydC5vcmcvY29udGVudC90aGUtbHVya2VyCmFzc2V0cy9iZ20vY2hhc2UubXAzICAiTmlnaHQgb2YgdGhlIFN0cmVldHMgW0hvcnJvci9TdXNwZW5zZV0iCiAgYnkgVXNlcjgzMjkKICBodHRwczovL29wZW5nYW1lYXJ0Lm9yZy9jb250ZW50L25pZ2h0LW9mLXRoZS1zdHJlZXRzLWhvcnJvcnN1c3BlbnNlCmFzc2V0cy9iZ20vYm9zcy5tcDMgICAiQm9zcyBCYXR0bGUgIzggTWV0YWwiCiAgYnkgbmVuZQogIGh0dHBzOi8vb3BlbmdhbWVhcnQub3JnL2NvbnRlbnQvYm9zcy1iYXR0bGUtOC1tZXRhbAo=), one per area, one
   for the arena, one for being chased, one for the
   boss. Two audio elements crossfade; tracks load
   lazily on first use so the page opens light. */
var BGM_VOL={chase:0.62,boss:0.66,area6:0.58};
var bgm={cur:null,want:null,wantSince:0,els:null,active:0,
  fadeTimer:null,lastCheck:0};
function bgmEnsure(){
  if(bgm.els)return;
  bgm.els=[0,1].map(function(){
    var a=new Audio();a.loop=true;a.preload="none";
    a.volume=0;return a;});
}
function bgmTargetVol(key){
  var base=BGM_VOL[key]!=null?BGM_VOL[key]:0.54;
  var v=base*(settings.muted?0:settings.volume);
  if(typeof game!=="undefined"&&game.mode==="paused")v*=0.3;
  if(typeof player!=="undefined"&&player.hiddenEffective)
    v*=0.55;
  return clamp(v,0,1);
}
function bgmSwitch(key){
  bgmEnsure();
  if(bgm.cur===key)return;
  bgm.cur=key;
  const slot=1-bgm.active;
  bgm.els[slot].pause();
  const next=bgm.els[slot]=key==="area0"?firstDeck():new Audio(),prev=bgm.els[bgm.active];
  next.loop=true;next.onerror=()=>issue(Error("BGM "+key));
  bgm.active=1-bgm.active;
  if(next.getAttribute("data-key")!==key){
    next.src=BGM_TRACKS[key];
    next.setAttribute("data-key",key);
  }
  next.volume=0;
  var pr=next.play();if(pr&&pr.catch)pr.catch(function(){});
  var target=bgmTargetVol(key);
  var prevVol=prev.volume,step=0;
  if(bgm.fadeTimer)clearInterval(bgm.fadeTimer);
  /* equal-power crossfade over ~2.6s: a linear 1.8s fade
     dips in the middle and the switch reads as a cut */
  bgm.fadeTimer=setInterval(function(){
    step++;
    var k=Math.min(1,step/52);
    next.volume=clamp(target*Math.sin(k*Math.PI/2),0,1);
    prev.volume=clamp(prevVol*Math.cos(k*Math.PI/2),0,1);
    if(k>=1){
      clearInterval(bgm.fadeTimer);bgm.fadeTimer=null;
      prev.pause();
    }
  },50);
}
function bgmDesired(){
  if(typeof challenge==="undefined"||!challenge.active||
     (typeof game!=="undefined"&&game.mode!=="playing"&&
      game.mode!=="paused"))
    return "area"+clamp(
      (typeof challenge!=="undefined"?
        challenge.areaIndex||0:0),0,6);
  if(challenge.areaIndex===6)return 'drill';
  var bossHunting=false;
  (challenge.bosses||[]).forEach(function(b){
    if(b.dead)return;
    var bd=dist2d(b.x,b.z,player.x,player.z);
    if((b.state==="chase"||b.bossSeen)&&bd<46)
      bossHunting=true;
  });
  if(bossHunting)return "boss";
  if((challenge.chaseCount||0)>=2)return "chase";
  return "area"+clamp(challenge.areaIndex||0,0,6);
}
function updateBGM(force){
  if(!AC||game.mode==="paused"||game.mode==="title"||game.mode==="lost")return;
  var now=(typeof performance!=="undefined"?
    performance.now():0);
  if(!force&&now-bgm.lastCheck<400)return;
  bgm.lastCheck=now;
  var want=bgmDesired();
  if(want!==bgm.want){bgm.want=want;bgm.wantSince=now;}
  /* hysteresis: chase music does not flap on one ghost
     losing sight for a breath */
  var hold=want==="boss"?250:want==="chase"?600:1100;
  if(want!==bgm.cur&&now-bgm.wantSince>=hold)
    bgmSwitch(want);
  else if(bgm.cur&&!bgm.fadeTimer&&bgm.els){
    var el=bgm.els[bgm.active];
    var tv=bgmTargetVol(bgm.cur);
    if(Math.abs(el.volume-tv)>0.02)el.volume=tv;
    if(el.paused&&tv>0){
      var pr=el.play();if(pr&&pr.catch)pr.catch(function(){});
    }
  }
}

/* pause holds the music where it is: both decks stop and
   any crossfade in flight is abandoned, so resuming picks
   the current track up at its paused position and volume */
function bgmPause(){
  if(bgm.fadeTimer){clearInterval(bgm.fadeTimer);
    bgm.fadeTimer=null;}
  if(bgm.els)bgm.els.forEach(function(el){
    try{el.pause();}catch(e){}});
}
function bgmResume(){
  if(!bgm.els||!bgm.cur)return;
  var el=bgm.els[bgm.active];
  el.volume=bgmTargetVol(bgm.cur);
  if(el.paused&&el.volume>0){
    var pr=el.play();if(pr&&pr.catch)pr.catch(function(){});}
  updateBGM(true);
}
function initAudio(){
  if(AC){
    /* a tap on the pause screen must not thaw the frozen
       ambience and music underneath it */
    if(!(typeof game!=="undefined"&&game&&
         game.mode==="paused")){
      if(AC.state==="suspended")AC.resume();
      updateBGM(true);}
    return;}
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    masterGain=AC.createGain();
    masterGain.gain.value=settings.muted?0:settings.volume;
    muffleFilter=AC.createBiquadFilter();
    muffleFilter.type="lowpass";muffleFilter.frequency.value=17500;muffleFilter.Q.value=0.4;
    var comp=AC.createDynamicsCompressor();
    comp.threshold.value=-18;comp.ratio.value=6;comp.attack.value=0.004;comp.release.value=0.24;
    masterGain.connect(muffleFilter);muffleFilter.connect(comp);comp.connect(AC.destination);
    var len=AC.sampleRate*2;
    noiseBuf=AC.createBuffer(1,len,AC.sampleRate);
    var d=noiseBuf.getChannelData(0),last=0;
    for(var i=0;i<len;i++){var w=Math.random()*2-1;last=(last+0.04*w)/1.04;d[i]=w*0.55+last*1.6;}
    stageEnvGain=AC.createGain();stageEnvGain.gain.value=1;stageEnvGain.connect(masterGain);
    stageWindGain=AC.createGain();stageWindGain.gain.value=1;stageWindGain.connect(stageEnvGain);
    function ambience(type,freq,vol){
      var src=AC.createBufferSource();src.buffer=noiseBuf;src.loop=true;
      var f=AC.createBiquadFilter();f.type=type;f.frequency.value=freq;
      var g=AC.createGain();g.gain.value=vol;
      src.connect(f);f.connect(g);g.connect(type==="lowpass"?stageWindGain:stageEnvGain);src.start();
      return g;
    }
    ambGains.wind=ambience("lowpass",280,ambBase.wind);
    ambGains.rain=ambience("highpass",1500,0);
    var humOsc=AC.createOscillator();humOsc.type="sine";humOsc.frequency.value=100;
    var humOsc2=AC.createOscillator();humOsc2.type="sine";humOsc2.frequency.value=200;
    var humGain=AC.createGain();humGain.gain.value=ambBase.hum;
    var humGain2=AC.createGain();humGain2.gain.value=0.35;
    humOsc.connect(humGain);humOsc2.connect(humGain2);humGain2.connect(humGain);
    humGain.connect(stageEnvGain);humOsc.start();humOsc2.start();
    ambGains.hum=humGain;
    /* low drone: two detuned tones a fifth apart, barely there */
    var droneGain=AC.createGain();droneGain.gain.value=ambBase.drone;
    var droneFilter=AC.createBiquadFilter();droneFilter.type="lowpass";
    droneFilter.frequency.value=220;
    [41.2,61.7,43.1].forEach(function(fr,i){
      var o=AC.createOscillator();o.type=i===1?"triangle":"sine";o.frequency.value=fr;
      var og=AC.createGain();og.gain.value=i===2?0.32:0.7;
      o.connect(og);og.connect(droneFilter);o.start();});
    droneFilter.connect(droneGain);droneGain.connect(stageEnvGain);
    ambGains.drone=droneGain;
    var lfo=AC.createOscillator();lfo.frequency.value=0.06;
    var lfoG=AC.createGain();lfoG.gain.value=0.009;
    lfo.connect(lfoG);lfoG.connect(ambGains.wind.gain);lfo.start();
    var lfo2=AC.createOscillator();lfo2.frequency.value=0.043;
    var lfo2G=AC.createGain();lfo2G.gain.value=0.0035;
    lfo2.connect(lfo2G);lfo2G.connect(ambGains.drone.gain);lfo2.start();

  }catch(e){AC=null;}
}
function applyAmbience(duck){
  if(!AC)return;
  var t=AC.currentTime;
  ["wind","rain","hum","drone"].forEach(function(k){
    if(ambGains[k])ambGains[k].gain.linearRampToValueAtTime(ambBase[k]*duck,t+0.9);});
}
function setAmbience(mapKey){
  /* each place sounds like itself: tunnel hum and drips, village
     wind, island rain, sulfur wind, forest hush, dead-city hum */
  var byPlace={
    school:{wind:0.012,rain:0,hum:0.014,drone:0.016},
    housing:{wind:0.045,rain:0,hum:0,drone:0.008},
    arcade:{wind:0.03,rain:0.04,hum:0.004,drone:0.008},
    gym:{wind:0.038,rain:0,hum:0.002,drone:0.018},
    forest:{wind:0.02,rain:0.012,hum:0,drone:0.006},
    factory:{wind:0.016,rain:0,hum:0.01,drone:0.014}};
  if(byPlace[mapKey]){ambBase=byPlace[mapKey];applyAmbience(1);return;}
  var w=(MAPS[mapKey]||{}).weather;
  if(w==="rain")ambBase={wind:0.02,rain:0.034,hum:0.002,drone:0.01};
  else if(w==="fograin")ambBase={wind:0.03,rain:0.02,hum:0,drone:0.01};
  else if(w==="fog"||w==="snowfog")
    ambBase={wind:0.04,rain:0,hum:0,drone:0.012};
  else if(w==="dark")ambBase={wind:0.006,rain:0,hum:0.011,drone:0.016};
  else if(w==="sulfur")ambBase={wind:0.026,rain:0,hum:0.006,drone:0.014};
  else if(w==="moon")ambBase={wind:0.018,rain:0,hum:0.002,drone:0.009};
  else ambBase={wind:0.026,rain:0,hum:0.004,drone:0.011};
  applyAmbience(1);
}
/* hiding muffles the world; the barrier pushes sound away */
function applyAudioScene(){
  if(!AC)return;
  var t=AC.currentTime;
  var inSafe=playerProtected();
  var dist=(typeof ghost!=="undefined")?dist2d(ghost.x,ghost.z,player.x,player.z):99;
  var nearDuck=(game.mode==="playing"&&dist<15&&ghost.state!=="chase")?
    clamp(0.14+dist/15*0.86,0.14,1):1;
  if(player.hiddenMode){
    muffleFilter.frequency.linearRampToValueAtTime(650,t+0.35);
    applyAmbience(0.7*nearDuck);
  }else if(inSafe){
    muffleFilter.frequency.linearRampToValueAtTime(4200,t+0.5);
    applyAmbience(0.3);
  }else{
    muffleFilter.frequency.linearRampToValueAtTime(17500,t+0.45);
    applyAmbience(nearDuck);
  }
}
function camYawNow(){return player.yaw+(player.lookBack?Math.PI:0);}
function panNode(pan){
  if(!AC||!AC.createStereoPanner)return masterGain;
  var p=AC.createStereoPanner();p.pan.value=clamp(pan||0,-1,1);p.connect(masterGain);return p;
}
function relPan(x,z){
  var dx=x-player.x,dz=z-player.z,d=Math.sqrt(dx*dx+dz*dz)||1;
  var yaw=camYawNow();
  var rx=Math.cos(yaw),rz=-Math.sin(yaw);
  return (dx*rx+dz*rz)/d;
}
/* Pure mix model, shared by playback and automated verification.
   Direction, distance, phone-speaker midrange and cooldowns are
   numbers here, not impressions buried inside node creation. */
var AUDIO_TUNING={
  stepMaxDist:30,stepRefDist:2.4,stepRolloff:1.05,
  phoneBand:[850,1500],phoneTone:[150,260],
  heartbeatBand:[104,420],heartbeatBpm:[56,112],
  sightStingerCd:7,lookBackCd:6,chaseImpactCd:9,nearMissCd:9,
  ambienceMax:0.061,nearDuckMin:0.3,rareToneInterval:[27,52]
};
function spatialMix(x,z){
  var dx=x-player.x,dz=z-player.z;
  var dist=Math.sqrt(dx*dx+dz*dz);
  var yaw=camYawNow();
  var right=dx*Math.cos(yaw)-dz*Math.sin(yaw);
  var fwd=-dx*Math.sin(yaw)-dz*Math.cos(yaw);
  var pan=dist>0.001?clamp(right/dist,-1,1):0;
  var pannerGain=AUDIO_TUNING.stepRefDist/
    (AUDIO_TUNING.stepRefDist+AUDIO_TUNING.stepRolloff*
     Math.max(0,dist-AUDIO_TUNING.stepRefDist));
  return {dist:dist,right:right,fwd:fwd,pan:pan,pannerGain:pannerGain,
    behind:fwd<0};
}
function ghostStepMix(dist,pan,stepVol,hearMul,slap,pitch){
  var manual=Math.pow(clamp(1.18-dist/AUDIO_TUNING.stepMaxDist,0,1),1.15);
  var pannerGain=AUDIO_TUNING.stepRefDist/
    (AUDIO_TUNING.stepRefDist+AUDIO_TUNING.stepRolloff*
     Math.max(0,dist-AUDIO_TUNING.stepRefDist));
  var gain=manual*(stepVol==null?1:stepVol)*(hearMul==null?1:hearMul);
  return {
    manualGain:manual,pannerGain:pannerGain,combinedGain:gain*pannerGain,
    gain:gain,pan:clamp(pan||0,-1,1),
    /* a separate, gently panned midrange tick survives a phone
       speaker and mono fold-down where HRTF direction disappears */
    phoneGain:gain*(slap==null?0.5:slap)*0.34,
    phoneFreq:clamp(1150*(pitch||1),880,1480),phoneTone:215*(pitch||1),
    suction:[2300*(pitch||1),480*(pitch||1)],
    slapFreq:[640*(pitch||1),240*(pitch||1)]
  };
}
function heartbeatMix(dist,chasing,breathPanic,hidden,protectedNow,heartMul){
  var bpm=lerp(AUDIO_TUNING.heartbeatBpm[1],AUDIO_TUNING.heartbeatBpm[0],
    clamp(dist/26,0,1));
  if(chasing)bpm=Math.max(bpm,116);
  if(breathPanic)bpm=Math.max(bpm,108);
  var intensity=clamp(1.15-dist/26,0.3,1)*(heartMul==null?1:heartMul);
  if(hidden)intensity*=1.3;
  if(protectedNow)intensity*=0.5;
  /* wide jitter and a shorter audible range: a heart, not a
     distance gauge. Far away there is only silence. */
  return {bpm:bpm,interval:60/bpm,jitter:[0.74,1.42],
    intensity:intensity,band:AUDIO_TUNING.heartbeatBand.slice(),
    audible:dist<22||breathPanic};
}
function stingerGate(kind,cooldown,visible,wasVisible,grace){
  if(cooldown>0||grace>0)return false;
  if(kind==="sight")return !!visible&&!wasVisible;
  return true;
}
/* true spatial position relative to the camera, HRTF when available */
function spatialNode(x,z){
  if(!AC)return masterGain;
  var mix=spatialMix(x,z);
  if(!AC.createPanner)return panNode(mix.pan);
  var p=AC.createPanner();
  p.panningModel="HRTF";p.distanceModel="inverse";
  p.refDistance=AUDIO_TUNING.stepRefDist;p.maxDistance=64;
  p.rolloffFactor=AUDIO_TUNING.stepRolloff;
  if(p.positionX){p.positionX.value=mix.right;p.positionY.value=0.3;p.positionZ.value=-mix.fwd;}
  else if(p.setPosition)p.setPosition(mix.right,0.3,-mix.fwd);
  p.connect(masterGain);
  return p;
}
/* voice budget: a barrier camp can ask for hundreds of
   sounds a second (hits, deaths, steps, screams), and
   unbounded oscillators/panners killed the audio thread
   first and the frame with it. At most 26 voices sound
   at once and 36 start in any 100ms; loud sounds may
   use a few of the reserved slots. Nodes disconnect
   when they end instead of piling onto the master. */
var _voices=0,_voiceWindowAt=0,_voiceWindowN=0;
function voiceGate(vol){
  var now=(typeof performance!=="undefined"?
    performance.now():0);
  if(now-_voiceWindowAt>100){
    _voiceWindowAt=now;_voiceWindowN=0;}
  if(_voiceWindowN>=36)return false;
  if(_voices>=((vol||0)>=0.14?32:26))return false;
  _voiceWindowN++;_voices++;
  return true;
}
function destHold(destNode){
  if(destNode&&destNode!==masterGain)
    destNode._holds=(destNode._holds||0)+1;}
function destRelease(destNode){
  if(!destNode||destNode===masterGain)return;
  destNode._holds=(destNode._holds||1)-1;
  if(destNode._holds<=0){
    try{destNode.disconnect();}catch(e){}}}
function destReleaseSoon(destNode){
  /* a spatial dest created for voices the budget then
     rejected: drop it instead of leaking a connected
     panner per rejected sound (a barrier camp made
     hundreds). A voice that did start holds it. */
  if(!destNode||destNode===masterGain)return;
  setTimeout(function(){
    if(!(destNode._holds>0)){
      try{destNode.disconnect();}catch(e){}}},120);}
function voiceEnd(node,gainNode,destNode){
  return function(){
    _voices=Math.max(0,_voices-1);
    try{node.disconnect();}catch(e){}
    try{gainNode.disconnect();}catch(e){}
    destRelease(destNode);
  };
}
function tone(freq0,freq1,dur,type,vol,delay,pan,dest){
  if(!AC||!voiceGate(vol)){destReleaseSoon(dest);return;}
  try{
  var t=AC.currentTime+(delay||0);
  var o=AC.createOscillator(),g=AC.createGain();
  var destNode=dest||panNode(pan);destHold(destNode);
  o.type=type||"sine";
  o.frequency.setValueAtTime(freq0,t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20,freq1),t+dur);
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(vol,t+0.02);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g);g.connect(destNode);
  o.onended=voiceEnd(o,g,destNode);
  o.start(t);o.stop(t+dur+0.05);
  }catch(e){_voices=Math.max(0,_voices-1);
    destRelease(destNode);}
}
function noiseHit(dur,filterFreq,vol,type,delay,pan,dest){
  noiseSweep(dur,filterFreq,filterFreq,vol,type,delay,pan,dest);
}
function noiseSweep(dur,f0,f1,vol,type,delay,pan,dest,q){
  if(!AC||!voiceGate(vol)){destReleaseSoon(dest);return;}
  try{
  var t=AC.currentTime+(delay||0);
  var s=AC.createBufferSource();s.buffer=noiseBuf;s.loop=true;
  var destNode=dest||panNode(pan);destHold(destNode);
  s.playbackRate.value=rand(0.85,1.15);
  var f=AC.createBiquadFilter();f.type=type||"lowpass";
  f.frequency.setValueAtTime(f0,t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
  if(q)f.Q.value=q;
  var g=AC.createGain();
  g.gain.setValueAtTime(vol,t);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  s.connect(f);f.connect(g);g.connect(destNode);
  s.onended=function(){
    _voices=Math.max(0,_voices-1);
    try{s.disconnect();f.disconnect();g.disconnect();}catch(e){}
    destRelease(destNode);};
  s.start(t);s.stop(t+dur+0.05);
  }catch(e){_voices=Math.max(0,_voices-1);
    destRelease(destNode);}
}

/* ---- sampled SFX: CC0 recordings from OpenGameArt
   (data:text/plain;base64,U0ZYIGxpY2Vuc2VzIOKAlCBhbGwgc2FtcGxlcyBDQzAgKHB1YmxpYyBkb21haW4gZGVkaWNhdGlvbiksCmNvbW1lcmNpYWwgdXNlIHBlcm1pdHRlZCwgYXR0cmlidXRpb24gbm90IHJlcXVpcmVkLgpTb3VyY2U6IE9wZW5HYW1lQXJ0Lm9yZy4gRG93bmxvYWRlZCAyMDI2LTEyLTI3LCB0cmltbWVkLApwZWFrLW5vcm1hbGl6ZWQgdG8gLTEgZEJGUywgY29udmVydGVkIHRvIG1vbm8gTVAzIDk2IGticHMuCkZpbGUgbmFtZXMgaW4gYXNzZXRzL3NmeC8gbWFwIHRvIHRoZSBwYWNrcyBiZWxvdy4KCiIyMCBTd29yZCBTb3VuZCBFZmZlY3RzIChBdHRhY2tzIGFuZCBDbGFzaGVzKSIgYnkgU3Rhck5pbmphcwogIGh0dHBzOi8vb3BlbmdhbWVhcnQub3JnL2NvbnRlbnQvMjAtc3dvcmQtc291bmQtZWZmZWN0cy1hdHRhY2tzLWFuZC1jbGFzaGVzCiAgc2xhc2gxLm1wMyAoc3dvcmQuMS5vZ2cpLCBzbGFzaDIubXAzIChzd29yZC4yLm9nZyksCiAgc2xhc2gzLm1wMyAoc3dvcmQuNS5vZ2cpCiJTd2lzaGVzIFNvdW5kIFBhY2siIGJ5IGFydGlzdGljZHVkZQogIGh0dHBzOi8vb3BlbmdhbWVhcnQub3JnL2NvbnRlbnQvc3dpc2hlcy1zb3VuZC1wYWNrCiAgc3dpc2gxLm1wMyAoc3dpc2gtMS53YXYpLCBzd2lzaDIubXAzIChzd2lzaC01LndhdiksCiAgc3dpc2gzLm1wMyAoc3dpc2gtOS53YXYpCiJSUEcgU291bmQgUGFjayIgYnkgYXJ0aXN0aWNkdWRlCiAgaHR0cHM6Ly9vcGVuZ2FtZWFydC5vcmcvY29udGVudC9ycGctc291bmQtcGFjawogIHVuc2hlYXRoZS5tcDMgKGJhdHRsZS9zd29yZC11bnNoZWF0aGUud2F2KSwKICBtYWdpYy5tcDMgKGJhdHRsZS9tYWdpYzEud2F2KSwgc3BlbGwubXAzIChiYXR0bGUvc3BlbGwud2F2KSwKICBzaGFkZTEubXAzIChOUEMvc2hhZGUvc2hhZGUxLndhdiksIHNoYWRlMi5tcDMgKE5QQy9zaGFkZS9zaGFkZTcud2F2KSwKICBvZ3JlLm1wMyAoTlBDL29ncmUvb2dyZTEud2F2KSwKICBjaGFpbi5tcDMgKGludmVudG9yeS9jaGFpbm1haWwxLndhdiksCiAgbWV0YWxyaW5nLm1wMyAoaW52ZW50b3J5L21ldGFsLXJpbmdpbmcud2F2KQoiODAgQ0MwIGNyZWF0dXJlIFNGWCIgYnkgcnViYmVyZHVjawogIGh0dHBzOi8vb3BlbmdhbWVhcnQub3JnL2NvbnRlbnQvODAtY2MwLWNyZWF0dXJlLXNmeAogIHNjcmVhbTIubXAzIChzY3JlYW1fMDEub2dnKSwgaHVydDEubXAzIChodXJ0XzAxLm9nZyksCiAgaHVydDIubXAzIChodXJ0XzA0Lm9nZyksIG1vbnN0ZXIubXAzIChtb25zdGVyXzAxLm9nZyksCiAgaG93bC5tcDMgKGhvd2wub2dnKSwgYWxpZW4ubXAzIChhbGllbl8wMS5vZ2cpCiIxMDAgQ0MwIFNGWCIgYnkgcnViYmVyZHVjawogIGh0dHBzOi8vb3BlbmdhbWVhcnQub3JnL2NvbnRlbnQvMTAwLWNjMC1zZngKICBoaXQxLm1wMyAoaGl0XzAxLm9nZyksIGhpdDIubXAzIChoaXRfMDMub2dnKSwKICBzbGFtLm1wMyAoc2xhbV8wMS5vZ2cpLCBiZWxsLm1wMyAoYmVsbF8wMS5vZ2cpLAogIGdvbmcubXAzIChnb25nXzAxLm9nZyksIHBhcGVyLm1wMyAocGFwZXJfMDEub2dnKSwKICBnbGFzcy5tcDMgKGdsYXNzXzAxLm9nZyksIHN3aXRjaC5tcDMgKHN3aXRjaF8wMS5vZ2cpLAogIGRvb3IubXAzIChkb29yX2Nsb3NlXzAxLm9nZykKIlNjaS1GaSBTb3VuZHMiIGJ5IEtlbm5leQogIGh0dHBzOi8vb3BlbmdhbWVhcnQub3JnL2NvbnRlbnQvc2NpLWZpLXNvdW5kcwogIGV4cGxvc2lvbi5tcDMgKGV4cGxvc2lvbkNydW5jaF8wMDAub2dnKSwKICBsb3dib29tLm1wMyAobG93RnJlcXVlbmN5X2V4cGxvc2lvbl8wMDAub2dnKSwKICBiZWFtLm1wMyAobGFzZXJMYXJnZV8wMDAub2dnKSwgc2xpbWUubXAzIChzbGltZV8wMDAub2dnKQoiRmVtYWxlIFNjcmVhbSAxIiBieSBOb2N0dXJuYWxfVmFuZ3VhcmQKICBodHRwczovL29wZW5nYW1lYXJ0Lm9yZy9jb250ZW50L2ZlbWFsZS1zY3JlYW0tMQogIHNjcmVhbTEubXAzIChmZW1hbGVfc2NyZWFtXzEub2dnLCB0cmltbWVkKQoiU2NhcnkgSGlnaC1waXRjaGVkIEdob3N0IiBieSBGdXBpCiAgaHR0cHM6Ly9vcGVuZ2FtZWFydC5vcmcvY29udGVudC9zY2FyeS1oaWdoLXBpdGNoZWQtZ2hvc3QKICBnaG9zdHZvaWNlLm1wMyAoc2NhcnloaWdocGl0Y2hlZGdob3N0XzAub2dnLCAxMC4ycy0xMi43cyBleGNlcnB0KQoiR2hvc3QgYnJlYXRoIiBieSBxdWJvZHVwCiAgaHR0cHM6Ly9vcGVuZ2FtZWFydC5vcmcvY29udGVudC9naG9zdC1icmVhdGgKICBicmVhdGgubXAzIChnaG9zdGJyZWF0aC5mbGFjLCB0cmltbWVkKQoiR3Vuc2hvdHMiIGJ5IGt1cnQKICBodHRwczovL29wZW5nYW1lYXJ0Lm9yZy9jb250ZW50L2d1bnNob3RzCiAgZ3VuLm1wMyAoMjIgUGlzdG9sLndhdiwgdHJpbW1lZCkKClJlbWFpbmluZyBzeW50aGVzaXplZCBzb3VuZHMgKFdlYkF1ZGlvLCBubyBleHRlcm5hbCBzYW1wbGUpOgpoZWFydGJlYXQsIHBsYXllci9naG9zdCBmb290c3RlcHMsIHdpbmQvcmFpbi9odW0vZHJvbmUgYW1iaWVuY2UsCmRpc3NvbmFudCBwaWFuby9kcmlwcywgVUkgYmVlcHMuIEV2ZXJ5dGhpbmcgZWxzZSBhYm92ZSBpcyBhCmRvd25sb2FkZWQgcmVjb3JkaW5nLgoKTGF5ZXJpbmcgbm90ZTogYSBmZXcgcmVjb3JkZWQgc291bmRzIGtlZXAgYSBxdWlldCBzeW50aGVzaXplZApzdWItYmFzcyBsYXllciB1bmRlcm5lYXRoIChrYXRhbmEgaGl0LCBndW5zaG90LCBib21iLCBib3NzCmRlYXRoLCBpbXBhY3QpIGZvciBwaG9uZS1zcGVha2VyIHdlaWdodCwgYW5kIHRoZSBzeW50aCBhbHNvCnNlcnZlcyBhcyBhIGZhbGxiYWNrIGR1cmluZyB0aGUgZmlyc3Qgc2Vjb25kcyB3aGlsZSBzYW1wbGVzCmRlY29kZS4gVGhlIGF1ZGlibGUgY2hhcmFjdGVyIG9mIHRob3NlIHNvdW5kcyBpcyB0aGUgcmVjb3JkaW5nLgo=), decoded once and
   played through the same voice budget as the synth.
   The synth remains for heartbeat, footsteps and ambience,
   where procedure beats a recording; weapons, voices,
   impacts and screams are real recordings now. ---- */
var SFX_FILES={
  slash:["slash1","slash2","slash3"],
  swish:["swish1","swish2","swish3"],
  hit:["hit1","hit2"],hurt:["hurt1","hurt2"],
  shade:["shade1","shade2"],
  unsheathe:["unsheathe"],magic:["magic"],spell:["spell"],
  ogre:["ogre"],chain:["chain"],metalring:["metalring"],
  scream1:["scream1"],scream2:["scream2"],
  monster:["monster"],howl:["howl"],alien:["alien"],
  slam:["slam"],bell:["bell"],gong:["gong"],
  paper:["paper"],glass:["glass"],switch:["switch"],
  door:["door"],explosion:["explosion"],
  lowboom:["lowboom"],beam:["beam"],slime:["slime"],
  ghostvoice:["ghostvoice"],breath:["breath"],gun:["gun"]};
var _sfxBufs={},_sfxLoading=false,_sfxReady=0;
const sampleClock={};
function soundSample(key,vol,pan,rate,dest,delay){
 const id=key==='slash'?'slice':key==='clang'?'clang':key==='ghostvoice'||key==='scream2'?'wail':null;
 if(!id||!_sfxBufs[id])return false;
 if(AC.currentTime-(sampleClock[id]??-10)<(id==='wail'?3.1:.09)||!voiceGate(vol)){destReleaseSoon(dest);return true}
 const node=AC.createBufferSource(),gain=AC.createGain(),out=dest||panNode(pan||0);
 destHold(out);sampleClock[id]=AC.currentTime;
 node.buffer=_sfxBufs[id];node.playbackRate.value=rate||1;
 gain.gain.value=vol*(id==='wail'?.47:id==='slice'?.61:.92);
 node.connect(gain);gain.connect(out);node.onended=voiceEnd(node,gain,out);node.start(AC.currentTime+(delay||0));return true
}
function playSfx(key,vol,pan,rate,dest,delay){
 if(!AC)return false;
 if(soundSample(key,vol,pan,rate,dest,delay))return true;
 destReleaseSoon(dest);
 if(/hit|slash|swish|chain|gun|explosion|slam|paper|unsheathe/.test(key)){
 let heavy=/gun|explosion|slam/.test(key);
 noiseHit(heavy?.32:.13,heavy?740:2700,vol*.58,'bandpass',delay||0,pan);
 tone(heavy?160:680,heavy?32:105,heavy?.28:.09,"triangle",vol*.5,delay||0,pan);
 return true;
 }
 return false;
}
var FLOOR_SOUND={
  grass:{freq:300,vol:0.5},leaves:{freq:900,vol:0.7},wood:{freq:520,vol:0.95},
  gravel:{freq:1500,vol:1.15},concrete:{freq:460,vol:1.05},tile:{freq:760,vol:1.15},
  water:{freq:1100,vol:1.5},metal:{freq:1900,vol:1.35}
};
var FLOOR_NOISE={grass:0.55,leaves:0.7,wood:0.9,gravel:1.15,concrete:1.1,tile:1.2,water:1.5,metal:1.4};
function sndHeartbeat(intensity){
  /* midrange body carries on a phone speaker; the low thump is
     for headphones and is deliberately not the loudest part */
  tone(56,36,0.17,"sine",0.42*intensity,0);
  tone(196,132,0.1,"triangle",0.2*intensity,0.005);
  tone(262,196,0.07,"sine",0.09*intensity,0.008);
  noiseHit(0.09,460,0.16*intensity,"bandpass",0.01);
  tone(50,34,0.15,"sine",0.3*intensity,0.19);
  tone(172,118,0.09,"triangle",0.15*intensity,0.195);
}
function sndFootstep(run,crouch,floor){
  if(stageCue?.id==='inunaki'&&stageCue.inside&&!crouch&&!stageCueDanger()){
    stageCue.steps++;stageCue.lastStep=game.elapsed;stageCue.echoAt=Infinity;
    tone(100,48,.075,'sine',run?.026:.018,.115,0);
  }
  var fs=FLOOR_SOUND[floor]||FLOOR_SOUND.concrete;
  var base=(crouch?0.04:(run?0.17:0.1))*fs.vol;
  noiseHit(run?0.13:0.1,fs.freq,base,
    floor==="gravel"||floor==="leaves"||floor==="water"?"bandpass":"lowpass");
  tone(run?80:68,44,0.09,"sine",crouch?0.02:(run?0.11:0.06));
  if(floor==="gravel"||floor==="leaves"){
    for(var i=0;i<3;i++)
      noiseHit(0.05,rand(1200,2400),base*0.5,"bandpass",0.03+i*0.045);
  }
  if(floor==="water"){
    noiseSweep(0.24,1400,500,0.13,"bandpass",0.02);
    tone(880,420,0.08,"sine",0.045,0.09);
  }
  if(floor==="wood"&&Math.random()<0.3)
    tone(rand(150,210),rand(90,130),0.22,"sawtooth",0.022,0.02);
  if(floor==="tile"&&Math.random()<0.16)
    tone(rand(1500,2100),rand(1100,1500),0.09,"sine",0.016,0.01);
  if(floor==="metal")tone(623,590,0.24,"triangle",0.05,0.01);
}
/* THE sound: a wet bare foot peeling off the floor. Peta. Peta.
   Suction release, wet slap, skin ticks, a droplet. Floor changes it;
   hard floors throw a short echo back. Spatial, so direction is clear. */
function playEnemyStep(source,distance){
  if(source.kind==='god'||source.watched)return;
  const pan=spatialMix(source.x,source.z).pan;
  const blocked=!hasLOS(player.x,player.z,source.x,source.z);
  sndGhostStep(distance+(blocked?6:0),pan*(blocked?.52:1),source);
}
function sndGhostStep(dist,pan,source){
  source=source||ghost;
  var floor=(typeof floorAt==="function"&&W)?floorAt(source.x,source.z):"concrete";
  var chase=source.state==="chase";
  var wet=(floor==="tile"||floor==="concrete"||floor==="wood"||floor==="water");
  var body=ghostBody();
  var slap=(wet?0.62:0.3)*body.stepWet;
  if(game.mapKey==="forest")slap*=0.72; /* earth swallows the slap */
  var bossStep=!!ghostTypeOf().boss;
  var pitch=body.stepPitch;
  var stepVol=ghostTypeOf().stepVol;
  /* in the challenge the source kind sets the foot: the brute
     lands heavy and low, the swift light and quick, the still
     one barely lands at all */
  if(typeof challenge!=="undefined"&&challenge.active&&
     challenge.nearestKind&&typeof CHALLENGE_KINDS!=="undefined"){
    var nk=source.kindDef||CHALLENGE_KINDS[challenge.nearestKind];
    if(nk){pitch*=nk.stepPitch;stepVol*=nk.stepVol;
      if(nk.id==="brute"||nk.id==="tough")bossStep=true;}
  }
  var mix=ghostStepMix(dist,pan,stepVol,
    charOf().hearGhost,
    slap,pitch);
  var v=mix.gain;
  if(v<=0.004)return;
  var dest=spatialNode(ghost.x,ghost.z);
  var phoneDest=panNode(mix.pan*0.9);
  /* suction: the sole unsticking */
  noiseSweep(0.12,(bossStep?1500:2300)*pitch,(bossStep?320:480)*pitch,0.5*v*slap+0.1*v,"bandpass",0,0,dest,2.2);
  /* wet slap of the foot landing */
  noiseSweep(0.1,640*pitch,240*pitch,0.62*v*slap,"lowpass",0.012,0,dest);
  tone((bossStep?52:74)*pitch,(bossStep?30:42)*pitch,0.16,"sine",0.4*v*slap,0.012,0,dest);
  /* midrange body so a phone speaker still hears her coming;
     gently stereo-panned in parallel with the HRTF wet foot */
  noiseHit(0.07,mix.phoneFreq,mix.phoneGain,"bandpass",0.014,0,phoneDest);
  tone(mix.phoneTone,150*pitch,0.1,"triangle",mix.phoneGain*0.42,0.012,0,phoneDest);
  /* skin peeling ticks */
  noiseHit(0.035,2700,0.16*v,"bandpass",0.03,0,dest);
  noiseHit(0.03,1900,0.11*v,"bandpass",0.065,0,dest);
  /* droplet */
  if(wet)tone(rand(850,1050),rand(380,470),0.08,"sine",0.09*v,0.05,0,dest);
  if(floor==="tile"||floor==="concrete"){
    /* corridor echo, a beat behind the step itself;
       hard surfaces throw it back harder */
    var echo=1;
    noiseSweep(0.14,900,380,0.2*v*echo,"bandpass",0.13,0,dest,1.4);
    noiseHit(0.08,420,0.14*v*echo,"lowpass",0.24,0,dest);
  }
  if(floor==="wood"&&Math.random()<0.55)
    tone(rand(120,175),rand(78,112),0.3,"sawtooth",0.07*v,0.03,0,dest);
  if(floor==="leaves"||floor==="grass"){
    noiseSweep(0.2,1250,620,0.34*v,"bandpass",0.01,0,dest,0.9);
    noiseHit(0.06,2100,0.12*v,"bandpass",0.09,0,dest);
  }
  if(floor==="gravel")
    for(var i=0;i<3;i++)noiseHit(0.05,rand(1300,2300),0.16*v,"bandpass",0.02+i*0.05,0,dest);
  if(floor==="water"){
    noiseSweep(0.3,1500,460,0.42*v,"bandpass",0.01,0,dest,1);
    tone(760,340,0.1,"sine",0.1*v,0.12,0,dest);
  }
  if(chase)noiseSweep(0.16,1800,700,0.14*v,"bandpass",0.02,0,dest,1.6);
}
/* breath on the back of the neck when she is behind you */
function sndGhostBreath(dist){
  var v=clamp(1.15-dist/10,0.15,1);
  var pan=relPan(ghost.x,ghost.z)*0.45;
  if(!playSfx("breath",0.75*v,pan,rand(0.95,1.05))){
    noiseSweep(0.55,620,1150,0.15*v,"bandpass",0,pan,null,1.6);
    noiseSweep(0.75,980,460,0.17*v,"bandpass",0.62,pan,null,1.6);
  }
}
function sndMoan(vol,pan){
  var dest=spatialNode(ghost.x,ghost.z);
  if(playSfx("shade",Math.min(0.85,vol*5.5),0,
      rand(0.88,1.02),dest))return;
  var base=rand(320,440);
  tone(base,base*0.6,1.7,"sine",vol*1.5,0,0,dest);
  tone(base*1.5,base*0.92,1.7,"triangle",vol*0.5,0,0,dest);
  noiseSweep(1.5,700,1300,vol*0.35,"bandpass",0.1,0,dest,2.4);
}
function sndWhisper(vol,pan){
  var dest=spatialNode(ghost.x,ghost.z);
  playSfx("breath",Math.min(0.7,vol*4.5),0,1.18,dest);
  var f=rand(1000,1500);
  for(var i=0;i<4;i++){
    var nf=clamp(f+rand(-520,620),750,2700);
    noiseSweep(rand(0.16,0.34),f,nf,vol*1.35,"bandpass",i*rand(0.24,0.4),0,dest,3.2);
    f=nf;
  }
  noiseSweep(1.1,520,880,vol*0.4,"bandpass",0,0,dest,1.8);
}
/* low impact + bowed-string scrape: chase start, look-back, capture */
function sndImpact(strength){
  var s=strength||0.7;
  playSfx("slam",Math.min(0.85,0.65*s),0,0.8);
  playSfx("gong",Math.min(0.5,0.34*s),0,0.75,null,0.02);
  tone(97,27,0.9,"sine",0.62*s);
  tone(64,24,1.05,"sine",0.4*s,0.02);
  noiseSweep(0.55,950,130,0.42*s,"lowpass",0);
  [110,116.54,220,233.08].forEach(function(fr,i){
    tone(fr,fr*0.8,0.75,"sawtooth",0.045*s*(i<2?1:0.6),i*0.012);});
  noiseSweep(0.6,2600,680,0.17*s,"bandpass",0,null,null,2.6);
  tone(1244,1175,0.34,"triangle",0.05*s,0.01);
}
function sndStinger(strength){
  var s=strength||0.5;
  tone(84,33,0.52,"sine",0.42*s);
  [146.83,155.56,293.66].forEach(function(fr,i){
    tone(fr,fr*0.84,0.48,"sawtooth",0.035*s,i*0.01);});
  noiseSweep(0.38,2300,760,0.12*s,"bandpass",0,null,null,2.6);
}
function sndScream(){
  sndImpact(1);
  if(!playSfx("scream1",0.9,0,rand(0.97,1.03),null,0.03)){
    tone(1175,290,0.95,"sawtooth",0.26,0.03);
    noiseSweep(0.9,2600,700,0.22,"bandpass",0.02,null,null,2);
  }
  playSfx("ghostvoice",0.45,0,0.85,null,0.08);
}
function sndChaseStart(){
  if(game.impactCd>0){sndMoan(0.09,0);return;}
  game.impactCd=AUDIO_TUNING.chaseImpactCd;
  sndImpact(0.74);
  if(Math.random()<0.4)playSfx("howl",0.4,relPan(ghost.x,ghost.z)*0.7,0.92);
  else sndMoan(0.13,0);
}
function sndChaseEnd(){
  noiseSweep(0.8,900,420,0.07,"bandpass",0,relPan(ghost.x,ghost.z),null,1.8);
  tone(110,108,2.4,"triangle",0.035,0.15);
  tone(116.54,114,2.2,"sine",0.022,0.15);
}
/* one dissonant piano note, then silence again */
function sndPianoTone(){
  /* rare and far away; most of the time the building itself speaks */
  var pan=rand(-0.55,0.55),roll=Math.random();
  if(roll<0.42){ /* water dripping somewhere you cannot see */
    for(var i=0;i<3;i++)tone(rand(880,1180),rand(360,460),0.09,"sine",0.028,i*rand(0.5,0.9),pan);
    return;
  }
  if(roll<0.72){ /* old wood settling */
    tone(rand(96,150),rand(64,92),0.7,"sawtooth",0.016,0,pan);
    noiseSweep(0.5,700,300,0.014,"bandpass",0.05,pan,null,2.4);
    return;
  }
  var notes=[110,116.54,155.56,164.81,220,233.08];
  var fr=notes[(Math.random()*notes.length)|0];
  tone(fr,fr*0.998,3.4,"triangle",0.03,0,pan);
  tone(fr*2,fr*1.996,2.6,"sine",0.015,0,pan);
  noiseHit(0.05,2400,0.008,"bandpass",0,pan);
}
/* chase layer: low repeated pulse under the heartbeat */
function sndChasePulse(){
  tone(55,37,0.2,"sine",0.3);
  tone(58.27,40,0.18,"sine",0.16,0.01);
  noiseSweep(0.32,320,560,0.05,"bandpass",0,relPan(ghost.x,ghost.z),null,2.2);
}
function sndBuzz(pan,vol){
  tone(120,118,0.14,"square",vol||0.02,0,pan);
  noiseHit(0.05,3200,(vol||0.02)*0.8,"highpass",0.02,pan);
  noiseHit(0.04,2800,(vol||0.02)*0.6,"highpass",0.09,pan);
}
function sndBell(){
  if(playSfx("bell",0.62,0,0.92))return;
  [196,294,392,587].forEach(function(f,i){
    tone(f,f*0.998,2.6,"sine",0.16/(i+1),i*0.012);
  });
  noiseHit(0.3,900,0.05,"bandpass");
}
function sndChime(){
  tone(880,878,0.7,"sine",0.09);tone(1318,1316,0.9,"sine",0.06,0.14);
  tone(1760,1756,0.7,"sine",0.028,0.28);
}
function sndSafeBreak(){
  playSfx("glass",0.6,0,0.9);
  playSfx("slam",0.55,0,0.85,null,0.03);
  tone(220,62,0.8,"triangle",0.22);}
function sndSafeWarn(){tone(1046,1044,0.16,"sine",0.1);tone(1046,1044,0.16,"sine",0.1,0.24);}
function sndClick(){
  if(!playSfx("switch",0.3,0,1.25))
    tone(660,640,0.07,"triangle",0.07);}
function sndDoor(dist,pan){
  var v=clamp(1.1-(dist||2)/17,0.12,1);
  if(playSfx("door",0.55*v,pan,rand(0.92,1.05)))return;
  var base=rand(380,520);
  tone(base,base*0.62,0.5,"sawtooth",0.032*v,0,pan);
  tone(base*1.31,base*0.8,0.42,"sawtooth",0.016*v,0.06,pan);
  noiseSweep(0.45,1300,700,0.028*v,"bandpass",0,pan,null,3);
  noiseHit(0.07,300,0.05*v,"lowpass",0.42,pan);
}
function sndBreath(hard){
  noiseSweep(hard?0.55:0.42,hard?620:520,hard?980:760,hard?0.15:0.08,"bandpass",0,null,null,1.5);
  noiseSweep(hard?0.5:0.38,hard?880:700,hard?480:420,hard?0.13:0.065,"bandpass",0.44,null,null,1.5);
}
function sndRustle(){
  noiseSweep(0.36,1500,800,0.08,"bandpass",0,null,null,1.2);
  noiseHit(0.24,950,0.055,"bandpass",0.13);
}
function sndThunder(){
  playSfx("lowboom",0.8,rand(-0.4,0.4),0.55);
  noiseSweep(2.8,320,70,0.3,"lowpass",0);
  tone(47,29,2.4,"sine",0.22);
}
function sndFall(pan){
  playSfx("slam",0.32,pan,1.1);
  noiseHit(0.28,520,0.09,"lowpass",0,pan);
  tone(92,46,0.36,"sine",0.09,0,pan);
  noiseHit(0.16,1500,0.035,"bandpass",0.16,pan);
}
function sndNearMiss(){
  if(!playSfx("swish",0.5,relPan(ghost.x,ghost.z),0.9))
    noiseSweep(0.45,2100,700,0.15,"bandpass",0,relPan(ghost.x,ghost.z),null,2);
  tone(720,235,0.42,"sine",0.07);
}
function sndBeep(final){tone(final?1046:660,final?1044:658,final?0.5:0.22,"sine",0.13);}
function sndWin(){[523,659,784,1046].forEach(function(f,i){tone(f,f*0.998,0.7,"triangle",0.13,i*0.17);});}

/* ================= game state ================= */
var game={mode:"title",mapKey:"world",level:1,timeLeft:CFG.gameTime,elapsed:0,
  toastUntil:0,caughtTimer:0,countTimer:0,countShown:0,heartTimer:0,mapTimer:0,
  phase:0,blackout:0,nextBlackout:55,nextThunder:38,nextFall:26,hearMask:0,
  grace:0,currentSafe:null,allSafeOff:false,nearMissCd:0,shock:0,shockCd:0,
  sightCd:0,ghostWasVisible:false,lookBackWas:false,nextTone:16,chasePulse:0,
  breathCd:0,impactCd:0,safeStayT:0,chaseWarnT:0,hudTimer:0,
  flow:"challenge",timeLimit:99999,ghostType:null,startOpts:null,
  loadedSize:"large",safeStepped:[],ghostCount:0,threatX:0,threatZ:-20,
  prevSafe:false,prevHidden:false,envHemi:0.4,envMoon:1};
var player={x:0,z:34,yaw:0,pitch:0,camH:1.62,
  crouch:false,light:true,dashing:false,moving:false,speedNow:0,stepAcc:0,bobPhase:0,
  hiddenMode:false,hiddenEffective:false,watchedAtEntry:false,breath:CFG.breathMax,

  char:null,breathMax:CFG.breathMax,
  breathEventTimer:0,exitX:0,exitZ:0,nearHide:null,stepLift:0,lookBack:false,floor:"concrete"};
var ghost={x:0,z:-20,ry:0,state:"wander",display:"徘徊",awareness:0,
  tx:0,tz:0,path:[],pathI:0,repathTimer:0,lastPathTargetX:999,lastPathTargetZ:999,
  lastKnownX:0,lastKnownZ:0,lastSeenAgo:99,seesNow:false,
  stateTimer:0,pauseTimer:0,scanDir:1,moanTimer:7,stepAcc:0,
  searchQueue:[],feinted:false,ambushCd:20,headSnap:0,stuckTimer:0,stuckX:0,stuckZ:0,
  displayLostTimer:0,quadrantVisits:[0,0,0,0],quadTimer:0,stepEvent:0,
  nextStep:2.2,silentStep:false,stepSide:1,slowTimer:0,rediscoverTimer:0};
var stats=null;
function freshStats(){
  return {distance:0,dashTime:0,detections:0,escapes:0,minDist:999,encounter18:0,encounter10:0,chaseTime:0,
          encounterCount18:0,encounterCount10:0,pressure:0,firstEncounterAt:-1,_in18:false,_in10:false,barrierEscapes:0,
          safeUses:0,hides:0,route:[],routeTimer:0,caughtX:null,caughtZ:null,
          cause:{sight:0,noise:0,light:0,hide:0},safeTime:0};
}
stats=freshStats();
var joy={id:null,ox:0,oy:0,x:0,y:0,mag:0,dashOn:false};
var look={id:null,lx:0,ly:0};
var keys={};
function toast(msg,sec){
  /* events are shown by the world and heard, never captioned */
  game.toastUntil=(typeof clockState!=="undefined"?clockState.elapsed:0)+
    Math.min(sec||1.4,1.6);
}
/* ================= collision / sight / floor ================= */
/* Spatial hash over the colliders: every query used to scan the
   whole stage (hundreds of boxes) for the player, the named ghost
   and each extra ghost, every substep, plus every line-of-sight
   and path-smoothing segment. Now a query only touches the boxes
   in the 12m cells it overlaps; stage-spanning walls sit in a
   short always-checked list. Same answers, far less update JS. */
var COL_CELL=12,colQueryStamp=0;
function buildColliderHash(){
  if(!W)return;
  var hash=new Map(),big=[];
  W.colliders.forEach(function(c){
    /* inserted with a 0.4m margin so a segment query that only
       walks the cells the segment itself crosses still finds every
       box within the 0.32m pad ghostPathClear tests against */
    var gx1=Math.floor((c.x1-0.4)/COL_CELL),gx2=Math.floor((c.x2+0.4)/COL_CELL);
    var gz1=Math.floor((c.z1-0.4)/COL_CELL),gz2=Math.floor((c.z2+0.4)/COL_CELL);
    if((gx2-gx1+1)*(gz2-gz1+1)>64){big.push(c);return;}
    for(var gz=gz1;gz<=gz2;gz++)for(var gx=gx1;gx<=gx2;gx++){
      var k=(gx+512)*2048+(gz+512);
      var cell=hash.get(k);
      if(!cell){cell=[];hash.set(k,cell);}
      cell.push(c);
    }
  });
  W.colHash=hash;W.colBig=big;W.colHashFor=W.colliders.length;
}
var _colCand=[];
function colCandidates(x1,z1,x2,z2){
  if(!W.colHash||W.colHashFor!==W.colliders.length)buildColliderHash();
  perfCounters.colQueries++;
  _colCand.length=0;
  var stamp=++colQueryStamp;
  var gx1=Math.floor(x1/COL_CELL),gx2=Math.floor(x2/COL_CELL);
  var gz1=Math.floor(z1/COL_CELL),gz2=Math.floor(z2/COL_CELL);
  for(var gz=gz1;gz<=gz2;gz++)for(var gx=gx1;gx<=gx2;gx++){
    var cell=W.colHash.get((gx+512)*2048+(gz+512));
    if(!cell)continue;
    for(var i=0;i<cell.length;i++){
      var c=cell[i];
      if(c._q===stamp)continue;
      c._q=stamp;_colCand.push(c);
    }
  }
  for(var j=0;j<W.colBig.length;j++){
    var b=W.colBig[j];
    if(b._q!==stamp){b._q=stamp;_colCand.push(b);}
  }
  perfCounters.colCandidates+=_colCand.length;
  return _colCand;
}
/* Segment query: walk only the hash cells the segment crosses
   (grid DDA), not its whole bounding box. A 60m diagonal sight
   line used to scan a 60x60m box of cells and test every tall
   collider in it; the line itself crosses about ten cells.
   Same answers: colliders are inserted into every cell they
   overlap (plus the margin above), so any box the segment can
   hit is in a crossed cell. */
function colCandidatesSegment(x1,z1,x2,z2){
  if(!W.colHash||W.colHashFor!==W.colliders.length)buildColliderHash();
  perfCounters.colQueries++;
  _colCand.length=0;
  var stamp=++colQueryStamp;
  var gx=Math.floor(x1/COL_CELL),gz=Math.floor(z1/COL_CELL);
  var endGx=Math.floor(x2/COL_CELL),endGz=Math.floor(z2/COL_CELL);
  var dx=x2-x1,dz=z2-z1;
  var stepX=dx>0?1:-1,stepZ=dz>0?1:-1;
  var tDeltaX=dx!==0?Math.abs(COL_CELL/dx):Infinity;
  var tDeltaZ=dz!==0?Math.abs(COL_CELL/dz):Infinity;
  var tMaxX=dx!==0?((dx>0?(gx+1)*COL_CELL-x1:x1-gx*COL_CELL)/Math.abs(dx)):Infinity;
  var tMaxZ=dz!==0?((dz>0?(gz+1)*COL_CELL-z1:z1-gz*COL_CELL)/Math.abs(dz)):Infinity;
  var guard=Math.abs(endGx-gx)+Math.abs(endGz-gz)+3;
  for(var iter=0;iter<guard;iter++){
    var cell=W.colHash.get((gx+512)*2048+(gz+512));
    if(cell)for(var i=0;i<cell.length;i++){
      var c=cell[i];
      if(c._q===stamp)continue;
      c._q=stamp;_colCand.push(c);
    }
    if(gx===endGx&&gz===endGz)break;
    if(tMaxX<tMaxZ){gx+=stepX;tMaxX+=tDeltaX;}
    else{gz+=stepZ;tMaxZ+=tDeltaZ;}
  }
  for(var j=0;j<W.colBig.length;j++){
    var b=W.colBig[j];
    if(b._q!==stamp){b._q=stamp;_colCand.push(b);}
  }
  perfCounters.colCandidates+=_colCand.length;
  return _colCand;
}
/* exact distance from a point to a collider's true
   outline (0 inside): rotated boxes in their own
   frame, circles as circles, plain boxes as before */
function colliderDist(x,z,c){
  var dx=x-(c.cx!=null?c.cx:(c.x1+c.x2)/2);
  var dz=z-(c.cz!=null?c.cz:(c.z1+c.z2)/2);
  if(c.circleR){
    var cd=Math.sqrt(dx*dx+dz*dz)-c.circleR;
    return cd>0?cd:0;
  }
  var hw=c.hw!=null?c.hw:(c.x2-c.x1)/2;
  var hd=c.hd!=null?c.hd:(c.z2-c.z1)/2;
  var lx=dx,lz=dz;
  if(c.rot){
    var co=Math.cos(c.rot),sn=Math.sin(c.rot);
    lx=dx*co-dz*sn;lz=dx*sn+dz*co;
  }
  var ox=Math.abs(lx)-hw,oz=Math.abs(lz)-hd;
  if(ox<=0&&oz<=0)return 0;
  var ax=ox>0?ox:0,az=oz>0?oz:0;
  return Math.sqrt(ax*ax+az*az);
}
function pointBlocked(x,z,r,forGhost,layer){
  perfCounters.pointBlocked++;
  if(W.mapRuntime?!terrainWalkable(x,z,r,layer):x*x+z*z>(WORLD_R+2.4-r)*(WORLD_R+2.4-r))
    return true;
  var cand=colCandidates(x-r,z-r,x+r,z+r);
  for(var i=0;i<cand.length;i++){
    var c=cand[i];
    if(!activeCollider(c,x,z,forGhost,layer))continue;
    if(colliderDist(x,z,c)<r)return true;
  }
  return false;
}
function projectileBlocked(x,y,z,r=.12){
  if(!W.mapRuntime)return pointBlocked(x,z,r,false)&&y<groundHeightAt(x,z)+3.4;
  if(outsideMap(x,z,r)||y<=groundHeightAt(x,z)+.05)return true;
  const list=colCandidates(x-r,z-r,x+r,z+r);
  for(const c of list)if(y+r>=c.bottomY&&y-r<=c.topY&&colliderDist(x,z,c)<r)return true;
  return false;
}
function resolveCollisions(ent,r,forGhost){
  perfCounters.resolveCalls++;
  var er=Math.sqrt(ent.x*ent.x+ent.z*ent.z);
  var eMax=WORLD_R+2.2-r;
  if(W.mapRuntime){const h=mapHalf()-r;ent.x=clamp(ent.x,-h,h);ent.z=clamp(ent.z,-h,h);}
  else if(er>eMax&&er>0.01){
    ent.x*=eMax/er;ent.z*=eMax/er;}
  /* margin beyond r: pushOut can move the body into a neighbour
     box, which the old full scan would then also resolve */
  var cand=colCandidates(ent.x-r-1.5,ent.z-r-1.5,ent.x+r+1.5,ent.z+r+1.5);
  /* three passes: one push can shove the body into the next box
     at a corner join, and a single pass left it wedged there */
  for(var pass=0;pass<5;pass++){
    var moved=false;
    for(var i=0;i<cand.length;i++){
      var c=cand[i];
      if(!activeCollider(c,ent.x,ent.z,forGhost,ent.layer))continue;
      var ox=ent.x,oz=ent.z;
      pushOut(ent,r,c);
      if(!terrainStep(ox,oz,ent.x,ent.z,r,ent.layer)){ent.x=ox;ent.z=oz;}
      if(ent.x!==ox||ent.z!==oz)moved=true;
    }
    if(!forGhost){
      for(var j=0;j<W.doors.length;j++){
        var d=W.doors[j];
        if(d.open<0.55)pushOut(ent,r,d);
      }
    }
    if(!moved)break;
  }
}
function pushOut(ent,r,c){
  var cx=c.cx!=null?c.cx:(c.x1+c.x2)/2;
  var cz=c.cz!=null?c.cz:(c.z1+c.z2)/2;
  var dx=ent.x-cx,dz=ent.z-cz;
  if(c.circleR){
    var d=Math.sqrt(dx*dx+dz*dz),want=c.circleR+r;
    if(d<want){
      if(d>0.000001){ent.x=cx+dx/d*want;ent.z=cz+dz/d*want;}
      else ent.x=cx+want;
    }
    return;
  }
  var hw=c.hw!=null?c.hw:(c.x2-c.x1)/2;
  var hd=c.hd!=null?c.hd:(c.z2-c.z1)/2;
  var co=c.rot?Math.cos(c.rot):1;
  var sn=c.rot?Math.sin(c.rot):0;
  /* into the box's own frame, push out there along
     the true outline, then back to the world: a
     corner of a rotated building now slides the body
     around the corner she can see */
  var lx=dx*co-dz*sn,lz=dx*sn+dz*co;
  var qx=clamp(lx,-hw,hw),qz=clamp(lz,-hd,hd);
  var ddx=lx-qx,ddz=lz-qz,d2=ddx*ddx+ddz*ddz;
  if(d2>=r*r)return;
  var nlx,nlz;
  if(d2>0.000001){
    var d=Math.sqrt(d2);
    nlx=qx+ddx/d*r;nlz=qz+ddz/d*r;
  }else{
    var pl=lx+hw,pr=hw-lx,pt=lz+hd,pb=hd-lz;
    var m=Math.min(pl,pr,pt,pb);
    nlx=lx;nlz=lz;
    if(m===pl)nlx=-hw-r;else if(m===pr)nlx=hw+r;
    else if(m===pt)nlz=-hd-r;else nlz=hd+r;
  }
  ent.x=cx+nlx*co+nlz*sn;
  ent.z=cz-nlx*sn+nlz*co;
}
function segHitsBox(x1,z1,x2,z2,c,pad,full=false){
  pad=pad||0;
  if(c.circleR){
    var dx=x2-x1,dz=z2-z1;
    var len2=dx*dx+dz*dz||1;
    var t=clamp(((c.cx-x1)*dx+(c.cz-z1)*dz)/len2,0,1);
    var px=x1+dx*t-c.cx,pz=z1+dz*t-c.cz;
    var rr=c.circleR+pad;
    return px*px+pz*pz<rr*rr;
  }
  /* the segment in the box's own frame, then the
     plain slab test against the true outline */
  var cx=c.cx!=null?c.cx:(c.x1+c.x2)/2;
  var cz=c.cz!=null?c.cz:(c.z1+c.z2)/2;
  var hw=(c.hw!=null?c.hw:(c.x2-c.x1)/2)+pad;
  var hd=(c.hd!=null?c.hd:(c.z2-c.z1)/2)+pad;
  var co=c.rot?Math.cos(c.rot):1;
  var sn=c.rot?Math.sin(c.rot):0;
  var ax1=x1-cx,az1=z1-cz,ax2=x2-cx,az2=z2-cz;
  var lx1=ax1*co-az1*sn,lz1=ax1*sn+az1*co;
  var lx2=ax2*co-az2*sn,lz2=ax2*sn+az2*co;
  var dx=lx2-lx1,dz=lz2-lz1,tmin=full?0:0.02,tmax=full?1:0.98;
  if(Math.abs(dx)<1e-9){if(lx1<-hw||lx1>hw)return false;}
  else{
    var ta=(-hw-lx1)/dx,tb=(hw-lx1)/dx;
    if(ta>tb){var tmp=ta;ta=tb;tb=tmp;}
    tmin=Math.max(tmin,ta);tmax=Math.min(tmax,tb);
    if(tmin>tmax)return false;
  }
  if(Math.abs(dz)<1e-9){if(lz1<-hd||lz1>hd)return false;}
  else{
    var tc=(-hd-lz1)/dz,td=(hd-lz1)/dz;
    if(tc>td){var tmp2=tc;tc=td;td=tmp2;}
    tmin=Math.max(tmin,tc);tmax=Math.min(tmax,td);
    if(tmin>tmax)return false;
  }
  return true;
}
function hasLOS(x1,z1,x2,z2){
  perfCounters.losCalls++;
  if(W.mapRuntime&&!W.mapRuntime.surface.canSee(x1,z1,x2,z2))return false;
  var loX=Math.min(x1,x2),hiX=Math.max(x1,x2);
  var loZ=Math.min(z1,z2),hiZ=Math.max(z1,z2);
  var cand=colCandidatesSegment(x1,z1,x2,z2);
  perfCounters.losCandidates+=cand.length;
  for(var i=0;i<cand.length;i++){
    var c=cand[i];
    if(!c.tall)continue;
    if(c.x2<loX||c.x1>hiX||c.z2<loZ||c.z1>hiZ)continue;
    if(segHitsBox(x1,z1,x2,z2,c,0)){
      if(!W.mapRuntime)return false;
      const y1=groundHeightAt(x1,z1)+1.6,y2=groundHeightAt(x2,z2)+1.6;
      // Check intersection against the vertical extent as well.
      const steps=Math.max(1,Math.ceil(Math.hypot(x2-x1,z2-z1)/.25));
      for(let j=0;j<=steps;j++){
        const t=j/steps,y=y1+(y2-y1)*t;
        if(y>=c.bottomY&&y<=c.topY&&colliderDist(x1+(x2-x1)*t,z1+(z2-z1)*t,c)<.13)return false;
      }
    }
  }
  for(var j=0;j<W.doors.length;j++){
    var d=W.doors[j];
    if(d.open<0.5&&segHitsBox(x1,z1,x2,z2,d,0))return false;
  }
  return true;
}
function ghostPathClear(x1,z1,x2,z2,pad=.32){
  perfCounters.losCalls++;
  if(!terrainStep(x1,z1,x2,z2,pad))return false;
  var loX=Math.min(x1,x2)-pad,hiX=Math.max(x1,x2)+pad;
  var loZ=Math.min(z1,z2)-pad,hiZ=Math.max(z1,z2)+pad;
  var cand=colCandidatesSegment(x1,z1,x2,z2);
  perfCounters.losCandidates+=cand.length;
  for(var i=0;i<cand.length;i++){
    var c=cand[i];
    if(!c.ghostBlock)continue;
    if(c.x2<loX||c.x1>hiX||c.z2<loZ||c.z1>hiZ)continue;
    if(segHitsBox(x1,z1,x2,z2,c,pad,pad===NAV_PAD)){
      if(!W.mapRuntime)return false;
      const steps=Math.max(1,Math.ceil(Math.hypot(x2-x1,z2-z1)/.35));
      for(let j=0;j<=steps;j++){
        const t=j/steps,x=x1+(x2-x1)*t,z=z1+(z2-z1)*t;
        if(activeCollider(c,x,z,true)&&colliderDist(x,z,c)<pad)return false;
      }
    }
  }
  return true;
}
/* Line of sight, cached per ghost for 90ms or 1.2m of movement:
   sight and hearing asked the same segment question every
   substep for every ghost. A 90ms-old answer changes no hunt;
   it removes most segment tests from the update. */
function losCached(ent,x1,z1,x2,z2){
  var now=(typeof game!=="undefined"&&game.elapsed)||0;
  if(ent._losAt!=null&&now-ent._losAt<0.09&&
     Math.abs(x1-ent._losX1)+Math.abs(z1-ent._losZ1)+
     Math.abs(x2-ent._losX2)+Math.abs(z2-ent._losZ2)<1.2)
    return ent._losVal;
  var v=hasLOS(x1,z1,x2,z2);
  ent._losAt=now;ent._losVal=v;
  ent._losX1=x1;ent._losZ1=z1;ent._losX2=x2;ent._losZ2=z2;
  return v;
}
function floorAt(x,z){
  for(var i=W.floorZones.length-1;i>=0;i--){
    var f=W.floorZones[i];
    if(x>=f.x1&&x<=f.x2&&z>=f.z1&&z<=f.z2)return f.floor;
  }
  return MAPS[game.mapKey].floor;
}
function safeIsActive(sz){
  return !game.allSafeOff&&sz.cooldown<=0&&sz.gauge>0;
}
function safeZoneAt(x,z,pad){
  for(var i=0;i<W.safeZones.length;i++){
    var s=W.safeZones[i];
    if(dist2d(x,z,s.x,s.z)<s.r+(pad||0))return s;
  }
  return null;
}

/* ================= A* pathfinding ================= */
var GRID_N=79,GRID_O=-78,GRID_STEP=2;
/* ================= ghost AI ================= */
function applyGhostType(gt){
  var v=gt.vis,b=GHOST_BODY[gt.id]||GHOST_BODY.chaser;
  ghostGroup.scale.set(v.w,v.h,v.w);
  ghostParts.bodyMat.color.setHex(v.dress).multiplyScalar(0.43);
  ghostParts.rimMat.uniforms.uColor.value.setHex(gt.boss?0xd8a8ae:0x9fc8ee);
  ghostParts.hairStrips.forEach(function(h){
    var m=h.pivot.children[0];
    if(h.baseScaleX==null)h.baseScaleX=m.scale.x;
    m.scale.y=v.hair;
    m.scale.x=h.baseScaleX*(0.85+v.hair*0.22)*(b.hairW||1);});
  if(ghostParts.hairBack){
    ghostParts.hairBack.scale.y=v.hair;
    ghostParts.hairBack.scale.x=(b.hairW||1);
  }
  if(ghostParts.hem)ghostParts.hem.scale.set(b.hemFlare||1,1,b.hemFlare||1);
  ghostParts.anim.tiltBase=v.tilt;
  ghostParts.anim.gait=v.gait;
  ghostParts.anim.body=b;
  ghostParts.arms.forEach(function(arm,i){
    arm.shoulder.visible=true;
    arm.shoulder.scale.set(1,b.armLen*0.88,1);
    arm.shoulder.position.x=arm.baseX*(b.shoulderW||1);
    arm.shoulder.position.y=arm.baseY-(i===1?b.shoulderDrop:0);
  });
  ghostParts.head.scale.set(b.headScale,b.headScale,b.headScale);
  ghostParts.head.position.set(0.045,0.46,0.025);
  ghostParts.neck.position.set(0.05,1.98+b.neckY,0.01);
  if(ghostParts.kit)Object.keys(ghostParts.kit).forEach(
    function(k){
      var o=ghostParts.kit[k];
      if(o&&o.isObject3D)o.visible=false;});
  if(ghostParts.bodyMesh)ghostParts.bodyMesh.scale.set(1,1,1);
  if(ghostParts.rimMesh)
    ghostParts.rimMesh.scale.set(1.032,1.006,1.032);
  [ghostParts.hairFrontL,ghostParts.hairFrontR].forEach(
    function(hf){if(hf)hf.scale.set(1,1,1);});
  ghostParts.hairStrips.forEach(function(h){
    h.pivot.scale.set(1,1,1);});
}

/* ================= player ================= */
/* her body radius for movement: 0.34m, down from
   0.45m. The narrowest deliberate gap in the world
   is the 0.8m alley between twin buildings; at
   0.45m she needed 0.9m and it was sealed, at
   0.34m she needs 0.68m and it is a real alley.
   Gaps under that are not left ambiguous: the
   twin alley is the minimum, everything else is
   either wider or visibly closed. */
var PLAYER_R=0.34;
/* hero/enemy bodies never overlap: bumping into an enemy
   stops the hero at body distance and bounces the inward
   velocity back, so she is shoved rather than buried */
function resolveEnemyBodies(){
  if(!challenge||!challenge.ghosts)return;
  for(const g of challenge.ghosts){
    if(g.dead||g.areaIdx!==challenge.areaIndex)continue;
    if(W.mapRuntime&&Math.abs(groundHeightAt(player.x,player.z)-groundHeightAt(g.x,g.z))>2.1)continue;
    const bodyR=g.isBoss||g.kind==='god'?1.4:
      g.kind==='tough'?1.0:0.55;
    const minD=PLAYER_R+bodyR;
    let dx=player.x-g.x,dz=player.z-g.z;
    let d=Math.hypot(dx,dz);
    if(d>=minD)continue;
    if(d<1e-4){dx=1;dz=0;d=1;}
    const nx=dx/d,nz=dz/d;
    const ox=player.x,oz=player.z;
    player.x=g.x+nx*minD;player.z=g.z+nz*minD;
    if(!terrainStep(ox,oz,player.x,player.z,PLAYER_R)){player.x=ox;player.z=oz;}
    resolveCollisions(player,PLAYER_R,false);
    const vn=(player.velX||0)*nx+(player.velZ||0)*nz;
    if(vn<0){
      player.velX-=vn*nx*1.6;player.velZ-=vn*nz*1.6;
    }
  }
}
function updatePlayer(dt){
  var ch=charOf();
  player.floor=floorAt(player.x,player.z);
  // nearest hide spot
  player.nearHide=null;
  if(!player.hiddenMode){
    var bestD=1e18;
    for(var i=0;i<W.hideZones.length;i++){
      var hz=W.hideZones[i];
      var hdx=player.x-hz.x,hdz=player.z-hz.z,d2=hdx*hdx+hdz*hdz;
      if(d2<hz.r*hz.r&&d2<bestD){bestD=d2;player.nearHide=hz;}
    }
  }
  /* the stick vector is damped, not raw: finger jitter and the
     release snap never reach the legs; keys stay immediate */
  if(joy.sx==null){joy.sx=0;joy.sy=0;}
  var joyK=1-Math.exp(-9*dt);
  joy.sx+=(joy.x-joy.sx)*joyK;joy.sy+=(joy.y-joy.sy)*joyK;
  if(Math.abs(joy.sx)<0.01)joy.sx=0;
  if(Math.abs(joy.sy)<0.01)joy.sy=0;
  var ix=joy.sx,iy=joy.sy;
  if(keys["w"]||keys["arrowup"])iy-=1;
  if(keys["s"]||keys["arrowdown"])iy+=1;
  if(keys["a"]||keys["arrowleft"])ix-=1;
  if(keys["d"]||keys["arrowright"])ix+=1;
  var mag=Math.sqrt(ix*ix+iy*iy);
  if(mag>1){ix/=mag;iy/=mag;mag=1;}
  if(player.hiddenMode)mag=0;
  player.moving=mag>0.16;
  /* bow stiffness: the half second after a volley she
     can barely move and cannot dash, whatever her level */
  player.dashing=player.moving&&!player.crouch&&
    (joy.dashOn||keys["shift"]);
  if(player.dashing)stats.dashTime+=dt;

  // stepping over low obstacles
  var onLow=false,stepTop=0;
  var lowCand=colCandidates(player.x-0.6,player.z-0.6,player.x+0.6,player.z+0.6);
  for(var li=0;li<lowCand.length;li++){
    var lc=lowCand[li];
    if(lc.low&&colliderDist(player.x,player.z,lc)<=0){
      onLow=true;
      if(lc.step)stepTop=Math.max(stepTop,lc.topY||0);
    }
  }
  /* stairs and terrace treads lift the eye by their real
     height; other low obstacles are a small vault */
  var liftTarget=stepTop>0?clamp(stepTop,0,2.6):
    (onLow&&player.moving?0.34:0);
  player.stepLift=lerp(player.stepLift,liftTarget,
    1-Math.exp(-7*dt));

  var baseSpeed=game.flow==="challenge"?
    (player.crouch?heroWalk()*CFG.crouchRatio:
     player.dashing?heroDash():heroWalk()):
    (player.crouch?CFG.walkSpeed*CFG.crouchRatio*ch.crouch:
     player.dashing?CFG.walkSpeed*CFG.dashRatio*ch.dash:
     CFG.walkSpeed*ch.move);
  var speedScale=player.dashing?1:Math.pow(clamp((mag-0.12)/0.72,0,1),0.82);
  if(player.hurtBoostT>0)player.hurtBoostT-=dt;
  var speed=baseSpeed*speedScale*(onLow?Math.min(1,0.62*ch.vault):1)*
    (player.hurtBoostT>0?1.28:1)*
    (player.castT>0?CAST_SPEED_MUL:1);
  /* velocity eases toward the stick instead of snapping: starts and
     stops have weight, direction changes curve, dash still bites */
  stepLook(dt);
  var wantVx=0,wantVz=0;
  if(player.moving){
    var moveYaw=camYawNow();
    var fx=-Math.sin(moveYaw),fz=-Math.cos(moveYaw);
    var rx=Math.cos(moveYaw),rz=-Math.sin(moveYaw);
    var vx=fx*(-iy)+rx*ix,vz=fz*(-iy)+rz*ix;
    var vl=Math.sqrt(vx*vx+vz*vz)||1;
    speed*=slopeMul(player.x,player.z,vx/vl,vz/vl);
    wantVx=vx/vl*speed;wantVz=vz/vl*speed;
  }
  if(player.velX==null){player.velX=0;player.velZ=0;}
  var easeRate=
    (player.moving?(player.dashing?6:8):21);
  var easeK=1-Math.exp(-easeRate*dt);
  player.velX+=(wantVx-player.velX)*easeK;
  player.velZ+=(wantVz-player.velZ)*easeK;
  if(hunt?.rootUntil>game.elapsed){player.velX=player.velZ=0;player.moving=player.dashing=false}
  var actualSpeed=Math.sqrt(player.velX*player.velX+player.velZ*player.velZ);
  player.speedNow=actualSpeed;
  if(actualSpeed>0.04){
    player._preMoveX=player.x;player._preMoveZ=player.z;
    var step=actualSpeed*dt;
    /* small axis-separated steps: corners, stair cheeks and
       wall joins slide instead of pinning the body, and a
       blocked axis loses only its own velocity */
    var subSteps=Math.max(1,Math.min(12,Math.ceil(step/0.16)));
    var subDt=dt/subSteps;
    for(var msi=0;msi<subSteps;msi++){
      var beforeX=player.x,beforeZ=player.z;
      player.x+=player.velX*subDt;
      if(!terrainStep(beforeX,beforeZ,player.x,player.z,PLAYER_R))player.x=beforeX;
      resolveCollisions(player,PLAYER_R,false);
      if(Math.abs(player.x-beforeX)<Math.abs(player.velX*subDt)*0.18&&
         Math.abs(player.velX)>0.2)player.velX*=0.35;
      beforeX=player.x;beforeZ=player.z;
      player.z+=player.velZ*subDt;
      if(!terrainStep(beforeX,beforeZ,player.x,player.z,PLAYER_R))player.z=beforeZ;
      resolveCollisions(player,PLAYER_R,false);
      if(Math.abs(player.z-beforeZ)<Math.abs(player.velZ*subDt)*0.18&&
         Math.abs(player.velZ)>0.2)player.velZ*=0.35;
    }
    /* corner assist: pushing diagonally into a join slides the
       body along the wall toward the open side instead of
       stopping dead until the stick angle changes */
    if(player.moving&&actualSpeed>0.6){
      var wantLen=Math.sqrt(wantVx*wantVx+wantVz*wantVz)||1;
      var gotX=player.x-(player._preMoveX!=null?player._preMoveX:player.x);
      var gotZ=player.z-(player._preMoveZ!=null?player._preMoveZ:player.z);
      var gotAlong=(gotX*wantVx+gotZ*wantVz)/wantLen;
      if(gotAlong<step*0.25){
        var tx2=-wantVz/wantLen,tz2=wantVx/wantLen;
        var side=(gotX*tx2+gotZ*tz2)>=0?1:-1;
        var slid=false;
        for(var att=0;att<2&&!slid;att++){
          var nx=player.x+tx2*side*step*0.85;
          var nz=player.z+tz2*side*step*0.85;
          if(terrainStep(player.x,player.z,nx,nz,PLAYER_R)&&!pointBlocked(nx,nz,PLAYER_R,false)){
            player.x=nx;player.z=nz;
            resolveCollisions(player,PLAYER_R,false);slid=true;break;}
          side*=-1;
        }
        /* wedged in a join or against a step cheek: try the
           eight compass nudges nearest the wanted direction;
           the body always leaves a corner it walked into */
        if(!slid&&gotAlong<step*0.12){
          var bestA=null,bestDot=-2;
          for(var na=0;na<8;na++){
            var nang=na/8*Math.PI*2;
            var ndx=Math.sin(nang),ndz=Math.cos(nang);
            var ndot=(ndx*wantVx+ndz*wantVz)/wantLen;
            if(ndot<0.25)continue;
            var nnx=player.x+ndx*Math.max(step,0.09);
            var nnz=player.z+ndz*Math.max(step,0.09);
            if(!terrainStep(player.x,player.z,nnx,nnz,PLAYER_R)||pointBlocked(nnx,nnz,PLAYER_R,false))continue;
            if(ndot>bestDot){bestDot=ndot;bestA=[nnx,nnz];}
          }
          if(bestA){player.x=bestA[0];player.z=bestA[1];
            resolveCollisions(player,PLAYER_R,false);}
        }
      }
    }
    stats.distance+=step;
    if(player.moving){
      player.bobPhase+=dt*actualSpeed*1.85;
      player.stepAcc+=step;
      var stride=player.dashing?2.8:(player.crouch?1.9:2.15);
      if(player.stepAcc>=stride){
        player.stepAcc=0;
        sndFootstep(player.dashing,player.crouch,player.floor);
      }
    }
  }else resolveCollisions(player,PLAYER_R,false);
  player.groundH=groundHeightAt(player.x,player.z);
  if(player.hiddenMode)player.breath=player.breathMax;
  else player.breath=Math.min(player.breathMax,player.breath+CFG.breathRegen*dt);
  if(!protectedZone())game.safeStayT=0;

  var prevSafe=game.currentSafe;
  game.currentSafe=safeZoneAt(player.x,player.z,-0.1);
  if(game.currentSafe&&game.currentSafe!==prevSafe&&safeIsActive(game.currentSafe)){
    var sz2=game.currentSafe;
    stats.safeUses++;sz2.uses++;sz2.lastEnter=game.elapsed;
    sndChime();
    if(game.safeStepped.indexOf(sz2)<0){
      game.safeStepped.push(sz2);
      challenge.barrierCount=game.safeStepped.length;
    }
    if(!challenge.safeStepped){challenge.safeStepped=true;toast("結界",1.4);}
  }
  // route recording
  stats.routeTimer-=dt;
  if(stats.routeTimer<=0){
    stats.routeTimer=0.5;
    stats.route.push({x:player.x,z:player.z});
  }
}

/* ================= doors / events ================= */
function updateEvents(dt,dist){
  if(game.hearMask>0)game.hearMask-=dt;
  if(game.blackout>0)game.blackout-=dt;
  game.nextBlackout-=dt;
  if(game.nextBlackout<=0){
    game.nextBlackout=rand(42,72);
    game.blackout=0;
    toast("停電",1.4);
    tone(120,40,0.6,"sine",0.16);
  }
  game.nextTone-=dt;
  if(game.nextTone<=0){game.nextTone=rand(27,52);sndPianoTone();}
  if(ghost.state==="chase"){
    game.chasePulse-=dt;
    if(game.chasePulse<=0){game.chasePulse=rand(0.5,0.78);sndChasePulse();}
  }
  game.breathCd-=dt;
  if(game.impactCd>0)game.impactCd-=dt;
  var gtBreath=ghostTypeOf();
  if(dist<(gtBreath.stepVol<0.2?8.5:9.5)&&dist>1.4&&game.breathCd<=0&&game.grace<=0){
    var bDot=((ghost.x-player.x)*-Math.sin(player.yaw)+
              (ghost.z-player.z)*-Math.cos(player.yaw))/Math.max(0.1,dist);
    if(bDot<(gtBreath.stepVol<0.2?-0.05:-0.45)&&!player.lookBack){
      sndGhostBreath(dist);
      game.breathCd=gtBreath.stepVol<0.2?rand(2.4,3.8):rand(3.4,5.6);
    }
  }
  if(W.flickers)W.flickers.forEach(function(f){
    if(f.x!=null&&dist2d(player.x,player.z,f.x,f.z)<9&&Math.random()<dt*0.22)
      sndBuzz(relPan(f.x,f.z),0.018);
  });
  game.nextFall-=dt;
  if(game.nextFall<=0){
    game.nextFall=rand(30,58);
    var a=rand(0,Math.PI*2);
    sndFall(Math.sin(a));
    
  }
  // near miss
  game.nearMissCd-=dt;
  if(dist<2.35&&dist>CFG.catchRadius&&ghost.state!=="chase"&&game.nearMissCd<=0&&game.grace<=0){
    game.nearMissCd=9;
    sndNearMiss();
    game.fovPulse=1;
    
  }
  if(game.fovPulse>0)game.fovPulse=Math.max(0,game.fovPulse-dt*1.6);
}

/* ================= performance monitor =================
   Frame-time distribution, not average FPS: p95/p99 and long-frame
   rate drive automatic quality. HUD writes are counted too. */
var perfStats={frames:[],frameCount:0,longFrames:0,veryLongFrames:0,
  inputMs:[],inputSamples:[],lastQualityAt:0,
  hudUpdates:0,minimapUpdates:0,domWrites:0,hudStartedAt:0,
  autoStage:0,lastDecisionAt:0,decisions:[]};
function recordInputLatency(t0){
  /* real events carry a timeStamp on the performance timeline;
     synthetic dispatch may carry epoch time instead, which would
     read as a huge negative latency. Fall back to handler receipt
     time then, so the sample is handler-to-frame, never nonsense. */
  var now=perfStats.lastFrameMs||0;
  if(!(t0>=0&&t0<=now+5000))t0=now;
  /* tag the sample so outliers can be excluded by a stated rule,
     not by eye: mode, game-elapsed, time since the last automatic
     quality resize, and tab visibility at receipt */
  var tag={mode:(typeof game!=="undefined"?game.mode:"?"),
    elapsed:(typeof game!=="undefined"?game.elapsed:0),
    qualityAgo:perfStats.lastQualityAt?now-perfStats.lastQualityAt:1e9,
    hidden:!!document.hidden};
  requestAnimationFrame(function(ts){
    var ms=Math.max(0,(ts||now)-t0);
    tag.ms=ms;
    perfStats.inputMs.push(ms);
    if(perfStats.inputMs.length>240)perfStats.inputMs.shift();
    perfStats.inputSamples.push(tag);
    if(perfStats.inputSamples.length>240)perfStats.inputSamples.shift();
  });
}
function recordFrameTime(ms){
  if(!(ms>0&&ms<1000))return;
  perfStats.frameMsEma=perfStats.frameMsEma?
    perfStats.frameMsEma*0.8+ms*0.2:ms;
  perfStats.frames.push(ms);
  if(perfStats.frames.length>600)perfStats.frames.shift();
  perfStats.frameCount++;
  if(ms>25)perfStats.longFrames++;
  if(ms>50)perfStats.veryLongFrames++;
}
function percentileOf(values,q){
  if(!values.length)return 0;
  var a=values.slice().sort(function(x,y){return x-y;});
  return a[Math.min(a.length-1,Math.max(0,Math.ceil(q*a.length)-1))];
}
/* Input latency, raw and filtered. Exclusion rule, stated once:
   a sample is excluded only if it was received outside play
   (menu/countdown), in the first 2s of a run (stage-build and
   countdown transition), within 500ms after an automatic-quality
   resize, while the tab was hidden, or above 1000ms (suspension,
   not input). Everything else counts, however slow the frame was:
   a long frame blocking input is real latency and stays in. */
function inputStats(){
  var raw=[],kept=[],excluded={mode:0,start:0,resize:0,hidden:0,suspend:0};
  perfStats.inputSamples.forEach(function(t){
    raw.push(t.ms);
    if(t.mode!=="playing")excluded.mode++;
    else if(t.elapsed<2)excluded.start++;
    else if(t.qualityAgo<500)excluded.resize++;
    else if(t.hidden)excluded.hidden++;
    else if(t.ms>1000)excluded.suspend++;
    else kept.push(t.ms);
  });
  function line(a){
    return {n:a.length,
      p50:a.length?percentileOf(a,0.5):null,
      p95:a.length?percentileOf(a,0.95):null,
      max:a.length?Math.max.apply(null,a):null};
  }
  return {raw:line(raw),filtered:line(kept),excluded:excluded,
    excludedTotal:raw.length-kept.length};
}
function perfSnapshot(){
  var f=perfStats.frames;
  var mean=f.length?f.reduce(function(a,b){return a+b;},0)/f.length:0;
  var hudSec=perfStats.hudStartedAt?
    Math.max(0.001,((perfStats.lastFrameMs||0)-perfStats.hudStartedAt)/1000):0;
  var variance=f.length?f.reduce(function(a,b){return a+(b-mean)*(b-mean);},0)/f.length:0;
  return {samples:f.length,meanMs:mean,sdMs:Math.sqrt(variance),
    p50Ms:percentileOf(f,0.5),
    p95Ms:percentileOf(f,0.95),p99Ms:percentileOf(f,0.99),
    maxMs:f.length?Math.max.apply(null,f):0,
    fps:mean?1000/mean:0,
    longFramePct:f.length?100*f.filter(function(x){return x>25;}).length/f.length:0,
    veryLongFramePct:f.length?100*f.filter(function(x){return x>50;}).length/f.length:0,
    hudHz:hudSec?perfStats.hudUpdates/hudSec:0,
    minimapHz:hudSec?perfStats.minimapUpdates/hudSec:0,
    domWrites:perfStats.domWrites,autoStage:perfStats.autoStage,
    pixelRatio:renderer.getPixelRatio?renderer.getPixelRatio():pixelCap,
    drawCalls:renderer.info&&renderer.info.render?renderer.info.render.calls:0,
    triangles:renderer.info&&renderer.info.render?renderer.info.render.triangles:0,
    flashShadow:false,moonShadow:moon.castShadow,
    lampLightsOn:(W&&W.lampLights)?W.lampLights.filter(function(l){
      return l.visible;}).length:0,
    lampLightsTotal:(W&&W.lampLights)?W.lampLights.length:0,
    renderMs:perfStats.renderMs||0,
    updateMs:perfStats.updateMs||0,
    aiMs:perfStats.aiMs||0,visualMs:perfStats.visualMs||0,
    hudMs:perfStats.hudMs||0,
    sections:(function(){
      var out={},den=Math.max(1,perfCounters.frames);
      for(var name in perfSections){
        var sec=perfSections[name];
        out[name]={msPerFrame:sec.ms/den,
          msPerCall:sec.n?sec.ms/sec.n:0,calls:sec.n,
          callsPerFrame:sec.n/den,maxMs:sec.max};
      }
      return out;
    })(),
    counters:(function(){
      var out={},den=Math.max(1,perfCounters.frames);
      for(var k in perfCounters)out[k]=perfCounters[k];
      out.framesCounted=perfCounters.frames;
      out.repathPerFrame=(perfCounters.repathMain+
        perfCounters.repathExtra)/den;
      out.astarPerFrame=perfCounters.astarCalls/den;
      out.astarExpandedPerCall=perfCounters.astarCalls?
        perfCounters.astarExpanded/perfCounters.astarCalls:0;
      out.astarMsPerFrame=perfCounters.astarMs/den;
      out.losPerFrame=perfCounters.losCalls/den;
      out.losCandidatesPerCall=perfCounters.losCalls?
        perfCounters.losCandidates/perfCounters.losCalls:0;
      out.colCandidatesPerQuery=perfCounters.colQueries?
        perfCounters.colCandidates/perfCounters.colQueries:0;
      out.substepsPerFrame=perfCounters.substeps/den;
      return out;
    })(),
    input:inputStats()};
}
/* Slope microbenchmark: time N iterations and 2N iterations and
   divide the difference. The timer quantum and any per-call
   clock advance cancel in the subtraction; what remains is the
   marginal cost of one call. Totals are reported alongside so
   the reader can see whether the slope is real or timer floor. */
function autoQualityDecision(snapshot,stage){
  if(stage>0&&snapshot.samples>=80&&snapshot.p95Ms<17&&snapshot.longFramePct<2)return -1;
  if(stage>=3)return 0;
  /* a device this slow may take ten seconds to gather 45 frames:
     decide on fewer samples when each frame is already long, so
     relief arrives inside the first seconds of a chase, not after */
  if(snapshot.samples>=8&&snapshot.p95Ms>50)return Math.min(2,3-stage);
  if(snapshot.samples>=14&&snapshot.p95Ms>30)return 1;
  if(snapshot.samples<30)return 0;
  if(snapshot.p95Ms>25||snapshot.veryLongFramePct>4)return Math.min(2,3-stage);
  if(snapshot.p95Ms>19||snapshot.longFramePct>9)return 1;
  return 0;
}
/* Lamp point-lights are the fragment cost: every Standard material
   pays for every light in the scene, even one 60m away whose own
   distance cutoff already makes it contribute nothing. Keep only
   the nearest few switched on (a fixed count, so the shader does
   not recompile as you move); emissive panels and light pools of
   the rest stay, so the place still reads lit. */
var lampBudgetAt=0;
function lampBudgetCount(){
  /* fixed count per tier: dropping street lights mid-play changed
     the night itself, not just the frame rate. The tier sets how
     many nearest lamps are real point lights; the rest keep their
     emissive panel and light pool, so the street still reads lit. */
  if(softwareGL)return (game.mode==="playing"||
    game.mode==="countdown")?2:0;
  return qualityProfile().lamps;
}
function updateLampBudget(force,nowMs){
  if(!W||!W.lampLights||(!W.mapRuntime&&!W.lampLights.length))return;
  var now=(nowMs!=null?nowMs:(perfStats.lastFrameMs||0));
  if(!force&&now-lampBudgetAt<800)return;
  /* re-sorting lamps and walking every stage child four times a
     second is update JS spent on a picture that has not changed:
     only redo it after moving 5m, changing play/menu state, or
     when forced (stage load, quality step) */
  var playingNow=(game.mode==="playing"||game.mode==="countdown"||
    game.mode==="caught"||game.mode==="paused");
  var cx0=playingNow?player.x:camera.position.x;
  var cz0=playingNow?player.z:camera.position.z;
  if(!force&&updateLampBudget._x!=null&&
     updateLampBudget._playing===playingNow&&
     (cx0-updateLampBudget._x)*(cx0-updateLampBudget._x)+
     (cz0-updateLampBudget._z)*(cz0-updateLampBudget._z)<64){
    lampBudgetAt=now;return;
  }
  updateLampBudget._x=cx0;updateLampBudget._z=cz0;
  updateLampBudget._playing=playingNow;
  perfCounters.lampCullCalls++;
  lampBudgetAt=now;
  var cx=(game.mode==="playing"||game.mode==="countdown"||
    game.mode==="caught"||game.mode==="paused")?player.x:camera.position.x;
  var cz=(game.mode==="playing"||game.mode==="countdown"||
    game.mode==="caught"||game.mode==="paused")?player.z:camera.position.z;
  var sorted=W.lampLights.slice().sort(function(a,b){
    var da=(a.position.x-cx)*(a.position.x-cx)+(a.position.z-cz)*(a.position.z-cz);
    var db=(b.position.x-cx)*(b.position.x-cx)+(b.position.z-cz)*(b.position.z-cz);
    return da-db;});
  var keep=Math.min(lampBudgetCount(),sorted.length);
  sorted.forEach(function(l,i){l.visible=i<keep;});
  /* distance culling: hundreds of small props sit beyond the fog
     on the large stage and in the town, invisible yet still drawn.
     Hide static stage children whose bounding sphere is past the
     fog; restore everything for menu views. Radius is cached, and
     large ground/wall pieces carry a large radius, so nothing the
     player stands on can vanish. */
  var playing=(game.mode==="playing"||game.mode==="countdown"||
    game.mode==="caught"||game.mode==="paused")&&
    true;
  updateLampBudget._culled=true;
  var fogFar=(MAPS[game.mapKey]?MAPS[game.mapKey].fog[2]:68);
  /* in play, cull at the weather-adjusted fog distance the frame
     actually uses (scene.fog), plus the tier pad: beyond it a prop
     is fully fog-coloured. Menus cull wider: the title keeps its
     skyline, the town behind the camera still stops costing. */
  var playFogFar=(playing&&scene.fog)?scene.fog.far:fogFar;
  var cullR=playing?playFogFar+qualityProfile().cullPad:fogFar+52;
  if(!W._cullList||W._cullListFor!==W.group.children.length){
    W._cullList=W.group.children.filter(function(o){return !o.isLight;});
    W._cullListFor=W.group.children.length;
  }
  perfCounters.lampCullChildren+=W._cullList.length;
  W._cullList.forEach(function(o){
    if(o.isLight||o.isInstancedMesh||o.isLineSegments||
       o===W.skyGroup){o.visible=true;return;}
    if(o.userData._cullR==null){
      var r=3;
      if(o.isMesh&&o.geometry){
        var pr=o.geometry.parameters;
        if(pr&&(pr.width||pr.depth)){
          r=Math.hypot(pr.width||0,pr.depth||pr.height||0)/2+0.6;
        }else if(pr&&pr.radiusTop!=null){
          r=Math.max(pr.radiusTop,pr.radiusBottom||0)+0.6;
        }else if(pr&&pr.radius!=null){
          r=pr.radius+0.6;
        }else{
          if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
          var bs=o.geometry.boundingSphere;
          if(bs)r=Math.hypot(bs.center.x,bs.center.z)+bs.radius;
        }
      }else if(o.children&&o.children.length){
        o.children.forEach(function(c){
          var cr=2;
          if(c.isMesh&&c.geometry){
            if(!c.geometry.boundingSphere)c.geometry.computeBoundingSphere();
            if(c.geometry.boundingSphere)cr=c.geometry.boundingSphere.radius;
          }
          r=Math.max(r,Math.hypot(c.position.x,c.position.z)+cr);
        });
      }
      o.userData._cullR=r*Math.max(Math.abs(o.scale.x),Math.abs(o.scale.z),1);
    }
    if(o.userData._fogIdx!=null&&qualityProfile().fog<1&&
       o.userData._fogIdx%2===1){o.visible=false;return;}
    var dx=(o.userData._cullX!=null?o.userData._cullX:o.position.x)-cx;
    var dz=(o.userData._cullZ!=null?o.userData._cullZ:o.position.z)-cz;
    o.visible=(dx*dx+dz*dz)<
      (cullR+o.userData._cullR)*(cullR+o.userData._cullR);
  });
}
function applyAutoQuality(stage){
  perfStats.autoStage=stage;
  perfStats.lastQualityAt=perfStats.lastFrameMs||0;
  applyQualityVisuals();
}
function maybeAutoQuality(nowMs){
  if(softwareGL||game.mode!=="playing"||game.elapsed<0.5)return;
  
  if(nowMs-perfStats.lastDecisionAt<700)return;
  var snap=perfSnapshot();
  var step=autoQualityDecision(snap,perfStats.autoStage);
  if(!step)return;
  /* changing resolution mid-chase can hitch at the worst moment;
     defer briefly, but never indefinitely */
  if(ghost.state==="chase"&&nowMs-perfStats.lastDecisionAt<2500)return;
  perfStats.lastDecisionAt=nowMs;
  var next=clamp(perfStats.autoStage+step,0,3);
  perfStats.decisions.push({at:Math.round(game.elapsed*10)/10,
    from:perfStats.autoStage,to:next,p95Ms:Math.round(snap.p95Ms*10)/10,
    longFramePct:Math.round(snap.longFramePct*10)/10});
  applyAutoQuality(next);
  perfStats.frames.length=0;
  /* section/counter window restarts with the frame window, so the
     completion values describe the post-decision device only */
  perfResetCounters();
}
var hudCache={};
/* Direct cached-element writes: the old hudSet took a fresh closure
   per call, dozens per HUD tick, for the GC to collect. Values are
   still deduped through hudCache, so a write here is a real DOM
   write and is counted as one. */
function hudText(id,value){
  value=String(value);
  var key="text:"+id;
  if(hudCache[key]===value)return;
  hudCache[key]=value;perfStats.domWrites++;perfCounters.domWrites++;
  $(id).textContent=value;
}
function hudClass(id,value){
  var key="class:"+id;
  if(hudCache[key]===value)return;
  hudCache[key]=value;perfStats.domWrites++;perfCounters.domWrites++;
  $(id).className=value;
}
function hudStyle(id,prop,value){
  var key="style:"+id+":"+prop;
  if(hudCache[key]===value)return;
  hudCache[key]=value;perfStats.domWrites++;perfCounters.domWrites++;
  $(id).style[prop]=value;
}
function hudToggle(id,cls,on){
  on=!!on;
  var key="toggle:"+id+":"+cls;
  if(hudCache[key]===on)return;
  hudCache[key]=on;perfStats.domWrites++;perfCounters.domWrites++;
  $(id).classList.toggle(cls,on);
}
function hudAttr(id,attr,value){
  var key="attr:"+id+":"+attr;
  if(hudCache[key]===value)return;
  hudCache[key]=value;perfStats.domWrites++;perfCounters.domWrites++;
  $(id).setAttribute(attr,value);
}

/* ================= HUD ================= */
function buildMinimapBase(){}
function drawMinimap(time){}
/* small map: the shape of the place, hide spots (pale
   diamonds), barriers (red rings: she respawns there),
   supplies (green crosses and colored gems), every ghost as a dot in her
   area colour, growing with respawn rank, the red boss
   (one large red
   dot, clamped to the edge when off-window) and you, as
   an arrow with a faint view cone. The static
   layer is cached and only
   redrawn when the place or the view window changes;
   barriers and the boss move, so they draw every frame. */
var minimapCache={w:null,cx:0,cz:0,r:0,canvas:null};
var minimapZoom=false;
(function(){
  var cv=document.getElementById("minimap");
  if(!cv)return;
  cv.addEventListener("pointerdown",function(e){
    e.preventDefault();e.stopPropagation();
    minimapZoom=!minimapZoom;
    cv.classList.toggle("zoom",minimapZoom);
    document.body.classList.toggle("minimapZoom",minimapZoom);
    cv.width=cv.height=minimapZoom?336:168;
    minimapCache={w:null,cx:0,cz:0,r:0,canvas:null};
    if(typeof drawMinimap==="function")drawMinimap();
  });
})();
/* the HUD is not left to whichever transition last touched
   it: while a run is on screen (playing, countdown, pause,
   caught) this re-asserts the map, tally, life, level and
   experience every frame, so rotation, area moves, death
   and revival, boss kills, retries and quality switches
   can never leave them missing */
function ensureHudVisible(){
  if(typeof game==="undefined"||!game)return;
  var m=game.mode;
  if(m!=="playing"&&m!=="countdown"&&m!=="paused"&&
     m!=="caught")return;
  var hud=$("hud");
  var hudWasOff=!!(hud&&!hud.classList.contains("on"));
  if(hudWasOff)hud.classList.add("on");
  var ctl=$("controls");
  if(ctl&&!ctl.classList.contains("on"))
    ctl.classList.add("on");
  if(game.flow==="challenge"&&
     !document.body.classList.contains("challenge"))
    document.body.classList.add("challenge");
  if(typeof updateAreaOverview==="function")
    updateAreaOverview();
  if(hudWasOff){
    if(typeof updateKillTally==="function")updateKillTally();
    if(typeof updateHeroUI==="function")updateHeroUI();
    if(typeof drawMinimap==="function")drawMinimap();
  }
}
function drawMinimapFallback(cv){
  try{
    if(!cv.width)cv.width=168;
    if(!cv.height)cv.height=168;
    var c=cv.getContext("2d"),S=cv.width;
    c.fillStyle="#0a1018";c.fillRect(0,0,S,S);
    c.strokeStyle="rgba(238,242,246,0.5)";c.lineWidth=3;
    c.strokeRect(2,2,S-4,S-4);
    c.fillStyle="#ffffff";
    c.beginPath();c.arc(S/2,S/2,7,0,Math.PI*2);c.fill();
  }catch(err){}
}
function drawMinimap(){
  var cv=$("minimap");
  if(!cv)return;
  if(typeof W==="undefined"||!W||
     typeof player==="undefined"||!player){
    drawMinimapFallback(cv);return;}
  try{drawMinimapInner(cv);}
  catch(err){
    /* a failed map draw must never leave a blank hole:
       drop the cached base, paint the panel, and let the
       next HUD tick rebuild the real map */
    minimapCache={w:null,cx:0,cz:0,r:0,canvas:null};
    drawMinimapFallback(cv);
  }
}
function drawMinimapInner(cv){
  if(!cv.width)cv.width=168;
  if(!cv.height)cv.height=168;
  var ctx=cv.getContext("2d");
  var S=cv.width;
  var bound=(W.town?362:Math.max(30,(W.worldR||76)-2));
  /* tap toggles between the close view and the whole map */
  var viewR=minimapZoom?(W.mapRuntime?mapHalf():bound)
    :(W.mapRuntime?mapHalf():48);
  var cx=minimapZoom||W.mapRuntime||bound<=88?0:clamp(Math.round(player.x/16)*16,
    -bound+viewR,bound-viewR);
  var cz=minimapZoom||W.mapRuntime||bound<=88?0:clamp(Math.round(player.z/16)*16,
    -bound+viewR,bound-viewR);
  var scale=(S/2-6)/viewR;
  function mx(x){return S/2+(x-cx)*scale;}
  function mz(z){return S/2+(z-cz)*scale;}
  var areaKey=(typeof challenge!=="undefined"&&
    challenge.areaMode)?(challenge.areaIndex||0):-1;
  if(cv.style.borderColor!==(areaKey>=0?
      AREA_CSS[areaKey]:""))
    cv.style.borderColor=areaKey>=0?AREA_CSS[areaKey]:"";
  if(minimapCache.w!==W||minimapCache.cx!==cx||
     minimapCache.cz!==cz||minimapCache.r!==viewR||
     minimapCache.area!==areaKey||minimapCache.s!==S||
     !minimapCache.canvas){
    var off=document.createElement("canvas");
    off.width=S;off.height=S;
    var c=off.getContext("2d");
    c.fillStyle="rgba(4,7,12,0.88)";
    c.fillRect(0,0,S,S);
    /* ground inside the boundary */
    c.fillStyle="rgba(28,40,54,0.9)";
    c.beginPath();
    if(W.mapRuntime)c.rect(mx(-mapHalf()),mz(-mapHalf()),mapHalf()*2*scale,mapHalf()*2*scale);
    else c.arc(mx(0),mz(0),WORLD_R*scale,0,Math.PI*2);
    c.fill();
    /* walls and buildings: the shape of the place */
    c.fillStyle="rgba(196,210,226,0.78)";
    (W.colliders||[]).forEach(function(col){
      if(col.low||col.occlude)return;
      var w=(col.x2-col.x1)*scale,d=(col.z2-col.z1)*scale;
      if(w<1&&d<1)return;
      if(col.circleR){
        c.beginPath();
        c.arc(mx(col.cx),mz(col.cz),
          Math.max(0.7,col.circleR*scale),0,Math.PI*2);
        c.fill();return;
      }
      if(col.rot){
        c.save();
        c.translate(mx(col.cx),mz(col.cz));
        c.rotate(-col.rot);
        c.fillRect(-col.hw*scale,-col.hd*scale,
          Math.max(1,col.hw*2*scale),
          Math.max(1,col.hd*2*scale));
        c.restore();return;
      }
      c.fillRect(mx(col.x1),mz(col.z1),
        Math.max(1,w),Math.max(1,d));
    });
    /* hide spots */
    c.fillStyle="rgba(210,226,240,0.9)";
    (W.hideZones||[]).forEach(function(hz){
      var x=mx(hz.hx!=null?hz.hx:hz.x),
          y=mz(hz.hz!=null?hz.hz:hz.z);
      if(x<-4||y<-4||x>S+4||y>S+4)return;
      c.beginPath();
      c.moveTo(x,y-3.4);c.lineTo(x+3.4,y);
      c.lineTo(x,y+3.4);c.lineTo(x-3.4,y);
      c.closePath();c.fill();
    });
    /* 25m grid, so the size of the place reads off the map */
    c.strokeStyle="rgba(238,242,246,0.13)";
    c.lineWidth=1;
    for(var gv=-Math.floor(bound/25)*25;gv<=bound;gv+=25){
      c.beginPath();c.moveTo(mx(gv),mz(-bound));
      c.lineTo(mx(gv),mz(bound));c.stroke();
      c.beginPath();c.moveTo(mx(-bound),mz(gv));
      c.lineTo(mx(bound),mz(gv));c.stroke();
    }
    var bCol=(typeof challenge!=="undefined"&&
      challenge.areaMode)?
      AREA_CSS[clamp(challenge.areaIndex||0,0,6)]:
      "rgba(238,242,246,0.5)";
    c.strokeStyle=bCol;c.lineWidth=4;
    c.beginPath();
    if(W.mapRuntime)c.rect(mx(-mapHalf()),mz(-mapHalf()),mapHalf()*2*scale,mapHalf()*2*scale);
    else c.arc(mx(0),mz(0),WORLD_R*scale,0,Math.PI*2);
    c.stroke();
    minimapCache={w:W,cx:cx,cz:cz,r:viewR,area:areaKey,s:S,canvas:off};
  }
  ctx.fillStyle="#0a1018";
  ctx.fillRect(0,0,S,S);
  ctx.drawImage(minimapCache.canvas,0,0);
  if(stageCue?.id==='jukai'){
    const angle=minimapZoom?0:stageCue.north;
    ctx.save();ctx.translate(S/2,12);ctx.rotate(angle);ctx.strokeStyle='#c5d3c7';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,5);ctx.lineTo(0,-5);ctx.stroke();ctx.restore();
  }
  /* supplies */
  if(typeof challenge!=="undefined"&&challenge.active&&challenge.drops){
    challenge.drops.forEach(function(dr){
      if(dr.life!=null&&dr.life<=5&&
         Math.floor(((typeof game!=="undefined"&&game.elapsed)||0)*6)%2)return;
      ctx.fillStyle=dr.type==='heal'?'#8ce6a0':'#'+SUPPLY_STYLE[dr.type].ring.toString(16).padStart(6,'0');
      var x=mx(dr.x),y=mz(dr.z);
      if(x<0||y<0||x>S||y>S)return;
      ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fill();
    });
  }
  /* barriers: red rings, where the dead come back */
  (W.safeZones||[]).forEach(function(sz){
    var x=mx(sz.x),y=mz(sz.z);
    if(x<-12||y<-12||x>S+12||y>S+12)return;
    ctx.strokeStyle="rgba(255,72,40,0.95)";
    ctx.lineWidth=2.4;
    ctx.beginPath();
    ctx.arc(x,y,Math.max(4,(sz.r||3.3)*scale),0,Math.PI*2);
    ctx.stroke();
    ctx.fillStyle="rgba(255,72,40,0.9)";
    ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();
  });
  /* every ghost in her area colour — the same hue she
     wears — with a shape per kind (the mark beside her
     name in the tally), growing with respawn rank,
     strong ones drawn last:
     ●白装束 ▲焚児 ◆嫻死 ◎忌蟲 ■混漢 ⬟肉壁 */
  if(typeof challenge!=="undefined"&&challenge.active&&challenge.ghosts){
    challenge.ghosts.forEach(function(g){
      if(g.dead||g.isBoss)return;
      if(!minimapZoom&&g.distNow!=null&&g.distNow>96)return;
      var x=mx(g.x),y=mz(g.z);
      if(x<6||y<6||x>S-6||y>S-6)return;
      var rk=Math.min(4,powerRank(g));
      var r=3.4+rk*1.0;
      ctx.fillStyle=(g.areaIdx!=null&&g.areaIdx>=0)?
        AREA_CSS[g.areaIdx]:"#e6f0ff";
      ctx.strokeStyle=rk>=2?"rgba(255,240,245,0.95)":
        "rgba(4,8,14,0.85)";
      ctx.lineWidth=rk>=2?1.6:1.2;
      ctx.beginPath();
      if(g.kind==="swift"){
        ctx.moveTo(x,y-r-1);ctx.lineTo(x+r+0.6,y+r);
        ctx.lineTo(x-r-0.6,y+r);ctx.closePath();
      }else if(g.kind==="still"){
        ctx.moveTo(x,y-r-2.2);ctx.lineTo(x+r*0.72,y);
        ctx.lineTo(x,y+r+2.2);ctx.lineTo(x-r*0.72,y);
        ctx.closePath();
      }else if(g.kind==="brute"){
        var br=r+1.1;
        ctx.rect(x-br,y-br,br*2,br*2);
      }else if(g.kind==="tough"){
        for(var pi=0;pi<5;pi++){
          var pa=-Math.PI/2+pi/5*Math.PI*2;
          var px2=x+Math.cos(pa)*(r+1.2),
              py2=y+Math.sin(pa)*(r+1.2);
          if(pi===0)ctx.moveTo(px2,py2);
          else ctx.lineTo(px2,py2);}
        ctx.closePath();
      }else if(g.kind==="screamer"){
        ctx.arc(x,y,r+1.3,0,Math.PI*2);
        ctx.fill();ctx.stroke();
        ctx.beginPath();
        ctx.arc(x,y,Math.max(1.6,r*0.42),0,Math.PI*2);
        ctx.fillStyle="rgba(4,8,14,0.9)";
        ctx.fill();
        return;
      }else{
        ctx.arc(x,y,r,0,Math.PI*2);
      }
      ctx.fill();ctx.stroke();
    });
  }
  /* the arena's way back: a gold ring at the centre */
  if(typeof challenge!=="undefined"&&challenge.active&&
     challenge.areaIndex===ARENA_INDEX){
    var rx=mx(0),ry=mz(0);
    ctx.strokeStyle="rgba(255,205,80,0.98)";ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(rx,ry,8,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle="rgba(255,205,80,0.95)";
    ctx.beginPath();ctx.arc(rx,ry,2.6,0,Math.PI*2);ctx.fill();
  }
  /* every district boss as a large red dot, clamped to
     the map edge when off-window: she is never a rumour */
  if(typeof challenge!=="undefined"&&challenge.active){
    var bossList=(challenge.bosses&&challenge.bosses.length)?
      challenge.bosses:
      (challenge.boss?[challenge.boss]:[]);
    bossList.forEach(function(bs){
      if(!bs||bs.dead)return;
      var bx=clamp(mx(bs.x),13,S-13);
      var by=clamp(mz(bs.z),13,S-13);
      var pulse=7.5+Math.sin(
        ((typeof game!=="undefined"&&game.elapsed)||0)*5)*1.4;
      ctx.fillStyle="rgba(255,32,16,0.32)";
      ctx.beginPath();ctx.arc(bx,by,pulse+6,0,Math.PI*2);
      ctx.fill();
      ctx.fillStyle="#ff1608";
      ctx.strokeStyle="rgba(255,240,235,0.98)";
      ctx.lineWidth=2.6;
      ctx.beginPath();ctx.arc(bx,by,pulse,0,Math.PI*2);
      ctx.fill();ctx.stroke();
    });
  }
  /* you: view cone, then the arrow */
  var px=mx(player.x),py=mz(player.z);
  var viewYaw=typeof camYawNow==="function"?
    camYawNow():player.yaw;
  var fx=-Math.sin(viewYaw),fz=-Math.cos(viewYaw);
  var ang=Math.atan2(fz,fx);
  ctx.fillStyle="rgba(169,220,255,0.30)";
  ctx.beginPath();
  ctx.moveTo(px,py);
  ctx.arc(px,py,34,ang-0.62,ang+0.62);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle="rgba(169,220,255,0.9)";
  ctx.lineWidth=1.6;ctx.stroke();
  ctx.strokeStyle="rgba(255,255,255,0.95)";
  ctx.lineWidth=2.6;
  ctx.beginPath();ctx.arc(px,py,13,0,Math.PI*2);ctx.stroke();
  ctx.save();
  ctx.translate(px,py);ctx.rotate(ang);
  ctx.fillStyle="#ffffff";
  ctx.strokeStyle="rgba(4,6,10,0.95)";
  ctx.lineWidth=3;
  ctx.beginPath();
  ctx.moveTo(13,0);ctx.lineTo(-9,8.5);ctx.lineTo(-4,0);
  ctx.lineTo(-9,-8.5);ctx.closePath();
  ctx.fill();ctx.stroke();
  ctx.restore();
}
function updateHUD(dist,time){
  ensureHudVisible();
  perfCounters.hudCalls++;
  perfStats.hudUpdates++;
  if(!perfStats.hudStartedAt)perfStats.hudStartedAt=perfStats.lastFrameMs||1;
  updateHeroUI();
  drawMinimap();syncHunt();

  var prox=clamp(1-dist/15,0,1);
  var lifeFrac=game.flow==="challenge"?
    clamp(challenge.life/Math.max(1,challenge.lifeMax),0,1):1;
  var wound=lifeFrac<0.35?(0.35-lifeFrac)/0.35:0;
  var hurtEdge=game.hurtT>0?Math.min(1,game.hurtT/0.4):0;
  hudStyle("vignette","opacity",
    (Math.round(Math.min(0.88,hurtEdge*hurtEdge*0.48+wound*0.24+
      prox*prox*0.07)*50)/50).toFixed(2));
  hudStyle("darken","opacity",
    (Math.round(Math.min(0.6,prox*prox*0.04+game.shock*0)*50)/50).toFixed(2));
  hudStyle("grain","opacity",
      (Math.round((0.035+prox*prox*0.1+game.shock*0.023)*50)/50).toFixed(2));
}

/* ================= flow ================= */
var SCREENS=["titleScreen","settingsScreen",
             "pauseScreen","resultScreen"];
function showScreen(id){
  SCREENS.forEach(function(s){$(s).classList.toggle("on",s===id);});
  /* title is first-person (katana hand in frame); her figure
     stands only on the result screen */
  $("heroFigure").classList.remove("on");
}
function applyEnv(key){
  var m=MAPS[key];
  scene.background=new THREE.Color(m.bg);
  var fogNear=m.fog[1],fogFar=m.fog[2];
  if(m.weather==="fog"||m.weather==="fograin"||
     m.weather==="snowfog"){fogNear*=0.55;fogFar*=0.72;}
  else if(m.weather==="rain")fogFar*=0.85;
  else if(m.weather==="moon")fogFar*=1.18;
  else if(m.weather==="sulfur"){fogNear*=0.6;fogFar*=0.78;}
  else if(m.weather==="dark"){fogNear*=0.7;fogFar*=0.8;}
  var viewFar=qualityProfile().viewFar||1;
  fogNear*=Math.min(1,viewFar+0.18);fogFar*=viewFar;
  scene.fog=new THREE.Fog(m.fog[0],fogNear,fogFar);
  hemi.color.setHex(m.hemiSky);hemi.groundColor.setHex(m.hemiGround);
  moon.color.setHex(m.moon);
  game.envHemi=m.hemiInt*.94;
  game.envMoon=m.moonInt*1.1*(m.weather==="moon"?1.3:1);
  hemi.intensity=game.envHemi;moon.intensity=game.envMoon;
  game.weather=m.weather||"clear";
  /* nothing beyond the fog needs drawing: culling by far plane
     is free frame time on every stage */
  camera.far=fogFar+16;camera.updateProjectionMatrix();
}
/* rain and snow, one points cloud wrapped around the camera */
var precipPoints=null;
function ensurePrecip(){
  if(precipPoints)return precipPoints;
  var n=900,pos=new Float32Array(n*3);
  for(var i=0;i<n;i++){
    pos[i*3]=rand(-34,34);pos[i*3+1]=rand(0,26);
    pos[i*3+2]=rand(-34,34);
  }
  var g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.BufferAttribute(pos,3));
  precipPoints=new THREE.Points(g,new THREE.PointsMaterial({
    map:softDotTexture(),color:0xbdd2e4,size:0.14,transparent:true,
    opacity:0.55,depthWrite:false}));
  precipPoints.visible=false;
  precipPoints.frustumCulled=false;
  scene.add(precipPoints);
  return precipPoints;
}
var stageCue=null,stageEnvGain=null,stageWindGain=null,stageCueWorld=null;
const stageSkyBands=[[1,1,1],[.87,.95,1],[.97,.85,1],[1,.85,.72]];
function resetStageCues(){
 if(AC){for(const node of [stageEnvGain,stageWindGain])if(node){const a=node.gain;a.cancelScheduledValues(AC.currentTime);a.setValueAtTime(1,AC.currentTime);}}
 if(stageCueWorld===W&&stageCue){
  if(scene.fog&&stageCue.fog===scene.fog)scene.fog.far=stageCue.fogFar;
  if(W?.cueFlags){W.cueFlags.mesh.geometry.attributes.position.array.set(W.cueFlags.base);W.cueFlags.mesh.geometry.attributes.position.needsUpdate=true;}
  if(W?.cueYomi){W.cueYomi.visible=false;W.cueYomi.userData.group=-1;}
 }
 stageCue=null;stageCueWorld=null;
}
function stageCueDanger(){
 const g=challenge.mainGhost;
 if(g&&!g.dead&&g.atkPhase===1&&g.distNow<27)return true;
 for(const a of hunt.arts||[])if(!a.g.dead&&inArt(a,player))return true;
 return false;
}
function updateStageCues(dt){
 const rt=W?.mapRuntime,api=window.ToukokuStageCues;
 if(!rt||!api||game.mode!=='playing'){if(stageCue)resetStageCues();return;}
 if(stageCueWorld!==W||!stageCue){resetStageCues();stageCueWorld=W;stageCue=api.create(rt.definition.id);stageCue.seen=W.cueYomiSeen||0;}
 const c=stageCue,t=game.elapsed,q=softwareGL?3:(perfStats.autoStage||0);
 const S=rt.definition.size/rt.definition.designSize,X=player.x/S+rt.definition.designSize/2,Z=player.z/S+rt.definition.designSize/2;
 const danger=stageCueDanger();
 if(c.fog!==scene.fog){c.fog=scene.fog;c.fogFar=scene.fog?.far||100;}
 if(t-c.lastEval>=1/[5,5,4,2][q]||t<c.lastEval){
  let nearest=Infinity,enemy=null;
  if(c.id==='chernobyl'||c.id==='sekigahara')for(const g of challenge.ghosts){
   if(g.dead||g.state!=='chase'||Math.abs(groundHeightAt(g.x,g.z,g.layer)-groundHeightAt(player.x,player.z,player.layer))>3.2)continue;
   const d=g.distNow??Math.hypot(g.x-player.x,g.z-player.z);
   if(d<nearest&&(c.id!=='sekigahara'||g.seesNow)){nearest=d;enemy=g;}
  }
  const last=c.start;
  api.tick(c,{x:X,z:Z,h:groundHeightAt(player.x,player.z,player.layer),t,danger,q,hidden:player.hiddenMode,yaw:camYawNow(),nearest,rank:challenge.arenaRank||0});
  if(c.id==='yomi')W.cueYomiSeen=c.seen;
  if(c.id==='sekigahara'&&last!==c.start&&enemy)c.flagYaw=Math.atan2(enemy.x-player.x,enemy.z-player.z);
  if(c.sound==='click')tone(1320,810,.021,'triangle',.055,0,0);
  if(c.sound==='creak'){tone(72,48,.72,'sine',.07,0,0);if(q<2)tone(350,120,.16,'triangle',.03,.26,0);}
  c.sound=null;
  if(c.id==='railway-memory'&&c.roof&&!W.cueRoofDone&&q<3){
   const roofs=W.cueRoofs||[],visible=roofs.some(o=>{const dx=o.position.x-player.x,dz=o.position.z-player.z,yaw=camYawNow(),d=Math.hypot(dx,dz);return (-dx*Math.sin(yaw)-dz*Math.cos(yaw))/Math.max(1,d)>.35;});
   if(!visible){W.cueRoofDone=true;for(let i=0;i<roofs.length;i++)roofs[i].position.y+=i<2?-.8:.5;}
  }
 }
 if(danger){c.snow=0;c.north=0;c.amb=1;c.wind=1;c.echoAt=Infinity;}
 if(scene.fog&&c.id==='stalingrad')scene.fog.far=Math.max(scene.fog.near+10,c.fogFar*(1-(q<2?.14:0)*c.snow));
 const gain=c.id==='hill203'?c.wind:c.amb;
 const envNode=c.id==="hill203"?stageWindGain:stageEnvGain;
 if(envNode&&AC&&Math.abs(gain-(c.lastGain??1))>.025){c.lastGain=gain;const a=envNode.gain;a.cancelScheduledValues(AC.currentTime);a.setTargetAtTime(gain,AC.currentTime,.07);}
 if(c.id==='inunaki'&&c.inside&&!danger){
   if(c.steps>=3&&player.speedNow<.15&&t-c.lastStep>.32&&t>c.next){c.echoAt=t+.1;c.next=t+18;c.steps=0;}
   if(t>=c.echoAt){c.echoAt=Infinity;if(player.speedNow<.15&&!player.crouch)tone(100,48,.08,'sine',.029,0,0);}
 }
 if(W.cueFlags){
  const a=W.cueFlags,blend=q===3?0:c.flag;
  if(Math.abs((c.lastFlag??-1)-blend)>.04){
   c.lastFlag=blend;const attr=a.mesh.geometry.attributes.position;
   for(let i=0;i<a.base.length;i+=12){let bx=a.base[i],bz=a.base[i+2],l=a.base[i+3]-bx;
    attr.array[i+3]=bx+l*(1-blend)+l*Math.sin(c.flagYaw||0)*blend;
    attr.array[i+5]=bz+l*Math.cos(c.flagYaw||0)*blend;
    attr.array[i+6]=attr.array[i+3];attr.array[i+8]=attr.array[i+5];
   }attr.needsUpdate=true;
  }
 }
 if(W.cueYomi){
  const m=W.cueYomi,age=t-c.start;
  m.visible=c.yomi>=0&&q<3&&!danger&&age<1.8;
  if(m.visible){
   if(m.userData.group!==c.yomi){m.userData.group=c.yomi;m.geometry.setDrawRange(c.yomi*18,18);
    const yaw=camYawNow();m.position.set(player.x-Math.sin(yaw)*22,groundHeightAt(player.x,player.z)+3,player.z-Math.cos(yaw)*22);m.rotation.y=yaw;}
   m.material.opacity=.34*Math.max(0,Math.min(1,age/.45,(1.8-age)/.55));
  }
 }
}
function updatePrecip(dt,time){
  var w=game.weather;
  var on=w==="rain"||w==="fograin"||w==="snowfog";
  if(!on){if(precipPoints)precipPoints.visible=false;return;}
  var pts=ensurePrecip();
  pts.visible=true;
  var drawN=Math.min(qualityProfile().precip,
    pts.geometry.attributes.position.count);
  pts.geometry.setDrawRange(0,drawN);
  var snow=w==="snowfog";
  pts.material.size=snow?0.22+.04*(stageCue?.snow||0):0.13;
  pts.material.opacity=snow?0.8:0.5;
  pts.material.color.setHex(snow?0xe8eef4:0xbdd2e4);
  var pos=pts.geometry.attributes.position;
  var fall=(snow?3.2:17)*dt,drift=(snow?1.6+3.4*(stageCue?.snow||0):2.6)*dt;
  for(var i=0;i<drawN;i++){
    var y=pos.getY(i)-fall;
    var x=pos.getX(i)+drift+
      (snow?Math.sin(time*1.7+i)*dt*1.4:0);
    if(y<0)y+=26;
    if(x>34)x-=68;
    pos.setY(i,y);pos.setX(i,x);
  }
  pos.needsUpdate=true;
  pts.position.set(camera.position.x,0,camera.position.z);
}
/* Two sizes of every place. Large is twice as wide and twice as
   deep as the builder layout (four times the area): positions
   spread out, long walls and floors lengthen, small props keep
   their real size. Small is the builder layout as first made.
   Either way barriers and hiding places are topped up to the
   density that size can carry, by maximin distance in open ground:
   large ten barriers / twenty-four hides, small eight / fourteen,
   so the goal of three, five or seven distinct barriers is
   reachable in both without crowding the small ground. */
async function mergeStaticStage(){if(!probeGL||!probeGL.texStorage2D)return;
  if(!W||!W.group)return;
  var keep=new Set();
  (W.flickers||[]).forEach(function(f){if(f.panel)keep.add(f.panel);});
  (W.curtains||[]).forEach(function(c){if(c.mesh)keep.add(c.mesh);});
  (W.fogPatches||[]).forEach(function(fp){if(fp.mesh)keep.add(fp.mesh);});
  var groups=new Map();
  W.group.children.slice().forEach(function(o){
    if(!o.isMesh||o.isInstancedMesh||o.userData.noMerge||keep.has(o)||!o.geometry||!o.material)return;
    if(Array.isArray(o.material))return;
    var g=o.geometry;
    if(!g.attributes.position||!g.attributes.normal||!g.attributes.uv)return;
    /* merge per material AND per 38m spatial cell: one stage-wide
       merged mesh could never be culled, so every triangle was
       submitted every frame. Cell meshes frustum-cull in three
       and distance-cull in updateLampBudget. */
    var cellX=Math.floor(o.position.x/28),cellZ=Math.floor(o.position.z/28);
    var key=o.material.uuid+"|"+(o.castShadow?1:0)+(o.receiveShadow?1:0)+
      "|"+(o.renderOrder||0)+"|"+cellX+","+cellZ;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(o);
  });
  let batchTime=performance.now();
  for(const list of groups.values()){
    if(performance.now()-batchTime>7){await nextPaint();batchTime=performance.now()}
    if(list.length<3)continue;
    var pos=[],nor=[],uv=[],idx=[],base=0;
    var m4=new THREE.Matrix4(),nm=new THREE.Matrix3(),v=new THREE.Vector3();
    list.forEach(function(o){
      o.updateMatrix();
      m4.copy(o.matrix);nm.getNormalMatrix(m4);
      var g=o.geometry,pa=g.attributes.position,na=g.attributes.normal,
        ua=g.attributes.uv;
      for(var i=0;i<pa.count;i++){
        v.fromBufferAttribute(pa,i).applyMatrix4(m4);
        pos.push(v.x,v.y,v.z);
        v.fromBufferAttribute(na,i).applyMatrix3(nm).normalize();
        nor.push(v.x,v.y,v.z);
        uv.push(ua.getX(i),ua.getY(i));
      }
      if(g.index){
        for(var j=0;j<g.index.count;j++)idx.push(base+g.index.getX(j));
      }else{
        for(var k=0;k<pa.count;k++)idx.push(base+k);
      }
      base+=pa.count;
    });
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute("normal",new THREE.Float32BufferAttribute(nor,3));
    geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    var merged=new THREE.Mesh(geo,list[0].material);
    merged.matrixAutoUpdate=false;merged.updateMatrix();
    merged.castShadow=list[0].castShadow;
    merged.receiveShadow=list[0].receiveShadow;
    merged.renderOrder=list[0].renderOrder||0;
    var bs=geo.boundingSphere;
    merged.userData._cullR=bs?bs.radius:40;
    merged.userData._cullX=bs?bs.center.x:0;
    merged.userData._cullZ=bs?bs.center.z:0;
    list.forEach(function(o){W.group.remove(o);o.geometry.dispose();});
    W.group.add(merged);
  }
}
/* On a software rasterizer the Standard fragment shader (roughness,
   metalness, bump, many lights) is the frame. Lambert keeps map,
   colour and emissive, so the place reads the same at night, for a
   fraction of the per-pixel cost. Real GPUs keep Standard. */
var _lambertCache={};
function lambertize(root){
  if(!softwareGL||!root)return;
  root.traverse(function(o){
    if(!o.isMesh||!o.material||Array.isArray(o.material))return;
    var m=o.material;
    if(!m.isMeshStandardMaterial)return;
    if(!_lambertCache[m.uuid]){
      _lambertCache[m.uuid]=new THREE.MeshLambertMaterial({
        map:m.map||null,color:m.color,emissive:m.emissive,
        emissiveMap:m.emissiveMap||null,
        emissiveIntensity:m.emissiveIntensity,
        transparent:m.transparent,opacity:m.opacity,side:m.side,
        alphaTest:m.alphaTest,depthWrite:m.depthWrite,
        vertexColors:!!m.vertexColors,
        fog:m.fog});
      if(m.userData&&m.userData.tintRole)
        _lambertCache[m.uuid].userData.tintRole=m.userData.tintRole;
    }
    o.material=_lambertCache[m.uuid];
  });
}
/* ---- stage shapes: one silhouette per place ----
   The builders dress each stage; this layer gives it its
   form: a tunnel pass, a forest maze, hotel rooms, a castle
   slope, catacomb grids, a rock plaza, ruin alleys, a
   mountain village, fortress walls, a dead city grid.
   Applied after expansion, in stage units, so small and
   large share the same shape at two scales. */
/* height is part of each place: a tunnel grade, village
   terraces, island stairs, volcanic rock, forest hollows,
   rubble mounds. Player, ghosts, drops and props all ride
   the same surface; uphill is slower, downhill faster. */
function layerSurface(layer){
  const rt=W?.mapRuntime;if(!rt)return null;
  if(layer&&rt.layers){const l=rt.layers.find(v=>v.id===layer);if(l)return l.surface;}
  return rt.surface;
}
function groundHeightAt(x,z,layer){return layerSurface(layer)?.heightAt(x,z)??0;}
function slopeMul(x,z,dx,dz,layer){return layerSurface(layer)?.slopeMultiplier(x,z,dx,dz)??1;}
function adoptLinkLayer(ent){
  const rt=W?.mapRuntime;
  if(!rt||!rt.links||!rt.links.length)return;
  for(const link of rt.links)for(const end of [link.a,link.b]){
    if(Math.hypot(ent.x-end.x,ent.z-end.z)<1.2&&
       Math.abs(groundHeightAt(ent.x,ent.z,end.layer)-groundHeightAt(ent.x,ent.z,ent.layer))<.6){
      ent.layer=end.layer;return;
    }
  }
}
/* displace the ground sheet and lift everything standing on
   it, so walls, props, trees and lights sit on the terrain
   instead of sinking through it */
/* ================= the one world =================
   One large night city, six districts in a 3x2 layout,
   read like a Dragon Quest I map: start at the top-left
   (area 1, the tunnel) and every district farther from
   home is stronger — area multipliers 1/2/4/8/16/32,
   worn as colour by everything that lives there.
     1 犬鳴トンネル 白青   2 犬鳴村 緑   3 軍艦島 黄
     4 恐山 橙   5 青木ヶ原樹海 青緑   6 チェルノブイリ 紫
   Avenues run along the district borders; inside each
   district the blocks close into alleys, crossings and
   dead ends, so being surrounded in the wrong pocket is
   the danger. Each district keeps its own silhouette:
   tunnel arches, village houses, gunkan slabs, osore
   rock and sulfur, aokigahara trees, chernobyl blocks. */
/* the world is one great circle, diameter 340m: a wide
   central arena (radius 62m, the 乱戦場 where anything
   may come, boss included) and the outer ring divided
   into six 60-degree sectors, one area each. Each
   sector is about 13,100 m2, the arena about 12,100 m2,
   so a hundred ghosts a sector stay spread out. */
var WORLD_R=170,ARENA_R=62;
var WORLD_HALF=WORLD_R;
function sectorDir(i){
  var a=i*Math.PI/3;
  return {x:Math.sin(a),z:-Math.cos(a),a:a};}
function sectorPoint(i,r,angOff){
  var a=i*Math.PI/3+(angOff||0);
  return {x:Math.sin(a)*r,z:-Math.cos(a)*r};}
var DISTRICT_CX=[],DISTRICT_CZ=[];
for(var _di=0;_di<6;_di++){
  var _dp=sectorPoint(_di,116);
  DISTRICT_CX.push(_dp.x);DISTRICT_CZ.push(_dp.z);}
function districtRect(i){
  if(i===ARENA_INDEX)
    return {x1:-ARENA_R,x2:ARENA_R,z1:-ARENA_R,z2:ARENA_R,
      cx:0,cz:0};
  var c=sectorPoint(i,116);
  return {x1:c.x-62,x2:c.x+62,z1:c.z-62,z2:c.z+62,
    cx:c.x,cz:c.z};}
function areaAtPos(x,z){
  if(W?.mapRuntime)return W.mapRuntime.areaIndex;
  var r=Math.sqrt(x*x+z*z);
  if(r<ARENA_R)return ARENA_INDEX;
  var a=Math.atan2(x,-z);
  if(a<0)a+=Math.PI*2;
  return Math.floor((a+Math.PI/6)/(Math.PI/3))%6;}
function clampToDistrict(i,x,z,pad){
  pad=pad==null?2:pad;
  if(W?.mapRuntime){const h=mapHalf()-pad;return {x:clamp(x,-h,h),z:clamp(z,-h,h)};}
  var r=Math.sqrt(x*x+z*z);
  if(i===ARENA_INDEX){
    var rr=Math.min(r,ARENA_R-pad);
    if(r>0.01)return {x:x/r*rr,z:z/r*rr};
    return {x:0,z:0};
  }
  var a=Math.atan2(x,-z);
  var center=i*Math.PI/3;
  var d=a-center;
  while(d>Math.PI)d-=Math.PI*2;
  while(d<-Math.PI)d+=Math.PI*2;
  var maxOff=Math.PI/6-Math.asin(Math.min(0.9,
    pad/Math.max(20,r)));
  d=clamp(d,-maxOff,maxOff);
  var r2=clamp(r,ARENA_R+pad,WORLD_R-pad);
  var a2=center+d;
  return {x:Math.sin(a2)*r2,z:-Math.cos(a2)*r2};}
function clampGhostToZone(g,pad){
  if(!challenge.worldMode||g.areaIdx==null||g.areaIdx<0)
    return;
  var c=clampToDistrict(g.areaIdx,g.x,g.z,
    pad==null?1.2:pad);
  g.x=c.x;g.z=c.z;
}
async function buildWorld(){
  newWorld();await phase(30,"空");skyExtras();
  W.worldR=WORLD_R+4;W.world=true;W.shape="world";
  var M=stageMats();
  var seed=987654321;
  function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647;}
  function rr(a,b){return a+rnd()*(b-a);}
  function pick(a){return a[(rnd()*a.length)|0];}
  var wallMats=[M.wall,M.wallB,M.hosp,M.wood,M.stone];
  const facades=["door2","village2","island2","shrine2","forest2","plant2"].map((name,i)=>{
    let m=pbrMat(name,0xdbe4e5,.8,0,1,i===2||i===5?2:1);
    m.emissiveMap=m.map;m.emissive.setHex(0x475256);m.emissiveIntensity=.57;return m
  });
  const elevations=["ivy","village","island","shrine","ivy","plant"].map(name=>pbrMat(name,0xd7dcdb,.9,0,1,1));
  var roofMat=pbrMat("clay_roof_tiles",0x5e6a72,0.9,0,3,2);
  var groundMats=[
    pbrMat("wet",0xb3c2ce,0.6,0.05,35,35),
    pbrMat("forest_ground_04",0x66755a,0.97,0,48,48),
    pbrMat("concrete_wall_008",0x7a7e76,0.8,0,48,48),
    pbrMat("gravel",0x8a7f5e,0.98,0,48,48),
    pbrMat("forest_ground_04",0x4c604c,0.98,0,48,48),
    pbrMat("concrete_wall_008",0x6c7268,0.9,0,48,48)];
  var base=new THREE.Mesh(
    new THREE.CircleGeometry(WORLD_R+26,64),
    mat(0x141a20,1));
  base.rotation.x=-Math.PI/2;base.position.y=-0.06;
  base.receiveShadow=true;W.group.add(base);
  /* sector ground: ring slices. CircleGeometry theta is
     measured from +x; our sector i centres on direction
     (sin a,-cos a), a=i*60deg, which is theta=90deg-a
     after the flat rotation, so start=90-a-30. */
  var floors=["gravel","dirt","concrete","gravel","dirt","concrete"];
  for(var di=0;di<6;di++){
    var a0=Math.PI/2-di*Math.PI/3-Math.PI/6;
    var gp=new THREE.Mesh(
      new THREE.RingGeometry(ARENA_R,WORLD_R,40,1,
        a0,Math.PI/3),groundMats[di]);
    gp.rotation.x=-Math.PI/2;gp.position.y=0.01;
    gp.receiveShadow=true;W.group.add(gp);
    var rc=districtRect(di);
    floorZone(rc.x1,rc.x2,rc.z1,rc.z2,floors[di]);
  }
  var arenaGround=new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_R,56),
    pbrMat("wet",0xc6bdaf,0.9,0,17,17));
  arenaGround.rotation.x=-Math.PI/2;
  arenaGround.position.y=0.012;
  arenaGround.receiveShadow=true;W.group.add(arenaGround);
  floorZone(-ARENA_R,ARENA_R,-ARENA_R,ARENA_R,"concrete");
  /* borders: coloured posts along the radial seams and
     rings at the arena edge and the rim, no colliders —
     the edge is read, never a wall */
  for(var bi=0;bi<6;bi++){
    var postMat=new THREE.MeshBasicMaterial({
      color:AREA_COLORS[bi],transparent:true,opacity:0.85});
    var seamA=bi*Math.PI/3+Math.PI/6;
    for(var sr=ARENA_R+4;sr<WORLD_R-2;sr+=16){
      var sp={x:Math.sin(seamA)*sr,z:-Math.cos(seamA)*sr};
      var post=new THREE.Mesh(
        new THREE.BoxGeometry(0.32,3.4,0.32),postMat);
      post.position.set(sp.x,1.7,sp.z);W.group.add(post);
    }
    var ring=new THREE.Mesh(
      new THREE.RingGeometry(ARENA_R-0.5,ARENA_R+0.5,40,1,
        Math.PI/2-bi*Math.PI/3-Math.PI/6,Math.PI/3),
      new THREE.MeshBasicMaterial({color:AREA_COLORS[bi],
        transparent:true,opacity:0.5,depthWrite:false,
        side:THREE.DoubleSide}));
    ring.rotation.x=-Math.PI/2;ring.position.y=0.06;
    ring.renderOrder=2;W.group.add(ring);
    /* sign at the sector's inner gate */
    var signCv=document.createElement("canvas");
    signCv.width=512;signCv.height=128;
    var sc=signCv.getContext("2d");
    sc.fillStyle="rgba(6,9,14,0.92)";sc.fillRect(0,0,512,128);
    sc.strokeStyle=AREA_CSS[bi];sc.lineWidth=7;
    sc.strokeRect(4,4,504,120);
    sc.fillStyle="#f2f5f8";sc.textAlign="center";
    sc.textBaseline="middle";
    sc.font="50px 'Hiragino Mincho ProN','Yu Mincho',serif";
    sc.fillText("エリア"+(bi+1)+" "+
      MAPS[STAGE_ORDER[bi]].name,256,66);
    var gate=sectorPoint(bi,ARENA_R+3);
    var sign=new THREE.Mesh(new THREE.PlaneGeometry(7,1.75),
      new THREE.MeshBasicMaterial({
        map:new THREE.CanvasTexture(signCv),
        side:THREE.DoubleSide}));
    sign.position.set(gate.x,4.8,gate.z);
    sign.rotation.y=Math.atan2(gate.x,gate.z);
    W.group.add(sign);
    var gd=sectorDir(bi);
    [-4,4].forEach(function(off){
      B(0.45,5.4,0.45,gate.x+gd.z*off,gate.z-gd.x*off,
        M.stone,{});});
  }
  /* arena sign and pillars */
  var arenaCv=document.createElement("canvas");
  arenaCv.width=512;arenaCv.height=128;
  var asc=arenaCv.getContext("2d");
  asc.fillStyle="rgba(6,9,14,0.92)";
  asc.fillRect(0,0,512,128);
  asc.strokeStyle="#e8e8e8";asc.lineWidth=7;
  asc.strokeRect(4,4,504,120);
  asc.fillStyle="#f2f5f8";asc.textAlign="center";
  asc.textBaseline="middle";
  asc.font="56px 'Hiragino Mincho ProN','Yu Mincho',serif";
  asc.fillText("乱戦場",256,66);
  var arenaSign=new THREE.Mesh(
    new THREE.PlaneGeometry(7.2,1.8),
    new THREE.MeshBasicMaterial({
      map:new THREE.CanvasTexture(arenaCv),
      side:THREE.DoubleSide}));
  arenaSign.position.set(0,5.2,-ARENA_R+2);
  W.group.add(arenaSign);
  for(var apil=0;apil<10;apil++){
    var pa=apil/10*Math.PI*2;
    B(2.4,7,2.4,Math.sin(pa)*38,-Math.cos(pa)*38,M.stone,{});
    B(2,5.5,2,Math.sin(pa+0.31)*20,-Math.cos(pa+0.31)*20,
      M.stone,{});
  }
  crateStack(-14,10,M,4);crateStack(16,-8,M,4);
  crateStack(8,22,M,3);crateStack(-22,-16,M,3);
  /* strategic arena cover: broken rings and cross walls
     with gaps, so sight lines, enemy paths and attacks
     are cut by walls instead of one flat open disc.
     Colliders come with B(), so the existing LOS / nav /
     attack-blocking rules apply unchanged. Centre and
     the respawn barriers stay open. */
  for(var aw=0;aw<4;aw++){
    var aa=aw*Math.PI/2+0.4;
    B(13,3.2,1.0,Math.sin(aa)*13,-Math.cos(aa)*13,
      M.stone,{ry:aa+Math.PI/2});
    B(8,1.15,0.9,Math.sin(aa+0.78)*19,-Math.cos(aa+0.78)*19,
      M.wall,{ry:aa+0.78});
  }
  for(var aw2=0;aw2<8;aw2++){
    if(aw2%2===1)continue;
    var ab=aw2/8*Math.PI*2+0.2;
    B(12,3.6,1.1,Math.sin(ab)*29,-Math.cos(ab)*29,
      M.stone,{ry:ab+Math.PI/2});
  }
  for(var aw3=0;aw3<6;aw3++){
    var ac=aw3/6*Math.PI*2+0.55;
    B(15,4.2,1.2,Math.sin(ac)*45,-Math.cos(ac)*45,
      M.wallB||M.stone,{ry:ac+Math.PI/2});
    B(7,1.15,0.9,Math.sin(ac+0.52)*37,-Math.cos(ac+0.52)*37,
      M.wall,{ry:ac+0.52+Math.PI/2});
  }
  crateStack(-30,18,M,4);crateStack(28,24,M,3);
  crateStack(24,-30,M,4);crateStack(-26,-28,M,3);
  /* lamps: ring roads at the arena edge and mid-sector */
  var lampHead=new THREE.MeshStandardMaterial({color:0xd8e2ea,
    emissive:0xbdd4e8,emissiveIntensity:1.4,roughness:0.4});
  function lamp(x,z,warm){
    CYL(0.06,0.08,4.4,x,z,M.darkMetal,{collide:true});
    var head=new THREE.Mesh(new THREE.SphereGeometry(0.17,10,8),
      lampHead);
    head.position.set(x,4.5,z);W.group.add(head);
    lightPool(x,z,9,9,warm?0xd8b078:0x9fc4de,0.1);
    var pl=new THREE.PointLight(warm?0xffc98a:0xbdd8f2,14,26,1.9);
    pl.position.set(x,4.4,z);pl.visible=false;
    W.group.add(pl);W.lampLights.push(pl);
  }
  for(var li=0;li<24;li++){
    var la=li/24*Math.PI*2;
    lamp(Math.sin(la)*(ARENA_R+6),-Math.cos(la)*(ARENA_R+6),
      li%2===0);
    if(li%2===0)
      lamp(Math.sin(la+0.13)*118,-Math.cos(la+0.13)*118,false);
  }
  /* per-sector blocks on a polar grid: rings of buildings
     with alleys between, heart and boss ground kept open */
  var heights=[[4,7],[3,4.6],[9,17],[2.5,4],[3,5],[11,19]];
  var sulfurMat=new THREE.MeshStandardMaterial({color:0x8a7a34,
    emissive:0x6a5c14,emissiveIntensity:0.7,roughness:0.35});
  for(var d2=0;d2<6;d2++){await phase(32+d2*2,"地形");
    var heart=sectorPoint(d2,116);
    for(var ringI=0;ringI<5;ringI++){
      var rad=78+ringI*19;
      var slots=Math.max(3,Math.round(rad*0.9/19));
      for(var si2=0;si2<slots;si2++){
        var off=(si2/(slots-1)-0.5)*(Math.PI/3-0.16)+
          rr(-0.02,0.02);
        var pt=sectorPoint(d2,rad+rr(-3,3),off);
        var cx2=pt.x,cz2=pt.z;
        if(dist2d(cx2,cz2,heart.x,heart.z)<17)continue;
        if(d2===0&&(Math.abs(cx2)<13||dist2d(cx2,cz2,0,-150)<20))continue;
        var roll=rnd();
        if(d2===4){
          if((si2+ringI)%5===0){
            B(8,4.7,6,cx2,cz2,facades[4],{ry:-d2*Math.PI/3-off});
            B(8.55,.2,6.7,cx2,cz2,roofMat,{ry:-d2*Math.PI/3-off,y:4.78});continue
          }
          var nt=5+(rnd()*4|0);
          for(var ti=0;ti<nt;ti++){
            var tx=cx2+rr(-6,6),tz=cz2+rr(-6,6);
            if(areaAtPos(tx,tz)!==d2)continue;
            CYL(0.16,0.24,rr(3.4,5),tx,tz,M.trunk,
              {collide:true,seg:7});
            SPH(rr(1.5,2.3),tx,rr(4.2,5.6),tz,
              rnd()<0.5?M.leaf:M.leaf2,{sy:1.25,seg:9});
          }
          if(roll<0.3)crateStack(cx2+rr(-4,4),cz2+rr(-4,4),M,3);
          continue;
        }
        if(d2===3&&roll<0.55){
          var nr=3+(rnd()*3|0);
          for(var ri=0;ri<nr;ri++){
            var rx2=cx2+rr(-6,6),rz2=cz2+rr(-6,6);
            var rockR=rr(0.9,1.9);
            SPH(rockR,rx2,rr(0.3,0.7),rz2,M.stone,
              {sy:0.62,seg:8});
            addCollider(rx2,rz2,0,0,
              {circleR:rockR*0.85});
          }
          var pool=new THREE.Mesh(
            new THREE.CircleGeometry(rr(2,3.4),18),sulfurMat);
          pool.rotation.x=-Math.PI/2;
          pool.position.set(cx2+rr(-4,4),0.045,cz2+rr(-4,4));
          W.group.add(pool);
          continue;
        }
        if(roll<0.12){
          crateStack(cx2+rr(-3,3),cz2+rr(-3,3),M,4);
          B(rr(4,7),1.1,0.7,cx2,cz2+rr(-5,5),M.leaf,{});
          continue;
        }
        var hh=rr(heights[d2][0],heights[d2][1]);
        var wm=pick(wallMats);
        if(d2===1)wm=rnd()<0.55?M.wood:M.wall;
        if(d2===2||d2===5)wm=rnd()<0.6?M.hosp:M.wallB;
        if(d2===0)wm=rnd()<0.6?M.wallB:M.stone;
        /* rotation.y runs the other way round the
           sector: -ry2 puts the building's width along
           the tangent and its depth along the radius.
           At +ry2 the twin buildings met at a mirrored
           angle and their alley narrowed to 0.4m of
           diagonal slot; aligned, the alley between
           the pair is a clean 0.8m she can walk. */
        wm=(ringI+si2)%3===1?elevations[d2]:facades[d2];
        var ry2=d2*Math.PI/3+off;
        if(rnd()<0.38){
          [-3.6,3.6].forEach(function(off2){
            B(6.4,hh*rr(0.8,1),rr(9,12),
              cx2+Math.cos(ry2)*off2,cz2+Math.sin(ry2)*off2,
              wm,{ry:-ry2});
          });
        }else{
          B(rr(9,12.5),hh,rr(9,12.5),cx2,cz2,wm,{ry:-ry2});
        }
        if(d2===1){
          B(11,0.28,7.5,cx2,cz2,roofMat,
            {y:hh+0.9,rz:0.5,ry:-ry2,ao:false});
          B(11,0.28,7.5,cx2,cz2,roofMat,
            {y:hh+0.9,rz:-0.5,ry:-ry2,ao:false});
        }else if(rnd()<0.6){
          B(rr(9.5,13),0.35,rr(9.5,13),cx2,cz2,roofMat,
            {y:hh+0.18,ry:-ry2,ao:false});
        }
        if(rnd()<0.22)
          crateStack(cx2+rr(-7,7),cz2+rr(-7,7),M,3);
      }
    }
    /* landmarks */
    if(d2===0){
      for(var az2=84;az2<162;az2+=19){
        var ap=sectorPoint(0,az2);
        B(0.8,6.4,0.8,ap.x-6.5,ap.z,M.stone,{});
        B(0.8,6.4,0.8,ap.x+6.5,ap.z,M.stone,{});
        B(14.6,1.1,1.1,ap.x,ap.z,M.stone,{y:6.7});
      }
    }else if(d2===2){
      var g1=sectorPoint(2,132,0.18),g2=sectorPoint(2,98,-0.2);
      B(16,21,7,g1.x,g1.z,M.hosp,{ry:-2*Math.PI/3});
      B(7,15,16,g2.x,g2.z,M.wallB,{ry:-2*Math.PI/3});
    }else if(d2===3){
      var op=sectorPoint(3,116),od=sectorDir(3);
      [-1,1].forEach(function(gi){
        B(0.6,5.6,0.6,op.x+od.z*gi*4.4,op.z-od.x*gi*4.4,
          M.stone,{});});
      B(11,0.7,0.8,op.x,op.z,M.stone,{y:5.8,ry:Math.PI});
      B(9,0.55,0.7,op.x,op.z,M.stone,{y:4.4,ry:Math.PI});
    }else if(d2===5){
      var wp=sectorPoint(5,138,0.15);
      var wheel=new THREE.Mesh(
        new THREE.TorusGeometry(11,0.35,8,36),M.metal);
      wheel.position.set(wp.x,12.5,wp.z);
      wheel.castShadow=true;W.group.add(wheel);
      for(var sp2=0;sp2<6;sp2++){
        var spoke=new THREE.Mesh(
          new THREE.CylinderGeometry(0.12,0.12,21.6,6),M.metal);
        spoke.position.copy(wheel.position);
        spoke.rotation.z=sp2*Math.PI/6;
        W.group.add(spoke);}
      addCollider(wp.x,wp.z,0,0,{circleR:0.7});
    }
    /* barriers and lockers */
    var sz1=sectorPoint(d2,88),sz2=sectorPoint(d2,144);
    safeZone(sz1.x,sz1.z);safeZone(sz2.x,sz2.z);
    [[96,0.32],[128,-0.32],[150,0.2],[104,-0.2]].forEach(
      function(off){
        var hp=sectorPoint(d2,off[0],off[1]);
        B(1.1,2.1,0.7,hp.x,hp.z,M.locker,{});
        hideZone(hp.x,hp.z+1.1,2.0,"ロッカーの陰",
          hp.x,hp.z+0.9,0);
      });
  }
  // Arena respawn anchors are independent of the disabled player protection zones.
  W.arenaReturns=[[-34,0],[34,0],[0,34],[0,-34]].map(([x,z])=>({x,z,r:CFG.safeRadius}));
  [[-48,-30],[48,-30],[-48,30],[48,30]].forEach(
    function(off){
      B(1.1,2.1,0.7,off[0],off[1],M.locker,{});
      hideZone(off[0],off[1]+1.1,2.0,"ロッカーの陰",
        off[0],off[1]+0.9,0);
    });
  /* perimeter: a ring wall, segments all round */
  var perMat=pbrMat("ivy",0x939e95,0.97,0,3,1);
  for(var wi=0;wi<48;wi++){
    var wa=wi/48*Math.PI*2;
    var wx=Math.sin(wa)*(WORLD_R+3),wz=-Math.cos(wa)*(WORLD_R+3);
    B(23,7.5,1.8,wx,wz,perMat,{ry:-wa});
  }
  const frost=new THREE.MeshBasicMaterial({color:0xddfaff}),red=new THREE.MeshBasicMaterial({color:0xe34324}),amber=new THREE.MeshBasicMaterial({color:0xffc485});
  const tiles=pbrMat("tunnel",0xe0e6e7,.85,0,1,1),roof=pbrMat("ceiling",0xb5c3c6,.85,0,1,1);
  const road=wetAsphalt();
  const cabinet=new THREE.MeshBasicMaterial({map:pbrTex("cabinet","diff",1,1),color:0xbad8dd});
  await phase(44,"トンネル");tunnelWorks(M);
  B(11.48,.013,72,0,-122,road,{y:.024,collide:false,ao:false});
  B(11.6,5.7,.34,0,-157.5,facades[0],{});
  const stripe=pbrMat("ceiling",0x988660,.85,0,1,1);
  for(let j=0;j<9;j++){
    let zz=-154+j*8,exit=j===1||j===4||j===7;
    B(12.8,.23,8.01,0,zz,roof,{y:5.98});
    B(12,.32,.39,0,zz-3.92,M.hosp,{y:5.62});
    B(3.55,.21,.6,0,zz,M.darkMetal,{y:5.67});
    for(let off of [-.13,.13])B(3.18,.052,.068,0,zz+off,frost,{y:5.54});
    lightPool(0,zz,11,7.5,0x92d9e6,.22);
    const light=new THREE.PointLight(0xa3dceb,32,12,1.65);
    light.position.set(0,5.15,zz);light.visible=false;W.group.add(light);W.lampLights.push(light);
    for(let side of [-1,1]){
      const wall=side*6.03;
      B(.75,5.72,.85,wall,zz-3.92,M.wallB,{});
      if(!exit)B(.42,4.6,7.9,wall,zz,(j===2||j===6||j===3&&side===1||j===0&&side===-1)?cabinet:tiles,{y:2.31});
      else{
        B(.42,1.18,7.91,wall,zz,tiles,{y:3.98});
        for(let q of [-1,1])B(.41,3.43,1.1,wall,zz+3.05*q,M.hosp,{});
        B(.18,.075,2.4,side*5.68,zz,amber,{y:3.34})
      }
      for(let k=0;k<3;k++)B(.11,.1,8.02,side*(3.53+k*.24),zz,M.metal,{y:5.38});
      B(2.6,.34,8.02,side*5.14,zz,roof,{y:4.98,rz:-side*.71});
      B(.67,.19,8.01,side*5.56,zz,M.wallB,{});
      B(.062,.01,7.99,side*4.94,zz,stripe,{y:.045,collide:false});
      B(.31,.9,.5,side*5.56,zz-3.92,M.darkMetal,{y:2.66,collide:false});
      B(.092,.48,.25,side*5.37,zz-3.92,red,{y:2.7,collide:false});
      if(j%2===0){
        B(.11,.62,.1,side*5.4,zz-3.86,M.metal,{y:.42,collide:false});
        B(.12,.08,.12,side*5.4,zz-3.86,amber,{y:.73,collide:false});
      }
    }
    B(.095,.009,2.5,0,zz,stripe,{y:.046,collide:false});
  }
  // A broken ring of red gates makes the central arena legible from each entrance.
  const lacquer=new THREE.MeshLambertMaterial({color:0x8e281b,emissive:0x1c0402});
  for(let i=0;i<6;i++){
    let a=i*Math.PI/3,pt=sectorPoint(i,50),dx=Math.cos(a),dz=Math.sin(a);
    for(let side of [-1,1]){
      let x=pt.x+dx*5.2*side,z=pt.z+dz*5.2*side;
      CYL(.27,.36,7.45,x,z,lacquer,{collide:true});
      CYL(.43,.5,.9,x,z,M.stone,{});
      B(.65,1.22,.65,x-dx*side,z-dz*side,red,{y:4.8,ry:-a});
      B(.8,.14,.8,x-dx*side,z-dz*side,M.darkMetal,{y:5.46,ry:-a});
      B(.76,.13,.76,x-dx*side,z-dz*side,M.darkMetal,{y:4.15,ry:-a});
    }
    B(14.7,.47,.95,pt.x,pt.z,lacquer,{y:7.23,ry:-a});
    B(15.2,.24,1.11,pt.x,pt.z,M.darkMetal,{y:7.6,ry:-a});
    B(12.45,.35,.43,pt.x,pt.z,lacquer,{y:5.8,ry:-a});
    B(1.14,1.2,.45,pt.x,pt.z,M.darkMetal,{y:6.42,ry:-a});
  }

  W.playerSpawns=[{x:0,z:-150}];
  W.ghostSpawns=DISTRICT_CX.map(function(x,i){
    return {x:x,z:DISTRICT_CZ[i]};});
}
/* ---- the linked challenge ground: all six places joined
   into one walkable map, so the scenery and the way of
   escaping change as you move, without the old town sprawl */
async function buildIndependentMap(runtime,areaIndex){
  newWorld();
  W.mapRuntime={...runtime,areaIndex};W.shape="square";W.worldR=runtime.surface.half+2;
  const resolvedTextures=new Map();
  const entries=Object.entries(runtime.textures||{});
  for(let n=0;n<entries.length;n+=4){
    await Promise.all(entries.slice(n,n+4).map(async ([name,path])=>{
      surfacePaths[name]=path;
      try{await loadSurface(name);resolvedTextures.set(name,name);}
      catch(err){console.warn('マップ素材を代替表示:',name,err.message);inFlight.delete(name);resolvedTextures.set(name,name===runtime.skyTexture?'storm':'concrete_wall_008');}
    }));
    await nextPaint();
  }
  const resolve=name=>resolvedTextures.get(name)||name;
  skyExtras(resolve(runtime.skyTexture||'storm'));
  const groundMat=pbrMat(resolve(runtime.groundTexture||"concrete_wall_008"),0xaeb8b3,.95,0,runtime.definition.size/6,runtime.definition.size/6);
  for(const tile of runtime.surface.tiles(THREE)){
    const ground=new THREE.Mesh(tile.geometry,groundMat);
    ground.position.set(tile.x,0,tile.z);
    ground.receiveShadow=true;ground.userData.noMerge=true;W.group.add(ground);
  }
  for(const layer of runtime.layers||[]){
    if(layer.surface===runtime.surface)continue;
    const mat=pbrMat(resolve(layer.groundTexture||runtime.groundTexture||"concrete_wall_008"),
      0xaeb8b3,.95,0,runtime.definition.size/6,runtime.definition.size/6);
    for(const tile of layer.surface.tiles(THREE)){
      const mesh=new THREE.Mesh(tile.geometry,mat);
      mesh.position.set(tile.x,0,tile.z);
      mesh.receiveShadow=true;mesh.userData.noMerge=true;W.group.add(mesh);
    }
  }
  const cityMaterials=new Map();
  const material=(name,color,rx=1,ry=1)=>{
    const id=[name,color,rx,ry].join(':');
    if(!cityMaterials.has(id))cityMaterials.set(id,pbrMat(resolve(name),color,.9,0,rx,ry));
    return cityMaterials.get(id);
  };
  runtime.dress({box:B,cylinder:CYL,sphere:SPH,plane:PLANE,material,world:W,
    floor:groundHeightAt,collider:addCollider});
  if(runtime.definition.id==='yomi'){
    const shapes=[[[0,0],[0,3],[2,4],[4,3],[4,0]],[[0,0],[0,3],[1,4],[3,2],[3,0]],[[0,0],[0,4],[1,4],[1,0],[.5,0]],
      [[0,0],[0,5],[.7,5],[1,3],[1,0]],[[0,0],[0,4],[2,4],[2,2],[.5,2]],[[0,0],[1.5,4],[3,0],[1.5,1],[1.5,0]],
      [[0,0],[0,4],[1,4],[1,0],[.5,0]],[[0,0],[0,2],[2,3],[4,2],[4,0]],[[0,0],[1,2],[2,4],[4,2],[5,0]]];
    const pos=[];
    for(let i=0;i<9;i++){const poly=shapes[i],x=(i%3-1)*5;for(let j=1;j<=2;j++)for(const v of [poly[0],poly[j],poly[j+1]])pos.push(v[0]+x,v[1],0);}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.computeBoundingSphere();
    const mat=new THREE.MeshBasicMaterial({color:0xb7a8c8,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});
    const m=new THREE.Mesh(geo,mat);m.visible=false;m.userData.noMerge=true;W.group.add(m);W.cueYomi=m;
  }
  if(W.cueFlagData){
    const pos=[],color=[],uv=[],idx=[];
    for(const f of W.cueFlagData){
      const x=f.position.x-1.05,y=f.position.y-1.85,z=f.position.z,i=pos.length/3,col=f.material.color;
      pos.push(x,y,z,x+2.1,y,z,x+2.1,y+3.7,z,x,y+3.7,z);
      for(let j=0;j<4;j++)color.push(col.r,col.g,col.b);
      uv.push(0,0,1,0,1,1,0,1);idx.push(i,i+1,i+2,i,i+2,i+3);
      W.group.remove(f);f.geometry.dispose();
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(color,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeBoundingSphere();geo.boundingSphere.radius+=3;
    const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:W.cueFlagData[0].material.map,vertexColors:true,side:THREE.DoubleSide}));m.userData.noMerge=true;W.group.add(m);
    W.cueFlags={mesh:m,base:new Float32Array(pos)};W.cueFlagData=null;
  }
  W.playerSpawns=[{...runtime.player}];
  W.ghostSpawns=runtime.enemies.map(p=>({...p}));
  W.arenaReturns=(runtime.returns||[]).map(p=>({...p}));
}
async function loadMap(key,size,areaIndex){
  await phase(29,"地形");
  const runtime=ToukokuMaps.create(key);
  if(runtime){
    await buildIndependentMap(runtime,areaIndex);
    MAPS[key]={...MAPS.world,...runtime.env,name:runtime.definition.name};
    game.mapKey=key;
    NAV_STEP=2;NAV_O=-runtime.surface.half;NAV_NX=NAV_NZ=Math.floor(runtime.definition.size/NAV_STEP)+1;
  }else{
    await buildWorld();game.mapKey="world";
    NAV_O=-176;NAV_STEP=2.2;NAV_NX=161;NAV_NZ=161;
  }
  game.loadedSize="large";
  GRID_O=NAV_O;GRID_STEP=NAV_STEP;
  navGrid=null;navForColliders=-1;challenge.reachableCells=null;challenge.reachableFor=-1;
  minimapCache={w:null,cx:0,cz:0,r:0,canvas:null};
  buildSafeVisuals();
  await phase(46,"地形の結合");await mergeStaticStage();await phase(51,"光源");
  lambertize(W.group);
  lambertize(ghostGroup);
  challenge.detailPool.concat(challenge.lodPool).forEach(
    function(sl){lambertize(sl.obj);
      if(typeof collectTintMats==="function"){
        sl.tintMats=collectTintMats(sl.obj);
        sl.tintKind=null;
      }});
  challenge.mainTintMats=null;challenge.mainKind=null;
  if(softwareGL){
    safeVisuals.forEach(function(v){
      if(_lambertCache[v.ringMat.uuid])v.ringMat=_lambertCache[v.ringMat.uuid];
      if(_lambertCache[v.orbMat.uuid])v.orbMat=_lambertCache[v.orbMat.uuid];
    });
    if(ghostParts.bodyMat&&_lambertCache[ghostParts.bodyMat.uuid])
      ghostParts.bodyMat=_lambertCache[ghostParts.bodyMat.uuid];
    if(ghostParts.skinMat&&_lambertCache[ghostParts.skinMat.uuid])
      ghostParts.skinMat=_lambertCache[ghostParts.skinMat.uuid];
  }
  applyEnv(game.mapKey);
  W.lampLights.forEach(function(l){l.userData.base=l.intensity;});
  if(typeof applyQualityVisuals==="function")applyQualityVisuals();
  releaseUnusedTextures();
  const activeTextures=new Set(Object.keys(runtime?.textures||{}));
  for(const name of Object.keys(surfacePaths)){
    if(!surfacePaths[name].startsWith('assets/map-textures/')||activeTextures.has(name))continue;
    if(materialsByName.get(name)?.size)continue;
    images.delete(name);inFlight.delete(name);delete surfacePaths[name];
  }
  updateLampBudget(true);
}
/* Cached PBR textures from a previous stage stay in GPU memory
   until something frees them. After a stage loads, anything the
   scene no longer references is disposed and dropped from the
   cache, so only the current place's surfaces are resident. */
function releaseUnusedTextures(){
  var used=new Set();
  scene.traverse(function(o){
    var mats=Array.isArray(o.material)?o.material:
      (o.material?[o.material]:[]);
    mats.forEach(function(m){
      ["map","normalMap","roughnessMap","metalnessMap","bumpMap",
       "emissiveMap","alphaMap","aoMap"].forEach(function(slot){
        if(m[slot])used.add(m[slot]);});
    });
  });
  Object.keys(_pbrCache).forEach(function(k){
    if(!used.has(_pbrCache[k])){
      _pbrCache[k].dispose();delete _pbrCache[k];}
  });
}
function pickSpawns(){
  return {player:W.playerSpawns[0],ghost:W.ghostSpawns[0]};
}
function resetAreaRun(){
  bossesDown={};challenge.bossCycle=1;
  challenge.arenaRank=0;challenge.rankBest=0;challenge.rankHold=false;
  hero.level=1;hero.xp=0;hero.exact=null;
  weapon.kills=0;challenge.kindKills={};
}
var runSaveReady=false,runSaveTainted=false,runSavePhase="entry",runSaveLast="",runSaveFailure=false;
function runStorage(){try{return window.localStorage}catch(_){return null}}
function readRun(){return RunSave.read(runStorage())}
function refreshRunTitle(){
  const saved=readRun(),btn=$("btnContinueWorld"),label=$("runSaveStatus");
  btn.disabled=saved.status!=="ok";
  if(saved.status==="ok"){
    const r=saved.value, names={samurai:"侍",gun:"レンジャー",ninja:"忍者",onmyo:"陰陽師"};
    label.textContent=names[r.job]+" ／ Lv "+fmtNum(Number(r.level))+" ／ "+r.cycle+"周目・"+
      (r.area==="arena"?"修羅界 "+r.rank:"第"+(r.chapter+1)+"面");
  }else label.textContent=saved.status==="empty"?"セーブデータなし":"セーブデータを読み込めません";
}
function saveRun(force=false,destination=challenge.areaIndex){
  if(!runSaveReady||runSaveTainted||DEBUG_MODE||!hunt||!challenge.active||(!force&&booting))return;
  if(!["playing","paused","countdown"].includes(game.mode))return;
  if(challenge.life<=0&&!challenge.revivesLeft)return;
  let phase=hunt.pending.length?"blessing":runSavePhase;
  // A boss paid its reward already; on a fresh arena entry its wave must
  // also advance, even if the three-second return had not yet completed.
  const pendingRank=challenge.areaIndex===ARENA_INDEX&&challenge.boss?.dead&&
    challenge.boss.respawnT>0&&!challenge.rankHold&&phase!=="fallen"?1:0;
  const rank=Math.min(ARENA_RANK_MAX,(challenge.arenaRank||0)+pendingRank);
  const state={v:1,job:selectedHero,density:selectedChallengeDensity,chapter:hunt.chapter,
    cycle:challenge.bossCycle,area:phase==="crossroads"?"road":destination===ARENA_INDEX?"arena":"road",
    phase,level:hero.exact?.level??String(hero.level),xp:hero.exact?.xp??String(hero.xp),
    rank,rankBest:Math.max(rank,challenge.rankBest||0),rankHold:!!challenge.rankHold,
    revives:challenge.revivesLeft,deaths:challenge.deaths||0,kills:weapon.kills||0,
    kindKills:challenge.kindKills||{},seconds:game.liveSeconds||0,
    boons:Object.fromEntries(RunSave.boons.map(k=>[k,hunt[k]||0]))};
  const fingerprint=JSON.stringify(state);
  if(fingerprint===runSaveLast)return;
  if(RunSave.write(runStorage(),state)){runSaveLast=fingerprint;runSaveFailure=false;}
  else if(!runSaveFailure){runSaveFailure=true;notifyHunt("自動保存できませんでした",3);}
}
function clearRun(){
  if(runSaveReady&&!runSaveTainted&&!DEBUG_MODE){
    RunSave.clear(runStorage());
  }
  runSaveReady=false;runSaveLast="";
}
function restoreRun(r){
  selectedHero=r.job;selectedChallengeDensity=r.density;
  const names={samurai:"侍",gun:"レンジャー",ninja:"忍者",onmyo:"陰陽師"};
  for(const [id,value,label,prefix] of [
    ["selHero",r.job,names[r.job],"主人公"],["selDensity",r.density,challengeDensity(r.density).label,"敵の数"]]){
    const el=$(id);el.value=value;el.textContent=label;el.setAttribute("aria-label",prefix+"　"+label);
  }
  hunt.chapter=r.chapter;for(const k of RunSave.boons)hunt[k]=r.boons[k];
  challenge.bossCycle=r.cycle;challenge.arenaRank=r.rank;challenge.rankBest=r.rankBest;challenge.rankHold=r.rankHold;
  for(let i=0;i<r.chapter;i++)bossesDown[i]=true;
  hero.level=Number(r.level);hero.xp=Number(r.xp);
  hero.exact=Number.isSafeInteger(hero.level)&&Number.isSafeInteger(hero.xp)?null:{level:r.level,xp:r.xp};
  challenge.revivesLeft=r.revives;challenge.deaths=r.deaths;weapon.kills=r.kills;
  challenge.kindKills=Object.assign({},r.kindKills);
  runSavePhase=r.phase;
}
function startWorld(saved=null){if(booting)return;booting=true;performance.mark("start-tap");
  runSaveReady=false;runSaveTainted=DEBUG_MODE;runSavePhase="entry";runSaveLast="";runSaveFailure=false;
  newHunt();lastImpact=-1;resetAreaRun();
  if(saved){restoreRun(saved);weapon.autoFire=false;}
  startGame("world",1,
    {flow:"challenge",areaMode:true,worldMode:true,
     areaIndex:0,time:99999,size:"large",
     density:selectedChallengeDensity,runRestore:saved,
     ghostType:ghostTypeById("chaser")});
}
function startGame(mapKey,level,opts){
  challenge.lastDamageDetail=null;if($("deathDetail"))$("deathDetail").textContent="";
  initAudio();sndClick();
  opts=opts||{};
  game.mapKey=mapKey;game.level=level;
  game.flow="challenge";
  document.body.classList.add("challenge");
  game.areaMode=!!opts.areaMode;
  game.worldMode=!!opts.worldMode;
  game.areaIndex=opts.areaIndex||0;
  game.timeLimit=Infinity;
  game.startOpts=opts;
  player.char=CHARACTERS[0];
  player.breathMax=CFG.breathMax*player.char.breath;
  game.ghostType=opts.ghostType||ghostTypeById("chaser");
  applyGhostType(game.ghostType);
  /* story play uses the same dark, readable stage as free play:
     no inversion filter, no blue wash over the 3D view */
  renderer.domElement.style.filter="";
  $("gl").style.transform="";
  $("hud").classList.add("on");
  $("controls").classList.add("on");
  if(typeof updateKillTally==="function")updateKillTally();
  if(typeof drawMinimap==="function")drawMinimap();
  showLoading();
  showScreen(null);
  (async()=>{
    await phase(Math.max(1,Math.floor(28*finished/31)),"素材");await startup;if(bootError)throw bootError;
    
    if(challenge.active)endChallenge();
    if(!preparedMap||W?.mapRuntime)await loadMap("world");preparedMap=false;
    game.safeStepped=[];
    var spawns=pickSpawns();
    player.x=spawns.player.x;player.z=spawns.player.z;
    player.yaw=Math.atan2(player.x,player.z);player.pitch=settings.levelLook?0:0.025;
    player.x=W.playerSpawns[0].x;player.z=W.playerSpawns[0].z;
    var _gs=W.ghostSpawns[0]||{x:0,z:-40};
    player.yaw=Math.atan2(-(_gs.x-player.x),-(_gs.z-player.z));
    player.pitch=0.03;
    player.groundH=groundHeightAt(player.x,player.z);
    player.crouch=false;player.light=false;
    player.hiddenMode=false;player.hiddenEffective=false;player.breath=player.breathMax;
    player.dashing=false;player.velX=0;player.velZ=0;player.camH=1.62*player.char.fig.h;player.lookBack=false;player.stepLift=0;game.camYawSm=null;game.bobAmp=0;
    ghost.x=spawns.ghost.x;ghost.z=spawns.ghost.z;
    ghost.ry=Math.atan2(player.x-ghost.x,player.z-ghost.z);
    ghost.state="wander";ghost.display="徘徊";ghost.awareness=0;
    ghost.lastSeenAgo=99;ghost.seesNow=false;ghost.feinted=false;
    ghost.lastKnownX=ghost.x;ghost.lastKnownZ=ghost.z;ghost.clueAgo=99;
    ghost.quadrantVisits=[0,0,0,0];ghost.ambushCd=24;ghost.moanTimer=8;
    ghost.pauseTimer=0;ghost.displayLostTimer=0;
    ghost.slowTimer=0;ghost.rediscoverTimer=0;
    const saved=opts.runRestore;
    await initChallenge(opts.density,{
      areaMode:true,worldMode:true,areaIndex:0,keepRun:!!saved});
    const destination=saved?.area==="arena"?ARENA_INDEX:roadArea();
    for(const g of challenge.ghosts)releaseChallengeRender(g);
    prepareRunRoster();
    await loadDestination(destination);assignChallengeRender(true);
    if(saved?.phase==="blessing"){hunt.pending=[hunt.chapter];bossesDown[hunt.chapter]=true;}
    if(destination===ARENA_INDEX)hunt.enterLv=hero.level;
    challenge.invulnT=Math.max(challenge.invulnT||0,3);
    ghost.stateTimer=rand(8,12);
    stats=freshStats();
    stats.route.push({x:player.x,z:player.z});
    game.ghostCount=challenge.ghosts.length;
    game.timeLeft=game.timeLimit;game.elapsed=0;game.liveSeconds=saved?.seconds||0;
    game.blackout=0;game.nextBlackout=rand(42,62);
    game.nextThunder=rand(26,48);game.nextFall=rand(18,34);
    game.hearMask=0;game.grace=CFG.graceTime;
    game.currentSafe=null;game.nearMissCd=0;game.fovPulse=0.7;
    game.shock=0;game.shockCd=0;game.sightCd=2;game.ghostWasVisible=false;
    game.lookBackWas=false;game.nextTone=rand(20,38);game.breathCd=3;
    game.prevSafe=false;game.prevHidden=false;
    ghost.stepEvent=0;ghost.nextStep=2.2;ghost.silentStep=false;
    ghostParts.anim.seenSteps=0;
    ghostParts.prints.forEach(function(pr){pr.life=0;pr.mesh.material.opacity=0;pr.mesh.visible=false;});
    applyAudioScene();
        $("slit").style.display="none";
    $("flash").style.opacity=0;$("vignette").style.opacity=0;$("darken").style.opacity=0;
    $("hud").classList.add("on");
    updateKillTally();updateHeroUI();
    if(typeof drawMinimap==="function")drawMinimap();
    $("controls").classList.add("on");
    document.body.classList.add("playing");
    setAmbience(game.mapKey);await warm();booting=false;
    $("loading").classList.remove("on");
    game.mode="countdown";
    game.lastCountTime=performance.now();game.countTimer=3.2;game.countShown=4;
    $("countdown").classList.add("on");
    runSaveReady=true;saveRun();
  })().catch(issue);
}
function endGame(won){
  clearRun();
  resetStageCues();resetCombatFeedback();
  game.mode="lost";bgmPause();
  challenge.areaTransitioning=false;
  document.body.classList.remove("playing");
  $("hud").classList.remove("on");
  $("controls").classList.remove("on");
  $("slit").style.display="none";
  $("vignette").style.opacity=0;$("darken").style.opacity=0;
  if(challenge.active)endChallenge();
  $("resultBox").className="overlayInner endBox lose challengeResult";
  $("resultTitle").textContent=Math.floor(game.liveSeconds??game.elapsed)+"秒";
  $("deathBanner").classList.remove("show");$("btnRetry").textContent="再挑戦";
  $("btnResultTitle").textContent="戻る";
  showScreen("resultScreen");
  $("heroFigure").classList.remove("on");
}
function toTitle(){
  saveRun();runSaveReady=false;refreshRunTitle();
  resetStageCues();resetCombatFeedback();
  clearRoadScene();
  $("front").hidden=false;bgmPause();
  /* leaving a pause for the title thaws the audio the
     pause froze, or the title would sit silent */
  if(AC&&AC.state==="suspended")AC.resume();
  document.body.classList.remove("paused");
  sndClick();
  game.mode="title";
  document.body.classList.remove("playing");
  $("hud").classList.remove("on");
  $("controls").classList.remove("on");
  $("countdown").classList.remove("on");
  $("slit").style.display="none";
  $("vignette").style.opacity=0;$("darken").style.opacity=0;$("flash").style.opacity=0;
  $("grain").style.opacity=0.04;$("gl").style.transform="";
  game.shock=0;game.prevSafe=false;game.prevHidden=false;applyAudioScene();
  if(challenge.active)endChallenge();
  /* title always returns to the same poster: night town avenue,
     her at the left, moon and town lights behind, katana hand low */
  if(W)ghost.x=W.ghostSpawns[0].x;if(W)ghost.z=W.ghostSpawns[0].z;ghost.state="wander";
  weapon.switchT=0;
  weapon.recoil=0;weapon.flashT=0;
  setAmbience("world");
  showScreen("titleScreen");bgmPause();if(AC)AC.suspend();
  if(W?.mapRuntime&&!booting){
    booting=true;showLoading();
    loadMap("world").then(()=>{preparedMap=true;ghost.x=W.ghostSpawns[0].x;ghost.z=W.ghostSpawns[0].z;})
      .catch(issue).finally(()=>{booting=false;$("loading").classList.remove("on");});
  }
}
/* every held input is dropped at the pause boundary, both
   ways: a stick, look drag, attack hold or bow draw that
   was down when pausing (or is still down when resuming)
   must not fire the moment play continues. The finger has
   to lift and press again. */
function clearHeldInput(){
  joy.id=null;joy.x=0;joy.y=0;joy.mag=0;joy.dashOn=false;
  look.id=null;look.dx=look.dy=0;
  for(var k in keys)keys[k]=false;
  resetSpecialInput();
  weapon.buffered=false;weapon.kamaBuffered=false;

  var atk=$("btnAttack");
  if(atk)atk.classList.remove("held");
  var base=$("joyBase");
  if(base){base.style.left="";base.style.top="";
    base.style.bottom="";base.classList.remove("dashing");}
  setJoyVisual(0,0);
  player.dashing=false;player.moving=false;
}
/* a full stop, not a dimmed run: game.elapsed, the enemy
   and shikigami updates, projectiles, cooldowns, respawn
   timers and the survival clock all advance only inside
   the playing branch of frame(), the frame dt itself is
   zeroed while paused so presentation freezes too, the
   BGM decks pause, and the audio context suspends so
   ambience and scheduled effects hold where they are */
function pauseGame(){
  resetCombatFeedback();
  if(game.mode!=="playing")return;
  clearHeldInput();
  game.mode="paused";routeMenu();updateKillTally();
  document.body.classList.add("paused");
  showScreen("pauseScreen");
  saveRun();
  sndClick();
  bgmPause();
  if(AC&&AC.state==="running")
    setTimeout(function(){
      if(game.mode==="paused"&&AC&&
         AC.state==="running")AC.suspend();
    },160);
}
function resumeGame(){
  if(!$("blessing").hidden||!$("fall").hidden)return;
  if(game.mode!=="paused")return;
  clearHeldInput();
  if(AC&&AC.state==="suspended")AC.resume();
  clockState.last=0;game.mode="playing";
  document.body.classList.remove("paused");
  showScreen(null);
  sndClick();
  bgmResume();
  ensureHudVisible();updateKillTally();updateHeroUI();
  drawMinimap();
}
document.addEventListener("visibilitychange",function(){
  if(document.hidden){if(game.mode==="playing")pauseGame();saveRun();}
});
window.addEventListener("pagehide",()=>saveRun());
window.addEventListener("storage",e=>{if(e.key===RunSave.KEY&&game.mode==="title")refreshRunTitle()});
setInterval(()=>saveRun(),10000);

/* ================= input ================= */
function setJoyVisual(dx,dy){
  $("joyKnob").style.transform="translate(calc(-50% + "+dx+"px), calc(-50% + "+dy+"px))";
}
var app=$("app");
app.addEventListener("pointerdown",function(e){recordInputLatency(e.timeStamp||perfStats.lastFrameMs||0);
  initAudio();
  if(game.mode!=="playing")return;
  if(e.target.closest&&e.target.closest("button"))return;
  var pt=toLogical(e);
  /* stick and look are separate pointers and never steal each
     other: a finger in the stick zone only ever drives the stick
     (a second one there is ignored, it does not become look), a
     finger elsewhere only ever drives look. Buttons stop their
     own pointerdown, so attack/switch/light fingers reach
     neither. Capture keeps each stream on the stage even when
     the finger slides over a button. */
  var inJoyZone=pt.x<view.w*0.46&&pt.y>view.h*0.3;
  if(inJoyZone){
    if(joy.id!==null||e.pointerId===look.id)return;
    joy.id=e.pointerId;joy.ox=pt.x;joy.oy=pt.y;joy.x=0;joy.y=0;joy.mag=0;joy.dashOn=false;
    var base=$("joyBase");
    var bx=clamp(pt.x-69,8,view.w-146);
    var by=clamp(pt.y-69,view.h*0.3,view.h-150);
    base.style.left=bx+"px";base.style.top=by+"px";base.style.bottom="auto";
  }else{
    if(look.id!==null||e.pointerId===joy.id)return;
    look.id=e.pointerId;look.bowY=0;look.lx=pt.x;look.ly=pt.y;
  }
  try{app.setPointerCapture(e.pointerId);}catch(err){}
});
app.addEventListener("pointermove",function(e){
  if(e.pointerId===joy.id){
    var pt=toLogical(e);
    var dx=pt.x-joy.ox,dy=pt.y-joy.oy;
    var d=Math.sqrt(dx*dx+dy*dy),max=54;
    /* the origin follows a finger that pushes past the rim, so a
       long hold never strands the stick at full tilt */
    if(d>max*1.6){
      joy.ox+=dx/d*(d-max*1.6);joy.oy+=dy/d*(d-max*1.6);
      dx=pt.x-joy.ox;dy=pt.y-joy.oy;d=Math.sqrt(dx*dx+dy*dy);
      var base=$("joyBase");
      base.style.left=clamp(joy.ox-69,8,view.w-146)+"px";
      base.style.top=clamp(joy.oy-69,view.h*0.3,view.h-150)+"px";
    }
    joy.mag=clamp(d/max,0,1);
    if(joy.mag<0.09){joy.x=0;joy.y=0;}
    else{
      if(d>max){dx=dx/d*max;dy=dy/d*max;}
      joy.x=dx/max;joy.y=dy/max;
    }
    /* dash needs a deliberate push and lets go late: no flicker */
    if(!joy.dashOn&&joy.mag>0.92)joy.dashOn=true;
    else if(joy.dashOn&&joy.mag<0.6)joy.dashOn=false;
    setJoyVisual(clamp(dx,-max,max),clamp(dy,-max,max));
    $("joyBase").classList.toggle("dashing",!!joy.dashOn);
  }else if(e.pointerId===look.id){
    var lp=toLogical(e);
    var ddx=lp.x-look.lx,ddy=lp.y-look.ly;
    look.lx=lp.x;look.ly=lp.y;
    look.dx=(look.dx||0)+ddx;
    if(settings.levelLook&&weapon.kind==="bow"&&Math.abs(ddy)>Math.abs(ddx)){
      look.bowY+=ddy;
      if(Math.abs(look.bowY)>=32){weapon.rain=look.bowY<0;look.bowY=0;updateWeaponUI()}
    }
    if((!settings.levelLook||weapon.kind==="onmyo")&&Math.abs(ddy)>.40*Math.abs(ddx))look.dy=(look.dy||0)+ddy;
  }
});
function endPointer(e){
  if(e.pointerId===joy.id){
    joy.id=null;joy.x=0;joy.y=0;joy.mag=0;joy.dashOn=false;setJoyVisual(0,0);
    var base=$("joyBase");
    base.style.left="";base.style.top="";base.style.bottom="";
    base.classList.remove("dashing");
  }
  if(e.pointerId===look.id){
    if(e.type==="pointerup"){
      look.dx=(look.dx||0)+toLogical(e).x-look.lx;
    }
    look.id=null;
  }
}
app.addEventListener("pointerup",endPointer);
app.addEventListener("pointercancel",endPointer);
app.addEventListener("contextmenu",function(e){e.preventDefault();});
document.addEventListener("gesturestart",function(e){e.preventDefault();});
document.addEventListener("dblclick",function(e){e.preventDefault();});

/* In-game buttons fire on pointerdown, not click. A click is only
   synthesized on release and is dropped/cancelled when other
   fingers are already down (stick held, look dragging), which is
   why attacking while running did nothing. Each button tracks
   its own pointers, captures them, and stops them reaching the
   stick/look handler, so move + look + attack run at once and
   none steals or cancels another. The trailing click of a real
   tap is suppressed (it would toggle switch/light twice);
   synthetic click() (detail 0: keyboard, autopilot) still works. */
function bindPress(id,fn){
  var btn=$(id),active={},suppressUntil=0;
  btn.addEventListener("pointerdown",function(e){
    if(e.button!=null&&e.button>0)return;
    e.preventDefault();e.stopPropagation();
    if(active[e.pointerId])return;
    active[e.pointerId]=1;
    suppressUntil=performance.now()+800;
    try{btn.setPointerCapture(e.pointerId);}catch(err){}
    initAudio();fn.call(btn,e);
  });
  ["pointerup","pointercancel"].forEach(function(ev){
    btn.addEventListener(ev,function(e){
      delete active[e.pointerId];e.stopPropagation();
    });
  });
  btn.addEventListener("click",function(e){
    if(e.detail!==0&&performance.now()<suppressUntil)return;
    initAudio();fn.call(btn,e);
  });
}

bindPress("btnPause",function(){pauseGame();});
$("btnResume").addEventListener("click",resumeGame);
$("btnPauseTitle").addEventListener("click",toTitle);
$("btnRetry").addEventListener("click",function(){
  startWorld();});
$("btnResultTitle").addEventListener("click",toTitle);

function enterFromTitle(saved){
  if(booting)return;
  $("front").hidden=true;initAudio();sndClick();startWorld(saved);
  if(matchMedia("(pointer: coarse)").matches)lockWide();
}
$("btnStartWorld").addEventListener("click",function(){
  if(booting)return;
  const old=readRun();
  if(!DEBUG_MODE&&["ok","invalid"].includes(old.status)&&!window.confirm("現在のセーブデータを上書きして、はじめから遊びますか？"))return;
  enterFromTitle(null);
});
$("btnContinueWorld").addEventListener("click",function(){
  if(booting)return;
  const saved=readRun();if(saved.status!=="ok"){refreshRunTitle();return;}
  if(DEBUG_MODE){DEBUG_MODE=false;try{localStorage.toukokuDebug="off"}catch(_){}applyDebugMode();}
  enterFromTitle(saved.value);
});
$("btnTitleSettings").addEventListener("click",function(){
  if(booting)return;$("front").hidden=true;showScreen("settingsScreen");
});
refreshRunTitle();
$("selHero").addEventListener("change",function(){
  selectedHero=this.value;
});
$("selDensity").addEventListener("change",function(){
  selectedChallengeDensity=this.value;
});

let specialPointer=null;
function resetSpecialInput(){
  specialPointer=null;
  endSpecial(true);
}
(function(){
  const sub=$("btnWeaponSwitch"),normal=$("btnAttack");
  function capture(btn,e){
    e.preventDefault();e.stopPropagation();
    try{btn.setPointerCapture(e.pointerId)}catch(_){}
    initAudio();
  }
  normal.addEventListener("pointerdown",e=>{
    if(e.button>0)return;
    capture(normal,e);toggleNormal();
  });
  normal.addEventListener("click",e=>{if(e.detail===0)toggleNormal()});
  sub.addEventListener("pointerdown",e=>{
    if(e.button>0||specialPointer||game.mode!=="playing")return;
    capture(sub,e);
    specialPointer={id:e.pointerId,...toLogical(e),summon:weapon.kind==="onmyo",distance:0};
    if(!specialPointer.summon)beginSpecial();
  });
  function track(e){
    const r=specialPointer;
    if(!r||r.id!==e.pointerId||!r.summon||r.swiped)return;
    const p=toLogical(e),dx=p.x-r.x,dy=p.y-r.y;
    r.distance=Math.max(r.distance,Math.hypot(dx,dy));
    if(Math.max(Math.abs(dx),Math.abs(dy))>=26&&
       Math.max(Math.abs(dx),Math.abs(dy))>=
         Math.min(Math.abs(dx),Math.abs(dy))*1.1){
      r.swiped=true;
      setShikiOrder(Math.abs(dy)>=Math.abs(dx)?
        (dy<0?"attack":"guard"):
        (dx<0?"normal":"wander"));
    }
  }
  sub.addEventListener("pointermove",track);
  sub.addEventListener("pointerup",e=>{
    const r=specialPointer;
    if(!r||r.id!==e.pointerId)return;
    track(e);specialPointer=null;
    if(r.summon&&!r.swiped&&r.distance<=18)beginSpecial();
    endSpecial(false);
  });
  for(const ev of ["pointercancel","lostpointercapture"])
    sub.addEventListener(ev,e=>{if(specialPointer?.id===e.pointerId)resetSpecialInput()});
  sub.addEventListener("click",e=>{if(e.detail===0){beginSpecial();endSpecial(false)}});
  window.addEventListener("blur",resetSpecialInput);
})();
/* the title carries no settings button any more:
   hero, density, quality and start are the screen */
document.querySelectorAll("[data-back]").forEach(function(b){
  b.addEventListener("click",toTitle);
});
function renderMapSelect(){}
function refreshTitlePrimary(){}


/* Asakura Shizu, drawn once and concentrated: long hair with
   separate strands, glasses, a worn coat with belt and folds,
   notebook and pen in hand, bag strap, weight shifted to one leg.
   The figure stands on the result screen. */
var CLUE_LABEL={clock:"止まった時計　午前2時17分",thread:"青い糸　午前2時17分",
  bell:"遠くの鐘　午前2時17分"};
/* The page cannot keep data between visits, so progress travels as
   a short code the player copies once. tk3 packs only what changed:
   story progress plus non-zero records, in unambiguous base32.
   A fresh or story-only code is a handful of characters to type;
   tk1/tk2 codes from older versions still restore. */
var CODE_ALPHABET="0123456789ABCDEFGHJKMNPQRSTVWXYZ";
document.querySelectorAll("#setShake .segBtn").forEach(function(btn){
  btn.addEventListener("click",function(){
    settings.shake=parseFloat(btn.getAttribute("data-s"));
    document.querySelectorAll("#setShake .segBtn").forEach(function(b){
      b.classList.toggle("selected",b===btn);});
    sndClick();
  });
});
/* debug toggle: applies at once, even mid-run. Turning it
   off clamps life back into the normal pool. */
function applyDebugMode(){
  challenge.lifeMax=heroLifeMax();
  challenge.life=DEBUG_MODE?DEBUG_STAT:
    clamp(challenge.life,1,challenge.lifeMax);
  document.querySelectorAll("#setDebug .segBtn").forEach(function(b){
    b.classList.toggle("selected",
      (b.getAttribute("data-d")==="1")===DEBUG_MODE);});
  if(typeof updateLifeUI==="function")updateLifeUI();
}
document.querySelectorAll("#setDebug .segBtn").forEach(function(btn){
  btn.addEventListener("click",function(){
    const enable=btn.getAttribute("data-d")==="1";
    if(enable&&runSaveReady){saveRun();runSaveTainted=true;}
    DEBUG_MODE=enable;
    try{localStorage.toukokuDebug=DEBUG_MODE?'on':'off'}catch{}
    applyDebugMode();sndClick();
  });
});
applyDebugMode();
document.querySelectorAll("#setText .segBtn").forEach(function(btn){
  btn.addEventListener("click",function(){
    settings.largeText=btn.getAttribute("data-t")==="1";
    document.body.classList.toggle("largeText",settings.largeText);
    document.querySelectorAll("#setText .segBtn").forEach(function(b){
      b.classList.toggle("selected",b===btn);});
    sndClick();
  });
});
/* volume and mute actually drive master gain and BGM */
(function(){
  var vol=$("setVolume");
  if(vol)vol.addEventListener("input",function(){
    settings.volume=clamp((+vol.value||0)/100,0,1);
    if(masterGain)masterGain.gain.value=
      settings.muted?0:settings.volume;
    updateBGM(true);
  });
  function setMuted(m){
    settings.muted=m;
    var off=$("setMuteOff"),on=$("setMuteOn");
    if(off)off.classList.toggle("selected",!m);
    if(on)on.classList.toggle("selected",m);
    if(masterGain)masterGain.gain.value=m?0:settings.volume;
    updateBGM(true);
  }
  var mo=$("setMuteOff"),mn=$("setMuteOn");
  if(mo)mo.addEventListener("click",function(){
    initAudio();setMuted(false);sndClick();});
  if(mn)mn.addEventListener("click",function(){
    initAudio();setMuted(true);});
})();
/* particle and fog density for the current stage, from the tier.
   Draw ranges, not rebuilds: changing the setting is instant and
   the stage keeps its layout. */
function applyQualityVisuals(){
  if(!W)return;
  var qp=qualityProfile();
  function density(pts){
    if(!pts||!pts.geometry||!pts.geometry.attributes.position)return;
    var n=pts.geometry.attributes.position.count;
    pts.geometry.setDrawRange(0,Math.max(1,Math.round(n*qp.particles)));
  }
  density(W.fireflies);
  if(W.dressParticles)W.dressParticles.forEach(function(dp){
    density(dp.pts);});
  if(W.fogPatches)W.fogPatches.forEach(function(fp,i){
    fp.mesh.userData._fogIdx=i;});
}
function applyQuality(q){
  settings.quality="high";
  perfStats.autoStage=0;perfStats.frames.length=0;
  perfStats.lastDecisionAt=perfStats.lastFrameMs||0;
  var qp=qualityProfile();
  var grain=$("grain");
  if(grain)grain.style.display=(softwareGL||!qp.grain)?"none":"";
  /* one shadow-casting light (the moon), sized by tier; the dead
     flashlight never casts. Resizing the map needs the old one
     released so three reallocates at the new size. */
  moon.castShadow=!softwareGL&&qp.shadow>0;
  var span=qp.shadowSpan||28;
  if(moon.shadow.camera.right!==span){
    moon.shadow.camera.left=-span;moon.shadow.camera.right=span;
    moon.shadow.camera.top=span;moon.shadow.camera.bottom=-span;
    moon.shadow.camera.updateProjectionMatrix();}
  if(qp.shadow>0&&moon.shadow.mapSize.x!==qp.shadow){
    moon.shadow.mapSize.set(qp.shadow,qp.shadow);
    if(moon.shadow.map){moon.shadow.map.dispose();
      moon.shadow.map=null;}
  }
  renderer.shadowMap.needsUpdate=true;
  /* anisotropy for textures already cached (no re-upload: three
     re-applies the sampler parameter on bind) */
  var aniso=Math.min(qp.aniso,renderer.capabilities.getMaxAnisotropy());
  Object.keys(_pbrCache).forEach(function(k){
    _pbrCache[k].anisotropy=aniso;});
  Object.keys(_extTexCache).forEach(function(k){
    _extTexCache[k].anisotropy=aniso;});
  applyQualityVisuals();
  if(W&&game.mapKey&&game.mode!=="title"&&game.mode!=="menu")
    applyEnv(game.mapKey);
  updateLampBudget(true);
  resize();
  /* a quality switch never costs the HUD: map, tally,
     life, level and experience are repainted at once,
     whether the switch came from settings or pause */
  if(typeof ensureHudVisible==="function")ensureHudVisible();
  if(typeof updateKillTally==="function")updateKillTally();
  if(typeof updateHeroUI==="function")updateHeroUI();
  if(typeof drawMinimap==="function")drawMinimap();
  document.querySelectorAll(
    "#setQuality .segBtn,#pauseQuality .segBtn")
    .forEach(function(b){
      b.classList.toggle("selected",
        b.getAttribute("data-q")===settings.quality);});
  var selQ=$("selQuality");
  if(selQ&&selQ.value!==settings.quality)
    selQ.value=settings.quality;
}
/* the default tier （標準） is applied, not just labelled: before
   this call the game ran the old fixed setup whatever the
   settings screen showed */
applyQuality(settings.quality);
document.querySelectorAll(
  "#setQuality .segBtn,#pauseQuality .segBtn")
  .forEach(function(btn){
  btn.addEventListener("click",function(){
    initAudio();sndClick();
    applyQuality(btn.getAttribute("data-q"));
  });
});
window.addEventListener("keydown",function(e){
  if(!e.repeat)recordInputLatency(e.timeStamp||perfStats.lastFrameMs||0);
  var k=e.key.toLowerCase();keys[k]=true;
  if(game.mode==="playing"&&!e.repeat){
    if(game.flow==="challenge"){
      if(k===" "||k==="j"||k==="1"){e.preventDefault();toggleNormal()}
      if(k==="q"||k==="2")beginSpecial();
    }
        if(k==="p"||k==="escape")pauseGame();
  }else if(game.mode==="paused"&&(k==="p"||k==="escape")){
    resumeGame();
  }
});
window.addEventListener("keyup",function(e){
  var k=e.key.toLowerCase();
  keys[k]=false;
  if(k==="q"||k==="2")endSpecial(false);
});

/* ================= main loop ================= */
/* build the first map after the title has painted, so the page
   itself loads fast even on a slow phone */
var clockState={last:0,elapsed:0};
var menuAngle=0;
/* one composed view per place for title / story / free select:
   facade or street or court fills the frame, ground leads into it,
   foreground sits at the edges instead of blocking the centre */
var MENU_VIEW={
  world:{x:-35,y:3.1,z:-64,lx:-44,ly:3.4,lz:-104}
};
/* The title is a poster, not a diorama: she stands in the left
   foreground of the night-town avenue, close enough that hair,
   sleeves and the tilt of her head read at a glance, with town
   lights receding behind her, the moon upper right, and the
   player's katana hand low at the right aimed her way.
   She drifts a few steps toward the camera, stops, and comes
   back — never wandering off into a corner of the stage. */
var menuGhostKey="",menuGhostAnchor=null,menuGhostT=0;
function idleGhost(dt){
  var MV=MENU_VIEW.world;
  var ms=game.loadedSize==="small"?0.82:1;
  var cx=MV.x*ms,cz=MV.z*ms;
  var fx=MV.lx*ms-cx,fz=MV.lz*ms-cz;
  var fl=Math.sqrt(fx*fx+fz*fz)||1;fx/=fl;fz/=fl;
  var rx=-fz,rz=fx; /* screen right */
  var key=game.mapKey+"/"+game.loadedSize;
  if(key!==menuGhostKey||!menuGhostAnchor){
    menuGhostKey=key;menuGhostAnchor=null;
    var dists=[7.7,8.6,9.8,11,12.5,14],
      offs=[-2.35,-2.9,-1.8,-3.6,-1.2,-0.5];
    for(var di=0;di<dists.length&&!menuGhostAnchor;di++)
      for(var oi=0;oi<offs.length;oi++){
        var px=cx+fx*dists[di]+rx*offs[oi];
        var pz=cz+fz*dists[di]+rz*offs[oi];
        if(pointBlocked(px,pz,0.9,true))continue;
        if(!hasLOS(cx,cz,px,pz))continue;
        /* a hedge or planter between camera and her breaks the
           poster even when the tall-collider sight line is open */
        var occluded=false;
        for(var st2=0.25;st2<0.95&&!occluded;st2+=0.14){
          var qx=cx+(px-cx)*st2,qz=cz+(pz-cz)*st2;
          var cand=colCandidates(qx-0.5,qz-0.5,qx+0.5,qz+0.5);
          for(var ci2=0;ci2<cand.length;ci2++){
            var cc=cand[ci2];
          if(colliderDist(qx,qz,cc)<0.45){occluded=true;break;}
          }
        }
        if(occluded)continue;
        menuGhostAnchor={x:px,z:pz,fx:fx,fz:fz,rx:rx,rz:rz};
        break;
      }
    if(!menuGhostAnchor)
      menuGhostAnchor={x:cx+fx*15+rx*-4,z:cz+fz*15+rz*-4,
        fx:fx,fz:fz,rx:rx,rz:rz};
    ghost.x=menuGhostAnchor.x;ghost.z=menuGhostAnchor.z;
    ghost.state="alert";ghost.seesNow=true;
    menuGhostT=2.2;
  }
  var A=menuGhostAnchor;
  if(dist2d(ghost.x,ghost.z,A.x,A.z)>7){
    ghost.x=A.x;ghost.z=A.z;
  }
  menuGhostT+=dt;
  var cyc=(menuGhostT%17)/17;
  var drift=Math.sin(cyc*Math.PI*2);
  var approach=0.5+0.5*Math.sin(cyc*Math.PI*2-1.25);
  /* long stillness, then a few slow steps nearer: the approach
     is the hook, the stillness is what makes it wrong */
  var tx=A.x+A.rx*drift*0.5-A.fx*approach*1.15;
  var tz=A.z+A.rz*drift*0.5-A.fz*approach*1.15;
  var dx=tx-ghost.x,dz=tz-ghost.z,dl=Math.sqrt(dx*dx+dz*dz);
  /* she walks in steps: two paces, a stillness, two paces —
     the legs, hem and hair answer each pace, then stop dead */
  var stepGate=Math.pow(Math.max(0,Math.sin(menuGhostT*1.45)),3);
  if(dl>0.05){
    var sp=Math.min(dl,dt*(0.12+1.05*stepGate));
    ghost.x+=dx/dl*sp;ghost.z+=dz/dl*sp;
    ghost.stepEvent=(ghost.stepEvent||0)+
      (stepGate>0.92&&!idleGhost._stepped?1:0);
    idleGhost._stepped=stepGate>0.92;
  }
  ghost.state="alert";ghost.seesNow=true;
  var faceCam=Math.atan2(cx-ghost.x,cz-ghost.z);
  ghost.ry=angLerp(ghost.ry,faceCam+0.3+
    Math.sin(menuGhostT*0.23)*0.07,Math.min(1,dt*2.2));
  resolveCollisions(ghost,0.5,true);
}
function inGameExposure(mode){
  return mode==="playing"||mode==="paused"||
    mode==="countdown"||mode==="caught";
}
var lastMenuRender=0;
function stepLook(dt){
 const t=clamp(dt,1/120,1/30),limit=t*(settings.levelLook?2.35:3.6)*settings.sens;
 const dx=look.dx||0,dy=look.dy||0;
 look.dx=look.dy=0;
 player.yaw-=dx*.006*settings.sens;
 player.pitch=settings.levelLook?0:clamp(player.pitch-clamp(dy*.00155*settings.sens,-limit*.5,limit*.5),-.52,.54);
 // Horizon lock keeps the scenery still. Only the paper sight moves vertically.
 if(settings.levelLook&&weapon.kind==='onmyo'){
   const scale=Math.tan(camera.fov*Math.PI/360);
   const edge=Math.atan(.78*scale);
   weapon.ofudaPitch=clamp((weapon.ofudaPitch||0)-dy*.0025*settings.sens,-edge,edge);
   const top=(50-50*Math.tan(weapon.ofudaPitch)/scale).toFixed(2)+'%';
   if($('dot').style.top!==top)$('dot').style.top=top;
 }
 if(!settings.levelLook&&weapon.kind==="bow")weapon.rain=player.pitch>(weapon.rain ? .12 : .18);
}
function frame(ts){
  requestAnimationFrame(frame);if(booting)return;if(game.mode==="title"||game.mode==="lost"||game.mode==="paused")return;
  /* the rAF timestamp is the only clock read per frame: extra
     performance.now() calls are quantized to 16ms in the audit
     browser and advance its clock, inflating every measurement */
  var nowMs=(typeof ts==="number"&&ts>0)?ts:(perfStats.lastFrameMs||0);
  perfStats.lastFrameMs=nowMs;
  MOGO_TIME.value=nowMs/1000;
  maybeAutoQuality(nowMs);
  if(!W)return;
  if((game.mode==="title"||game.mode==="menu"||game.mode==="won"||game.mode==="lost")&&
     nowMs-lastMenuRender<(frame._menuInterval||
       (softwareGL?420:110)))return;
  /* no artificial frame cap: it only added input latency and a
     floor under p95 on devices that had already recovered */
  updateLampBudget(false,nowMs);
  if(game.mode==="playing"&&
     true)
    perfCounters.frames++;
  if(frame._rendered&&game.mode==="playing"&&
     true)
    recordFrameTime(nowMs-frame._rendered);
  frame._rendered=nowMs;
  lastMenuRender=nowMs;
  try{
    var nowSec=nowMs/1000;
    /* game time tracks real time down to about 7fps: the playing
       update below substeps dt into <=50ms slices. Beyond the
       0.1s cap it degrades to slow motion rather than tunnelling
       or tripling the AI cost on a device already behind
       or spiralling into ever more substeps per frame. */
    var dt=clockState.last?Math.min(nowSec-clockState.last,0.25):0.016;
    clockState.liveStep=clockState.last?Math.max(0,nowSec-clockState.last):0;clockState.last=nowSec;
    /* paused: the frame clock itself stops, so ghost and
       weapon presentation, particles, shock decay and the
       camera all hold exactly where they were, and resuming
       continues from that instant with no time jump */
    if(game.mode==="paused")dt=0;
    else clockState.elapsed+=dt;
    var time=clockState.elapsed;
    game.frameNo=(game.frameNo||0)+1;
    var shadowEvery=qualityProfile().shadowEvery;
    if(((game.mode==="playing"||game.mode==="countdown")&&
        game.frameNo%shadowEvery===0)||game.frameNo%240===0)
      renderer.shadowMap.needsUpdate=true;
    var dist=dist2d(ghost.x,ghost.z,player.x,player.z);
    ensureHudVisible();
    if(game.mode==="countdown"||game.mode==="paused"||
       game.mode==="caught"){
      game.hudTimer-=dt;
      if(game.hudTimer<=0){game.hudTimer=1/(qualityProfile().hudHz||7);
        updateHUD(dist,time);}
    }

    if(false){
      /* automated verification pose: AI and timers hold still while
         camera, ghost secondary motion and safe-zone pulse render */
      dt=1/60;
    }else if(game.mode==="title"||game.mode==="menu"||game.mode==="won"||game.mode==="lost"){
      menuAngle+=dt*0.05;
      /* eye-level lateral dolly facing the place's north side:
         facade, ground, lamps and her somewhere in it, framed the
         same way every time, never a plan view of boxes and never
         a slow orbit into the dark side of the stage */
      var MV=MENU_VIEW.world;
      var ms=game.loadedSize==="small"?0.82:1;
      /* title holds its poster framing; other menus may drift */
      var sway=Math.sin(menuAngle)*(game.mode==="title"?1.1:3.2)*ms;
      camera.position.set(MV.x*ms+sway,
        MV.y+Math.sin(menuAngle*1.7)*0.16,MV.z*ms);
      if(scene.fog){
        if(game.mode==="title"&&game.mapKey==="world"){
          scene.fog.near=20;scene.fog.far=148;}
        else{scene.fog.near=58;scene.fog.far=280;}}
      if(camera.far<300){camera.far=300;camera.updateProjectionMatrix();}
      if(game.envHemi){hemi.intensity=game.envHemi*2.35;
        moon.intensity=game.envMoon*1.75;}
      camera.lookAt(MV.lx*ms+sway*0.45,MV.ly,MV.lz*ms);
      if(game.mode==="title"&&game.mapKey==="world"){
        menuFill.position.set(-64,30,26);
        menuFill.target.position.set(14,3,-42);
      }else{
        menuFill.position.set(-46,58,64);
        menuFill.target.position.set(6,0,-34);
      }
      menuFill.target.updateMatrixWorld();
      camera.fov=lerp(camera.fov,52,dt*3);camera.updateProjectionMatrix();
      dustPoints.visible=false;
      if(game.mode==="title"||game.mode==="menu")idleGhost(dt);
    }else if(game.mode==="countdown"){
      game.countTimer-=Math.max(0,(performance.now()-game.lastCountTime)/1000);game.lastCountTime=performance.now();
      var num=Math.ceil(game.countTimer);
      if(num!==game.countShown&&num>=1){
        game.countShown=num;
        $("countNum").textContent=num;
        sndBeep(false);
      }
      if(game.countTimer<=0){
        $("countdown").classList.remove("on");
        game.mode="playing";performance.mark("play-ready");
        console.info("Boot stages",JSON.stringify([53,76,88,97,100].map(x=>Math.round(performance.measure("stage"+x,"start-tap","boot"+x).duration))));console.info("Start ms",performance.measure("input-ready","start-tap","play-ready").duration);
        restOfWorld();showAreaBanner(challenge.areaIndex);sndBeep(true);
        if(runSavePhase==="blessing")offerBlessing();
        else if(runSavePhase==="crossroads"){pauseGame();$("pauseScreen").classList.remove("on");crossroads();}
        else if(runSavePhase==="fallen")heroRespawn();
        
      }
    }else if(game.mode==="playing"){
      if(challenge.areaIndex!==6)game.liveSeconds+=clockState.liveStep;
      var subSteps=Math.max(1,Math.ceil(dt/0.05));
      var subDt=dt/subSteps;
      perfCounters.substeps+=subSteps;
      for(var subI=0;subI<subSteps&&game.mode==="playing";subI++){
      dt=subDt;
      game.elapsed+=dt;
      if(game.chaseWarnT>0)game.chaseWarnT-=dt;
      if(game.grace>0)game.grace-=dt;
      updatePlayer(dt);
      dist=updateChallenge(dt);resolveEnemyBodies();
      game.threatX=ghost.x;game.threatZ=ghost.z;
      if(game.mode==="playing"){
        /* encounter pressure from the nearest ghost, extras
           included: time inside 18m/10m, entries (with hysteresis
           so hovering on the rim is one encounter), and a
           distance-weighted pressure integral */
        if(dist<18){
          stats.encounter18+=dt;
          stats.pressure+=Math.max(0,1-dist/18)*dt;
          if(stats.firstEncounterAt<0)stats.firstEncounterAt=game.elapsed;
          if(!stats._in18){stats._in18=true;stats.encounterCount18++;}
        }else if(dist>21)stats._in18=false;
        if(dist<10){
          stats.encounter10+=dt;
          if(!stats._in10){stats._in10=true;stats.encounterCount10++;}
        }else if(dist>12.5)stats._in10=false;
        if(ghost.state==="chase")stats.chaseTime+=dt;
      }
      updateEvents(dt,dist);
      game.heartTimer-=dt;
      var breathPanic=player.hiddenMode&&player.breath<=4;
      /* when she stops moving, your heart stops with her:
         the missing beat is the scare, not a faster gauge */
      var ghostStill=ghost.pauseTimer>0.35&&ghost.state!=="chase"&&dist>3&&dist<17;
      if((dist<22||breathPanic)&&game.heartTimer<=0){
        var heart=heartbeatMix(dist,ghost.state==="chase",breathPanic,
          player.hiddenMode,playerProtected(),charOf().heart);
        game.heartTimer=heart.interval*rand(heart.jitter[0],heart.jitter[1]);
        if(!ghostStill||breathPanic)sndHeartbeat(heart.intensity);
      }
      if(game.mode==="playing"){
        game.hudTimer-=dt;
        if(game.hudTimer<=0){game.hudTimer=1/(qualityProfile().hudHz||7);updateHUD(dist,time);}
        /* audio scene follows hiding / barrier */
        var inSafeNow=playerProtected();
        game.audioSceneT=(game.audioSceneT||0)-dt;
        if(inSafeNow!==game.prevSafe||player.hiddenMode!==game.prevHidden||
           game.audioSceneT<=0){
          game.prevSafe=inSafeNow;game.prevHidden=player.hiddenMode;
          game.audioSceneT=0.6;
          applyAudioScene();
        }
        /* sighting stinger: she enters your view, once, with cooldown */
        game.sightCd-=dt;game.shockCd-=dt;
        var angTo=Math.atan2(-(game.threatX-player.x),-(game.threatZ-player.z));
        var camY=camYawNow();
        var dAng=angTo-camY;
        while(dAng>Math.PI)dAng-=Math.PI*2;
        while(dAng<-Math.PI)dAng+=Math.PI*2;
        var ghostVisible=Math.abs(dAng)<0.62&&dist<21&&!player.hiddenMode&&
          losCached(game,player.x,player.z,game.threatX,game.threatZ);
        if(stingerGate("sight",game.sightCd,ghostVisible,game.ghostWasVisible,game.grace)){
          sndStinger(clamp(1.15-dist/21,0.25,1)*(ghost.state==="chase"?0.45:1));
          game.sightCd=AUDIO_TUNING.sightStingerCd;
          if(dist<8.5)game.shock=Math.max(game.shock,0.55);
        }
        game.ghostWasVisible=ghostVisible;
        /* look-back: if she really is behind you, it hits */
        if(player.lookBack&&stingerGate("lookback",game.shockCd,true,false,game.grace)){
          var dBack=angTo-player.yaw;
          while(dBack>Math.PI)dBack-=Math.PI*2;
          while(dBack<-Math.PI)dBack+=Math.PI*2;
          if(Math.abs(Math.abs(dBack)-Math.PI)<0.85&&dist<16&&
             losCached(game,player.x,player.z,game.threatX,game.threatZ)){
            var big=dist<8;
            sndImpact(big?1:0.78);
            game.shock=big?1:0.75;
            game.shockCd=AUDIO_TUNING.lookBackCd;
            game.sightCd=Math.max(game.sightCd,4);
            game.fovPulse=1;
          }
        }
        game.lookBackWas=player.lookBack;
      }
      }
      dt=subDt*subSteps;
    }

    if(game.mode==="playing"||game.mode==="paused"||game.mode==="countdown"){
      player.camH=1.62;
      camera.position.set(player.x,player.camH+groundHeightAt(player.x,player.z),player.z);
      let stableFov=2*Math.atan(Math.tan(Math.PI*(settings.levelLook?47:51)/180)/Math.max(camera.aspect,1.4))*180/Math.PI;
      stableFov=clamp(stableFov,settings.levelLook?50:54,settings.levelLook?63:68);
      if(camera.fov!==stableFov){camera.fov=stableFov;camera.updateProjectionMatrix()}
      var camYaw=game.camYawSm=player.yaw;game.camPitchSm=player.pitch;
      camera.rotation.set(player.pitch,player.yaw,0,'YXZ');
      var fx=-Math.sin(camYaw)*Math.cos(game.camPitchSm);
      var fy=Math.sin(game.camPitchSm);
      var fz=-Math.cos(camYaw)*Math.cos(game.camPitchSm);
      dustPoints.material.opacity=settings.levelLook?.065:.16;
      dustPoints.position.y=Math.sin(time*0.35)*0.05;
      dustPoints.rotation.z=time*0.012;
    }

    if(W&&W.dressParticles)W.dressParticles.forEach(function(dp){
      dp.pts.position.y=Math.sin(time*0.7+dp.seed)*dp.amp;
      dp.pts.position.x=Math.sin(time*0.11+dp.seed)*
        (dp.wind||0.4)*3.2;
      dp.pts.position.z=Math.cos(time*0.09+dp.seed*2)*
        (dp.wind||0.4)*1.4;
      dp.pts.rotation.y=time*0.008*(1+dp.seed*0.1);
      dp.pts.material.opacity=0.3+0.18*
        (0.5+0.5*Math.sin(time*1.7+dp.seed*3));
    });
    if(ghostParts.mistSkirt){
      ghostParts.mistSkirt.rotation.y=time*0.55;
      ghostParts.mistSkirt.material.opacity=0.11+0.07*
        (0.5+0.5*Math.sin(time*2.3));
    }
    if(typeof updateHero==="function")updateHero(dt,time);
    var visualT0=0;
    /* ghost presentation: full rate where hair, sleeves and face
       can be read (near, or a chase closing in, or capture);
       ~30Hz beyond that, where none of it resolves */
    frame._gvDt=(frame._gvDt||0)+dt;
    if(dist<14||(ghost.state==="chase"&&dist<20)||
       frame._gvDt>=0.034){
      perfCounters.ghostVisualCalls++;
      var visualDist=(game.mode==="title"||game.mode==="menu")?
        dist2d(ghost.x,ghost.z,camera.position.x,camera.position.z):dist;
      updateGhostVisual(frame._gvDt,time,visualDist);frame._gvDt=0;
    }
    updateBreathMist(dt,dist);
    updateStageCues(dt);
    updatePrecip(dt,time);
    updateWeaponVisual(dt,time);
    if(challenge.active&&game.mode==="playing"&&(challengeGear.projectiles.length||_arrowShaftInst?.count||paperBatch?.count))syncArrowInstances();
    if(W.fogPatches&&(game.frameNo%2===0))W.fogPatches.forEach(function(fp){
      fp.mesh.position.x=fp.baseX+Math.sin(time*0.05+fp.seed)*2.6;
      fp.mesh.position.z=fp.baseZ+Math.cos(time*0.037+fp.seed*1.3)*2.2;
    });
    if(game.shock>0)game.shock=Math.max(0,game.shock-dt*1.7);
    if(game.hurtT>0)game.hurtT=Math.max(0,game.hurtT-dt);

    // safe visuals
    var pulse=0.5+0.5*Math.sin(time*1.9);
    var safeBest=null,safeBestD=1e9,safeBestState="off";
    for(var i=0;i<safeVisuals.length;i++){
      var sz=W.safeZones[i];
      var state=!safeIsActive(sz)?"off":
        (game.currentSafe===sz&&sz.gauge<=CFG.safeWarnAt)?"warn":
        (game.safeStepped&&game.safeStepped.indexOf(sz)>=0)?"stepped":"active";
      var sd=dist2d(player.x,player.z,sz.x,sz.z);
      /* near zones pulse every frame; mid zones at quarter rate
         (staggered, particle dt scaled to match); far zones keep
         their last pulse. A state change always applies at once. */
      if(sd<20||safeVisuals[i].state!==state)
        setSafeVisual(i,state,pulse,dt,time);
      else if(sd<44&&((game.frameNo+i)%4===0))
        setSafeVisual(i,state,pulse,dt*4,time);
      if(sd<safeBestD){safeBestD=sd;safeBest=sz;safeBestState=state;}
    }
    if(safeBest&&safeBestD<19&&safeBestState!=="off"){
      safeLight.visible=true;
      safeLight.position.set(safeBest.x,1.8,safeBest.z);
      safeLight.color.setHex(game.flow==="challenge"?0xd42a12:
        safeBestState==="warn"?0xd8ecff:0x6fc4f0);
      safeLight.intensity=(safeBestState==="warn"?3.4+pulse*3.6:3.6+pulse*1.4)*
        clamp(1.15-safeBestD/19,0.25,1);
    }else{safeLight.intensity=0;safeLight.visible=false;}
    // lighting: blackout + flicker. In play the ambient is one
    // fixed night whether the torch is on or off: moon, street
    // lights and sky never move. The cone alone lifts the ground
    // ahead, so switching the torch changes only what it points
    // at, never the whole frame.
    var lightFactor=game.blackout>0?0.1:1;
    renderer.toneMappingExposure=softwareGL?
      (inGameExposure(game.mode)?2.05:2.25):
      (inGameExposure(game.mode)?1.44:2.12);
    var menuBoost=game.mode==="title"?1.28:
      (game.mode==="menu"?1.42:1);
    var inGame=(game.mode==="playing"||game.mode==="paused"||
      game.mode==="countdown");
    var hemiF=inGame?1.14:menuBoost;
    var moonF=inGame?1.02:menuBoost*0.85;
    if(W.skyMat){var skyV=inGame?0.8:1;
      const band=stageCue?.id==='shurakai'?stageCue.arena:0;
      const rgb=stageSkyBands[band||0];
      W.skyMat.color.setRGB(skyV*rgb[0],skyV*rgb[1],skyV*rgb[2]);}
    /* visible, not just intensity 0: an invisible light leaves the
       shader entirely, so play does not pay for the menu fill */
    menuFill.visible=(game.mode==="title"||game.mode==="menu"||
      game.mode==="won"||game.mode==="lost");
    menuFill.intensity=menuFill.visible?
      (game.mode==="title"?0.85:0.95):0;
    hemi.intensity=(game.envHemi||0.55)*lightFactor*charOf().darkAdapt*hemiF;
    moon.intensity=(game.envMoon||0.7)*(game.blackout>0?0.45:1)*moonF;
    if(W.lampLights&&frame._lampFactor!==lightFactor){
      frame._lampFactor=lightFactor;
      W.lampLights.forEach(function(l){
        if(l.userData.base==null)l.userData.base=l.intensity;
        l.intensity=l.userData.base*lightFactor;
      });
    }
    if(W.flickers&&(game.frameNo%2===0))W.flickers.forEach(function(f){
      var n=Math.sin(time*47+f.seed)*Math.sin(time*13.7+f.seed*2);
      var on=(game.blackout>0)?0.04:((n>-0.9)?1:0.18);
      if(f.presenceT>0){
        f.presenceT-=dt*2;
        on*=Math.sin(time*31+f.seed)>0?0.22:0.85;
      }
      f.light.intensity=f.base*on;
      f.panel.material.emissiveIntensity=1.15*on;
      if(f.poolMat)f.poolMat.opacity=f.poolBase*on;
    });
    if(W.curtains&&(game.frameNo%2===0))W.curtains.forEach(function(c){
      if(c.sway)c.mesh.rotation.z=reducedMotion?0:Math.sin(time*1.3+c.seed)*0.012;
      else c.mesh.rotation.y=c.base+(reducedMotion?0:Math.sin(time*1.6+c.seed)*0.07);
    });
    if(W.fireflies){
      W.fireflies.rotation.y=time*0.014;
      W.fireflies.position.y=Math.sin(time*0.7)*0.25;
    }
    /* title composition: moon sits inside the frame at the
       upper right and the town's horizon glow lifts, so ghost,
       moon, town lights and katana hand read in one glance.
       Every other mode keeps the original sky. */
    var titleSky=game.mode==="title";
    if(frame._titleSky!==titleSky&&W.moonParts){
      frame._titleSky=titleSky;
      var mx=titleSky?14.5:35,my=titleSky?24.5:27;
      W.moonParts.forEach(function(mp){mp.position.set(mx,my,-62);});
      if(W.townGlowParts){
        W.townGlowParts[0].material.opacity=titleSky?0.3:0.16;
        W.townGlowParts[1].material.opacity=titleSky?0.22:0.12;
      }
    }
    syncSky();
    apparitions.draw();nightFx();if(hunt&&hunt.pending.length)offerBlessing();
    /* a slow GPU gets a calmer menu cadence instead of a pegged
       main thread; a fast one keeps the 20fps dolly. Frame
       interval, not a timer around render: see the counter note. */
    frame._menuInterval=clamp((perfStats.frameMsEma||16)*6,
    softwareGL?420:110,1200);
    if((perfStats.frameMsEma||0)>45&&perfStats.autoStage<3&&game.mode==="playing"&&
       true&&
       nowMs-(frame._slowAt||0)>1500){
      frame._slowAt=nowMs;
      applyAutoQuality(perfStats.autoStage+1);
      perfStats.frames.length=0;perfResetCounters();
    }
  }catch(err){
    try{console.error(err);}catch(e){}
    frame._errCount=(frame._errCount||0)+1;
    if(game.mode==="playing"||game.mode==="caught"||
       game.mode==="countdown"){
      /* keep the run alive: drop transient weapon/projectile
         state and continue next frame; a dead player still
         reaches the normal seconds-only result */
      weapon.cd=0;weapon.buffered=false;weapon.swingT=0;
      if(typeof challengeGear!=="undefined"&&challengeGear.projectiles){
        challengeGear.projectiles=[];
        if(typeof syncArrowInstances==="function")
          syncArrowInstances();
      }
      var eb=$("errBox");if(eb)eb.style.display="none";
      if(game.flow==="challenge"&&challenge.life<=0&&
         game.mode==="playing")heroRespawn();
    }else{
      var b=$("errBox");b.style.display="block";
      b.textContent="エラー: "+(err&&err.message?err.message:err)+(err&&err.stack?"\n"+String(err.stack).split("\n").slice(1,5).join("\n"):"");
    }
  }
}
// Camera-space weapon shell. Section widths and depth along the blade,
// guard, knuckles and sleeve are measured in the texture's 280 x 420 frame.
function forgedBlade(){
 const sections=[[2,260,262,0],[24,231,251,.008],[67,193,224,.009],[120,157,194,.012],[180,127,165,.013],[247,98,134,.015],[256,80,139,.024],[274,69,150,.038],[288,65,151,.038],[302,63,161,.057],[335,57,227,.065],[367,45,280,.072],[420,40,280,.084]];
 let v=[],uv=[],ix=[];
 sections.forEach(([y,l,r,d],k)=>{
   for(let a=0;a<=10;a++){
    let u=a/10,x=l+(r-l)*u,z=d*Math.sin(u*Math.PI);
    v.push((x-106)/420,(277-y)/420,z);
    uv.push(x/280,1-y/420);
    let i=k*11+a;
    if(k&&a)ix.push(i-12,i-11,i,i-12,i,i-1)
   }
 });
 let geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();
 let tex=pbrTex('blade','diff',1,1);tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
 let mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide,alphaTest:.3,fog:false,toneMapped:false}));
 mesh.layers.set(1);mesh.visible=false;mesh.frustumCulled=false;weaponGroup.add(mesh);return mesh
}
function grip(sweep,dip){
 if(!weaponGroup.forged)weaponGroup.forged=forgedBlade();
 let f=weaponGroup.forged;
 if(!f.material.map.image?.width)return;
 katanaGroup.visible=false;f.visible=true;
 let unit=1.18*Math.tan(camera.fov*Math.PI/360);
 let x=Math.min(.32,camera.aspect*.19)-(settings.levelLook?.32:.46)*sweep;
 f.position.set(x*unit,(-.245+.045*sweep)*unit-dip+weapon.swayY,-.59);
 f.scale.setScalar(unit*.94);
 f.rotation.set(.14*sweep,-.48*sweep,(settings.levelLook?1.04:1.47)*sweep,'ZYX')
}
// Mesh profiles are shared by all instances within a species and detail tier.
var apparitionCache;
function faceAsset(kind,low){
 const cache=apparitionCache||(apparitionCache=new Map()),key=kind+(low?'Far':'Near');
 if(cache.has(key))return cache.get(key);
 const [width,height,eye,nose,mouth,depth,uvX,uvY,offset]={
  normal:[.258,.38,.25,.39,.70,.26,.72,.97,.50],
  swift:[.33,.41,.28,.33,.64,.29,.872,.98,.50],
  brute:[.315,.435,.38,.38,.64,.315,.84,.96,.50],
  tough:[.42,.405,.33,.45,.74,.33,.88,.97,.50],
  screamer:[.342,.44,.14,.19,.63,.39,.94,.985,.50],
  still:[.298,.398,.27,.42,.70,.30,.878,.97,.50],
  god:[.27,.40,.24,.40,.72,.27,.80,.97,.50]
 }[kind];
 const tex=pbrTex(kind,'diff',1,1);tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
 const mat=new THREE.MeshBasicMaterial({map:tex,color:0xfff5ed,toneMapped:false,side:THREE.FrontSide});
 let geo=new THREE.PlaneGeometry(1,1,low?10:36,low?12:38);
 const p=geo.attributes.position,uv=geo.attributes.uv,colour=[],jaw=[];
 for(let i=0;i<p.count;i++){
  const u=uv.getX(i),v=1-uv.getY(i),a=(u-.5)*Math.PI*2;
  const x=Math.sin(a),b=Math.cos(a),y=1-2*v;
  let edge=Math.sqrt(Math.max(0,1-y*y)),front=Math.max(0,b);
  const bell=(x,w)=>Math.exp(-x*x/(w*w));
  const orbital=bell(Math.abs(x)-.41,.235)*bell(v-eye,.075);
  const arch=bell(Math.abs(x)-.44,.30)*bell(v-eye+.073,.045);
  const cheek=bell(Math.abs(x)-.57,.25)*bell(v-nose,.105);
  const muzzle=bell(x,.24)*bell(v-nose,.044);
  const philtrum=bell(x,.13)*bell(v-nose+.068,.132);
  const bite=bell(x,kind==='screamer'?.49:.36)*bell(v-mouth,kind==='screamer'?.184:.038);
  const jawline=1-(kind==='tough'?.04:.18)*Math.max(0,-y);
  let X=width*x*edge*jawline,Y=height*y,Z=depth*b*edge;
  Z+=front*(.036*muzzle+.017*philtrum+.008*cheek-.027*orbital-(kind==='screamer'?.099:.042)*bite);
  p.setXYZ(i,X,Y,Z);
  let t=Math.min(1,Math.max(0,(v-nose-.03)*4));
  jaw.push(X,Y-t*height*(kind==='screamer'?.35:.085),Z-.02*t);
  uv.setXY(i,.5+x*uvX*.497*edge,1-(offset+(v-.5)*uvY));
  let l=(.018+.982*Math.min(1,front*1.64))*(1-.36*orbital-.24*arch-.14*cheek-.32*bite);
  l*=.8+.2*clamp(y+.6,0,1);

  colour.push(l,l,l);
 }
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colour,3));mat.vertexColors=true;mat.name="visage";
 if(!low&&!softwareGL)geo.morphAttributes.position=[new THREE.Float32BufferAttribute(jaw,3)];
 geo.computeVertexNormals();geo.computeBoundingSphere();
 const asset={geo,mat};cache.set(key,asset);return asset
}
function attachFace(parent,kind,low){
 const asset=faceAsset(kind,low);
 const mesh=new THREE.Mesh(asset.geo,asset.mat);
 mesh.updateMorphTargets();mesh.name='apparition';parent.add(mesh);return mesh
}
function dressFace(root,kind,low,mask=kind){
 const head=root.getObjectByName('head'),duo=root.getObjectByName('kitDuo');
 if(!head)return null;
 const long=kind==='normal'||kind==='still'||kind==='god';
 for(const o of head.children){
   if(o.name==='apparition')continue;
   o.visible=(o.name==='hairBack'||o.userData.hairPivot)&&long;
   if(o.userData.hairPivot&&o.position.z>.08&&Math.abs(o.position.x)<.17)o.visible=false;
 }
 let face=head.getObjectByName('apparition')||attachFace(head,mask,low);
 let asset=faceAsset(mask,low);
 face.geometry=asset.geo;face.material=asset.mat;face.updateMorphTargets();
 face.visible=true;face.position.set(0,.04,.125);
 let twin;
 if(duo&&kind==='brute'){
  twin=duo.getObjectByName('apparition')||attachFace(duo,'brute',low);
  twin.position.set(.92,2.36,.17);twin.scale.set(-1.03,1,1);
  duo.children[2].visible=false;duo.children[3].visible=false;
 }
 return {head,face,twin,kind,mask,low,front:[head.getObjectByName('hairFrontL'),head.getObjectByName('hairFrontR')]}
}
function moveFaces(){
 const t=game.elapsed;
 for(const g of challenge.ghosts){
  if(!g.obj||g.dead||!g.obj.visible)continue;
  let kind=g.bossKindId&&g.isBoss?g.bossKindId:g.kind;
  let rig=g.obj.faceRig;
  const masks=['normal','swift','brute','tough','screamer','still'];
  const mask=kind==='god'?'god':masks[(masks.indexOf(kind)+(g.kindDef?.form||0))%6];
  if(!rig||rig.kind!==kind||rig.mask!==mask){
    if(rig?.shadow)rig.head.remove(rig.shadow);
    rig=g.obj.faceRig=dressFace(g.obj,kind,g.renderKind==='lod',mask)
  }
  if(!rig)continue;
  if(g.distNow>24&&!g.variant&&!rig.shadow&&((game.frameNo+g.index)%3))continue;
  if(g===challenge.mainGhost&&g.distNow<5.6&&!g.approachVoice&&game.mode==='playing'){
   g.approachVoice=true;playSfx('ghostvoice',.46,relPan(g.x,g.z),.84)
  }
  let {face,head,twin,front}=rig;
  if(kind==='god'){face.visible=false;
    if(front[0])front[0].visible=false;
    if(front[1])front[1].visible=false;continue;}
  const q=t+g.index*10.17;
  const draped=kind==='normal'||kind==='still'||kind==='god';
  for(let j=0;j<2;j++)if(front[j]){
   const o=front[j],side=j?1:-1;
   o.visible=draped;
   if(draped){
     o.position.x=side*(.093+.013*Math.sin(q*1.3+j));
     o.position.z=.084;
     o.rotation.set(.025,side*.36,side*.045+.025*Math.sin(q*1.1+j));
     o.scale.set(1.04,.96,1.03)
   }
  }
  if(!rig.shadow&&g.variant){
   rig.shadow=new THREE.Mesh(face.geometry,face.material);
   head.add(rig.shadow)
  }
  if(rig.shadow)rig.shadow.visible=!!g.variant;
  if(g.variant){
   let h=rig.shadow;h.geometry=face.geometry;h.material=face.material;
   const echo=g.variant==='echo';h.scale.setScalar(echo?.76:.55);
   h.position.set(echo?-.31:.305,echo?-.23:.17,.03);
   h.rotation.set(.1,echo?-.31:.4,(echo?Math.PI:-.72)+.13*Math.sin(t*3))
  }
  let ready=g.atkPhase===1||!!g.casting,near=g.distNow<12;
  let roll=0,pitch=0,turn=0,sx=1,sy=1;
  if(kind==='normal'){
    const snap=Math.tanh(6*Math.sin(q*.83));
    roll=near?.17*snap:.07*Math.sin(q*.72);pitch=near?-.08:.18;
    if(ready){roll=-.52;sy=1.25}
  }
  if(kind==='swift'){roll=Math.PI+.13*Math.sin(q*9);pitch=-1.39;sx=1.12;sy=1.37}
  if(kind==='still'){roll=.35+.47*Math.tanh(6*Math.sin(q*1.24));pitch=.08;sx=1.18}
  if(kind==='brute'){
    turn=-.19+.11*Math.sin(q*1.8);pitch=-.21;sy=1.15;
    if(twin)twin.rotation.set(-.29,-.32+.31*Math.sin(q*2.7),-.36+.16*Math.sin(q*2))
  }
  if(kind==='tough'){sx=1.68;sy=.84;pitch=.12;roll=.042*Math.sin(q*2)}
  if(kind==='screamer'){sx=1.18;sy=1.18+(ready?.14:0);roll=.09*Math.sin(q*4)}
  if(kind==='swift'||kind==='screamer'){
   head.rotation.x=-g.obj.rotation.x+Math.atan2(kind==='swift'?-.98:-.32,Math.max(1,g.distNow));
   pitch=0
  }
  if(g.atGate&&challenge.areaIndex===0){
    head.rotation.y=1.26*Math.sin(Math.PI*clamp((game.elapsed-.5)/1.63,0,1));
    roll=-.48*clamp((game.elapsed-.62)*3,0,1)
  }else if(near||ready){
   let dir=Math.atan2(player.x-g.x,player.z-g.z)-g.obj.rotation.y;
   head.rotation.y=clamp(Math.atan2(Math.sin(dir),Math.cos(dir)),-1.15,1.15)
  }
  const form=g.kindDef?.form||0;
  if(form===1)roll+=.55;
  if(form===2){turn+=.34;sy*=1.14}
  if(form===3){pitch-=.24;sx*=1.17}
  if(form===4)roll+=Math.PI;
  face.rotation.set(pitch,turn,roll,'YXZ');let swell=kind==='tough'?1.04:kind==='screamer'?1.19:kind==='normal'?1.02:1.13;
  face.scale.set(sx*swell,sy*swell*(softwareGL&&ready?1.11:1),1.14);
  if(face.morphTargetInfluences?.length)face.morphTargetInfluences[0]=ready?1:.12+.12*Math.sin(q*3);
 }
}
function wetAsphalt(){
 let t=pbrTex('wet','diff',2,12);
 const m=new THREE.MeshStandardMaterial({map:t,color:0x98abba,metalness:.08,roughness:.48,bumpMap:t,bumpScale:.015});
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 streetPos;\n'+s.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nstreetPos=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader='varying vec3 streetPos;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 rd=streetPos-cameraPosition;
  vec2 shine=streetPos.xz+rd.xz*5.48/max(.25,-rd.y);
  float grit=texture2D(map,vMapUv*vec2(1.2,2.85)).r;
  float wet=smoothstep(.018,.23,grit+.45*diffuseColor.g);
  shine+=vec2(.37,3.7)*(wet-.4);
  float row=abs(mod(shine.y+158.,8.)-4.);
  float cold=(1.-smoothstep(1.34,2.02,abs(shine.x)))*exp(-row*1.7);
  vec2 redPos=streetPos.xz+rd.xz*2.64/max(.25,-rd.y);
  float redD=abs(abs(redPos.x)-5.35)+.26*abs(mod(redPos.y+161.92+wet*3.,8.)-4.);
  outgoingLight+=wet*(vec3(.33,.75,.9)*cold+vec3(1.,.048,.009)*exp(-redD*2.9)) + diffuseColor.rgb*.25;
  #include <opaque_fragment>`);
 };
 return m
}
// Local coordinates: the player enters looking along +Z, so the rear faces -Z.
function inunakiProps(M,hazard){
 const steel=pbrMat('rusty_metal_02',0x6e6e67,.8,0,1,1);
 const tar=new THREE.MeshLambertMaterial({color:0x111821});
 const lamp=new THREE.MeshBasicMaterial({color:0xff3620});
 const enamel=new THREE.MeshLambertMaterial({color:0x838481});
 const art=['rear','sliding','closed','prayers'].map((k,i)=>new THREE.MeshBasicMaterial({
   map:pbrTex('inu_'+k,'diff',1,1),color:[0xa6bbc0,0x899da6,0xddd4b1,0xa6b6bd][i]
 }));
 function panel(i,w,h,x,y,z,a=Math.PI){
   const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),art[i]);
   o.position.set(x,y,z);o.rotation.y=a;W.group.add(o)
 }
 const x=3.78,z=-142.5;
 B(1.91,1.77,4.18,x,z,enamel,{y:1.29});
 B(1.96,.1,4.21,x,z,steel,{y:2.18,collide:false});
 panel(0,1.91,1.76,x,1.29,z-2.099);
 panel(0,1.91,1.76,x,1.29,z+2.099,0);
 for(let s of [-1,1]){
  B(1.98,.17,.16,x,z+s*2.12,steel,{y:.47,collide:false});
  for(let d of [-1,1]){
   panel(1,2.08,1.72,x+s*.963,1.29,z+d*1.045,s*Math.PI/2);
   CYL(.36,.36,.26,x+s*.87,z+d*1.31,tar,{y:.39,rz:Math.PI/2,seg:18,collide:false});
   CYL(.193,.193,.275,x+s*.878,z+d*1.31,steel,{y:.39,rz:Math.PI/2,seg:14,collide:false});
  }
  B(.09,.05,4.29,x+s*.78,z,steel,{y:2.28,collide:false});
  B(.18,.065,.04,x+s*.77,z-2.112,lamp,{y:.73,collide:false});
 }
 for(let side of [-1,1]){
  const X=side*3.64,Z=side<0?-136:-127;
  B(2.73,.84,.16,X,Z,steel,{y:1.02});
  panel(2,2.72,.83,X,1.02,Z-.09);panel(2,2.72,.83,X,1.02,Z+.09,0);
  for(let k of [-1,1]){
   B(.11,1.54,.14,X+k*1.19,Z,steel,{});
   B(.42,.08,.91,X+k*1.19,Z,tar,{collide:false});
   B(.11,.18,.13,X+k*1.19,Z,lamp,{y:1.58,collide:false})
  }
  for(let k of [0,1,2]){
   const xx=X+k*.42*side,zz=Z-1.05-k*.95;
   B(.44,.06,.44,xx,zz,tar,{collide:false});
   CYL(.049,.186,.71,xx,zz,steel,{y:.41,collide:false});
   CYL(.082,.102,.113,xx,zz,lamp,{y:.54,collide:false})
  }
  // The innermost walls mark the boss chamber.
  for(let zz of [-114,-106])for(let d of [-1,1]){
   panel(3,3.87,4.25,side*5.78,2.31,zz+d*1.95,-side*Math.PI/2)
  }
  for(let j=0;j<8;j++){
   const xx=side*(4.93+.31*Math.sin(j*4)),zz=-119+1.1*j,ht=.3+.17*Math.sin(j*3.5);
   CYL(.065,.07,ht,xx,zz,enamel,{y:.04+ht/2,collide:false,seg:7});
   CYL(.004,.041,.124,xx,zz,lamp,{y:ht+.1,collide:false,seg:5})
  }
 }
 // Broken catwalk, exposed cable trays and warning signs above the altar.
 for(let zz of [-124,-108]){
  B(11.6,.34,.48,0,zz,steel,{y:4.15});
  B(3.15,.95,.15,0,zz,hazard,{y:3.82});
  panel(2,3.06,.88,0,3.82,zz-.083)
 }
}
function tunnelWorks(M){
 const ox=new THREE.MeshLambertMaterial({color:0x503428}),rubber=new THREE.MeshLambertMaterial({color:0x101516}),ceramic=new THREE.MeshLambertMaterial({color:0xcebe92}),brass=new THREE.MeshLambertMaterial({color:0x866036});
 const hazard=new THREE.MeshBasicMaterial({map:canvasTex(256,256,c=>{
  c.fillStyle='#151a19';c.fillRect(0,0,512,512);
  c.fillStyle='#ba823a';for(let i=-256;i<256;i+=128){c.beginPath();c.moveTo(i,0);c.lineTo(i+56,0);c.lineTo(i+312,256);c.lineTo(i+256,256);c.fill()}
  for(let n=0;n<3600;n++){c.fillStyle='rgba(10,15,14,.32)';c.fillRect(Math.random()*256,Math.random()*256,Math.random()*7,2)}
 },1,2)});
 inunakiProps(M,hazard);
 function cable(points,r,mat,z){
  let g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a))),16,r,6,false);
  let o=new THREE.Mesh(g,mat);o.position.z=z;W.group.add(o)
 }
 for(let j=0;j<9;j++){
  let z=-154+j*8;
  for(let side of [-1,1]){
   if(j%3!==1){
    for(let k=0;k<2;k++)cable([[-3.96,3.54,0],[-2.9,4.34,0],[0,5.23,0],[2.9,4.34,0],[3.96,3.54,0]].map(([x,y])=>[side*(x*.005+5.65-k*.09),3.6+.15*k-.13*(y-3.5),x]),.045,rubber,z)
   }
   B(.125,1.08,.88,side*5.595,z-3.92,hazard,{y:.76,collide:false});
   for(let y of [1.38,3.31,4.16])B(.21,.055,.96,side*5.57,z-3.92,ox,{y,collide:false});
   if(j%3===1)for(let a of [-1,1])B(.33,2.5,.21,side*5.75,z+a*2.55,hazard,{y:1.25,collide:false});
  }
  cable([[-5.66,3.87,0],[-4.72,4.83,0],[-3.26,5.29,0],[0,5.54,0],[3.26,5.29,0],[4.72,4.83,0],[5.66,3.87,0]],.115,ox,z-3.92);
  if(j%3===2||j===1){
   let dip=j===1?1.05:1.53;
   cable([[-5.56,4.37,0],[-2.7,4.37-dip*.76,.15],[0,4.37-dip,.23],[2.7,4.37-dip*.76,.1],[5.56,4.37,0]],.039,brass,z);
   for(let n=-6;n<=6;n++){
    let x=n*.84,y=4.37-dip*(1-(x/5.56)**2);
    for(let k=0;k<3;k++)B(.157,.23,.018,x+.045*(k%2),z+.21,ceramic,{y:y-k*.165-.085,rz:(k%2?-.6:.44)+.2*Math.sin(n),ry:.46*Math.cos(n),collide:false});
   }
  }
  if(j%2)cable([[-4.5,5,0],[-4.3,4.58,1],[-3.6,4.18,4],[-3.9,4.24,6],[-4.5,5,8]],.034,rubber,z-4);
 }
}

function lockWide(){layout()}
function expose(g,seconds){
 g.exposed=Math.max(g.exposed||0,game.elapsed+seconds);
 g.burst=null;
}
// Local to a fight. Casts queue up FIFO, one at a time.
const enemyArts={
 boost:{stage:2,delay:1.2,r:2.2,color:0x84c6ff,label:'強化　発動前に倒す'},
 wave:{stage:2,delay:1.05,r:2.45,color:0x58eaff,label:'衝撃波　横にかわす'},
 spikes:{stage:4,delay:1.55,r:3.35,color:0xff3761,label:'地棘　赤い陣から出る'},
 call:{stage:5,delay:1.65,r:1.3,color:0xc688ff,label:'増援　紫の門から離れる'},
 bind:{stage:7,delay:1.35,r:1.4,color:0x80ffce,label:'金縛り　緑の光線から外れる'},
 /* normal family signature: a telegraphed circle; anyone
    still inside when it fires is rooted for 2s (player and
    shikigami, no damage). Shares the hunt.bindReady
    global gate (12s after a root lands) with the bind
    line so roots cannot chain. */
 kanashibari:{stage:2,delay:1.5,r:4.2,color:0x9fd8ff,label:'金縛り　円から出る'},
 /* screamer family signature: a cry every enemy in the
    current area hears. For 5s they all know where the
    player is and come straight at them (boss included);
    when it ends, anyone who cannot actually see or hear
    the player drops back to random wandering. A 12s
    global gate stops several screamers chaining it. */
 gather:{stage:3,delay:1.2,r:2.6,color:0xc688ff,label:'呼び声　全ての敵が寄ってくる'},
 meteor:{stage:8,delay:2.1,r:5.2,color:0xff922b,label:'隕石　防御不可・橙の円から出る'},
 /* still family signature: the meteor mechanism (same
    radius, telegraph and 1.55x power, defence ignored)
    with a ghostly look instead of a falling rock. A pale
    circle is telegraphed; when it fires, countless hands
    burst from the ground inside it and drag at whoever is
    still standing there. */
 gravehand:{stage:3,delay:2.1,r:5.2,color:0x9fb0c4,label:'引きずり込み　防御不可・円から出る',mul:1.55},
 /* god arts: range is fixed per art, never scaled by
    rank; power rides on atkValue (species x enemy level)
    times mul, well past ordinary arts (1.0, meteor 1.55) */
 godcall:{delay:2.4,r:7,color:0xc688ff,label:'有象無象召喚　神の周囲から離れる',mul:0},
 godflame:{delay:2.2,r:4,color:0xff5a1f,label:'天の怒り　炎の帯から横に出る',mul:2.2},
 godmagma:{delay:2.4,r:3.2,color:0xff7a1a,label:'マグマ噴出　輪から出る',mul:2.6},
 godlight:{delay:2.6,r:5,color:0xfff2c0,label:'原初の光　光の円から出る',mul:3.2}
};
/* A god does not own one signature art: every cast draws
   at random from this pool (normal beam attack unchanged).
   There is no limit on how many times a god may summon
   and no ceiling on summoned bodies alive at once; the
   summon art is always in the draw. Summoned bodies
   never respawn (see respawnChallengeGhost), so arena
   population cannot grow permanently. */
const GOD_ARTS=[['godcall','有象無象召喚'],['godflame','天の怒り'],
 ['godmagma','マグマ噴出'],['godlight','原初の光']];
function godArtSpec(g){
 let pool=GOD_ARTS.slice();
 if(pool.length>1)pool=pool.filter(([k])=>k!==g.lastGodArt);
 let pick;
 if(g.isBoss){
   /* a god boss reads the field like any boss: a dense
      shikigami crowd draws the area arts, a hero in
      close draws the single-target light */
   const sit=bossArtSituation(g);
   pick=weightedPick(pool,([k])=>bossArtWeight(g,
     {art:k,pattern:'god'},sit));
 }else pick=pool[Math.floor(Math.random()*pool.length)];
 const [art,skill]=pick;
 return {id:'god-'+art,family:'god',art,skill,pattern:'god',
   stage:1,unlock:1};
}
/* How the boss reads the field before choosing an art.
   near counts living shikigami within 12m of the boss
   (capped scan: past 24 the exact number no longer
   changes the choice); nearest is the closest one, the
   aim point when the crowd, not the hero, is the
   problem. playerD is the boss-to-hero distance. */
function bossArtSituation(g){
 let near=0,nearest=null,nd=16;
 for(const sh of _shikiList){
   if(sh.gone||sh.hp<=0)continue;
   const d=Math.hypot(sh.x-g.x,sh.z-g.z);
   if(d<=12&&near<24)near++;
   if(d<nd){nd=d;nearest=sh}
   if(near>=24&&nd<=3)break;
 }
 return {near,nearest,nd,playerD:g.distNow};
}
function countShikiNear(g,r,cap){
 let n=0;
 for(const sh of _shikiList){
   if(sh.gone||sh.hp<=0)continue;
   if(Math.hypot(sh.x-g.x,sh.z-g.z)<=r&&++n>=cap)break;
 }
 return n;
}
/* Situation weights for the boss's art draw. The old
   draw was uniform over the whole pool, so with a
   shikigami army around her the boss still picked
   single-target and utility arts as often as area
   arts, and the 4.2s flame (her ordinary ranged
   attack) was all that showed. Now: a dense crowd
   pulls hard toward area arts, a hero in close pulls
   toward single-target arts, and call/gather fade
   when the crowd is already here. */
function bossArtWeight(g,spec,sit){
 const key=spec.art,pat=spec.pattern;
 const area=key==='wave'||key==='spikes'||key==='meteor'||
   key==='gravehand'||key==='kanashibari'||
   key==='godflame'||key==='godmagma'||
   pat==='fan'||pat==='ring'||pat==='row'||pat==='cross'||
   pat==='giant'||pat==='repeat'||pat==='pair'||pat==='fork';
 const single=key==='bind'||key==='godlight'||pat==='single';
 let w=1;
 if(area)w*=1+sit.near*0.45;
 if(key==='godcall')w*=1+sit.near*0.2;
 if(single)w*=sit.playerD<=12?4:sit.playerD<=20?2:0.7;
 if(key==='gather'||key==='call')w*=sit.near>=6?0.35:1.2;
 if(area&&sit.playerD<=9&&sit.near<3)w*=0.6;
 return w;
}
function weightedPick(list,weightOf){
 let total=0;
 const weights=list.map(item=>{
   const w=Math.max(0.01,weightOf(item));total+=w;return w});
 let roll=Math.random()*total;
 for(let i=0;i<list.length;i++){
   roll-=weights[i];
   if(roll<=0)return list[i];
 }
 return list[list.length-1];
}
function artChoices(g,n){
 const list=g.isBoss?HuntRules.enemies.filter(p=>p.rank===HuntRules.cycleRank(challenge.bossCycle)&&!p.arenaOnly):[g.profile];
 let pool=list.filter(p=>p&&p.stage<=n&&p.unlock<=n&&
   ((p.art!=='bind'&&p.art!=='kanashibari')||game.elapsed>=(hunt.bindReady||0))&&
   (p.art!=='gather'||game.elapsed>=(hunt.gatherReady||0))&&
   (p.art!=='boost'||!g.isBoss)&&
   (p.art!=='call'||(challenge.areaIndex!==6&&(hunt.calls||0)<6&&
    !challenge.ghosts.some(e=>e.reinforcement&&!e.dead))));
 if(pool.length>1)pool=pool.filter(p=>p.id!==g.lastArt);
 /* the boss also avoids repeating the same art key
    through a different species profile, when the
    pool still offers an alternative */
 if(g.isBoss&&pool.length>1&&g.lastArtKey){
   const varied=pool.filter(p=>p.art!==g.lastArtKey);
   if(varied.length)pool=varied;
 }
 return pool
}
function portalPoint(){
 const dir=camYawNow();
 for(const off of [.55,-.55,0,1,-1,1.45,-1.45]){
   const x=player.x-7*Math.sin(dir+off),z=player.z-7*Math.cos(dir+off);
   if(areaAtPos(x,z)===challenge.areaIndex&&!pointBlocked(x,z,1,true)&&isReachableGround(x,z)&&
     hasLOS(player.x,player.z,x,z)&&!challenge.ghosts.some(g=>!g.dead&&Math.hypot(g.x-x,g.z-z)<2))return {x,z};
 }
}
function callReinforcement(a){
 const {x,z}=a;
 if(Math.hypot(x-player.x,z-player.z)<3||pointBlocked(x,z,.6,true))return;
 const base=hunt.seeds.find(g=>g.areaIdx===challenge.areaIndex&&!g.isBoss);
 if(!base)return;
 const e={...base,x,z,homeX:x,homeZ:z,tx:player.x,tz:player.z,lastX:player.x,lastZ:player.z,
  stuckX:x,stuckZ:z,ry:Math.atan2(player.x-x,player.z-z),renderSlot:null,renderKind:null,
  obj:null,parts:null,teleSlot:null,atGate:false,dead:false,reinforcement:true,
  index:hunt.world.length,distNow:Math.hypot(player.x-x,player.z-z)};
 e.profile=null;applyKindToGhost(e,a.spec.pattern,true);
 e.atkCdT=1.6;e.staggerT=.85;e.state='chase';e.awareness=1;e.lastAgo=0;
 hunt.world.push(e);challenge.ghosts.push(e);game.ghostCount=challenge.ghosts.length;
 hunt.calls=(hunt.calls||0)+1;
 assignChallengeRender(true);sndScreamCall(e,e.distNow);
}
function godSummon(a){
 const g=a.g;
 const base=hunt.seeds.find(e=>e.areaIdx===challenge.areaIndex&&!e.isBoss);
 if(!base)return;
 const fams=['normal','swift','brute','tough','screamer','still'];
 let made=0;
 for(let i=0;i<10;i++){
   let spot=null;
   for(let t=0;t<24&&!spot;t++){
     const ang=i/10*Math.PI*2+rand(-.25,.25),rad=rand(7,13);
     const x=g.x+Math.cos(ang)*rad,z=g.z+Math.sin(ang)*rad;
     if(areaAtPos(x,z)!==challenge.areaIndex||
       pointBlocked(x,z,.6,true)||!isReachableGround(x,z))continue;
     if(Math.hypot(x-player.x,z-player.z)<3)continue;
     spot={x,z};
   }
   if(!spot)continue;
   const e={...base,x:spot.x,z:spot.z,homeX:spot.x,homeZ:spot.z,
    tx:player.x,tz:player.z,lastX:spot.x,lastZ:spot.z,
    stuckX:spot.x,stuckZ:spot.z,
    ry:Math.atan2(player.x-spot.x,player.z-spot.z),
    renderSlot:null,renderKind:null,obj:null,parts:null,
    teleSlot:null,atGate:false,dead:false,reinforcement:true,
    godSummon:true,summoner:g,index:hunt.world.length,
    distNow:Math.hypot(player.x-spot.x,player.z-spot.z)};
   /* non-god family at the arena's shared enemy level:
      applyKindToGhost reads arenaFactor, so the summoned
      level is exactly the god's enemy level */
   e.profile=null;
   applyKindToGhost(e,fams[Math.floor(Math.random()*fams.length)],true);
   e.atkCdT=1.6;e.staggerT=.85;e.state='chase';e.awareness=1;e.lastAgo=0;
   hunt.world.push(e);challenge.ghosts.push(e);made++;
   spawnHitBurst(spot.x,1,spot.z,14);
 }
 game.ghostCount=challenge.ghosts.length;
 if(made){assignChallengeRender(true);sndScreamCall(g,g.distNow)}
}
function artVisual(a){
 const root=new THREE.Group(),color=a.def.color;
 function part(geo,tint,alpha){
   const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:alpha,depthWrite:false,side:THREE.DoubleSide}));
   root.add(m);return m;
 }
 const r=a.def.r;
 root.position.set(a.x,groundHeightAt(a.x,a.z)+.11,a.z);
 if(a.line){
   root.rotation.y=Math.atan2(a.dx,a.dz);
   const strip=part(new THREE.PlaneGeometry(2*r,a.len),color,.16);
   strip.rotation.x=-Math.PI/2;strip.position.z=a.len/2;
   for(const side of [-1,1]){
     const edge=part(new THREE.BoxGeometry(.05,.05,a.len),color,.86);
     edge.position.set(side*r,0,a.len/2);
   }
   a.front=part(new THREE.BoxGeometry(2*r,.08,.17),0xffffff,.86);
   if(a.key==='wave'||a.key==='godflame'){
     const big=a.key==='godflame';
     for(let i=-6;i<=6;i++){
       let shard=part(new THREE.ConeGeometry(big?.55:.19,
         (big?3.2:.42)+(big?1.6:.38)*Math.cos(i*.4),5),
         big?(i%2?0xffa02e:color):color,.85);
       shard.position.set(i*r/6,big?1.4:.18,-.42*(i/6)**2);
       shard.rotation.x=-.54;
       a.front.add(shard);
     }
   }
 }else{
   const disc=part(new THREE.CircleGeometry(r,48),color,.16);
   disc.rotation.x=-Math.PI/2;
   for(const scale of [.94,1]){
     const ring=part(new THREE.RingGeometry(r*scale-.046,r*scale,56),color,.98);ring.rotation.x=-Math.PI/2;
   }
   a.timer=part(new THREE.RingGeometry(.956,1,44),0xfff0c2,.88);a.timer.rotation.x=-Math.PI/2;
   if(a.key==='meteor'){
     a.rock=part(new THREE.IcosahedronGeometry(.86,1),0x421912,1);
     const crust=part(new THREE.IcosahedronGeometry(.89,1),color,.95);crust.material.wireframe=true;a.rock.add(crust);
     const trail=part(new THREE.ConeGeometry(.85,4,9),color,.55);trail.position.y=2;a.rock.add(trail);
   }else if(a.key==='boost'){
     const halo=part(new THREE.TorusGeometry(1.3,.05,6,32),color,.8);halo.rotation.x=Math.PI/2;halo.position.y=1.2;
   }else if(a.key==='call'||a.key==='godcall'){
     const big=a.key==='godcall';
     a.portal=part(new THREE.TorusGeometry(big?3.2:1,big?.16:.07,8,36),color,.95);
     a.portal.position.y=big?3.4:1.25;a.portal.rotation.y=camYawNow();a.portal.scale.y=1.28;
     const veil=part(new THREE.CircleGeometry(big?3.2:1,32),0x300842,.72);a.portal.add(veil);
   }else if(a.key==='gather'){
     for(const [rr,yy] of [[1.3,1.2],[2.1,1.7],[2.9,2.2]]){
       const halo=part(new THREE.TorusGeometry(rr,.045,6,40),color,.8);
       halo.rotation.x=Math.PI/2;halo.position.y=yy;
     }
   }else if(a.key==='kanashibari'){
     /* pale bars standing on the rim: a cage about to close,
        not spikes about to erupt */
     for(let i=0;i<10;i++){
       const t=i*Math.PI/5;
       const bar=part(new THREE.BoxGeometry(.055,1.7,.055),color,.72);
       bar.position.set(r*Math.cos(t),.85,r*Math.sin(t));
     }
     const halo=part(new THREE.TorusGeometry(r,.035,6,48),color,.85);
     halo.rotation.x=Math.PI/2;halo.position.y=1.7;
   }else if(a.key==='gravehand'){
     /* dark soil inside the pale ring, then the hands:
        instanced forearms / palms / fingers, three draw
        calls per circle however many hands there are */
     const soil=part(new THREE.CircleGeometry(r*.94,40),0x14100e,.5);
     soil.rotation.x=-Math.PI/2;soil.position.y=.015;
     const count=Math.max(7,Math.round(r*2.6));
     const skin=new THREE.MeshStandardMaterial({color:0xc9beb0,
       roughness:.9,metalness:0,emissive:0x141a22});
     const armGeo=new THREE.CylinderGeometry(.085,.15,1.55,7);
     armGeo.translate(0,.775,0);
     const palmGeo=new THREE.SphereGeometry(.17,10,8);
     const fingerGeo=new THREE.CylinderGeometry(.026,.046,.42,5);
     fingerGeo.translate(0,.21,0);
     const arms=new THREE.InstancedMesh(armGeo,skin,count);
     const palms=new THREE.InstancedMesh(palmGeo,skin,count);
     const fingers=new THREE.InstancedMesh(fingerGeo,skin,count*5);
     const list=[];
     for(let i=0;i<count;i++){
       let x=0,z=0;
       for(let t=0;t<24;t++){
         const ang=Math.random()*Math.PI*2,
           rad=r*.86*Math.sqrt(Math.random());
         x=rad*Math.cos(ang);z=rad*Math.sin(ang);
         if(list.every(h=>Math.hypot(h.x-x,h.z-z)>.95))break;
       }
       list.push({x,z,yaw:Math.random()*Math.PI*2,
         tilt:rand(.05,.3),scale:rand(.75,1.08),
         delay:rand(0,.13)});
     }
     for(const m of [arms,palms,fingers]){
       m.frustumCulled=false;m.visible=false;root.add(m);
     }
     a.hands={arms,palms,fingers,list};
     animateGraveHands(a,-1);
   }else if(a.key==='godlight'){
     a.pillar=part(new THREE.CylinderGeometry(r*.55,r*.72,30,24,1,true),color,.12);
     a.pillar.position.y=15;
     const core=part(new THREE.CylinderGeometry(r*.24,r*.34,30,18,1,true),0xffffff,.18);
     core.position.y=15;a.pillar.add(core);
   }else{
     a.spines=[];
     for(let i=0;i<13;i++){
       const t=i*Math.PI/6;
       const tooth=part(new THREE.ConeGeometry(.22,1,5),i%2?color:0xffd4c1,.95);
       tooth.position.set(i?.78*r*Math.cos(t):0,0,i?.78*r*Math.sin(t):0);
       tooth.rotation.z=.18*Math.sin(i);a.spines.push(tooth);
     }
     const star=part(new THREE.RingGeometry(.79*r,.82*r,3),color,.88);star.rotation.x=-Math.PI/2;
     const other=star.clone();other.rotation.z=Math.PI;root.add(other);
   }
 }
 scene.add(root);return root;
}
function animateGraveHands(a,live){
 const h=a.hands;if(!h)return;
 const vis=live>=-.02;
 h.arms.visible=h.palms.visible=h.fingers.visible=vis;
 if(!vis)return;
 const dummy=animateGraveHands._d||
   (animateGraveHands._d=new THREE.Object3D());
 const handM=animateGraveHands._h||
   (animateGraveHands._h=new THREE.Matrix4());
 const local=animateGraveHands._l||
   (animateGraveHands._l=new THREE.Matrix4());
 const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
 const fingerLen=[.78,.95,1.05,.92,.7];
 h.list.forEach((hd,i)=>{
   const t=live-hd.delay;
   const rise=smooth(t/.38),sink=smooth((t-.58)/.34);
   const up=rise*(1-sink);
   const curl=smooth((t-.3)/.3)*(1-sink*.5);
   dummy.position.set(hd.x,-2.15*hd.scale*(1-up)-.05,hd.z);
   dummy.rotation.set(hd.tilt*Math.cos(hd.yaw),hd.yaw,
     hd.tilt*Math.sin(hd.yaw));
   dummy.scale.setScalar(hd.scale);
   dummy.updateMatrix();handM.copy(dummy.matrix);
   h.arms.setMatrixAt(i,handM);
   dummy.position.set(0,1.52,0);
   dummy.rotation.set(-.25*curl,0,0);
   dummy.scale.set(1,1.3,.55);dummy.updateMatrix();
   local.multiplyMatrices(handM,dummy.matrix);
   h.palms.setMatrixAt(i,local);
   for(let f=0;f<5;f++){
     dummy.position.set((f-2)*.085,1.66,0);
     dummy.rotation.set(-(.15+.95*curl),0,
       (f-2)*.34*(1-.35*curl));
     dummy.scale.set(1,fingerLen[f],1);dummy.updateMatrix();
     local.multiplyMatrices(handM,dummy.matrix);
     h.fingers.setMatrixAt(i*5+f,local);
   }
 });
 h.arms.instanceMatrix.needsUpdate=true;
 h.palms.instanceMatrix.needsUpdate=true;
 h.fingers.instanceMatrix.needsUpdate=true;
}
/* Enemy arts run through a FIFO queue keyed by the
   main target: every individual may request a cast
   once its own 10s cooldown is up, and requests line
   up in the order they were made. Against any one
   target -- the hero or a single shikigami, treated
   equally -- at most one art is in progress at a
   time, counted from the start of the chant: the next
   caster aiming at that same body only begins
   chanting once the previous art has finished. Arts
   aimed at different bodies may chant in parallel.
   Area arts are queued by their main target even
   though the blast may catch bystanders. On top of
   the per-target rule, at most ten non-boss arts
   may be in progress across the whole screen at
   once, counted from chant to finish; further
   requests wait in line even when aimed at other
   bodies. The boss is outside this queue and the
   ten-art cap alike: it may chant while minion arts
   are in progress, its art never blocks a minion
   art aimed at the same body, and it does not use
   up one of the ten slots. A queued request is
   dropped if its caster dies or leaves the area,
   or its target shikigami falls, before its turn. */
const ART_COOLDOWN=10;
const ART_MAX_PARALLEL=10;
function isCastingArt(g){return !!hunt?.arts?.some(a=>a.g===g)}
function eraseOneArt(a){
 a.g.casting=false;
 const geos=new Set(),mats=new Set();
 for(const part of a.parts){scene.remove(part.root);part.root.traverse(m=>{if(m.geometry)geos.add(m.geometry);if(m.material)mats.add(m.material);if(m.isInstancedMesh&&m.dispose)m.dispose()});}
 geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());
 if(hunt?.arts)hunt.arts=hunt.arts.filter(x=>x!==a);
}
function eraseArt(){
 if(!hunt)return;
 for(const a of [...(hunt.arts||[])])eraseOneArt(a);
 hunt.arts=[];hunt.artQueue=[];
}
function inArt(a,p){
 const x=p.x-a.x,z=p.z-a.z,r=a.def.r;
 if(!a.line)return x*x+z*z<=r*r;
 const along=x*a.dx+z*a.dz;
 return along>=a.last-.35&&along<=a.to+.35&&Math.abs(x*a.dz-z*a.dx)<=r;
}
function resolveArt(a){
 const {key,g}=a;
 if(key==='call'){callReinforcement(a);return}
 if(key==='gather'){
   hunt.gatherReady=game.elapsed+12;
   for(const e of challenge.ghosts){
     if(e.dead)continue;
     e.lureUntil=game.elapsed+5;
     e.awareness=1;e.state='chase';
     e.lastX=player.x;e.lastZ=player.z;
     e.lastAgo=0;e.clueAgo=0;e.flankT=0;
     e.searchBuilt=false;e.searchQueue=null;
     e.path=null;e.pathDone=false;e.repathT=0;
   }
   if(typeof sndScreamCall==='function')
     sndScreamCall(g,dist2d(g.x,g.z,player.x,player.z));
   spawnHitBurst(g.x,1.6,g.z,26);
   return
 }
 if(key==='godcall'){godSummon(a);return}
 if(key==='boost'){
   const effect=a.spec.pattern;
   for(const e of challenge.ghosts){
     if(e.dead||e.isBoss||Math.hypot(e.x-g.x,e.z-g.z)>9)continue;
     if(e!==g&&effect!=='rally')continue;
     /* no enemy healing arts: boost is armor/haste only */
     if(effect==='armor')e.armorUntil=game.elapsed+10;
     else if(effect==='speed'||effect==='rally')e.hasteUntil=game.elapsed+3;
     else continue;
     spawnHitBurst(e.x,1.5,e.z,6);
   }
   return
 }
 const within=p=>!a.touched.has(p)&&inArt(a,p)&&hasLOS(a.x,a.z,p.x,p.z);
 if(key==='kanashibari'){
   /* one cast may root through several circles; the shared
      touched set carries the cast sentinel so the 12s global
      gate this cast sets does not block its own later parts */
   const canRoot=a.touched.has('rootCast')||
     game.elapsed>=(hunt.bindReady||0);
   if(canRoot){
     let rooted=false;
     if(within(player)&&!(challenge.invulnT>0)&&!(game.grace>0)){
       a.touched.add(player);
       hunt.rootUntil=Math.max(hunt.rootUntil||0,game.elapsed+2);
       rooted=true;
     }
     for(let i=_shikiList.length-1;i>=0;i--){
       const sh=_shikiList[i];
       if(!sh.gone&&sh.hp>0&&within(sh)){
         a.touched.add(sh);
         sh.rootUntil=Math.max(sh.rootUntil||0,game.elapsed+2);
         rooted=true;
       }
     }
     if(rooted){
       a.touched.add('rootCast');
       hunt.bindReady=game.elapsed+12;
       sndAtkBeam(g,g.distNow);
     }
   }
   return;
 }
 if(within(player)){
   a.touched.add(player);
   if(key==='bind'){
     if(!(challenge.invulnT>0)&&!(game.grace>0)&&game.elapsed>=(hunt.bindReady||0)){
       hunt.rootUntil=game.elapsed+.7;hunt.bindReady=game.elapsed+12;
       sndAtkBeam(g,g.distNow);
     }
   }else challengeDamagePlayer(g,key,a.def.mul||(key==='meteor'?1.55:1),a.spec.skill);
 }
 if(key!=='bind')for(let i=_shikiList.length-1;i>=0;i--){
   const sh=_shikiList[i];
   if(!sh.gone&&sh.hp>0&&within(sh)){
     a.touched.add(sh);damageShikigami(sh,g.atkValue*(a.def.mul||(key==='meteor'?1.55:1)),key);
   }
 }
}
function artParts(g,spec,tgt=player){
 const key=spec.art,base=enemyArts[key],pattern=spec.pattern;
 if(pattern==='god'){
   /* fixed range per art, whatever the god's rank */
   const parts=[],touched=new Set();
   const aim=tgt===g?player:tgt;
   const angle=Math.atan2(aim.x-g.x,aim.z-g.z);
   const clampArena=(x,z)=>{
     if(challenge.areaIndex!==ARENA_INDEX)return {x,z};
     const r=Math.hypot(x,z);
     return r>58?{x:x/r*58,z:z/r*58}:{x,z};
   };
   const mk=(x,z,line,len,wait=0)=>{
     const p=clampArena(x,z);
     parts.push({g,key,spec,def:{...base},line,x:p.x,z:p.z,
       dx:Math.sin(angle),dz:Math.cos(angle),
       start:game.elapsed+wait,len,last:0,touched});
     return parts[parts.length-1];
   };
   if(key==='godflame'){
     /* an 8m-wide band of flame the full 124m across the
        arena (diameter), telegraphed 2.2s, then travelling
        at 36m/s so stepping sideways out of the band works */
     mk(g.x,g.z,true,124).speed=36;
   }else if(key==='godcall'){
     mk(g.x,g.z,false,0);
   }else if(key==='godlight'){
     mk(aim.x+((aim.velX??aim.vx)||0)*1.3,
        aim.z+((aim.velZ??aim.vz)||0)*1.3,false,0);
   }else{ /* godmagma: rings where they are about to walk */
     const spots=[{x:aim.x+((aim.velX??aim.vx)||0)*1.2,
                   z:aim.z+((aim.velZ??aim.vz)||0)*1.2}];
     const shiki=_shikiList.filter(sh=>!sh.gone&&sh.hp>0);
     for(let i=shiki.length-1;i>0;i--){
       const j=Math.floor(Math.random()*(i+1));
       [shiki[i],shiki[j]]=[shiki[j],shiki[i]];
     }
     for(const sh of shiki.slice(0,3))
       spots.push({x:sh.x+(sh.vx||0)*1.2,z:sh.z+(sh.vz||0)*1.2});
     for(let t=0;spots.length<8&&t<40;t++){
       const ang=rand(0,Math.PI*2),rad=rand(6,14);
       const x=aim.x+Math.cos(ang)*rad,
             z=aim.z+Math.sin(ang)*rad;
       if(areaAtPos(x,z)!==challenge.areaIndex||
         pointBlocked(x,z,.18,false))continue;
       spots.push({x,z});
     }
     spots.forEach((p,i)=>mk(p.x,p.z,false,0,i*.12));
   }
   return parts;
 }
 const line=key==='wave'||key==='bind';
 const aim=tgt===g?player:tgt;
 const source=line||key==='boost'||key==='gather'?g:aim;
 const pos=key==='call'?portalPoint():source;
 if(!pos)return [];
 const angle=Math.atan2(aim.x-g.x,aim.z-g.z),d=Math.hypot(aim.x-g.x,aim.z-g.z);
 const parts=[],touched=new Set();
 function add(side=0,depth=0,rotation=0,wait=0,scale=1){
   const a=angle+rotation,dx=Math.sin(a),dz=Math.cos(a);
   const x=pos.x+side*dz+depth*dx,z=pos.z-side*dx+depth*dz;
   if(areaAtPos(x,z)!==challenge.areaIndex||(!line&&pointBlocked(x,z,.18,false)))return;
   const def={...base,r:base.r*scale,delay:base.delay+(pattern==='giant'?.55:0)};
   parts.push({g,key,spec,def,line,x,z,dx,dz,start:game.elapsed+wait,len:Math.min(40,d+7),last:0,touched});
 }
 if(pattern==='fan'||pattern==='fork'){
   for(const side of [-1,1])add(0,0,side*(pattern==='fan'?.3:.17),0,.62);
   if(pattern==='fan')add(0,0,0,0,.58);
 }else if(pattern==='pair'){
   for(const side of [-1,1])add(side*(line?1.45:2.25),0,0,0,line?.88:.74);
 }else if(pattern==='row'){
   for(let i=-1;i<=1;i++)add(i*base.r*1.45,0,0,.16*(i+1),.72);
 }else if(pattern==='cross'){
   if(line){add();add(-d,-d*.5,Math.PI/2,0,.85)}
   else{add(0,0,0,0,.6);for(const j of [-1,1]){add(j*3,0,0,.2,.55);add(0,j*3,0,.2,.55)}}
 }else if(pattern==='ring'){
   for(let i=0;i<6;i++)add(3*Math.cos(i*Math.PI/3),3*Math.sin(i*Math.PI/3),0,0,.59);
 }else if(pattern==='repeat'){
   add();add(0,line?0:2,0,.76,.82)
 }else add(0,0,0,0,pattern==='giant'?1.32:1);
 return parts
}
function beginArt(g,spec,tgt=player){
 const parts=artParts(g,spec,tgt);if(!parts.length)return false;
 const first=parts[0],key=spec.art;
 for(const a of parts){a.root=artVisual(a);a.root.visible=false}
 const art={g,parts,spec,def:first.def,tgt};
 (hunt.arts??=[]).push(art);g.casting=true;
 const aim=tgt===g?player:tgt;
 if(!g.atkPhase)g.ry=Math.atan2(aim.x-g.x,aim.z-g.z);
 if(g.isBoss&&!g.atkPhase)g.atkCdT=Math.min(.12,g.atkCdT||0);
 g.speedNow=0;g.shotCd=Math.max(g.shotCd||0,first.def.delay+2);
 sndAtkCue(g,g.distNow,key==='bind'||key==='kanashibari'||key==='gravehand'?'still':
   key==='call'||key==='godcall'||key==='gather'?'screamer':'tough');
 if(key==='meteor'||key==='godflame')
   noiseSweep(1.95,160,2000,.14,'bandpass',0,null,null,2);
 return art;
}
function artEligible(g,n,now,spec){
 /* god arts start closer in (24m) than a boss's other
    arts (31m); ordinary ghosts stay at 20m */
 const godArt=spec?.pattern==='god'||g.profile?.family==='god'||
   g.bossKindId==='god';
 if(g.dead||g.reinforcement||g.areaIdx!==challenge.areaIndex||
   (g.atkPhase&&!(g.isBoss&&g.atkPhase===1&&g.atkDef?.area))||
   g.staggerT>0||g.flameChargeT>0||g.exposed>now||
   (!g.isBoss&&g.kind==='still'&&g.watched)||
   (!g.isBoss&&!g.seesNow))return false;
 if(n<2&&g.profile?.family!=='god'&&g.bossKindId!=='god')return false;
 if(!g.isBoss&&(!g.profile||
   (g.profile.family!=='god'&&g.profile.unlock>n)))return false;
 if(g.distNow<=(godArt?24:g.isBoss?31:20)&&
   hasLOS(g.x,g.z,player.x,player.z))return true;
 /* a boss ringed by shikigami answers the crowd even
    when the hero is far off or behind cover: before
    this, that fight showed only the flame, because
    every art demanded the hero in range and in sight */
 return g.isBoss&&countShikiNear(g,12,6)>=6;
}
function artTargetFor(g,spec){
 /* the main target is the nearer body, hero or
    shikigami, named the same way ordinary attacks
    name theirs (a knight in taunt range draws the
    cast); self-centred arts queue on the caster */
 const key=spec.art;
 if(key==='boost'||key==='call'||key==='godcall')return g;
 if(key==='gather')return player;
 if(g.isBoss){
   /* the boss stays outside the queue. With a dense
      shikigami crowd around her and the hero not in
      close, area arts aim into the crowd; otherwise
      she keeps aiming at the hero, as her
      dodge-and-expose fight is built around that */
   const area=key==='wave'||key==='spikes'||key==='meteor'||
     key==='gravehand'||key==='kanashibari'||
     key==='godflame'||key==='godmagma';
   if(area){
     const sit=bossArtSituation(g);
     if(sit.near>=6&&sit.playerD>12&&sit.nearest)
       return sit.nearest;
   }
   return player;
 }
 if(!_shikiList.length)return player;
 const godArt=spec.pattern==='god'||g.profile?.family==='god'||
   g.bossKindId==='god';
 const near=nearestShikigamiTo(g,godArt?24:g.isBoss?31:20);
 if(!near)return player;
 const taunt=near.sh.form==='knight'&&!g.isBoss&&
   near.d<=SHIKI_CFG.knight.tauntR;
 if(player.hiddenEffective||taunt||near.d<g.distNow)return near.sh;
 return player;
}
function tryArt(n,now){
 /* scan throttle only; pacing now comes from the queue */
 if(now<(hunt.nextArt||4)||challenge.invulnT>0||game.grace>0)return;
 hunt.nextArt=now+.25;
 hunt.artQueue??=[];hunt.arts??=[];
 const queued=new Set(hunt.artQueue.map(q=>q.g));
 const casting=new Set(hunt.arts.map(a=>a.g));
 const ready=challenge.ghosts.filter(g=>
   !queued.has(g)&&!casting.has(g)&&
   (g.artReady||0)<=now&&(g.checkArt||0)<=now&&artEligible(g,n,now));
 /* simultaneous requests enter the queue boss-first,
    then nearest-first, as the old single-cast pick did */
 ready.sort((a,b)=>(b.isBoss-a.isBoss)||(a.distNow-b.distNow));
 for(const g of ready){
   g.checkArt=now+(g.isBoss?rand(1.1,1.8):rand(2,3.4));
   /* a boss ringed by shikigami always answers with an
      art once her cooldown is up, instead of leaving
      the flame as her only visible move */
   const bossCrowd=g.isBoss?bossArtSituation(g):null;
   if(!(bossCrowd&&bossCrowd.near>=6)&&
     Math.random()>=HuntRules.castChance(n,g.isBoss))continue;
   /* gods (and a god boss) cast from the random god pool
      instead of a fixed signature art, with no stage/unlock
      gate; any other boss that drew a god profile does too */
   const godCaster=g.profile?.family==='god'||g.bossKindId==='god';
   const choices=godCaster?[]:artChoices(g,n);
   if(!godCaster&&!choices.length)continue;
   let spec=godCaster?godArtSpec(g):g.isBoss?
     weightedPick(choices,c=>bossArtWeight(g,c,bossCrowd)):
     choices[Math.floor(Math.random()*choices.length)];
   if(!godCaster&&spec.family==='god')spec=godArtSpec(g);
   hunt.artQueue.push({g,spec,tgt:artTargetFor(g,spec)});
 }
}
function startQueuedArts(n,now){
 if(challenge.invulnT>0||game.grace>0)return;
 hunt.artQueue??=[];hunt.arts??=[];
 /* drop requests whose caster died or left the area */
 hunt.artQueue=hunt.artQueue.filter(q=>
   !q.g.dead&&q.g.areaIdx===challenge.areaIndex);
 /* one non-boss art per target body at a time, from
    chant to finish; arts aimed at other bodies start
    in parallel, up to ten non-boss arts across the
    whole screen. Requests past the cap stay queued.
    The boss is not counted, never waits in line, and
    its art blocks nobody */
 const busyTgt=new Set(hunt.arts.filter(a=>!a.g.isBoss)
   .map(a=>a.tgt??player));
 let casting=hunt.arts.filter(a=>!a.g.isBoss).length;
 for(let i=0;i<hunt.artQueue.length;){
   const {g,spec}=hunt.artQueue[i];
   const tgt=hunt.artQueue[i].tgt??player;
   if(!g.isBoss&&(busyTgt.has(tgt)||casting>=ART_MAX_PARALLEL)){
     i++;continue}
   hunt.artQueue.splice(i,1);
   /* a target shikigami that fell while waiting drops
      the request; the caster's cooldown is untouched */
   if(tgt!==player&&tgt!==g&&(tgt.gone||tgt.hp<=0))continue;
   /* revalidate at execution time: a request that waited
      in line must not fire from across the map, through a
      wall, or into a global gate that closed meanwhile
      (bind/kanashibari and gather keep their 12s gates;
      a gated request is dropped, not held at the head) */
   if(!artEligible(g,n,now,spec))continue;
   if((spec.art==='bind'||spec.art==='kanashibari')&&
     now<(hunt.bindReady||0))continue;
   if(spec.art==='gather'&&now<(hunt.gatherReady||0))continue;
   if(spec.art==='call'&&(challenge.areaIndex===6||
     (hunt.calls||0)>=6||
     challenge.ghosts.some(e=>e.reinforcement&&!e.dead)))continue;
   if(beginArt(g,spec,tgt)){
     g.lastArt=spec.id;g.lastArtKey=spec.art;
     if(spec.pattern==='god')g.lastGodArt=spec.art;
     /* one 10s cooldown per individual, boss included,
        counted from when the art actually starts */
     g.artReady=now+ART_COOLDOWN;
     if(!g.isBoss){busyTgt.add(tgt);casting++}
   }
 }
}
function updateArt(){
 const now=game.elapsed,n=challenge.areaIndex===6?1+challenge.arenaRank:stageNo();
 if(hunt.pending.length||game.mode!=='playing'){eraseArt();return}
 if(n<2&&!challenge.ghosts.some(g=>!g.dead&&
   (g.profile?.family==='god'||g.bossKindId==='god'))){
   eraseArt();return}
 hunt.arts??=[];hunt.artQueue??=[];
 for(const art of [...hunt.arts]){
   const {g,parts,spec}=art;
   if(g.dead||g.areaIdx!==challenge.areaIndex){
     eraseOneArt(art);continue}
   for(const a of parts){
     if(a.finished||now<a.start)continue;
     a.root.visible=true;
     const t=now-a.start,f=Math.min(1,t/a.def.delay),live=t-a.def.delay;
     if(a.timer)a.timer.scale.setScalar(a.def.r*Math.max(.02,1-f));
     if(a.rock){a.rock.position.y=.6+18*(1-f*f);a.rock.rotation.y=t*3}
     if(a.spines)for(const m of a.spines){m.scale.y=live<0?.15:.18+Math.sin(Math.min(1,live/.42)*Math.PI)*2.7;m.position.y=m.scale.y*.5}
     if(a.front)a.front.position.z=
       a.key==="wave"||a.key==="godflame"?0:a.len*f;
     if(a.hands)animateGraveHands(a,live);
     if(a.pillar)a.pillar.material.opacity=live<0?.12:.5;
     if(live<0)continue;
     if(!a.fired){
       a.fired=true;sndAtkSlam(g,g.distNow);
       if(!a.line)spawnHitBurst(a.x,.4,a.z,a.key==='meteor'?65:a.key==='gravehand'?42:23);
       if(a.rock)a.rock.visible=false;
     }
     a.to=a.key==='wave'||a.key==='godflame'?
       Math.min(a.len,live*(a.speed||14)):a.len;
     if(a.front)a.front.position.z=a.to;
     if(a.key==='godflame'&&Math.random()<.7)
       spawnHitBurst(a.x+a.dx*a.to,1.2,a.z+a.dz*a.to,10);
     if(a.key==='wave'||a.key==='godflame'||!a.done)resolveArt(a);
     a.last=a.to;a.done=true;
     if(a.to>=a.len&&live>=(a.key==='gravehand'?.92:.42)){a.finished=true;a.root.visible=false}
   }
   if(parts.some(a=>!a.finished))continue;
   if(g.isBoss&&!parts[0].touched.has(player)&&!['call','boost','godcall','gather'].includes(spec.art))expose(g,1.6);
   eraseOneArt(art);
 }
 tryArt(n,now);
 startQueuedArts(n,now);
}
function nightFx(){
 if(!challenge.active||game.mode==='paused')return;
 var cv=$('nightFx'),w= Math.min(820,view.w),h=Math.round(w/view.w*view.h);
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
 var c=cv.getContext('2d');c.clearRect(0,0,w,h);c.globalCompositeOperation='lighter';
 var v=new THREE.Vector3();
 // Block projected lamp flares behind a nearby head.
 const close=challenge.mainGhost;
 let cover=null;
 if(close&&!close.dead&&close.obj&&close.distNow<14){
   const face=apparitions.focus.get(close)||close.obj.faceRig?.face;
   if(face){
    v.setFromMatrixPosition(face.matrixWorld).project(camera);
    if(v.z<1)cover={x:(1+v.x)*w/2,y:(1-v.y)*h/2,r:h*(close.isBoss?.98:.57)/Math.max(.4,close.distNow)}
   }
 }
 function aura(x,y,z,r,col,a){
   v.set(x,y,z).project(camera);if(v.z>1||v.z<0||Math.abs(v.x)>1.4||Math.abs(v.y)>1.45)return;
   let X=w*(v.x+1)/2,Y=h*(1-v.y)/2,D=Math.hypot(x-player.x,z-player.z,y-1.6);
   if(cover&&D>close.distNow+.45){
     a*=clamp((Math.hypot(X-cover.x,Y-cover.y)-cover.r*.7)/cover.r,0,1);
     if(a<.01)return
   }
   let R=Math.min(w*.34,h*r/D),g=c.createRadialGradient(X,Y,0,X,Y,R);
   g.addColorStop(0,'rgba('+col+','+a+')');g.addColorStop(.24,'rgba('+col+','+a*.35+')');g.addColorStop(1,'rgba('+col+',0)');
   c.fillStyle=g;c.fillRect(X-R,Y-R,R*2,R*2);
 }
 if(!W.mapRuntime&&challenge.areaIndex===0&&player.z<-72&&Math.abs(player.x)<10){
  if(player.z<-144.58){
    for(let x of [3.01,4.55]){
      aura(x,.73,-144.62,.97,'255,42,12',.73);
      aura(x,.06,-145.04,.93,'238,27,9',.41)
    }
  }
  for(let z of [-119,-116,-113])for(let s of [-1,1])aura(s*4.94,.46,z,1.55,'255,86,21',.48);
  for(let j=0;j<9;j++){
   let z=-154+j*8;
   if(Math.abs(z-player.z)>33)continue;
   aura(0,5.53,z,2.85,'138,222,245',.48);
   if(softwareGL){
    for(let side of [0,-1,1]){
      let x=side*5.36,zz=side?z-3.92:z,y=side?2.7:5.53;
      let m=(camera.position.y-.038)/(camera.position.y+y-.076);
      let X=player.x+(x-player.x)*m,Z=player.z+(zz-player.z)*m;
      if(Math.abs(Z-player.z)<.6)continue;
      for(let l=-16;l<=16;l+=2){
       v.set(X+.067*Math.sin(l*19.1+zz),.039,Z+l*.057).project(camera);
       if(v.z>1||v.z<0||v.y<-1||v.y>1)continue;
       let size=Math.min(.18*h,h/(1+Math.abs(zz-player.z)))*(side?.45:1.6)*(.77+.28*Math.cos(l*5.2));
       let sx=(v.x+1)*w/2,sy=(1-v.y)*h/2;
       c.fillStyle=(side?'rgba(244,41,8,':'rgba(145,225,247,')+(.15*(1-Math.abs(l)/17))+')';
       c.fillRect(sx-size/2,sy,size,1.5)
      }
    }
   }
   aura(0,.045,z,1.9,'119,183,203',.13);
   for(let x of [-5.36,5.36]){
    aura(x,2.7,z-3.92,1.55,'255,41,9',.62);
    aura(x*.92,.04,z-3.92,1.8,'248,44,9',.19);
   }
  }
 }
 if(!W.mapRuntime&&hunt.layer&&challenge.boss){
  const a=challenge.areaIndex*Math.PI/3,b=challenge.boss;
  if(hunt.chapter===6)for(let j=0;j<12;j++)for(const u of [-3.65,3.65]){
    let v=j*3.1-23.42;
    aura(b.x+u*Math.cos(a)+v*Math.sin(a),3.73,b.z+u*Math.sin(a)-v*Math.cos(a),1.35,'255,53,11',.42)
  }
 }
 for(let g of challenge.ghosts){
  if(g.dead||g.distNow>35||(!g.isBoss&&g.atkPhase!==1))continue;
  if(!hasLOS(player.x,player.z,g.x,g.z))continue;
  if(g.isBoss&&!softwareGL&&(perfStats.autoStage||0)<2)aura(g.x,2,g.z,4.2,'255,27,10',.46);
  if(g.atkPhase===1)aura(g.x,1.4*g.scaleY,g.z,.74,'255,85,20',.93);
 }

 if(game.mode==='playing')drawEnemyHealth(c,w,h);
 if(game.mode==='playing'&&challenge.invulnT>0){
  c.strokeStyle='rgba(137,230,255,.48)';c.lineWidth=7;c.strokeRect(0,0,w,h)
 }
}

var lastImpact=-1;
function impact(g,style,hard){
 if(clockState.elapsed-lastImpact<.06)return;
 lastImpact=clockState.elapsed;
 var m=$("impact");m.style.color=g.hp<=0?"#ff4036":hard?"#a5a9b0":style==="ofuda"?"#f6d095":style==="shuriken"?"#b9ddf5":"#fff";
 if(m.animate){const size=g.hp<=0?1.45:style==="bullet"?1.12:style==="ofuda"?.82:1.25;
   m.animate([{opacity:1,scale:size},{opacity:0,scale:style==="ofuda"?1.2:.65}],{duration:style==="bullet"?110:style==="ofuda"?180:150});}
}
function clearRoadScene(){
 const layer=hunt?.layer;
 if(!layer)return;
 scene.remove(layer);
 for(let mesh of layer.children){mesh.dispose?.();mesh.geometry.dispose();mesh.material.dispose()}
 if(hunt.ground===W){
  W.colliders.length=hunt.collisionStart;W.colHashFor=navForColliders=challenge.reachableFor=-1;
  scene.fog?.color.copy(hunt.fogColor)
 }
 hunt.layer=null
}
function setRoadScene(i){
 clearRoadScene();
 if(W.mapRuntime)return;
 const extra=extraRoad();if(i===6||!extra)return;
 let layer=hunt.layer=new THREE.Group();scene.add(layer);
 hunt.ground=W;hunt.collisionStart=W.colliders.length;hunt.fogColor=scene.fog.color.clone();
 scene.fog.color.lerp(new THREE.Color(extra.color),.042);
 const a=i*Math.PI/3,b=challenge.boss,forms=[[],[],[]];
 function point(u,v){return [b.x+u*Math.cos(a)+v*Math.sin(a),b.z+u*Math.sin(a)-v*Math.cos(a)]}
 function part(u,y,v,w,h,d,color,type=0){
  let [x,z]=point(u,v),obj=new THREE.Object3D();
  obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.y=-a;obj.updateMatrix();
  forms[type].push([obj.matrix,color])
 }
 function solid(u,v,w,d){
  let [x,z]=point(u,v);
  if(challenge.ghosts.some(g=>Math.hypot(x-g.x,z-g.z)<Math.hypot(w,d)/2+.44))return false;
  addCollider(x,z,w,d,{ry:-a});return true
 }
 for(let side of [-1,1]){
  if(hunt.chapter===5){
   for(let row=0;row<4;row++)for(let j=0;j<14;j++){
    let u=side*(3+row*2.8),v=j*2.4-17+(row%2)*1.2,h=1.1+.52*Math.cos(j+row);
    if(!solid(u,v,1.05,.74))continue;
    part(u,.18,v,1.05,.36,.74,0x615d56);part(u,.36+h/2,v,.61,h,.46,0x9a9991);
    for(let k=0;k<4;k++)part(u,.54+h*k*.18,v-.232,.10,.09,.02,0x151313);
    part(u-.29,.42,v-.3,.08,.18,.08,0xff5532,1)
   }
  }else if(hunt.chapter===6){
   for(let j=0;j<12;j++){
    let v=j*3.1-23,u=side*3.65;
    if(solid(u,v,.52,.52)){
     part(u,2.55,v,.52,5.1,.52,0xb22312);part(u,.45,v,.57,.9,.57,0x151619)
    }
    if(side>0){part(0,5.18,v,9.4,.32,.64,0x171416);part(0,4.84,v,9,.36,.48,0xb22312);part(0,4.22,v,8.4,.19,.24,0xb22312);part(0,4.47,v,.57,.85,.37,0x201414)}
    part(u,3.73,v-.42,.19,.53,.19,extra.color,1)
   }
  }else if(hunt.chapter===7){
   for(let j=0;j<10;j++){
    let v=j*4-18,u=side*(2.6+2.1*Math.sin(j*45)),y=3.1+.65*Math.cos(j);
    if(side>0)part(0,7,v,22,.085,.085,0x4d3a32);
    part(u,(7+y)/2,v,.038,7-y,.038,0x645045);
    part(u,y,v,.54,.72,.55,0xe9dfcb,2);
    for(let s of [-1,1])part(u+s*.11,y+.04,v-.25,.09,.16,.06,0x100809,2);
    part(u,y-.14,v-.23,.095,.17,.075,0x120706,2)
   }
  }else{
   for(let track=0;track<3;track++){
    let u=side*(3.6+track*4.5);
    for(let t of [-1,1])part(u+t*.77,.073,0,.105,.14,45,0xbdbcb1);
    for(let j=0;j<39;j++)part(u,.043,j*1.12-21,2.55,.085,.23,0x584339);
    for(let j=0;j<4;j++){
     let v=j*10-15+track*1.4;
     if((track+j+(side>0?1:0))%3===1||!solid(u,v,2.9,7))continue;
     part(u,1.92,v,2.9,3.35,7,0x672b1e);part(u,3.6,v,3,.22,7.2,0x342d2c);
     for(let k=0;k<12;k++)part(u,1.9,v+k*.6-3.3,3,3.18,.11,0x442823);
     part(u,2.8,v-3.53,2.2,.18,.08,extra.color,1)
    }
   }
  }
 }
 forms.forEach((rows,t)=>{
   if(!rows.length)return;
   const surface=['mossy_stone_wall','damaged_plaster','japanese_cedar_bark','rusty_metal_02'][hunt.chapter-5];
   const mat=t===0?new THREE.MeshLambertMaterial({map:pbrTex(surface,'diff',1,2),emissive:0x130f11}):new THREE.MeshBasicMaterial();
   let mesh=new THREE.InstancedMesh(t===2?new THREE.SphereGeometry(.5,12,10):new THREE.BoxGeometry(),mat,rows.length);
   rows.forEach(([matrix,color],j)=>{mesh.setMatrixAt(j,matrix);mesh.setColorAt(j,new THREE.Color(color).multiplyScalar(t===0?2.15:1))});
   mesh.frustumCulled=false;layer.add(mesh)
 });
 W.colHashFor=navForColliders=challenge.reachableFor=-1
}
function selectRoster(i){
 challenge.ghosts=hunt.world.filter(g=>g.areaIdx===i);
 challenge.bosses=challenge.ghosts.filter(g=>g.isBoss);
 challenge.boss=challenge.bosses[0]||null;
 challenge.areaIndex=i;challenge.bossDown=false;
 game.ghostCount=challenge.ghosts.length
}
function entryPoint(i){
 if(W.mapRuntime)return W.playerSpawns[0];
 if(!i)return W.playerSpawns[0];
 let boss=challenge.boss,chosen,quality=-Infinity;
 for(let n=0;n<120;n++){
  let p=sectorPoint(i,i===6?47-n%9:extraRoad()?77+n%19:158-n%23,i===6?n*2.4:Math.sin(n*2.4)*.34);
  if(pointBlocked(p.x,p.z,.65,true)||!isReachableGround(p.x,p.z))continue;
  let d=40;
  for(let g of challenge.ghosts)if(!g.dead)d=Math.min(d,Math.hypot(g.x-p.x,g.z-p.z));
  let range=boss?Math.hypot(boss.x-p.x,boss.z-p.z):55;
  let score=Math.min(19,d)-Math.abs(range-51)*.14;
  if(score>quality){quality=score;chosen=p}
 }
 return chosen||challenge.ghosts.find(g=>!g.isBoss)
}
function atEntry(i){
 const p=entryPoint(i),dest=challenge.boss||{x:0,z:0};
 player.x=p.x;player.z=p.z;player.layer=p.layer||'ground';player.velX=player.velZ=0;player.pitch=settings.levelLook?0:.025;
 player.groundH=groundHeightAt(p.x,p.z);player.yaw=Math.atan2(p.x-dest.x,p.z-dest.z);game.camYawSm=null;
 shikiFocus=null;guardField=null;shikiRoutes.clear();
 for(let sh of _shikiList||[]){setShikiTarget(sh,null);sh.x=p.x;sh.z=p.z;sh.layer=player.layer;resetShikiRoute(sh);sh.vx=sh.vz=0;}
}
function independentMapId(i){
  const id=i===ARENA_INDEX?'shurakai':ToukokuMaps.forChapter(hunt.chapter).id;
  return ToukokuMaps.has(id)?id:'world';
}
function placeIndependentRoster(){
  if(!W.mapRuntime)return;
  const rt=W.mapRuntime,id=rt.definition.id;
  const playerPoint=W.playerSpawns[0];
  const prev={x:player.x,z:player.z};Object.assign(player,playerPoint);
  challengeReachableCells();
  /* the arena opens empty around the hero: she starts at
     the west edge and no enemy, boss included, stands
     within 100m of that start. Story chapters keep the
     old 20m clearance. */
  const clearR=id==='shurakai'?100:20;
  const eligible=(x,z,r,min)=>!pointBlocked(x,z,r,true)&&isReachableGround(x,z)&&
    dist2d(x,z,player.x,player.z)>=min;
  const boss=challenge.boss;
  const occupied=[];
  function assign(g,p){
    Object.assign(g,{x:p.x,z:p.z,layer:p.layer||'ground',homeX:p.x,homeZ:p.z,tx:p.x,tz:p.z,lastX:p.x,lastZ:p.z,
      stuckX:p.x,stuckZ:p.z,path:null,pathI:0,pathDone:false,repathT:0,
      atGate:false,_losAt:null,_mapId:id,speedNow:0,district:rt.definition.name});
    if(g.isBoss){g.bossHomeX=p.x;g.bossHomeZ=p.z;}
    occupied.push(p);
  }
  if(boss&&(boss._mapId!==id||pointBlocked(boss.x,boss.z,1.2,true)||
     dist2d(boss.x,boss.z,player.x,player.z)<clearR)){
    const p=eligible(rt.boss.x,rt.boss.z,1.2,clearR)?rt.boss:
      nearestReachableGround(rt.boss.x,rt.boss.z);
    if(!p)throw Error('主の出現位置が不正です: '+id);
    assign(boss,p);
  }else if(boss)occupied.push(boss);
  const pool=[];
  for(let z=0;z<NAV_NZ;z+=2)for(let x=0;x<NAV_NX;x+=2){
    const p=navCellXY(z*NAV_NX+x);
    if(eligible(p.x,p.z,.9,clearR))pool.push(p);
  }
  if(!pool.length)throw Error('敵の出現位置が不正です: '+id);
  for(const g of challenge.ghosts){
    if(g===boss)continue;
    /* a body already on this map keeps its ground, unless
       it stands inside the cleared radius around the
       start: re-entering the arena never opens surrounded */
    if(g._mapId===id&&!pointBlocked(g.x,g.z,.55,true)&&isReachableGround(g.x,g.z)&&
       dist2d(g.x,g.z,player.x,player.z)>=clearR){
      occupied.push(g);continue;
    }
    let best=null,bestScore=-Infinity;
    for(let t=0;t<64;t++){
      const a=rt.enemies[(g.index+t)%rt.enemies.length];
      const p=t<24&&a?{x:a.x+rand(-13,13),z:a.z+rand(-13,13)}:pool[(Math.random()*pool.length)|0];
      if(!eligible(p.x,p.z,.9,clearR))continue;
      let gap=30;
      for(const v of occupied)gap=Math.min(gap,dist2d(p.x,p.z,v.x,v.z));
      if(gap>bestScore){bestScore=gap;best=p;}
    }
    assign(g,best||pool[g.index%pool.length]);
  }
  for(const g of challenge.ghosts){g.path=null;g.pathDone=false;g._losAt=null;g.distNow=dist2d(g.x,g.z,player.x,player.z);if(!g.dead)pickChallengeWanderTarget(g);}
  Object.assign(player,prev);
}
async function loadDestination(i){
  const id=independentMapId(i);
  if((W?.mapRuntime?.definition.id||'world')!==id){
    clearRoadScene();
    await loadMap(id,"large",i);
  }
  game.areaIndex=i;
  selectRoster(i);setRoadScene(i);
  if(W.mapRuntime)placeIndependentRoster();
  else{navGrid=null;navForColliders=-1;challenge.reachableCells=null;challenge.reachableFor=-1;}
  atEntry(i);challengeReachableCells();
  game._losAt=null;game.threatX=player.x;game.threatZ=player.z;game.ghostWasVisible=false;
  setAmbience(game.mapKey);
}
function prepareRunRoster(){
 if(hunt.loaded!==stageNo()){
   hunt.loaded=stageNo();hunt.calls=0;
   const previous=hunt.world;
   hunt.world=hunt.seeds.map((seed,i)=>seed.areaIdx===6&&previous?.[i]?.areaIdx===6?previous[i]:{...seed});
   const deck=HuntRules.enemies.filter(e=>!e.arenaOnly&&e.rank===HuntRules.cycleRank(challenge.bossCycle));
   const pools=[...Array(7)].map(()=>0);
   const featured=extraRoad()?.kind||AREA_KIND[roadArea()];
   for(let g of hunt.world)if(g.areaIdx===roadArea()||g.areaIdx===6){
     if(g.areaIdx===6&&g.maxHp&&g.monsterLevel&&g.profile?.rank===HuntRules.cycleRank(challenge.bossCycle)&&!(challenge.bossCycle<2&&g.profile.arenaOnly))continue;
     if(!g.isBoss){
       const j=pools[g.areaIdx]++;
       if(g.areaIdx===6)g.profile=HuntRules.trainingProfile(g.index,challenge.bossCycle);
       else if(j<deck.length)g.profile=deck[(j+deck.length-3)%deck.length];
       else{
         const family=g.areaIdx!==6&&j%3===0?featured:g.kind;
         const familyPool=deck.filter(e=>e.family===family);
         g.profile=familyPool[Math.floor(Math.random()*familyPool.length)]||deck[0];
       }
     }
     applyKindToGhost(g,g.isBoss?g.kind:g.profile.family,true);
   }
 }
}
async function travel(i){
 if(booting)return;
 booting=true;runSavePhase="entry";saveRun(true,i);
 clearHeldInput();showLoading();
 try{
 resetSpecialInput();

 if(i===6)hunt.enterLv=hero.level;
 const progress=challenge.areaIndex===6?hero.level-(hunt.enterLv||hero.level):0;
 for(const g of challenge.ghosts){
  hideTelegraph(g);releaseChallengeRender(g);g.atkPhase=0;g.atkTargetSh=null;g.state='wander';g.awareness=0;g.seesNow=false;g.lureUntil=0;
 }
 clearChallengeGear();clearHealDrops();
 prepareRunRoster();
 await loadDestination(i);
 hunt.lastHit=null;challenge.invulnT=Math.max(2,challenge.invulnT||0);challenge.killStreak=0;
 challenge.bossKilledNow=false;challenge.mainGhost=null;
 assignChallengeRender(true);updateKillTally();runSavePhase="entry";resumeGame();showAreaBanner(i);saveRun(true);
 notifyHunt(i===6?'修行中　本編へは中央の帰還地点を踏む':progress>0?'修行の成果　Lv ＋'+fmtNum(progress):'',3)
 }catch(err){runSaveReady=false;issue(err);game.mode='paused';showScreen('pauseScreen');}
 finally{booting=false;$('loading').classList.remove('on');}
}
function stageNo(){return 10*(challenge.bossCycle-1)+hunt.chapter+1}
function roadArea(){return HuntRules.road(hunt.chapter)}
function extraRoad(){return [
 {name:'無縁墓地',kind:'still',color:0x94bfd8},
 {name:'千本鳥居',kind:'swift',color:0xea3924},
 {name:'首吊り峠',kind:'screamer',color:0xbb94ef},
 {name:'深夜操車場',kind:'brute',color:0xff9b35}
][hunt.chapter-5]}
function routeName(){const d=ToukokuMaps.forChapter(hunt.chapter);return ToukokuMaps.has(d.id)?d.name:extraRoad()?.name||MAPS[STAGE_ORDER[roadArea()]].name}
function setTrainingRank(delta){
 if(game.mode!=='paused'||challenge.areaIndex!==6)return;
 if(!delta)challenge.rankHold=!challenge.rankHold;
 else{
   const next=clamp(challenge.arenaRank+delta,0,challenge.rankBest||0);
   if(next===challenge.arenaRank)return;
   challenge.rankHold=true;challenge.arenaRank=next;
   // Reprice all live enemies together, without moving or reviving the player.
   respecArenaGhosts();
   if(delta>0)for(const g of challenge.ghosts)if(!g.dead)g.hp=g.maxHp;
 }
 routeMenu();saveRun();
}
const jobNames={samurai:'侍',gun:'レンジャー',ninja:'忍者',onmyo:'陰陽師'};
function showRoster(open){
 const trigger=$('swapHero');
 trigger.textContent=open?'討伐記録に戻る':jobNames[selectedHero]+'　変更';
 trigger.setAttribute('aria-label',open?'討伐記録に戻る':'主人公変更　'+jobNames[selectedHero]);
 trigger.setAttribute('aria-expanded',String(open));
 $('heroRoster').hidden=!open;
 $('pauseLedger').hidden=open;
 for(const btn of $('heroRoster').querySelectorAll('button'))
   btn.setAttribute('aria-pressed',String(btn.dataset.job===selectedHero));
}
function switchHero(next){
 if(game.mode!=='paused'||!challenge.active||challenge.life<=0||hunt.pending.length||!Object.hasOwn(jobNames,next))return;
 if(next===selectedHero){showRoster(false);return}
 const fraction=challenge.life/challenge.lifeMax;
 const times=hunt.jobTimers??={};
 times[selectedHero]={at:game.elapsed,cd:weapon.cd,bomb:weapon.bombCd,summon:_shikiSummonCd};
 if(selectedHero==='onmyo'){
   hunt.reserve={list:_shikiList,order:_shikiOrder,init:_shikiInit,queue:_shikiPendingQueue,pending:_shikiPending,stage:stageNo(),area:challenge.areaIndex};
   _shikiList=[];
   for(const sh of hunt.reserve.list){
     sh.gone=true;setShikiTarget(sh,null);releaseShikiBody(sh);
   }
   _shikiStrikeQueue.clear();rebuildShikiNearGrid();
 }
 // Clear only the outgoing hero's effects. Enemy attacks keep their timers.
 clearRain();clearRetinue();bladeEchoes.length=0;
 for(const w of bladeWaves){w.live=w.root.visible=false;w.hit.clear()}
 challengeGear.projectiles.length=0;hidePaper();
 if(_arrowShaftInst){_arrowShaftInst.count=_arrowTipInst.count=0;if(_arrowTrailInst)_arrowTrailInst.count=0}
 player.castT=0;
 selectedHero=next;
 resetWeapon(true);
 const saved=times[next],left=key=>saved?Math.max(0,(saved[key]||0)-(game.elapsed-saved.at)):0;
 weapon.cd=left('cd');weapon.bombCd=left('bomb');
 if(next==='onmyo'&&hunt.reserve){
   const r=hunt.reserve;
   _shikiList=r.list;_shikiOrder=SHIKI_ORDERS[r.order]?r.order:"normal";_shikiInit=r.init;
   _shikiPendingQueue=r.queue;_shikiPending=r.pending;_shikiSummonCd=left('summon');
   for(const sh of _shikiList){
     sh.gone=false;
     if(r.stage!==stageNo()||r.area!==challenge.areaIndex){sh.x=player.x;sh.z=player.z;resetShikiRoute(sh);sh.vx=sh.vz=0;}
   }
   hunt.reserve=null;_shikiLodT=0;rebuildShikiNearGrid();
 }
 challenge.lifeMax=heroLifeMax();
 challenge.life=Math.min(challenge.lifeMax,Math.max(1,challenge.lifeMax*fraction));
 const picker=$('selHero');
 picker.value=next;picker.textContent=jobNames[next];
 picker.setAttribute('aria-label','主人公　'+jobNames[next]);picker.dispatchEvent(new Event('change'));
 updateLifeUI();updateWeaponUI();routeMenu();saveRun();
}
$('swapHero').onclick=()=>showRoster($('heroRoster').hidden);
$('heroRoster').onclick=e=>{const b=e.target.closest('button[data-job]');if(b)switchHero(b.dataset.job)};
function routeMenu(){
 showRoster(false);
 let mid=challenge.areaIndex===6;
 $('rankControls').hidden=!mid;
 if(mid){
   $('rankDown').disabled=challenge.arenaRank===0;
   $('rankUp').disabled=challenge.arenaRank>=(challenge.rankBest||0);
   $('rankMode').textContent='階級 '+challenge.arenaRank+'　'+(challenge.rankHold?'固定':challenge.arenaRank>=ARENA_RANK_MAX?'上限':'主討伐で昇級');
   $('rankMode').setAttribute('aria-pressed',String(!!challenge.rankHold));
   $('rankDown').onclick=()=>setTrainingRank(-1);
   $('rankUp').onclick=()=>setTrainingRank(1);
   $('rankMode').onclick=()=>setTrainingRank(0);
 }
 /* no free travel from the pause menu: the arena is
    offered only on a fall or a stage clear, and the
    way back is the marked ring at its centre */
 $('road').textContent=mid?'本編へは中央の帰還地点を踏む':
   '修羅界は力尽きた時／クリア時に選べる';
 $('road').disabled=true;$('road').onclick=null;
 const tech=HuntRules.technique(selectedHero,hero.level);
 $('techInfo').textContent=tech?tech.name+'　'+fmtNum(tech.count)+tech.unit+'　／　'+Math.floor(tech.reach)+'m'+(selectedHero==='samurai'?'　刀は10m以内で一対一なら攻撃3倍・被ダメージ60%減（隕石を除く）。弓は上で流星雨、下で直射。':selectedHero==='gun'?'　榴弾は着弾時に半径8mの爆発。':''):'';
 $('techInfo').hidden=!tech;
 $('runInfo').textContent='第'+(hunt.chapter+1)+'面　'+routeName();
}
function crossroads(){
 runSavePhase="crossroads";saveRun();
 let box=$('blessing');box.hidden=false;
 $('districtWin').textContent=challenge.bossCycle+'周目　／　第'+(hunt.chapter+1)+'面　　 現在 Lv '+fmtNum(hero.level);
 box.querySelector('h2').textContent=routeName();
 $('boons').innerHTML='<button data-to="road"><span>進</span><b>本街道</b><small>主の待つ土地</small><em>次の土地へ</em></button><button data-to="side"><span>鍛</span><b>修羅界</b><small>復活は本編と共有</small><em>経験値を稼ぐ</em></button>';
 box.querySelector('footer').textContent='修行の敵 Lv '+fmtNum(HuntRules.arenaLevel(stageNo()-1,challenge.arenaRank))+'　／　本編へは修羅界の中央の帰還地点を踏む';
 $('boons').onclick=e=>{let b=e.target.closest('button');if(!b||box.hidden)return;box.hidden=true;travel(b.dataset.to==='road'?roadArea():6)}
}

var hunt;
function newHunt(){
 eraseArt();
 clearRoadScene();
 for(let kind of ["normal","brute","swift","tough","screamer","still"])faceAsset(kind,false);
 hunt={chapter:0,damageReadyAt:0,shield:0,chain:0,ferocity:0,blood:0,armor:0,haste:0,cooldown:0,pending:[],notice:'',noticeUntil:0,lastHit:null,hitAt:-9};
 $('fall').hidden=true;$('blessing').hidden=true;$('huntTip').textContent='';$('target').textContent='';
 $('enemyHealth').hidden=true;$('signal').hidden=true;
}
function notifyHunt(text,duration=2){
 hunt.notice=text;hunt.noticeUntil=game.elapsed+duration
}
function offerBlessing(){
 if(!hunt.pending.length||game.mode!=='playing')return;
 runSavePhase="blessing";pauseGame();$('pauseScreen').classList.remove('on');
 const box=$('blessing');box.hidden=false;
 box.querySelector('h2').textContent='加護を一つ選べ';
 box.querySelector('footer').textContent='選択後に体力全快　／　累積値は取得済み加護を含む選択前の効果';
 $('districtWin').textContent=routeName()+'　制圧';
 $('boons').innerHTML=BOONS.map(({key,name,mark,stat,desc})=>
   '<button data-choice="'+key+'"><span>'+mark+'</span><b>'+name+'</b><small>'+desc+
   '</small><em>取得 '+hunt[key]+' 回</em><strong>'+stat+' '+boonTotal(key)+'</strong></button>').join('');
 $('boons').onclick=e=>{
   let btn=e.target.closest('button');if(!btn||box.hidden)return;
   if(!hunt.pending.length||!btn.dataset.choice)return;
   grantBoon(btn.dataset.choice);
   const reward=hunt.pending.shift();
   hunt.chapter=(reward+1)%10;
   if(!hunt.chapter){challenge.bossCycle++;bossesDown={}}
   updateKillTally();
   challenge.life=challenge.lifeMax;updateLifeUI();crossroads()
 }
}
function syncHunt(){
 if(!hunt||!challenge.active)return;
 const t=game.elapsed,b=challenge.boss,area=challenge.areaIndex,mid=area===ARENA_INDEX;
 let target=$('target'),active=b&&!b.dead;
 if(mid&&b?.dead&&b.respawnT>0)target.textContent='主と倒れた敵の復活まで '+Math.ceil(b.respawnT)+'秒';
 else if(mid)target.textContent='修行　敵 Lv '+fmtNum(HuntRules.arenaLevel(stageNo()-1,challenge.arenaRank))+'　階級 '+challenge.arenaRank+(challenge.rankHold?' 固定':challenge.arenaRank>=ARENA_RANK_MAX?' MAX':'　主を倒すと昇級');
 else if(!active){
  target.textContent='制圧済み'
 }else guideTo(b,'第'+(hunt.chapter+1)+'面　'+routeName()+'　主');
 function guideTo(o,label){
  let x=o.x-player.x,z=o.z-player.z,angle=player.yaw-Math.atan2(-x,-z);
  target.innerHTML='<b style="transform:rotate('+angle+'rad)">▲</b>'+label+'　'+Math.round(Math.hypot(x,z))+' m'
 }
 let focus=hunt.lastHit&&!hunt.lastHit.dead&&t-hunt.hitAt<2.5?hunt.lastHit:active&&b.distNow<31?b:null;
 let hp=$('enemyHealth');hp.hidden=!focus;
 if(focus){
   $('enemyName').textContent=(focus.variant==='hunter'?'先駆けの':focus.variant==='echo'?'異形の':'')+kindOf(focus).name+'　Lv '+fmtNum(focus.monsterLevel||1)+'　'+Math.ceil(focus.hp/focus.maxHp*100)+'%';
   $('enemyBar').style.width=(focus.hp/focus.maxHp*100)+'%';
   hp.classList.toggle('boss',focus.isBoss)
 }
 let danger=null;
 for(let g of challenge.ghosts)if(!g.dead&&g.atkPhase===1&&!g.atkTargetSh&&g.distNow<27&&(!g.atkDef?.area||insideStrike(g,g.atkDef,player))&&(!danger||g.atkT<danger.atkT))danger=g;
 let signal=$('signal');signal.hidden=!danger;
 if(danger){
   const dir=player.yaw-Math.atan2(player.x-danger.x,player.z-danger.z);
   signal.style.transform='translate(-50%,-50%) rotate('+dir+'rad)';
   signal.classList.toggle('now',danger.atkT<=.31)
 }
 const chain=challenge.killStreak||0;
 let tip=t<hunt.noticeUntil?hunt.notice:danger&&danger.atkT<=.34?'横にかわす':chain>=2?chain+'連撃　威力 ＋'+Math.min(6,chain-1)*3.5+'%':t<6?'赤い予兆を見たら横に移動':t<11?'修羅界は力尽きた時／クリア時に選べる':'';
 if(b&&!mid&&stageNo()>1&&hero.level<(b.monsterLevel||1)*.88&&t>=hunt.noticeUntil&&!danger)tip='格上　主 Lv '+fmtNum(b.monsterLevel||1)+'　／　力尽きるか面クリアで修羅界';
 if(b&&!mid&&!b.dead&&b.distNow<27&&t>=hunt.noticeUntil&&!danger){
   tip=b.exposed>t?'反撃の隙　'+(b.exposed-t).toFixed(1)+' 秒':hero.level<(b.monsterLevel||1)*.8?'主が硬い　力尽きるか面クリアで修羅界':'大技をかわして反撃'
 }
 if(area===0&&!danger&&t<5&&t>=hunt.noticeUntil){
   tip=!weapon.autoFire?'右下をタップで自動攻撃 ON／OFF':t<2.8?'左で移動　右で視点を操作':'赤い予兆をかわして反撃'
 }
 if(mid&&!danger&&Math.hypot(player.x,player.z)<40)
   tip='中央の輪に立つと本編へ戻る　／　あと '+
     Math.max(0,Math.round(Math.hypot(player.x,player.z)))+' m';
 if(danger?.atkDef?.area)tip=danger.atkDef.hint;
 let threatArt=null,soon=Infinity;
 for(const a of hunt.arts||[]){const left=a.start+a.def.delay-t;if(left>=0&&left<soon&&inArt(a,player)){soon=left;threatArt=a;}}
 if(threatArt)tip=kindOf(threatArt.g).name+"・"+threatArt.spec.skill+'　'+(threatArt.line?'横へ':'円の外へ');
 if(hunt.rootUntil>t)tip='金縛り　攻撃可能　'+(hunt.rootUntil-t).toFixed(1)+'秒';
 $('huntTip').textContent=tip;
}

// Render-only rigs. Keep simulation, attack markers and collision on the original objects.
// Geometry and material templates are shared. Poses and animation clocks belong to actors.
const apparitions=(()=>{
 const T=THREE, {sin,cos,PI,abs,max,min,exp}=Math, tau=2*PI;
 const keys=['normal','swift','brute','tough','screamer','still','god'];
 const query=new URLSearchParams(location.search);
 const cache=new Map(),pools=new Map(),pose=new WeakMap(),shown=[],hidden=[];
 const once=(k,build)=>{if(!cache.has(k))cache.set(k,build());return cache.get(k)};
 const bell=(a,w)=>exp(-((a/w)**2));
 const pulse=x=>Math.pow(.5+.5*cos(x),5);
 const V=(...a)=>new T.Vector3(...a);
 function group(parent,x=0,y=0,z=0){
   const a=new T.Group();a.position.set(x,y,z);parent.add(a);return a
 }
 function part(parent,geo,mat,x=0,y=0,z=0){
   const a=new T.Mesh(geo,mat);a.position.set(x,y,z);parent.add(a);return a
 }
 // Parametric surface with an optional displacement target. Normals on a wrapped seam agree.
 function surface(n,m,point,wrap=true){
   const geo=new T.BufferGeometry(),pos=[],uv=[],alt=[],idx=[],col=[];
   for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
     const u=i/n,v=j/m,[x,y,z,s=u,t=v,d=0,c=1]=point(u,v);
     pos.push(x,y,z);uv.push(s,t);alt.push(x,y,z+d);col.push(c,c,c);
     const a=j*(n+1)+i,b=a+n+1;
     if(i<n&&j<m)idx.push(a,a+1,b,b,a+1,b+1);
   }
   const attr=(a,k=3)=>new T.Float32BufferAttribute(a,k);
   geo.setIndex(idx);geo.setAttribute('position',attr(pos));geo.setAttribute('uv',attr(uv,2));
   geo.setAttribute('color',attr(col));geo.computeVertexNormals();
   if(wrap){
     const N=geo.attributes.normal;
     for(let j=0;j<=m;j++){
       const a=j*(n+1),b=a+n,l=V().fromBufferAttribute(N,a).add(V().fromBufferAttribute(N,b)).normalize();
       N.setXYZ(a,l.x,l.y,l.z);N.setXYZ(b,l.x,l.y,l.z);
     }
   }
   if(alt.some((x,i)=>x!==pos[i]))geo.morphAttributes.position=[attr(alt)];
   return geo
 }
 // Landmark measurements in the original 512px portraits. Rotate the still portrait
 // back to its own facial axes before sculpting the sockets, cheeks and lip opening.
 const marks={
   normal:[255,227,178,228,0,84,111,178,50,15],
   swift:[255,226,140,219,0,59,71,161,45,40],
   brute:[255,228,108,155,0,42,33,87,34,12],
   tough:[257,243,213,235,0,95,60,185,64,55],
   still:[310,197,138,183,.67,62,68,128,40,11],
   screamer:[256,207,249,263,0,199,0,166,112,126]
 };
 function skull(k,low){
   const [cx,ey,w,h,angle,eye,nose,lip,mw,mh]=marks[k];
   return surface(low?14:k==='tough'?28:56,low?12:k==='tough'?24:44,(u,v)=>{
     const a=tau*(u-.5),y=2*v-1,r=Math.sqrt(max(.00001,1-y*y)),f=max(0,cos(a));
     const x=sin(a)*r,px=x*w,py=(k==='screamer'?48:k==='normal'?14:8)-y*h;
     const ax=abs(px),socket=bell(ax-eye,w*.21)*bell(py,h*.105);
     const brow=bell(ax-eye,w*.25)*bell(py+h*.128,h*.075);
     const cheek=bell(ax-w*.54,w*.26)*bell(py-h*.24,h*.15);
     const ridge=bell(px,w*.112)*bell(py-nose*.55,h*.27);
     const tip=bell(px,w*.145)*bell(py-nose,h*.085);
     const mouth=bell(px,mw*.94)*bell(py-lip,mh*1.08);
     const lipEdge=bell(Math.hypot(px/mw,(py-lip)/mh)-1,.22);
     let depth=.255*r*cos(a)+f*(.045*brow-.057*socket+.033*cheek+
       (k==='screamer'?0:.052*ridge+.067*tip)+.02*lipEdge-(k==='screamer'?.055:.114)*mouth);
     if(k==='screamer')depth+=.008*f*sin(51*x)*sin(64*y)*max(0,y);
     const shade=(.14+.86*min(1,f*2.4))*(1-.36*socket-.6*mouth);
     return [.284*x*(1-.18*max(0,-y)),.386*y,depth,
       clamp((cx+px*cos(angle)-py*sin(angle))/512,.002,.998),
       1-clamp((ey+px*sin(angle)+py*cos(angle))/512,.002,.998),
       -.05*f*bell(px,mw*1.4)*bell(py-lip-mh,h*.17),shade]
   })
 }
 // Shared microrelief and specular masks, separate from albedo. The low
 // tier uses the same silhouette without sampling either extra texture.
 function relief(){
   return once('relief',()=>{
     const n=256,pix=new Uint8Array(n*n*4),gloss=new Uint8Array(n*n*4);
     for(let i=0;i<n*n;i++){
       const u=tau*(i%n)/n,v=tau*Math.floor(i/n)/n;
       const a=sin(13*u+3*sin(5*v))+sin(9*v+sin(8*u)),grain=sin(71*u+4*sin(v*6))*sin(v*67);
       const g=128+43*a+21*grain;
       pix.set([g,g,g,255],4*i);
       const s=clamp(113+78*sin(v*2+2*sin(u*4))+27*a,18,245);
       gloss.set([s,s,s,255],4*i)
     }
     return [pix,gloss].map(bytes=>{
       const map=new T.DataTexture(bytes,n,n);map.magFilter=T.LinearFilter;
       map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;return map
     })
   })
 }
 function rig(k,low,rank=1,detail=2){
   const atelier=window.ToukokuEnemyVisuals;
   if(atelier?.supports(k))return atelier.create(k,detail,rank);
   const root=new T.Group(),body=group(root),motions=[],tints=[];
   const geometry=(name,make)=>once('geo:'+k+low+name,make);
   function material(id,color,texture,shine=9,spec=0x252324,glow=.11,vc=false){
     return once('mat:'+k+low+id,()=>{
       const map=texture?pbrTex(texture,'diff',1,1):null;
       if(map)map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping;
       const m=new T.MeshPhongMaterial({map,color,shininess:shine,specular:spec,
         emissive:color,emissiveIntensity:glow,emissiveMap:map,vertexColors:vc});
       if(!low&&texture&&id!=='locks'){
         const [reliefMap,wet]=relief();
         m.bumpMap=reliefMap;m.bumpScale=gold?.00075:id==='visage'?.0019:.004;
         m.specularMap=wet;
         if(id==='visage'||id==='skin')m.specular.setHex(0x887e77)
       }
       return m
     })
   }
   const tex='enemy_'+k+'_',gold=k==='god';
   const skin=material('skin',gold?0xffce72:0xd4c0b7,tex+'skin',24,0x48403c);
   const cloth=material('cloth',gold?0xffd376:0xffffff,tex+'cloth',k==='normal'?41:12,0x373439,.14,true);
   const hair=material('locks',0x443c40,tex+'hair',45,0x524f50,.025);
   const ink=material('ink',0x150a0c,null,24,0x4f4140,.03);
   const blood=material('red',0x760e0b,null,55,0x968688);
   const shine=material('shine',0xfff6cf,null,30,0xffffff,.66);
   const ball=once('round'+low,()=>new T.SphereGeometry(1,low?8:14,low?5:10));
   function oval(p,m,x,y,z,w,h,d,rz=0){
     const o=part(p,ball,m,x,y,z);o.scale.set(w,h,d);o.rotation.z=rz;return o
   }
   // Tapered cross sections follow a spline. A single mesh spans each contour.
   function sweep(p,name,mat,rows,fold=0){
     return part(p,geometry(name,()=>{
       const line=new T.CatmullRomCurve3(rows.map(a=>V(...a.slice(0,3))));
       const rings=rows.length-1;
       return surface(low?10:24,rings*(low?1:4),(u,v)=>{
         const i=min(rings-1,Math.floor(v*rings)),q=v*rings-i;
         const c=line.getPoint(v),axis=line.getTangent(v);
         const right=V(-1,0,0); right.addScaledVector(axis,axis.x);
         if(right.lengthSq()<.001)right.set(-1,0,0);right.normalize().negate();
         const front=V().crossVectors(right,axis);
         const a=tau*(u-.5),wr=1+fold*(.7*sin(9*a+v*3)+.3*sin(17*a-v*4));
         const dim=j=>rows[i][j]*(1-q)+rows[i+1][j]*q;
         c.addScaledVector(right,sin(a)*dim(3)*wr).addScaledVector(front,cos(a)*dim(4)*wr);
         return [c.x,c.y,c.z,u,v,0,.88+.11*cos(9*a+v*3)]
       })
     }),mat)
   }
   const accent=gold?material('piping',0xffffff,null,32,0x595553,.34).clone():
     (k==='normal'?cloth:skin).clone();
   if(!gold){accent.vertexColors=false;accent.emissiveIntensity=.18}
   tints.push(accent);
   function face(p,x,y,z,size,twin=false){
     const head=group(p,x,y,z);head.scale.setScalar(size);
     if(k==='still'||gold)head.scale.setScalar(size*(gold?1.25:1.48));
     if(gold){oval(head,skin,0,0,0,.255,.38,.246);return head}
     const fm=material('visage',0xfff4ee,k,34,0x484344,.24,true);
     const mask=part(head,geometry('skull',()=>skull(k,low)),fm);
     motions.push((t,b,wind)=>{mask.morphTargetInfluences[0]=.1+.18*pulse(3*t)+.65*wind});
     if(!low&&['normal','swift','still','brute'].includes(k)){
       const [, ,w,h,,eye]=marks[k],x0=eye/w,y0=(k==='normal'?14:8)/h;
       for(const side of [-1,1]){
         const eyeGroup=group(head,side*.284*x0,.386*y0,.255*Math.sqrt(1-x0*x0)-.043);
         const r=k==='swift'?.034:.018;
         oval(eyeGroup,ink,0,0,0,r*1.18,r,r*.72);
         const iris=oval(eyeGroup,blood,0,0,r*.64,r*.58,r*.67,r*.25);
         oval(iris,ink,0,0,.76,.41,.85,.38);
         motions.push((t,b,w,yaw)=>iris.position.x=r*.31*clamp(yaw,-1,1));
         const glint=oval(eyeGroup,shine,0,r*.28,r*.75,.004,.004,.003);
         motions.push((t,b,w,yaw)=>glint.position.x=r*clamp(yaw,-.65,.65));
       }
     }
     if(k==='normal'||k==='still'){
       oval(head,hair,0,.012,-.125,.32,.431,.25);
       for(const side of [-1,1])for(let j=0;j<(low?1:5);j++){
         const lock=sweep(head,'lock'+j,hair,[[0,-.84-j*.115,-.07,.006,.004],
           [.06,-.57,.03,.036,.019],[0,-.22,.09,.049,.024],[.01,.1,.074,.066,.055],
           [-.04,.29,.02,.077,.055],[-.19,.39,-.09,.023,.025]],.12);
         lock.scale.x=side;lock.position.set(side*(.227+.009*j),0,.043-j*.055);
         motions.push(t=>lock.rotation.z=side*(.048*sin(t*1.6-j*.42)+.024*j))
       }
       if(k==='normal'&&!low)for(const side of [-1,1]){
         const bead=oval(head,blood,side*.122,0,.18,.008,.019,.009);
         motions.push(t=>{const f=(t*.34+(side+1)*.27)%1;
           bead.position.y=-.04-.48*f;bead.position.z=.235-.118*f*f;bead.scale.y=.008+.026*f})
       }
     }
     // Wet mouth strands follow the same jaw envelope as the morph.
     if(!low&&(k==='swift'||k==='screamer')){
       const insect=k==='screamer',n=insect?7:4;
       const gel=material('saliva',0xb19c8d,null,92,0xffffff,.13);
       const enamel=material('tooth',0xb89972,null,26,0x928078,.1);
       const mouth=group(head,0,insect?-.18:-.245,insect?.12:.124);
       const palate=oval(mouth,ink,0,.005,-.041,insect?.101:.063,insect?.121:.065,.045);
       const tongue=oval(mouth,blood,0,insect?-.057:-.032,.002,insect?.07:.044,.021,.029);
       for(let j=0;j<n;j++){
         const a=j/(n-1)-.5;
         const strand=oval(mouth,gel,a*(insect?.18:.103),0,.045,.0019,.045,.0019);
         if(insect)oval(mouth,enamel,a*.198,.116-a*a*.15,.027,.008,.015+.013*abs(sin(83*j)),.008,a*.43);
         motions.push((t,b,w)=>{
           const stretch=.016*pulse(t*3)+.024*w;
           strand.scale.y=(insect?.106:.055)*(1-a*a*1.45)+stretch;
           strand.position.y=-stretch;strand.rotation.z=.071*sin(2.6*t+j*.63);
           tongue.position.y=(insect?-.062:-.038)-stretch
         })
       }
     }

     if(twin){head.rotation.y=-.42;head.scale.x*=-.91;head.scale.y*=1.06}
     return head
   }
   const sides=[-1,1];
   function hand(p,side,x,y,z){
     const palm=group(p,x,y,z);
     oval(palm,skin,0,-.056,0,.07,.118,.039);
     if(!low&&k!=='tough')for(let j=0;j<5;j++){
       const l=[.058,.091,.106,.094,.07][j];
       oval(palm,skin,(j-2)*.035,-.117-l*.72,.015,.014,l,.017,(j-2)*.105*side)
     }
     return palm
   }
   let head;
   if(k==='swift'){
     // Supine arch, four opposed planting phases and independent inverted head.
     const spine=sweep(body,'arc',skin,[[0,.84,-.56,.13,.12],[0,1.18,-.49,.255,.21],
       [0,1.51,-.26,.17,.16],[0,1.67,.015,.198,.19],[0,1.57,.29,.285,.23],
       [0,1.22,.51,.31,.18],[0,.99,.55,.123,.12],[0,.73,.55,.116,.088]],.025);
     const ribs=group(body,0,1.45,.18);
     oval(body,accent,0,1.2,.49,.294,.062,.207);
     for(let i=0;i<(low?2:6);i++)oval(ribs,i===0?accent:skin,0,.12-i*.053,i*.045,.253+i*.012,.046,.177);
     head=face(body,0,.71,.79,1.10);
     for(const side of sides)for(const fore of [false,true]){
       const dir=fore?1:-1,hip=group(body,side*.235,fore?1.27:1.15,dir*.45);
       const upper=sweep(hip,'upper'+dir,skin,[[0,-.66,0,.072,.074],[0,-.47,0,.067,.065],[0,-.22,.015,.105,.105],[0,0,0,.115,.107]]);
       const joint=group(hip,0,-.61,0);upper.add(joint);
       const shin=sweep(joint,'lower',skin,[[0,-.68,0,.048,.053],[0,-.54,.01,.049,.045],[0,-.23,0,.08,.087],[0,0,0,.074,.076]]);
       const foot=hand(shin,side,0,-.63,0);foot.rotation.x=-1.28;
       motions.push((t,b,w,yaw,step,walk)=>{
         const phase=step+(side*dir<0?PI:0)+(fore?.35:0);
         const reach=.29*walk*sin(phase),lift=.28*walk*max(0,cos(phase))**2;
         const y=hip.position.y-.04-lift,z=.24*dir+reach,r=Math.hypot(y,z);
         const bend=Math.acos(clamp(r/1.24,0,1));
         upper.rotation.x=-Math.atan2(z,y)-dir*bend;
         joint.rotation.x=dir*2*bend;
         hip.rotation.z=side*(.19+.074*sin(phase));
         foot.rotation.x=-dir*1.3-upper.rotation.x-joint.rotation.x
       })
     }
     motions.push((t,b,w,yaw)=>{spine.scale.x=1+.082*b;ribs.scale.z=1+.15*b;
       head.rotation.set(-.31-.16*w,yaw,PI+.048*sin(t*5),'YXZ')})
   }else if(k==='tough'){
     // A single continuous skin. Eleven pressure centres follow the painted
     // anatomy in UV space. No floating face meshes or repeated portraits.
     const tissue=material('membrane',0xffe8df,'fusion',48,0x81767a,.18,true).clone();
     motions.push((t,b,w,y,step,walk,rank,boss)=>{
       tissue.color.setHex(0xffe8df).lerp(accent.color,.19);
       tissue.emissive.copy(tissue.color)
     });
     const membrane=geometry('membrane',()=>{
       const points=[[.14,.46,.14,.18],[.36,.83,.09,.09],[.66,.89,.095,.135],
         [.86,.80,.08,.17],[.77,.59,.123,.102],[.556,.69,.09,.07],
         [.13,.26,.106,.125],[.31,.18,.093,.134],[.52,.10,.075,.082],
         [.90,.18,.1,.127],[.25,.64,.16,.084]];
       const waves=[[],[],[],[]];
       const mesh=surface(low?36:104,low?40:112,(u,v)=>{
         const x=u-.39,y=v-.504,along=x*.83-y*.56,across=x*.56+y*.83;
         const mouth=bell(along,.30)*bell(across,.074);
         const gums=bell(abs(across)-.098,.046)*bell(along,.32);
         const border=(1-(2*u-1)**16)*(1-(2*v-1)**16);
         const tension=[0,0,0];let flesh=0;
         points.forEach(([cx,cy,w,h],i)=>{
           const bump=bell(u-cx,w)*bell(v-cy,h);
           tension[i%3]+=bump;flesh+=bump
         });
         const dx=2.81*(u-.5)+.017*sin(36*v)+.021*sin(9*v);
         const dy=v*3.02+.017*sin(22*u+.7);
         const z=.082+border*(.079+.141*flesh+.086*gums-.074*mouth+
           .019*sin(61*u+sin(23*v)*3)*sin(27*v)+.089*bell(u-.37,.057)*bell(v-.837,.053));
         for(let i=0;i<3;i++)waves[i].push(dx,dy,z+.098*border*tension[i]);
         waves[3].push(dx,dy+border*across*.55*bell(along,.32)*bell(across,.155),z-.023*mouth*border);
         return [dx,dy,z,u,v,0,.93-.48*mouth+.1*gums]
       },false);
       mesh.morphAttributes.position=waves.map(a=>new T.Float32BufferAttribute(a,3));
       return mesh
     });
     const slab=part(body,membrane,tissue);
     const rear=part(body,membrane,tissue);rear.rotation.y=PI;rear.scale.z=.63;
     part(body,once('core',()=>new T.BoxGeometry(2.754,2.98,.052)),skin,0,1.51,0);
     for(const side of sides){
       const tendon=sweep(body,'edge',skin,[[0,0,0,.045,.09],[.04,.52,0,.083,.14],
         [0,1.44,0,.072,.124],[.016,2.52,0,.094,.129],[0,3.02,0,.035,.071]],.108);
       tendon.position.x=side*1.364;tendon.scale.x=side
     }

     head=group(body,-.34,2.5,.36);
     motions.push((t,b,w)=>{
       for(let i=0;i<3;i++){
         slab.morphTargetInfluences[i]=.1+.84*pulse(t*(1.5+i*.27)+i*2.03);
         rear.morphTargetInfluences[i]=.33+.29*sin(1.42*t+i*2)
       }
       slab.morphTargetInfluences[3]=.26+.25*b+.48*w;
       body.rotation.z=.014*sin(1.17*t)
     })
   }else if(k==='screamer'){
     oval(body,accent,0,.59,.115,.549,.141,.304);
     const larva=sweep(body,'larva',cloth,[[0,.02,-1.55,.04,.042],[0,.29,-1.23,.41,.51],
       [0,.46,-.92,.52,.62],[0,.58,-.41,.58,.65],[0,.71,-.14,.61,.49],
       [0,1.05,.09,.48,.36],[0,1.31,.08,.3,.21]],.04);
     head=face(body,0,1.46,.295,2.12);
     for(let i=0;i<5;i++){
       const s=oval(body,i===1?accent:skin,0,.46+.067*i,-1.36+.28*i,.34+i*.071,.39+i*.035,.26);
       motions.push(t=>{s.scale.x=(.34+i*.071)*(1+.14*pulse(t*4-i*1.25));s.position.x=.097*sin(t*3-i*.86)})
     }
     if(!low){
       const rims=new T.InstancedMesh(once('rimHole',()=>new T.TorusGeometry(1,.23,5,10)),skin,68);
       head.add(rims);rims.frustumCulled=false;
       const pores=new T.InstancedMesh(once('pore',()=>new T.SphereGeometry(1,8,5)),ink,68);
       const d=new T.Object3D();head.add(pores);pores.frustumCulled=false;
       const dots=Array.from({length:68},(_,i)=>{
         const x=.49*sin(i*53.7),y=.26+.49*((i*.618)%1);
         return [x*.284,y*.386,.255*Math.sqrt(1-x*x-y*y),.004+.009*abs(sin(i*41))]
       });
       motions.push(t=>{
         dots.forEach(([x,y,z,r],i)=>{
           d.position.set(x,y,z+.003);d.scale.setScalar(r*(.56+.55*pulse(5*t-19*y+i*.11)));
           d.lookAt(2*x,2*y,2*z);
           d.scale.z*=.29;d.updateMatrix();pores.setMatrixAt(i,d.matrix);
           d.scale.setScalar(r*1.08);d.updateMatrix();rims.setMatrixAt(i,d.matrix)
         });pores.instanceMatrix.needsUpdate=rims.instanceMatrix.needsUpdate=true
       });
       swarm(ink,38,(t,i,o)=>o.position.set(.92*sin(i*18+t*3)+.12*cos(t*17+i),
         1.1+.85*sin(i*9+t*2.1)+.12*sin(14*t+i),.84*cos(i+t*3)))
     }
     motions.push((t,b,w,yaw)=>{larva.scale.x=1+.06*b;head.rotation.set(-.18-.25*w,yaw*.52,.1*sin(t*2));head.position.y=1.38+.08*b})
   }else{
     const still=k==='still',duo=k==='brute',robe=k==='normal';
     const torso=sweep(body,'torso',cloth,duo?
       [[0,.52,0,.24,.19],[0,.9,0,.45,.33],[0,1.31,0,.42,.39],[0,1.78,0,.53,.36],[0,2.07,0,.53,.28],[0,2.27,0,.22,.16]]:
       [[0,.03,0,.52,.36],[0,.15,0,.49,.34],[0,.69,-.03,.384,.28],[0,1.23,0,.29,.22],
       [0,1.56,0,.26,.195],[0,1.81,0,.376,.25],[0,1.99,0,.447,.212],[0,2.13,0,.135,.124],[0,2.19,0,.094,.079]],duo?.028:.092);
     const belt=oval(body,accent,0,1.39,0,duo?.435:.298,.096,duo?.4:.235,.08);
     if(robe||gold)for(const side of sides){
       const trim=sweep(body,'seam',accent,[[0,1.4,.222,.022,.02],[.116,1.75,.254,.032,.017],[.23,2,.15,.036,.014],[.124,2.12,.06,.02,.012]]);
       trim.scale.x=side
     }
     if(robe||still){
       const throat=sweep(body,'throat',skin,[[0,1.94,.043,.11,.095],[0,2.11,.082,.129,.108],[0,2.31,.093,.092,.094]],.027);
       motions.push(t=>{throat.scale.z=1+.15*pulse(t*2.18);throat.position.y=.016*sin(t*2.18)});
       if(!low)for(let j=0;j<3;j++){
         const ridge=oval(body,cloth,0,1.65,.219,.078,.121,.041);
         motions.push(t=>{
           const p=t*1.46+j*2.05;
           ridge.position.set(.16*sin(.83*p+j),1.66+.16*cos(p),.186+.037*pulse(p));
           ridge.scale.z=.023+.035*pulse(p)
         })
       }
     }
     const neck=group(body,duo?-.21:0,still?1.96:2.09,.072);
     if(still||gold){
       // Keep the head in anatomical proportions under the long torso's anisotropic scale.
       const compensate=still?1.95/.6:3.3/1.485;
       const cradle=group(body,neck.position.x,neck.position.y,neck.position.z);
       cradle.scale.set(1,1/compensate,1);cradle.add(neck);neck.position.set(0,0,0);
       if(still)cradle.position.set(-.05,2.03,.12);
       else cradle.position.y=2.13;
     }
     oval(neck,skin,0,.14,0,.118,.294,.124);
     head=face(neck,0,still?.65:gold?.54:.414,still?.3:.114,duo?.88:1);
     if(still){
       // Continuous tissue from jaw to collar follows the tilted cervical joint.
       sweep(neck,'tornNeck',skin,[[0,-.09,0,.123,.126],[0,.17,.051,.122,.142],[0,.42,.138,.085,.084],[0,.61,.232,.122,.111]],.14);
       neck.rotation.z=1.42;
       for(let j=0;j<6;j++){
         const drip=oval(neck,skin,-.21,.36+.046*j,.096,.021,.025,.016);
         motions.push(t=>{const h=.15+.17*pulse(1.8*t+j);
           drip.scale.x=h*1.5;drip.position.x=-.18-h*1.5;drip.rotation.z=.11*sin(t*2+j)})
       }
     }
     if(duo){
       const second=face(body,.254,2.425,.215,.89,true);
       oval(body,skin,.24,2.204,.093,.14,.246,.136,-.31);
       oval(body,skin,.228,1.91,.027,.283,.388,.256,-.32);
       // Paired rib cages strain against one fused centre. Each has its own breathing phase.
       for(const side of sides){
         const cage=group(body,side*.208,1.68,.001);
         const half=sweep(cage,'ribMass',skin,[[0,-.68,0,.204,.25],[0,-.39,.052,.244,.32],
           [0,-.08,.06,.28,.349],[0,.222,.029,.325,.321],[0,.39,0,.235,.245],[0,.546,.04,.107,.13]],.036);
         const back=sweep(cage,'vertebrae',skin,[[0,-.64,-.165,.028,.03],[0,-.23,-.34,.04,.044],[0,.24,-.327,.05,.06],[0,.51,-.144,.025,.032]]);
         motions.push((t,b,w,y,step,walk)=>{
           const heave=sin(t*(side>0?2.33:1.55)+side*1.71);
           cage.rotation.z=-side*(.087+.075*heave);
           half.scale.z=1+.053*heave+.045*walk*sin(2*step-.54);
           cage.position.y=1.68+.027*heave
         })
       }
       sweep(body,'sternum',skin,[[0,.91,.27,.061,.042],[0,1.31,.348,.124,.092],[0,1.78,.36,.107,.061],[0,2.01,.26,.068,.059]],.105);
       const small=hand(body,-1,.095,1.19,.46);
       oval(body,skin,.055,1.31,.375,.072,.19,.122,.42);
       motions.push((t,b,w)=>{second.rotation.set(.29-.16*w,-.48+.23*b,-.29-.14*b);small.rotation.z=.48*sin(t*3.4)});
       if(!low)swarm(material('milk',0xe9e0bc,null,54,0xc8c1a7,.17),14,(t,i,o)=>{
         const u=(t*1.13+i*.618)%1;
         o.position.set(.09+u*.54*sin(i*4),1.34+.48*u-1.78*u*u,.39+.57*u);
         o.scale.setScalar((1-u)*(.4+1.1*pulse(t*2)))
       })
     }
     if(gold){
       const halo=part(body,once('nimbus',()=>new T.TorusGeometry(.64,.018,8,64)),shine,0,2.45,-.27);
       const halo2=part(body,halo.geometry,accent,0,2.45,-.255);
       halo2.scale.setScalar(1.26);
       motions.push((t,b,w,y,s,v,rank)=>{const radius=.91+.087*rank;halo.scale.set(radius*1.7,radius*.79,1);
       halo2.visible=rank>=4;halo2.scale.copy(halo.scale).multiplyScalar(1.19);body.position.y=.21+.047*sin(t*1.34)});
       for(const side of sides)for(let pair=0;pair<2;pair++){
         const wing=group(body,side*.23,1.87,-.185);
         const wm=material('feather',0xffde85,tex+'accent',38,0xffe198,.31);
         const n=low?4:10;
         for(let j=0;j<n;j++){
           const a=j/n;
           const feather=oval(wing,wm,side*(.32+.26*a),.43-.76*a,-.04*j,.082+.12/n,.78-.18*a,.04,-side*(.62+a*1.27))
           motions.push(t=>feather.rotation.x=.13*sin(t*1.26-a*1.8-pair*.6))
         }
         motions.push((t,b,w,y,s,v,rank)=>{wing.visible=!pair||rank>=3;wing.rotation.z=side*(-.41+.05*sin(t*1.4-pair*.4)-pair*.69);wing.scale.setScalar((.96+rank*.063)*(pair?.76:1))})
       }
     }
     for(const side of sides){
       const shoulder=group(body,side*(duo?.446:.374),1.96+(still?side*.14:0),0);
       sweep(shoulder,'sleeve',cloth,[[0,-.63,0,.117,.118],[0,-.49,0,.1,.1],[0,-.15,0,.137,.133],[0,0,0,.124,.119],[0,.07,0,.052,.056]],.052);
       const elbow=group(shoulder,0,-.58,0);
       sweep(elbow,'forearm',skin,[[0,-.56,0,.048,.045],[0,-.39,0,.063,.062],[0,-.16,0,.091,.083],[0,0,0,.078,.076]]);
       const palm=hand(elbow,side,0,-.54,0);
       if(still){
         shoulder.scale.y=side<0?1.49:.93;
         for(let j=0;j<3;j++){
           const drip=oval(palm,skin,(j-1)*.05,-.27,.02,.016,.14,.012);
           motions.push(t=>{drip.scale.y=.12+.094*pulse(t*2.2+j*1.9);drip.position.y=-.18-drip.scale.y})
         }
       }
       if(duo){
         const leg=group(body,side*.203,.89,0);
         oval(leg,skin,0,-.43,0,.175,.51,.193);
         oval(leg,skin,0,-.808,.088,.146,.115,.232);
         motions.push((t,b,w,y,step,walk)=>leg.rotation.x=side*sin(step)*.44*walk)
       }
       motions.push((t,b,w,y,step,walk)=>{
         shoulder.position.y=1.96+(still?side*.14:0)+.026*sin(t*1.6+side*.47);
         shoulder.rotation.z=side*(gold?.48:still?.31:duo?.16:.104)+.066*b;
         shoulder.rotation.x=duo?-.94+.16*side:still?.22*side-.25*w:-.15+.19*walk*side*sin(step)-.95*w;
         elbow.rotation.z=duo?-side*1.44:still?-side*(.74+.21*b):-.12*side;
         elbow.rotation.x=duo?.64:still?-.85+side*.45:-.15-.12*b;
         palm.rotation.z=side*(.18+.15*sin(t*1.8))
       })
     }
     motions.push((t,b,w,yaw,step,walk)=>{
       torso.scale.z=1+.034*b;belt.scale.z=(duo?.4:.235)*torso.scale.z;
       if(!gold)body.position.y=duo?.06*abs(sin(step))*walk:.014*b;
       if(still)neck.rotation.z=1.38+.37*Math.tanh(4*sin(.97*t));
       else neck.rotation.z=gold?0:duo?.24:.19+.14*Math.tanh(3*sin(.91*t));
       head.rotation.set(gold?0:.13-.24*w,yaw*.68,still?.31:.044*b,'YXZ');
       body.rotation.x=gold?0:.045+.118*w+(duo?.062*sin(step*2)*walk:0)
     })
   }
   function swarm(m,count,set){
     const points=new T.InstancedMesh(once('mote',()=>new T.SphereGeometry(.014,5,4)),m,count);
     const tmp=new T.Object3D();body.add(points);points.frustumCulled=false;
     motions.push(t=>{for(let i=0;i<count;i++){set(t,i,tmp);tmp.updateMatrix();points.setMatrixAt(i,tmp.matrix)}points.instanceMatrix.needsUpdate=true})
   }
   const shade=part(root,once('footprint',()=>new T.PlaneGeometry(1,1)),
     once('shadow',()=>new T.MeshBasicMaterial({color:0x020105,map:softDotTexture(),transparent:true,opacity:.78,depthWrite:false})),0,.026,0);
   shade.rotation.x=-PI/2;shade.scale.set(k==='tough'?4:2.05,k==='swift'?3.4:1.56,1);
   // One batched ornament mesh for each rank; geometry is never allocated during animation.
   if(!gold&&rank>1&&['normal','swift','brute'].includes(k)){
     const specs={
       normal:{2:[2,'strip',.20,1.20,.27],3:[5,'spike',.39,1.95,.10],4:[2,'collar',.27,2.05,.09],5:[3,'gate',.52,2.55,-.29]},
       swift:{2:[2,'strip',.26,1.38,-.22],3:[5,'spike',.13,1.68,0],4:[3,'thread',.34,.88,0],5:[1,'wheel',0,1.83,-.1]},
       brute:{2:[2,'fist',.55,1.23,.24],3:[2,'plate',.58,1.38,.16],4:[1,'face',0,2.25,-.35],5:[2,'crescent',.62,1.95,.05]}
     };
     const [n,form,xx,yy,zz]=specs[k][rank];
     const geo=once('rankShape:'+k+rank+low,()=>{
       if(form==='wheel'||form==='crescent')return new T.TorusGeometry(form==='wheel'?.52:.42,.047,5,low?10:20,form==='wheel'?4.9:3.6);
       if(form==='spike')return new T.ConeGeometry(.08,.57,5);
       if(form==='fist'||form==='face')return new T.SphereGeometry(form==='fist'?.27:.24,low?7:12,low?5:8);
       return new T.BoxGeometry(form==='collar'?.50:form==='thread'?.025:.14,form==='collar'?.22:form==='thread'?1.25:.63,form==='plate'?.23:.08);
     });
     const ornament=new T.InstancedMesh(geo,form==='face'||form==='fist'?skin:form==='gate'||form==='wheel'||form==='crescent'?blood:ink,n),obj=new T.Object3D();
     body.add(ornament);ornament.frustumCulled=false;
     for(let i=0;i<n;i++){
       const side=i%2?1:-1;
       obj.position.set(side*xx,yy,zz);obj.rotation.set(0,0,side*.22);
       if(form==='gate'){if(i===2){obj.position.set(0,yy+.32,zz);obj.rotation.z=PI/2;obj.scale.set(1,1.9,1);}}
       else if(form==='spike'){obj.position.x=xx+(i-(n-1)/2)*.10;obj.position.z=zz+(k==='swift'?(i-(n-1)/2)*.20:0);obj.rotation.z=(i-(n-1)/2)*.24;}
       else if(form==='thread'){obj.position.set(i===2?0:side*xx,yy,zz+(i-1)*.40);obj.rotation.z=i===2?PI/2:side*.65;}
       else if(form==='wheel'){obj.rotation.y=PI/2;}
       else if(form==='collar'){obj.rotation.z=side*.45;}
       else if(form==='strip'){obj.rotation.z=side*.76;}
       else if(form==='crescent'){obj.rotation.y=side*.65;obj.rotation.z=side*.65;}
       obj.updateMatrix();ornament.setMatrixAt(i,obj.matrix);
     }ornament.instanceMatrix.needsUpdate=true;
     motions.push((t,b,w)=>{ornament.rotation.z=.035*b+.2*w;});
   }
   return {root,head,ownedMaterials:[accent],animate(t,w,yaw,step,walk,rank,boss){
     const b=sin(t*2.37+.51*sin(t*.87))*.63+.37*sin(t*4.12);
     const tint=gold?0xffdc85:boss?0xb24c42:RANK_COLORS[rank-1];
     for(const m of tints){m.color.setHex(tint).multiplyScalar(gold?1:.53);m.emissive.copy(m.color)}
     for(const fn of motions)fn(t,b,w,yaw,step,walk,rank)
   }}
 }
 const enabled=!!renderer.getContext&&query.get('classic')!=='1';
 const layer=new T.Group();layer.name='apparitions';layer.visible=false;scene.add(layer);
 function releaseVisualRig(a){
   a.root.removeFromParent?.();if(a.root.parent)a.root.parent.remove(a.root);
   a.root.traverse(o=>{if(o.isInstancedMesh)o.dispose?.();});for(const m of a.ownedMaterials||[])m.dispose();
 }
 function acquire(k,low,rank=1,detail=2){
   const custom=window.ToukokuEnemyVisuals?.supports(k);
   const id=k!=='god'?k+':'+rank+':'+detail:k+low;
   if(!pools.has(id))pools.set(id,{items:[],cursor:0});
   const pool=pools.get(id),i=pool.cursor++;
   if(!pool.items[i]){
     const a=rig(k,low,rank,detail);pool.items.push(a);layer.add(a.root)
   }
   return pool.items[i]
 }
 const focus=new WeakMap();
 function draw(){
   if(!enabled||!challenge.active){moveFaces();renderScene();return}
   for(const pool of pools.values())pool.cursor=0;
   layer.visible=true;
   let fine=0;const fineMax=[2,1,1,0][softwareGL?3:(perfStats.autoStage||0)];
   try{
     for(const g of challenge.ghosts){
       const o=g.obj;
       if(!o||!o.visible)continue;
       const k=g.isBoss?g.bossKindId:g.kind;
       if(!keys.includes(k))continue;
       const low=g.renderKind==='lod';
       const rank=g.profile?.rank||1;
       const detail=low||g.distNow>24?0:(g.distNow<=8*(g.isBoss?2:1)&&fine<fineMax?(fine++,2):1);
       const a=acquire(k,k==='god'?low:detail===0,rank,detail),r=a.root;
       hidden.push(o);shown.push(r);o.visible=false;r.visible=true;
       let st=pose.get(g);
       const now=game.elapsed,angle=Math.atan2(player.x-g.x,player.z-g.z)-g.ry;
       const target=clamp(Math.atan2(sin(angle),cos(angle)),k==='swift'?-2.75:-1.45,k==='swift'?2.75:1.45);
       if(!st||st.k!==k||now<st.last||st.generation!==g.respawnCount){
         st={k,generation:g.respawnCount,last:now,time:g.index*1.73,step:0,yaw:target,ry:g.ry,wind:0,walk:0};pose.set(g,st)
       }
       const dt=clamp(now-st.last,0,.15);st.last=now;
       if(!(k==='still'&&g.watched&&!(g.lureUntil>now)&&!g.isBoss)){
         let wind=g.atkPhase===1?clamp(1-g.atkT/Math.max(.01,g.atkDef?.windup||.6),0,1):0;
         if(g.casting){for(const a of hunt.arts||[])if(a.g===g&&!a.fired)wind=Math.max(wind,clamp((now-a.start)/Math.max(.01,a.def.delay),0,1));}
         st.wind+=((k==='god'?(g.atkPhase===1||g.casting?1:0):wind)-st.wind)*(1-exp(-13*dt));
         st.time+=dt;st.walk+=(min(1,(g.speedNow||0)/2)-st.walk)*(1-exp(-10*dt));
         st.step+=dt*(k==='swift'?11:k==='brute'?4:6)*st.walk;
         st.yaw+=(target-st.yaw)*(1-exp(-10*dt));st.ry+=Math.atan2(sin(g.ry-st.ry),cos(g.ry-st.ry))*(1-exp(-16*dt))
       }
       r.position.set(g.x,g.dead?o.position.y:groundHeightAt(g.x,g.z),g.z);
       // Keep the nearest protrusions behind the camera's near plane at contact.
       // Offset only the rendering, never the actor, attack origin, or telegraph.
       const dx=g.x-camera.position.x,dz=g.z-camera.position.z,d=Math.hypot(dx,dz);
       const extension=({swift:1.15,screamer:1.12,normal:.61,still:.78,brute:.81,tough:.7,god:.61})[k]*g.scaleX+.16;
       if(k==='god'&&d>.001&&d<extension){
         const offset=(extension-d)/d;r.position.x+=dx*offset;r.position.z+=dz*offset
       }
       r.rotation.set(g.dead?o.rotation.x:0,k==='god'?st.ry:g.ry,g.dead?o.rotation.z:0,'YXZ');
       if(k!=='god'&&!g.dead&&!g.watched&&!g.atkPhase&&!g.casting){const hit=clamp(1-(now-(g.visualHitAt??-9))/.16,0,1);r.rotation.z=.055*hit*Math.sin(g.visualHitDir||0);}
       r.scale.set(g.scaleX,g.scaleY,g.scaleX);
       const hard=k==='tough'&&g.armorUntil>game.elapsed;
       if(hard){if(st.hardTime==null)st.hardTime=st.time}
       else st.hardTime=null;
       a.animate(st.time,st.wind,st.yaw,st.step,st.walk,rank,g.isBoss,{hard,hardTime:st.hardTime});
       focus.set(g,a.head)
     }
     renderScene()
   }finally{
     for(const o of hidden)o.visible=true;
     for(const r of shown)r.visible=false;
     shown.length=hidden.length=0;layer.visible=false;
     let spare=0;for(const pool of pools.values())spare+=pool.items.length-pool.cursor;
     if(spare>8)for(const [id,pool] of pools){if(pool.items.length>pool.cursor){releaseVisualRig(pool.items.pop());if(!pool.items.length)pools.delete(id);break;}}
   }
 }
 // Standalone inspection stage. No gameplay state, saves, or spawns are changed.
 async function study(){
   await prepare();
   const room=new T.Scene(),cam=new T.PerspectiveCamera(52,1,.055,90);
   room.name='toukoku-study';room.background=new T.Color(0x13191e);room.fog=new T.FogExp2(0x13191e,.019);
   const fill=new T.HemisphereLight(0x95accb,0x44333c,.6);
   const key=new T.DirectionalLight(0xffebe0,1.45),rim=new T.DirectionalLight(0x91cfff,1.8);
   key.position.set(4,6,3);rim.position.set(-2,3,-4);room.add(fill,key,rim);
   const ground=part(room,new T.PlaneGeometry(150,150),new T.MeshPhongMaterial({color:0x25292e}));
   ground.rotation.x=-PI/2;
   const panel=document.createElement('div');
   panel.id='study';panel.style.cssText='position:absolute;inset:0;z-index:9999;pointer-events:auto;color:white;font:13px sans-serif';
   const select=(id,names)=>'<select id="'+id+'" style="padding:6px;color:white;background:#151b22;border:1px solid #55616c;border-radius:5px">'+names.map(n=>'<option>'+n+'</option>').join('')+'</select>';
   panel.innerHTML='<div style="position:absolute;top:6px;left:8px;right:6px;display:flex;gap:4px;flex-wrap:wrap">'+
    select('species',['白装束','焚児','混漢','肉壁','忌蟲','嫻死','神'])+select('rankView',[1,2,3,4,5].map(n=>'ランク '+n))+
    select('distance',['全身','1m','3m','5m','10m','20m'])+select('action',['接近','静止','予兆','注視'])+
    select('lightView',['明所','夜間'])+'<button id="faceZoom">顔</button><button id="freezeRig">停止</button>'+'<a href="./" style="color:white;padding:6px">戻る</a></div>'+
    '<div style="position:absolute;bottom:7px;left:10px">向き <input id="turnView" type="range" min="-180" max="180" value="0"> <span id="meter"></span></div>';
   $('app').appendChild(panel);
   for(const el of $('app').children)if(el!==panel&&el!==$('gl')&&!el.contains($('gl')))el.style.display='none';
   $('gl').style.cssText='display:block;visibility:visible;position:absolute;inset:0;opacity:1;z-index:500';
   let zoom=false,paused=false;
   $('faceZoom').onclick=()=>{$('faceZoom').textContent=(zoom=!zoom)?'全体':'顔'};
   $('freezeRig').onclick=()=>{$('freezeRig').textContent=(paused=!paused)?'再開':'停止'};
   const models={};let last=0,clock=0,count=0,since=0;
   function show(ms){
     const k=keys[$('species').selectedIndex],kind=CHALLENGE_KINDS[k];
     const rank=$('rankView').selectedIndex+1,mode=$('action').selectedIndex;
     const x=k==='god'?1.485:kind.scaleX,y=k==='god'?3.3:kind.scaleY;
     const custom=window.ToukokuEnemyVisuals?.supports(k);
     const height=(custom?window.ToukokuEnemyVisuals.height(k,rank):(k==='swift'?1.9:k==='screamer'?2.3:3.05))*y;
     const dist=[max(2.9,height*(k==='swift'?1.95:1.60)),1,3,5,10,20][$('distance').selectedIndex];
     const modelKey=k!=='god'?k+':'+rank:k;
     if(!models[modelKey]){models[modelKey]=rig(k,false,rank,2);room.add(models[modelKey].root)}
     for(const id in models)models[id].root.visible=id===modelKey;
     const idle=Object.keys(models).filter(id=>id!==modelKey);if(idle.length>1){const old=idle[0];releaseVisualRig(models[old]);delete models[old];}
     const a=models[modelKey],angle=Number($('turnView').value)*PI/180;
     const dt=min(.1,(ms-last)/1000);last=ms;
     if(!paused&&mode!==1&&!(mode===3&&k==='still'))clock+=dt;
     a.root.scale.set(x,y,x);a.root.rotation.y=angle;
     a.animate(clock,mode===2?1:0,k==='swift'?clamp(-angle,-2.75,2.75):0,clock*(k==='swift'?11:4),mode===0?1:0,rank,false,{hard:k==='tough'&&rank===1&&mode===2});
     const night=$('lightView').selectedIndex;
     fill.intensity=night?.24:.6;key.intensity=night?.29:1.45;rim.intensity=night?.68:1.8;
     cam.aspect=view.w/view.h;cam.updateProjectionMatrix();
     cam.position.set(0,$('distance').selectedIndex?1.62:height*.46,dist);
     if(zoom){
       a.head.getWorldPosition(cam.position);
       cam.position.z+=k==='tough'?1.88:k==='screamer'?2.39:k==='god'?1.94:1.18
     }
     renderer.info.reset();renderer.render(room,cam);count++;
     if(ms-since>800){$('meter').textContent=Math.round(count*1000/(ms-since))+' fps ／ '+renderer.info.render.triangles+' 三角形 ／ '+renderer.info.render.calls+' draws';since=ms;count=0}
     requestAnimationFrame(show)
   }
   requestAnimationFrame(show)
 }
 return {draw,focus,study,inspect:query.get('study')==='1'}
})();

startup=(apparitions.inspect?apparitions.study():titleSetup()).catch(e=>{bootError=e;issue(e)});
if(!apparitions.inspect)frame();

function population(n,area){return area===ARENA_INDEX?ARENA_GHOSTS:n}
