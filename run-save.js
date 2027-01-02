// Single local checkpoint: progression only, never scene or entity state.
(function(root){
  'use strict';
  const KEY='toukoku.run.v1',jobs=['samurai','gun','ninja','onmyo'],
    densities=['low','normal','high'],phases=['entry','blessing','crossroads','fallen','backFall'],
    boons=['ferocity','blood','armor','haste','cooldown'];
  const int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const decimal=(v,positive=false)=>typeof v==='string'&&v.length<=4096&&/^(0|[1-9][0-9]*)$/.test(v)&&(!positive||v!=='0');
  function validate(s){
    if(!s||![1,2,3].includes(s.v)||!jobs.includes(s.job)||!densities.includes(s.density)||
      !phases.includes(s.phase)||!['road','arena','back'].includes(s.area)||
      !decimal(s.level,true)||!decimal(s.xp)||!Number.isFinite(Number(s.level))||
      !int(s.chapter,0,9)||!int(s.cycle,1)||!int(s.rank,0,999)||!int(s.rankBest,s.rank,999)||
      typeof s.rankHold!=='boolean'||!int(s.revives,0,3)||!int(s.deaths)||!int(s.kills)||
      !s.boons||!boons.every(k=>int(s.boons[k]))||!s.kindKills||typeof s.kindKills!=='object'||
      Array.isArray(s.kindKills)||!Number.isFinite(s.seconds)||s.seconds<0||
      (s.phase==='fallen'&&s.revives===0)||(s.phase==='crossroads'&&s.area!=='road')||
      (s.phase==='blessing'&&s.area!=='road'&&!(s.v===3&&s.area==='arena'&&s.arena?.cleared===true)))return null;
    if(s.v>=2){
      if(!['story','arena'].includes(s.mode)||!Number.isFinite(s.life)||s.life<0||
         (s.mode==='arena')!==(s.area==='arena')||
         (s.phase==='backFall'&&s.area!=='back')||
         (s.area==='back'&&!s.back))return null;
      if(s.back){
        const b=s.back;
        if(s.mode!=='story'||!int(b.chapter,0,9)||!int(b.cycle,1)||!int(b.depth,1,309)||
           typeof b.freeUsed!=='boolean'||!int(b.seed,0,4294967295)||
           !Array.isArray(b.killed)||b.killed.length>151||!b.killed.every(k=>int(k,0,3000))||
           new Set(b.killed).size!==b.killed.length||
           (s.phase==='backFall'&&!b.freeUsed))return null;
        if(s.chapter!==(b.chapter+1)%10||s.cycle!==b.cycle+(b.chapter===9?1:0))return null;
      }
    }else if(s.area==='back'||s.phase==='backFall')return null;
    if(s.v===3&&(s.mode!=="arena"||!(typeof ArenaRules!=="undefined"?ArenaRules:require("./arena-rules.js")).valid(s.arena,s.rank)))return null;
    const counts=Object.create(null);
    for(const [k,v] of Object.entries(s.kindKills)){
      if(k.length>80||["__proto__","constructor","prototype"].includes(k)||Object.keys(counts).length>=100||!int(v))return null;
      counts[k]=v;
    }
    const u=s.ultimate;const ultimate={chargeMs:int(u?.chargeMs,0,120000)?u.chargeMs:0,godHpRatio:s.job==="onmyo"&&Number.isFinite(u?.godHpRatio)&&u.godHpRatio>0&&u.godHpRatio<=1?u.godHpRatio:null};
    return {...s,tools:(typeof FieldTools!=="undefined"?FieldTools:require("./tools-items.js")).validate(s.tools),ultimate,kindKills:counts,boons:Object.fromEntries(boons.map(k=>[k,s.boons[k]]))};
  }
  const keyFor=mode=>mode==='arena'?'toukoku.run.arena.v3':'toukoku.run.story.v2';
  function readKey(storage,key){
    const raw=storage.getItem(key);if(raw===null)return {status:'empty'};
    if(raw.length>65536)return {status:'invalid'};
    let data;try{data=JSON.parse(raw)}catch(_){return {status:'invalid'};}
    const value=validate(data);return value?{status:'ok',value}:{status:'invalid'};
  }
  function read(storage,mode='story'){if(mode==='maze')return {status:'empty'};
    try{
      const fresh=readKey(storage,keyFor(mode));
      if(mode==='arena'){if(fresh.status!=='empty'||storage.getItem('toukoku.arena.v3.migrated'))return fresh;return readKey(storage,'toukoku.run.arena.v2')}
      if(fresh.status!=='empty'||storage.getItem(KEY+'.migrated'))return fresh;
      const old=readKey(storage,KEY);if(old.status!=='ok')return old;
      const r=old.value;
      const back=r.phase==='crossroads'?{chapter:(r.chapter+9)%10,cycle:r.cycle-(r.chapter===0?1:0),depth:1,freeUsed:false,seed:0,killed:[]}:null;
      const value=validate({...r,v:2,mode:'story',area:'road',rank:0,rankBest:0,rankHold:false,life:0,back:back?.cycle>=1?back:null});
      if(!value)return {status:'invalid'};
      if(write(storage,value,'story'))storage.setItem(KEY+'.migrated','1');
      return {status:'ok',value};
    }catch(_){return {status:'unavailable'};}
  }
  function write(storage,s,mode=s.mode||'story'){if(mode==='maze')return false;
    const value=validate(s);if(!value||value.v!==(mode==='arena'?3:2)||value.mode!==mode)return false;
    try{storage.setItem(keyFor(mode),JSON.stringify(value));if(mode==='story')storage.setItem(KEY+'.migrated','1');else storage.setItem('toukoku.arena.v3.migrated','1');return true;}catch(_){return false;}
  }
  function clear(storage,mode='story'){if(mode==='maze')return false;try{if(mode==='story')storage.setItem(KEY+'.migrated','1');else storage.setItem('toukoku.arena.v3.migrated','1');storage.removeItem(keyFor(mode));return true;}catch(_){return false;}}
  const api={KEY,boons,validate,read,write,clear};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.RunSave=api;
})(typeof globalThis!=='undefined'?globalThis:this);
