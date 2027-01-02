/* Maze V2: deterministic finite layers, streamed visual chunks, stable encounter IDs. */
const MazeWorld=(()=>{
 const R=MazeRules,L=MazeLayout,BEST='toukoku.maze.best.v2';
 let kit=null,retry=null,serial=0;
 const active=()=>runMode==='maze'&&!!hunt?.maze;
 const state=()=>hunt.maze;
 const levelText=l=>l.log<16?l.value.toLocaleString('ja-JP'):(10**(l.log%1)).toFixed(2)+'×10^'+Math.floor(l.log);
 function readBest(){try{const b=JSON.parse(localStorage.getItem(BEST)||'null');if(b?.v===2&&b.byJob)return b}catch{}return {v:2,overall:null,byJob:{}}}
 function create(){const seed=retry??Math.floor(Math.random()*4294967296);retry=null;return {id:++serial,seed,layer:1,xp:0,heroLevel:R.heroLevel(0),meters:0,steps:0,next:R.levelFor(0),serial:0,ended:false,slots:new Map(),spawnAt:0,transition:false}}
 const contains=(x,z,r=0)=>!!state()?.layout?.contains(x,z,r);
 const clampX=x=>clamp(x,state().layout.minX,state().layout.maxX);
 const clampZ=z=>clamp(z,state().layout.minZ,state().layout.maxZ);
 function entryYaw(){const p=state().layout,q=p.main.find(q=>L.dist(q,p.start)>6)||p.exit;return Math.atan2(p.start.x-q.x,p.start.z-q.z)}
 async function loadKit(){if(kit)return kit;const data=await fetch('assets/maze/kit-v2.json').then(r=>{if(!r.ok)throw Error('迷宮の素材を読み込めません');return r.json()});
  kit={};for(const [name,p] of Object.entries(data.parts)){
   const base=new THREE.BufferGeometry();base.setAttribute('position',new THREE.Float32BufferAttribute(p.positions,3));base.setIndex(p.indices);const g=base.toNonIndexed();base.dispose();g.computeVertexNormals();
   const pos=g.attributes.position,normal=g.attributes.normal,uv=[],colors=[];for(let i=0;i<pos.count;i++){const y=pos.getY(i),x=pos.getX(i),z=pos.getZ(i);if(Math.abs(normal.getY(i))>.6)uv.push(x/3,z/3);else uv.push((Math.abs(normal.getX(i))>.6?z:x)/2,y/2);
    const shade=.62+.36*Math.min(1,y/3);colors.push(shade,shade,shade)}
   g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.userData.shared=true;kit[name]=g
  }return kit
 }

 // Every region uses its own ground, walls, Sculta objects and light colour.
 const themes=[
 ['苔の洞窟','ch04_ground_moss_lava','ch04_wall_wind_cave','cave-spire','cave-boulder',0x899b77,0x99c59a,0x82b76d],
 ['水没した祭殿','ch08_ground_black_water','ch10_ground_stone_floor','temple-column','temple-altar',0x7c9e9f,0x8cb5c4,0x8be2e8],
 ['焼けた神社','ch07_ground_stone_pavement','common_wall_dark_wood','shrine-post','shrine-gate',0x9f8374,0xb48e80,0xff8b38],
 ['廃工場','ch06_ground_cracked_pavement','ch02_wall_factory_concrete','factory-frame','factory-block',0xaaa49a,0xa4a8a1,0xa9d6dc],
 ['白い霊廟','ch10_ground_stone_floor','ch10_wall_white_plaster','mausoleum-stele','mausoleum-coffin',0xb8b3a9,0xd3cebf,0xe8d6b5],
 ['赤黒い裂け目','ch11_ground_arena_stone','ch11_wall_tunnel_red','rift-fang','rift-slab',0xa77b77,0xa06d6d,0xff4b44]
 ];
 async function materials(p){
  const tex=async name=>{let t=await new THREE.TextureLoader().loadAsync('assets/map-textures/'+name+'.webp');t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=2;return t};
  const m={};await Promise.all(p.themes.map(async i=>{const t=themes[i],[f,w]=await Promise.all([tex(t[1]),tex(t[2])]);m[i]={floor:new THREE.MeshLambertMaterial({map:f,color:t[5],side:THREE.DoubleSide}),wall:new THREE.MeshLambertMaterial({map:w,color:t[6],side:THREE.DoubleSide}),prop:new THREE.MeshLambertMaterial({map:w,color:t[6],vertexColors:true})}}));return m
 }
 function renderLayer(s){
  const p=s.layout, chunks=new Map();
  function batch(x,z,i){const id=R.key(Math.floor(x/32),Math.floor(z/32));let c=chunks.get(id);if(!c){c={x:Math.floor(x/32)*32+16,z:Math.floor(z/32)*32+16,parts:new Map(),group:new THREE.Group()};chunks.set(id,c)}if(!c.parts.has(i))c.parts.set(i,{floor:[],wall:[],roof:[],uvF:[],uvW:[],uvR:[],props:[]});return c.parts.get(i)}
  function tri(arr,uv,a,b,c,wall=false){const useX=Math.max(Math.abs(a[0]-b[0]),Math.abs(a[0]-c[0]))>=Math.max(Math.abs(a[2]-b[2]),Math.abs(a[2]-c[2]));for(const v of [a,b,c]){arr.push(...v);uv.push(wall?(useX?v[0]:v[2])*.25:v[0]*.25,wall?v[1]*.24:v[2]*.25)}}
  function height(x,z,i){return (i===0||i===5?7.8:8.5)+1.1*Math.sin(x*.23+z*.19)+.65*Math.sin(z*.61)}
  L.meshCells(p,(poly,edges,x,z)=>{const i=p.theme(x,z),b=batch(x,z,i);for(let j=1;j<poly.length-1;j++){const v=q=>[q[0],0,q[1]];tri(b.floor,b.uvF,v(poly[0]),v(poly[j]),v(poly[j+1]));if(i!==1&&i!==4&&!(i===2&&Math.sin(x*.18)*Math.cos(z*.18)>.25)){const roof=q=>[q[0],height(q[0],q[1],i),q[1]];tri(b.roof,b.uvR,roof(poly[0]),roof(poly[j+1]),roof(poly[j]))}}
   if(edges.length===2){const [a,c]=edges,ha=height(a[0],a[1],i),hc=height(c[0],c[1],i),v=(q,y)=>[q[0],y,q[1]];tri(b.wall,b.uvW,v(a,0),v(c,0),v(c,hc),true);tri(b.wall,b.uvW,v(a,0),v(c,hc),v(a,ha),true);
    if(R.draw(s.seed,s.layer+'/prop/'+x+'/'+z)<.035){const mx=(a[0]+c[0])/2,mz=(a[1]+c[1])/2,ang=Math.atan2(c[1]-a[1],c[0]-a[0]);const nx=Math.sin(ang),nz=-Math.cos(ang),sign=p.value(mx+nx,mz+nz)>0?-1:1,px=mx+nx*.6*sign,pz=mz+nz*.6*sign;const variant=R.draw(s.seed,'part'+x+','+z)>.5?3:4;b.props.push({name:themes[i][variant],x:px,z:pz,ry:-ang,scale:.65+R.draw(s.seed,'scale'+x+','+z)*.6});}
   }
  });
  const mesh=(a,uv,m)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return new THREE.Mesh(g,m)};
  const pose=new THREE.Object3D();
  for(const c of chunks.values()){
   for(const [i,b] of c.parts){const m=s.mat[i];if(b.floor.length)c.group.add(mesh(b.floor,b.uvF,m.floor));if(b.wall.length)c.group.add(mesh(b.wall,b.uvW,m.wall));if(b.roof.length)c.group.add(mesh(b.roof,b.uvR,m.wall));for(const name of new Set(b.props.map(p=>p.name))){const ps=b.props.filter(p=>p.name===name),inst=new THREE.InstancedMesh(kit[name],m.prop,ps.length);ps.forEach((p,j)=>{pose.position.set(p.x,0,p.z);pose.rotation.set(0,p.ry,0);pose.scale.setScalar(p.scale);pose.updateMatrix();inst.setMatrixAt(j,pose.matrix)});inst.computeBoundingSphere();c.group.add(inst)}}c.parts.clear();W.group.add(c.group)
  }
  s.chunks=chunks;
  // The exit is a unique red portal, not an ordinary decorative arch.
  const gate=new THREE.Mesh(kit['shrine-gate'],new THREE.MeshLambertMaterial({color:0xc44a39,emissive:0x3d0703}));gate.position.set(p.exit.x,0,p.exit.z);gate.rotation.y=-Math.PI/4;gate.scale.set(1.25,1.25,1.25);W.group.add(gate);
  const aura=new THREE.Mesh(new THREE.PlaneGeometry(4.3,5.3),new THREE.MeshBasicMaterial({color:0xff482b,transparent:true,opacity:.28,side:THREE.DoubleSide,depthWrite:false}));aura.position.set(p.exit.x,2.7,p.exit.z);aura.rotation.y=-Math.PI/4;W.group.add(aura);
  const light=new THREE.PointLight(0xff4422,30,15,2);light.position.set(p.exit.x,3,p.exit.z);W.group.add(light);
 }
 function refreshWindow(){const s=state();for(const c of s.chunks.values())c.group.visible=Math.hypot(c.x-player.x,c.z-player.z)<100;s.lastCell=R.key(Math.floor(player.x/32),Math.floor(player.z/32))}
 async function setup(){
  await loadKit();const s=state(),p=L.generate(s.seed,s.layer),mat=await materials(p);newWorld();s.layout=p;s.mat=mat;s.slots=new Map(p.slots.map(q=>[q.id,q]));s.spawnAt=s.layer===1?0:game.elapsed;
  W.worldR=210;W.shape='square';W.mapRuntime={definition:{id:'maze',name:'迷宮',size:416,designSize:416},areaIndex:0,layers:[],links:[],surface:{half:208,contains,heightAt:()=>0,slopeMultiplier:()=>1,canWalk:(x,z,nx,nz,r=0)=>p.line(x,z,nx,nz,r),wallBlocked:(x,z)=>!contains(x,z),canSee:(x,z,nx,nz)=>p.line(x,z,nx,nz)}};
  NAV_STEP=2;NAV_O=Math.floor(p.minX/2)*2;NAV_ZO=Math.floor(p.minZ/2)*2;NAV_NX=Math.ceil((p.maxX-NAV_O)/2)+1;NAV_NZ=Math.ceil((p.maxZ-NAV_ZO)/2)+1;GRID_O=NAV_O;GRID_STEP=NAV_STEP;
  W.colHashFor=navForColliders=challenge.reachableFor=-1;navGrid=null;challenge.reachableCells=null;minimapCache={};shikiSafeCells.clear();
  W.playerSpawns=[p.start];W.ghostSpawns=[p.slots[0]||p.exit];player.x=p.start.x;player.z=p.start.z;
  MAPS.maze={...MAPS.world,name:'迷宮',bg:0x25262a,fog:[0x46454b,15,54],hemiSky:0xc3c6ce,hemiGround:0x6c5951,hemiInt:2.0,moon:0xd2deee,moonInt:.6,weather:'dark'};
  game.mapKey='maze';renderLayer(s);refreshWindow();applyEnv('maze');buildSafeVisuals();updateLampBudget(true);
  s.localLight=new THREE.PointLight(0xffbc88,15,12,2);W.group.add(s.localLight);
 }
 function retire(g){hideTelegraph(g);releaseChallengeRender(g);g.dead=true;g.mazeRetired=true;if(hunt.lastHit===g)hunt.lastHit=null}
 function spawn(slot,steps){const s=state(),x=slot.x,z=slot.z,i=slot.number??s.serial++,gs=1;
  const g={gt:GHOST_TYPES[i%9],obj:null,parts:null,renderKind:null,renderSlot:null,x,z,ry:R.draw(s.seed,slot.id+'ry')*6.28,homeX:x,homeZ:z,district:'迷宮',state:'wander',awareness:0,tx:x,tz:z,lastX:x,lastZ:z,lastAgo:99,clueAgo:99,seesNow:false,phase:0,stepT:0,hp:7,maxHp:7,dead:false,deadT:0,respawnT:0,staggerT:0,powerMul:1,respawnCount:0,wanderT:10,wanderToward:false,speedNow:0,patrolPauseT:.2,cueT:3,flankT:0,flankSide:i%2?1:-1,searchQueue:null,searchBuilt:false,searchPauseT:0,hideCheckT:0,stuckT:0,stuckX:x,stuckZ:z,sizeVar:gs,scaleX:gs,scaleY:gs,distNow:dist2d(x,z,player.x,player.z),index:i,areaIdx:0,mazeSlot:slot.id,mazeSpawnSteps:steps};
  if(!slot.spec){slot.number=i;slot.spec=R.enemy(s.seed,i)}
  g.profile=HuntRules.enemies[slot.spec.profile];g.mazeProfile=true;g.mazeSlot=slot.id;
  applyKindToGhost(g,slot.spec.boss?"areaBoss":g.profile.family);if(slot.saved){g.hp=slot.saved.hp;g.x=slot.saved.x;g.z=slot.saved.z}
  slot.g=g;slot.status='live';challenge.ghosts.push(g);pickChallengeWanderTarget(g);
 }

 function initial(){const s=state();hunt.world=challenge.ghosts;hunt.seeds=[];challengeReachableCells();let n=0;for(const slot of s.slots.values()){if(n>=6)break;if(!isReachableGround(slot.x,slot.z)||dist2d(slot.x,slot.z,player.x,player.z)>28)continue;spawn(slot,s.steps);n++}game.ghostCount=challenge.ghosts.length;assignChallengeRender(true)}
 function addTravel(m){if(active()&&!state().ended&&game.mode==='playing')state().meters+=Math.max(0,m)}
 function step(){
  if(!active()||state().ended||state().transition)return;const s=state(),steps=R.stepsFor(s.meters);if(steps!==s.steps){s.steps=steps;s.next=R.levelFor(steps)}
  const id=R.key(Math.floor(player.x/32),Math.floor(player.z/32));if(id!==s.lastCell)refreshWindow();
  s.localLight.position.set(player.x,3.2,player.z);s.localLight.color.setHex(themes[s.layout.theme(player.x,player.z)][7]);
  for(let k=challenge.ghosts.length-1;k>=0;k--){const g=challenge.ghosts[k],slot=s.slots.get(g.mazeSlot),d=dist2d(player.x,player.z,g.x,g.z);
   if(g.dead&&(g.deadT<=0||g.mazeRetired)){releaseChallengeRender(g);challenge.ghosts.splice(k,1);if(slot)slot.g=null;continue}
   if(!g.dead&&d>62&&g.state!=='chase'&&slot){slot.saved={hp:g.hp,x:g.x,z:g.z,steps:g.mazeSpawnSteps};slot.status='sleep';slot.x=g.x;slot.z=g.z;slot.g=null;retire(g);challenge.ghosts.splice(k,1)}
  }
  if(game.elapsed>=s.spawnAt){s.spawnAt=game.elapsed+.25;let available=Math.min(2,R.MAX_ACTIVE-challenge.ghosts.length);const candidates=[...s.slots.values()].filter(q=>q.status==='new'||q.status==='sleep').sort((a,b)=>L.dist(a,player)-L.dist(b,player));
   for(const slot of candidates){if(available<=0)break;const d=L.dist(slot,player);if(d<12||d>(slot.status==='sleep'?45:29)||!contains(slot.x,slot.z,1.5)||!isReachableGround(slot.x,slot.z)||challenge.ghosts.some(g=>!g.dead&&L.dist(g,slot)<3))continue;
    if(slot.status==='new'&&hasLOS(player.x,player.z,slot.x,slot.z)&&!slot.warn){slot.warn=game.elapsed+.8;spawnHitBurst(slot.x,.65,slot.z,9);continue}if(slot.warn&&game.elapsed<slot.warn)continue;spawn(slot,slot.saved?.steps??s.steps);available--
   }}
  game.ghostCount=challenge.ghosts.length;
  if(L.dist(player,s.layout.exit)<2.5)openGate();
 }
 function damageScale(g){return 10**clamp(state().heroLevel.shift-g.mazeLevel.shift,-300,280)}
 function attackFor(g){return Math.min(1e300,g.profile.atk*(g.isBoss?10:1)*10**clamp(g.mazeLevel.log-state().heroLevel.shift,-300,290))}
 function killed(g){const s=state(),slot=s.slots.get(g.mazeSlot);if(!slot||slot.status==='killed')return;slot.status='killed';const god=g.profile.family==='god',label=slot.id+'/';
  const chance=R.blessingChance(enemyDropChance(g),FieldTools.odds(god,0,false).p);
  if(R.draw(s.seed,label+'blessing')<chance){const b=DROP_BOONS[Math.floor(R.draw(s.seed,label+'boon')*DROP_BOONS.length)];takeSupply(b.key);challenge.dropsPicked++}
  if(R.draw(s.seed,label+'heal')<.15)spawnSupplyDrop(g.x,g.z,'heal');
  const ratio=challenge.life/challenge.lifeMax;s.xp+=R.xpFor(g.isBoss,god);s.heroLevel=R.heroLevel(s.xp);hero.xp=s.xp%10;hero.level=s.heroLevel.value;challenge.lifeMax=heroLifeMax();challenge.life=Math.min(challenge.lifeMax,ratio*challenge.lifeMax);
  for(const sh of _shikiList){const r=sh.hp/sh.maxHp;sh.maxHp=shikiLife(null,sh.form);sh.hp=r*sh.maxHp}for(const e of challenge.ghosts)if(e.mazeProfile)e.atkValue=attackFor(e);weapon.level=weaponLevel();updateHeroUI(true);updateWeaponUI();
 }
 function openGate(){const s=state();if(s.transition||game.mode!=='playing')return;s.transition=true;clearHeldInput();game.mode='paused';document.body.classList.add('paused');bgmPause();$('mazeGateLayer').textContent='第'+s.layer+'層 到達　討伐 '+weapon.kills+'体';showScreen('mazeGateScreen')}
 async function descend(){const s=state();if(!s.transition||s.loading)return;s.loading=true;$('mazeDive').disabled=true;
  try{const god=Ultimate.god();clearHeldInput();eraseArt();clearOrbs();clearRain();clearHealDrops();resetCombatFeedback();challengeGear.projectiles=[];hidePaper();if(bladeEchoes)bladeEchoes.length=0;for(const w of bladeWaves||[]){w.live=w.root.visible=false;w.hit.clear()}for(const g of challenge.ghosts)retire(g);challenge.ghosts.length=0;challenge.boss=null;challenge.bosses=[];hunt.lastHit=null;hunt.artQueue=[];hunt.rootUntil=0;hunt.nextArt=game.elapsed+4;_shikiStrikeQueue.clear();s.layer++;await setup();
   for(const sh of _shikiList){setShikiTarget(sh,null);sh.pending=null;sh.healTarget=null;sh.x=player.x;sh.z=player.z;sh.vx=sh.vz=0;resetShikiRoute(sh);placeShikiNearHero(sh,camYawNow())}
   if(god){god.x=player.x;god.z=player.z;resetShikiRoute(god);Ultimate.u.world=W}
   player.velX=player.velZ=0;player.yaw=entryYaw();player.groundH=0;game.camYawSm=null;resetJump();challenge.invulnT=3;buildNavGrid();initial();s.transition=false;s.loading=false;$('mazeDive').disabled=false;resumeGame()
  }catch(e){s.loading=false;s.transition=false;$('mazeDive').disabled=false;issue(e);endGame(false)}
 }
 function escape(){const s=state();if(!s.transition||s.loading)return;s.escaped=true;document.body.classList.remove('paused');endGame(true)}
 function finish(){const s=state();if(s.ended)return s.result;s.ended=true;const r={kills:weapon.kills,steps:s.steps,layers:s.layer,escaped:!!s.escaped,level:levelText(s.heroLevel),seconds:Math.floor(game.liveSeconds||0),seed:s.seed,job:selectedHero,generatorVersion:2,endedAt:Date.now()};s.result=r;const b=readBest();if(!DEBUG_MODE&&!runSaveTainted){if(!b.overall||r.kills>b.overall.kills)b.overall=r;if(!b.byJob[r.job]||r.kills>b.byJob[r.job].kills)b.byJob[r.job]=r;try{localStorage.setItem(BEST,JSON.stringify(b))}catch{r.saveFailed=true}}return r}
 function guide(){const p=state().layout;if(!p||!navGrid)return null;if(p.line(player.x,player.z,p.exit.x,p.exit.z,.4))return p.exit;
  // Cache the reverse BFS on the same ground grid used by enemy navigation.
  if(!p.guideGrid){const end=navNearestFree(navIndex(p.exit.x,p.exit.z)),n=NAV_NX*NAV_NZ,next=new Int32Array(n).fill(-1),queue=[end];next[end]=end;for(let i=0;i<queue.length;i++){const k=queue[i],x=k%NAV_NX,z=Math.floor(k/NAV_NX);for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=z+dz,q=b*NAV_NX+a;if(a<0||b<0||a>=NAV_NX||b>=NAV_NZ||next[q]>=0||navGrid[q])continue;const v=navCellXY(k),w=navCellXY(q);if(!p.line(v.x,v.z,w.x,w.z,.4))continue;next[q]=k;queue.push(q)}}p.guideGrid=next}
  let k=navNearestFree(navIndex(player.x,player.z)),best=null;for(let n=0;n<5;n++){const q=p.guideGrid[k];if(q<0||q===k)break;const v=navCellXY(q);if(!p.line(player.x,player.z,v.x,v.z,.3))break;best=v;k=q}return best||navCellXY(k)
 }
 function drawMap(cv,wide=minimapZoom){const c=cv.getContext('2d'),S=cv.width||168,r=wide?80:35,scale=S/(2*r),mx=x=>S/2+(x-player.x)*scale,mz=z=>S/2+(z-player.z)*scale,p=state().layout;c.fillStyle='#0c1217';c.fillRect(0,0,S,S);if(!p)return;
  c.lineCap='round';c.lineJoin='round';c.strokeStyle='#788278';for(const path of p.paths){for(let j=1;j<path.length;j++){c.lineWidth=2*path[j].r*scale;c.beginPath();c.moveTo(mx(path[j-1].x),mz(path[j-1].z));c.lineTo(mx(path[j].x),mz(path[j].z));c.stroke()}}c.fillStyle='#788278';for(const q of p.rooms){c.beginPath();c.ellipse(mx(q.x),mz(q.z),q.rx*scale,q.rz*scale,0,0,7);c.fill()}
  for(const g of challenge.ghosts)if(!g.dead){c.fillStyle=g.isBoss?'#ffd063':g.profile.family==='god'?'#e4c5ff':'#e96257';c.beginPath();c.arc(mx(g.x),mz(g.z),g.isBoss?3:2,0,7);c.fill()}c.save();c.translate(S/2,S/2);c.rotate(-player.yaw);c.fillStyle='#f5edce';c.beginPath();c.moveTo(0,-6);c.lineTo(4,4);c.lineTo(-4,4);c.fill();c.restore();c.fillStyle='#ff7750';c.beginPath();c.arc(clamp(mx(p.exit.x),4,S-4),clamp(mz(p.exit.z),4,S-4),4,0,7);c.fill();c.font='bold 11px sans-serif';c.fillText('第'+state().layer+'層',6,13)
 }
 return {active,state,create,setup,contains,clampX,clampZ,initial,addTravel,step,killed,finish,readBest,levelText,drawMap,guide,descend,escape,entryYaw,damageScale,attackFor,retry:()=>{retry=state().seed}};
})();
