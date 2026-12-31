"use strict";
const ArenaRules=(()=>{
 const ids=['inunaki','stalingrad','iwojima','jukai','sekigahara','chernobyl','tiananmen','railway-memory','hill203','yomi'];
 const families=['normal','swift','brute','tough','screamer','still','god'];
 function draw(seed,label){let h=(2166136261^seed)>>>0;for(const c of String(label))h=Math.imul(h^c.charCodeAt(0),16777619);h=(h+0x6D2B79F5)|0;let t=Math.imul(h^(h>>>15),h|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}
 function plan(rank,seed){const R=rank+1,special=R%5===0,pick=k=>ids[Math.floor(draw(seed,k)*10)];return {version:1,rank,seed:seed>>>0,special,allBoss:R%20===0,mapId:special?'shurakai':pick('map'),rimId:special?'shurakai':pick('rim'),musicId:special?'drill':pick('music'),count:special?300:50+Math.floor(draw(seed,'count')*101)}}
 function slot(p,i){return [Math.floor(draw(p.seed,'family'+i)*(p.rank>=5?7:6)),1+Math.floor(draw(p.seed,'tier'+i)*5),-1]}
 function valid(a,rank){if(!a||!Number.isInteger(a.plan?.seed)||a.plan.seed<0||a.plan.seed>4294967295)return false;const p=plan(rank,a.plan.seed);return Object.keys(p).every(k=>p[k]===a.plan[k])&&Number.isInteger(a.best)&&a.best>=0&&a.best<=1000&&typeof a.cleared==='boolean'&&Array.isArray(a.slots)&&a.slots.length===p.count+1&&a.slots.every((s,i)=>Array.isArray(s)&&s.length===3&&s[0]===slot(p,i)[0]&&s[1]===slot(p,i)[1]&&Number.isInteger(s[2])&&s[2]>=-2&&s[2]<=10000)&&a.cleared===(a.slots[p.count][2]===-2)&&(!a.cleared?!a.gate:rank===999?!a.gate:(a.gate&&Number.isFinite(a.gate.x)&&Number.isFinite(a.gate.z)&&Math.abs(a.gate.x)<=125&&Math.abs(a.gate.z)<=125))}
 return {ids,families,draw,plan,slot,valid}
})();
if(typeof module!=='undefined')module.exports=ArenaRules;
