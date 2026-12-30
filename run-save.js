// Single local checkpoint: progression only, never scene or entity state.
(function(root){
  'use strict';
  const KEY='toukoku.run.v1',jobs=['samurai','gun','ninja','onmyo'],
    densities=['low','normal','high'],phases=['entry','blessing','crossroads','fallen'],
    boons=['ferocity','blood','armor','haste','cooldown'];
  const int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const decimal=(v,positive=false)=>typeof v==='string'&&v.length<=4096&&/^(0|[1-9][0-9]*)$/.test(v)&&(!positive||v!=='0');
  function validate(s){
    if(!s||s.v!==1||!jobs.includes(s.job)||!densities.includes(s.density)||
      !phases.includes(s.phase)||!['road','arena'].includes(s.area)||
      !decimal(s.level,true)||!decimal(s.xp)||!Number.isFinite(Number(s.level))||
      !int(s.chapter,0,9)||!int(s.cycle,1)||!int(s.rank,0,999)||!int(s.rankBest,s.rank,999)||
      typeof s.rankHold!=='boolean'||!int(s.revives,0,3)||!int(s.deaths)||!int(s.kills)||
      !s.boons||!boons.every(k=>int(s.boons[k]))||!s.kindKills||typeof s.kindKills!=='object'||
      Array.isArray(s.kindKills)||!Number.isFinite(s.seconds)||s.seconds<0||
      (s.phase==='fallen'&&s.revives===0)||(['blessing','crossroads'].includes(s.phase)&&s.area!=='road'))return null;
    const counts=Object.create(null);
    for(const [k,v] of Object.entries(s.kindKills)){
      if(k.length>80||["__proto__","constructor","prototype"].includes(k)||Object.keys(counts).length>=100||!int(v))return null;
      counts[k]=v;
    }
    return {...s,kindKills:counts,boons:Object.fromEntries(boons.map(k=>[k,s.boons[k]]))};
  }
  function read(storage){
    try{const raw=storage.getItem(KEY);if(raw===null)return {status:'empty'};
      if(raw.length>65536)return {status:"invalid"};
      let data;try{data=JSON.parse(raw)}catch(_){return {status:"invalid"}}
      const value=validate(data);return value?{status:'ok',value}:{status:'invalid'};
    }catch(_){return {status:'unavailable'};}
  }
  function write(storage,s){
    const value=validate(s);if(!value)return false;
    try{storage.setItem(KEY,JSON.stringify(value));return true;}catch(_){return false;}
  }
  function clear(storage){try{storage.removeItem(KEY);return true;}catch(_){return false;}}
  const api={KEY,boons,validate,read,write,clear};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.RunSave=api;
})(typeof globalThis!=='undefined'?globalThis:this);
