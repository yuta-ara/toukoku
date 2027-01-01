/* Item rules and controls. All timers use the battle clock. */
const FieldTools=(()=>{
 const names={mallet:'招福の小槌',sake:'神酒',warp:'縮地の札',hourglass:'命の砂時計',horde:'百鬼襲来'},ids=Object.keys(names),cap=99;
 const int=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max?n:0;
 function validate(s){const counts=Object.fromEntries(ids.map(k=>[k,int(s?.counts?.[k],cap)]));return {counts,selected:ids.includes(s?.selected)&&counts[s.selected]>0?s.selected:ids.find(k=>counts[k]>0)||null,malletMs:int(s?.malletMs,30000),freezeMs:int(s?.freezeMs,5000)}}
 function odds(god,depth=0,mallet=false){const p=Math.min(1,(god?.05:.001)*2**depth*(mallet?10:1)),heal=(1-p)*(god?.30/.95:.599/.999),each=(1-p-heal)/2;return {p,heal,each}}
 function roll(god,depth,mallet,u){const {p,heal,each}=odds(god,depth,mallet);return u<p?'permanent':u<p+heal?'heal':u<p+heal+each?'temporary':'tool'}
 let lastGainToast=-100,state=validate(),mode=null,ptr=null,gesture=null,mapWorld=null,point=null;
 const reset=()=>{state=validate();lastGainToast=-100;};
 const restore=s=>{state=validate(s);};
 const snapshot=()=>validate({...state,malletMs:Math.ceil(state.malletMs),freezeMs:Math.ceil(state.freezeMs)});
 const active=()=>state.freezeMs>0,mallet=()=>state.malletMs>0;
 const clearEffects=()=>{state.freezeMs=state.malletMs=0};
 function tick(dt){state.malletMs=Math.max(0,state.malletMs-dt*1000);state.freezeMs=Math.max(0,state.freezeMs-dt*1000)}
 function gain(id){if(!ids.includes(id))return false;const full=state.counts[id]>=cap;if(!full){state.counts[id]++;if(!state.selected)state.selected=id;ui()}if(game.elapsed-lastGainToast>=1.2){lastGainToast=game.elapsed;notifyHunt(names[id]+(full?'　所持上限':' ＋1'),1.2)}return !full}
 function consume(id){if(!state.counts[id])return false;state.counts[id]--;if(!state.counts[id])state.selected=ids.find(k=>state.counts[k])||null;ui();saveRun();return true}
 function allowed(){return game.mode==='playing'&&challenge.active&&challenge.life>0&&!booting&&!player.hiddenMode&&!hunt.pending.length&&!hunt.backCleared&&!(hunt.rootUntil>game.elapsed)}
 function ui(){
   const b=$('fieldTool'),i=state.selected;
   const text=i?names[i]+'\n×'+state.counts[i]+' ↑':'道具なし';
   const msg=[state.malletMs>0?'小槌 '+Math.ceil(state.malletMs/1000)+'s':'',state.freezeMs>0?'時止 '+Math.ceil(state.freezeMs/1000)+'s':''].filter(Boolean).join('　');
   if(b.textContent!==text)b.textContent=text;if(b.disabled!==!i)b.disabled=!i;
   if($('fieldEffect').textContent!==msg)$('fieldEffect').textContent=msg;
 }
 function cycle(){
   if(game.mode!=='playing'||!challenge.active||mode||!state.selected)return;
   const start=ids.indexOf(state.selected);
   for(let step=1;step<ids.length;step++){
     const next=ids[(start+step)%ids.length];
     if(state.counts[next]){state.selected=next;ui();saveRun();return}
   }
 }
 function close(resume=true){if(!mode)return false;mode=null;ptr=null;point=null;mapWorld=null;$('fieldMap').hidden=true;clearHeldInput();if(resume&&game.mode==='paused'){game.mode='playing';clockState.last=0;}return true}
 function paint(){const c=$('fieldCanvas'),old=minimapZoom;minimapZoom=true;try{drawMinimapInner(c)}finally{minimapZoom=old}if(point){const ctx=c.getContext('2d'),s=(c.width/2-6)/mapHalf();ctx.strokeStyle='#a6f4d7';ctx.lineWidth=3;ctx.beginPath();ctx.arc(c.width/2+point.x*s,c.height/2+point.z*s,6,0,Math.PI*2);ctx.stroke()}}
 function open(which){if(which!=='warp'||game.mode!=='playing'||Ultimate.u.map||mode)return;clearHeldInput();mode=which;mapWorld=W;point=null;game.mode='paused';clockState.last=0;$('fieldMap').hidden=false;paint();ui()}
 function radius(g){return Math.max(.55,g.hitR|| (g.isBoss||g.kind==='god'?1.4:g.kind==='tough'?1:.55))}
 function free(x,z,r=.34,ignore=null){
   if(pointBlocked(x,z,r,false,player.layer)||pointBlocked(x,z,r,true,player.layer))return false;
   if((W.doors||[]).some(d=>d.open<.55&&colliderDist(x,z,d)<r))return false;
   const floor=groundHeightAt(x,z,player.layer);
   if(colCandidates(x-r,z-r,x+r,z+r).some(c=>!c.low&&colliderDist(x,z,c)<r&&c.bottomY>floor+.4&&c.bottomY<floor+1.8&&c.topY>floor))return false;
   if(hunt.arena?.gate&&dist2d(x,z,hunt.arena.gate.x,hunt.arena.gate.z)<r+2.5)return false;
   if(challenge.ghosts.some(g=>g!==ignore&&!g.dead&&dist2d(x,z,g.x,g.z)<r+radius(g)))return false;
   return !_shikiList.some(g=>!g.gone&&dist2d(x,z,g.x,g.z)<r+.5)&&(!Ultimate.god()||dist2d(x,z,Ultimate.god().x,Ultimate.god().z)>=r+.7)
 }
 function reachable(x,z){const seen=challenge.reachableFor===W.colliders.length&&challenge.reachableCells||challengeReachableCells(),i=navIndex(x,z),cx=i%NAV_NX,cz=Math.floor(i/NAV_NX);for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){const xx=cx+dx,zz=cz+dz;if(xx<0||xx>=NAV_NX||zz<0||zz>=NAV_NZ)continue;const j=zz*NAV_NX+xx,p=navCellXY(j);if(seen[j]&&dist2d(x,z,p.x,p.z)<=2.5&&ghostPathClear(x,z,p.x,p.z,.34))return true}return false}
 function warpPoint(x,z){if(outsideMap(x,z,.34)||!reachable(x,z))return null;if(free(x,z))return {x,z};for(let r=.5;r<=2;r+=.5)for(let j=0;j<16;j++){const a=j*Math.PI/8,nx=x+Math.cos(a)*r,nz=z+Math.sin(a)*r;if(free(nx,nz)&&reachable(nx,nz)&&terrainStep(x,z,nx,nz,.34))return {x:nx,z:nz}}return null}
 function warp(p){if(!p||W!==mapWorld||!state.counts.warp||dist2d(p.x,p.z,player.x,player.z)<1||!free(p.x,p.z)||!reachable(p.x,p.z)){notifyHunt('転移できない地点');return false}close();player.x=p.x;player.z=p.z;player.velX=player.velZ=joy.sx=joy.sy=0;resetJump();player.groundH=groundHeightAt(p.x,p.z);camera.position.set(p.x,player.groundH+player.camH,p.z);challengeReachableCells();drawMinimap();return consume('warp')}
 function horde(){
   const mobs=challenge.ghosts.filter(g=>!g.dead&&!g.isBoss&&g.kind!=='god'&&g.profile?.family!=='god'&&kindOf(g).id!=='god'&&g.areaIdx===challenge.areaIndex);
   const candidates=[];for(let r=6;r<=30;r+=2.2){const n=Math.ceil(2*Math.PI*r/2);for(let j=0;j<n;j++){const a=j*2*Math.PI/n,x=player.x+Math.cos(a)*r,z=player.z+Math.sin(a)*r;if(!pointBlocked(x,z,.65,true)&&ghostPathClear(player.x,player.z,x,z,.34))candidates.push({x,z})}}
   let moved=0;for(const g of mobs){const r=radius(g);const i=candidates.findIndex(p=>free(p.x,p.z,r,g)&&!pointBlocked(p.x,p.z,r,true));if(i<0)continue;const p=candidates.splice(i,1)[0];g.x=p.x;g.z=p.z;g.distNow=dist2d(g.x,g.z,player.x,player.z);g.path=null;g.pathDone=false;g._losAt=null;g.atkPhase=0;g.atkTargetSh=null;g.atkCdT=Math.max(.6,g.atkCdT||0);g.speedNow=0;g.flameChargeT=0;hideTelegraph(g);for(const a of [...(hunt.arts||[])])if(a.g===g)eraseOneArt(a);hunt.artQueue=(hunt.artQueue||[]).filter(a=>a.g!==g);g.state='chase';g.awareness=1;g.lastX=player.x;g.lastZ=player.z;g.seesNow=true;moved++}
   if(moved){prepareProjectileGrid();assignChallengeRender(true);drawMinimap();notifyHunt('百鬼襲来　'+moved+'体')};return moved>0
 }
 function rejectUse(message){notifyHunt(message);return false}
 function use(id=state.selected){
   if(player.castT>0||_shikiCastT>0)return rejectUse('召喚中は使えない');
   if(jumping())return rejectUse('着地してから使える');
   if(!id||!state.counts[id]||!allowed()){notifyHunt('今は道具を使えない');return false}
   if(id==='warp'){open('warp');return true}
   if(id==='mallet'){if(mallet())return rejectUse('小槌は効果中');if(odds(false,hunt.backActive?hunt.back.depth:0,false).p===1)return rejectUse('加護の出現率は最大');state.malletMs=30000}
   else if(id==='sake'){if(!Ultimate.refill())return false}
   else if(id==='hourglass'){if(active())return rejectUse('時止めは効果中');if(!challenge.ghosts.some(g=>!g.dead))return rejectUse('敵がいない');state.freezeMs=5000}
   else if(id==='horde'){if(!horde())return false}
   else return false;
   notifyHunt(names[id]);return consume(id)
 }
 function suspendEnemy(dt){const now=game.elapsed;for(const g of challenge.ghosts){if(g.dead)continue;for(const k of ['artReady','checkArt','lureUntil','armorUntil','hasteUntil','_shikiSlowUntil'])if(g[k]>now-dt)g[k]+=dt;for(const k of ['sawAt','lastHeardAt'])if(Number.isFinite(g[k]))g[k]+=dt;g.distNow=dist2d(g.x,g.z,player.x,player.z)}
   for(const a of [...(hunt.arts||[])]){if(a.g.dead)eraseOneArt(a);else for(const p of a.parts)p.start+=dt}
   for(const k of ['nextArt','bindReady','gatherReady'])if(hunt[k]>now-dt)hunt[k]+=dt;
 }
 function mapPoint(e){const c=$('fieldCanvas'),r=c.getBoundingClientRect(),p=toLogical(e),u=view.rotated?(p.x-r.top)/r.height:(p.x-r.left)/r.width,v=view.rotated?(p.y-(window.innerWidth-r.right))/r.width:(p.y-r.top)/r.height;if(u<0||u>1||v<0||v>1)return null;const s=(c.width/2-6)/mapHalf();return warpPoint((u*c.width-c.width/2)/s,(v*c.height-c.height/2)/s)}
 function bind(){
   const b=$('fieldTool'),c=$('fieldCanvas'),panel=$('fieldMap');
   b.addEventListener('pointerdown',e=>{
     e.preventDefault();e.stopPropagation();
     if(gesture||e.button>0||game.mode!=='playing')return;
     gesture={id:e.pointerId,...toLogical(e),max:0,item:state.selected};
     b.setPointerCapture(e.pointerId);
   });
   b.addEventListener('pointermove',e=>{
     const g=gesture;if(!g||g.id!==e.pointerId)return;
     const p=toLogical(e);g.max=Math.max(g.max,Math.hypot(p.x-g.x,p.y-g.y));
   });
   b.addEventListener('pointerup',e=>{
     e.stopPropagation();const g=gesture;if(!g||g.id!==e.pointerId)return;
     gesture=null;
     const p=toLogical(e),dx=p.x-g.x,dy=p.y-g.y;
     if(g.item!==state.selected)return;
     if(dy<=-32&&-dy>=Math.abs(dx)*1.25)use(g.item);
     else if(Math.max(g.max,Math.hypot(dx,dy))<12)cycle();
   });
   for(const ev of ['pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{if(gesture?.id===e.pointerId)gesture=null});
   panel.addEventListener('pointerdown',e=>e.stopPropagation());panel.addEventListener('pointerup',e=>e.stopPropagation());
   c.addEventListener('pointerdown',e=>{if(mode!=='warp'||ptr!==null)return;e.preventDefault();ptr=e.pointerId;c.setPointerCapture(ptr);point=mapPoint(e);paint()});
   c.addEventListener('pointermove',e=>{if(e.pointerId===ptr){point=mapPoint(e);paint()}});
   c.addEventListener('pointerup',e=>{if(e.pointerId!==ptr)return;ptr=null;point=mapPoint(e);if(!warp(point))paint()});
   c.addEventListener('pointercancel',()=>close());$('fieldClose').onclick=()=>close();
   window.addEventListener('resize',()=>{if(mode)close()});
   document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode){close();pauseGame()}});
   window.addEventListener('keydown',e=>{if(mode&&(e.key==='Escape'||e.key.toLowerCase()==='p')){e.stopImmediatePropagation();close()}},true);
 }
 return {names,ids,cap,validate,odds,roll,reset,restore,snapshot,active,mallet,clearEffects,tick,gain,ui,use,open,close,suspendEnemy,bind,cancelGesture:()=>gesture=null};
})();
if(typeof module!=='undefined')module.exports=FieldTools;
