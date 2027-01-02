
(function(){
'use strict';
if(new URLSearchParams(location.search).get('study')==='1')return;
const KEY='toukoku.record.v1';
function read(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{return {}}}
const defaults=()=>({bestStage:0,bestLevel:'0',bestRank:0,cleared:0,total:0,kills:{},jobs:{},updated:0});
let pending=Object.create(null),dirty=false;
function bigMax(a,b){try{return BigInt(a||0)>BigInt(b||0)?String(a):String(b)}catch{return String(a||0)}}
function flush(){
 const r=Object.assign(defaults(),read());
 if(typeof hunt!=='undefined'&&hunt&&runMode!=='maze'&&challenge.active&&!DEBUG_MODE&&!runSaveTainted){
   const stage=stageNo(),lv=hero.exact?.level??hero.level;
   if(runMode==="story"&&!hunt.backActive&&runSavePhase==="entry"&&game.mode==="playing")r.storyBestReached=Math.max(r.storyBestReached||0,stage);
   if(runMode==="story")r.cleared=Math.max(r.cleared,stage-1);
   if(challenge.boss?.dead&&challenge.areaIndex!==6&&hunt.pending.includes(hunt.chapter))r.cleared=Math.max(r.cleared,stage);
   r.bestLevel=bigMax(r.bestLevel,lv);
   if(runMode==="arena")r.arenaBestCleared=Math.max(r.arenaBestCleared||0,hunt.arena?.best||0);
   r.jobs[selectedHero]=bigMax(r.jobs[selectedHero],lv);
   dirty=true;
 }
 if(!dirty)return;
 for(const [k,n] of Object.entries(pending)){r.kills[k]=(r.kills[k]||0)+n;r.total+=n;}
 r.updated=Date.now();
 try{localStorage.setItem(KEY,JSON.stringify(r));pending=Object.create(null);dirty=false}catch{}
}
if(typeof recordKill==='function'){
 const previous=recordKill;
 recordKill=function(g){const n=previous.apply(this,arguments);if(runMode!=='maze'&&!DEBUG_MODE&&!runSaveTainted){const k=g.isBoss?'boss':g.profile.name;pending[k]=(pending[k]||0)+1;dirty=true;}return n;};
}
setInterval(flush,1000);
window.addEventListener('pagehide',flush);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
const button=document.getElementById('btnStartWorld');if(button)button.addEventListener('click',flush,true);
})();
