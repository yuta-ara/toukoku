// 逃刻: battle-clock ultimate skills. The game owns progression and damage.
const Ultimate=(()=>{
 const u={charge:0,activeLeft:0,clock:0,god:null,ratio:null,batch:false,map:false,fx:[],banner:0,world:null,cloud:null,sound:null};
 const U=()=>HuntRules.ultimate;
 const el=id=>document.getElementById(id);
 const finite=(n)=>Math.min(Number.MAX_VALUE,Math.max(0,n||0));
 const live=g=>g&&!g.dead&&g.areaIdx===challenge.areaIndex;
 const allowed=()=>challenge.active&&game.mode==='playing'&&challenge.life>0&&!booting&&!hunt.pending.length&&!hunt.backCleared&&!document.hidden;
 const ready=()=>allowed()&&u.charge>=U().seconds;
 const boosted=sh=>selectedHero==='ninja'&&sh&&sh.ultimateUntil>u.clock;
 function hit(source){if(!source.startsWith('ult')&&u.charge<U().seconds)u.activeLeft=U().combatWindow;}
 function clearFx(){clearCloud();for(const f of u.fx){f.mesh.removeFromParent();f.mesh.geometry.dispose();f.mesh.material.dispose()}u.fx=[];if(el("ultimateBanner"))el("ultimateBanner").hidden=true;}
 function disposeGod(preserve=true){
   const g=u.god;if(!g)return;
   if(preserve&&g.hp>0)u.ratio=g.hp/g.maxHp;
   g.gone=true;g.model.root.removeFromParent();
   for(const m of g.materials)m.dispose();
   apparitions.releaseAlly(g.model);u.god=null;
 }
 function reset(){stopSound();closeMap(false);disposeGod(false);clearFx();Object.assign(u,{charge:0,activeLeft:0,clock:0,ratio:null,banner:0,world:null});}
 function detach(){disposeGod();clearFx();u.activeLeft=0;u.world=null;closeMap(false);}
 function snapshot(){return {chargeMs:Math.round(u.charge*1000),godHpRatio:selectedHero==='onmyo'?(u.god?u.god.hp/u.god.maxHp:u.ratio):null};}
 function restore(s){u.charge=(s?.chargeMs||0)/1000;u.ratio=s?.godHpRatio??null;}
 function god(){return selectedHero==='onmyo'&&u.god&&!u.god.gone?u.god:null;}
 function rank(){return U().godRank(runMode==='arena',runMode==='arena'?challenge.arenaRank+1:battleCycle());}
 function refreshGod(g){
   const r=rank(),lv=hero.level;
   if(g.rank===r&&g.level===lv)return;
   const ratio=g.hp/g.maxHp,p=HuntRules.enemies.find(p=>p.family==='god'&&p.rank===r),s=HuntRules.stats(p,lv,true);
   Object.assign(g,{rank:r,level:lv,maxHp:s.hp,hp:Math.max(1,s.hp*ratio),atk:s.atk});
 }
 function placeGod(){
   const g=u.god;
   for(let i=0;i<16;i++){const a=i*Math.PI/8,x=player.x+Math.sin(a)*3,z=player.z+Math.cos(a)*3;
     if(!pointBlocked(x,z,.65,true,player.layer)){g.x=x;g.z=z;break}}
   g.layer=player.layer;
 }
 function summon(){
   const r=rank(),p=HuntRules.enemies.find(p=>p.family==='god'&&p.rank===r),s=HuntRules.stats(p,hero.level,true);
   const model=apparitions.allyRig(r),materials=[],clones=new Map();
   model.root.traverse(o=>{if(!o.isMesh)return;
     const mat=m=>{if(!clones.has(m)){const c=m.clone();c.color?.setHex(0x252a35);c.emissive?.setHex(0x384b64);if('emissiveIntensity'in c)c.emissiveIntensity=.35;clones.set(m,c);materials.push(c)}return clones.get(m)};
     o.material=Array.isArray(o.material)?o.material.map(mat):mat(o.material);
   });
   model.root.scale.setScalar(1.8);scene.add(model.root);
   u.god={model,materials,form:'ultimateGod',x:player.x,z:player.z,layer:player.layer,hp:Math.max(1,s.hp*(u.ratio??1)),maxHp:s.hp,atk:s.atk,rank:r,level:hero.level,wave:2,beam:5,gone:false};
   placeGod();u.ratio=null;u.world=W;
 }
 function hurt(g,dmg,reason){
   if(g!==u.god||g.gone||game.elapsed<(g.damageAt||0))return false;
   g.damageAt=game.elapsed+.35;const armor=reason==='meteor'||reason==='gravehand'?1:Math.pow(.97,hunt.armor||0);
   g.hp=Math.max(0,g.hp-Math.max(1,Math.round(finite(dmg)*armor)));
   if(g.hp>0)return false;
   disposeGod(false);u.ratio=null;toast('黒神が倒れた',2);saveRun();return true;
 }
 // One priority recording per activation, using the same SFX mute/volume.
 function stopSound(){
   const s=u.sound;if(!s)return;u.sound=null;try{s.src.stop()}catch(_){}s.src.disconnect();s.gain.disconnect();
 }
 function syncSound(v){if(u.sound)u.sound.gain.gain.value=v*.9;}
 function playUltimateSound(job){
   if(!AC||settings.muted||!settings.volume)return;
   const b=_sfxBufs['ultimate_'+job];
   if(!b){playSfx(job==='gun'?'boom':job==='samurai'?'swish':'magic',.85,0,1);return}
   stopSound();const src=AC.createBufferSource(),gain=AC.createGain();u.sound={src,gain};
   src.buffer=b;src.connect(gain);gain.connect(AC.destination);syncSound(settings.volume);
   src.onended=()=>{src.disconnect();gain.disconnect();if(u.sound?.src===src)u.sound=null};
   src.start();
 }
 // One instanced, self-lit red cloud; the normal scenery fog and camera
 // distances remain unchanged even when the cloud rises beyond the fog.
 function clearCloud(){const c=u.cloud;if(!c)return;c.mesh.removeFromParent();c.mesh.geometry.dispose();c.mesh.material.dispose();c.mesh.dispose?.();u.cloud=null;}
 function startCloud(x,z){
   clearCloud();
   const parts=[],add=(kind,a,r,y,sx,sy,sz,i)=>parts.push({kind,a,r,y,sx,sy,sz,i});
   // Broad crown with rolling lobes, narrow rising column and ground skirt.
   add('cap',0,0,31,12,7,12,0);
   for(let i=0;i<15;i++)add('cap',i*Math.PI*2/15,7+2*Math.sin(i*2.3),29+2*Math.sin(i*1.9),5.8,5.1,5.8,i+1);
   for(let i=0;i<7;i++)add('top',i*Math.PI*2/7,5,34+Math.sin(i)*1.7,5.9,4.0,5.9,16+i);
   for(let i=0;i<8;i++)add('stem',i*2.399,1.2+Math.sin(i)*.9,3+i*3.35,3.4+Math.sin(i)*.6,4.2,3.4,i+24);
   for(let i=0;i<10;i++)add('base',i*Math.PI*2/10,7.5,2.4,5.1,2.6,5.1,i+32);
   const geo=new THREE.IcosahedronGeometry(1,2),p=geo.attributes.position,colors=[];
   for(let i=0;i<p.count;i++){
     const x=p.getX(i),y=p.getY(i),z=p.getZ(i),noise=Math.sin(x*13+y*17+z*11)*Math.sin(z*19-y*12+x*9);
     const f=1+noise*.105+Math.sin(x*6+y*7+z*8)*.075;
     p.setXYZ(i,x*f,y*f,z*f);
     const shade=.65+.27*(y+1)/2+.08*noise;colors.push(shade,shade,shade);
   }
   geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
   const mat=new THREE.MeshBasicMaterial({vertexColors:true,fog:false,transparent:true,opacity:1,depthWrite:true});
   // Clamp far-plane depth only for this effect. Near-plane and wall
   // occlusion remain intact. Avoid making the entire stage render farther.
   mat.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nif(gl_Position.w>0.0) gl_Position.z=min(gl_Position.z,gl_Position.w*0.999999);')};
   mat.customProgramCacheKey=()=> 'ultimate-red-cloud-v1';
   const mesh=new THREE.InstancedMesh(geo,mat,parts.length);
   mesh.frustumCulled=false;mesh.position.set(x,groundHeightAt(x,z),z);scene.add(mesh);
   u.cloud={x,z,mesh,parts,age:0,duration:7,pose:new THREE.Object3D(),color:new THREE.Color()};
   updateCloud(0);
 }
 function updateCloud(dt){
   const c=u.cloud;if(!c)return;
   c.age+=dt;if(c.age>=c.duration){clearCloud();return;}
   c.mesh.visible=Math.hypot(c.x-player.x,c.z-player.z)<=100;
   if(!c.mesh.visible)return;
   const t=c.age,rise=Math.min(1,.17+t/2.0),spread=Math.min(1.1,.28+t/2.8),hot=Math.max(0,1-t/3.0);
   c.mesh.material.opacity=Math.min(1,(c.duration-t)/1.3);
   for(let n=0;n<c.parts.length;n++){
     const p=c.parts[n],a=p.a+Math.sin(t*.8+p.i)*.12,r=p.r*spread,stem=p.kind==='stem',base=p.kind==='base';
     const wobble=Math.sin(t*1.65+p.i*1.7)*.7,scale=base?Math.min(1.35,.3+t*.5):Math.min(1.12,.35+t*.4);
     c.pose.position.set(Math.cos(a)*r*(stem?.45:1),p.y*(base?1:rise)+wobble,Math.sin(a)*r*(stem?.45:1));
     c.pose.scale.set(p.sx*scale,p.sy*scale,p.sz*scale);c.pose.rotation.set(t*.12+p.i*.33,t*.15+p.i*.7,Math.sin(p.i)*.22);c.pose.updateMatrix();
     c.mesh.setMatrixAt(n,c.pose.matrix);
     const hue=base?.012:stem?.018:.012+(p.i%4)*.012;
     c.color.setHSL(hue,.94,(base?.26:stem?.32:.38)+hot*.17+(p.i%3)*.045);
     c.mesh.setColorAt(n,c.color);
   }
   c.mesh.instanceMatrix.needsUpdate=true;if(c.mesh.instanceColor)c.mesh.instanceColor.needsUpdate=true;
 }
 function ring(x,z,r,color,dur=.7){
   const mesh=new THREE.Mesh(new THREE.RingGeometry(.88,1,48),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false}));
   mesh.rotation.x=-Math.PI/2;mesh.position.set(x,groundHeightAt(x,z)+.14,z);scene.add(mesh);u.fx.push({mesh,time:dur,dur,r,ring:true});
 }
 function beam(x,y,z,xx,yy,zz,color,width,dur){
   const a=new THREE.Vector3(x,y,z),b=new THREE.Vector3(xx,yy,zz),d=b.clone().sub(a);
   const mesh=new THREE.Mesh(new THREE.CylinderGeometry(width,width,Math.max(.01,d.length()),8),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.95,depthWrite:false}));
   mesh.position.copy(a.add(b).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());scene.add(mesh);u.fx.push({mesh,time:dur,dur});
 }
 function targets(x,z,r,auto=false){return challenge.ghosts.filter(g=>live(g)&&(!auto||!g.isBoss||g.bossSeen)&&(g.x-x)**2+(g.z-z)**2<=r*r);}
 function batch(gs,raw,source,x,z,direct=false){
   if(!allowed()||u.batch)return;
   const list=[...new Set(gs)].filter(live).sort((a,b)=>Number(a===challenge.boss||a.isBoss)-Number(b===challenge.boss||b.isBoss)||Number(a===challenge.boss)-Number(b===challenge.boss));
   u.batch=true;const id=++weapon.shots;
   try{for(const g of list){if(!live(g))continue;if(direct&&g.isBoss)g.bossSeen=true;damageChallengeGhost(g,raw,false,0,x,z,source,source,id);}}
   finally{u.batch=false;saveRun();}
 }
 function godTick(dt){
   if(selectedHero!=='onmyo'){disposeGod();return}
   if(u.world!==W){disposeGod();u.world=W}
   if(!u.god&&u.ratio>0)summon();
   const g=god();if(!g)return;refreshGod(g);
   const d=Math.hypot(player.x-g.x,player.z-g.z);
   if((g.scanAt||0)<=u.clock){g.scanAt=u.clock+.5;let best=Infinity;g.target=null;for(const e of challenge.ghosts){if(!live(e)||e.isBoss&&!e.bossSeen||Math.hypot(e.x-player.x,e.z-player.z)>32)continue;const q=Math.hypot(e.x-g.x,e.z-g.z);if(q<best){best=q;g.target=e}}}
   const t=live(g.target)?g.target:player,td=Math.hypot(t.x-g.x,t.z-g.z),stand=t===player?4:3;
   if(d>38||g.layer!==player.layer){g.x=player.x;g.z=player.z;placeGod()}
   else if(td>stand+1&&game.elapsed>=(g.rootUntil||0)){
     const h=Math.min(td-stand,dt*5),dx=(t.x-g.x)/td*h,dz=(t.z-g.z)/td*h;
     if(!pointBlocked(g.x+dx,g.z+dz,.65,true,g.layer)){g.x+=dx;g.z+=dz}
     else if(!pointBlocked(g.x+dx,g.z,.65,true,g.layer))g.x+=dx;
     else if(!pointBlocked(g.x,g.z+dz,.65,true,g.layer))g.z+=dz;
   }
   g.model.root.position.set(g.x,groundHeightAt(g.x,g.z,g.layer)+.15+Math.sin(u.clock*2)*.12,g.z);
   g.model.root.visible=d<65;
   if(g.model.root.visible){g.model.root.rotation.y=Math.atan2(t.x-g.x,t.z-g.z);g.model.animate(u.clock,0,0,u.clock*4,0,g.rank,false);}
   g.wave-=dt;g.beam-=dt;
   if(g.wave<=0){g.wave=2;const a=targets(g.x,g.z,20,true);if(a.length){batch(a,g.atk,'ultGod',g.x,g.z);if(d<55)ring(g.x,g.z,20,0x839fc9,.65)}}
   if(g.beam<=0){g.beam=5;const a=targets(g.x,g.z,40,true).filter(e=>hasLOS(g.x,g.z,e.x,e.z)).sort((a,b)=>Math.hypot(a.x-g.x,a.z-g.z)-Math.hypot(b.x-g.x,b.z-g.z));
     if(a.length&&allowed()){
       const t=a[0],h=Math.hypot(t.x-g.x,t.z-g.z)||1,fx=(t.x-g.x)/h,fz=(t.z-g.z)/h;
       const hits=a.filter(e=>{const x=e.x-g.x,z=e.z-g.z;return x*fx+z*fz>=0&&Math.abs(x*fz-z*fx)<=1});
       batch(hits,finite(g.atk*2),'ultGod',g.x,g.z);
       if(d<55){const end=hits.reduce((best,e)=>Math.hypot(e.x-g.x,e.z-g.z)>Math.hypot(best.x-g.x,best.z-g.z)?e:best,t);beam(g.x,groundHeightAt(g.x,g.z)+2.8,g.z,end.x,hitAimY(end),end.z,0xc5dcff,.25,.4);}
     }}
 }
 function step(dt){
   if(!allowed())return;
   u.clock+=dt;const old=u.charge;
   u.charge=Math.min(U().seconds,u.charge+Math.min(dt,u.activeLeft));u.activeLeft=Math.max(0,u.activeLeft-dt);
   if(U().seconds-u.charge<1e-7)u.charge=U().seconds;
   if(old<U().seconds&&u.charge===U().seconds)playSfx('bless',.35,0,1);
   godTick(dt);updateCloud(dt);
   for(let i=u.fx.length-1;i>=0;i--){const f=u.fx[i];f.time-=dt;if(f.time<=0){f.mesh.removeFromParent();f.mesh.geometry.dispose();f.mesh.material.dispose();u.fx.splice(i,1);continue}f.mesh.material.opacity=f.time/f.dur;if(f.ring)f.mesh.scale.setScalar(Math.max(.05,f.r*(1-f.time/f.dur)))}
   if(u.banner>0){u.banner-=dt;if(u.banner<=0)el('ultimateBanner').hidden=true}
   if(game.frameNo%5===0)ui();
 }
 function ui(){
   const b=el('btnUltimate');if(!b)return;
   const name=U().names[selectedHero]||'必殺技',g=god();
   b.style.setProperty('--fill',Math.round(u.charge/U().seconds*100)+'%');
   b.classList.toggle('ready',u.charge>=U().seconds);
   let left=0;if(selectedHero==='ninja')for(const s of _shikiList)if(boosted(s))left=Math.max(left,s.ultimateUntil-u.clock);
   const label=g?'黒神 '+Math.ceil(g.hp/g.maxHp*100)+'%':left>0?'強化 '+Math.ceil(left)+'秒':Math.floor(u.charge/U().seconds*100)+'%';
   el('ultimateName').textContent=g&&u.charge>=U().seconds?'全快':name;el('ultimateMeter').textContent=label;
   b.setAttribute('aria-label',name+' '+label);
 }
 function spend(){u.charge=u.activeLeft=0;u.banner=.8;el('ultimateBanner').textContent=U().names[selectedHero];el('ultimateBanner').hidden=false;playUltimateSound(selectedHero);ui();}
 function slash(){
   const yaw=camYawNow(),pitch=settings.levelLook?levelAim(yaw,groundHeightAt(player.x,player.z)+player.camH):player.pitch;
   const x=player.x,y=groundHeightAt(x,player.z)+player.camH-.06,z=player.z,r=20,dx=-Math.sin(yaw)*Math.cos(pitch)*r,dy=Math.sin(pitch)*r,dz=-Math.cos(yaw)*Math.cos(pitch)*r;
   prepareProjectileGrid();const wall=projectileWallT(x,y,z,dx,dy,dz),g=collectProjectileHits(x,y,z,dx,dy,dz,wall).find(live);
   if(!g){toast('照準内に敵がいない',1.4);return}
   spend();const t=g._projectileT;beam(x,y,z,x+dx*t,y+dy*t,z+dz*t,0xf7faff,.08,.35);
   beam(g.x-1,hitAimY(g)-1,g.z,g.x+1,hitAimY(g)+1,g.z,0xf6faff,.16,.35);
   beam(g.x-1,hitAimY(g)-1,g.z+.02,g.x+1,hitAimY(g)+1,g.z+.02,0x15091f,.09,.35);
   batch([g],finite(hero.level*U().slashPower),'ultSlash',x,z,true);
 }
 let mapBase=null,point=null,ptr=null,mapRot=false;
 function paint(){
   const c=el('ultimateMapCanvas'),ctx=c.getContext('2d');ctx.drawImage(mapBase,0,0);
   if(point){ctx.strokeStyle='#ff9370';ctx.fillStyle='#ff432b44';ctx.lineWidth=2;ctx.beginPath();ctx.arc(point.u*c.width,point.v*c.height,25*c.width/(2*mapHalf()),0,Math.PI*2);ctx.fill();ctx.stroke()}
 }
 function openMap(){
   clearHeldInput();u.map=true;mapRot=view.rotated;game.mode='paused';clockState.last=0;
   const c=el('ultimateMapCanvas');mapBase=document.createElement('canvas');mapBase.width=c.width;mapBase.height=c.height;
   const ctx=mapBase.getContext('2d'),h=mapHalf(),s=c.width/(2*h),m=v=>(v+h)*s;
   ctx.fillStyle='#14202c';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#7190a366';
   for(const col of W.colliders||[]){if(!col.low&&!col.occlude)ctx.fillRect(m(col.x1),m(col.z1),Math.max(1,(col.x2-col.x1)*s),Math.max(1,(col.z2-col.z1)*s))}
   for(const g of challenge.ghosts){if(!live(g)||g.isBoss&&!g.bossSeen)continue;ctx.fillStyle=g.isBoss?'#ffd57f':'#d76565';ctx.beginPath();ctx.arc(m(g.x),m(g.z),g.isBoss?4:2,0,Math.PI*2);ctx.fill()}
   ctx.fillStyle='#89ffcd';ctx.beginPath();ctx.arc(m(player.x),m(player.z),5,0,Math.PI*2);ctx.fill();
   point=null;ptr=null;el('ultimateTarget').hidden=false;paint();
 }
 function closeMap(resume=true){
   if(!u.map)return;u.map=false;ptr=null;point=null;mapBase=null;el('ultimateTarget').hidden=true;clearHeldInput();
   if(resume&&game.mode==='paused'){game.mode='playing';clockState.last=0;}
 }
 function pos(e){
   const c=el('ultimateMapCanvas'),r=c.getBoundingClientRect(),p=toLogical(e);
   return view.rotated?{u:(p.x-r.top)/r.height,v:(p.y-(window.innerWidth-r.right))/r.width}:{u:(p.x-r.left)/r.width,v:(p.y-r.top)/r.height};
 }
 function inside(p){return p.u>=0&&p.u<=1&&p.v>=0&&p.v<=1;}
 function blast(p){const h=mapHalf(),x=(p.u*2-1)*h,z=(p.v*2-1)*h;closeMap();if(!ready())return;
   spend();beam(x,groundHeightAt(x,z)+40,z,x,groundHeightAt(x,z),z,0xffedcd,.6,.4);ring(x,z,25,0xff8040,1);startCloud(x,z);batch(targets(x,z,25),finite(hero.level*U().blastPower),'ultBlast',x,z,true);}
 function activate(){
   if(!ready())return;
   if(selectedHero==='samurai')slash();
   else if(selectedHero==='gun')openMap();
   else if(selectedHero==='ninja'){
     const a=_shikiList.filter(s=>!s.gone&&s.hp>0);if(!a.length){toast('影分身がいない',1.5);return}
     spend();for(const s of a){s.hp=s.maxHp;s.ultimateUntil=u.clock+10}saveRun();
   }else if(selectedHero==='onmyo'){
     if(!u.god&&u.ratio>0)summon();const g=god();if(g&&g.hp>=g.maxHp){toast('黒神は全快している',1.5);return}
     if(g)g.hp=g.maxHp;else summon();spend();ring(u.god.x,u.god.z,5,0x8298c2,.8);saveRun();
   }
 }
 function bind(){
   const b=el('btnUltimate'),c=el('ultimateMapCanvas'),panel=el('ultimateTarget');
   b.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();if(e.button===0)activate()});
   b.addEventListener('click',e=>{e.stopPropagation();if(e.detail===0)activate()});
   panel.addEventListener('pointerdown',e=>e.stopPropagation());panel.addEventListener('pointerup',e=>e.stopPropagation());
   c.addEventListener('pointerdown',e=>{if(!u.map||ptr!==null)return;e.preventDefault();e.stopPropagation();ptr=e.pointerId;c.setPointerCapture(ptr);point=pos(e);paint()});
   c.addEventListener('pointermove',e=>{if(e.pointerId===ptr){point=pos(e);paint()}});
   c.addEventListener('pointerup',e=>{if(e.pointerId!==ptr)return;e.stopPropagation();const p=pos(e);ptr=null;if(inside(p)&&mapRot===view.rotated)blast(p);else closeMap()});
   c.addEventListener('pointercancel',()=>closeMap());el('ultimateCancel').onclick=()=>closeMap();
   window.addEventListener('resize',()=>{if(u.map)closeMap()});document.addEventListener('visibilitychange',()=>{if(u.map){closeMap();if(document.hidden)pauseGame()}});
   window.addEventListener('keydown',e=>{if(u.map&&(e.key==='Escape'||e.key.toLowerCase()==='p')){e.stopImmediatePropagation();closeMap()}else if(DEBUG_MODE&&e.key==='u'&&allowed()){u.charge=U().seconds;ui()}},true);
 }
 return {u,hit,step,ui,syncSound,boosted,reset,detach,snapshot,restore,god,hurt,bind,closeMap,activate};
})();
