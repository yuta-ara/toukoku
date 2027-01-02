/* Maze runtime. The navigation window follows the logical position; world-space
   coordinates stay stable so existing weapon/ally trajectories survive streaming. */
const MazeWorld=(()=>{
 const R=MazeRules, BEST='toukoku.maze.best.v1';
 let kit=null, retry=null, serial=0;
 const active=()=>runMode==='maze'&&!!hunt?.maze;
 const state=()=>hunt.maze;
 const cell=(x,z)=>[Math.floor(x/32),Math.floor(-z/32)];
 const levelText=l=>l.log<16?l.value.toLocaleString("ja-JP"):l.log<240?fmtNum(l.value):(10**(l.log%1)).toFixed(2)+'×10^'+Math.floor(l.log);
 function readBest(){try{const b=JSON.parse(localStorage.getItem(BEST)||'null');if(b?.v===1&&b.byJob&&(!b.overall||Number.isSafeInteger(b.overall.kills)))return b}catch{}return {v:1,overall:null,byJob:{}}}
 function create(){const seed=retry??new Uint32Array(1).map(()=>Math.floor(Math.random()*4294967296))[0];retry=null;
  return {id:++serial,seed,meters:0,steps:0,next:R.levelFor(0),maxK:0,revision:0,chunks:new Map(),slots:new Map(),ended:false,serial:0,render:null,spawnAt:0}};
 function contains(x,z,r=0){if(!active())return false;const s=state(),d=Math.max(0,r);for(const [dx,dz] of [[0,0],[d,0],[-d,0],[0,d],[0,-d]]){const [i,j]=cell(x+dx,z+dz);if(!s.chunks.has(R.key(i,j))||i+j<Math.max(0,s.maxK-4))return false}return true}
 function clampX(x){return clamp(x,NAV_O+1,NAV_O+(NAV_NX-1)*NAV_STEP-1)}
 function clampZ(z){return clamp(z,NAV_ZO+1,NAV_ZO+(NAV_NZ-1)*NAV_STEP-1)}
 async function loadKit(){if(kit)return kit;const data=await fetch('assets/maze/kit-v1.json').then(r=>{if(!r.ok)throw Error('迷宮の素材を読み込めません');return r.json()});
  kit={};for(const [name,p] of Object.entries(data.parts)){
   const base=new THREE.BufferGeometry();base.setAttribute('position',new THREE.Float32BufferAttribute(p.positions,3));base.setIndex(p.indices);const g=base.toNonIndexed();base.dispose();g.computeVertexNormals();
   const pos=g.attributes.position,normal=g.attributes.normal,uv=[],colors=[];for(let i=0;i<pos.count;i++){const y=pos.getY(i),x=pos.getX(i),z=pos.getZ(i);if(Math.abs(normal.getY(i))>.6)uv.push(x/3,z/3);else uv.push((Math.abs(normal.getX(i))>.6?z:x)/2,y/2);
    const shade=.62+.36*Math.min(1,y/3);colors.push(shade,shade,shade)}
   g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.userData.shared=true;kit[name]=g
  }return kit
 }
 function retire(g){hideTelegraph(g);releaseChallengeRender(g);g.dead=true;g.mazeRetired=true;if(hunt.lastHit===g)hunt.lastHit=null}
 function refreshWindow(){
  const s=state(),next=R.windowFor(s.maxK),wanted=new Set(next.map(c=>c.key));
  for(const [k,c] of s.chunks)if(!wanted.has(k)){s.chunks.delete(k);for(const slot of c.slots){if(slot.g&&!slot.g.dead){if(Math.hypot(slot.g.x-player.x,slot.g.z-player.z)>64)retire(slot.g);else {slot.orphan=true;continue}}s.slots.delete(slot.id)}}
  for(const c of next)if(!s.chunks.has(c.key)){const p=R.planChunk(s.seed,c.i,c.j);s.chunks.set(c.key,p);for(const slot of p.slots)s.slots.set(slot.id,slot)}
  if(s.render){W.group.remove(s.render);s.render.traverse(o=>{if(o.isInstancedMesh)o.dispose?.()})}
  s.render=new THREE.Group();W.group.add(s.render);W.colliders.length=0;
  const batches=new Map(),pose=new THREE.Object3D();
  function part(name,x,z,rot=0,y=0,sx=1,sy=1,sz=1){const d=Math.hypot(x-player.x,z-player.z);if(d>115)return;if(d>75){if(name.startsWith('arch'))name='arch-low';else if(name.startsWith('wall'))name='wall-low';else if(!['floor','ceiling'].includes(name))return;}if(!batches.has(name))batches.set(name,[]);pose.position.set(x,y,z);pose.rotation.set(0,rot,0);pose.scale.set(sx,sy,sz);pose.updateMatrix();batches.get(name).push(pose.matrix.clone())}
  s.lamps=[];const edges=new Map();for(const c of s.chunks.values()){if(c.k<Math.max(0,s.maxK-4))continue;
   const x=c.i*32+16,z=-c.j*32-16;part('floor',x,z,0,-.06,32,.12,32);for(let a=0;a<4;a++)for(let b=0;b<4;b++)if(R.draw(s.seed,c.id+'roof'+a+','+b)>.25)part('ceiling',c.i*32+a*8+4,-c.j*32-b*8-4,0,7.25,8,.24,8);
   for(const e of c.edges){const open=e.open&&(!e.neighbor||(s.chunks.has(e.neighbor)&&e.neighborK>=Math.max(0,s.maxK-4)));edges.set(e.id,{...e,open})}
  }
  for(const e of edges.values()){
   const rot=e.v==='V'?Math.PI/2:0,x=e.x,z=-e.n,variant=R.draw(s.seed,e.id+'mesh');
   const collider=(offset,w,depth,height)=>addCollider(x+Math.cos(rot)*offset,z-Math.sin(rot)*offset,w,depth,{ry:rot,bottomY:0,topY:height});
   if(e.open){part('arch'+Math.floor(variant*3),x,z,rot);collider(-3.5,1,.8,7.2);collider(3.5,1,.8,7.2);
    // The overhead lintel blocks high projectiles but never walking bodies.
    addCollider(x,z,6,.8,{ry:rot,bottomY:4.5,topY:7.2});
    if(variant>.45){const px=x+Math.cos(rot)*3.47+Math.sin(rot)*.66,pz=z-Math.sin(rot)*3.47+Math.cos(rot)*.66;part('lantern'+(variant>.77?1:0),px,pz,rot,1.8);part('ember',px,pz,rot,2.20,.22,.28,.22);s.lamps.push({x:px,z:pz})}
   }else{part('wall'+Math.floor(variant*4),x,z,rot);collider(0,8,.6,5.6);
    if(variant>.68)part('pier'+(variant>.85?1:0),x,z,rot,0,1,1,1);
    if(variant<.12){const px=x+Math.sin(rot)*.72,pz=z+Math.cos(rot)*.72;part('rubble'+Math.floor(variant*25),px,pz,rot);addCollider(px,pz,1.5,.8,{ry:rot,topY:1,bottomY:0})}
   }
  }
  for(const [name,matrices] of batches){const geo=s.geo[name]||kit[name],mat=s.mat[name==='floor'?'floor':name==='ceiling'?'ceiling':name==='ember'?'ember':'stone'];const m=new THREE.InstancedMesh(geo,mat,matrices.length);matrices.forEach((a,i)=>m.setMatrixAt(i,a));m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.receiveShadow=name==='floor';m.castShadow=false;s.render.add(m)}
  // Keep coordinate systems independent for the northward and eastward axes.
  const center=s.maxK*16;NAV_STEP=2;NAV_O=Math.floor((center-208)/2)*2;NAV_ZO=Math.floor((-center-208)/2)*2;NAV_NX=NAV_NZ=209;GRID_O=NAV_O;GRID_STEP=NAV_STEP;
  W.colHashFor=navForColliders=challenge.reachableFor=-1;navGrid=null;challenge.reachableCells=null;minimapCache={};shikiSafeCells.clear();
  for(const g of challenge.ghosts){g.path=null;g._losAt=null}
  s.revision++
 }
 async function setup(){
  await loadKit();newWorld();const s=state();W.worldR=210;W.shape='square';W.mapRuntime={definition:{id:'maze',name:'迷宮',size:416,designSize:416},areaIndex:0,layers:[],links:[],surface:{half:208,contains,heightAt:()=>0,slopeMultiplier:()=>1,canWalk:(x,z,nx,nz,r=0)=>contains(nx,nz,r),wallBlocked:(x,z)=>!contains(x,z),canSee:(x,z,nx,nz)=>contains(nx,nz)}};
  const tex=async path=>{const t=await new THREE.TextureLoader().loadAsync(path);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=2;return t};
  const [stone,floor]=await Promise.all([tex('assets/map-textures/ch01_wall_moss_concrete.webp'),tex('assets/map-textures/ch07_ground_stone_pavement.webp')]);
  floor.repeat.set(8,8);
  s.mat={stone:new THREE.MeshLambertMaterial({color:0x9f9994,map:stone,vertexColors:true}),floor:new THREE.MeshLambertMaterial({color:0x827a70,map:floor}),ceiling:new THREE.MeshLambertMaterial({color:0x63594d,map:stone}),ember:new THREE.MeshBasicMaterial({color:0xff6330})};
  s.geo={floor:new THREE.BoxGeometry(1,1,1),ceiling:new THREE.BoxGeometry(1,1,1),ember:new THREE.BoxGeometry(1,1,1)};
  W.playerSpawns=[{x:4,z:-4}];W.ghostSpawns=[{x:12,z:-4}];
  MAPS.maze={...MAPS.world,name:'迷宮',bg:0x30373e,fog:[0x3d464b,14,48],hemiSky:0xadb9c5,hemiGround:0x51443c,hemiInt:1.75,moon:0xc1d8ef,moonInt:.6,weather:'dark'};
  game.mapKey='maze';player.x=4;player.z=-4;s.lastCell='0,0';s.lights=Array.from({length:2},()=>{const l=new THREE.PointLight(0xff8c42,15,8,2);l.castShadow=false;W.group.add(l);return l});refreshWindow();applyEnv('maze');buildSafeVisuals();updateLampBudget(true);
 }
 function spawn(slot,steps){const s=state(),x=slot.x,z=slot.z,i=s.serial++,gs=1;
  const g={gt:GHOST_TYPES[i%9],obj:null,parts:null,renderKind:null,renderSlot:null,x,z,ry:R.draw(s.seed,slot.id+'ry')*6.28,homeX:x,homeZ:z,district:'迷宮',state:'wander',awareness:0,tx:x,tz:z,lastX:x,lastZ:z,lastAgo:99,clueAgo:99,seesNow:false,phase:0,stepT:0,hp:7,maxHp:7,dead:false,deadT:0,respawnT:0,staggerT:0,powerMul:1,respawnCount:0,wanderT:10,wanderToward:false,speedNow:0,patrolPauseT:.2,cueT:3,flankT:0,flankSide:i%2?1:-1,searchQueue:null,searchBuilt:false,searchPauseT:0,hideCheckT:0,stuckT:0,stuckX:x,stuckZ:z,sizeVar:gs,scaleX:gs,scaleY:gs,distNow:dist2d(x,z,player.x,player.z),index:i,areaIdx:0,mazeSlot:slot.id,mazeSpawnSteps:steps};
  applyKindToGhost(g,slot.kind);if(slot.saved){g.hp=slot.saved.hp;g.x=slot.saved.x;g.z=slot.saved.z}
  slot.g=g;slot.status='live';challenge.ghosts.push(g);pickChallengeWanderTarget(g);
 }
 function initial(){const s=state();hunt.world=challenge.ghosts;hunt.seeds=[];challengeReachableCells();for(const slot of s.chunks.get('0,0').slots)spawn(slot,0);game.ghostCount=challenge.ghosts.length;assignChallengeRender(true)}
 function addTravel(m){if(active()&&!state().ended&&game.mode==='playing')state().meters+=Math.max(0,m)}
 function step(){
  if(!active()||state().ended)return;const s=state(),steps=R.stepsFor(s.meters);
  if(steps!==s.steps){s.steps=steps;s.next=R.levelFor(steps)}
  const [i,j]=cell(player.x,player.z),cellKey=R.key(i,j);if(cellKey!==s.lastCell){s.lastCell=cellKey;s.maxK=Math.max(s.maxK,i+j);refreshWindow();challengeReachableCells()}
  for(let k=challenge.ghosts.length-1;k>=0;k--){const g=challenge.ghosts[k],slot=s.slots.get(g.mazeSlot),d=dist2d(player.x,player.z,g.x,g.z);
   if(g.dead&&(g.deadT<=0||g.mazeRetired)){releaseChallengeRender(g);challenge.ghosts.splice(k,1);if(slot){slot.g=null;if(slot.orphan)s.slots.delete(slot.id)}continue}
   if(!g.dead&&!contains(g.x,g.z,.2)){retire(g);if(slot)slot.status='retired';continue}
   if(!g.dead&&d>64&&g.state!=='chase'){if(slot?.orphan)s.slots.delete(slot.id);else if(slot){slot.saved={hp:g.hp,x:g.x,z:g.z,steps:g.mazeSpawnSteps};slot.status='sleep';slot.x=g.x;slot.z=g.z;slot.g=null}retire(g);challenge.ghosts.splice(k,1)}
  }
  if(s.steps>0&&game.elapsed>=s.spawnAt){s.spawnAt=game.elapsed+.12;let available=Math.min(2,R.MAX_ACTIVE-challenge.ghosts.length);
   const candidates=[...s.slots.values()].filter(slot=>slot.status==='new'||slot.status==='sleep').sort((a,b)=>Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z));
   for(const slot of candidates){if(available<=0)break;const d=dist2d(slot.x,slot.z,player.x,player.z);if(d<12||d>(slot.status==='sleep'?48:30)||!contains(slot.x,slot.z,.8)||pointBlocked(slot.x,slot.z,.8,true)||!isReachableGround(slot.x,slot.z)||challenge.ghosts.some(g=>!g.dead&&dist2d(g.x,g.z,slot.x,slot.z)<2.4))continue;
    if(slot.status==='new'&&enemyInViewPoint(slot.x,slot.z)&&!slot.warn){slot.warn=game.elapsed+1;spawnHitBurst(slot.x,0.65,slot.z,9);notifyHunt('怪異が現れる',.8);continue}
    if(slot.warn&&game.elapsed<slot.warn)continue;
    spawn(slot,slot.saved?.steps??s.steps);available--
   }
  }
  game.ghostCount=challenge.ghosts.length;
  if(game.elapsed>=(s.lightAt||0)){s.lightAt=game.elapsed+.2;const near=s.lamps.slice().sort((a,b)=>dist2d(a.x,a.z,player.x,player.z)-dist2d(b.x,b.z,player.x,player.z));s.lights.forEach((l,i)=>{const p=near[i];l.visible=!!p&&dist2d(p.x,p.z,player.x,player.z)<14;if(p)l.position.set(p.x,2.3,p.z)})}
 }
 function enemyInViewPoint(x,z){const dx=x-player.x,dz=z-player.z,yaw=camYawNow();return (-Math.sin(yaw)*dx-Math.cos(yaw)*dz)>Math.hypot(dx,dz)*.65&&hasLOS(player.x,player.z,x,z)}
 function killed(g){const slot=state().slots.get(g.mazeSlot);if(slot){slot.status='killed';if(R.draw(state().seed,slot.id+'heal')<.15)spawnSupplyDrop(g.x,g.z,'heal')}}
 function finish(){const s=state();if(s.ended)return s.result;s.ended=true;const r={kills:weapon.kills,steps:s.steps,seconds:Math.floor(game.liveSeconds||0),seed:s.seed,job:selectedHero,generatorVersion:1,endedAt:Date.now()};s.result=r;const b=readBest();if(!DEBUG_MODE&&!runSaveTainted){if(!b.overall||r.kills>b.overall.kills)b.overall=r;if(!b.byJob[r.job]||r.kills>b.byJob[r.job].kills)b.byJob[r.job]=r;try{localStorage.setItem(BEST,JSON.stringify(b))}catch{r.saveFailed=true}}return r}
 function guide(){const s=state(),[i,j]=cell(player.x,player.z),p=s.chunks.get(R.key(i,j));if(!p)return null;const a=clamp(Math.floor((player.x-i*32)/8),0,3),b=clamp(Math.floor((-player.z-j*32)/8),0,3),start=b*4+a,paths=new Map([[start,[]]]),queue=[start];
  for(let k=0;k<queue.length;k++){const cur=queue[k];for(const e of p.edges)if(e.open&&e.a!=null&&(e.a===cur||e.b===cur)){const n=e.a===cur?e.b:e.a;if(!paths.has(n)){paths.set(n,[...paths.get(cur),n]);queue.push(n)}}}
  let chosen=null;for(const e of p.edges)if(e.open&&e.neighborK===p.k+1){const room=e.v==='V'?Math.floor((e.n-j*32)/8)*4+3:12+Math.floor((e.x-i*32)/8);const path=paths.get(room);if(path&&(!chosen||path.length<chosen.path.length))chosen={e,path}}
  if(!chosen)return null;const {e,path}=chosen;return path.length?{x:i*32+(path[0]%4)*8+4,z:-(j*32+Math.floor(path[0]/4)*8+4),exit:e}:{x:e.x+(e.v==='V'?1:0),z:-e.n-(e.v==='H'?1:0),exit:e};
 }
 function drawMap(cv,wide=minimapZoom){const c=cv.getContext('2d'),S=cv.width||168,r=wide?80:35,scale=S/(2*r),mx=x=>S/2+(x-player.x)*scale,mz=z=>S/2+(z-player.z)*scale;c.clearRect(0,0,S,S);c.fillStyle='#0c1217';c.fillRect(0,0,S,S);c.fillStyle='#293138';for(const ch of state().chunks.values())if(ch.k>=state().maxK-4)c.fillRect(mx(ch.i*32),mz(-(ch.j+1)*32),32*scale,32*scale);
  c.fillStyle='#a9a294';for(const w of W.colliders)if(w.bottomY<2)c.fillRect(mx(w.x1),mz(w.z1),Math.max(1,(w.x2-w.x1)*scale),Math.max(1,(w.z2-w.z1)*scale));c.fillStyle='#d96257';for(const g of challenge.ghosts)if(!g.dead){c.beginPath();c.arc(mx(g.x),mz(g.z),2,0,6.29);c.fill()}c.save();c.translate(S/2,S/2);c.rotate(-player.yaw);c.fillStyle='#f5edce';c.beginPath();c.moveTo(0,-6);c.lineTo(4,4);c.lineTo(-4,4);c.fill();c.restore();c.fillStyle='#ff9e55';c.font='bold 12px sans-serif';c.fillText('北東 ↗',S-51,15);const q=guide();if(q){c.fillStyle='#ff9e55';c.beginPath();c.arc(mx(q.exit.x),mz(-q.exit.n),3,0,7);c.fill()}}
 return {active,state,create,setup,contains,clampX,clampZ,initial,addTravel,step,killed,finish,readBest,levelText,drawMap,guide,retry:()=>{retry=state().seed}};
})();
